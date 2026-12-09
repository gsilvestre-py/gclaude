import { Minus, Plus, Star, StarHalf } from 'lucide-react'
import { clampStars, formatStars, MAX_STARS, STAR_STEP, starsLabel } from '@/domain/rating'
import { cn } from '@/lib/utils'

/** One star drawn full, half or empty. */
function StarIcon({ fill, className }: { fill: 0 | 0.5 | 1; className?: string }) {
  // Yellow fill with an ink outline, like the stars drawn on the poster.
  if (fill === 1) return <Star className={cn('fill-accent text-tinta', className)} strokeWidth={1.6} aria-hidden />
  return (
    <span className={cn('relative inline-block', className)} aria-hidden>
      <Star className="absolute inset-0 size-full text-tinta/25" strokeWidth={1.6} />
      {fill === 0.5 && <StarHalf className="absolute inset-0 size-full fill-accent text-tinta" strokeWidth={1.6} />}
    </span>
  )
}

function fillOf(value: number, index: number): 0 | 0.5 | 1 {
  const rest = clampStars(value) - index
  return rest >= 1 ? 1 : rest >= 0.5 ? 0.5 : 0
}

/** A player's level as a row of five stars, half stars included. */
export function StarRating({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('inline-flex gap-0.5', className)} role="img" aria-label={`${starsLabel(value)} de ${MAX_STARS}`}>
      {Array.from({ length: MAX_STARS }, (_, i) => (
        <StarIcon key={i} fill={fillOf(value, i)} className="size-3.5" />
      ))}
    </span>
  )
}

/** Compact level for tight rows and averages: "★ 3" or "★ 3,5". */
export function StarValue({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5 tabular', className)} aria-label={starsLabel(value)}>
      <Star className="size-3 fill-accent text-tinta" strokeWidth={1.8} aria-hidden />
      {formatStars(value)}
    </span>
  )
}

/**
 * Picks 0 to 5 stars in half steps: the left half of a star sets x.5, the right half
 * the whole star, and the - / + buttons move half a star.
 */
export function StarPicker({ value, onChange, disabled }: { value: number; onChange: (stars: number) => void; disabled?: boolean }) {
  const set = (v: number) => onChange(clampStars(v))
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Menos meia estrela"
        disabled={disabled || value <= 0}
        onClick={() => set(value - STAR_STEP)}
        className="flex size-9 items-center justify-center rounded-full border-2 border-tinta bg-card text-tinta transition hover:bg-muted disabled:opacity-35"
      >
        <Minus className="size-4" />
      </button>
      <div className="flex" role="radiogroup" aria-label="Nível em estrelas">
        {Array.from({ length: MAX_STARS }, (_, i) => (
          <span key={i} className="relative">
            <StarIcon fill={fillOf(value, i)} className="m-0.5 size-8" />
            {[i + 0.5, i + 1].map((v, half) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={value === v}
                aria-label={starsLabel(v)}
                disabled={disabled}
                onClick={() => set(v)}
                className={cn('absolute inset-y-0 w-1/2 rounded-md', half === 0 ? 'left-0' : 'right-0')}
              />
            ))}
          </span>
        ))}
      </div>
      <button
        type="button"
        aria-label="Mais meia estrela"
        disabled={disabled || value >= MAX_STARS}
        onClick={() => set(value + STAR_STEP)}
        className="flex size-9 items-center justify-center rounded-full border-2 border-tinta bg-card text-tinta transition hover:bg-muted disabled:opacity-35"
      >
        <Plus className="size-4" />
      </button>
      <span className="ml-1 min-w-10 text-sm font-bold tabular">{formatStars(value)}/{MAX_STARS}</span>
    </div>
  )
}
