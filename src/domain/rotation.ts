import { averageRating } from './math'
import { balancedSplit } from './teams'
import type { Lineup, RatedPlayer, Rng } from './types'

export type Leaving = 'A' | 'B' | 'both'

export interface RotationInput<P extends RatedPlayer> {
  /** Players on the pitch for each side when the match ended. */
  teamA: readonly P[]
  teamB: readonly P[]
  /** Waiting line in order, without the players above. */
  line: readonly P[]
  leaving: Leaving
  playersPerTeam: number
  /** Matches each player has played today, the one just finished included. */
  gamesToday: ReadonlyMap<string, number>
  rng: Rng
}

/** The loser leaves; on a draw there is no default and the organizer decides. */
export function suggestLeaving(scoreA: number, scoreB: number): Leaving | null {
  if (scoreA === scoreB) return null
  return scoreA > scoreB ? 'B' : 'A'
}

const games = (map: ReadonlyMap<string, number>, p: RatedPlayer) => map.get(p.id) ?? 0

/**
 * Picks `count` players from those leaving the pitch to complete a team: the ones who
 * played fewest matches today first, then the rating closest to `targetRating`.
 */
function pickToComplete<P extends RatedPlayer>(
  leaving: readonly P[],
  count: number,
  targetRating: number,
  gamesToday: ReadonlyMap<string, number>,
): { picked: P[]; rest: P[] } {
  const ordered = [...leaving].sort(
    (x, y) =>
      games(gamesToday, x) - games(gamesToday, y) ||
      Math.abs(x.rating - targetRating) - Math.abs(y.rating - targetRating),
  )
  const picked = ordered.slice(0, count)
  const pickedIds = new Set(picked.map((p) => p.id))
  return { picked, rest: leaving.filter((p) => !pickedIds.has(p.id)) }
}

/** Players leaving the pitch go to the end of the line, fewest matches today first. */
function backOfLine<P extends RatedPlayer>(players: readonly P[], gamesToday: ReadonlyMap<string, number>): P[] {
  return [...players].sort((x, y) => games(gamesToday, x) - games(gamesToday, y))
}

/**
 * Works out the next match after one ends.
 *
 * One side leaves: the next players in line come in wearing the leaving side's colour.
 * If the line is shorter than a team, the team is completed with leaving players.
 *
 * Both sides leave: the first team in line is kept as it is; the second is completed
 * from the leaving players if needed. If the line cannot form even one team, the
 * waiting players plus the leaving players needed are split into two balanced teams.
 */
export function rotate<P extends RatedPlayer>(input: RotationInput<P>): Lineup<P> {
  const { teamA, teamB, line, leaving, playersPerTeam: n, gamesToday, rng } = input

  if (leaving !== 'both') {
    const staying = leaving === 'A' ? teamB : teamA
    const out = leaving === 'A' ? teamA : teamB
    let entering: P[]
    let queue: P[]
    if (line.length >= n) {
      entering = line.slice(0, n)
      queue = [...line.slice(n), ...backOfLine(out, gamesToday)]
    } else {
      const { picked, rest } = pickToComplete(out, n - line.length, averageRating(staying), gamesToday)
      entering = [...line, ...picked]
      queue = backOfLine(rest, gamesToday)
    }
    return leaving === 'A'
      ? { teamA: entering, teamB: [...staying], queue }
      : { teamA: [...staying], teamB: entering, queue }
  }

  const out = [...teamA, ...teamB]

  if (line.length >= n) {
    const first = line.slice(0, n)
    const remainder = line.slice(n)
    if (remainder.length >= n) {
      return {
        teamA: first,
        teamB: remainder.slice(0, n),
        queue: [...remainder.slice(n), ...backOfLine(out, gamesToday)],
      }
    }
    const { picked, rest } = pickToComplete(out, n - remainder.length, averageRating(first), gamesToday)
    return { teamA: first, teamB: [...remainder, ...picked], queue: backOfLine(rest, gamesToday) }
  }

  const target = line.length > 0 ? averageRating(line) : averageRating(out)
  const { picked, rest } = pickToComplete(out, 2 * n - line.length, target, gamesToday)
  const [newA, newB] = balancedSplit([...line, ...picked], rng)
  return { teamA: newA, teamB: newB, queue: backOfLine(rest, gamesToday) }
}
