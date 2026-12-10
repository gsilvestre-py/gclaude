// Shapes of the "jogadorzinho" (the icon of a player without a photo), in a 48 x 48 box.
// Shared by the SVG icon of the app and the canvas drawing of the ranking images, so
// both always look the same.

export const INK = '#141414'
export const YELLOW = '#f8d31c'
export const GREEN = '#128a3f'
export const PAPER = '#fffdf6'
export const ICON_BACKGROUND = '#fdf1b8'

export interface Kit {
  /** Shirt colour. */
  shirt: string
  /** Collar and number colour. */
  trim: string
}

export const DEFAULT_KIT: Kit = { shirt: GREEN, trim: YELLOW }

export const ICON = {
  /** The round frame: centre (24, 24). */
  radius: 22.6,
  ringWidth: 2.6,
  neck: { x: 21, y: 17, width: 6, height: 6, strokeWidth: 2 },
  shirt: 'M2.5 52 C3 32 10 24 17.4 22 L30.6 22 C38 24 45 32 45.5 52 Z',
  shirtStrokeWidth: 2.2,
  collar: 'M19.4 22.3 L24 26.4 L28.6 22.3',
  /** The head and hair are drawn this much higher. */
  headLift: -2.2,
  head: { cx: 24, cy: 15, r: 7.6, strokeWidth: 2.2 },
  /** Black power: a big circle behind the head. */
  afro: { cx: 24, cy: 12.6, r: 10.2 },
} as const

export const HAIR_STYLES = ['curto', 'black', 'moicano', 'topete', 'careca', 'faixa'] as const
export type HairStyle = (typeof HAIR_STYLES)[number]

export interface ShapePart {
  d: string
  fill: string
  stroke?: string
  strokeWidth?: number
}

/** Hair drawn over the head ('black' is the circle behind it, 'careca' has none). */
export const HAIR_PARTS: Record<HairStyle, ShapePart[]> = {
  curto: [{ d: 'M16.6 15.6 C16.4 9.6 20 8 24 8 C28 8 31.6 9.6 31.4 15.6 C29.4 12.6 26.8 12 24 12 C21.2 12 18.6 12.6 16.6 15.6 Z', fill: INK }],
  black: [],
  moicano: [{ d: 'M21.6 10.6 L22.2 3.8 L24 6.2 L25.8 3.8 L26.4 10.6 Z', fill: INK, stroke: INK, strokeWidth: 1 }],
  topete: [{ d: 'M16.4 14.8 C16.2 9.4 19.6 6.6 25.4 6.2 C29.8 6 32.4 8.6 31.6 13.2 C29.4 10.6 26.2 10.8 23.4 11.8 C20.6 12.6 18.2 13 16.4 14.8 Z', fill: INK }],
  careca: [],
  faixa: [
    { d: 'M16.6 14.6 C16.6 9.6 20 8 24 8 C28 8 31.4 9.6 31.4 14.6 Z', fill: INK },
    { d: 'M16 13.2 H32 V16.6 H16 Z', fill: YELLOW, stroke: INK, strokeWidth: 1.4 },
  ],
}

function hash(text: string) {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h
}

/** Each person always gets the same hairstyle, picked from the name. */
export function hairFor(name: string): HairStyle {
  return HAIR_STYLES[hash(name) % HAIR_STYLES.length]
}

/** Where the initials go on the shirt: one letter is drawn bigger than two. */
export function initialsLayout(text: string) {
  return text.length > 1 ? { y: 40.6, size: 12.5 } : { y: 41.2, size: 15 }
}
