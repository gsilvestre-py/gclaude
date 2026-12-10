import { useQuery } from '@tanstack/react-query'
import { attendanceOrder, type Presence } from '@/domain/charge'
import { supabase } from '@/lib/supabase'
import type { MatchDay } from '@/lib/db'
import { keys } from './keys'

/**
 * Who was at the pelada (one or more match days), in the order they showed up: everyone
 * who arrived in the line, plus anyone who played and was taken off the line later.
 */
export function useAttendance(dayIds: readonly string[]) {
  return useQuery({
    queryKey: keys.attendance(dayIds),
    enabled: dayIds.length > 0,
    staleTime: 0,
    queryFn: async (): Promise<string[]> => {
      const [queue, matches] = await Promise.all([
        supabase.from('queue_entries').select('player_id, arrived_at').in('match_day_id', [...dayIds]),
        supabase.from('matches').select('id').in('match_day_id', [...dayIds]).in('status', ['in_progress', 'paused', 'finished']),
      ])
      if (queue.error) throw queue.error
      if (matches.error) throw matches.error
      const presences: Presence[] = (queue.data as { player_id: string; arrived_at: string }[]).map((q) => ({ playerId: q.player_id, at: q.arrived_at }))
      const matchIds = (matches.data as { id: string }[]).map((m) => m.id)
      if (matchIds.length > 0) {
        const lineup = await supabase.from('match_players').select('player_id, joined_at').in('match_id', matchIds)
        if (lineup.error) throw lineup.error
        for (const row of lineup.data as { player_id: string; joined_at: string }[]) presences.push({ playerId: row.player_id, at: row.joined_at })
      }
      return attendanceOrder(presences)
    },
  })
}

/** The group's most recently closed pelada, for its lista de cobrança after closing. */
export function useLastClosedDay(groupId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.lastClosedDay(groupId),
    enabled: enabled && !!groupId,
    staleTime: 0,
    queryFn: async (): Promise<MatchDay | null> => {
      const { data, error } = await supabase
        .from('match_days')
        .select('*')
        .eq('group_id', groupId)
        .eq('status', 'closed')
        .order('closed_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data as MatchDay | null
    },
  })
}
