import { describe, expect, it } from 'vitest'
import { PALETTE, isAchromatic, validateHex } from './color'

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

describe('isAchromatic', () => {
  it('detecta blanco, negro y grises (incluye tonos de la paleta)', () => {
    expect(isAchromatic('#ffffff')).toBe(true)
    expect(isAchromatic('#000000')).toBe(true)
    expect(isAchromatic('#808080')).toBe(true)
    expect(isAchromatic('#f4f1ea')).toBe(true) // Blanco paleta
    expect(isAchromatic('#1c1c1a')).toBe(true) // Negro paleta
    expect(isAchromatic('#b7b4ad')).toBe(true) // Gris perla
    expect(isAchromatic('#4a4a45')).toBe(true) // Grafito
  })

  it('no marca colores cromáticos', () => {
    expect(isAchromatic('#c4643f')).toBe(false) // Terracota
    expect(isAchromatic('#2e6b6e')).toBe(false) // Petróleo
    expect(isAchromatic('#d9a83f')).toBe(false) // Mostaza
    expect(isAchromatic('#e08e7b')).toBe(false) // Salmón
    expect(isAchromatic('#ff0000')).toBe(false)
    expect(isAchromatic('#00ff00')).toBe(false)
    expect(isAchromatic('#0000ff')).toBe(false)
  })

  it('devuelve false para HEX inválido', () => {
    expect(isAchromatic('#zzz')).toBe(false)
    expect(isAchromatic('')).toBe(false)
  })
})