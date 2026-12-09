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

/** Player level: whole stars from 0 to 5, set by the group admins. */
export const MAX_STARS = 5

/** Level given to a new player until an admin rates them. */
export const DEFAULT_STARS = 3

/** "3,2" for averages, "3" for whole numbers. */
export function formatStars(value: number): string {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',')
}
