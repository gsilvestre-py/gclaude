export const TEAM_COLORS = [
  { value: 'white', label: 'Branco', bg: '#ffffff', fg: '#111827', border: '#d1d5db' },
  { value: 'black', label: 'Preto', bg: '#111827', fg: '#ffffff', border: '#111827' },
  { value: 'green', label: 'Verde', bg: '#16a34a', fg: '#ffffff', border: '#16a34a' },
  { value: 'red', label: 'Vermelho', bg: '#dc2626', fg: '#ffffff', border: '#dc2626' },
  { value: 'yellow', label: 'Amarelo', bg: '#facc15', fg: '#111827', border: '#eab308' },
  { value: 'blue', label: 'Azul', bg: '#2563eb', fg: '#ffffff', border: '#2563eb' },
  { value: 'orange', label: 'Laranja', bg: '#f97316', fg: '#111827', border: '#f97316' },
] as const

export type TeamColor = (typeof TEAM_COLORS)[number]['value']

export function teamColor(value: string) {
  return TEAM_COLORS.find((c) => c.value === value) ?? TEAM_COLORS[0]
}
