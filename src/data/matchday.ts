import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Match, MatchDay, MatchEvent, MatchPlayer, QueueEntry } from '@/lib/db'
import { keys } from './keys'

export function useOpenMatchDay(groupId: string) {
  return useQuery({
    queryKey: keys.openDay(groupId),
    enabled: !!groupId,
    queryFn: async (): Promise<MatchDay | null> => {
      const { data, error } = await supabase
        .from('match_days')
        .select('*')
        .eq('group_id', groupId)
        .eq('status', 'open')
        .maybeSingle()
      if (error) throw error
      return data as MatchDay | null
    },
  })
}

export function useQueue(dayId: string | undefined) {
  return useQuery({
    queryKey: keys.queue(dayId ?? ''),
    enabled: !!dayId,
    queryFn: async (): Promise<QueueEntry[]> => {
      const { data, error } = await supabase
        .from('queue_entries')
        .select('*')
        .eq('match_day_id', dayId!)
        .order('position')
      if (error) throw error
      return data as QueueEntry[]
    },
  })
}

/** The day's draft or running match, if any. */
export function useActiveMatch(dayId: string | undefined) {
  return useQuery({
    queryKey: keys.activeMatch(dayId ?? ''),
    enabled: !!dayId,
    queryFn: async (): Promise<Match | null> => {
      const { data, error } = await supabase
        .from('matches')
        .select('*')
        .eq('match_day_id', dayId!)
        .in('status', ['draft', 'in_progress', 'paused'])
        .maybeSingle()
      if (error) throw error
      return data as Match | null
    },
  })
}

/** The day's most recent finished match (to set up the next one after it). */
export function useLastFinishedMatch(dayId: string | undefined) {
  return useQuery({
    queryKey: keys.lastFinished(dayId ?? ''),
    enabled: !!dayId,
    queryFn: async (): Promise<Match | null> => {
      const { data, error } = await supabase
        .from('matches')
        .select('*')
        .eq('match_day_id', dayId!)
        .eq('status', 'finished')
        .order('finished_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data as Match | null
    },
  })
}

export function useLineup(matchId: string | undefined) {
  return useQuery({
    queryKey: keys.lineup(matchId ?? ''),
    enabled: !!matchId,
    queryFn: async (): Promise<MatchPlayer[]> => {
      const { data, error } = await supabase.from('match_players').select('*').eq('match_id', matchId!)
      if (error) throw error
      return data as MatchPlayer[]
    },
  })
}

export function useMatchEvents(matchId: string | undefined) {
  return useQuery({
    queryKey: keys.events(matchId ?? ''),
    enabled: !!matchId,
    queryFn: async (): Promise<MatchEvent[]> => {
      const { data, error } = await supabase
        .from('match_events')
        .select('*')
        .eq('match_id', matchId!)
        .order('created_at')
      if (error) throw error
      return data as MatchEvent[]
    },
  })
}

/** How many finished matches each player played on this day. */
export function useDayGames(dayId: string | undefined) {
  return useQuery({
    queryKey: keys.dayGames(dayId ?? ''),
    enabled: !!dayId,
    queryFn: () => fetchDayGames(dayId!),
  })
}

/** Fresh count of matches played today per player (bypasses the cache). */
export async function fetchDayGames(dayId: string): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from('match_players')
    .select('player_id, matches!inner(match_day_id, status)')
    .eq('matches.match_day_id', dayId)
    .eq('matches.status', 'finished')
  if (error) throw error
  const counts = new Map<string, number>()
  for (const row of data as { player_id: string }[]) counts.set(row.player_id, (counts.get(row.player_id) ?? 0) + 1)
  return counts
}

export async function fetchLineup(matchId: string): Promise<MatchPlayer[]> {
  const { data, error } = await supabase.from('match_players').select('*').eq('match_id', matchId)
  if (error) throw error
  return data as MatchPlayer[]
}

export async function removeFromQueue(dayId: string, playerId: string) {
  const { error } = await supabase.from('queue_entries').delete().eq('match_day_id', dayId).eq('player_id', playerId)
  if (error) throw error
}

export async function updateMatch(matchId: string, patch: Record<string, unknown>) {
  const { error } = await supabase.from('matches').update(patch).eq('id', matchId)
  if (error) throw error
}

export async function fetchMatch(matchId: string): Promise<Match> {
  const { data, error } = await supabase.from('matches').select('*').eq('id', matchId).single()
  if (error) throw error
  return data as Match
}
