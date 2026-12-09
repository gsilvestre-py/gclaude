import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/data/auth'
import { supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/utils'

export function AuthPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false)

  if (session) return <Navigate to={from} replace />

  const signIn = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) return toast.error(errorMessage(error))
    navigate(from, { replace: true })
  }

  const signUp = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: name.trim() || undefined }, emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    if (error) return toast.error(errorMessage(error))
    if (!data.session) {
      // Projects with e-mail confirmation on return no session until the link is clicked.
      setAwaitingConfirmation(true)
      return
    }
    toast.success('Conta criada!')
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

        {awaitingConfirmation ? (
          <div className="rounded-xl bg-primary-soft p-4 text-sm text-primary">
            Enviamos um link de confirmação para <strong>{email}</strong>. Abra seu e-mail, confirme a conta e depois
            entre aqui.
            <Button variant="outline" className="mt-3 w-full" onClick={() => setAwaitingConfirmation(false)}>
              Voltar para entrar
            </Button>
          </div>
        ) : (
          <Tabs defaultValue="login">
            <TabsList className="mb-5">
              <TabsTrigger value="login">Entrar</TabsTrigger>
              <TabsTrigger value="signup">Cadastrar</TabsTrigger>
            </TabsList>
            <TabsContent value="login">
              <form onSubmit={signIn} className="flex flex-col gap-4">
                <Field label="E-mail" htmlFor="login-email">
                  <Input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Field label="Senha" htmlFor="login-password">
                  <Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <Button type="submit" size="lg" disabled={busy}>
                  {busy ? 'Entrando...' : 'Entrar'}
                </Button>
              </form>
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={signUp} className="flex flex-col gap-4">
                <Field label="Seu nome" htmlFor="signup-name">
                  <Input id="signup-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como te chamam na pelada" />
                </Field>
                <Field label="E-mail" htmlFor="signup-email">
                  <Input id="signup-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Field label="Senha" htmlFor="signup-password" hint="Mínimo de 6 caracteres">
                  <Input id="signup-password" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <Button type="submit" size="lg" disabled={busy}>
                  {busy ? 'Cadastrando...' : 'Criar conta'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  )
}
