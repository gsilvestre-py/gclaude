import { supabase } from '@/lib/supabase'
import type { MatchDay } from '@/lib/db'

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}

export const rpc = {
  openMatchDay: (groupId: string, date: string) =>
    call<MatchDay>('get_or_open_match_day', { p_group: groupId, p_date: date }),
  addToQueue: (dayId: string, playerId: string) => call<void>('add_to_queue', { p_day: dayId, p_player: playerId }),
  reorderQueue: (dayId: string, playerIds: string[]) =>
    call<void>('reorder_queue', { p_day: dayId, p_player_ids: playerIds }),
  saveDraft: (args: { dayId: string; teamA: string[]; teamB: string[]; colorA: string; colorB: string; mode: string }) =>
    call<string>('save_draft_match', {
      p_day: args.dayId,
      p_team_a: args.teamA,
      p_team_b: args.teamB,
      p_team_a_color: args.colorA,
      p_team_b_color: args.colorB,
      p_draw_mode: args.mode,
    }),
  startMatch: (matchId: string, periodMinutes: number) =>
    call<void>('start_match', { p_match: matchId, p_period_minutes: periodMinutes }),
  clock: (matchId: string, action: 'pause' | 'resume' | 'next_period') =>
    call<void>('set_match_clock', { p_match: matchId, p_action: action }),
  recordEvent: (matchId: string, type: string, playerId: string, assistId: string | null = null) =>
    call<string>('record_event', { p_match: matchId, p_type: type, p_player: playerId, p_assist: assistId }),
  undoLastEvent: (matchId: string) => call<string>('undo_last_event', { p_match: matchId }),
  substitute: (matchId: string, outId: string, inId: string) =>
    call<void>('substitute_player', { p_match: matchId, p_out: outId, p_in: inId }),
  finishMatch: (matchId: string) => call<void>('finish_match', { p_match: matchId }),
  closeDay: (dayId: string) => call<void>('close_match_day', { p_day: dayId }),
}
