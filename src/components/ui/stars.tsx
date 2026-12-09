import { Star } from 'lucide-react'
import { formatStars, MAX_STARS } from '@/domain/rating'
import { cn } from '@/lib/utils'

/** A player's level as a row of five stars. */
export function StarRating({ value, className }: { value: number; className?: string }) {
  const filled = Math.round(value)
  return (
    <span className={cn('inline-flex gap-0.5', className)} role="img" aria-label={`${formatStars(value)} de ${MAX_STARS} estrelas`}>
      {Array.from({ length: MAX_STARS }, (_, i) => (
        <Star key={i} className={cn('size-3.5', i < filled ? 'fill-accent text-accent' : 'text-border')} />
      ))}
    </span>
  )
}

/** Compact level for tight rows and averages: "★ 3" or "★ 3,2". */
export function StarValue({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5 tabular', className)} aria-label={`${formatStars(value)} estrelas`}>
      <Star className="size-3 fill-accent text-accent" aria-hidden />
      {formatStars(value)}
    </span>
  )
}

/** Picks 0 to 5 stars. Tapping the current star again clears it to one less. */
export function StarPicker({ value, onChange, disabled }: { value: number; onChange: (stars: number) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1" role="radiogroup" aria-label="Nível em estrelas">
        {Array.from({ length: MAX_STARS }, (_, i) => {
          const stars = i + 1
          const on = stars <= value
          return (
            <button
              key={stars}
              type="button"
              role="radio"
              aria-checked={stars === value}
              aria-label={`${stars} ${stars === 1 ? 'estrela' : 'estrelas'}`}
              disabled={disabled}
              onClick={() => onChange(stars === value ? stars - 1 : stars)}
              className="rounded-lg p-1 transition hover:scale-110 disabled:hover:scale-100"
            >
              <Star className={cn('size-9', on ? 'fill-accent text-accent' : 'text-border')} />
            </button>
          )
        })}
      </div>
      <span className="text-sm font-semibold text-muted-foreground tabular">
        {value}/{MAX_STARS}
      </span>
    </div>
  )
}
