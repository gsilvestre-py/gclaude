import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { format, isSameDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'
import { CalendarClock, ChevronRight, Pencil, ReceiptText, Trash2 } from 'lucide-react'
import { DateRangeFilter, defaultRange } from '@/components/DateRangeFilter'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Dialog } from '@/components/ui/dialog'
import { Field, Select } from '@/components/ui/form'
import { Avatar, Badge, EmptyState, PageHeader, PageLoader, Spinner } from '@/components/ui/misc'
import { TeamName } from '@/components/ui/team-chip'
import { eventMinute } from '@/domain/clock'
import { teamColor } from '@/domain/colors'
import { useCurrentGroup } from '@/data/group-context'
import { deleteEvent, deleteMatches, updateEvent, useFinishedMatches, useMatchDates, useMatchDetail, type DateRange } from '@/data/history'
import { keys } from '@/data/keys'
import { usePlayerMap } from '@/data/players'
import type { Match, MatchEvent, MatchPlayer, Player } from '@/lib/db'
import { errorMessage, plural } from '@/lib/utils'
import { EVENT_EMOJI, EVENT_TEXT } from '@/features/matches/events'
import { ChargeListDialog } from '@/features/charge/ChargeListDialog'
import { peladaLabel } from '@/features/charge/label'

/** "09/12/2026", or "09/12 a 15/12/2026" for a longer period. */
function periodLabel({ from, to }: DateRange) {
  const end = format(to, 'dd/MM/yyyy')
  if (format(from, 'yyyy-MM-dd') === format(to, 'yyyy-MM-dd')) return end
  return `${format(from, from.getFullYear() === to.getFullYear() ? 'dd/MM' : 'dd/MM/yyyy')} a ${end}`
}

/**
 * After deleting matches every screen that counts them must refresh. The deleted
 * matches' own detail queries are dropped instead: there is nothing left to fetch.
 */
function useRefreshAfterDelete() {
  const queryClient = useQueryClient()
  return (deletedIds: string[]) => {
    for (const id of deletedIds) queryClient.removeQueries({ queryKey: keys.matchDetail(id) })
    return queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== keys.matchDetail('')[0] })
  }
}

export function HistoryPage() {
  const { group, isAdmin } = useCurrentGroup()
  const dates = useMatchDates(group.id)
  const [range, setRange] = useState<DateRange | null>(null)
  const effective = range ?? defaultRange(dates.data)
  const matches = useFinishedMatches(group.id, effective)
  const [openId, setOpenId] = useState<string | null>(null)
  const confirm = useConfirm()
  const refreshAfterDelete = useRefreshAfterDelete()
  const [deleting, setDeleting] = useState(false)
  const shown = matches.data ?? []
  const [chargeOpen, setChargeOpen] = useState(false)
  // The lista de cobrança is per pelada: offered when one day is picked.
  const oneDay = isSameDay(effective.from, effective.to)
  const dayIds = [...new Set(shown.map((m) => m.match_day_id).filter((id): id is string => !!id))]

  const deleteShown = async () => {
    const count = shown.length
    const ok = await confirm({
      title: count === 1 ? 'Excluir a partida deste período?' : `Excluir as ${count} partidas deste período?`,
      description: `${count === 1 ? `A partida de ${periodLabel(effective)} sai` : `As ${count} partidas de ${periodLabel(effective)} saem`} do histórico, com placar, lances e estatísticas. O ranking é recalculado. Não dá para desfazer.`,
      confirmLabel: count === 1 ? 'Excluir partida' : `Excluir ${count} partidas`,
      destructive: true,
    })
    if (!ok) return
    setDeleting(true)
    try {
      const ids = shown.map((m) => m.id)
      const deleted = await deleteMatches(ids)
      await refreshAfterDelete(ids)
      setRange(null)
      toast.success(`${plural(deleted, 'partida excluída', 'partidas excluídas')}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  if (dates.isLoading) return <PageLoader />

  return (
    <>
      <PageHeader title="Histórico" description="Partidas encerradas" />
      <DateRangeFilter value={effective} onChange={setRange} daysWithMatches={dates.data ?? []} />
      {matches.isLoading ? (
        <PageLoader />
      ) : (matches.data ?? []).length === 0 ? (
        <EmptyState icon={<CalendarClock />} title="Nenhuma partida neste período" description="As partidas encerradas aparecem aqui. Os dias destacados no calendário têm jogos." />
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((m) => (
            <MatchRow key={m.id} match={m} onOpen={() => setOpenId(m.id)} />
          ))}
          {isAdmin && oneDay && dayIds.length > 0 && (
            <Button variant="outline" className="mt-2 self-center" onClick={() => setChargeOpen(true)}>
              <ReceiptText /> Lista de cobrança do dia
            </Button>
          )}
          {isAdmin && (
            <Button variant="ghost" className="mt-2 self-center text-destructive" onClick={deleteShown} disabled={deleting}>
              <Trash2 /> {shown.length === 1 ? 'Excluir a partida deste período' : `Excluir as ${shown.length} partidas deste período`}
            </Button>
          )}
        </div>
      )}
      {openId && <MatchDetailDialog matchId={openId} onClose={() => setOpenId(null)} />}
      {chargeOpen && <ChargeListDialog open onClose={() => setChargeOpen(false)} groupId={group.id} dayIds={dayIds} label={peladaLabel(effective.from)} />}
    </>
  )
}

function MatchRow({ match, onOpen }: { match: Match; onOpen: () => void }) {
  const aWon = match.team_a_score > match.team_b_score
  const bWon = match.team_b_score > match.team_a_score
  return (
    <button onClick={onOpen} className="flex items-center gap-3 rounded-card border-2 border-tinta bg-card p-3 text-left shadow-[2px_2px_0_var(--color-tinta)] transition active:translate-x-0.5 active:translate-y-0.5 active:shadow-none sm:p-4">
      <div className="w-12 shrink-0 text-center sm:w-14">
        <p className="text-xs font-semibold uppercase text-muted-foreground">{format(new Date(match.finished_at!), 'dd MMM', { locale: ptBR })}</p>
        <p className="font-type text-sm tabular">{format(new Date(match.finished_at!), 'HH:mm')}</p>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 sm:gap-4">
        <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5 text-sm font-semibold sm:gap-2 sm:text-base">
          {aWon && <Badge variant="win">V</Badge>}
          <TeamName color={match.team_a_color} />
        </span>
        <span className="shrink-0 whitespace-nowrap rounded-lg bg-tinta px-2 py-0.5 font-display text-xl text-canarinho tabular sm:px-3 sm:text-2xl">
          {match.team_a_score} x {match.team_b_score}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold sm:gap-2 sm:text-base">
          <TeamName color={match.team_b_color} />
          {bWon && <Badge variant="win">V</Badge>}
        </span>
      </div>
      {!aWon && !bWon && <Badge variant="draw" className="hidden sm:inline-flex">Empate</Badge>}
      <ChevronRight className="hidden size-5 shrink-0 text-muted-foreground sm:block" />
    </button>
  )
}


function MatchDetailDialog({ matchId, onClose }: { matchId: string; onClose: () => void }) {
  const { group, isAdmin } = useCurrentGroup()
  const { map } = usePlayerMap(group.id)
  const detail = useMatchDetail(matchId)
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [editing, setEditing] = useState(false)
  const [editEvent, setEditEvent] = useState<MatchEvent | null>(null)
  const refreshAfterDelete = useRefreshAfterDelete()
  const [deleting, setDeleting] = useState(false)

  const deleteMatch = async () => {
    const ok = await confirm({
      title: 'Excluir esta partida?',
      description: 'Ela sai do histórico, com placar, lances e estatísticas. O ranking é recalculado. Não dá para desfazer.',
      confirmLabel: 'Excluir partida',
      destructive: true,
    })
    if (!ok) return
    setDeleting(true)
    try {
      await deleteMatches([matchId])
      onClose()
      await refreshAfterDelete([matchId])
      toast.success('Partida excluída.')
    } catch (err) {
      toast.error(errorMessage(err))
      setDeleting(false)
    }
  }

  const refresh = () =>
    Promise.all(['match', 'history', 'stats'].map((k) => queryClient.invalidateQueries({ queryKey: [k] })))

  const remove = async (event: MatchEvent) => {
    const ok = await confirm({
      title: 'Remover este lance?',
      description: 'O placar e o resultado da partida são recalculados.',
      confirmLabel: 'Remover',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteEvent(event.id)
      await refresh()
      toast.success('Lance removido. Placar recalculado.')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const data = detail.data
  const name = (id: string | null) => (id ? map.get(id)?.name ?? '?' : '')

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Detalhes da partida"
      description={data?.match.finished_at && format(new Date(data.match.finished_at), "dd 'de' MMMM 'de' yyyy 'às' HH:mm", { locale: ptBR })}
      className="sm:max-w-2xl"
    >
      {!data ? (
        <div className="flex justify-center py-10">
          <Spinner className="size-8" />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-center gap-4 rounded-lg border-2 border-tinta bg-tinta py-4 text-secondary-foreground">
            <TeamName color={data.match.team_a_color} className="font-semibold" />
            <span className="whitespace-nowrap font-display text-4xl text-canarinho tabular">
              {data.match.team_a_score} x {data.match.team_b_score}
            </span>
            <TeamName color={data.match.team_b_color} className="font-semibold" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {(['A', 'B'] as const).map((team) => (
              <Lineup key={team} team={team} match={data.match} rows={data.lineup} players={map} />
            ))}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display text-lg uppercase tracking-wide">Lances</h3>
              {isAdmin && (
                <Button size="sm" variant={editing ? 'primary' : 'outline'} onClick={() => setEditing(!editing)}>
                  <Pencil /> {editing ? 'Concluir edição' : 'Editar'}
                </Button>
              )}
            </div>
            {data.events.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum lance registrado.</p>
            ) : (
              <ol className="divide-y divide-tinta/10 rounded-lg border-2 border-tinta">
                {data.events.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <Badge variant="outline" className="w-16 justify-center">
                      {eventMinute(e.period, e.match_second, data.match.number_of_periods)}
                    </Badge>
                    <span className="min-w-0 flex-1">
                      <strong>{EVENT_EMOJI[e.type]} {EVENT_TEXT[e.type]}</strong>{' '}
                      {e.type === 'substitution' ? `sai ${name(e.player_id)}, entra ${name(e.in_player_id)}` : name(e.player_id)}
                      {e.assist_player_id && <span className="text-muted-foreground"> (assist. {name(e.assist_player_id)})</span>}
                    </span>
                    <span className="hidden text-xs text-muted-foreground sm:inline">
                      {teamColor(e.team === 'A' ? data.match.team_a_color : data.match.team_b_color).label}
                    </span>
                    {editing && e.type !== 'substitution' && (
                      <span className="flex">
                        {(e.type === 'goal' || e.type === 'own_goal') && (
                          <Button size="icon" variant="ghost" aria-label="Editar lance" onClick={() => setEditEvent(e)}>
                            <Pencil />
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" aria-label="Remover lance" onClick={() => remove(e)}>
                          <Trash2 className="text-destructive" />
                        </Button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {isAdmin && (
            <Button variant="destructive-outline" className="self-start" onClick={deleteMatch} disabled={deleting}>
              <Trash2 /> Excluir partida
            </Button>
          )}
        </div>
      )}
      {editEvent && data && (
        <EditGoalDialog
          event={editEvent}
          match={data.match}
          lineup={data.lineup}
          players={map}
          onClose={() => setEditEvent(null)}
          onSaved={async () => {
            setEditEvent(null)
            await refresh()
          }}
        />
      )}
    </Dialog>
  )
}

function Lineup({ team, match, rows, players }: { team: 'A' | 'B'; match: Match; rows: MatchPlayer[]; players: Map<string, Player> }) {
  const list = rows.filter((r) => r.team === team)
  return (
    <div>
      <h4 className="mb-2 flex items-center justify-between font-semibold">
        <TeamName color={team === 'A' ? match.team_a_color : match.team_b_color} />
        <Badge>{list.length}</Badge>
      </h4>
      <ul className="flex flex-col gap-1.5">
        {list.map((r) => {
          const p = players.get(r.player_id)
          return (
            <li key={r.id} className="flex items-center gap-2 text-sm">
              <Avatar name={p?.name ?? '?'} path={p?.photo_path} className="size-7" />
              <span className="flex-1 truncate">{p?.name ?? 'Jogador removido'}</span>
              {r.joined_as_sub && <Badge variant="outline">entrou</Badge>}
              {r.status === 'subbed_out' && <Badge variant="outline">saiu</Badge>}
              {r.status === 'sent_off' && <Badge variant="loss">expulso</Badge>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Edit a goal: type (goal / own goal), scorer and assist. Scores update automatically. */
function EditGoalDialog({
  event,
  match,
  lineup,
  players,
  onClose,
  onSaved,
}: {
  event: MatchEvent
  match: Match
  lineup: MatchPlayer[]
  players: Map<string, Player>
  onClose: () => void
  onSaved: () => void
}) {
  const [type, setType] = useState<'goal' | 'own_goal'>(event.type === 'own_goal' ? 'own_goal' : 'goal')
  const [playerId, setPlayerId] = useState(event.player_id)
  const [assistId, setAssistId] = useState(event.assist_player_id ?? '')
  const [busy, setBusy] = useState(false)
  const team = lineup.find((r) => r.player_id === playerId)?.team
  const teammates = lineup.filter((r) => r.team === team && r.player_id !== playerId)
  const label = (id: string) => players.get(id)?.name ?? '?'

  const save = async () => {
    setBusy(true)
    try {
      await updateEvent(event.id, {
        type,
        player_id: playerId,
        assist_player_id: type === 'goal' && assistId && teammates.some((t) => t.player_id === assistId) ? assistId : null,
      })
      toast.success('Lance atualizado. Placar recalculado.')
      onSaved()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Editar lance"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? 'Salvando...' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Tipo" htmlFor="event-type">
          <Select id="event-type" value={type} onChange={(e) => setType(e.target.value as 'goal' | 'own_goal')}>
            <option value="goal">Gol</option>
            <option value="own_goal">Gol contra (conta para o adversário)</option>
          </Select>
        </Field>
        <Field label="Jogador" htmlFor="event-player">
          <Select id="event-player" value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
            {(['A', 'B'] as const).map((t) => (
              <optgroup key={t} label={`Time ${teamColor(t === 'A' ? match.team_a_color : match.team_b_color).label}`}>
                {lineup
                  .filter((r) => r.team === t)
                  .map((r) => (
                    <option key={r.player_id} value={r.player_id}>
                      {label(r.player_id)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        {type === 'goal' && (
          <Field label="Assistência" htmlFor="event-assist">
            <Select id="event-assist" value={assistId} onChange={(e) => setAssistId(e.target.value)}>
              <option value="">Sem assistência</option>
              {teammates.map((r) => (
                <option key={r.player_id} value={r.player_id}>
                  {label(r.player_id)}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
    </Dialog>
  )
}
