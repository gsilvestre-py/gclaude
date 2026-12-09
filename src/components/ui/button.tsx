import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

// Poster look: filled buttons get a black edge and a hard shadow that "presses" on tap.
const pressable = 'border-2 border-tinta shadow-[2px_2px_0_var(--color-tinta)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none'

const variants = {
  primary: cn('bg-primary text-primary-foreground hover:bg-primary-hover', pressable),
  secondary: cn('bg-secondary text-secondary-foreground hover:bg-secondary/90', pressable),
  outline: 'border-2 border-tinta bg-card hover:bg-muted text-foreground',
  ghost: 'hover:bg-muted text-foreground',
  destructive: cn('bg-destructive text-white hover:bg-destructive/90', pressable),
  'destructive-outline': 'border-2 border-destructive text-destructive bg-card hover:bg-destructive-soft',
} as const

// Medium and large buttons use the headline font; small ones stay in the text font to fit.
const sizes = {
  sm: 'h-9 px-3 text-sm font-semibold gap-1.5',
  md: 'h-11 px-4 font-display text-[1.05rem] font-normal uppercase tracking-wide gap-2',
  lg: 'h-12 px-5 font-display text-lg font-normal uppercase tracking-wide gap-2',
  icon: 'h-10 w-10',
} as const

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg transition-[color,background-color,transform,box-shadow]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  ),
)
Button.displayName = 'Button'
