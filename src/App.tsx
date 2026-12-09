import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { lazy, Suspense, type ReactNode } from 'react'
import { ConfirmProvider } from '@/components/ui/confirm'
import { PageLoader } from '@/components/ui/misc'
import { AuthProvider, useAuth } from '@/data/auth'
import { isSupabaseConfigured } from '@/lib/supabase'
import { LAST_GROUP_KEY, MESA_LAST_KEY } from '@/lib/constants'
import { AuthPage } from '@/pages/AuthPage'
import { GroupsPage } from '@/pages/GroupsPage'
import { GroupLayout } from '@/pages/GroupLayout'
import { NotFoundPage, SetupRequiredPage } from '@/pages/MiscPages'

// Each group screen is its own chunk, so the first load on a phone stays small.
const MatchesPage = lazy(() => import('@/features/matches/MatchesPage').then((m) => ({ default: m.MatchesPage })))
const HistoryPage = lazy(() => import('@/pages/HistoryPage').then((m) => ({ default: m.HistoryPage })))
const PlayersPage = lazy(() => import('@/pages/PlayersPage').then((m) => ({ default: m.PlayersPage })))
const StatsPage = lazy(() => import('@/pages/StatsPage').then((m) => ({ default: m.StatsPage })))
const RankingPage = lazy(() => import('@/pages/RankingPage').then((m) => ({ default: m.RankingPage })))
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const MesaPage = lazy(() => import('@/features/mesa/MesaPage').then((m) => ({ default: m.MesaPage })))

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
})

// A session from the link da mesa (anonymous) only opens /mesa: the rest needs an account.
function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (!session || session.user.is_anonymous) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  return children
}

function Home() {
  const { session, loading } = useAuth()
  if (loading) return <PageLoader />
  if (session?.user.is_anonymous) {
    const mesa = localStorage.getItem(MESA_LAST_KEY)
    return <Navigate to={mesa ? `/mesa/${mesa}` : '/entrar'} replace />
  }
  if (!session) return <Navigate to="/entrar" replace />
  const last = localStorage.getItem(LAST_GROUP_KEY)
  return <Navigate to={last ? `/g/${last}/partidas` : '/grupos'} replace />
}

export default function App() {
  if (!isSupabaseConfigured) return <SetupRequiredPage />
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ConfirmProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/entrar" element={<AuthPage />} />
              <Route path="/mesa/:token" element={<Suspense fallback={<PageLoader />}><MesaPage /></Suspense>} />
              <Route path="/grupos" element={<RequireAuth><GroupsPage /></RequireAuth>} />
              <Route path="/g/:groupId" element={<RequireAuth><GroupLayout /></RequireAuth>}>
                <Route index element={<Navigate to="partidas" replace />} />
                <Route path="partidas" element={<MatchesPage />} />
                <Route path="historico" element={<HistoryPage />} />
                <Route path="peladeiros" element={<PlayersPage />} />
                <Route path="estatisticas" element={<StatsPage />} />
                <Route path="ranking" element={<RankingPage />} />
                <Route path="configuracoes" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
          <Toaster
            position="top-center"
            richColors
            closeButton
            toastOptions={{ classNames: { toast: '!rounded-xl !border-2 !border-tinta' } }}
          />
        </ConfirmProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
