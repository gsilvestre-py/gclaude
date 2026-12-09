import * as RT from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

export const Tabs = RT.Root
export const TabsContent = RT.Content

export function TabsList({ className, ...props }: RT.TabsListProps) {
  return <RT.List className={cn('grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-muted p-1', className)} {...props} />
}

export function TabsTrigger({ className, ...props }: RT.TabsTriggerProps) {
  return (
    <RT.Trigger
      className={cn(
        'flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors',
        'data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm [&_svg]:size-4',
        className,
      )}
      {...props}
    />
  )
}
