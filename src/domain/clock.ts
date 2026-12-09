/** The clock fields of a match row. */
export interface MatchClock {
  period_minutes: number
  period_elapsed_seconds: number
  running_since: string | null
}

/** Seconds played in the current period at `nowMs`, capped at the period length. */
export function elapsedSeconds(clock: MatchClock, nowMs: number): number {
  const running = clock.running_since ? Math.max(0, Math.floor((nowMs - Date.parse(clock.running_since)) / 1000)) : 0
  return Math.min(clock.period_elapsed_seconds + running, clock.period_minutes * 60)
}

export function remainingSeconds(clock: MatchClock, nowMs: number): number {
  return clock.period_minutes * 60 - elapsedSeconds(clock, nowMs)
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** Minute label for an event, e.g. "1º T 07'". */
export function eventMinute(period: number, matchSecond: number, periods: number): string {
  const minute = `${Math.floor(matchSecond / 60) + 1}'`
  return periods > 1 ? `${period}º T ${minute}` : minute
}
