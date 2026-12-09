import { useMemo, useState, type ReactNode } from 'react'
import { Crown, Goal, Medal, Percent, Trophy } from 'lucide-react'
import { DateRangeFilter, defaultRange } from '@/components/DateRangeFilter'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, EmptyState, PageHeader, PageLoader } from '@/components/ui/misc'
import { aggregatePlayers, highlights, POINTS_LABEL, sortRanking, type PlayerTotals } from '@/domain/stats'
import { useCurrentGroup } from '@/data/group-context'
import { useMatchDates, usePlayerStats, type DateRange } from '@/data/history'
import { usePlayerMap } from '@/data/players'
import type { Player } from '@/lib/db'
import { cn, plural } from '@/lib/utils'

const one = (n: number) => n.toFixed(1).replace('.', ',')

export function RankingPage() {
  const { group } = useCurrentGroup()
  const dates = useMatchDates(group.id)
  const [range, setRange] = useState<DateRange | null>(null)
  const effective = range ?? defaultRange(dates.data)
  const stats = usePlayerStats(group.id, effective)
  const { map } = usePlayerMap(group.id)
  const totals = useMemo(() => aggregatePlayers(stats.data ?? []), [stats.data])
  const ranking = useMemo(() => [...totals].sort(sortRanking), [totals])
  const h = highlights(totals)

  if (dates.isLoading) return <PageLoader />

  return (
    <>
      <PageHeader title="Ranking" description="Quem mandou bem no período" />
      <DateRangeFilter value={effective} onChange={setRange} daysWithMatches={dates.data ?? []} />
      {stats.isLoading ? (
        <PageLoader />
      ) : ranking.length === 0 ? (
        <EmptyState icon={<Medal />} title="Sem partidas neste período" description="Escolha outro dia ou período no calendário." />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Highlight title="Artilheiro" icon={<Goal />} totals={h.scorer} players={map} value={h.scorer && plural(h.scorer.goals, 'gol')} detail={h.scorer && plural(h.scorer.assists, 'assistência')} />
            <Highlight title="Mais vitórias" icon={<Trophy />} totals={h.mostWins} players={map} value={h.mostWins && plural(h.mostWins.wins, 'vitória')} detail={h.mostWins && plural(h.mostWins.matches, 'jogo')} />
            <Highlight
              title="Melhor aproveitamento"
              icon={<Percent />}
              totals={h.bestWinRate}
              players={map}
              value={h.bestWinRate && `${h.bestWinRate.winRate.toFixed(0)}%`}
              detail={h.bestWinRate ? `${h.bestWinRate.wins}V ${h.bestWinRate.draws}E ${h.bestWinRate.losses}D` : 'mín. 2 jogos'}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                <Crown /> Ranking geral
              </CardTitle>
              <CardDescription>{POINTS_LABEL}</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0 sm:px-0">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b-2 border-tinta text-left font-type text-xs uppercase text-muted-foreground">
                    <th className="px-4 py-2">#</th>
                    <th className="px-2 py-2">Jogador</th>
                    {['Pts', 'J', 'V', 'E', 'D', 'Gols', 'Assist.'].map((x) => (
                      <th key={x} className="px-2 py-2 text-center">
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ranking.map((t, i) => {
                    const p = map.get(t.playerId)
                    return (
                      <tr key={t.playerId} className={cn('border-b border-tinta/15 last:border-0', i === 0 && 'bg-accent-soft/70', (i === 1 || i === 2) && 'bg-primary-soft/40')}>
                        <td className="px-4 py-2 font-display text-lg tabular">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                        <td className="px-2 py-2">
                          <span className="flex items-center gap-2 font-semibold">
                            <Avatar name={p?.name ?? '?'} path={p?.photo_path} className="size-7 text-xs" />
                            {p?.name ?? 'Jogador removido'}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center font-display text-lg text-primary tabular">{one(t.points)}</td>
                        {[t.matches, t.wins, t.draws, t.losses, t.goals, t.assists].map((v, k) => (
                          <td key={k} className="px-2 py-2 text-center tabular">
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
        </div>
      )}
    </>
  )
}

function Highlight({
  title,
  icon,
  totals,
  players,
  value,
  detail,
}: {
  title: string
  icon: ReactNode
  totals: PlayerTotals | null
  players: Map<string, Player>
  value: ReactNode
  detail: ReactNode
}) {
  const p = totals ? players.get(totals.playerId) : undefined
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {icon} {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {totals ? (
          <div className="flex items-center gap-3">
            <Avatar name={p?.name ?? '?'} path={p?.photo_path} className="size-12" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{p?.name ?? 'Jogador removido'}</p>
              <p className="text-xs text-muted-foreground">{detail}</p>
            </div>
            <p className="whitespace-nowrap text-right font-display text-2xl text-primary">{value}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{detail ?? 'Ninguém ainda'}</p>
        )}
      </CardContent>
    </Card>
  )
}
