import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { LogOut } from 'lucide-react'
import { BrandMark } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { PageLoader } from '@/components/ui/misc'
import { useAuth } from '@/data/auth'
import { GroupContext } from '@/data/group-context'
import { keys } from '@/data/keys'
import { useOpenMatchDay } from '@/data/matchday'
import { useGroupRealtime } from '@/data/realtime'
import { rpc, type JoinResult } from '@/data/rpc'
import { AuthCover } from '@/features/auth/cover'
import { PosterField, PosterInput, posterButton } from '@/features/auth/poster'
import { MESA_LAST_KEY, MESA_NAME_KEY } from '@/lib/constants'
import type { Group } from '@/lib/db'
import { supabase } from '@/lib/supabase'
import { capitalizeFirst, errorMessage } from '@/lib/utils'

const MatchesPage = lazy(() => import('@/features/matches/MatchesPage').then((m) => ({ default: m.MatchesPage })))

const LINK_STATE_TEXT = {
  revoked: { title: 'Este link foi cancelado', text: 'Peça um link novo ao responsável pela pelada.' },
  closed: { title: 'Esta pelada já acabou', text: 'O responsável encerrou a pelada. Na próxima, ele manda um link novo.' },
  expired: { title: 'Este link expirou', text: 'Peça um link novo ao responsável pela pelada.' },
} as const

/**
 * /mesa/:token — the link da mesa. The visitor says their name, gets an anonymous
 * session (no account) and runs the day's matches on their own phone.
 */
export function MesaPage() {
  const { token = '' } = useParams()
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const peek = useQuery({ queryKey: ['mesa-peek', token], queryFn: () => rpc.peekMatchLink(token), retry: 1, staleTime: 0 })
  const [name, setName] = useState(() => localStorage.getItem(MESA_NAME_KEY) ?? '')
  const [joined, setJoined] = useState<JoinResult | null>(null)
  const [joining, setJoining] = useState(false)
  const [autoTried, setAutoTried] = useState(false)
  const [error, setError] = useState('')
  const linkOk = peek.data?.state === 'ok'

  const join = async (who: string) => {
    setJoining(true)
    setError('')
    try {
      if (!session) {
        const { error: signInError } = await supabase.auth.signInAnonymously({ options: { data: { display_name: who } } })
        if (signInError) throw signInError
      }
      const result = await rpc.joinMatchDay(token, who)
      if (result.role === 'admin') {
        // The group's admin opened their own link: same screen as always.
        navigate(`/g/${result.group_id}/partidas`, { replace: true })
        return
      }
      localStorage.setItem(MESA_NAME_KEY, who)
      localStorage.setItem(MESA_LAST_KEY, token)
      setJoined(result)
    } catch (err) {
      setError(joinErrorMessage(err))
    } finally {
      setJoining(false)
    }
  }

  // A phone that was already at this table (or a signed-in account) goes straight in.
  useEffect(() => {
    if (loading || autoTried || !linkOk) return
    setAutoTried(true)
    if (!session) return
    const saved = localStorage.getItem(MESA_NAME_KEY)
    const accountName = session.user.is_anonymous ? '' : String(session.user.user_metadata?.display_name ?? '')
    const who = saved || accountName
    if (who) void join(who)
  }, [loading, autoTried, linkOk, session])

  const leave = async () => {
    localStorage.removeItem(MESA_LAST_KEY)
    setJoined(null)
    setError('')
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'mesa-peek' })
    if (!session?.user.is_anonymous) return navigate('/', { replace: true })
    await supabase.auth.signOut()
    await peek.refetch()
  }

  if (loading || peek.isLoading) return <PageLoader />
  if (peek.isError) {
    return <MesaMessage title="Não deu para abrir o link" text={errorMessage(peek.error)} action={<Button onClick={() => peek.refetch()}>Tentar de novo</Button>} />
  }
  if (!peek.data) return <MesaMessage title="Link inválido" text="Confira se o link foi copiado inteiro, ou peça outro ao responsável pela pelada." />
  if (peek.data.state !== 'ok') return <MesaMessage {...LINK_STATE_TEXT[peek.data.state]} />
  if (joined) return <GuestMesa groupId={joined.group_id} name={localStorage.getItem(MESA_NAME_KEY) ?? name} onLeave={leave} />
  if (!autoTried || (joining && !error && session)) return <PageLoader />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const who = name.trim()
    if (!who) return setError('Diga seu nome.')
    void join(who)
  }

  return (
    <AuthCover>
      <p className="font-type text-[13px] uppercase tracking-wide text-tinta/70">Mesa da pelada</p>
      <h2 className="font-display text-3xl uppercase leading-tight tracking-wide">{peek.data.group_name}</h2>
      <p className="text-sm text-tinta/80">{capitalizeFirst(format(new Date(`${peek.data.played_on}T12:00:00`), "EEEE, dd 'de' MMMM", { locale: ptBR }))}</p>
      <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
        <PosterField label="Seu nome" htmlFor="mesa-name" hint="Aparece nos lances que você marcar.">
          <PosterInput id="mesa-name" autoComplete="nickname" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Como te chamam na pelada" />
        </PosterField>
        {error && <p className="rounded-lg border-2 border-destructive bg-destructive-soft p-3 text-sm font-semibold text-destructive">{error}</p>}
        <Button type="submit" size="lg" disabled={joining} className={posterButton}>
          {joining ? 'Entrando...' : 'Entrar na mesa'}
        </Button>
        <p className="-rotate-1 text-center font-hand text-xl leading-tight text-anil">Sem cadastro: é só dizer quem é você e marcar os gols.</p>
      </form>
    </AuthCover>
  )
}

function joinErrorMessage(err: unknown) {
  const e = err as { code?: string; message?: string } | null
  if (e?.code === 'anonymous_provider_disabled' || /Anonymous sign-ins are disabled/i.test(e?.message ?? '')) {
    return 'O app ainda não libera a entrada sem cadastro. Avise o responsável pela pelada: no Supabase, em Authentication → Sign In / Providers, falta ligar “Allow anonymous sign-ins”.'
  }
  if (/rate limit/i.test(e?.message ?? '')) return 'Muita gente entrou agora pela mesma rede. Espere um pouco e tente de novo.'
  return errorMessage(err)
}

function MesaMessage({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <AuthCover>
      <p className="font-type text-[13px] uppercase tracking-wide text-tinta/70">Mesa da pelada</p>
      <h2 className="font-display text-3xl uppercase leading-tight tracking-wide">{title}</h2>
      <p className="mt-2 text-tinta/80">{text}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </AuthCover>
  )
}

/** The day's matches for a guest: the Partidas screen, without the rest of the app. */
function GuestMesa({ groupId, name, onLeave }: { groupId: string; name: string; onLeave: () => void }) {
  const confirm = useConfirm()
  // Under keys.group(...) so the match screen's refreshes reach it. It goes empty as
  // soon as the link stops working (cancelled, expired, pelada closed, phone removed).
  const group = useQuery({
    queryKey: [...keys.group(groupId), 'mesa'],
    refetchInterval: 60_000,
    queryFn: async (): Promise<Group | null> => {
      const { data, error } = await supabase.from('groups').select('*').eq('id', groupId).maybeSingle()
      if (error) throw error
      return data as Group | null
    },
  })
  const day = useOpenMatchDay(group.data ? groupId : '')
  useGroupRealtime(group.data ? groupId : '')

  const leave = async () => {
    const ok = await confirm({ title: 'Sair da mesa?', description: 'Para voltar, é só abrir o link de novo.', confirmLabel: 'Sair' })
    if (ok) onLeave()
  }

  if (group.isLoading || (group.data && day.isLoading)) return <PageLoader />
  if (group.isError) {
    return <MesaMessage title="Sem conexão" text={errorMessage(group.error)} action={<Button onClick={() => group.refetch()}>Tentar de novo</Button>} />
  }
  if (!group.data || !day.data) {
    return (
      <MesaMessage
        title="Este link não vale mais"
        text="A pelada foi encerrada, o link foi cancelado ou este celular foi tirado da mesa. Se precisar, peça um link novo ao responsável."
        action={
          <Button variant="outline" onClick={onLeave}>
            <LogOut /> Sair
          </Button>
        }
      />
    )
  }

  return (
    <GroupContext.Provider value={{ ...group.data, role: 'guest' }}>
      <div className="min-h-dvh">
        <header className="sticky top-0 z-30 flex items-center gap-2.5 border-b-2 border-tinta bg-card/95 px-4 py-2.5 backdrop-blur">
          <BrandMark className="size-8" />
          <span className="min-w-0 flex-1 truncate pt-0.5 font-display text-xl uppercase leading-none tracking-wide">{group.data.name}</span>
          <span className="rounded-md border-2 border-tinta bg-canarinho px-1.5 font-display text-sm uppercase tracking-wide">Mesa</span>
        </header>
        <main className="mx-auto max-w-5xl px-4 pb-10 pt-5 sm:px-6 lg:pt-8">
          <Suspense fallback={<PageLoader />}>
            <MatchesPage />
          </Suspense>
          <p className="mt-10 text-center text-sm text-muted-foreground">
            Você está na mesa como <strong className="text-foreground">{name}</strong>.{' '}
            <button type="button" onClick={leave} className="font-semibold text-primary underline">
              Sair
            </button>
          </p>
        </main>
      </div>
    </GroupContext.Provider>
  )
}
