import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/data/auth'
import { supabase } from '@/lib/supabase'
import { loginEmail, normalizeUsername, usernameProblem } from '@/lib/username'
import { CONFIRM_EMAIL_ON_MESSAGE, errorMessage } from '@/lib/utils'

// Phones capitalize and autocorrect the first word; a username must stay as typed.
const usernameInputProps = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const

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

  if (session) return <Navigate to={from} replace />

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
    <div className="bg-hero flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-16 items-center justify-center rounded-full bg-brand shadow-[0_0_30px_hsl(145_80%_42%/0.35)]">
            <Trophy className="size-8 text-white" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Pelada Pro</h1>
          <p className="text-sm text-muted-foreground">Gerencie suas peladas como um profissional</p>
        </div>

        <Tabs defaultValue="login">
          <TabsList className="mb-5">
            <TabsTrigger value="login">Entrar</TabsTrigger>
            <TabsTrigger value="signup">Cadastrar</TabsTrigger>
          </TabsList>
          <TabsContent value="login">
            <form onSubmit={signIn} className="flex flex-col gap-4">
              <Field label="Nome de usuário" htmlFor="login-username">
                <Input id="login-username" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} {...usernameInputProps} />
              </Field>
              <Field label="Senha" htmlFor="login-password">
                <Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? 'Entrando...' : 'Entrar'}
              </Button>
              <p className="text-center text-xs text-muted-foreground">Esqueceu a senha? Peça ao responsável pelo app para criar uma nova.</p>
            </form>
          </TabsContent>
          <TabsContent value="signup">
            <form onSubmit={signUp} className="flex flex-col gap-4">
              <Field label="Seu nome" htmlFor="signup-name">
                <Input id="signup-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como te chamam na pelada" />
              </Field>
              <Field label="Nome de usuário" htmlFor="signup-username" hint="Letras, números, ponto, hífen ou _ (ex.: joao.silva). É com ele que você entra.">
                <Input id="signup-username" autoComplete="username" required maxLength={20} value={username} onChange={(e) => setUsername(e.target.value)} {...usernameInputProps} />
              </Field>
              <Field label="Senha" htmlFor="signup-password" hint="Mínimo de 6 caracteres">
                <Input id="signup-password" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Field label="Repita a senha" htmlFor="signup-repeat">
                <Input id="signup-repeat" type="password" autoComplete="new-password" required minLength={6} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
              </Field>
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? 'Cadastrando...' : 'Criar conta'}
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
