import { describe, expect, it } from 'vitest'
import { attendanceOrder, chargeText, formatMoney, parseMoney } from './charge'

describe('attendanceOrder', () => {
  it('lists each player once, in the order they first showed up', () => {
    expect(
      attendanceOrder([
        { playerId: 'b', at: '2026-12-10T19:05:00Z' },
        { playerId: 'a', at: '2026-12-10T19:00:00Z' },
        { playerId: 'b', at: '2026-12-10T19:30:00Z' },
        { playerId: 'c', at: '2026-12-10T19:10:00Z' },
        // Played, then was taken off the line: still counts, from the first match.
        { playerId: 'd', at: '2026-12-10T19:20:00Z' },
        { playerId: 'c', at: '2026-12-10T18:59:00Z' },
      ]),
    ).toEqual(['c', 'a', 'b', 'd'])
  })

  it('is empty without presences', () => {
    expect(attendanceOrder([])).toEqual([])
  })
})

describe('money', () => {
  it('reads amounts typed in many ways', () => {
    expect(parseMoney('15')).toBe(15)
    expect(parseMoney('15,5')).toBe(15.5)
    expect(parseMoney('R$ 15,00')).toBe(15)
    expect(parseMoney('1.234,56')).toBe(1234.56)
    expect(parseMoney('1.500')).toBe(1500)
    expect(parseMoney('15.50')).toBe(15.5)
    expect(parseMoney('quinze')).toBeNull()
    expect(parseMoney('')).toBeNull()
  })

  it('formats with two decimals and keeps text that is not a number', () => {
    expect(formatMoney('15')).toBe('15,00')
    expect(formatMoney('12,5')).toBe('12,50')
    expect(formatMoney('1234,5')).toBe('1.234,50')
    expect(formatMoney('a combinar')).toBe('a combinar')
  })
})

describe('chargeText', () => {
  it('follows the WhatsApp template', () => {
    expect(chargeText({ amount: '15', pix: ' 11999990000 ', names: ['Ana', 'Bruno', 'Caio'] })).toBe(
      'R$ 15,00\nPix: 11999990000\n\n1. Ana\n2. Bruno\n3. Caio',
    )
  })

  it('leaves the amount and the key blank to fill in', () => {
    expect(chargeText({ amount: '', pix: '', names: ['Ana'] })).toBe('R$ \nPix:\n\n1. Ana')
  })
})
