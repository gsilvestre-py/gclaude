import { describe, expect, it } from 'vitest'
import { elapsedSeconds, eventMinute, formatClock, remainingSeconds } from './clock'

describe('clock', () => {
  const now = Date.parse('2026-12-09T20:10:00Z')

  it('adds the running stretch to the stored seconds', () => {
    const clock = { period_minutes: 10, period_elapsed_seconds: 120, running_since: '2026-12-09T20:09:00Z' }
    expect(elapsedSeconds(clock, now)).toBe(180)
    expect(remainingSeconds(clock, now)).toBe(420)
  })

  it('stops at the period length and while paused', () => {
    expect(elapsedSeconds({ period_minutes: 1, period_elapsed_seconds: 30, running_since: '2026-12-09T20:00:00Z' }, now)).toBe(60)
    expect(elapsedSeconds({ period_minutes: 10, period_elapsed_seconds: 30, running_since: null }, now)).toBe(30)
  })

  it('formats', () => {
    expect(formatClock(605)).toBe('10:05')
    expect(formatClock(-3)).toBe('00:00')
    expect(eventMinute(2, 125, 2)).toBe("2º T 3'")
    expect(eventMinute(1, 0, 1)).toBe("1'")
  })
})
