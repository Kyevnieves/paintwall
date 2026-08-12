/**
 * Magic Wand — SPEC §7.2: flood fill 8-conectado con tolerancia euclidiana RGB.
 * Conectividad configurable (4|8), muestra = promedio 3×3 alrededor del clic.
 */
import type { Mask, Point } from '@/types'

export const CONNECTIVITY = 8 as const

/** Promedio de color en radio 1 px (3×3) alrededor del punto — reduce ruido. */
export function sampleColor(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
): [number, number, number] {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const px = x + dx
      const py = y + dy
      if (px < 0 || py < 0 || px >= w || py >= h) continue
      const i = (py * w + px) * 4
      r += data[i]
      g += data[i + 1]
      b += data[i + 2]
      n++
    }
  }
  return [r / n, g / n, b / n]
}

/** tolerance01: 0..100 → umbral euclidiano (0..441.4). */
export function toleranceToThreshold(tolerance01: number): number {
  return (Math.max(0, Math.min(100, tolerance01)) / 100) * Math.sqrt(3) * 255
}

export function floodFill(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  point: Point,
  tolerance01: number,
  connectivity: 4 | 8 = CONNECTIVITY,
): Mask {
  // Los eventos pointer entregan coords float; los índices de TypedArray
  // exigen enteros (un índice float escribe/lee un no-op silencioso y el
  // guard de visitados deja de frenar → re-pushes infinitos).
  const px = Math.min(w - 1, Math.max(0, Math.round(point.x)))
  const py = Math.min(h - 1, Math.max(0, Math.round(point.y)))
  const mask = new Uint8Array(w * h)
  const visited = new Uint8Array(w * h)
  const [sr, sg, sb] = sampleColor(data, w, h, px, py)
  const thr = toleranceToThreshold(tolerance01)
  const seed = py * w + px
  const stack: number[] = [seed]
  visited[seed] = 1
  // el píxel semilla siempre se selecciona: es el centro de la muestra (con
  // tolerancia 0 el promedio 3×3 puede no coincidir exactamente con el clic)

  const nb =
    connectivity === 8
      ? [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]
      : [-w, -1, 1, w]

  while (stack.length > 0) {
    const idx = stack.pop()!
    if (idx !== seed) {
      const pi = idx * 4
      const dr = data[pi] - sr
      const dg = data[pi + 1] - sg
      const db = data[pi + 2] - sb
      if (dr * dr + dg * dg + db * db > thr * thr) continue // fuera de tolerancia: no expande
    }
    const x = idx % w
    mask[idx] = 1
    for (const d of nb) {
      const ni = idx + d
      if (ni < 0 || ni >= w * h) continue
      if (Math.abs((ni % w) - x) > 1) continue // salto de fila (8-conectado)
      if (!visited[ni]) {
        visited[ni] = 1
        stack.push(ni)
      }
    }
  }
  return { width: w, height: h, data: mask }
}