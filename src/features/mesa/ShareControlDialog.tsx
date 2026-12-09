import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { format, isToday } from 'date-fns'
import { Copy, MessageCircle, Share2, Smartphone, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Spinner } from '@/components/ui/misc'
import { keys } from '@/data/keys'
import { mesaUrl, useAnonymousSignInsEnabled, useDayGuests, useMatchLink } from '@/data/links'
import { rpc } from '@/data/rpc'
import type { MatchDay, MatchDayGuest } from '@/lib/db'
import { cn, errorMessage, localDateISO, plural } from '@/lib/utils'

/**
 * Admin dialog of the link da mesa: create the day's link, share it (QR code, WhatsApp,
 * copy), see which phones joined and remove one, cancel or renew the link.
 */
export function ShareControlDialog({
  open,
  onClose,
  day,
  groupId,
  groupName,
}: {
  open: boolean
  onClose: () => void
  /** The open match day, or null when nobody arrived yet: creating the link opens it. */
  day: MatchDay | null
  groupId: string
  groupName: string
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const link = useMatchLink(day?.id)
  const guests = useDayGuests(day?.id)
  const anonymous = useAnonymousSignInsEnabled()
  const [busy, setBusy] = useState(false)

  const active = link.data && Date.parse(link.data.expires_at) > Date.now() ? link.data : null
  const expired = !!link.data && !active
  const url = active ? mesaUrl(active.token) : ''
  const qr = useQrCode(url)
  const devices = (guests.data ?? []).filter((g) => g.link_id === active?.id)

  const run = async (work: () => Promise<unknown>, success: string) => {
    setBusy(true)
    try {
      await work()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['match-link'] }),
        queryClient.invalidateQueries({ queryKey: ['day-guests'] }),
      ])
      toast.success(success)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const create = () =>
    run(async () => {
      let dayId = day?.id
      if (!dayId) {
        // No pelada open today yet: open it, as marking the first arrival would.
        dayId = (await rpc.openMatchDay(groupId, localDateISO())).id
        await queryClient.invalidateQueries({ queryKey: keys.openDay(groupId) })
      }
      await rpc.createMatchLink(dayId)
    }, 'Link criado. Mande para quem vai ajudar na mesa.')

  const renew = async () => {
    const ok = await confirm({
      title: 'Gerar um link novo?',
      description: 'O link atual para de funcionar. Quem entrou por ele precisa abrir o novo.',
      confirmLabel: 'Gerar link novo',
    })
    if (ok) await create()
  }

  const revoke = async () => {
    const ok = await confirm({
      title: 'Cancelar o link?',
      description: 'Ninguém mais entra por ele, e quem já entrou deixa de controlar a pelada.',
      confirmLabel: 'Cancelar link',
      destructive: true,
    })
    if (ok && day) await run(() => rpc.revokeMatchLink(day.id), 'Link cancelado')
  }

  const setBlocked = async (guest: MatchDayGuest, blocked: boolean) => {
    if (!day) return
    if (blocked) {
      const ok = await confirm({
        title: `Tirar ${guest.display_name} da mesa?`,
        description: 'Esse celular deixa de controlar a pelada e não consegue entrar de novo por este link.',
        confirmLabel: 'Tirar da mesa',
        destructive: true,
      })
      if (!ok) return
    }
    await run(
      () => rpc.setGuestBlocked(day.id, guest.user_id, blocked),
      blocked ? `${guest.display_name} saiu da mesa` : `${guest.display_name} pode voltar para a mesa`,
    )
  }

  const shareText = `Mesa da pelada de hoje (${groupName}): abra no celular para marcar o tempo, os gols e as assistências. ${url}`
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copiado')
    } catch {
      toast.error('Não deu para copiar. Segure o dedo no link para copiar.')
    }
  }

  const share = async () => {
    try {
      await navigator.share({ title: 'Mesa da pelada', text: shareText })
    } catch {
      // Closing the share sheet is not an error.
    }
  }

  const expires = active ? new Date(active.expires_at) : null
  const until = expires && `${isToday(expires) ? 'hoje' : 'amanhã'} às ${format(expires, 'HH:mm')}`

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="Compartilhar controle"
      description="Outros celulares controlam a pelada de hoje com você, sem criar conta."
      footer={
        active ? (
          <>
            <Button variant="destructive-outline" onClick={revoke} disabled={busy}>
              Cancelar link
            </Button>
            <Button variant="outline" onClick={renew} disabled={busy}>
              Gerar link novo
            </Button>
          </>
        ) : (
          <Button onClick={create} disabled={busy || (!!day && link.isLoading)}>
            {expired ? 'Gerar link novo' : 'Criar link'}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {anonymous.data === false && (
          <div className="flex gap-2 rounded-lg border-2 border-destructive bg-destructive-soft p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <p>
              <strong>Falta um passo no Supabase.</strong> Em Authentication → Sign In / Providers, ligue{' '}
              <strong>“Allow anonymous sign-ins”</strong> e salve. Sem isso, o link não abre nos outros celulares.
            </p>
          </div>
        )}

        {day && link.isLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : active ? (
          <>
            <div className="flex flex-col items-center gap-2">
              <div className="flex size-44 items-center justify-center rounded-xl border-2 border-tinta bg-[#fffdf6] p-2 shadow-[3px_3px_0_var(--color-tinta)]">
                {qr ? <img src={qr} alt="QR code do link da mesa" className="size-full [image-rendering:pixelated]" /> : <Spinner />}
              </div>
              <p className="text-center text-xs text-muted-foreground">Aponte a câmera do outro celular para o código.</p>
            </div>

            <div className="flex items-center gap-2">
              <input
                readOnly
                value={url}
                aria-label="Link da mesa"
                onFocus={(e) => e.target.select()}
                className="h-10 min-w-0 flex-1 rounded-lg border-2 border-tinta/30 bg-muted px-2 font-type text-xs"
              />
              <Button variant="outline" size="sm" onClick={copy}>
                <Copy /> Copiar
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  'inline-flex h-11 items-center justify-center gap-2 rounded-lg border-2 border-tinta bg-[#25d366] font-display text-[1.05rem] uppercase tracking-wide text-tinta',
                  'shadow-[2px_2px_0_var(--color-tinta)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none [&_svg]:size-4',
                  !canShare && 'col-span-2',
                )}
              >
                <MessageCircle /> WhatsApp
              </a>
              {canShare && (
                <Button variant="outline" onClick={share}>
                  <Share2 /> Compartilhar
                </Button>
              )}
            </div>

            <p className="text-sm text-muted-foreground">
              Vale até <strong className="text-foreground">{until}</strong> ou até você encerrar a pelada. Quem entrar controla a chegada, o sorteio, o
              tempo, os gols, os cartões, as substituições e os próximos times. Peladeiros, estrelas, configurações e histórico continuam só com
              você.
            </p>

            <div>
              <h3 className="mb-2 font-type text-xs uppercase tracking-wide text-muted-foreground">
                Na mesa {devices.length > 0 && `(${plural(devices.filter((d) => !d.blocked_at).length, 'celular', 'celulares')})`}
              </h3>
              {devices.length === 0 ? (
                <p className="rounded-lg border-2 border-dashed border-tinta/25 p-4 text-center text-sm text-muted-foreground">
                  Ninguém entrou ainda.
                </p>
              ) : (
                <ul className="divide-y divide-tinta/10 rounded-lg border-2 border-tinta bg-card">
                  {devices.map((g) => (
                    <li key={g.user_id} className="flex items-center gap-3 px-3 py-2">
                      <Smartphone className={cn('size-5 shrink-0', g.blocked_at ? 'text-muted-foreground' : 'text-primary')} />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block truncate font-semibold', g.blocked_at && 'text-muted-foreground line-through')}>{g.display_name}</span>
                        <span className="text-xs text-muted-foreground">entrou às {format(new Date(g.joined_at), 'HH:mm')}</span>
                      </span>
                      {g.blocked_at ? (
                        <>
                          <Badge variant="outline">Removido</Badge>
                          <Button size="sm" variant="ghost" onClick={() => setBlocked(g, false)} disabled={busy}>
                            Permitir
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="destructive-outline" onClick={() => setBlocked(g, true)} disabled={busy}>
                          Remover
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3 text-sm">
            {expired && (
              <p className="rounded-lg border-2 border-tinta/30 bg-muted p-3 font-semibold">O link anterior expirou. Gere um novo para continuar.</p>
            )}
            <p>
              Crie um link e mande no grupo da pelada. Quem abrir no celular diz o nome e passa a controlar a pelada de hoje junto com você: a chegada,
              o sorteio, o tempo, os gols e assistências, os cartões, as substituições e os próximos times.
            </p>
            <p className="text-muted-foreground">
              Peladeiros, estrelas, configurações e histórico continuam só com você. O link vale por 12 horas ou até você encerrar a pelada, e dá para
              cancelar quando quiser.
            </p>
          </div>
        )}
      </div>
    </Dialog>
  )
}

/** Data URL of a QR code for `text` (the library loads only when needed). */
function useQrCode(text: string) {
  const [image, setImage] = useState('')
  useEffect(() => {
    setImage('')
    if (!text) return
    let cancelled = false
    import('qrcode')
      .then((QR) => QR.toDataURL(text, { margin: 1, width: 416, errorCorrectionLevel: 'M', color: { dark: '#141414', light: '#fffdf6' } }))
      .then((data) => !cancelled && setImage(data))
      .catch(() => !cancelled && setImage(''))
    return () => {
      cancelled = true
    }
  }, [text])
  return image
}
