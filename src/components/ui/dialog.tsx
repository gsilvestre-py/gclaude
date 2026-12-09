import * as RD from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  className?: string
}) {
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
        <RD.Content
          className={cn(
            'fixed z-50 flex max-h-[92dvh] w-full flex-col border-2 border-b-0 border-tinta bg-card shadow-xl outline-none sm:border-b-2 sm:shadow-[5px_5px_0_var(--color-tinta)]',
            'inset-x-0 bottom-0 rounded-t-2xl pb-safe sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:pb-0',
            className,
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b-2 border-tinta/15 px-5 py-4">
            <div>
              <RD.Title className="font-display text-xl uppercase leading-tight tracking-wide">{title}</RD.Title>
              {description ? (
                <RD.Description className="mt-0.5 text-sm text-muted-foreground">{description}</RD.Description>
              ) : (
                <RD.Description className="sr-only">{typeof title === 'string' ? title : 'Diálogo'}</RD.Description>
              )}
            </div>
            <RD.Close className="-mr-2 rounded-lg p-2 text-muted-foreground hover:bg-muted" aria-label="Fechar">
              <X className="size-5" />
            </RD.Close>
          </div>
          {children && <div className="overflow-y-auto px-5 py-4">{children}</div>}
          {footer && <div className="flex flex-col-reverse gap-2 border-t-2 border-tinta/15 px-5 py-3 sm:flex-row sm:justify-end">{footer}</div>}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
