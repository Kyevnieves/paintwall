/**
 * Aplicación del color — SPEC §8.3, capas nativas + globalCompositeOperation.
 * hue/color/multiply/soft-light/screen/overlay son operadores nativos de Canvas
 * (la misma lista de Photoshop/CSS): no hay bucle JS por píxel.
 *
 * Colores neutros (blanco/negro/grises): los modos hue y color no transfieren
 * nada (no tienen tono) → se pinta con source-over (cubierta literal).
 *
 * Secuencia:
 *  1. capa = color × opacidad (fill)
 *  2. destination-in con la máscara featherizada como alpha (recorte suave)
 *  3. dibujar la capa sobre la base con gCO = modo de mezcla
 */
import type { BlendMode, FeatheredMask } from '@/types'
import { isAchromatic } from '@/lib/color'

/**
 * Modo de composición efectivo: los colores acromáticos fuerzan source-over
 * (pintar blanco/negro/gris de forma literal), el resto usa el modo elegido.
 * Exportada para test unitario (pura, sin DOM).
 */
export function resolveCompositeMode(color: string, mode: BlendMode): 'source-over' | BlendMode {
  return isAchromatic(color) ? 'source-over' : mode
}

/** FeatheredMask (alpha 0..255) → canvas RGBA utilizable como capa de recorte. */
export function featheredToCanvas(f: FeatheredMask): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = f.width
  canvas.height = f.height
  const rgba = new Uint8ClampedArray(f.width * f.height * 4)
  for (let i = 0; i < f.data.length; i++) {
    const j = i * 4
    rgba[j] = 0
    rgba[j + 1] = 0
    rgba[j + 2] = 0
    rgba[j + 3] = f.data[i]
  }
  canvas.getContext('2d')!.putImageData(new ImageData(rgba, f.width, f.height), 0, 0)
  return canvas
}

/**
 * Compone base + color sobre la máscara featherizada.
 * La máscara se escala automáticamente a (baseW, baseH) si difiere
 * (drawImage escala): por eso sirve para preview (trabajo) y export (nativa).
 */
export function applyPaint(
  base: CanvasImageSource,
  baseW: number,
  baseH: number,
  feathered: FeatheredMask,
  color: string,
  mode: BlendMode,
  opacity: number, // 0..1
): HTMLCanvasElement {
  const layer = document.createElement('canvas')
  layer.width = baseW
  layer.height = baseH
  const lctx = layer.getContext('2d')!
  lctx.globalAlpha = opacity // "manos de pintura"
  lctx.fillStyle = color
  lctx.fillRect(0, 0, baseW, baseH)
  lctx.globalAlpha = 1
  lctx.globalCompositeOperation = 'destination-in'
  lctx.drawImage(featheredToCanvas(feathered), 0, 0, baseW, baseH)

  const out = document.createElement('canvas')
  out.width = baseW
  out.height = baseH
  const octx = out.getContext('2d')!
  octx.drawImage(base, 0, 0, baseW, baseH)
  octx.globalCompositeOperation = resolveCompositeMode(color, mode)
  octx.drawImage(layer, 0, 0)
  return out
}