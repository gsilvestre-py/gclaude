import { Suspense, useEffect } from 'react'
import { Navigate, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import * as DM from '@radix-ui/react-dropdown-menu'
import { toast } from 'sonner'
import { BarChart3, CalendarClock, LogOut, Medal, MoreHorizontal, Repeat, Settings, Trophy, Users } from 'lucide-react'
import { PageLoader } from '@/components/ui/misc'
import { GroupContext } from '@/data/group-context'
import { useGroup } from '@/data/groups'
import { useGroupRealtime } from '@/data/realtime'
import { supabase } from '@/lib/supabase'
import { BrandMark, BrandName } from '@/components/brand'
import { cn } from '@/lib/utils'
import { LAST_GROUP_KEY } from '@/lib/constants'

const NAV = [
  { to: 'partidas', label: 'Partidas', icon: Trophy },
  { to: 'historico', label: 'Histórico', icon: CalendarClock },
  { to: 'peladeiros', label: 'Peladeiros', icon: Users },
  { to: 'estatisticas', label: 'Estatísticas', icon: BarChart3 },
  { to: 'ranking', label: 'Ranking', icon: Medal },
  { to: 'configuracoes', label: 'Configurações', icon: Settings },
]
const MOBILE_MAIN = ['partidas', 'historico', 'peladeiros', 'ranking']

export function GroupLayout() {
  const { groupId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: group, isLoading, error } = useGroup(groupId)
  useGroupRealtime(group ? groupId : '')

  const missing = !isLoading && (!!error || !group)

  useEffect(() => {
    if (group) localStorage.setItem(LAST_GROUP_KEY, group.id)
  }, [group])

  useEffect(() => {
    if (!missing) return
    localStorage.removeItem(LAST_GROUP_KEY)
    toast.error('Grupo não encontrado ou sem acesso.', { id: 'group-missing' })
  }, [missing])

  if (isLoading) return <PageLoader />
  if (missing || !group) return <Navigate to="/grupos" replace />

  const signOut = async () => {
    localStorage.removeItem(LAST_GROUP_KEY)
    await supabase.auth.signOut()
    queryClient.clear()
    toast.success('Até a próxima!')
    navigate('/entrar')
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-3 rounded-lg border-2 px-3 py-2 text-sm font-semibold transition-colors [&_svg]:size-5',
      isActive ? 'border-tinta bg-canarinho text-tinta' : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
    )

  return (
    <GroupContext.Provider value={group}>
      <div className="min-h-dvh lg:pl-64">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r-2 border-tinta bg-card lg:flex">
          <div className="px-5 py-5">
            <BrandName />
          </div>
          <div className="mx-3 mb-3 rounded-lg border-2 border-dashed border-tinta/30 px-3 py-2">
            <p className="font-type text-[11px] uppercase tracking-wide text-muted-foreground">Grupo</p>
            <p className="truncate font-display text-lg uppercase leading-tight tracking-wide">{group.name}</p>
          </div>
          <nav className="flex flex-1 flex-col gap-1 px-3">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                <item.icon /> {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex flex-col gap-1 border-t-2 border-tinta/15 p-3">
            <button onClick={() => navigate('/grupos')} className={linkClass({ isActive: false })}>
              <Repeat /> Trocar grupo
            </button>
            <button onClick={signOut} className={linkClass({ isActive: false })}>
              <LogOut /> Sair
            </button>
          </div>
        </aside>

        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex items-center gap-2.5 border-b-2 border-tinta bg-card/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <BrandMark className="size-8" />
          <span className="truncate pt-0.5 font-display text-xl uppercase leading-none tracking-wide">{group.name}</span>
        </header>

        <main className="mx-auto max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>

        {/* Mobile bottom navigation */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t-2 border-tinta bg-card lg:hidden">
          {NAV.filter((n) => MOBILE_MAIN.includes(n.to)).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn('group flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold', isActive ? 'text-tinta' : 'text-muted-foreground')
              }
            >
              {/* The current tab gets a small yellow pill behind its icon. */}
              <span className="flex h-7 w-12 items-center justify-center rounded-full border-2 border-transparent group-aria-[current=page]:border-tinta group-aria-[current=page]:bg-canarinho">
                <item.icon className="size-5" />
              </span>
              {item.label}
            </NavLink>
          ))}
          <DM.Root>
            <DM.Trigger className="flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-muted-foreground outline-none">
              <span className="flex h-7 w-12 items-center justify-center">
                <MoreHorizontal className="size-5" />
              </span>
              Mais
            </DM.Trigger>
            <DM.Portal>
              <DM.Content align="end" sideOffset={8} className="z-50 min-w-48 rounded-xl border-2 border-tinta bg-card p-1 shadow-[3px_3px_0_var(--color-tinta)]">
                {[
                  { label: 'Estatísticas', icon: BarChart3, action: () => navigate('estatisticas') },
                  { label: 'Configurações', icon: Settings, action: () => navigate('configuracoes') },
                  { label: 'Trocar grupo', icon: Repeat, action: () => navigate('/grupos') },
                  { label: 'Sair', icon: LogOut, action: signOut },
                ].map((item) => (
                  <DM.Item
                    key={item.label}
                    onSelect={item.action}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold outline-none data-[highlighted]:bg-muted"
                  >
                    <item.icon className="size-4 text-muted-foreground" /> {item.label}
                  </DM.Item>
                ))}
              </DM.Content>
            </DM.Portal>
          </DM.Root>
        </nav>
      </div>
    </GroupContext.Provider>
  )
}
