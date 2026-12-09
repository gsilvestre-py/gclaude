import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseUrl = url ?? 'http://localhost:54321'
export const supabaseAnonKey = anonKey ?? 'missing-anon-key'

export const isSupabaseConfigured = Boolean(url && anonKey)

// A placeholder keeps imports working when the app is opened without configuration;
// the app shows a setup screen instead of calling it.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: true, autoRefreshToken: true },
})

export const PHOTO_BUCKET = 'player-photos'

export function photoUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl
}
