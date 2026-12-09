export const POSITIONS = [
  'Goleiro',
  'Zagueiro Esquerdo',
  'Zagueiro Direito',
  'Lateral Esquerdo',
  'Lateral Direito',
  'Volante',
  'Meio',
  'Ponta Esquerda',
  'Centroavante',
  'Ponta Direita',
] as const

/** Player level: 0 to 5 stars in half-star steps, set by the group admins. */
export const MAX_STARS = 5
export const STAR_STEP = 0.5

/** Rounds to the nearest half star and keeps it within 0-5. */
export function clampStars(value: number): number {
  return Math.min(MAX_STARS, Math.max(0, Math.round(value / STAR_STEP) * STAR_STEP))
}

/** "meia estrela", "1 estrela", "3,5 estrelas". */
export function starsLabel(value: number): string {
  if (value === 0.5) return 'meia estrela'
  return `${formatStars(value)} ${value === 1 ? 'estrela' : 'estrelas'}`
}

/** Level given to a new player until an admin rates them. */
export const DEFAULT_STARS = 3

/** "3,2" for averages, "3" for whole numbers. */
export function formatStars(value: number): string {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',')
}
