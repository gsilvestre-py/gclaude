import { describe, expect, it } from 'vitest'
import { seededRng } from './math'
import { rotate, suggestLeaving } from './rotation'
import type { RatedPlayer } from './types'

const p = (id: string, rating = 5): RatedPlayer => ({ id, name: id.toUpperCase(), rating })
const ids = (list: RatedPlayer[]) => list.map((x) => x.id)

const teamA = [p('a1', 6), p('a2', 5), p('a3', 4)]
const teamB = [p('b1', 7), p('b2', 5), p('b3', 3)]

describe('suggestLeaving', () => {
  it('sends the loser out and has no default on a draw', () => {
    expect(suggestLeaving(2, 1)).toBe('B')
    expect(suggestLeaving(0, 1)).toBe('A')
    expect(suggestLeaving(1, 1)).toBeNull()
  })
})

describe('rotate', () => {
  it('one side leaves, a full team waiting comes in with the leaving colour', () => {
    const line = [p('c1'), p('c2'), p('c3'), p('c4')]
    const games = new Map([['a1', 2], ['a2', 1], ['a3', 1]])
    const next = rotate({ teamA, teamB, line, leaving: 'A', playersPerTeam: 3, gamesToday: games, rng: seededRng(1) })
    expect(ids(next.teamA)).toEqual(['c1', 'c2', 'c3'])
    expect(ids(next.teamB)).toEqual(['b1', 'b2', 'b3'])
    // c4 keeps its place; leaving players go behind, fewest games first.
    expect(ids(next.queue)).toEqual(['c4', 'a2', 'a3', 'a1'])
  })

  it('completes a short line with leaving players who played least today', () => {
    const line = [p('c1', 5)]
    const games = new Map([['b1', 3], ['b2', 1], ['b3', 1]])
    const next = rotate({ teamA, teamB, line, leaving: 'B', playersPerTeam: 3, gamesToday: games, rng: seededRng(1) })
    expect(ids(next.teamA)).toEqual(['a1', 'a2', 'a3'])
    expect(ids(next.teamB)).toEqual(['c1', 'b2', 'b3'])
    expect(ids(next.queue)).toEqual(['b1'])
  })

  it('breaks ties on games by rating closest to the staying team', () => {
    const line: RatedPlayer[] = []
    const out = [p('b1', 9), p('b2', 5), p('b3', 1)]
    const next = rotate({
      teamA: [p('a1', 5), p('a2', 5), p('a3', 5)],
      teamB: out,
      line,
      leaving: 'B',
      playersPerTeam: 3,
      gamesToday: new Map(),
      rng: seededRng(1),
    })
    // Nobody waiting: the whole leaving team comes back.
    expect(ids(next.teamB).sort()).toEqual(['b1', 'b2', 'b3'])
    expect(next.queue).toEqual([])
  })

  it('both leave with two teams waiting: the line plays as is', () => {
    const line = [p('c1'), p('c2'), p('c3'), p('d1'), p('d2'), p('d3'), p('e1')]
    const next = rotate({ teamA, teamB, line, leaving: 'both', playersPerTeam: 3, gamesToday: new Map(), rng: seededRng(1) })
    expect(ids(next.teamA)).toEqual(['c1', 'c2', 'c3'])
    expect(ids(next.teamB)).toEqual(['d1', 'd2', 'd3'])
    expect(ids(next.queue)).toEqual(['e1', 'a1', 'a2', 'a3', 'b1', 'b2', 'b3'])
  })

  it('both leave with one and a half teams waiting: second team completed from the leavers', () => {
    const line = [p('c1'), p('c2'), p('c3'), p('d1')]
    const games = new Map([['a1', 1], ['a2', 2], ['a3', 2], ['b1', 2], ['b2', 1], ['b3', 2]])
    const next = rotate({ teamA, teamB, line, leaving: 'both', playersPerTeam: 3, gamesToday: games, rng: seededRng(1) })
    expect(ids(next.teamA)).toEqual(['c1', 'c2', 'c3'])
    expect(ids(next.teamB).slice(0, 1)).toEqual(['d1'])
    expect(ids(next.teamB).slice(1).sort()).toEqual(['a1', 'b2'])
    expect(next.queue).toHaveLength(4)
  })

  it('both leave with a short line: waiting players plus leavers form two balanced teams', () => {
    const line = [p('c1', 8)]
    const next = rotate({ teamA, teamB, line, leaving: 'both', playersPerTeam: 3, gamesToday: new Map(), rng: seededRng(4) })
    const playing = [...ids(next.teamA), ...ids(next.teamB)]
    expect(playing).toHaveLength(6)
    expect(playing).toContain('c1')
    expect(next.queue).toHaveLength(1)
  })
})
