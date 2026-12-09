import * as RT from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

export const Tabs = RT.Root
export const TabsContent = RT.Content

export function TabsList({ className, ...props }: RT.TabsListProps) {
  return <RT.List className={cn('grid auto-cols-fr grid-flow-col gap-1 rounded-xl border-2 border-tinta bg-card p-1', className)} {...props} />
}

export function TabsTrigger({ className, ...props }: RT.TabsTriggerProps) {
  return (
    <RT.Trigger
      className={cn(
        'flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 font-display text-base uppercase tracking-wide text-tinta/60 transition-colors hover:text-tinta',
        'data-[state=active]:bg-tinta data-[state=active]:text-canarinho [&_svg]:size-4',
        className,
      )}
      {...props}
    />
  )
}
