import { useEffect, useState } from 'react'
import { format, isSameDay } from 'date-fns'
import { Download, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/misc'
import type { DateRange } from '@/data/history'
import type { PlayerTotals } from '@/domain/stats'
import type { Player } from '@/lib/db'
import { photoUrl } from '@/lib/supabase'
import { errorMessage } from '@/lib/utils'
import type { HighlightItem } from './highlights'
import { renderRankingImages, type RankingImageInput } from './ranking-image'

type State =
  | { status: 'drawing' }
  | { status: 'ready'; files: File[]; urls: string[] }
  | { status: 'failed'; message: string }

/**
 * Turns the ranking on screen into PNG images for WhatsApp and lets the person share
 * them (the phone's share sheet) or save them.
 */
export function RankingShareDialog({
  open,
  onClose,
  groupName,
  range,
  periodLabel,
  matchCount,
  ranking,
  highlights,
  players,
}: {
  open: boolean
  onClose: () => void
  groupName: string
  range: DateRange
  periodLabel: string
  matchCount: number
  ranking: PlayerTotals[]
  highlights: HighlightItem[]
  players: Map<string, Player>
}) {
  // The images show the ranking as it was when the dialog opened.
  const [input] = useState<RankingImageInput>(() => {
    const name = (id: string) => players.get(id)?.name ?? 'Jogador removido'
    const photo = (id: string) => photoUrl(players.get(id)?.photo_path)
    return {
      groupName,
      periodLabel,
      matchCount,
      rows: ranking.map((t) => ({ name: name(t.playerId), photoUrl: photo(t.playerId), totals: t })),
      highlights: highlights.map((h) => ({
        title: h.title,
        name: h.totals ? name(h.totals.playerId) : null,
        photoUrl: h.totals ? photo(h.totals.playerId) : undefined,
        value: h.value,
        detail: h.detail,
      })),
    }
  })
  const [baseName] = useState(() => fileBaseName(groupName, range))
  const [state, setState] = useState<State>({ status: 'drawing' })

  useEffect(() => {
    let cancelled = false
    let urls: string[] = []
    renderRankingImages(input)
      .then((blobs) => {
        if (cancelled) return
        const files = blobs.map(
          (blob, i) => new File([blob], blobs.length > 1 ? `${baseName}-${i + 1}de${blobs.length}.png` : `${baseName}.png`, { type: 'image/png' }),
        )
        urls = files.map((f) => URL.createObjectURL(f))
        setState({ status: 'ready', files, urls })
      })
      .catch((err) => {
        if (!cancelled) setState({ status: 'failed', message: errorMessage(err) })
      })
    return () => {
      cancelled = true
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [input, baseName])

  const ready = state.status === 'ready' ? state : null
  const canShare = !!ready && typeof navigator.canShare === 'function' && navigator.canShare({ files: ready.files })

  // Called straight from the tap: phones only open the share sheet from a user gesture.
  const share = async () => {
    if (!ready) return
    try {
      await navigator.share({ files: ready.files })
    } catch (err) {
      if ((err as Error).name !== 'AbortError') toast.error('Não deu para compartilhar daqui. Use "Baixar" e envie as imagens pelo WhatsApp.')
    }
  }

  const download = () => {
    if (!ready) return
    ready.files.forEach((file, i) => {
      const a = document.createElement('a')
      a.href = ready.urls[i]
      a.download = file.name
      document.body.appendChild(a)
      a.click()
      a.remove()
    })
  }

  const count = ready?.files.length ?? 0

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Imagem do ranking"
      description={
        ready
          ? count > 1
            ? `${count} imagens no formato do WhatsApp. Elas vão juntas, na ordem.`
            : 'Uma imagem no formato do WhatsApp.'
          : 'Preparando a imagem para o WhatsApp.'
      }
      footer={
        ready && (
          <>
            <Button variant={canShare ? 'outline' : 'primary'} onClick={download}>
              <Download /> {count > 1 ? 'Baixar imagens' : 'Baixar imagem'}
            </Button>
            {canShare && (
              <Button onClick={share}>
                <Share2 /> Compartilhar
              </Button>
            )}
          </>
        )
      }
    >
      {state.status === 'drawing' && (
        <div className="flex flex-col items-center gap-3 py-10 text-sm text-muted-foreground">
          <Spinner className="size-8" />
          Desenhando o ranking…
        </div>
      )}
      {state.status === 'failed' && <p className="py-6 text-center text-sm text-destructive">Não deu para gerar a imagem: {state.message}</p>}
      {ready && (
        <div className="flex flex-col gap-3">
          <div className={count > 1 ? 'grid grid-cols-2 gap-3' : 'mx-auto w-full max-w-xs'}>
            {ready.urls.map((url, i) => (
              <figure key={url} className="flex flex-col gap-1">
                <img
                  src={url}
                  alt={count > 1 ? `Ranking, imagem ${i + 1} de ${count}` : 'Ranking'}
                  className="w-full rounded-lg border-2 border-tinta shadow-[3px_3px_0_var(--color-tinta)]"
                />
                {count > 1 && <figcaption className="text-center font-type text-xs text-muted-foreground">{i + 1} de {count}</figcaption>}
              </figure>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {canShare
              ? 'Toque em Compartilhar e escolha o WhatsApp.'
              : 'Baixe e envie pelo WhatsApp. No celular, você também pode tocar e segurar a imagem para salvar.'}
          </p>
        </div>
      )}
    </Dialog>
  )
}

function slug(text: string) {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'grupo'
  )
}

function fileBaseName(groupName: string, range: DateRange) {
  const from = format(range.from, 'yyyy-MM-dd')
  const period = isSameDay(range.from, range.to) ? from : `${from}-a-${format(range.to, 'yyyy-MM-dd')}`
  return `ranking-${slug(groupName)}-${period}`
}
