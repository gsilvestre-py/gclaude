/** One row of the player_match_stats view: a player's numbers in one finished match. */
export interface PlayerMatchStat {
  player_id: string
  match_id: string
  finished_at: string | null
  team: 'A' | 'B'
  result: 'win' | 'draw' | 'loss' | null
  goals: number
  assists: number
  own_goals: number
  yellow_cards: number
  red_cards: number
}

export interface PlayerTotals {
  playerId: string
  matches: number
  wins: number
  draws: number
  losses: number
  goals: number
  assists: number
  ownGoals: number
  yellowCards: number
  redCards: number
  goalsPerMatch: number
  assistsPerMatch: number
  /** Percentage of matches won, 0-100. */
  winRate: number
  points: number
}

/** Ranking points, same weights as the original app. */
export const POINTS = { win: 3, draw: 1, goal: 0.5, assist: 0.3 } as const
export const POINTS_LABEL = 'Vitória = 3 pts · Empate = 1 pt · Gol = 0,5 pt · Assistência = 0,3 pt'

export function aggregatePlayers(rows: readonly PlayerMatchStat[]): PlayerTotals[] {
  const byPlayer = new Map<string, PlayerTotals>()
  for (const row of rows) {
    let t = byPlayer.get(row.player_id)
    if (!t) {
      t = {
        playerId: row.player_id,
        matches: 0, wins: 0, draws: 0, losses: 0,
        goals: 0, assists: 0, ownGoals: 0, yellowCards: 0, redCards: 0,
        goalsPerMatch: 0, assistsPerMatch: 0, winRate: 0, points: 0,
      }
      byPlayer.set(row.player_id, t)
    }
    t.matches++
    if (row.result === 'win') t.wins++
    else if (row.result === 'draw') t.draws++
    else if (row.result === 'loss') t.losses++
    t.goals += row.goals
    t.assists += row.assists
    t.ownGoals += row.own_goals
    t.yellowCards += row.yellow_cards
    t.redCards += row.red_cards
  }
  for (const t of byPlayer.values()) {
    t.goalsPerMatch = t.goals / t.matches
    t.assistsPerMatch = t.assists / t.matches
    t.winRate = (t.wins / t.matches) * 100
    t.points = round1(t.wins * POINTS.win + t.draws * POINTS.draw + t.goals * POINTS.goal + t.assists * POINTS.assist)
  }
  return [...byPlayer.values()]
}

function round1(value: number) {
  return Math.round(value * 10) / 10
}

const by =
  (...keys: ((t: PlayerTotals) => number)[]) =>
  (x: PlayerTotals, y: PlayerTotals) => {
    for (const key of keys) {
      const d = key(y) - key(x)
      if (d !== 0) return d
    }
    return 0
  }

export const sortRanking = by((t) => t.points, (t) => t.wins, (t) => t.goals, (t) => t.assists)
export const sortScorers = by((t) => t.goals, (t) => t.wins, (t) => t.assists, (t) => t.matches)
export const sortAssists = by((t) => t.assists, (t) => t.goals, (t) => t.matches)
export const sortMostMatches = by((t) => t.matches, (t) => t.points)

export function topScorers(totals: readonly PlayerTotals[], limit = 10) {
  return totals.filter((t) => t.goals > 0).sort(sortScorers).slice(0, limit)
}

export function topAssists(totals: readonly PlayerTotals[], limit = 10) {
  return totals.filter((t) => t.assists > 0).sort(sortAssists).slice(0, limit)
}

export function highlights(totals: readonly PlayerTotals[]) {
  const scorer = topScorers(totals, 1)[0] ?? null
  const mostWins =
    [...totals]
      .filter((t) => t.wins > 0)
      .sort(by((t) => t.wins, (t) => t.goals - t.losses, (t) => t.matches))[0] ?? null
  const bestWinRate =
    [...totals]
      .filter((t) => t.matches >= 2)
      .sort(by((t) => t.winRate, (t) => t.matches))[0] ?? null
  return { scorer, mostWins, bestWinRate }
}

export interface PeriodSummary {
  matches: number
  goals: number
  assists: number
  ownGoals: number
  yellowCards: number
  redCards: number
  goalsPerMatch: number
}

/**
 * Totals for a period. Goals include own goals only when the group counts them
 * (setting "Contar Gols Contra").
 */
export function summarize(rows: readonly PlayerMatchStat[], countOwnGoals: boolean): PeriodSummary {
  const matchIds = new Set(rows.map((r) => r.match_id))
  const sum = (pick: (r: PlayerMatchStat) => number) => rows.reduce((acc, r) => acc + pick(r), 0)
  const ownGoals = sum((r) => r.own_goals)
  const goals = sum((r) => r.goals) + (countOwnGoals ? ownGoals : 0)
  return {
    matches: matchIds.size,
    goals,
    assists: sum((r) => r.assists),
    ownGoals,
    yellowCards: sum((r) => r.yellow_cards),
    redCards: sum((r) => r.red_cards),
    goalsPerMatch: matchIds.size === 0 ? 0 : goals / matchIds.size,
  }
}
