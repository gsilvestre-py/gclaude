// The "lista de cobrança": who was at the pelada, as a text to paste on WhatsApp.
//
//   R$ 15,00
//   Pix: 11999990000
//
//   1. Ana
//   2. Bruno

/** A sign of presence: arriving in the line, or playing a match (someone may have been
 *  taken off the line after playing). */
export interface Presence {
  playerId: string
  /** ISO time: when the player arrived, or joined a match. */
  at: string
}

/** Each player once, in the order they first showed up. */
export function attendanceOrder(presences: readonly Presence[]): string[] {
  const first = new Map<string, string>()
  for (const p of presences) {
    const seen = first.get(p.playerId)
    if (seen === undefined || Date.parse(p.at) < Date.parse(seen)) first.set(p.playerId, p.at)
  }
  return [...first].sort((a, b) => Date.parse(a[1]) - Date.parse(b[1])).map(([id]) => id)
}

/**
 * Reads an amount typed in reais: "15", "15,5", "R$ 15,00", "1.234,56", "15.50".
 * Returns null when there is no number in it.
 */
export function parseMoney(text: string): number | null {
  const raw = text.replace(/[^\d.,]/g, '')
  if (!/\d/.test(raw)) return null
  let normalized: string
  if (raw.includes(',')) normalized = raw.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) normalized = raw.replace(/\./g, '')
  else normalized = raw
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

/** "15,00"; text that is not a number is kept as typed. */
export function formatMoney(text: string): string {
  const value = parseMoney(text)
  if (value === null) return text.trim()
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function chargeText({ amount, pix, names }: { amount: string; pix: string; names: readonly string[] }): string {
  const value = amount.trim() ? formatMoney(amount) : ''
  const lines = [value ? `R$ ${value}` : 'R$ ', pix.trim() ? `Pix: ${pix.trim()}` : 'Pix:', '']
  return [...lines, ...names.map((name, i) => `${i + 1}. ${name}`)].join('\n')
}
