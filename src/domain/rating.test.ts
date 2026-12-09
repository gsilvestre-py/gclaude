import { describe, expect, it } from 'vitest'
import { clampStars, formatStars, starsLabel } from './rating'

describe('formatStars', () => {
  it('shows whole numbers without decimals and averages with one, Brazilian style', () => {
    expect(formatStars(3)).toBe('3')
    expect(formatStars(0)).toBe('0')
    expect(formatStars(3.25)).toBe('3,3')
    expect(formatStars(10 / 3)).toBe('3,3')
    expect(formatStars(2.96)).toBe('3')
  })
})

describe('clampStars', () => {
  it('rounds to the nearest half star within 0-5', () => {
    expect(clampStars(3.2)).toBe(3)
    expect(clampStars(3.3)).toBe(3.5)
    expect(clampStars(3.5)).toBe(3.5)
    expect(clampStars(-1)).toBe(0)
    expect(clampStars(7)).toBe(5)
  })
})

describe('starsLabel', () => {
  it('reads naturally in Portuguese', () => {
    expect(starsLabel(0.5)).toBe('meia estrela')
    expect(starsLabel(1)).toBe('1 estrela')
    expect(starsLabel(3.5)).toBe('3,5 estrelas')
    expect(starsLabel(0)).toBe('0 estrelas')
  })
})

