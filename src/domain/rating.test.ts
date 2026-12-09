import { describe, expect, it } from 'vitest'
import { formatStars } from './rating'

describe('formatStars', () => {
  it('shows whole numbers without decimals and averages with one, Brazilian style', () => {
    expect(formatStars(3)).toBe('3')
    expect(formatStars(0)).toBe('0')
    expect(formatStars(3.25)).toBe('3,3')
    expect(formatStars(10 / 3)).toBe('3,3')
    expect(formatStars(2.96)).toBe('3')
  })
})
