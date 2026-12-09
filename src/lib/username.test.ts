import { describe, expect, it } from 'vitest'
import { loginEmail, normalizeUsername, usernameProblem, USERNAME_EMAIL_DOMAIN } from './username'

describe('normalizeUsername', () => {
  it('lowercases, trims and drops accents', () => {
    expect(normalizeUsername('  João.Conceição ')).toBe('joao.conceicao')
    expect(normalizeUsername('FÁBIO_10')).toBe('fabio_10')
  })
})

describe('usernameProblem', () => {
  it('accepts letters, digits, dot, hyphen and underscore', () => {
    for (const ok of ['joao', 'joao.silva', 'ana_10', 'gui-m', 'abc', 'a1b2c3d4e5f6g7h8i9j0']) {
      expect(usernameProblem(ok), ok).toBeNull()
    }
  })

  it('rejects bad lengths, spaces, symbols and dots at the edges', () => {
    for (const bad of ['ab', 'a'.repeat(21), 'joao silva', 'joão', 'joao!', '.joao', 'joao.', 'jo..ao', '-ana', 'ana_']) {
      expect(usernameProblem(bad), bad).not.toBeNull()
    }
  })
})

describe('loginEmail', () => {
  it('maps a username to the internal address', () => {
    expect(loginEmail(' Joao.Silva ')).toBe(`joao.silva@${USERNAME_EMAIL_DOMAIN}`)
  })

  it('keeps a real e-mail as typed (older accounts)', () => {
    expect(loginEmail('Ana@Gmail.com ')).toBe('ana@gmail.com')
  })

  it('produces an address Supabase Auth accepts', () => {
    // Same pattern Supabase Auth uses to check the format (github.com/badoux/checkmail).
    const authFormat =
      /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/
    for (const name of ['joao', 'joao.silva', 'ana_10', 'gui-m']) expect(loginEmail(name)).toMatch(authFormat)
  })
})
