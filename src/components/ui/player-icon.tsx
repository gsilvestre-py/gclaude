// "Jogadorzinho": the icon of a player without a photo, in the poster style of the app.
// A little player (head and shoulders) with the person's initials on the shirt and a
// hairstyle picked from the name, so each person always gets the same one.
import { useId } from 'react'
import { initials } from '@/lib/utils'

const INK = '#141414'
const YELLOW = '#f8d31c'
const GREEN = '#128a3f'
const PAPER = '#fffdf6'

export interface Kit {
  /** Shirt colour. */
  shirt: string
  /** Collar and number colour. */
  trim: string
}

export const DEFAULT_KIT: Kit = { shirt: GREEN, trim: YELLOW }

function hash(text: string) {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h
}

function Letters({ text, x, y, size, fill, ring }: { text: string; x: number; y: number; size: number; fill: string; ring?: string }) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontFamily="Anton, Impact, sans-serif"
      fontSize={size}
      fill={fill}
      stroke={ring}
      strokeWidth={ring ? 2.4 : 0}
      strokeLinejoin="round"
      paintOrder="stroke"
      letterSpacing={0.3}
    >
      {text}
    </text>
  )
}

// Hair styles for the little player, picked from the name so each person keeps theirs.
const HAIR = ['curto', 'black', 'moicano', 'topete', 'careca', 'faixa'] as const

function Hair({ style }: { style: (typeof HAIR)[number] }) {
  switch (style) {
    case 'curto':
      return <path d="M16.6 15.6 C16.4 9.6 20 8 24 8 C28 8 31.6 9.6 31.4 15.6 C29.4 12.6 26.8 12 24 12 C21.2 12 18.6 12.6 16.6 15.6 Z" fill={INK} />
    case 'moicano':
      return <path d="M21.6 10.6 L22.2 3.8 L24 6.2 L25.8 3.8 L26.4 10.6 Z" fill={INK} stroke={INK} strokeWidth="1" strokeLinejoin="round" />
    case 'topete':
      return <path d="M16.4 14.8 C16.2 9.4 19.6 6.6 25.4 6.2 C29.8 6 32.4 8.6 31.6 13.2 C29.4 10.6 26.2 10.8 23.4 11.8 C20.6 12.6 18.2 13 16.4 14.8 Z" fill={INK} />
    case 'faixa':
      return (
        <>
          <path d="M16.6 14.6 C16.6 9.6 20 8 24 8 C28 8 31.4 9.6 31.4 14.6 Z" fill={INK} />
          <path d="M16 13.2 H32 V16.6 H16 Z" fill={YELLOW} stroke={INK} strokeWidth="1.4" />
        </>
      )
    default:
      return null
  }
}

/** The little player, filling its box (give it a size-* class). */
export function PlayerIcon({ name, kit = DEFAULT_KIT, className }: { name: string; kit?: Kit; className?: string }) {
  // Ids go into url(#...): keep them to plain characters.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const text = initials(name)
  const hair = HAIR[hash(name) % HAIR.length]
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <clipPath id={`${id}c`}>
          <circle cx="24" cy="24" r="22.6" />
        </clipPath>
        <pattern id={`${id}d`} width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.9" fill={YELLOW} />
        </pattern>
      </defs>
      <circle cx="24" cy="24" r="22.6" fill="#fdf1b8" />
      <circle cx="24" cy="24" r="22.6" fill={`url(#${id}d)`} />
      <g clipPath={`url(#${id}c)`}>
        <rect x="21" y="17" width="6" height="6" fill={PAPER} stroke={INK} strokeWidth="2" />
        <path
          d="M2.5 52 C3 32 10 24 17.4 22 L30.6 22 C38 24 45 32 45.5 52 Z"
          fill={kit.shirt}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M19.4 22.3 L24 26.4 L28.6 22.3" fill="none" stroke={kit.trim} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <g transform="translate(0 -2.2)">
          {hair === 'black' && <circle cx="24" cy="12.6" r="10.2" fill={INK} />}
          <circle cx="24" cy="15" r="7.6" fill={PAPER} stroke={INK} strokeWidth="2.2" />
          <Hair style={hair} />
        </g>
        <Letters text={text} x={24} y={text.length > 1 ? 40.6 : 41.2} size={text.length > 1 ? 12.5 : 15} fill={kit.trim} />
      </g>
      <circle cx="24" cy="24" r="22.6" fill="none" stroke={INK} strokeWidth="2.6" />
    </svg>
  )
}
