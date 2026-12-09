// "Dois ou Oito" brand: name, tagline and the small "2 ou 8" mark (same art as the app icon).
import '@fontsource/anton/latin-400.css'
import { cn } from '@/lib/utils'

export const APP_NAME = 'Dois ou Oito'
export const APP_TAGLINE = 'pelada app'

export function BrandMark({ className }: { className?: string }) {
  return <img src="/favicon.svg" alt="" aria-hidden className={cn('size-9 shrink-0', className)} />
}

/** Mark plus the name in the poster headline font. */
export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BrandMark />
      <span className="font-display text-xl uppercase leading-none tracking-wide">{APP_NAME}</span>
    </span>
  )
}
