import { describe, expect, it } from 'vitest'
import { computeRating, starsFor, type Attributes } from './rating'

const attrs: Attributes = {
  pace: 8, shooting: 7, passing: 6, dribbling: 9, defending: 4, physical: 6,
  reach: 9, distribution: 8, positioning: 8, reflexes: 9, elasticity: 9,
}

describe('computeRating', () => {
  it('uses outfield attributes for outfield players', () => {
    expect(computeRating(['Meio'], attrs)).toBe(6.7)
  })
  it('uses goalkeeper attributes when Goleiro is a position', () => {
    expect(computeRating(['Goleiro', 'Zagueiro Direito'], attrs)).toBe(8.2)
  })
  it('maps to stars', () => {
    expect(starsFor(6.7)).toBe(3)
    expect(starsFor(10)).toBe(5)
    expect(starsFor(1)).toBe(1)
  })
})
