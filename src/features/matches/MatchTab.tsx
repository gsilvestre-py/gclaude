import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Flag, Pause, Play, Shuffle, SkipForward, Timer, Trophy, Undo2, Users, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/form'
import { Badge, EmptyState } from '@/components/ui/misc'
import { CountStepper, StepButton } from '@/components/ui/stepper'
import { TeamName } from '@/components/ui/team-chip'
import { eventMinute, formatClock, remainingSeconds } from '@/domain/clock'
import { TEAM_COLORS, teamColor } from '@/domain/colors'
import { suggestLeaving } from '@/domain/rotation'
import { useUserId } from '@/data/auth'
import { fetchMatch } from '@/data/matchday'
import type { Match, Player } from '@/lib/db'
import { cn } from '@/lib/utils'
import { LeavingDialog, PickPlayerDialog, PlayerActionDialog, type PlayerAction } from './dialogs'
import { describeEvent, EVENT_EMOJI, EVENT_TEXT } from './events'
import { signalTimeUp, useNow, useWakeLock } from './hooks'
import { TeamCard } from './TeamCard'
import type { useMatchActions } from './useMatchActions'
import type { MatchState } from './useMatchState'

type Actions = ReturnType<typeof useMatchActions>

export function MatchTab({
  state,
  actions,
  canRun,
  onDraw,
  rotationFor,
  setRotationFor,
}: {
  state: MatchState
  actions: Actions
  canRun: boolean
  onDraw: () => void
  rotationFor: Match | null
  setRotationFor: (m: Match | null) => void
}) {
  const { match, lastFinished } = state

  const leaving = rotationFor && (
    <LeavingDialog
      open
      onClose={() => setRotationFor(null)}
      colorA={rotationFor.team_a_color}
      colorB={rotationFor.team_b_color}
      scoreA={rotationFor.team_a_score}
      scoreB={rotationFor.team_b_score}
      suggestion={suggestLeaving(rotationFor.team_a_score, rotationFor.team_b_score)}
      busy={actions.busy}
      onPick={async (side) => {
        await actions.rotateAfter(rotationFor, side)
        setRotationFor(null)
      }}
    />
  )

  if (!match) {
    return (
      <div className="flex flex-col gap-4">
        {lastFinished && (
          <Card>
            <CardHeader>
              <CardTitle>
                <Trophy /> Última partida
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-lg font-bold">
                <TeamName color={lastFinished.team_a_color} />
                <span className="whitespace-nowrap font-display text-2xl font-normal tabular">
                  {lastFinished.team_a_score} x {lastFinished.team_b_score}
                </span>
                <TeamName color={lastFinished.team_b_color} />
              </span>
              {canRun && (
                <Button onClick={() => setRotationFor(lastFinished)}>
                  <SkipForward /> Montar próxima partida
                </Button>
              )}
            </CardContent>
          </Card>
        )}
        <EmptyState
          icon={<Shuffle />}
          title="Nenhum time montado"
          description="Sorteie os times a partir da fila de chegada, ou monte a próxima partida a partir da última."
          action={
            canRun && (
              <Button variant={lastFinished ? 'outline' : 'primary'} onClick={onDraw}>
                <Shuffle /> Sortear times
              </Button>
            )
          }
        />
        {leaving}
      </div>
    )
  }

  return (
    <>
      {match.status === 'draft' ? (
        <DraftView state={state} actions={actions} canRun={canRun} onDraw={onDraw} match={match} />
      ) : (
        <LiveView state={state} actions={actions} canRun={canRun} match={match} onFinished={setRotationFor} />
      )}
      {leaving}
    </>
  )
}

function ColorPicker({ match, actions, disabled }: { match: Match; actions: Actions; disabled: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Select aria-label="Cor do primeiro time" value={match.team_a_color} disabled={disabled} onChange={(e) => actions.setColors(e.target.value, match.team_b_color)}>
        {TEAM_COLORS.map((c) => (
          <option key={c.value} value={c.value} disabled={c.value === match.team_b_color}>
            {c.label}
          </option>
        ))}
      </Select>
      <span className="font-display text-xl text-muted-foreground">VS</span>
      <Select aria-label="Cor do segundo time" value={match.team_b_color} disabled={disabled} onChange={(e) => actions.setColors(match.team_a_color, e.target.value)}>
        {TEAM_COLORS.map((c) => (
          <option key={c.value} value={c.value} disabled={c.value === match.team_a_color}>
            {c.label}
          </option>
        ))}
      </Select>
    </div>
  )
}

const MIN_MINUTES = 1
const MAX_MINUTES = 90

const MAX_PLAYERS_PER_TEAM = 11

/** Minutes field with − and + buttons, sized for thumbs. */
function MinutesStepper({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const current = Number(value) || 0
  const step = (delta: number) => onChange(String(Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, current + delta))))
  return (
    <div className="flex items-center gap-2">
      <StepButton direction={-1} label="Menos um minuto" disabled={disabled || current <= MIN_MINUTES} onClick={() => step(-1)} />
      <label className="flex items-baseline gap-1">
        <Input
          aria-label="Minutos"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={2}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 2))}
          onFocus={(e) => e.target.select()}
          className="h-11 w-16 text-center font-display text-2xl tabular"
        />
        <span className="text-sm font-semibold text-muted-foreground">min</span>
      </label>
      <StepButton direction={1} label="Mais um minuto" disabled={disabled || current >= MAX_MINUTES} onClick={() => step(1)} />
    </div>
  )
}

function DraftView({ state, actions, canRun, onDraw, match }: { state: MatchState; actions: Actions; canRun: boolean; onDraw: () => void; match: Match }) {
  const n = match.players_per_team
  const [selected, setSelected] = useState<Player | null>(null)
  const [replacing, setReplacing] = useState<Player | null>(null)
  const [completing, setCompleting] = useState<'A' | 'B' | null>(null)
  const complete = state.teamA.length === n && state.teamB.length === n
  const [minutesText, setMinutesText] = useState(String(state.group.period_minutes))
  const minutes = Number(minutesText)
  const minutesOk = Number.isInteger(minutes) && minutes >= MIN_MINUTES && minutes <= MAX_MINUTES
  const periods = match.number_of_periods
  // The biggest size the teams can reach with who is here.
  const reachable = Math.floor((state.teamA.length + state.teamB.length + state.line.length) / 2)
  const maxSize = Math.max(n, Math.min(MAX_PLAYERS_PER_TEAM, reachable))
  const lineOptions = state.line.map((p) => ({ player: p, hint: `${p.place}º da fila` }))

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-4 sm:pt-5">
          <div>
            <p className="font-display text-xl uppercase tracking-wide">Times montados</p>
            <p className="text-sm text-muted-foreground">Confira, ajuste se precisar e comece o jogo.</p>
          </div>
          <ColorPicker match={match} actions={actions} disabled={!canRun || actions.busy} />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <TeamCard color={match.team_a_color} players={state.teamA} size={n} onPlayerClick={canRun ? setSelected : undefined} onComplete={canRun && state.line.length > 0 ? () => setCompleting('A') : undefined} />
        <TeamCard color={match.team_b_color} players={state.teamB} size={n} onPlayerClick={canRun ? setSelected : undefined} onComplete={canRun && state.line.length > 0 ? () => setCompleting('B') : undefined} />
      </div>

      {canRun && (
        <Card>
          <CardContent className="flex flex-col divide-y-2 divide-dashed divide-tinta/15 pt-1 sm:pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="flex items-center gap-1.5 font-display text-lg uppercase tracking-wide">
                  <Users className="size-4 text-primary" />
                  Jogadores por time
                </p>
                <p className="text-sm text-muted-foreground">
                  {n >= maxSize && n < MAX_PLAYERS_PER_TEAM
                    ? 'Para aumentar, falta gente na fila'
                    : 'Os times são ajustados com a fila'}
                </p>
              </div>
              <CountStepper
                value={n}
                onChange={actions.resizeDraft}
                min={1}
                max={maxSize}
                label="Jogadores por time"
                decreaseLabel="Um jogador a menos por time"
                increaseLabel="Um jogador a mais por time"
                disabled={actions.busy}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="flex items-center gap-1.5 font-display text-lg uppercase tracking-wide">
                  <Timer className="size-4 text-primary" />
                  {periods > 1 ? 'Duração de cada tempo' : 'Duração da partida'}
                </p>
                <p className="text-sm text-muted-foreground">
                  {minutesOk
                    ? periods > 1
                      ? `${periods} tempos de ${minutes} min`
                      : 'Fica salva para as próximas partidas'
                    : `De ${MIN_MINUTES} a ${MAX_MINUTES} minutos`}
                </p>
              </div>
              <MinutesStepper value={minutesText} onChange={setMinutesText} disabled={actions.busy} />
            </div>
          </CardContent>
        </Card>
      )}

      {canRun && (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={actions.cancelDraft} disabled={actions.busy}>
            Desfazer times
          </Button>
          <Button variant="outline" onClick={onDraw} disabled={actions.busy}>
            <Shuffle /> Sortear de novo
          </Button>
          <Button size="lg" onClick={() => actions.start(minutes)} disabled={!complete || !minutesOk || actions.busy}>
            <Play /> Iniciar partida
          </Button>
        </div>
      )}
      {!complete && <p className="text-center text-sm text-muted-foreground">Os dois times precisam ter {n} jogadores para começar.</p>}

      <PickPlayerDialog
        open={!!selected && !replacing}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        description="Trocar por alguém da fila (ele assume o lugar na fila) ou devolver para o fim da fila."
        options={lineOptions}
        busy={actions.busy}
        onPick={async (p) => {
          if (!selected) return
          setReplacing(selected)
          await actions.replaceInDraft(selected, p)
          setReplacing(null)
          setSelected(null)
        }}
        emptyText="Não há ninguém na fila para trocar."
        footer={
          <Button
            variant="destructive-outline"
            disabled={actions.busy}
            onClick={async () => {
              if (!selected) return
              await actions.removeFromDraft(selected)
              setSelected(null)
            }}
          >
            Devolver para a fila (time incompleto)
          </Button>
        }
      />
      <PickPlayerDialog
        open={!!completing}
        onClose={() => setCompleting(null)}
        title="Completar time"
        description={completing && `Escolha quem entra no Time ${teamColor(completing === 'A' ? match.team_a_color : match.team_b_color).label}.`}
        options={lineOptions}
        busy={actions.busy}
        onPick={async (p) => {
          if (!completing) return
          await actions.addToDraft(p, completing)
          setCompleting(null)
        }}
      />
    </div>
  )
}

function LiveView({
  state,
  actions,
  canRun,
  match,
  onFinished,
}: {
  state: MatchState
  actions: Actions
  canRun: boolean
  match: Match
  onFinished: (m: Match) => void
}) {
  const running = match.status === 'in_progress'
  const now = useNow(running)
  const remaining = remainingSeconds(match, now)
  const timeUp = remaining <= 0
  const lastPeriod = match.current_period >= match.number_of_periods
  const [selected, setSelected] = useState<{ player: Player; team: 'A' | 'B' } | null>(null)
  const [assistFor, setAssistFor] = useState<{ player: Player; team: 'A' | 'B' } | null>(null)
  const [subFor, setSubFor] = useState<Player | null>(null)
  useWakeLock(state.group.keep_screen_on)
  const userId = useUserId()
  const nameOf = (id: string | null | undefined) => (id ? state.byId.get(id)?.name ?? '?' : '')

  // Goals recorded on another phone show up as a toast here.
  const seen = useRef<{ matchId: string; ids: Set<string> } | null>(null)
  useEffect(() => {
    if (!state.eventsReady) return
    if (seen.current?.matchId !== match.id) {
      seen.current = { matchId: match.id, ids: new Set(state.events.map((e) => e.id)) }
      return
    }
    for (const e of state.events) {
      if (seen.current.ids.has(e.id)) continue
      seen.current.ids.add(e.id)
      if ((e.type !== 'goal' && e.type !== 'own_goal') || !e.created_by || e.created_by === userId) continue
      const scoring = e.type === 'own_goal' ? (e.team === 'A' ? 'B' : 'A') : e.team
      const label = teamColor(scoring === 'A' ? match.team_a_color : match.team_b_color).label
      const name = (id: string | null) => (id ? state.byId.get(id)?.name ?? '?' : '')
      const who = e.type === 'own_goal' ? `Gol contra de ${name(e.player_id)}` : name(e.player_id)
      const assist = e.assist_player_id ? ` (assist. ${name(e.assist_player_id)})` : ''
      toast(`⚽ Gol do ${label}!`, {
        description: `${who}${assist}${e.created_by_name ? ` · marcado por ${e.created_by_name}` : ''}`,
      })
    }
  }, [state.eventsReady, state.events, state.byId, match.id, match.team_a_color, match.team_b_color, userId])

  // Beep once when the clock reaches zero on a running period.
  const signalled = useRef<string>('')
  useEffect(() => {
    const key = `${match.id}-${match.current_period}`
    if (running && timeUp && signalled.current !== key) {
      signalled.current = key
      signalTimeUp()
    }
  }, [running, timeUp, match.id, match.current_period])

  const finish = async () => {
    if (!(await actions.finish())) return
    // Read the final score from the server for the "who leaves" dialog.
    const final = await fetchMatch(match.id).catch(() => ({ ...match, status: 'finished' as const }))
    onFinished(final)
  }

  const afterRecord = async (result: 'goal-limit' | undefined) => {
    if (result === 'goal-limit') await finish()
  }

  const onAction = async (action: PlayerAction) => {
    if (!selected) return
    const { player, team } = selected
    setSelected(null)
    if (action === 'goal') return setAssistFor({ player, team })
    if (action === 'substitute') return setSubFor(player)
    await afterRecord(await actions.record(action, player))
  }

  const playerClick = (team: 'A' | 'B') => (canRun ? (player: Player) => setSelected({ player, team }) : undefined)
  const leftOf = (list: Player[]) =>
    list.map((player) => {
      const row = state.lineupRows.find((r) => r.player_id === player.id)
      const reason = row?.status === 'sent_off' ? 'expulso' : row?.status === 'removed' ? 'retirado' : 'substituído'
      return { player, reason }
    })

  const ca = teamColor(match.team_a_color)
  const cb = teamColor(match.team_b_color)

  return (
    <div className="flex flex-col gap-4">
      {/* Scoreboard */}
      <div className="overflow-hidden rounded-card border-2 border-tinta bg-tinta text-secondary-foreground shadow-[3px_3px_0_var(--color-gramado)]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-5">
          <div className="flex flex-col items-center gap-1">
            <span className="size-5 rounded-full border-2" style={{ background: ca.bg, borderColor: ca.border }} />
            <span className="font-display text-base uppercase tracking-wide opacity-90">{ca.label}</span>
            <span className="font-display text-6xl leading-none text-canarinho tabular">{match.team_a_score}</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            {match.number_of_periods > 1 && <span className="text-xs font-semibold uppercase opacity-75">{match.current_period}º tempo</span>}
            <span className={cn('rounded-lg px-3 py-1 font-type text-3xl tabular', timeUp ? 'bg-destructive text-white' : 'bg-white/10')}>
              {formatClock(remaining)}
            </span>
            <span className="text-xs font-semibold opacity-75">{running ? (timeUp ? 'Tempo esgotado' : 'Bola rolando') : 'Pausado'}</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="size-5 rounded-full border-2" style={{ background: cb.bg, borderColor: cb.border }} />
            <span className="font-display text-base uppercase tracking-wide opacity-90">{cb.label}</span>
            <span className="font-display text-6xl leading-none text-canarinho tabular">{match.team_b_score}</span>
          </div>
        </div>
        {match.goal_limit && (
          <p className="bg-white/5 py-1.5 text-center text-xs font-semibold opacity-80">Vence quem fizer {match.goal_limit} gols primeiro</p>
        )}
        {canRun && (
          <div className="flex flex-wrap justify-center gap-2 border-t border-white/10 bg-black/10 p-3">
            {running ? (
              <Button variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20" onClick={actions.pause} disabled={actions.busy}>
                <Pause /> Pausar
              </Button>
            ) : (
              <Button className="bg-brand text-white hover:bg-brand/90" onClick={actions.resume} disabled={actions.busy || timeUp}>
                <Play /> {match.period_elapsed_seconds === 0 && match.current_period > 1 ? `Começar ${match.current_period}º tempo` : 'Retomar'}
              </Button>
            )}
            {!lastPeriod && (
              <Button variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20" onClick={actions.nextPeriod} disabled={actions.busy}>
                <SkipForward /> Fim do {match.current_period}º tempo
              </Button>
            )}
            <Button variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20" onClick={() => {
                const last = state.events.at(-1)
                void actions.undo(last && describeEvent(last, nameOf))
              }} disabled={actions.busy || state.events.length === 0}>
              <Undo2 /> Desfazer lance
            </Button>
            <Button className="bg-accent text-foreground hover:bg-accent/90" onClick={finish} disabled={actions.busy}>
              <Flag /> Encerrar
            </Button>
          </div>
        )}
      </div>

      {timeUp && canRun && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-destructive bg-destructive-soft p-4">
          <span className="font-semibold text-destructive">
            {lastPeriod ? 'Tempo esgotado! Encerre a partida.' : `Fim do ${match.current_period}º tempo!`}
          </span>
          {lastPeriod ? (
            <Button onClick={finish} disabled={actions.busy}>
              <Flag /> Encerrar partida
            </Button>
          ) : (
            <Button onClick={actions.nextPeriod} disabled={actions.busy}>
              <SkipForward /> Ir para o intervalo
            </Button>
          )}
        </div>
      )}

      {canRun && <p className="text-center text-sm text-muted-foreground">Toque em um jogador para registrar gol, cartão ou substituição.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <TeamCard color={match.team_a_color} players={state.teamA} size={match.players_per_team} events={state.events} left={leftOf(state.leftA)} onPlayerClick={playerClick('A')} />
        <TeamCard color={match.team_b_color} players={state.teamB} size={match.players_per_team} events={state.events} left={leftOf(state.leftB)} onPlayerClick={playerClick('B')} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lances</CardTitle>
        </CardHeader>
        <CardContent>
          {state.events.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum lance registrado ainda.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {[...state.events].reverse().map((e) => (
                <li key={e.id} className="flex items-center gap-3 text-sm">
                  <Badge variant="outline" className="w-16 justify-center">
                    {eventMinute(e.period, e.match_second, match.number_of_periods)}
                  </Badge>
                  <span className="text-base">{EVENT_EMOJI[e.type]}</span>
                  <span className="min-w-0 flex-1">
                    <strong>{EVENT_TEXT[e.type]}</strong>
                    {e.type === 'substitution'
                      ? `: sai ${nameOf(e.player_id)}, entra ${nameOf(e.in_player_id)}`
                      : `: ${nameOf(e.player_id)}`}
                    {e.assist_player_id && <span className="text-muted-foreground"> (assist. {nameOf(e.assist_player_id)})</span>}
                    {e.created_by_name && <span className="block text-xs text-muted-foreground">marcado por {e.created_by_name}</span>}
                  </span>
                  <TeamName color={e.team === 'A' ? match.team_a_color : match.team_b_color} className="text-xs text-muted-foreground" />
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      {canRun && (
        <Button variant="ghost" className="self-center text-muted-foreground" onClick={actions.cancelMatch} disabled={actions.busy}>
          <XCircle /> Cancelar partida
        </Button>
      )}

      <PlayerActionDialog player={selected?.player ?? null} onClose={() => setSelected(null)} onAction={onAction} busy={actions.busy} />

      <PickPlayerDialog
        open={!!assistFor}
        onClose={() => setAssistFor(null)}
        title={`Gol de ${assistFor?.player.name ?? ''}`}
        description="Quem deu a assistência?"
        busy={actions.busy}
        options={(assistFor?.team === 'A' ? state.teamA : state.teamB)
          .filter((p) => p.id !== assistFor?.player.id)
          .map((p) => ({ player: p }))}
        onPick={async (assist) => {
          if (!assistFor) return
          const scorer = assistFor.player
          setAssistFor(null)
          await afterRecord(await actions.record('goal', scorer, assist))
        }}
        footer={
          <Button
            size="lg"
            disabled={actions.busy}
            onClick={async () => {
              if (!assistFor) return
              const scorer = assistFor.player
              setAssistFor(null)
              await afterRecord(await actions.record('goal', scorer, null))
            }}
          >
            Sem assistência
          </Button>
        }
      />

      <PickPlayerDialog
        open={!!subFor}
        onClose={() => setSubFor(null)}
        title={`Substituir ${subFor?.name ?? ''}`}
        description="Quem entra? Ele assume o lugar na fila de quem saiu."
        busy={actions.busy}
        options={state.line
          // A player sent off in this match cannot come back in it.
          .filter((p) => !state.lineupRows.some((r) => r.player_id === p.id && r.status === 'sent_off'))
          .map((p) => ({ player: p, hint: `${p.place}º da fila` }))}
        emptyText="Não há ninguém na fila para entrar."
        onPick={async (p) => {
          if (!subFor) return
          const out = subFor
          setSubFor(null)
          await actions.substitute(out, p)
        }}
      />
    </div>
  )
}
