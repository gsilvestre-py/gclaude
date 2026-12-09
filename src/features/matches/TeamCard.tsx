import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/misc'
import { teamColor } from '@/domain/colors'
import { averageRating } from '@/domain/math'
import type { MatchEvent, Player } from '@/lib/db'
import { StarValue } from '@/components/ui/stars'
import { cn } from '@/lib/utils'

const EVENT_ICON: Partial<Record<MatchEvent['type'], string>> = {
  goal: '⚽',
  own_goal: '🥅',
  yellow_card: '🟨',
  red_card: '🟥',
}

/** Small icons with counts for a player's events in this match (⚽x2 🎯 🟨). */
export function PlayerEventIcons({ playerId, events }: { playerId: string; events: MatchEvent[] }) {
  const counts = new Map<string, number>()
  for (const e of events) {
    if (e.player_id === playerId && EVENT_ICON[e.type]) counts.set(EVENT_ICON[e.type]!, (counts.get(EVENT_ICON[e.type]!) ?? 0) + 1)
    if (e.assist_player_id === playerId) counts.set('🎯', (counts.get('🎯') ?? 0) + 1)
  }
  if (counts.size === 0) return null
  return (
    <span className="flex flex-wrap gap-1 text-xs">
      {[...counts].map(([icon, count]) => (
        <span key={icon} className="tabular">
          {icon}
          {count > 1 && <sup className="font-bold">{count}</sup>}
        </span>
      ))}
    </span>
  )
}

export function TeamCard({
  color,
  players,
  size,
  events = [],
  left = [],
  onPlayerClick,
  onComplete,
  score,
  headerExtra,
}: {
  color: string
  players: Player[]
  size: number
  events?: MatchEvent[]
  left?: { player: Player; reason: string }[]
  onPlayerClick?: (player: Player) => void
  onComplete?: () => void
  score?: number
  headerExtra?: ReactNode
}) {
  const c = teamColor(color)
  return (
    <div className="overflow-hidden rounded-card border-2 border-tinta bg-card shadow-[3px_3px_0_var(--color-tinta)]">
      <div className="flex items-center justify-between gap-2 px-4 py-3" style={{ background: c.bg, color: c.fg, borderBottom: '2px solid var(--color-tinta)' }}>
        <div>
          <p className="font-display text-xl uppercase leading-tight tracking-wide">Time {c.label}</p>
          <p className="text-xs font-semibold opacity-80">
            Média <StarValue value={averageRating(players)} /> · {players.length}/{size}
          </p>
        </div>
        {headerExtra}
        {score != null && <span className="font-display text-5xl leading-none tabular">{score}</span>}
      </div>
      <ul className="divide-y divide-tinta/10">
        {players.map((p) => (
          <li key={p.id}>
            <button
              disabled={!onPlayerClick}
              onClick={() => onPlayerClick?.(p)}
              className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left', onPlayerClick && 'transition hover:bg-muted')}
            >
              <Avatar name={p.name} path={p.photo_path} kit={{ shirt: c.bg, trim: c.fg }} className="size-9" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <PlayerEventIcons playerId={p.id} events={events} />
              </span>
              <StarValue value={p.stars} className="text-xs font-semibold text-muted-foreground" />
            </button>
          </li>
        ))}
        {Array.from({ length: Math.max(0, size - players.length) }, (_, i) => (
          <li key={`empty-${i}`} className="flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground">
            <span className="size-9 rounded-full border-2 border-dashed border-tinta/30" /> Vaga aberta
          </li>
        ))}
      </ul>
      {left.length > 0 && (
        <div className="border-t border-tinta/15 bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
          Saíram: {left.map((l) => `${l.player.name} (${l.reason})`).join(', ')}
        </div>
      )}
      {onComplete && players.length < size && (
        <div className="border-t border-tinta/15 p-3">
          <Button variant="outline" size="sm" className="w-full" onClick={onComplete}>
            <Plus /> Completar time ({players.length}/{size})
          </Button>
        </div>
      )}
    </div>
  )
}
