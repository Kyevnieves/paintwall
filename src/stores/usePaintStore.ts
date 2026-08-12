/**
 * Store global (zustand) — SPEC §6.2. La imagen de trabajo (≤2048 px) vive en
 * RAM junto con la máscara; el ImageBitmap nativo se retiene solo para export
 * (memoria móvil, §7.3).
 */
import { create } from 'zustand'
import { loadBitmap, toWorkCanvas, validateFile } from '@/lib/image'
import { featherMask } from '@/lib/blending/feather'
import type { BlendMode, FeatheredMask, Mask, ModelState, Tool } from '@/types'

const UNDO_LIMIT = 10

export interface PaintState {
  // imagen
  fileName: string | null
  original: ImageBitmap | null // resolución nativa, solo export
  workCanvas: HTMLCanvasElement | null // ≤2048 px
  // máscara
  mask: Mask | null
  feathered: FeatheredMask | null
  undoStack: (Mask | null)[]
  // pintura
  color: string
  blendMode: BlendMode
  opacity: number // 0..1
  tolerance: number // 0..100
  tool: Tool
  // UI
  showBefore: boolean // toggle antes/después (RF-14)
  // modelo IA (F4)
  modelState: ModelState
  modelProgress: number | null // 0..1
  // acciones
  setImage: (file: File) => Promise<string | null>
  reset: () => void
  setColor: (c: string) => void
  setBlendMode: (m: BlendMode) => void
  setOpacity: (o: number) => void
  setTolerance: (t: number) => void
  setTool: (t: Tool) => void
  setMask: (m: Mask) => void
  applyMask: (m: Mask, record: boolean) => void
  undo: () => void
  setShowBefore: (v: boolean) => void
  setModelState: (s: ModelState) => void
  setModelProgress: (p: number | null) => void
}

export const usePaintStore = create<PaintState>()((set, get) => ({
  fileName: null,
  original: null,
  workCanvas: null,
  mask: null,
  feathered: null,
  undoStack: [],
  color: '#c4643f', // Terracota (paleta provisional)
  blendMode: 'hue',
  opacity: 1,
  tolerance: 30,
  tool: 'wand',
  showBefore: false,
  modelState: 'idle',
  modelProgress: null,

  setImage: async (file) => {
    const err = validateFile(file)
    if (err) return err
    try {
      const bitmap = await loadBitmap(file)
      const { canvas } = toWorkCanvas(bitmap)
      set({
        fileName: file.name,
        original: bitmap,
        workCanvas: canvas,
        mask: null,
        feathered: null,
        undoStack: [],
        tool: 'wand',
      })
      return null
    } catch {
      return 'No se pudo decodificar la imagen. Probá con otro archivo.'
    }
  },

  reset: () => {
    const { original } = get()
    if (original) original.close()
    set({
      fileName: null,
      original: null,
      workCanvas: null,
      mask: null,
      feathered: null,
      undoStack: [],
      showBefore: false,
    })
  },

  setColor: (c) => set({ color: c }),
  setBlendMode: (m) => set({ blendMode: m }),
  setOpacity: (o) => set({ opacity: o }),
  setTolerance: (t) => set({ tolerance: t }),
  setTool: (t) => set({ tool: t }),
  setShowBefore: (v) => set({ showBefore: v }),
  setModelState: (s) => set({ modelState: s }),
  setModelProgress: (p) => set({ modelProgress: p }),

  /** Segmentación nueva: empuja la máscara previa al historial (RF-07, máx 10).
   * El estado inicial (null) también se guarda → la primera pintada es deshacible. */
  setMask: (m) => {
    const prev = get().mask
    const stack = [...get().undoStack]
    stack.push(prev)
    if (stack.length > UNDO_LIMIT) stack.shift()
    set({ mask: m, feathered: m ? featherMask(m) : null, undoStack: stack })
  },

  /**
   * Máscara sin registro (pincel durante el trazo) o con registro (fin de trazo).
   * record=true: el historial guarda la máscara previa (objeto inmutable).
   */
  applyMask: (m, record) => {
    if (record) {
      get().setMask(m)
      return
    }
    // Durante el trazo: actualizar solo la máscara cruda, NO recalcular feathered (evita 3× blur box por frame)
    set({ mask: m })
  },

  undo: () => {
    const stack = [...get().undoStack]
    if (stack.length === 0) return
    const prev = stack.pop()!
    set({ mask: prev, feathered: prev ? featherMask(prev) : null, undoStack: stack })
  },
}))