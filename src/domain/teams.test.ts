import { describe, expect, it } from 'vitest'
import { seededRng, sumRatings } from './math'
import { balanceIntoTeams, balancedSplit, drawTeams, resizeTeams, upcomingTeams } from './teams'
import type { RatedPlayer } from './types'

const players = (ratings: number[]): RatedPlayer[] =>
  ratings.map((stars, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, stars }))

const ids = (list: RatedPlayer[]) => list.map((p) => p.id)

describe('balancedSplit', () => {
  it('finds the best split', () => {
    const list = players([10, 9, 2, 1])
    const [a, b] = balancedSplit(list, seededRng(1))
    expect(Math.abs(sumRatings(a) - sumRatings(b))).toBe(0)
    expect(a).toHaveLength(2)
    expect(b).toHaveLength(2)
  })

  it('keeps every player exactly once', () => {
    const list = players([5, 7.5, 3, 8, 6.2, 4, 9, 5.5, 6, 7])
    const [a, b] = balancedSplit(list, seededRng(7))
    expect([...ids(a), ...ids(b)].sort()).toEqual(ids(list).sort())
    expect(Math.abs(sumRatings(a) - sumRatings(b))).toBeLessThanOrEqual(0.5 + 1e-9)
  })

  it('handles 11 a side quickly', () => {
    const list = players(Array.from({ length: 22 }, (_, i) => 3 + ((i * 37) % 70) / 10))
    const start = performance.now()
    const [a, b] = balancedSplit(list, seededRng(3))
    expect(performance.now() - start).toBeLessThan(2000)
    expect(a).toHaveLength(11)
    expect(Math.abs(sumRatings(a) - sumRatings(b))).toBeLessThanOrEqual(1.1 + 1e-9)
  })
})

describe('balanceIntoTeams', () => {
  it('builds equal-size teams with close averages', () => {
    const list = players([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 5, 5, 6, 4, 7])
    const teams = balanceIntoTeams(list, 3, 5, seededRng(11))
    expect(teams.map((t) => t.length)).toEqual([5, 5, 5])
    const sums = teams.map(sumRatings)
    expect(Math.max(...sums) - Math.min(...sums)).toBeLessThanOrEqual(1)
  })
})

describe('drawTeams', () => {
  const line = players([5, 6, 7, 8, 4, 3, 9, 2])

  it('arrival: first n vs next n, rest waits in order', () => {
    const lineup = drawTeams(line, 3, 'arrival', seededRng(1))
    expect(ids(lineup.teamA)).toEqual(['p1', 'p2', 'p3'])
    expect(ids(lineup.teamB)).toEqual(['p4', 'p5', 'p6'])
    expect(ids(lineup.queue)).toEqual(['p7', 'p8'])
  })

  it('balanced: the first 2n play, balanced; the line keeps its order', () => {
    const lineup = drawTeams(line, 3, 'balanced', seededRng(2))
    expect([...ids(lineup.teamA), ...ids(lineup.teamB)].sort()).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'])
    expect(ids(lineup.queue)).toEqual(['p7', 'p8'])
    // Ratings sum to 33, so the best possible gap is 1 (plus the 0.3 near-best tolerance).
    expect(Math.abs(sumRatings(lineup.teamA) - sumRatings(lineup.teamB))).toBeLessThanOrEqual(1.3 + 1e-9)
  })

  it('technical: balances everyone in full teams, last arrivals wait at the end', () => {
    const list = players([9, 8, 7, 6, 5, 4, 3, 2, 1, 10, 6])
    const lineup = drawTeams(list, 3, 'technical', seededRng(5))
    const playing = [...lineup.teamA, ...lineup.teamB]
    expect(playing).toHaveLength(6)
    expect(lineup.queue).toHaveLength(5)
    // 11 players, teams of 3: three full teams; p10 and p11 arrived last and wait at the end.
    expect(ids(lineup.queue).slice(-2)).toEqual(['p10', 'p11'])
    const all = [...playing, ...lineup.queue]
    expect(ids(all).sort()).toEqual(ids(list).sort())
  })

  it('refuses when there are not enough players', () => {
    expect(() => drawTeams(players([5, 5, 5]), 2, 'arrival', seededRng(1))).toThrow('4 jogadores')
  })
})

describe('upcomingTeams', () => {
  it('chunks the line', () => {
    expect(upcomingTeams(players([1, 2, 3, 4, 5]), 2).map(ids)).toEqual([['p1', 'p2'], ['p3', 'p4'], ['p5']])
  })
})

describe('resizeTeams', () => {
  // p1..p8 arrived in this order; the rank is the number in the id.
  const all = players([3, 4, 2, 5, 1, 3, 5, 0.5])
  const [p1, p2, p3, p4, p5, p6, p7, p8] = all
  const rank = (p: RatedPlayer) => Number(p.id.slice(1))

  it('grows each team with the next in line, the stronger to the weaker team', () => {
    // A = p1 + p3 (5 stars), B = p2 + p4 (9 stars). Next in line: p5 (1), p6 (3), p7 (5).
    const r = resizeTeams([p1, p3], [p2, p4], [p5, p6, p7, p8], 3, rank)
    expect(ids(r.teamA)).toEqual(['p1', 'p3', 'p6'])
    expect(ids(r.teamB)).toEqual(['p2', 'p4', 'p5'])
    expect(ids(r.queue)).toEqual(['p7', 'p8'])
  })

  it('sends the latest arrivals back to the front of the line', () => {
    const r = resizeTeams([p1, p6, p3], [p5, p2, p4], [p7, p8], 2, rank)
    expect(ids(r.teamA)).toEqual(['p1', 'p3'])
    expect(ids(r.teamB)).toEqual(['p2', 'p4'])
    expect(ids(r.queue)).toEqual(['p5', 'p6', 'p7', 'p8'])
  })

  it('keeps the teams short when the line runs out', () => {
    const r = resizeTeams([p1], [p2], [p3], 2, rank)
    expect(r.teamA.length + r.teamB.length).toBe(3)
    expect(r.queue).toEqual([])
  })

  it('changes nothing at the same size', () => {
    const r = resizeTeams([p1, p2], [p3, p4], [p5], 2, rank)
    expect(ids(r.teamA)).toEqual(['p1', 'p2'])
    expect(ids(r.teamB)).toEqual(['p3', 'p4'])
    expect(ids(r.queue)).toEqual(['p5'])
  })
})
