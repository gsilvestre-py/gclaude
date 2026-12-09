import { Link } from 'react-router-dom'
import { APP_NAME, BrandMark } from '@/components/brand'

export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="font-display text-7xl text-primary">404</p>
      <p className="text-muted-foreground">Página não encontrada.</p>
      <Link to="/" className="font-semibold text-primary underline">
        Voltar ao início
      </Link>
    </div>
  )
}

export function SetupRequiredPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canarinho p-4">
      <div className="w-full max-w-md rounded-2xl border-2 border-tinta bg-card p-6 shadow-[5px_5px_0_var(--color-tinta)]">
        <div className="mb-3 flex items-center gap-2 font-display text-xl uppercase tracking-wide">
          <BrandMark className="size-8" /> {APP_NAME}: configuração pendente
        </div>
        <p className="text-sm text-muted-foreground">
          Falta conectar o app ao Supabase. Crie um arquivo <code className="rounded bg-muted px-1">.env.local</code> com:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-secondary p-3 text-xs text-secondary-foreground">
          VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co{'\n'}VITE_SUPABASE_ANON_KEY=sua-chave-publica
        </pre>
      </div>
    </div>
  )
}
