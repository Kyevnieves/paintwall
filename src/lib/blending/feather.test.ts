import { describe, expect, it } from 'vitest'
import { featherMask } from './feather'
import type { Mask } from '@/types'

function solidSquare(size: number, from: number, to: number): Mask {
  const data = new Uint8Array(size * size)
  for (let y = from; y < to; y++) {
    for (let x = from; x < to; x++) {
      data[y * size + x] = 1
    }
  }
  return { width: size, height: size, data }
}

describe('featherMask', () => {
  it('centro sólido queda opaco; bordes lejanos quedan transparentes', () => {
    const mask = solidSquare(64, 16, 48) // 32×32 centrado
    const f = featherMask(mask)
    expect(f.data[32 * 64 + 32]).toBe(255)
    expect(f.data[0]).toBe(0)
    expect(f.data[63 * 64 + 63]).toBe(0)
  })

  it('produce transición suave (píxeles intermedios) en el borde', () => {
    const mask = solidSquare(64, 16, 48)
    const f = featherMask(mask)
    let transitional = 0
    for (const v of f.data) {
      if (v > 0 && v < 255) transitional++
    }
    expect(transitional).toBeGreaterThan(0)
  })

  it('valores acotados 0..255', () => {
    const mask = solidSquare(32, 8, 24)
    const f = featherMask(mask)
    for (const v of f.data) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(255)
    }
  })

  it('máscara vacía sigue vacía', () => {
    const f = featherMask({ width: 32, height: 32, data: new Uint8Array(32 * 32) })
    expect(f.data.every((v) => v === 0)).toBe(true)
  })
})