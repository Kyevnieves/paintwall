/** Modelos de dominio — SPEC §6.2 */

/** Máscara binaria (0|1) en resolución de trabajo */
export interface Mask {
  width: number
  height: number
  data: Uint8Array
}

/** Máscara suavizada: alpha 0..255 (feathering) */
export interface FeatheredMask {
  width: number
  height: number
  data: Uint8ClampedArray
}

/** Modos de mezcla — SPEC §8.2 (todos nativos en Canvas) */
export type BlendMode = 'hue' | 'multiply' | 'soft-light' | 'color' | 'screen' | 'overlay'

/** Presets ofrecidos en la UI (SPEC §8.2): hue por defecto (fotorrealista). */
export const BLEND_MODES: { id: BlendMode; label: string }[] = [
  { id: 'hue', label: 'Tono (realista)' },
  { id: 'color', label: 'Color' },
  { id: 'multiply', label: 'Multiplicar' },
  { id: 'soft-light', label: 'Luz suave' },
  { id: 'screen', label: 'Pantalla' },
  { id: 'overlay', label: 'Superponer' },
]

/** Herramientas — iconos Lucide (§9.1, sin emojis) */
export type Tool = 'ai' | 'wand' | 'brush' | 'eraser'

export interface Point {
  x: number
  y: number
}

export interface SegmentResult {
  mask: Mask
  source: 'ai' | 'wand' | 'wand-fallback'
}

export type ModelState = 'idle' | 'loading' | 'ready' | 'failed'