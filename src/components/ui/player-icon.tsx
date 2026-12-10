// "Jogadorzinho": the icon of a player without a photo, in the poster style of the app.
// A little player (head and shoulders) with the person's initials on the shirt and a
// hairstyle picked from the name, so each person always gets the same one.
import { useId } from 'react'
import { initials } from '@/lib/utils'
import { DEFAULT_KIT, HAIR_PARTS, hairFor, ICON, ICON_BACKGROUND, initialsLayout, INK, PAPER, YELLOW, type Kit } from './player-icon-shape'

export type { Kit } from './player-icon-shape'

/** The little player, filling its box (give it a size-* class). */
export function PlayerIcon({ name, kit = DEFAULT_KIT, className }: { name: string; kit?: Kit; className?: string }) {
  // Ids go into url(#...): keep them to plain characters.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const text = initials(name)
  const hair = hairFor(name)
  const letters = initialsLayout(text)
  const { radius: r, neck, head, afro } = ICON
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <clipPath id={`${id}c`}>
          <circle cx="24" cy="24" r={r} />
        </clipPath>
        <pattern id={`${id}d`} width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.9" fill={YELLOW} />
        </pattern>
      </defs>
      <circle cx="24" cy="24" r={r} fill={ICON_BACKGROUND} />
      <circle cx="24" cy="24" r={r} fill={`url(#${id}d)`} />
      <g clipPath={`url(#${id}c)`}>
        <rect x={neck.x} y={neck.y} width={neck.width} height={neck.height} fill={PAPER} stroke={INK} strokeWidth={neck.strokeWidth} />
        <path d={ICON.shirt} fill={kit.shirt} stroke={INK} strokeWidth={ICON.shirtStrokeWidth} strokeLinejoin="round" />
        <path d={ICON.collar} fill="none" stroke={kit.trim} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <g transform={`translate(0 ${ICON.headLift})`}>
          {hair === 'black' && <circle cx={afro.cx} cy={afro.cy} r={afro.r} fill={INK} />}
          <circle cx={head.cx} cy={head.cy} r={head.r} fill={PAPER} stroke={INK} strokeWidth={head.strokeWidth} />
          {HAIR_PARTS[hair].map((part) => (
            <path key={part.d} d={part.d} fill={part.fill} stroke={part.stroke} strokeWidth={part.strokeWidth} strokeLinejoin="round" />
          ))}
        </g>
        <text
          x={24}
          y={letters.y}
          textAnchor="middle"
          fontFamily="Anton, Impact, sans-serif"
          fontSize={letters.size}
          fill={kit.trim}
          letterSpacing={0.3}
        >
          {text}
        </text>
      </g>
      <circle cx="24" cy="24" r={r} fill="none" stroke={INK} strokeWidth={ICON.ringWidth} />
    </svg>
  )
}
