import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { Crown, Goal, ImageDown, Medal, Percent, Trophy } from 'lucide-react'
import { DateRangeFilter, defaultRange, rangeLabel } from '@/components/DateRangeFilter'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, EmptyState, PageHeader, PageLoader } from '@/components/ui/misc'
import { aggregatePlayers, POINTS_LABEL, sortRanking, type PlayerTotals } from '@/domain/stats'
import { useCurrentGroup } from '@/data/group-context'
import { useMatchDates, usePlayerStats, type DateRange } from '@/data/history'
import { usePlayerMap } from '@/data/players'
import { rankingHighlights, type HighlightItem } from '@/features/ranking/highlights'
import type { Player } from '@/lib/db'
import { cn } from '@/lib/utils'

// The image export draws on a canvas: load it only when asked for.
const RankingShareDialog = lazy(() => import('@/features/ranking/RankingShareDialog').then((m) => ({ default: m.RankingShareDialog })))

const HIGHLIGHT_ICON: Record<HighlightItem['key'], ReactNode> = { scorer: <Goal />, wins: <Trophy />, winRate: <Percent /> }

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
  const highlightItems = useMemo(() => rankingHighlights(totals), [totals])
  const matchCount = useMemo(() => new Set((stats.data ?? []).map((row) => row.match_id)).size, [stats.data])
  const [shareOpen, setShareOpen] = useState(false)

  if (dates.isLoading) return <PageLoader />

  return (
    <>
      <PageHeader
        title="Ranking"
        description="Quem mandou bem no período"
        actions={
          ranking.length > 0 && (
            <Button variant="outline" onClick={() => setShareOpen(true)}>
              <ImageDown /> Gerar imagem
            </Button>
          )
        }
      />
      <DateRangeFilter value={effective} onChange={setRange} daysWithMatches={dates.data ?? []} />
      {stats.isLoading ? (
        <PageLoader />
      ) : ranking.length === 0 ? (
        <EmptyState icon={<Medal />} title="Sem partidas neste período" description="Escolha outro dia ou período no calendário." />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {highlightItems.map((item) => (
              <Highlight key={item.key} title={item.title} icon={HIGHLIGHT_ICON[item.key]} totals={item.totals} players={map} value={item.value} detail={item.detail} />
            ))}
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
                            <Avatar name={p?.name ?? '?'} path={p?.photo_path} className="size-7" />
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
      {shareOpen && (
        <Suspense fallback={null}>
          <RankingShareDialog
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            groupName={group.name}
            range={effective}
            periodLabel={rangeLabel(effective)}
            matchCount={matchCount}
            ranking={ranking}
            highlights={highlightItems}
            players={map}
          />
        </Suspense>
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
          <p className="text-sm text-muted-foreground">{detail}</p>
        )}
      </CardContent>
    </Card>
  )
}
