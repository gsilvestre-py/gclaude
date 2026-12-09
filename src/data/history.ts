import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import type { Match, MatchEvent, MatchPlayer } from '@/lib/db'
import type { PlayerMatchStat } from '@/domain/stats'
import { keys } from './keys'

export interface DateRange {
  from: Date
  to: Date
}

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString()
const endOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).toISOString()

/** Local dates (yyyy-MM-dd) that have at least one finished match. */
export function useMatchDates(groupId: string) {
  return useQuery({
    queryKey: keys.matchDates(groupId),
    enabled: !!groupId,
    queryFn: async (): Promise<Date[]> => {
      const { data, error } = await supabase
        .from('matches')
        .select('finished_at')
        .eq('group_id', groupId)
        .eq('status', 'finished')
        .not('finished_at', 'is', null)
      if (error) throw error
      const days = new Set((data as { finished_at: string }[]).map((m) => format(new Date(m.finished_at), 'yyyy-MM-dd')))
      return [...days].sort().map((d) => {
        const [y, m, day] = d.split('-').map(Number)
        return new Date(y, m - 1, day)
      })
    },
  })
}

export function useFinishedMatches(groupId: string, range: DateRange) {
  const from = startOf(range.from)
  const to = endOf(range.to)
  return useQuery({
    queryKey: keys.history(groupId, from, to),
    enabled: !!groupId,
    queryFn: async (): Promise<Match[]> => {
      const { data, error } = await supabase
        .from('matches')
        .select('*')
        .eq('group_id', groupId)
        .eq('status', 'finished')
        .gte('finished_at', from)
        .lte('finished_at', to)
        .order('finished_at', { ascending: false })
      if (error) throw error
      return data as Match[]
    },
  })
}

export function useMatchDetail(matchId: string | null) {
  return useQuery({
    queryKey: keys.matchDetail(matchId ?? ''),
    enabled: !!matchId,
    queryFn: async () => {
      const [match, lineup, events] = await Promise.all([
        supabase.from('matches').select('*').eq('id', matchId!).single(),
        supabase.from('match_players').select('*').eq('match_id', matchId!),
        supabase.from('match_events').select('*').eq('match_id', matchId!).order('created_at'),
      ])
      if (match.error) throw match.error
      if (lineup.error) throw lineup.error
      if (events.error) throw events.error
      return { match: match.data as Match, lineup: lineup.data as MatchPlayer[], events: events.data as MatchEvent[] }
    },
  })
}

export function usePlayerStats(groupId: string, range: DateRange) {
  const from = startOf(range.from)
  const to = endOf(range.to)
  return useQuery({
    queryKey: keys.stats(groupId, from, to),
    enabled: !!groupId,
    queryFn: async (): Promise<PlayerMatchStat[]> => {
      const { data, error } = await supabase
        .from('player_match_stats')
        .select('*')
        .eq('group_id', groupId)
        .gte('finished_at', from)
        .lte('finished_at', to)
      if (error) throw error
      return data as PlayerMatchStat[]
    },
  })
}

export async function updateEvent(eventId: string, patch: Partial<Pick<MatchEvent, 'type' | 'player_id' | 'assist_player_id'>>) {
  const { error } = await supabase.from('match_events').update(patch).eq('id', eventId)
  if (error) throw error
}

/**
 * Deletes finished matches for good. Their lineups and events go with them, so stats
 * and ranking no longer count them. Returns how many were deleted.
 */
export async function deleteMatches(matchIds: string[]): Promise<number> {
  const { data, error } = await supabase.from('matches').delete().in('id', matchIds).eq('status', 'finished').select('id')
  if (error) throw error
  // Row security hides the rows from non-admins instead of failing.
  if (matchIds.length > 0 && data.length === 0) throw { code: '42501' }
  return data.length
}

export async function deleteEvent(eventId: string) {
  const { error } = await supabase.from('match_events').delete().eq('id', eventId)
  if (error) throw error
}
