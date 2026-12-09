import { describe, expect, it } from 'vitest'
import { aggregatePlayers, highlights, sortRanking, summarize, topScorers, type PlayerMatchStat } from './stats'

const row = (player_id: string, match_id: string, result: PlayerMatchStat['result'], goals = 0, assists = 0, own_goals = 0): PlayerMatchStat => ({
  player_id, match_id, finished_at: '2026-12-09T20:00:00Z', team: 'A', result,
  goals, assists, own_goals, yellow_cards: 0, red_cards: 0,
})

const rows = [
  row('ana', 'm1', 'win', 2, 1),
  row('ana', 'm2', 'loss', 0, 0, 1),
  row('bia', 'm1', 'win', 0, 2),
  row('bia', 'm2', 'win', 1),
  row('caio', 'm2', 'draw'),
]

describe('aggregatePlayers', () => {
  const totals = aggregatePlayers(rows)
  const ana = totals.find((t) => t.playerId === 'ana')!

  it('sums matches, results and events', () => {
    expect(ana).toMatchObject({ matches: 2, wins: 1, losses: 1, goals: 2, assists: 1, ownGoals: 1, winRate: 50 })
  })

  it('applies the ranking points', () => {
    // 1 win (3) + 2 goals (1) + 1 assist (0.3)
    expect(ana.points).toBe(4.3)
    expect(totals.sort(sortRanking).map((t) => t.playerId)).toEqual(['bia', 'ana', 'caio'])
  })

  it('picks the highlights', () => {
    const h = highlights(totals)
    expect(h.scorer?.playerId).toBe('ana')
    expect(h.mostWins?.playerId).toBe('bia')
    expect(h.bestWinRate?.playerId).toBe('bia')
    expect(topScorers(totals).map((t) => t.playerId)).toEqual(['ana', 'bia'])
  })
})

describe('summarize', () => {
  it('counts own goals only when the group says so', () => {
    expect(summarize(rows, true)).toMatchObject({ matches: 2, goals: 4, assists: 3, ownGoals: 1, goalsPerMatch: 2 })
    expect(summarize(rows, false).goals).toBe(3)
  })
})
