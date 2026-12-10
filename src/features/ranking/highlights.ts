import { highlights, type PlayerTotals } from '@/domain/stats'
import { plural } from '@/lib/utils'

export interface HighlightItem {
  key: 'scorer' | 'wins' | 'winRate'
  title: string
  totals: PlayerTotals | null
  /** The big number, e.g. "7 gols"; null when nobody qualifies. */
  value: string | null
  /** The small line under it, or why nobody qualifies. */
  detail: string
}

/** The three highlight cards of the ranking, shared by the page and the exported image. */
export function rankingHighlights(totals: readonly PlayerTotals[]): HighlightItem[] {
  const h = highlights(totals)
  return [
    {
      key: 'scorer',
      title: 'Artilheiro',
      totals: h.scorer,
      value: h.scorer && plural(h.scorer.goals, 'gol'),
      detail: h.scorer ? plural(h.scorer.assists, 'assistência') : 'Ninguém ainda',
    },
    {
      key: 'wins',
      title: 'Mais vitórias',
      totals: h.mostWins,
      value: h.mostWins && plural(h.mostWins.wins, 'vitória'),
      detail: h.mostWins ? plural(h.mostWins.matches, 'jogo') : 'Ninguém ainda',
    },
    {
      key: 'winRate',
      title: 'Melhor aproveitamento',
      totals: h.bestWinRate,
      value: h.bestWinRate && `${h.bestWinRate.winRate.toFixed(0)}%`,
      detail: h.bestWinRate ? `${h.bestWinRate.wins}V ${h.bestWinRate.draws}E ${h.bestWinRate.losses}D` : 'mín. 2 jogos',
    },
  ]
}
