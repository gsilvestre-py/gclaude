import { useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronDown, ChevronUp, DoorClosed, ListOrdered, ReceiptText, Shuffle, UserPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Avatar, Badge, EmptyState } from '@/components/ui/misc'
import { StarRating } from '@/components/ui/stars'
import { useLastClosedDay } from '@/data/attendance'
import { ChargeListDialog } from '@/features/charge/ChargeListDialog'
import { peladaLabel } from '@/features/charge/label'
import { capitalizeFirst, missingText, plural } from '@/lib/utils'
import { PickPlayerDialog } from './dialogs'
import type { useMatchActions } from './useMatchActions'
import type { MatchState } from './useMatchState'

export function QueueTab({
  state,
  actions,
  canRun,
  isAdmin,
  onDraw,
}: {
  state: MatchState
  actions: ReturnType<typeof useMatchActions>
  /** May run the day: admins and guests who came through the link da mesa. */
  canRun: boolean
  /** Closing the pelada stays with the group's admins. */
  isAdmin: boolean
  onDraw: () => void
}) {
  const { day, line, match, group, gamesToday } = state
  const [arrivalOpen, setArrivalOpen] = useState(false)
  const [charge, setCharge] = useState<{ dayIds: string[]; label: string } | null>(null)
  // After the pelada is closed, its lista de cobrança stays one tap away.
  const lastClosed = useLastClosedDay(group.id, isAdmin && !day)
  const n = group.players_per_team
  const inQueue = new Set(state.queueOrder)
  const notArrived = state.players.filter((p) => p.is_active && !inQueue.has(p.id))
  const onPitch = [...state.teamA, ...state.teamB]
  const matchRunning = match && match.status !== 'draft'
  const drawPool = match?.status === 'draft' ? state.queueOrder.length : line.length
  // At least one player a team: the number per team can be lowered when drawing.
  const canDraw = !matchRunning && drawPool >= 2

  const arrivalDialog = (
    <PickPlayerDialog
      open={arrivalOpen}
      onClose={() => setArrivalOpen(false)}
      title="Marcar chegada"
      description="Toque nos jogadores na ordem em que chegaram. Cada um vai para o fim da fila."
      searchable
      busy={actions.busy}
      options={notArrived.map((p) => ({ player: p, hint: p.positions.join(', ') || undefined }))}
      onPick={(p) => void actions.addArrival(p)}
      emptyText="Todos os peladeiros ativos já estão na lista."
      footer={<Button onClick={() => setArrivalOpen(false)}>Pronto</Button>}
    />
  )
  const chargeDialog = charge && (
    <ChargeListDialog open onClose={() => setCharge(null)} groupId={group.id} dayIds={charge.dayIds} label={charge.label} />
  )

  if (!day) {
    return (
      <>
        <EmptyState
          icon={<ListOrdered />}
          title="Nenhuma pelada aberta"
          description="Marque a chegada dos jogadores para abrir a pelada de hoje. A ordem da lista define quem joga primeiro."
          action={
            canRun && (
              <Button onClick={() => setArrivalOpen(true)} disabled={state.players.length === 0}>
                <UserPlus /> Marcar chegada
              </Button>
            )
          }
        />
        {state.players.length === 0 && isAdmin && (
          <p className="mt-3 text-center text-sm text-muted-foreground">Cadastre os peladeiros primeiro, na aba Peladeiros.</p>
        )}
        {isAdmin && lastClosed.data && (
          <div className="mt-4 flex flex-col items-center gap-1">
            <Button variant="outline" onClick={() => setCharge({ dayIds: [lastClosed.data!.id], label: peladaLabel(lastClosed.data!.played_on) })}>
              <ReceiptText /> Lista de cobrança
            </Button>
            <p className="text-xs text-muted-foreground">Da última pelada: {peladaLabel(lastClosed.data.played_on).replace('Pelada de ', '')}</p>
          </div>
        )}
        {arrivalDialog}
        {chargeDialog}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-4 sm:pt-5">
          <div>
            <p className="font-bold">
              {capitalizeFirst(format(new Date(`${day.played_on}T12:00:00`), "EEEE, dd 'de' MMMM", { locale: ptBR }))}
            </p>
            <p className="text-sm text-muted-foreground">
              {line.length} na fila · {onPitch.length} em campo · times de {n}
            </p>
          </div>
          {canRun && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setArrivalOpen(true)}>
                <UserPlus /> Marcar chegada
              </Button>
              <Button onClick={onDraw} disabled={!canDraw || actions.busy} title={canDraw ? undefined : 'Precisa de pelo menos 2 jogadores e nenhuma partida em andamento'}>
                <Shuffle /> Sortear times
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {!matchRunning && canRun && drawPool < 2 * n && (
        <p className="text-sm text-muted-foreground">
          {missingText(2 * n - drawPool)} para sortear dois times de {n}. Ao sortear, dá para diminuir os times.
        </p>
      )}

      {onPitch.length > 0 && (
        <div>
          <h3 className="mb-2 font-type text-xs uppercase tracking-wide text-muted-foreground">{match?.status === 'draft' ? 'Escalados' : 'Em campo'}</h3>
          <div className="flex flex-wrap gap-1.5">
            {onPitch.map((p) => (
              <Badge key={p.id} variant="dark" className="py-1">
                {p.name}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-2 font-type text-xs uppercase tracking-wide text-muted-foreground">Fila de espera</h3>
        {line.length === 0 ? (
          <p className="rounded-card border-2 border-dashed border-tinta/35 bg-card/70 p-6 text-center text-sm text-muted-foreground">
            Ninguém esperando.
          </p>
        ) : (
          <ol className="divide-y divide-tinta/10 overflow-hidden rounded-card border-2 border-tinta bg-card shadow-[3px_3px_0_var(--color-tinta)]">
            {line.map((p, index) => {
              const games = gamesToday.get(p.id) ?? 0
              return (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-6 text-center font-display text-lg text-muted-foreground tabular">{p.place}</span>
                  <Avatar name={p.name} path={p.photo_path} className="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <StarRating value={p.stars} />
                      {games > 0 && <span>· {plural(games, 'jogo')} hoje</span>}
                    </span>
                  </span>
                  {canRun && (
                    <span className="flex items-center">
                      <Button size="icon" variant="ghost" aria-label="Subir" disabled={index === 0 || actions.busy} onClick={() => actions.moveInLine(p.id, -1)}>
                        <ChevronUp />
                      </Button>
                      <Button size="icon" variant="ghost" aria-label="Descer" disabled={index === line.length - 1 || actions.busy} onClick={() => actions.moveInLine(p.id, 1)}>
                        <ChevronDown />
                      </Button>
                      <Button size="icon" variant="ghost" aria-label={`Tirar ${p.name} da lista`} disabled={actions.busy} onClick={() => actions.removeArrival(p)}>
                        <X className="text-destructive" />
                      </Button>
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </div>

      {isAdmin && (
        <div className="flex flex-col items-center gap-1">
          <Button variant="outline" onClick={() => setCharge({ dayIds: [day.id], label: peladaLabel(day.played_on) })}>
            <ReceiptText /> Lista de cobrança
          </Button>
          <Button variant="ghost" className="text-muted-foreground" onClick={actions.closeDay} disabled={!!matchRunning || actions.busy}>
            <DoorClosed /> Encerrar a pelada de hoje
          </Button>
        </div>
      )}
      {arrivalDialog}
      {chargeDialog}
    </div>
  )
}
