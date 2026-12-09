// Sign-in is by username. Supabase Auth still needs an e-mail address, so each
// username maps to an internal address on a reserved domain that can never receive
// mail (RFC 2606). That only works with "Confirm email" turned off in Supabase:
// with it on, the confirmation e-mail cannot be sent and the sign-up is refused.

export const USERNAME_EMAIL_DOMAIN = 'pelada.invalid'

const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/

/** Lowercases, trims and drops accents: " João " → "joao". */
export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/** Returns what is wrong with a (normalized) username, or null when it is valid. */
export function usernameProblem(username: string): string | null {
  if (username.length < 3) return 'O nome de usuário precisa ter pelo menos 3 caracteres.'
  if (username.length > 20) return 'O nome de usuário pode ter no máximo 20 caracteres.'
  if (/\s/.test(username)) return 'O nome de usuário não pode ter espaços. Use ponto ou _ (ex.: joao.silva).'
  if (!USERNAME_PATTERN.test(username) || username.includes('..')) {
    return 'Use só letras, números, ponto, hífen ou _, começando e terminando com letra ou número.'
  }
  return null
}

/**
 * The address Supabase Auth stores for a username. Anything typed with an "@" is
 * used as is, so accounts created with a real e-mail can still sign in.
 */
export function loginEmail(input: string): string {
  const value = input.trim()
  if (value.includes('@')) return value.toLowerCase()
  return `${normalizeUsername(value)}@${USERNAME_EMAIL_DOMAIN}`
}
