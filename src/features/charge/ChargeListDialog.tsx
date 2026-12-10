import { useMemo, useState } from 'react'
import { Copy, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/form'
import { Spinner } from '@/components/ui/misc'
import { useAttendance } from '@/data/attendance'
import { usePlayerMap } from '@/data/players'
import { chargeText } from '@/domain/charge'
import { chargeKey } from '@/lib/constants'
import { cn, errorMessage } from '@/lib/utils'

interface Saved {
  amount: string
  pix: string
}

function loadSaved(groupId: string): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(chargeKey(groupId)) ?? '{}') as Partial<Saved>
    return { amount: saved.amount ?? '', pix: saved.pix ?? '' }
  } catch {
    return { amount: '', pix: '' }
  }
}

/**
 * The lista de cobrança of a pelada: everyone who was there, numbered, under the amount
 * and the Pix key, to copy or send on WhatsApp. The amount and the key are kept on this
 * device for the next pelada.
 */
export function ChargeListDialog({
  open,
  onClose,
  groupId,
  dayIds,
  label,
}: {
  open: boolean
  onClose: () => void
  groupId: string
  /** The match days of the pelada (usually one). */
  dayIds: readonly string[]
  /** "Pelada de quinta-feira, 10/12". */
  label: string
}) {
  const attendance = useAttendance(dayIds)
  const { map } = usePlayerMap(groupId)
  const [saved, setSaved] = useState(() => loadSaved(groupId))
  const [order, setOrder] = useState<'arrival' | 'name'>('arrival')
  const [left, setLeft] = useState<Set<string>>(() => new Set())

  const update = (change: Partial<Saved>) => {
    const next = { ...saved, ...change }
    setSaved(next)
    try {
      localStorage.setItem(chargeKey(groupId), JSON.stringify(next))
    } catch {
      // Private mode: the values just are not remembered.
    }
  }

  const people = useMemo(() => {
    const list = (attendance.data ?? []).map((id) => ({ id, name: map.get(id)?.name ?? 'Jogador removido' }))
    if (order === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
    return list
  }, [attendance.data, map, order])
  const included = people.filter((p) => !left.has(p.id))
  const numberOf = new Map(included.map((p, i) => [p.id, i + 1]))
  const names = included.map((p) => p.name)
  const text = chargeText({ amount: saved.amount, pix: saved.pix, names })

  const toggle = (id: string) =>
    setLeft((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Lista copiada. É só colar no WhatsApp.')
    } catch {
      toast.error('Não deu para copiar daqui. Use o botão do WhatsApp.')
    }
  }

  const ready = attendance.isSuccess && people.length > 0

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Lista de cobrança"
      description={attendance.isSuccess ? `${label} · ${people.length} ${people.length === 1 ? 'presente' : 'presentes'}` : label}
      footer={
        ready && (
          <>
            <Button variant="outline" onClick={copy}>
              <Copy /> Copiar texto
            </Button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              className={cn(
                'inline-flex h-11 items-center justify-center gap-2 rounded-lg border-2 border-tinta bg-[#25d366] px-4 font-display text-[1.05rem] uppercase tracking-wide text-tinta',
                'shadow-[2px_2px_0_var(--color-tinta)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none [&_svg]:size-4',
              )}
            >
              <MessageCircle /> Enviar no WhatsApp
            </a>
          </>
        )
      }
    >
      {attendance.isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner className="size-8" />
        </div>
      ) : attendance.isError ? (
        <p className="py-6 text-center text-sm text-destructive">Não deu para carregar a lista: {errorMessage(attendance.error)}</p>
      ) : people.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Ninguém marcou chegada nesta pelada.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
            <Field label="Valor (R$)" htmlFor="charge-amount">
              <Input
                id="charge-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="15,00"
                value={saved.amount}
                onChange={(e) => update({ amount: e.target.value })}
              />
            </Field>
            <Field label="Chave Pix" htmlFor="charge-pix">
              <Input
                id="charge-pix"
                autoComplete="off"
                autoCapitalize="none"
                placeholder="Celular, e-mail…"
                value={saved.pix}
                onChange={(e) => update({ pix: e.target.value })}
              />
            </Field>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-type text-xs uppercase tracking-wide text-muted-foreground">
                Na lista: {names.length} de {people.length}
              </h3>
              <div className="flex rounded-lg border-2 border-tinta p-0.5 text-xs font-semibold" role="group" aria-label="Ordem da lista">
                {(
                  [
                    ['arrival', 'Chegada'],
                    ['name', 'A–Z'],
                  ] as const
                ).map(([value, text]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={order === value}
                    onClick={() => setOrder(value)}
                    className={cn('rounded-md px-2.5 py-1', order === value ? 'bg-tinta text-canarinho' : 'text-muted-foreground')}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-tinta/10 overflow-hidden rounded-lg border-2 border-tinta bg-card">
              {people.map((p) => {
                const number = numberOf.get(p.id)
                const inList = number !== undefined
                return (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                      <input type="checkbox" checked={inList} onChange={() => toggle(p.id)} className="size-5 shrink-0 accent-[#0f7a37]" />
                      <span className="w-6 text-right font-display text-muted-foreground tabular">{number ? `${number}.` : ''}</span>
                      <span className={cn('min-w-0 flex-1 truncate', inList ? 'font-semibold' : 'text-muted-foreground line-through')}>{p.name}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
            <p className="mt-1.5 text-xs text-muted-foreground">Desmarque quem não paga nesta pelada, como um mensalista.</p>
          </div>

          <details className="rounded-lg border-2 border-tinta/25 bg-muted/50 px-3 py-2 text-sm">
            <summary className="cursor-pointer font-type text-xs uppercase tracking-wide text-muted-foreground">Ver o texto</summary>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-sm">{text}</pre>
          </details>
        </div>
      )}
    </Dialog>
  )
}
