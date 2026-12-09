import type { EventType } from '@/lib/db'

export const EVENT_TEXT: Record<EventType, string> = {
  goal: 'Gol',
  own_goal: 'Gol contra',
  yellow_card: 'Cartão amarelo',
  red_card: 'Cartão vermelho',
  substitution: 'Substituição',
  removed: 'Saiu da partida',
}

export const EVENT_EMOJI: Record<EventType, string> = {
  goal: '⚽',
  own_goal: '🥅',
  yellow_card: '🟨',
  red_card: '🟥',
  substitution: '🔄',
  removed: '🚪',
}

interface DescribableEvent {
  type: EventType
  player_id: string | null
  in_player_id?: string | null
  assist_player_id?: string | null
}

/** One-line description of an event, e.g. "Gol: Ana (assist. Caio)". */
export function describeEvent(e: DescribableEvent, nameOf: (id: string | null | undefined) => string): string {
  const who =
    e.type === 'substitution' ? `sai ${nameOf(e.player_id)}, entra ${nameOf(e.in_player_id)}` : nameOf(e.player_id)
  const assist = e.assist_player_id ? ` (assist. ${nameOf(e.assist_player_id)})` : ''
  return `${EVENT_TEXT[e.type]}: ${who}${assist}`
}
