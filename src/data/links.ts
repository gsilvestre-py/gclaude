import { useQuery } from '@tanstack/react-query'
import { supabase, supabaseAnonKey, supabaseUrl } from '@/lib/supabase'
import type { MatchDayGuest, MatchDayLink } from '@/lib/db'
import { keys } from './keys'

/** The day's current link da mesa (admins only), or null. */
export function useMatchLink(dayId: string | undefined) {
  return useQuery({
    queryKey: keys.matchLink(dayId ?? ''),
    enabled: !!dayId,
    queryFn: async (): Promise<MatchDayLink | null> => {
      const { data, error } = await supabase
        .from('match_day_links')
        .select('*')
        .eq('match_day_id', dayId!)
        .is('revoked_at', null)
        .maybeSingle()
      if (error) throw error
      return data as MatchDayLink | null
    },
  })
}

/** Devices that joined the day through the link (admins see all of them). */
export function useDayGuests(dayId: string | undefined) {
  return useQuery({
    queryKey: keys.dayGuests(dayId ?? ''),
    enabled: !!dayId,
    queryFn: async (): Promise<MatchDayGuest[]> => {
      const { data, error } = await supabase
        .from('match_day_guests')
        .select('*')
        .eq('match_day_id', dayId!)
        .order('joined_at')
      if (error) throw error
      return data as MatchDayGuest[]
    },
  })
}

/**
 * Whether the Supabase project lets visitors in without an account (Authentication →
 * Sign In / Providers → Anonymous). The link da mesa needs it. undefined while unknown.
 */
export function useAnonymousSignInsEnabled() {
  return useQuery({
    queryKey: ['auth-settings'],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<boolean | undefined> => {
      const res = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseAnonKey } })
      if (!res.ok) return undefined
      const settings = (await res.json()) as { external?: { anonymous_users?: boolean } }
      return settings.external?.anonymous_users
    },
  })
}

export function mesaUrl(token: string) {
  return `${window.location.origin}/mesa/${token}`
}
