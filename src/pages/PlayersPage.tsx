import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Camera, Plus, Search, Star, UserPlus, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Slider, Switch } from '@/components/ui/form'
import { Avatar, Badge, EmptyState, PageHeader, PageLoader } from '@/components/ui/misc'
import {
  GOALKEEPER_ATTRIBUTES,
  OUTFIELD_ATTRIBUTES,
  POSITIONS,
  computeRating,
  isGoalkeeper,
  starsFor,
  type Attributes,
} from '@/domain/rating'
import { useCurrentGroup } from '@/data/group-context'
import { keys } from '@/data/keys'
import { deletePlayer, removePhoto, savePlayer, uploadPlayerPhoto, usePlayers } from '@/data/players'
import type { Foot, Player, PlayerInput } from '@/lib/db'
import { photoUrl } from '@/lib/supabase'
import { cn, errorMessage, formatRating, initials, plural } from '@/lib/utils'

export function PlayersPage() {
  const { group, isAdmin } = useCurrentGroup()
  const { data: players, isLoading } = usePlayers(group.id)
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [editing, setEditing] = useState<Player | 'new' | null>(null)

  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    return (players ?? []).filter(
      (p) => (showInactive || p.is_active) && (!term || p.name.toLocaleLowerCase('pt-BR').includes(term)),
    )
  }, [players, search, showInactive])

  const inactiveCount = (players ?? []).filter((p) => !p.is_active).length

  return (
    <>
      <PageHeader
        title="Peladeiros"
        description={plural((players ?? []).filter((p) => p.is_active).length, 'jogador ativo', 'jogadores ativos')}
        actions={
          isAdmin && (
            <Button onClick={() => setEditing('new')}>
              <UserPlus /> Novo peladeiro
            </Button>
          )
        }
      />

      {isLoading ? (
        <PageLoader />
      ) : (players ?? []).length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="Nenhum peladeiro cadastrado"
          description="Comece adicionando os jogadores do seu grupo. A nota de cada um é usada para equilibrar os times."
          action={
            isAdmin && (
              <Button onClick={() => setEditing('new')}>
                <Plus /> Adicionar peladeiro
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar peladeiro" className="pl-9" />
            </div>
            {inactiveCount > 0 && (
              <label className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <Switch checked={showInactive} onCheckedChange={setShowInactive} />
                Mostrar inativos ({inactiveCount})
              </label>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((p) => (
              <button
                key={p.id}
                onClick={() => setEditing(p)}
                className={cn(
                  'flex items-center gap-3 rounded-card border border-border bg-card p-3 text-left shadow-sm transition hover:border-primary/40',
                  !p.is_active && 'opacity-60',
                )}
              >
                <Avatar name={p.name} path={p.photo_path} className="size-14 text-base" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold">{p.name}</span>
                    {p.shirt_number != null && <span className="text-xs font-semibold text-muted-foreground">#{p.shirt_number}</span>}
                  </div>
                  <Stars rating={p.rating} />
                  <p className="truncate text-xs text-muted-foreground">
                    {p.positions.length ? p.positions.join(', ') : 'Sem posição'}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant="primary" className="text-sm">{formatRating(p.rating)}</Badge>
                  {!p.is_active && <Badge variant="outline">Inativo</Badge>}
                </div>
              </button>
            ))}
          </div>
          {visible.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum peladeiro encontrado.</p>}
        </>
      )}

      {editing && (
        <PlayerDialog
          player={editing === 'new' ? null : editing}
          readOnly={!isAdmin}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function Stars({ rating }: { rating: number }) {
  const filled = starsFor(rating)
  return (
    <span className="flex gap-0.5" aria-label={`Nota ${formatRating(rating)}`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={cn('size-3.5', i < filled ? 'fill-accent text-accent' : 'text-border')} />
      ))}
    </span>
  )
}

const DEFAULT_ATTRS: Attributes = {
  pace: 5, shooting: 5, passing: 5, dribbling: 5, defending: 5, physical: 5,
  reach: 5, distribution: 5, positioning: 5, reflexes: 5, elasticity: 5,
}

function PlayerDialog({ player, readOnly, onClose }: { player: Player | null; readOnly: boolean; onClose: () => void }) {
  const { group } = useCurrentGroup()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const fileInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(player?.name ?? '')
  const [positions, setPositions] = useState<string[]>(player?.positions ?? [])
  // Every attribute is loaded from the player, goalkeeper ones included.
  const [attrs, setAttrs] = useState<Attributes>(() =>
    player
      ? (Object.fromEntries(Object.keys(DEFAULT_ATTRS).map((k) => [k, player[k as keyof Attributes]])) as Attributes)
      : DEFAULT_ATTRS,
  )
  const [shirt, setShirt] = useState(player?.shirt_number?.toString() ?? '')
  const [foot, setFoot] = useState<Foot>(player?.preferred_foot ?? 'right')
  const [active, setActive] = useState(player?.is_active ?? true)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | undefined>(photoUrl(player?.photo_path))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!photoFile) return
    const url = URL.createObjectURL(photoFile)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photoFile])

  const gk = isGoalkeeper(positions)
  const attributeList = gk ? GOALKEEPER_ATTRIBUTES : OUTFIELD_ATTRIBUTES
  const rating = computeRating(positions, attrs)

  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.players(group.id) })

  const save = async () => {
    setBusy(true)
    try {
      const input: PlayerInput = {
        name: name.trim(),
        positions,
        shirt_number: shirt === '' ? null : Number(shirt),
        preferred_foot: foot,
        is_active: active,
        photo_path: player?.photo_path ?? null,
        ...attrs,
      }
      const id = await savePlayer(group.id, input, player?.id)
      if (photoFile) {
        const path = await uploadPlayerPhoto(group.id, id, photoFile)
        await savePlayer(group.id, { ...input, photo_path: path }, id)
        if (player?.photo_path) await removePhoto(player.photo_path)
      }
      await refresh()
      toast.success(player ? 'Peladeiro atualizado!' : 'Peladeiro cadastrado!')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!player) return
    const ok = await confirm({
      title: `Excluir ${player.name}?`,
      description: 'Só é possível excluir quem ainda não jogou nenhuma partida. Para os demais, desmarque "Jogador ativo".',
      confirmLabel: 'Excluir',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await deletePlayer(player)
      await refresh()
      toast.success('Peladeiro excluído.')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={readOnly ? player?.name : player ? 'Editar peladeiro' : 'Novo peladeiro'}
      description={readOnly ? 'Somente administradores podem editar peladeiros.' : undefined}
      footer={
        !readOnly && (
          <>
            {player && (
              <Button variant="destructive-outline" onClick={remove} disabled={busy} className="sm:mr-auto">
                Excluir
              </Button>
            )}
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={busy || !name.trim()}>
              {busy ? 'Salvando...' : 'Salvar'}
            </Button>
          </>
        )
      }
    >
      <fieldset disabled={readOnly || busy} className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <span className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xl font-bold text-primary">
            {preview ? <img src={preview} alt="" className="size-full object-cover" /> : initials(name)}
          </span>
          {!readOnly && (
            <div>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
              />
              <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                <Camera /> {preview ? 'Trocar foto' : 'Escolher foto'}
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">JPG, PNG ou WEBP, até 5 MB</p>
            </div>
          )}
        </div>

        <Field label="Nome *" htmlFor="player-name">
          <Input id="player-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Nome ou apelido" />
        </Field>

        <Field label="Posições (até 3)" hint={gk ? 'Goleiro: a nota usa os atributos de goleiro.' : undefined}>
          {positions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {positions.map((pos) => (
                <Badge key={pos} variant="primary" className="py-1 pl-2.5 pr-1 text-sm">
                  {pos}
                  {!readOnly && (
                    <button type="button" onClick={() => setPositions(positions.filter((p) => p !== pos))} className="rounded-full p-0.5 hover:bg-primary/10" aria-label={`Remover ${pos}`}>
                      <X className="size-3.5" />
                    </button>
                  )}
                </Badge>
              ))}
            </div>
          )}
          {!readOnly && positions.length < 3 && (
            <Select value="" onChange={(e) => e.target.value && setPositions([...positions, e.target.value])}>
              <option value="">Adicionar posição</option>
              {POSITIONS.filter((p) => !positions.includes(p)).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="rounded-xl border border-border p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold">{gk ? 'Atributos de goleiro' : 'Atributos'}</span>
            <span className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Nota geral</span>
              <span className="rounded-lg bg-primary px-2 py-0.5 text-lg font-extrabold text-primary-foreground tabular">{formatRating(rating)}</span>
            </span>
          </div>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {attributeList.map((a) => (
              <div key={a.key}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <label htmlFor={`attr-${a.key}`} className="font-medium">
                    {a.emoji} {a.label}
                  </label>
                  <span className="font-bold tabular">{attrs[a.key]}</span>
                </div>
                <Slider id={`attr-${a.key}`} label={a.label} value={attrs[a.key]} onChange={(v) => setAttrs({ ...attrs, [a.key]: v })} />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Número da camisa" htmlFor="shirt">
            <Input id="shirt" type="number" inputMode="numeric" min={0} max={999} value={shirt} onChange={(e) => setShirt(e.target.value)} placeholder="Ex: 10" />
          </Field>
          <Field label="Melhor pé" htmlFor="foot">
            <Select id="foot" value={foot} onChange={(e) => setFoot(e.target.value as Foot)}>
              <option value="right">Direito</option>
              <option value="left">Esquerdo</option>
              <option value="both">Ambos</option>
            </Select>
          </Field>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
          <span>
            <span className="block text-sm font-semibold">Jogador ativo</span>
            <span className="text-xs text-muted-foreground">Inativos não aparecem na lista de chegada.</span>
          </span>
          <Switch checked={active} onCheckedChange={setActive} disabled={readOnly} />
        </label>
      </fieldset>
    </Dialog>
  )
}
