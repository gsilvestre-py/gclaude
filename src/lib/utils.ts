import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Turns Supabase/Postgres errors into messages a person can act on. */
export function errorMessage(error: unknown): string {
  const e = error as { code?: string; message?: string } | null
  const message = e?.message ?? String(error)
  switch (e?.code) {
    case '23503':
      return 'Este jogador tem partidas no histórico e não pode ser excluído. Marque-o como inativo.'
    case '23505':
      return 'Esse registro já existe.'
    case '42501':
      return 'Você não tem permissão para fazer isso neste grupo.'
    case 'P0001':
      return message
  }
  if (/Invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.'
  if (/Email not confirmed/i.test(message)) return 'Confirme seu e-mail antes de entrar. Veja sua caixa de entrada.'
  if (/User already registered/i.test(message)) return 'Já existe uma conta com este e-mail.'
  if (/Password should be at least/i.test(message)) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (/Failed to fetch|NetworkError/i.test(message)) return 'Sem conexão com o servidor. Verifique sua internet.'
  return message
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  )
}

export function formatRating(rating: number): string {
  return rating.toFixed(1).replace('.', ',')
}

/** Today's date in the device's time zone, as YYYY-MM-DD. */
export function localDateISO(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** "1 gol", "3 gols"; pass the plural when it isn't singular + "s". */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/** Capitalizes only the first letter ("quarta-feira, 09 de dezembro" → "Quarta-feira, 09 de dezembro"). */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
}

/** "Falta 1 jogador" / "Faltam 3 jogadores". */
export function missingText(count: number): string {
  return count === 1 ? 'Falta 1 jogador' : `Faltam ${count} jogadores`
}
