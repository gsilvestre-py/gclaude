import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeftRight, Ban, CircleDot, Search, Shuffle, Square, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/form'
import { Avatar, Badge } from '@/components/ui/misc'
import { TeamName } from '@/components/ui/team-chip'
import { DRAW_MODES } from '@/domain/teams'
import type { Leaving } from '@/domain/rotation'
import type { DrawMode } from '@/domain/types'
import type { Player } from '@/lib/db'
import { StarRating } from '@/components/ui/stars'
import { CountStepper } from '@/components/ui/stepper'
import { cn, missingText } from '@/lib/utils'

export interface PickOption {
  player: Player
  hint?: ReactNode
}

/** A searchable list of players to choose one from. */
export function PickPlayerDialog({
  open,
  onClose,
  title,
  description,
  options,
  onPick,
  emptyText = 'Nenhum jogador disponível.',
  searchable = false,
  footer,
  busy = false,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  options: PickOption[]
  onPick: (player: Player) => void
  emptyText?: string
  searchable?: boolean
  footer?: ReactNode
  busy?: boolean
}) {
  const [term, setTerm] = useState('')
  const filtered = useMemo(() => {
    const t = term.trim().toLocaleLowerCase('pt-BR')
    return t ? options.filter((o) => o.player.name.toLocaleLowerCase('pt-BR').includes(t)) : options
  }, [options, term])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={title} description={description} footer={footer}>
      {searchable && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar" className="pl-9" />
        </div>
      )}
      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {filtered.map(({ player, hint }) => (
            <li key={player.id}>
              <button
                disabled={busy}
                onClick={() => onPick(player)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-muted disabled:opacity-50"
              >
                <Avatar name={player.name} path={player.photo_path} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{player.name}</span>
                  {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
                </span>
                <StarRating value={player.stars} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}

/** How many players to a team, then how to draw them. `pool` is how many can play. */
export function DrawModeDialog({
  open,
  onClose,
  onPick,
  size,
  onSizeChange,
  pool,
}: {
  open: boolean
  onClose: () => void
  onPick: (mode: DrawMode) => void
  size: number
  onSizeChange: (size: number) => void
  pool: number
}) {
  const enough = pool >= 2 * size
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Sortear times" description="Quantos jogam em cada time e como montar os times">
      <div className="flex flex-col gap-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-dashed border-tinta/20 p-3">
          <div>
            <p className="flex items-center gap-1.5 font-bold">
              <Users className="size-4 text-primary" /> Jogadores por time
            </p>
            <p className={cn('text-sm', enough ? 'text-muted-foreground' : 'font-semibold text-destructive')}>
              {enough
                ? `${pool} na fila · fica salvo para as próximas`
                : `${missingText(2 * size - pool)} para dois times de ${size}. Diminua ou espere chegar mais gente.`}
            </p>
          </div>
          <CountStepper
            value={size}
            onChange={onSizeChange}
            min={1}
            max={11}
            label="Jogadores por time"
            decreaseLabel="Um jogador a menos por time"
            increaseLabel="Um jogador a mais por time"
          />
        </div>
        {DRAW_MODES.map((mode) => (
          <button
            key={mode.value}
            onClick={() => onPick(mode.value)}
            disabled={!enough}
            className="flex gap-3 rounded-lg border-2 border-tinta p-3 text-left transition hover:bg-primary-soft/50 active:translate-x-0.5 active:translate-y-0.5 disabled:pointer-events-none disabled:opacity-50"
          >
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border-2 border-tinta bg-primary-soft text-primary">
              {mode.value === 'arrival' ? <Users className="size-5" /> : <Shuffle className="size-5" />}
            </span>
            <span>
              <span className="block font-display text-lg uppercase leading-tight tracking-wide">{mode.title}</span>
              <span className="text-sm text-muted-foreground">{mode.description}</span>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  )
}

export type PlayerAction = 'goal' | 'own_goal' | 'yellow_card' | 'red_card' | 'substitute' | 'removed'

export function PlayerActionDialog({
  player,
  onClose,
  onAction,
  busy,
}: {
  player: Player | null
  onClose: () => void
  onAction: (action: PlayerAction) => void
  busy: boolean
}) {
  const actions: { action: PlayerAction; label: string; icon: ReactNode; className?: string }[] = [
    { action: 'goal', label: 'Gol', icon: <span className="text-lg">⚽</span>, className: 'col-span-2 h-14 text-base bg-primary text-primary-foreground hover:bg-primary-hover border-transparent' },
    { action: 'own_goal', label: 'Gol contra', icon: <CircleDot className="text-destructive" /> },
    { action: 'substitute', label: 'Substituir', icon: <ArrowLeftRight /> },
    { action: 'yellow_card', label: 'Amarelo', icon: <Square className="fill-yellow-400 text-yellow-500" /> },
    { action: 'red_card', label: 'Vermelho', icon: <Square className="fill-red-600 text-red-600" /> },
    { action: 'removed', label: 'Tirar da partida', icon: <Ban />, className: 'col-span-2' },
  ]
  return (
    <Dialog open={!!player} onOpenChange={(o) => !o && onClose()} title={player?.name} description="Registrar lance">
      <div className="grid grid-cols-2 gap-2">
        {actions.map((a) => (
          <button
            key={a.action}
            disabled={busy}
            onClick={() => onAction(a.action)}
            className={cn(
              'flex h-12 items-center justify-center gap-2 rounded-lg border-2 border-tinta bg-card font-semibold transition hover:bg-muted active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-50 [&_svg]:size-5',
              a.className,
            )}
          >
            {a.icon}
            {a.label}
          </button>
        ))}
      </div>
    </Dialog>
  )
}

export function LeavingDialog({
  open,
  onClose,
  colorA,
  colorB,
  scoreA,
  scoreB,
  suggestion,
  onPick,
  busy,
}: {
  open: boolean
  onClose: () => void
  colorA: string
  colorB: string
  scoreA: number
  scoreB: number
  suggestion: Leaving | null
  onPick: (leaving: Leaving) => void
  busy: boolean
}) {
  const option = (value: Leaving, label: ReactNode) => (
    <Button
      key={value}
      size="lg"
      variant={suggestion === value ? 'primary' : 'outline'}
      disabled={busy}
      onClick={() => onPick(value)}
      className="justify-between"
    >
      <span className="flex items-center gap-2">{label}</span>
      {suggestion === value && <Badge className="bg-canarinho font-sans text-tinta normal-case tracking-normal">Sugerido</Badge>}
    </Button>
  )
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Quem sai?"
      description={
        <span className="flex items-center gap-2">
          Placar final: <TeamName color={colorA} /> {scoreA} x {scoreB} <TeamName color={colorB} />
        </span>
      }
    >
      <div className="flex flex-col gap-2">
        {option('A', <>Sai o <TeamName color={colorA} /></>)}
        {option('B', <>Sai o <TeamName color={colorB} /></>)}
        {option('both', 'Saem os dois times')}
        <p className="mt-2 text-xs text-muted-foreground">
          Entram os próximos da fila. Se faltar gente, o time é completado com quem jogou menos partidas hoje.
        </p>
      </div>
    </Dialog>
  )
}
