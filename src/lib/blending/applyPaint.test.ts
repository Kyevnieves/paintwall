import { describe, expect, it } from 'vitest'
import { resolveCompositeMode } from './applyPaint'

describe('resolveCompositeMode', () => {
  it('fuerza source-over para colores neutros (blanco/negro/grises)', () => {
    expect(resolveCompositeMode('#ffffff', 'hue')).toBe('source-over')
    expect(resolveCompositeMode('#000000', 'hue')).toBe('source-over')
    expect(resolveCompositeMode('#f4f1ea', 'hue')).toBe('source-over') // Blanco paleta
    expect(resolveCompositeMode('#1c1c1a', 'hue')).toBe('source-over') // Negro paleta
    expect(resolveCompositeMode('#808080', 'color')).toBe('source-over')
    expect(resolveCompositeMode('#b7b4ad', 'multiply')).toBe('source-over')
  })

  it('mantiene el modo elegido para colores cromáticos', () => {
    expect(resolveCompositeMode('#c4643f', 'hue')).toBe('hue')
    expect(resolveCompositeMode('#2e6b6e', 'multiply')).toBe('multiply')
    expect(resolveCompositeMode('#d9a83f', 'screen')).toBe('screen')
    expect(resolveCompositeMode('#e08e7b', 'overlay')).toBe('overlay')
    expect(resolveCompositeMode('#7c8da6', 'soft-light')).toBe('soft-light')
  })
})
