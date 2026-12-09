import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { invalidatedBy } from './keys'

/** Keeps every device in sync: any change in the group refreshes the affected screens. */
export function useGroupRealtime(groupId: string) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!groupId) return
    const pending = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      for (const prefix of pending) queryClient.invalidateQueries({ queryKey: [prefix] })
      pending.clear()
    }
    const onChange = (table: string) => {
      for (const prefix of invalidatedBy[table] ?? []) pending.add(prefix)
      clearTimeout(timer)
      timer = setTimeout(flush, 150)
    }

    let channel = supabase.channel(`group:${groupId}`)
    for (const table of Object.keys(invalidatedBy)) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `group_id=eq.${groupId}` },
        () => onChange(table),
      )
    }
    channel.subscribe()
    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [groupId, queryClient])
}

/** Refresh everything that depends on match state after a local change. */
export function useRefreshMatch() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all(
      ['queue', 'active-match', 'last-finished', 'lineup', 'events', 'day-games', 'match-day'].map((prefix) =>
        queryClient.invalidateQueries({ queryKey: [prefix] }),
      ),
    )
}
