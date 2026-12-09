import { averageRating, shuffle, sumRatings } from './math'
import type { DrawMode, Lineup, RatedPlayer, Rng } from './types'

export const DRAW_MODES: { value: DrawMode; title: string; description: string }[] = [
  {
    value: 'balanced',
    title: 'Ordem + Nível Técnico',
    description:
      'Joga quem chegou primeiro, e esses jogadores são divididos em dois times o mais equilibrados possível.',
  },
  {
    value: 'technical',
    title: 'Apenas Nível Técnico',
    description:
      'Divide todos os presentes em times equilibrados pelas estrelas. Só quem chegou por último e não completa um time fica para depois.',
  },
  {
    value: 'arrival',
    title: 'Apenas Ordem de Chegada',
    description: 'Os primeiros formam o primeiro time, os seguintes o segundo. As estrelas não são usadas.',
  },
]

/**
 * Splits an even list of players into two teams of equal size whose rating sums are as
 * close as possible. Every split is tried (at most 22 players, about 350k splits), and
 * one is picked at random among the near-best, so repeated draws are not identical.
 */
export function balancedSplit<P extends RatedPlayer>(players: readonly P[], rng: Rng): [P[], P[]] {
  const total = players.length
  if (total % 2 !== 0) throw new Error('balancedSplit needs an even number of players')
  const n = total / 2
  if (n === 0) return [[], []]

  const ratings = players.map((p) => p.stars)
  const totalSum = ratings.reduce((a, b) => a + b, 0)
  // Near-best tolerance: 0.1 of average rating per team.
  const tolerance = 0.1 * n + 1e-9

  // Player 0 is fixed on the first side to skip mirror-image splits.
  const visit = (onSplit: (mask: number, diff: number) => void) => {
    const walk = (index: number, picked: number, sum: number, mask: number) => {
      if (picked === n) {
        onSplit(mask, Math.abs(totalSum - 2 * sum))
        return
      }
      const remaining = total - index
      if (remaining < n - picked) return
      walk(index + 1, picked + 1, sum + ratings[index], mask | (1 << index))
      walk(index + 1, picked, sum, mask)
    }
    walk(1, 1, ratings[0], 1)
  }

  let best = Infinity
  visit((_, diff) => {
    if (diff < best) best = diff
  })

  // Reservoir-sample one split among the near-best ones.
  let chosen = 0
  let seen = 0
  visit((mask, diff) => {
    if (diff <= best + tolerance) {
      seen++
      if (rng() * seen < 1) chosen = mask
    }
  })

  const a: P[] = []
  const b: P[] = []
  players.forEach((p, i) => ((chosen & (1 << i)) !== 0 ? a : b).push(p))
  return rng() < 0.5 ? [a, b] : [b, a]
}

/**
 * Distributes players into `teamCount` teams of `teamSize`, balancing rating sums:
 * a snake draft followed by pairwise swaps while they reduce the spread.
 */
export function balanceIntoTeams<P extends RatedPlayer>(
  players: readonly P[],
  teamCount: number,
  teamSize: number,
  rng: Rng,
): P[][] {
  if (players.length !== teamCount * teamSize) {
    throw new Error('balanceIntoTeams needs exactly teamCount * teamSize players')
  }
  if (teamCount === 2) return balancedSplit(players, rng)

  const sorted = shuffle(players, rng).sort((x, y) => y.stars - x.stars)
  const teams: P[][] = Array.from({ length: teamCount }, () => [])
  sorted.forEach((player, i) => {
    const round = Math.floor(i / teamCount)
    const slot = i % teamCount
    teams[round % 2 === 0 ? slot : teamCount - 1 - slot].push(player)
  })

  const sums = teams.map((t) => sumRatings(t))
  const mean = sums.reduce((a, b) => a + b, 0) / teamCount
  const spread = () => sums.reduce((acc, s) => acc + (s - mean) ** 2, 0)

  let improved = true
  let guard = 0
  while (improved && guard++ < 200) {
    improved = false
    for (let t1 = 0; t1 < teamCount; t1++) {
      for (let t2 = t1 + 1; t2 < teamCount; t2++) {
        for (let i = 0; i < teamSize; i++) {
          for (let j = 0; j < teamSize; j++) {
            const delta = teams[t2][j].stars - teams[t1][i].stars
            if (delta === 0) continue
            const before = spread()
            sums[t1] += delta
            sums[t2] -= delta
            if (spread() < before - 1e-9) {
              ;[teams[t1][i], teams[t2][j]] = [teams[t2][j], teams[t1][i]]
              improved = true
            } else {
              sums[t1] -= delta
              sums[t2] += delta
            }
          }
        }
      }
    }
  }
  return shuffle(teams, rng)
}

/**
 * Draws the two teams of the next match from the waiting line (in arrival order).
 * Needs at least 2 × playersPerTeam players.
 */
export function drawTeams<P extends RatedPlayer>(
  line: readonly P[],
  playersPerTeam: number,
  mode: DrawMode,
  rng: Rng,
): Lineup<P> {
  const n = playersPerTeam
  if (line.length < 2 * n) {
    throw new Error(`São necessários pelo menos ${2 * n} jogadores`)
  }

  if (mode === 'arrival') {
    return { teamA: line.slice(0, n), teamB: line.slice(n, 2 * n), queue: line.slice(2 * n) }
  }

  if (mode === 'balanced') {
    const [teamA, teamB] = balancedSplit(line.slice(0, 2 * n), rng)
    return { teamA, teamB, queue: line.slice(2 * n) }
  }

  // technical: everyone who forms a full team is balanced together; the last arrivals
  // who do not complete a team wait at the end of the line.
  const fullTeams = Math.floor(line.length / n)
  const core = line.slice(0, fullTeams * n)
  const leftover = line.slice(fullTeams * n)
  const teams = balanceIntoTeams(core, fullTeams, n, rng)
  return { teamA: teams[0], teamB: teams[1], queue: [...teams.slice(2).flat(), ...leftover] }
}

/**
 * Changes the size of teams already drawn without drawing them again.
 *
 * Shrinking: each team's latest arrivals leave and go back to the front of the line,
 * in arrival order, so they play next. Growing: the next players in line come in, the
 * stronger ones first, each to the team with fewer stars. If the line runs out, the
 * teams stay short. `arrivalRank` orders the team players (lower = arrived earlier).
 */
export function resizeTeams<P extends RatedPlayer>(
  teamA: readonly P[],
  teamB: readonly P[],
  line: readonly P[],
  size: number,
  arrivalRank: (player: P) => number,
): Lineup<P> {
  const a = [...teamA]
  const b = [...teamB]
  const back: P[] = []
  for (const team of [a, b]) {
    while (team.length > size) {
      let latest = 0
      team.forEach((p, i) => {
        if (arrivalRank(p) > arrivalRank(team[latest])) latest = i
      })
      back.push(team.splice(latest, 1)[0])
    }
  }
  back.sort((x, y) => arrivalRank(x) - arrivalRank(y))
  const waiting = [...back, ...line]

  const needed = Math.max(0, size - a.length) + Math.max(0, size - b.length)
  const incoming = waiting.slice(0, needed)
  // Stable sort: among equal stars, who arrived first is placed first.
  for (const player of [...incoming].sort((x, y) => y.stars - x.stars)) {
    const roomA = a.length < size
    const roomB = b.length < size
    const toA = roomA && (!roomB || sumRatings(a) <= sumRatings(b))
    ;(toA ? a : b).push(player)
  }
  return { teamA: a, teamB: b, queue: waiting.slice(needed) }
}

/** Splits the waiting line into the upcoming teams of `size` players. */
export function upcomingTeams<P extends RatedPlayer>(line: readonly P[], size: number): P[][] {
  const teams: P[][] = []
  for (let i = 0; i < line.length; i += size) teams.push(line.slice(i, i + size))
  return teams
}

export { averageRating }
