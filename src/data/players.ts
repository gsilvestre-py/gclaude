import { useQuery } from '@tanstack/react-query'
import { PHOTO_BUCKET, supabase } from '@/lib/supabase'
import type { Player, PlayerInput } from '@/lib/db'
import { keys } from './keys'

export function usePlayers(groupId: string) {
  return useQuery({
    queryKey: keys.players(groupId),
    enabled: !!groupId,
    queryFn: async (): Promise<Player[]> => {
      const { data, error } = await supabase.from('players').select('*').eq('group_id', groupId).order('name')
      if (error) throw error
      // numeric columns can arrive as strings depending on the client; keep them numbers.
      return (data as Player[]).map((p) => ({ ...p, stars: Number(p.stars) }))
    },
  })
}

/** Lookup table id -> player, for screens that show names from ids. */
export function usePlayerMap(groupId: string) {
  const query = usePlayers(groupId)
  const map = new Map((query.data ?? []).map((p) => [p.id, p]))
  return { ...query, map }
}

export async function savePlayer(groupId: string, input: PlayerInput, id?: string) {
  if (id) {
    const { error } = await supabase.from('players').update(input).eq('id', id)
    if (error) throw error
    return id
  }
  const newId = crypto.randomUUID()
  const { error } = await supabase.from('players').insert({ ...input, id: newId, group_id: groupId })
  if (error) throw error
  return newId
}

export async function deletePlayer(player: Player) {
  const { error } = await supabase.from('players').delete().eq('id', player.id)
  if (error) {
    // Blocked by a lineup: say so if it is today's teams rather than the history.
    if (error.code === '23503' && (await isInCurrentMatch(player.id))) {
      throw {
        code: 'P0001',
        message: `${player.name} está nos times montados ou em campo agora. Desfaça os times (ou encerre a partida) e tente de novo.`,
      }
    }
    throw error
  }
  if (player.photo_path) await supabase.storage.from(PHOTO_BUCKET).remove([player.photo_path])
}

/** Whether the player is in a match that is drawn but not started, or under way. */
async function isInCurrentMatch(playerId: string): Promise<boolean> {
  const { data: rows } = await supabase.from('match_players').select('match_id').eq('player_id', playerId)
  const matchIds = (rows ?? []).map((r: { match_id: string }) => r.match_id)
  if (matchIds.length === 0) return false
  const { data } = await supabase
    .from('matches')
    .select('id')
    .in('id', matchIds)
    .in('status', ['draft', 'in_progress', 'paused'])
    .limit(1)
  return (data ?? []).length > 0
}

const MAX_BYTES = 5 * 1024 * 1024

/** Resizes to at most 800px and re-encodes as JPEG. */
async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Não foi possível processar a imagem'))), 'image/jpeg', 0.82),
  )
}

export async function uploadPlayerPhoto(groupId: string, playerId: string, file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('A foto deve ser JPG, PNG ou WEBP.')
  if (file.size > MAX_BYTES) throw new Error('A foto deve ter no máximo 5 MB.')
  const blob = await compressImage(file)
  const path = `${groupId}/${playerId}-${Date.now()}.jpg`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

export async function removePhoto(path: string) {
  await supabase.storage.from(PHOTO_BUCKET).remove([path])
}
