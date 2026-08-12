import { describe, expect, it } from 'vitest'
import { computeExportSize, EXPORT_MAX_SIDE } from './export'

describe('computeExportSize', () => {
  it('no toca imágenes dentro del límite', () => {
    const r = computeExportSize(4032, 3024)
    expect(r.downscaled).toBe(false)
    expect(r.w).toBe(4032)
    expect(r.h).toBe(3024)
  })

  it('reduce manteniendo proporción si excede 4096', () => {
    const r = computeExportSize(6000, 4000)
    expect(r.downscaled).toBe(true)
    expect(r.w).toBe(EXPORT_MAX_SIDE)
    expect(r.h).toBe(Math.round(4000 * (4096 / 6000)))
  })

  it('lado mayor exactamente 4096 no se reduce', () => {
    const r = computeExportSize(4096, 2048)
    expect(r.downscaled).toBe(false)
    expect(r.w).toBe(4096)
  })
})