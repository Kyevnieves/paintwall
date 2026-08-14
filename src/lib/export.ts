/**
 * Exportación — SPEC §10: PNG a resolución original, límite de seguridad 4096 px
 * (OOM móvil, §16), composición vía applyPaint.
 *
 * Estados soportados:
 *  - Sin pintar: original + máscara featherizada + color (blend en caliente).
 *  - Pintado (commit): paintedNative ya trae el estado horneado; si además hay
 *    una selección nueva (feathered), se compone encima para el preview final.
 */
import { applyPaint } from '@/lib/blending/applyPaint'
import type { BlendMode, FeatheredMask } from '@/types'

export const EXPORT_MAX_SIDE = 4096

export function computeExportSize(
  origW: number,
  origH: number,
): { w: number; h: number; downscaled: boolean } {
  const max = Math.max(origW, origH)
  if (max <= EXPORT_MAX_SIDE) return { w: origW, h: origH, downscaled: false }
  const s = EXPORT_MAX_SIDE / max
  return { w: Math.round(origW * s), h: Math.round(origH * s), downscaled: true }
}

export interface ExportOptions {
  /** Base del estado actual: paintedNative (horneado) o el original sin pintar. */
  base: CanvasImageSource & { width: number; height: number }
  /** Máscara de una selección nueva (opcional: solo si hay blend pendiente). */
  feathered?: FeatheredMask
  color?: string
  mode?: BlendMode
  opacity?: number
}

export async function exportPng(
  opts: ExportOptions,
): Promise<{ blob: Blob; downscaled: boolean }> {
  const { w, h, downscaled } = computeExportSize(opts.base.width, opts.base.height)
  const base = document.createElement('canvas')
  base.width = w
  base.height = h
  base.getContext('2d')!.drawImage(opts.base, 0, 0, w, h)

  let result = base
  if (opts.feathered) {
    result = applyPaint(base, w, h, opts.feathered, opts.color!, opts.mode!, opts.opacity!)
  }

  try {
    const blob = await new Promise<Blob | null>((resolve) =>
      result.toBlob(resolve, 'image/png'),
    )
    if (!blob) throw new Error('toBlob devolvió null')
    return { blob, downscaled }
  } catch (err) {
    // OOM: reintentar a 2048 px como última red (mitigación §16)
    if (!downscaled && Math.max(w, h) > 2048) {
      const s = 2048 / Math.max(w, h)
      const w2 = Math.round(w * s)
      const h2 = Math.round(h * s)
      const base2 = document.createElement('canvas')
      base2.width = w2
      base2.height = h2
      base2.getContext('2d')!.drawImage(opts.base, 0, 0, w2, h2)
      let result2 = base2
      if (opts.feathered) {
        result2 = applyPaint(base2, w2, h2, opts.feathered, opts.color!, opts.mode!, opts.opacity!)
      }
      const blob = await new Promise<Blob | null>((resolve) => result2.toBlob(resolve, 'image/png'))
      if (!blob) throw err
      return { blob, downscaled: true }
    }
    throw err
  }
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
