import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/data/auth'
import { AuthCover } from '@/features/auth/cover'
import { PosterField, PosterInput, posterButton } from '@/features/auth/poster'
import { supabase } from '@/lib/supabase'
import { loginEmail, normalizeUsername, usernameProblem } from '@/lib/username'
import { CONFIRM_EMAIL_ON_MESSAGE, cn, errorMessage } from '@/lib/utils'

// Phones capitalize and autocorrect the first word; a username must stay as typed.
const usernameInputProps = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const

const posterTab = cn(
  'h-10 rounded-lg font-display text-lg font-normal uppercase tracking-wider text-tinta/60',
  'data-[state=active]:bg-tinta data-[state=active]:text-canarinho data-[state=active]:shadow-none',
)

export function AuthPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [busy, setBusy] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [name, setName] = useState('')

  // A link-da-mesa (anonymous) session can still sign in with an account here.
  if (session && !session.user.is_anonymous) return <Navigate to={from} replace />

  const signIn = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(username), password })
    setBusy(false)
    if (error) return toast.error(errorMessage(error))
    navigate(from, { replace: true })
  }

  const signUp = async (e: FormEvent) => {
    e.preventDefault()
    const user = normalizeUsername(username)
    const problem = usernameProblem(user)
    if (problem) return toast.error(problem)
    if (password !== repeat) return toast.error('As senhas não são iguais.')
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: loginEmail(user),
      password,
      options: { data: { display_name: name.trim() || user } },
    })
    setBusy(false)
    if (error) return toast.error(errorMessage(error))
    // No session means the project still asks for e-mail confirmation, which a
    // username account can never complete.
    if (!data.session) return toast.error(CONFIRM_EMAIL_ON_MESSAGE, { duration: 15000 })
    toast.success(`Conta criada! Seu usuário é ${user}.`)
    navigate('/grupos', { replace: true })
  }

  return (
    <AuthCover>
      <Tabs defaultValue="login">
        <TabsList className="mb-5 rounded-xl border-2 border-tinta bg-transparent p-1">
          <TabsTrigger value="login" className={posterTab}>
            Entrar
          </TabsTrigger>
          <TabsTrigger value="signup" className={posterTab}>
            Cadastrar
          </TabsTrigger>
        </TabsList>
        <TabsContent value="login">
          <form onSubmit={signIn} className="flex flex-col gap-4">
            <PosterField label="Nome de usuário" htmlFor="login-username">
              <PosterInput id="login-username" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} {...usernameInputProps} />
            </PosterField>
            <PosterField label="Senha" htmlFor="login-password">
              <PosterInput id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </PosterField>
            <Button type="submit" size="lg" disabled={busy} className={posterButton}>
              {busy ? 'Entrando...' : 'Entrar'}
            </Button>
            <p className="-rotate-1 text-center font-hand text-xl leading-tight text-anil">Esqueceu a senha? Peça ao responsável pelo app para criar uma nova.</p>
          </form>
        </TabsContent>
        <TabsContent value="signup">
          <form onSubmit={signUp} className="flex flex-col gap-4">
            <PosterField label="Seu nome" htmlFor="signup-name">
              <PosterInput id="signup-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como te chamam na pelada" />
            </PosterField>
            <PosterField label="Nome de usuário" htmlFor="signup-username" hint="Letras, números, ponto, hífen ou _ (ex.: joao.silva). É com ele que você entra.">
              <PosterInput id="signup-username" autoComplete="username" required maxLength={20} value={username} onChange={(e) => setUsername(e.target.value)} {...usernameInputProps} />
            </PosterField>
            <PosterField label="Senha" htmlFor="signup-password" hint="Mínimo de 6 caracteres">
              <PosterInput id="signup-password" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
            </PosterField>
            <PosterField label="Repita a senha" htmlFor="signup-repeat">
              <PosterInput id="signup-repeat" type="password" autoComplete="new-password" required minLength={6} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
            </PosterField>
            <Button type="submit" size="lg" disabled={busy} className={posterButton}>
              {busy ? 'Cadastrando...' : 'Criar conta'}
            </Button>
          </form>
        </TabsContent>
      </Tabs>
    </AuthCover>
  )
}
