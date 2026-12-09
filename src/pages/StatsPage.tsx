import { useMemo, useState } from 'react'
import { BarChart3, Footprints, Goal, Handshake, Square, Trophy } from 'lucide-react'
import { DateRangeFilter, defaultRange } from '@/components/DateRangeFilter'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, EmptyState, PageHeader, PageLoader, StatTile } from '@/components/ui/misc'
import { aggregatePlayers, sortMostMatches, summarize, topAssists, topScorers, type PlayerTotals } from '@/domain/stats'
import { useCurrentGroup } from '@/data/group-context'
import { useMatchDates, usePlayerStats, type DateRange } from '@/data/history'
import { usePlayerMap } from '@/data/players'
import type { Player } from '@/lib/db'

const one = (n: number) => n.toFixed(1).replace('.', ',')

export function StatsPage() {
  const { group } = useCurrentGroup()
  const dates = useMatchDates(group.id)
  const [range, setRange] = useState<DateRange | null>(null)
  const effective = range ?? defaultRange(dates.data)
  const stats = usePlayerStats(group.id, effective)
  const { map } = usePlayerMap(group.id)

  const rows = useMemo(() => stats.data ?? [], [stats.data])
  const totals = useMemo(() => aggregatePlayers(rows), [rows])
  const summary = summarize(rows, group.count_own_goals)

  if (dates.isLoading) return <PageLoader />

  return (
    <>
      <PageHeader title="Estatísticas" description="Números do período escolhido" />
      <DateRangeFilter value={effective} onChange={setRange} daysWithMatches={dates.data ?? []} />
      {stats.isLoading ? (
        <PageLoader />
      ) : rows.length === 0 ? (
        <EmptyState icon={<BarChart3 />} title="Sem partidas neste período" description="Escolha outro dia ou período no calendário." />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile label="Partidas" value={summary.matches} icon={<Trophy />} />
            <StatTile label="Gols" value={summary.goals} icon={<Goal />} />
            <StatTile label="Assistências" value={summary.assists} icon={<Handshake />} />
            <StatTile label="Gols por jogo" value={one(summary.goalsPerMatch)} icon={<Footprints />} />
            <StatTile label="Amarelos" value={summary.yellowCards} icon={<Square className="fill-yellow-400 text-yellow-500" />} />
            <StatTile label="Vermelhos" value={summary.redCards} icon={<Square className="fill-red-600 text-red-600" />} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <TopList title="Artilheiros" description="Mais gols no período" icon={<Goal />} list={topScorers(totals)} value={(t) => t.goals} perMatch={(t) => t.goalsPerMatch} players={map} />
            <TopList title="Garçons" description="Mais assistências no período" icon={<Handshake />} list={topAssists(totals)} value={(t) => t.assists} perMatch={(t) => t.assistsPerMatch} players={map} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                <BarChart3 /> Relatório completo
              </CardTitle>
              <CardDescription>Todos os jogadores do período</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0 sm:px-0">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b-2 border-tinta text-left font-type text-xs uppercase text-muted-foreground">
                    <th className="px-4 py-2">Jogador</th>
                    {['J', 'V', 'E', 'D', 'Gols', 'Assist.', ...(group.count_own_goals ? ['GC'] : []), 'CA', 'CV', 'G/J', 'A/J'].map((h) => (
                      <th key={h} className="px-2 py-2 text-center">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...totals].sort(sortMostMatches).map((t) => {
                    const p = map.get(t.playerId)
                    return (
                      <tr key={t.playerId} className="border-b border-tinta/15 last:border-0">
                        <td className="px-4 py-2">
                          <span className="flex items-center gap-2 font-semibold">
                            <Avatar name={p?.name ?? '?'} path={p?.photo_path} className="size-7 text-xs" />
                            {p?.name ?? 'Jogador removido'}
                          </span>
                        </td>
                        {[t.matches, t.wins, t.draws, t.losses, t.goals, t.assists, ...(group.count_own_goals ? [t.ownGoals] : []), t.yellowCards, t.redCards, one(t.goalsPerMatch), one(t.assistsPerMatch)].map((v, i) => (
                          <td key={i} className="px-2 py-2 text-center tabular">
                            {v}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">
            J = jogos · V/E/D = vitórias, empates, derrotas{group.count_own_goals ? ' · GC = gols contra' : ''} · CA/CV = cartões amarelos e vermelhos
          </p>
        </div>
      )}
    </>
  )
}

function TopList({
  title,
  description,
  icon,
  list,
  value,
  perMatch,
  players,
}: {
  title: string
  description: string
  icon: React.ReactNode
  list: PlayerTotals[]
  value: (t: PlayerTotals) => number
  perMatch: (t: PlayerTotals) => number
  players: Map<string, Player>
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {icon} {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {list.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ninguém ainda.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {list.map((t, i) => {
              const p = players.get(t.playerId)
              return (
                <li key={t.playerId} className="flex items-center gap-3">
                  <span className="w-5 text-center font-display text-lg text-muted-foreground">{i + 1}</span>
                  <Avatar name={p?.name ?? '?'} path={p?.photo_path} className="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p?.name ?? 'Jogador removido'}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.matches} {t.matches === 1 ? 'partida' : 'partidas'} · {one(perMatch(t))} por jogo
                    </span>
                  </span>
                  <span className="font-display text-3xl text-primary tabular">{value(t)}</span>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
