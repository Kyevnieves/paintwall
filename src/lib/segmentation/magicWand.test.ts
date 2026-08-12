import { describe, expect, it } from 'vitest'
import { floodFill, sampleColor, toleranceToThreshold } from './magicWand'

function makeImage(w: number, h: number, painter: (x: number, y: number, px: Uint8ClampedArray, i: number) => void): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      painter(x, y, data, i)
    }
  }
  return data
}

function count(mask: { data: Uint8Array }): number {
  let n = 0
  for (const v of mask.data) if (v) n++
  return n
}

describe('floodFill', () => {
  it('tolerancia 0: selecciona solo la región del color exacto', () => {
    const img = makeImage(20, 20, (x, y, px, i) => {
      const red = x >= 5 && x <= 9 && y >= 5 && y <= 9
      px[i] = red ? 255 : 255
      px[i + 1] = red ? 0 : 255
      px[i + 2] = red ? 0 : 255
      px[i + 3] = 255
    })
    const mask = floodFill(img, 20, 20, { x: 7, y: 7 }, 0)
    expect(count(mask)).toBe(25) // 5×5
    expect(mask.data[7 * 20 + 7]).toBe(1)
    expect(mask.data[0]).toBe(0)
    expect(mask.data[10 * 20 + 7]).toBe(0)
  })

  it('8-conectado: dos regiones blancas que se tocan en esquina se unen', () => {
    // 5×5 con muro diagonal negro x+y=3. Región A (x+y<3) y región B (x+y>3)
    // se tocan en esquina: (1,1) es diagonal a (2,2) con ambos ortogonales
    // ocupados por el muro → 4-conectado no atraviesa, 8-conectado sí.
    const img = makeImage(5, 5, (x, y, px, i) => {
      const wall = x + y === 3
      px[i] = wall ? 0 : 255
      px[i + 1] = wall ? 0 : 255
      px[i + 2] = wall ? 0 : 255
      px[i + 3] = 255
    })
    // muestra en (0,0): 3×3 todo blanco (x+y ≤ 2) → tolerancia 0 con color puro
    const mask8 = floodFill(img, 5, 5, { x: 0, y: 0 }, 0, 8)
    expect(mask8.data[2 * 5 + 2]).toBe(1) // (2,2) alcanzable por la esquina
    const mask4 = floodFill(img, 5, 5, { x: 0, y: 0 }, 0, 4)
    expect(mask4.data[1 * 5 + 1]).toBe(1) // (1,1) sí se alcanza en 4-conectado
    expect(mask4.data[2 * 5 + 2]).toBe(0) // pero no (2,2)
  })

  it('tolerancia alta selecciona todo el lienzo', () => {
    const img = makeImage(8, 8, (_x, _y, px, i) => {
      px[i] = 200
      px[i + 1] = 210
      px[i + 2] = 220
      px[i + 3] = 255
    })
    const mask = floodFill(img, 8, 8, { x: 4, y: 4 }, 100)
    expect(count(mask)).toBe(64)
  })

  it('punto fuera del lienzo no rompe', () => {
    const img = makeImage(4, 4, (_x, _y, px, i) => {
      px[i] = 255
      px[i + 1] = 255
      px[i + 2] = 255
      px[i + 3] = 255
    })
    // coords fuera de rango: el flood fill debe terminar sin excepción
    const pos = floodFill(img, 4, 4, { x: 99, y: 99 }, 30)
    expect(pos.data.length).toBe(16)
    const neg = floodFill(img, 4, 4, { x: -1, y: -1 }, 30)
    expect(neg.data.length).toBe(16)
  })

  it('coordenadas float (eventos pointer reales) no rompen el guard de visitados', () => {
    // Regresión: clientX/clientY float → point float → índices float en
    // TypedArray son no-op silenciosos → el guard no frena → re-pushes
    // infinitos. Debe anclar a enteros y terminar con la máscara correcta.
    const img = makeImage(5, 5, (_x, _y, px, i) => {
      px[i] = 255
      px[i + 1] = 255
      px[i + 2] = 255
      px[i + 3] = 255
    })
    const mask = floodFill(img, 5, 5, { x: 1.9999999999999998, y: 2.9999999999999996 }, 0)
    expect(count(mask)).toBe(25) // todo blanco, tolerancia 0 → todo
    expect(mask.data[3 * 5 + 2]).toBe(1)
  })
})

describe('sampleColor', () => {
  it('promedia 3×3 alrededor del clic', () => {
    const img = makeImage(5, 5, (x, y, px, i) => {
      const v = 100 + x * 10 + y
      px[i] = v
      px[i + 1] = v
      px[i + 2] = v
      px[i + 3] = 255
    })
    // ventana 3×3 en (2,2): v = 100 + 10x + y
    const expected = (111 + 112 + 113 + 121 + 122 + 123 + 131 + 132 + 133) / 9
    const [r] = sampleColor(img, 5, 5, 2, 2)
    expect(r).toBeCloseTo(expected, 5)
  })
})

describe('toleranceToThreshold', () => {
  it('mapea 0..100 a 0..441.4', () => {
    expect(toleranceToThreshold(0)).toBe(0)
    expect(toleranceToThreshold(100)).toBeCloseTo(Math.sqrt(3) * 255, 2)
    expect(toleranceToThreshold(50)).toBeCloseTo((Math.sqrt(3) * 255) / 2, 2)
    expect(toleranceToThreshold(-5)).toBe(0)
    expect(toleranceToThreshold(120)).toBeCloseTo(Math.sqrt(3) * 255, 2)
  })
})