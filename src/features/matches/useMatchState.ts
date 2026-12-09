import { useMemo } from 'react'
import { useCurrentGroup } from '@/data/group-context'
import {
  useActiveMatch,
  useDayGames,
  useLastFinishedMatch,
  useLineup,
  useMatchEvents,
  useOpenMatchDay,
  useQueue,
} from '@/data/matchday'
import { usePlayers } from '@/data/players'
import type { MatchPlayer, Player } from '@/lib/db'

export interface LinePlayer extends Player {
  /** 1-based place in the waiting line. */
  place: number
}

/** Everything the Partidas screen needs, loaded and cross-referenced. */
export function useMatchState() {
  const { group } = useCurrentGroup()
  const players = usePlayers(group.id)
  const day = useOpenMatchDay(group.id)
  const dayId = day.data?.id
  const queue = useQueue(dayId)
  const active = useActiveMatch(dayId)
  const lineup = useLineup(active.data?.id)
  const events = useMatchEvents(active.data?.id)
  const lastFinished = useLastFinishedMatch(dayId)
  const lastLineup = useLineup(active.data ? undefined : lastFinished.data?.id)
  const dayGames = useDayGames(dayId)

  const derived = useMemo(() => {
    const byId = new Map((players.data ?? []).map((p) => [p.id, p]))
    const rows = lineup.data ?? []
    const onPitch = new Set(rows.filter((r) => r.status === 'playing').map((r) => r.player_id))
    const side = (team: 'A' | 'B', status: MatchPlayer['status'][]) =>
      rows
        .filter((r) => r.team === team && status.includes(r.status))
        .map((r) => byId.get(r.player_id))
        .filter((p): p is Player => !!p)

    const queueOrder = (queue.data ?? []).map((q) => q.player_id)
    const line: LinePlayer[] = queueOrder
      .filter((id) => !onPitch.has(id))
      .map((id) => byId.get(id))
      .filter((p): p is Player => !!p)
      .map((p, i) => ({ ...p, place: i + 1 }))

    return {
      byId,
      queueOrder,
      line,
      onPitch,
      teamA: side('A', ['playing']),
      teamB: side('B', ['playing']),
      leftA: side('A', ['subbed_out', 'sent_off', 'removed']),
      leftB: side('B', ['subbed_out', 'sent_off', 'removed']),
      lineupRows: rows,
    }
  }, [players.data, lineup.data, queue.data])

  const loading = players.isLoading || day.isLoading || (!!dayId && (queue.isLoading || active.isLoading))

  return {
    group,
    loading,
    day: day.data ?? null,
    match: active.data ?? null,
    events: events.data ?? [],
    /** The running match's events have loaded (so new ones can be told apart). */
    eventsReady: !!active.data && events.isSuccess,
    lastFinished: lastFinished.data ?? null,
    lastLineup: lastLineup.data ?? [],
    gamesToday: dayGames.data ?? new Map<string, number>(),
    players: players.data ?? [],
    ...derived,
  }
}

export type MatchState = ReturnType<typeof useMatchState>
