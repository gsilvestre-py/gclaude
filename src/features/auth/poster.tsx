import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Poster look for the login card: typewriter labels, inked inputs, stamped button.
export function PosterField({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="font-type text-[13px] uppercase tracking-wide">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-tinta/70">{hint}</p>}
    </div>
  )
}

export const PosterInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'h-12 w-full rounded-lg border-2 border-tinta bg-white px-3 text-base text-tinta placeholder:text-tinta/40',
      'focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-gramado',
      className,
    )}
    {...props}
  />
))
PosterInput.displayName = 'PosterInput'

export const posterButton = cn(
  'mt-1 h-13 rounded-lg border-2 border-tinta bg-gramado font-display text-2xl font-normal uppercase tracking-wider text-canarinho',
  'shadow-[4px_4px_0_var(--color-tinta)] hover:bg-[#0f7a37]',
  'active:translate-x-[3px] active:translate-y-[3px] active:shadow-[1px_1px_0_var(--color-tinta)] transition-[transform,box-shadow]',
)
