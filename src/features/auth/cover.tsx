// Entrance cover of "Dois ou Oito": poster-style identity around the login card.
import '@fontsource/anton/latin-400.css'
import '@fontsource/caveat/latin-700.css'
import '@fontsource/special-elite/latin-400.css'
import type { ReactNode } from 'react'
import { APP_NAME, APP_TAGLINE } from '@/components/brand'
import { cn } from '@/lib/utils'

/** A star drawn the way people doodle one: a single pen stroke with a little overshoot. */
function DoodleStar({ className, rotate = 0 }: { className?: string; rotate?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={{ transform: `rotate(${rotate}deg)` }} aria-hidden>
      <path
        d="M11.6 2.4 L18.2 20.6 L2.6 9.3 L21.4 8.9 L5.4 21.2 L12.3 3.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Five doodled stars, the last one circled, like a scribble on a poster. */
export function DoodleStars({ className, circleClassName }: { className?: string; circleClassName?: string }) {
  const tilt = [-8, 6, -4, 9, 0]
  return (
    <div className={cn('flex items-end gap-0.5', className)} aria-hidden>
      {tilt.map((r, i) => (
        <span key={i} className="relative">
          <DoodleStar rotate={r} className={cn('size-6 sm:size-7', i % 2 === 1 && '-translate-y-1')} />
          {i === 4 && (
            <svg viewBox="0 0 40 40" className={cn('absolute -inset-2.5 size-[calc(100%+1.25rem)]', circleClassName)}>
              <path d="M21 4.5c9.5.4 15.6 7.7 14.6 16.2-1 8.6-8.8 14.6-17.3 13.8C9.7 33.7 3.9 26.4 5 18.1 6 10.3 12.4 5.2 20 5.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          )}
        </span>
      ))}
    </div>
  )
}

/** "pelada app" written by hand on a strip of tape. */
function Tape({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-block -rotate-2 px-4 py-0.5 font-hand text-2xl font-bold leading-tight', className)}>{children}</span>
  )
}

/** Yellow ring around dark type, so it reads on top of the green numerals. */
const YELLOW_RING = [
  [3, 0], [-3, 0], [0, 3], [0, -3], [2.2, 2.2], [-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2],
].map(([x, y]) => `${x}px ${y}px 0 var(--color-canarinho)`).join(', ')

/**
 * Yellow poster ("Canarinho"): giant halftone "2 ou 8" in green behind the name,
 * doodled stars and "pelada app" on a strip of tape, then the card with `children`.
 */
export function AuthCover({ children }: { children: ReactNode }) {
  return (
    <div className="grain min-h-dvh overflow-hidden bg-canarinho text-tinta">
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 pt-8">
        <div aria-hidden className="-mx-4 flex items-center justify-center font-display leading-[0.92]" style={{ fontSize: 'min(66vw, 20rem)' }}>
          <span className="halftone-text [--ink:var(--color-gramado)]">2</span>
          <span className="mx-[0.03em] -rotate-12 font-hand text-[0.24em] font-bold text-anil">ou</span>
          <span className="halftone-text [--ink:var(--color-gramado)]">8</span>
        </div>
        <header className="relative mb-6 flex flex-col items-center text-center" style={{ marginTop: 'max(-15vw, -4.5rem)' }}>
          <h1 className="font-display text-[3.6rem] uppercase leading-none tracking-wide sm:text-7xl" style={{ textShadow: YELLOW_RING }}>
            {APP_NAME}
          </h1>
          <DoodleStars className="mt-2 text-tinta" circleClassName="text-anil" />
          <Tape className="mt-3 bg-gramado text-canarinho">{APP_TAGLINE}</Tape>
        </header>
        <div className="rounded-2xl border-2 border-tinta bg-[#fffdf4] p-5 shadow-[6px_6px_0_var(--color-tinta)] sm:p-6">{children}</div>
      </div>
    </div>
  )
}
