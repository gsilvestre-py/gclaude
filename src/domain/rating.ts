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

export const OUTFIELD_ATTRIBUTES = [
  { key: 'pace', label: 'Ritmo', emoji: '⚡' },
  { key: 'shooting', label: 'Finalização', emoji: '🎯' },
  { key: 'passing', label: 'Passe', emoji: '🦶' },
  { key: 'dribbling', label: 'Drible', emoji: '🕺' },
  { key: 'defending', label: 'Defesa', emoji: '🛡️' },
  { key: 'physical', label: 'Físico', emoji: '💪' },
] as const

export const GOALKEEPER_ATTRIBUTES = [
  { key: 'reach', label: 'Alcance', emoji: '🧤' },
  { key: 'distribution', label: 'Reposição', emoji: '🎯' },
  { key: 'positioning', label: 'Posicionamento', emoji: '📍' },
  { key: 'reflexes', label: 'Reflexos', emoji: '⚡' },
  { key: 'elasticity', label: 'Elasticidade', emoji: '🤸' },
  { key: 'physical', label: 'Físico', emoji: '💪' },
] as const

export type AttributeKey =
  | (typeof OUTFIELD_ATTRIBUTES)[number]['key']
  | (typeof GOALKEEPER_ATTRIBUTES)[number]['key']

export type Attributes = Record<AttributeKey, number>

export function isGoalkeeper(positions: readonly string[]): boolean {
  return positions.includes('Goleiro')
}

/** Same formula as the `rating` generated column in the database. */
export function computeRating(positions: readonly string[], attrs: Attributes): number {
  const list = isGoalkeeper(positions) ? GOALKEEPER_ATTRIBUTES : OUTFIELD_ATTRIBUTES
  const sum = list.reduce((acc, a) => acc + attrs[a.key], 0)
  return Math.round((sum / 6) * 10) / 10
}

/** 0-5 stars from a 1-10 rating, rounded to the nearest whole star. */
export function starsFor(rating: number): number {
  return Math.max(0, Math.min(5, Math.round(rating / 2)))
}
