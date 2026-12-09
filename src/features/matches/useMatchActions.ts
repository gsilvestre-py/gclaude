import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useConfirm } from '@/components/ui/confirm'
import { elapsedSeconds } from '@/domain/clock'
import { teamColor } from '@/domain/colors'
import { rotate, type Leaving } from '@/domain/rotation'
import { drawTeams, DRAW_MODES, resizeTeams } from '@/domain/teams'
import type { DrawMode } from '@/domain/types'
import { keys } from '@/data/keys'
import { fetchDayGames, fetchLineup, fetchMatch } from '@/data/matchday'
import { useRefreshMatch } from '@/data/realtime'
import { rpc } from '@/data/rpc'
import type { Match, MatchEvent, Player } from '@/lib/db'
import { supabase } from '@/lib/supabase'
import { errorMessage, localDateISO } from '@/lib/utils'
import { playStartWhistle, unlockAudio } from '@/lib/whistle'
import { describeEvent, EVENT_TEXT } from './events'
import type { MatchState } from './useMatchState'


/** Goals for the same team this close together (in match seconds) get a "is it another goal?" check. */
const DUPLICATE_WINDOW_SECONDS = 20

export function colorsKey(groupId: string) {
  return `pelada:colors:${groupId}`
}

/** All the writes of the Partidas screen, with busy state, toasts and cache refresh. */
export function useMatchActions(state: MatchState) {
  const { group, day, match } = state
  const n = group.players_per_team
  const queryClient = useQueryClient()
  const refreshMatch = useRefreshMatch()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)

  const run = async <T,>(work: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setBusy(true)
    try {
      const result = await work()
      await refreshMatch()
      if (success) toast.success(success)
      return result
    } catch (err) {
      toast.error(errorMessage(err))
      // A link da mesa that stopped working: reload the group so the guest screen says so.
      if (/^Sem permissão para controlar/.test((err as { message?: string })?.message ?? '')) {
        void queryClient.invalidateQueries({ queryKey: keys.group(group.id) })
      }
      return undefined
    } finally {
      setBusy(false)
    }
  }

  const ensureDay = async () => {
    if (day) return day.id
    const opened = await rpc.openMatchDay(group.id, localDateISO())
    await queryClient.invalidateQueries({ queryKey: keys.openDay(group.id) })
    return opened.id
  }

  const savedColors = (): [string, string] => {
    const raw = localStorage.getItem(colorsKey(group.id))
    const [a, b] = raw ? raw.split(',') : []
    return a && b && a !== b ? [a, b] : ['red', 'blue']
  }

  const ids = (list: Player[]) => list.map((p) => p.id)

  /** The group's current players per team, read fresh: another phone may have changed it. */
  const fetchPlayersPerTeam = async () => {
    const { data } = await supabase.from('groups').select('players_per_team').eq('id', group.id).maybeSingle()
    return (data?.players_per_team as number | undefined) ?? n
  }
  const names = (list: Player[]) => list.map((p) => p.name).join(', ')

  /** Saving a draft also makes its players per team the group's default: refresh it. */
  const refreshGroup = () => queryClient.invalidateQueries({ queryKey: keys.group(group.id) })

  /** Rebuild the draft with new lineups (same colours and mode). */
  const resaveDraft = async (draft: Match, teamA: Player[], teamB: Player[], size = draft.players_per_team) =>
    rpc.saveDraft({
      dayId: day!.id,
      teamA: ids(teamA),
      teamB: ids(teamB),
      colorA: draft.team_a_color,
      colorB: draft.team_b_color,
      mode: 'manual',
      size,
    })

  /**
   * With several phones on the same match, two people may record the same goal.
   * Asks before recording a goal for a team that scored in the last few seconds.
   */
  const confirmNotDuplicate = async (type: 'goal' | 'own_goal', player: Player) => {
    if (!match) return true
    const playerTeam = state.teamA.some((p) => p.id === player.id) ? 'A' : 'B'
    const scoring = (e: Pick<MatchEvent, 'type' | 'team'>) => (e.type === 'own_goal' ? (e.team === 'A' ? 'B' : 'A') : e.team)
    const team = scoring({ type, team: playerTeam })
    const nowSecond = elapsedSeconds(match, Date.now())
    const recent = [...state.events].reverse().find(
      (e) =>
        (e.type === 'goal' || e.type === 'own_goal') &&
        scoring(e) === team &&
        e.period === match.current_period &&
        nowSecond - e.match_second <= DUPLICATE_WINDOW_SECONDS,
    )
    if (!recent) return true
    const nameOf = (id: string | null | undefined) => (id ? state.byId.get(id)?.name ?? '?' : '')
    const teamLabel = teamColor(team === 'A' ? match.team_a_color : match.team_b_color).label
    return confirm({
      title: `Já marcaram um gol do ${teamLabel} agora há pouco`,
      description: `${describeEvent(recent, nameOf)}${recent.created_by_name ? `, marcado por ${recent.created_by_name}` : ''}. É outro gol?`,
      confirmLabel: 'Sim, é outro gol',
    })
  }

  return {
    busy,
    savedColors,

    openDay: () => run(() => ensureDay(), 'Pelada de hoje aberta!'),

    addArrival: (player: Player) =>
      run(async () => {
        const dayId = await ensureDay()
        await rpc.addToQueue(dayId, player.id)
      }, `${player.name} chegou`),

    removeArrival: async (player: Player) => {
      if (!day) return
      const ok = await confirm({
        title: `Tirar ${player.name} da lista?`,
        description: 'Ele sai da fila de hoje. Se voltar, entra no fim da fila.',
        confirmLabel: 'Tirar da lista',
        destructive: true,
      })
      if (ok) await run(() => rpc.removeFromQueue(day.id, player.id), `${player.name} saiu da lista`)
    },

    moveInLine: (playerId: string, delta: -1 | 1) => {
      if (!day) return
      const order = state.line.map((p) => p.id)
      const i = order.indexOf(playerId)
      const j = i + delta
      if (i < 0 || j < 0 || j >= order.length) return
      ;[order[i], order[j]] = [order[j], order[i]]
      return run(() => rpc.reorderQueue(day.id, order))
    },

    swapInLine: (aId: string, bId: string) => {
      if (!day) return
      const order = state.line.map((p) => p.id)
      const i = order.indexOf(aId)
      const j = order.indexOf(bId)
      if (i < 0 || j < 0) return
      ;[order[i], order[j]] = [order[j], order[i]]
      return run(() => rpc.reorderQueue(day.id, order), 'Posições trocadas')
    },

    /** Draws two teams of `size` (the group's players per team unless given). */
    draw: async (mode: DrawMode, size = n) => {
      if (!day) return false
      if (match && match.status !== 'draft') {
        toast.error('Finalize a partida atual antes de sortear novos times.')
        return false
      }
      if (match?.status === 'draft') {
        const ok = await confirm({
          title: 'Sortear de novo?',
          description: 'Os times já montados serão desfeitos e todos voltam para a fila.',
          confirmLabel: 'Sortear de novo',
        })
        if (!ok) return false
      }
      // With a draft on the pitch, its players go back to the line in their original order.
      const line = match?.status === 'draft'
        ? state.queueOrder.map((id) => state.byId.get(id)).filter((p): p is Player => !!p)
        : state.line
      if (line.length < 2 * size) {
        toast.error(`São necessários pelo menos ${2 * size} jogadores na fila.`)
        return false
      }
      const [colorA, colorB] = match ? [match.team_a_color, match.team_b_color] : savedColors()
      const lineup = drawTeams(line, size, mode, Math.random)
      const title = DRAW_MODES.find((m) => m.value === mode)?.title
      const result = await run(async () => {
        await rpc.saveDraft({ dayId: day.id, teamA: ids(lineup.teamA), teamB: ids(lineup.teamB), colorA, colorB, mode, size })
        await rpc.reorderQueue(day.id, ids(lineup.queue))
        await refreshGroup()
        return true
      }, `Times sorteados (${title})`)
      return !!result
    },

    /**
     * Changes the players per team of the drawn teams without drawing again: the
     * latest arrivals go back to the front of the line, or the next in line come in.
     */
    resizeDraft: (size: number) => {
      if (!match || !day || size === match.players_per_team) return
      const rank = new Map(state.queueOrder.map((id, i) => [id, i]))
      const next = resizeTeams(state.teamA, state.teamB, state.line, size, (p) => rank.get(p.id) ?? Number.MAX_SAFE_INTEGER)
      const before = new Set(ids([...state.teamA, ...state.teamB]))
      const after = new Set(ids([...next.teamA, ...next.teamB]))
      const entered = [...next.teamA, ...next.teamB].filter((p) => !before.has(p.id))
      const left = [...state.teamA, ...state.teamB].filter((p) => !after.has(p.id))
      const detail = [
        entered.length ? `Entraram: ${names(entered)}.` : '',
        left.length ? `Voltaram para o início da fila: ${names(left)}.` : '',
      ].filter(Boolean).join(' ')
      return run(async () => {
        await resaveDraft(match, next.teamA, next.teamB, size)
        await rpc.reorderQueue(day.id, ids(next.queue))
        await refreshGroup()
        toast.success(`Times de ${size}`, { description: detail || undefined })
      })
    },

    setColors: async (colorA: string, colorB: string) => {
      if (colorA === colorB) {
        toast.error('Os dois times precisam de cores diferentes.')
        return
      }
      localStorage.setItem(colorsKey(group.id), `${colorA},${colorB}`)
      if (match) await run(() => rpc.setMatchColors(match.id, colorA, colorB))
      else await queryClient.invalidateQueries({ queryKey: ['active-match'] })
    },

    replaceInDraft: (outPlayer: Player, inPlayer: Player) => {
      if (!match || !day) return
      const swap = (team: Player[]) => team.map((p) => (p.id === outPlayer.id ? inPlayer : p))
      // The player leaving the team takes the incoming player's place in the line.
      const order = [...state.queueOrder]
      const i = order.indexOf(outPlayer.id)
      const j = order.indexOf(inPlayer.id)
      if (i >= 0 && j >= 0) [order[i], order[j]] = [order[j], order[i]]
      return run(async () => {
        await resaveDraft(match, swap(state.teamA), swap(state.teamB))
        await rpc.reorderQueue(day.id, order)
      }, `${inPlayer.name} entrou no lugar de ${outPlayer.name}`)
    },

    removeFromDraft: (player: Player) => {
      if (!match || !day) return
      const order = [...state.queueOrder.filter((id) => id !== player.id), player.id]
      return run(async () => {
        await resaveDraft(
          match,
          state.teamA.filter((p) => p.id !== player.id),
          state.teamB.filter((p) => p.id !== player.id),
        )
        await rpc.reorderQueue(day.id, order)
      }, `${player.name} voltou para o fim da fila`)
    },

    addToDraft: (player: Player, team: 'A' | 'B') => {
      if (!match) return
      return run(
        () =>
          resaveDraft(
            match,
            team === 'A' ? [...state.teamA, player] : state.teamA,
            team === 'B' ? [...state.teamB, player] : state.teamB,
          ),
        `${player.name} entrou no time`,
      )
    },

    cancelDraft: async () => {
      if (!match) return
      const ok = await confirm({
        title: 'Desfazer os times?',
        description: 'Os jogadores voltam para a fila na ordem de chegada.',
        confirmLabel: 'Desfazer',
      })
      if (ok) await run(() => rpc.cancelMatch(match.id), 'Times desfeitos')
    },

    /** Starts the match with `minutes` per period, then blows the whistle. */
    start: (minutes: number) => {
      if (!match) return
      unlockAudio() // still inside the tap, so the phone lets the whistle play later
      return run(async () => {
        await rpc.startMatch(match.id, minutes)
        playStartWhistle()
        // The length becomes the group's default for the next match.
        await queryClient.invalidateQueries({ queryKey: keys.group(group.id) })
      }, 'Bola rolando!')
    },
    pause: () => match && run(() => rpc.clock(match.id, 'pause')),
    resume: () => match && run(() => rpc.clock(match.id, 'resume')),
    nextPeriod: () => match && run(() => rpc.clock(match.id, 'next_period'), 'Intervalo. Retome quando o próximo tempo começar.'),

    record: async (type: 'goal' | 'own_goal' | 'yellow_card' | 'red_card' | 'removed', player: Player, assist?: Player | null) => {
      if (!match) return
      if ((type === 'goal' || type === 'own_goal') && !(await confirmNotDuplicate(type, player))) return
      const label =
        type === 'goal'
          ? `Gol de ${player.name}${assist ? ` (assistência de ${assist.name})` : ''}!`
          : `${EVENT_TEXT[type]}: ${player.name}`
      await run(() => rpc.recordEvent(match.id, type, player.id, assist?.id ?? null), label)
      if ((type === 'goal' || type === 'own_goal') && match.goal_limit) {
        const fresh = await fetchMatch(match.id).catch(() => null)
        const top = Math.max(fresh?.team_a_score ?? 0, fresh?.team_b_score ?? 0)
        if (top >= match.goal_limit) return 'goal-limit' as const
      }
      return undefined
    },

    substitute: (outPlayer: Player, inPlayer: Player) =>
      match && run(() => rpc.substitute(match.id, outPlayer.id, inPlayer.id), `${inPlayer.name} entrou no lugar de ${outPlayer.name}`),

    /** Undoes the most recent event; `description` says which one in the confirmation. */
    undo: async (description?: string) => {
      if (!match) return
      const ok = await confirm({ title: 'Desfazer o último lance?', description, confirmLabel: 'Desfazer' })
      if (!ok) return
      await run(() => rpc.undoLastEvent(match.id), 'Lance desfeito')
    },

    finish: async () => {
      if (!match) return false
      const ok = await confirm({
        title: 'Encerrar a partida?',
        description: 'O placar é registrado e o resultado vai para o histórico e o ranking.',
        confirmLabel: 'Encerrar',
      })
      if (!ok) return false
      const done = await run(async () => {
        await rpc.finishMatch(match.id)
        return true
      }, 'Partida encerrada!')
      return !!done
    },

    cancelMatch: async () => {
      if (!match) return
      const ok = await confirm({
        title: 'Cancelar esta partida?',
        description: 'Ela não conta no histórico nem nas estatísticas. Os lances registrados são descartados.',
        confirmLabel: 'Cancelar partida',
        destructive: true,
      })
      if (ok) await run(() => rpc.cancelMatch(match.id), 'Partida cancelada')
    },

    /** After a match ends: who leaves, and the next lineup. */
    rotateAfter: (finished: Match, leaving: Leaving) =>
      run(async () => {
        if (!day) return
        const [lineupRows, gamesToday, size] = await Promise.all([fetchLineup(finished.id), fetchDayGames(day.id), fetchPlayersPerTeam()])
        const pick = (team: 'A' | 'B') =>
          lineupRows
            .filter((r) => r.team === team && r.status === 'playing')
            .map((r) => state.byId.get(r.player_id))
            .filter((p): p is Player => !!p)
        const teamA = pick('A')
        const teamB = pick('B')
        const onPitch = new Set([...teamA, ...teamB].map((p) => p.id))
        const line = state.queueOrder
          .filter((id) => !onPitch.has(id))
          .map((id) => state.byId.get(id))
          .filter((p): p is Player => !!p)
        const next = rotate({ teamA, teamB, line, leaving, playersPerTeam: size, gamesToday, rng: Math.random })
        await rpc.saveDraft({
          dayId: day.id,
          teamA: ids(next.teamA),
          teamB: ids(next.teamB),
          colorA: finished.team_a_color,
          colorB: finished.team_b_color,
          mode: 'rotation',
          size,
        })
        await rpc.reorderQueue(day.id, ids(next.queue))
        const entered = [...next.teamA, ...next.teamB].filter((p) => !onPitch.has(p.id))
        const staying = new Set([...next.teamA, ...next.teamB].map((p) => p.id))
        const left = [...teamA, ...teamB].filter((p) => !staying.has(p.id))
        toast.success(`Entraram: ${entered.map((p) => p.name).join(', ') || 'ninguém'}`, {
          description: `Saíram: ${left.map((p) => p.name).join(', ') || 'ninguém'}`,
          duration: 6000,
        })
      }),

    closeDay: async () => {
      if (!day) return
      const ok = await confirm({
        title: 'Encerrar a pelada de hoje?',
        description: 'A fila é fechada. As partidas continuam no histórico. Na próxima pelada a lista começa vazia.',
        confirmLabel: 'Encerrar pelada',
      })
      if (ok) await run(() => rpc.closeDay(day.id), 'Pelada encerrada. Até a próxima!')
    },
  }
}

export function colorLabel(value: string) {
  return teamColor(value).label
}
