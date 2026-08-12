import { describe, expect, it } from 'vitest'
import { PALETTE, validateHex } from './color'

describe('validateHex', () => {
  it('acepta #RGB y lo expande', () => {
    expect(validateHex('#abc')).toBe('#aabbcc')
  })

  it('acepta #RRGGBB y normaliza a minúsculas', () => {
    expect(validateHex('#C4643F')).toBe('#c4643f')
  })

  it('acepta sin numeral inicial', () => {
    expect(validateHex('c4643f')).toBe('#c4643f')
  })

  it('rechaza valores inválidos', () => {
    expect(validateHex('#zzz')).toBeNull()
    expect(validateHex('1234567')).toBeNull()
    expect(validateHex('#c4643')).toBeNull()
    expect(validateHex('')).toBeNull()
  })
})

describe('PALETTE', () => {
  it('tiene 12 tonos y todos son HEX válidos', () => {
    expect(PALETTE).toHaveLength(12)
    for (const c of PALETTE) {
      expect(validateHex(c.hex)).not.toBeNull()
      expect(c.name.length).toBeGreaterThan(0)
    }
  })
})