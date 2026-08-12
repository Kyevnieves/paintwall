/**
 * Feathering — SPEC §7.3/§8.3: blur box separado ×3 pasadas (≈ gaussiano),
 * radio proporcional a la resolución (~0.8% del lado mayor, mín 3 px).
 */
import type { FeatheredMask, Mask } from '@/types'

/** Blur de caja 1D con extensión de borde y divisor exacto (valores acotados [0,1]). */
function boxBlur1D(
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  horizontal: boolean,
): Float32Array {
  const out = new Float32Array(src.length)
  const major = horizontal ? w : h
  const minor = horizontal ? h : w
  for (let line = 0; line < minor; line++) {
    // suma de prefijos de la línea
    const pref = new Float32Array(major + 1)
    for (let i = 0; i < major; i++) {
      const idx = horizontal ? line * w + i : i * w + line
      pref[i + 1] = pref[i] + src[idx]
    }
    for (let i = 0; i < major; i++) {
      const lo = Math.max(0, i - radius)
      const hi = Math.min(major - 1, i + radius)
      const count = hi - lo + 1
      const idx = horizontal ? line * w + i : i * w + line
      out[idx] = (pref[hi + 1] - pref[lo]) / count
    }
  }
  return out
}

export function featherMask(mask: Mask): FeatheredMask {
  const radius = Math.max(3, Math.round(Math.max(mask.width, mask.height) * 0.008))
  let buf: Float32Array = new Float32Array(mask.data) // copia 0|1
  for (let pass = 0; pass < 3; pass++) {
    buf = boxBlur1D(buf, mask.width, mask.height, radius, true)
    buf = boxBlur1D(buf, mask.width, mask.height, radius, false)
  }
  const data = new Uint8ClampedArray(buf.length)
  for (let i = 0; i < buf.length; i++) data[i] = Math.round(buf[i] * 255)
  return { width: mask.width, height: mask.height, data }
}