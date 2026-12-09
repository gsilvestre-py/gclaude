// Entrance cover of "Dois ou Oito": poster-style identity around the login card.
import '@fontsource/anton/latin-400.css'
import '@fontsource/caveat/latin-700.css'
import '@fontsource/special-elite/latin-400.css'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const APP_NAME = 'Dois ou Oito'
export const APP_TAGLINE = 'pelada app'
/** The rule behind the name. */
export const APP_RULE = 'Dois gols ou oito minutos. Quem perde, sai.'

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

export type CoverVariant = 'canarinho' | 'gramado' | 'sumula'

export function AuthCover({ variant, children }: { variant: CoverVariant; children: ReactNode }) {
  if (variant === 'gramado') return <Gramado>{children}</Gramado>
  if (variant === 'sumula') return <Sumula>{children}</Sumula>
  return <Canarinho>{children}</Canarinho>
}

/** Yellow ring around dark type, so it reads on top of the green numerals. */
const YELLOW_RING = [
  [3, 0], [-3, 0], [0, 3], [0, -3], [2.2, 2.2], [-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2],
].map(([x, y]) => `${x}px ${y}px 0 var(--color-canarinho)`).join(', ')

/** Yellow poster, giant halftone "2 ou 8" in green behind the name (Brazil shirt colours). */
function Canarinho({ children }: { children: ReactNode }) {
  return (
    <div className="grain min-h-dvh overflow-hidden bg-canarinho text-tinta">
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-6">
        <div className="flex justify-center">
          <Tape className="bg-gramado text-canarinho">{APP_TAGLINE}</Tape>
        </div>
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
          <p className="mt-3 font-type text-sm">{APP_RULE}</p>
        </header>
        <div className="rounded-2xl border-2 border-tinta bg-white p-5 shadow-[6px_6px_0_var(--color-tinta)] sm:p-6">{children}</div>
      </div>
    </div>
  )
}

/** The pitch seen from above: mowed stripes, centre circle, the name in yellow. */
function Gramado({ children }: { children: ReactNode }) {
  return (
    <div
      className="grain min-h-dvh overflow-hidden text-white"
      style={{
        backgroundColor: '#3f9d35',
        backgroundImage:
          'radial-gradient(ellipse 70% 45% at 85% 20%, rgb(0 40 10 / 0.35), transparent 70%), repeating-linear-gradient(180deg, #46a83a 0 72px, #378f2e 72px 144px)',
      }}
    >
      <svg aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[62vh] w-full" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="white" strokeOpacity="0.85" strokeWidth="3">
          <line x1="-50" y1="250" x2="450" y2="250" />
          <circle cx="200" cy="250" r="92" />
        </g>
        <circle cx="200" cy="250" r="5" fill="white" fillOpacity="0.9" />
      </svg>

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-[14vh]">
        <header className="mb-8 flex flex-col items-center text-center">
          <span className="font-display text-[7.5rem] leading-[0.9] text-canarinho drop-shadow-[4px_4px_0_rgb(0_0_0/0.35)]">2·8</span>
          <h1 className="mt-2 font-display text-5xl uppercase leading-none tracking-wide text-white drop-shadow-[3px_3px_0_rgb(0_0_0/0.3)]">{APP_NAME}</h1>
          <Tape className="mt-2 bg-canarinho text-gramado">{APP_TAGLINE}</Tape>
          <DoodleStars className="mt-3 text-canarinho" circleClassName="text-white" />
        </header>
        <div className="rounded-2xl bg-white p-5 text-foreground shadow-2xl sm:p-6">{children}</div>
      </div>
    </div>
  )
}

/** Kraft paper match sheet: typewriter header, riso-printed "2 OU 8", taped card. */
function Sumula({ children }: { children: ReactNode }) {
  return (
    <div className="grain min-h-dvh overflow-hidden bg-kraft text-tinta">
      <svg aria-hidden className="pointer-events-none absolute inset-0 z-0 h-full w-full" viewBox="0 0 400 800" preserveAspectRatio="xMidYMin slice">
        <g fill="none" stroke="var(--color-tinta)" strokeOpacity="0.35" strokeWidth="1.2">
          <rect x="70" y="-2" width="260" height="120" />
          <rect x="140" y="-2" width="120" height="48" />
          <path d="M150 118a50 50 0 0 0 100 0" />
        </g>
      </svg>

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-8">
        <div className="mb-6 flex items-start justify-between font-type text-[11px] uppercase leading-snug tracking-wide text-tinta/80">
          <span>
            Súmula da pelada
            <br />
            Nº 028 · {APP_TAGLINE}
          </span>
          <span className="text-right">
            Mandante ________
            <br />
            Visitante _______
          </span>
        </div>

        <header className="mb-7 flex flex-col items-center text-center">
          <div className="relative whitespace-nowrap font-display uppercase leading-[0.85]" style={{ fontSize: 'min(29vw, 8.5rem)' }}>
            <span aria-hidden className="halftone-text absolute left-[7px] top-[6px] mix-blend-multiply [--ink:#3d6fd6]">
              2 ou 8
            </span>
            <span className="halftone-text relative mix-blend-multiply [--ink:#1fa85a]">2 ou 8</span>
          </div>
          <h1 className="mt-1 font-display text-4xl uppercase tracking-[0.12em]">{APP_NAME}</h1>
          <DoodleStars className="mt-2 text-tinta" circleClassName="text-[#c0392b]" />
          <p className="mt-2 font-type text-sm">{APP_RULE}</p>
        </header>

        <div className="relative -rotate-[0.6deg]">
          <span aria-hidden className="absolute -left-3 -top-3 z-10 h-6 w-20 -rotate-[24deg] bg-white/55 shadow-sm" />
          <span aria-hidden className="absolute -right-3 -top-3 z-10 h-6 w-20 rotate-[22deg] bg-white/55 shadow-sm" />
          <div className="rounded-md bg-[#fbf7ee] p-5 shadow-[0_10px_25px_rgb(60_40_0/0.25)] sm:p-6">{children}</div>
        </div>
      </div>
    </div>
  )
}
