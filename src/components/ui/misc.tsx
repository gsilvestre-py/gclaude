import type { HTMLAttributes, ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { photoUrl } from '@/lib/supabase'
import { PlayerIcon, type Kit } from './player-icon'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-primary', className)} aria-label="Carregando" />
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="size-8" />
    </div>
  )
}

const badgeVariants = {
  default: 'bg-muted text-foreground',
  primary: 'bg-primary-soft text-primary',
  win: 'bg-primary-soft text-primary',
  draw: 'bg-accent-soft text-[#6b5300]',
  loss: 'bg-destructive-soft text-destructive',
  outline: 'border border-tinta/40 text-muted-foreground',
  dark: 'bg-tinta text-canarinho',
} as const

export function Badge({ className, variant = 'default', ...props }: HTMLAttributes<HTMLSpanElement> & { variant?: keyof typeof badgeVariants }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular', badgeVariants[variant], className)} {...props} />
}

/** The player's photo or, without one, the little player with their initials. `kit` dresses
 *  the little player in a team's colours. */
export function Avatar({ name, path, kit, className }: { name: string; path?: string | null; kit?: Kit; className?: string }) {
  const src = photoUrl(path)
  return (
    <span className={cn('relative inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full', src && 'bg-primary-soft', className)}>
      {src ? <img src={src} alt="" className="size-full object-cover" loading="lazy" /> : <PlayerIcon name={name} kit={kit} className="size-full" />}
    </span>
  )
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-tinta/35 bg-card/70 px-6 py-10 text-center">
      <div className="mb-1 text-tinta/70 [&_svg]:size-10">{icon}</div>
      <p className="font-display text-xl uppercase tracking-wide">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-[2rem] uppercase leading-tight tracking-wide">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function StatTile({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-card border-2 border-tinta bg-card p-3 shadow-[3px_3px_0_var(--color-tinta)] sm:p-4">
      <div className="flex items-center gap-1.5 font-type text-xs uppercase tracking-wide text-muted-foreground [&_svg]:size-4 [&_svg]:text-primary">
        {icon}
        {label}
      </div>
      <div className="mt-1 font-display text-3xl tabular">{value}</div>
    </div>
  )
}
