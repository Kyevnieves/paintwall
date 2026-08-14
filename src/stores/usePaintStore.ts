/**
 * Store global (zustand) — SPEC §6.2. La imagen de trabajo (≤2048 px) vive en
 * RAM junto con la máscara; el ImageBitmap nativo se retiene solo para export
 * (memoria móvil, §7.3).
 */
import { create } from 'zustand'
import { loadBitmap, toWorkCanvas, validateFile } from '@/lib/image'
import { featherMask } from '@/lib/blending/feather'
import { applyPaint } from '@/lib/blending/applyPaint'
import type { BlendMode, FeatheredMask, Mask, ModelState, Tool } from '@/types'

const UNDO_LIMIT = 10
/** El undo de commits guarda canvas (≤2048 px + nativo): 3 entradas limitan RAM móvil. */
const COMMIT_UNDO_LIMIT = 3

/** Par (canvas de trabajo + capa nativa horneada) para deshacer un commit. */
interface CommitSnapshot {
  work: HTMLCanvasElement
  native: HTMLCanvasElement | null
}

export interface PaintState {
  // imagen
  fileName: string | null
  original: ImageBitmap | null // resolución nativa, solo export
  workCanvas: HTMLCanvasElement | null // ≤2048 px
  baseWorkCanvas: HTMLCanvasElement | null // pristine ≤2048 px (toggle antes, RF-14)
  paintedNative: HTMLCanvasElement | null // estado horneado a resolución nativa (export)
  // máscara
  mask: Mask | null
  feathered: FeatheredMask | null
  undoStack: (Mask | null)[]
  commitUndoStack: CommitSnapshot[]
  // pintura
  color: string
  blendMode: BlendMode
  opacity: number // 0..1
  tolerance: number // 0..100
  brushSize: number // 4..80 px en pantalla (pincel/borrador)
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
  setBrushSize: (n: number) => void
  setTool: (t: Tool) => void
  setMask: (m: Mask) => void
  applyMask: (m: Mask, record: boolean) => void
  commitPaint: () => boolean
  undo: () => void
  setShowBefore: (v: boolean) => void
  setModelState: (s: ModelState) => void
  setModelProgress: (p: number | null) => void
}

export const usePaintStore = create<PaintState>()((set, get) => ({
  fileName: null,
  original: null,
  workCanvas: null,
  baseWorkCanvas: null,
  paintedNative: null,
  mask: null,
  feathered: null,
  undoStack: [],
  commitUndoStack: [],
  color: '#c4643f', // Terracota (paleta provisional)
  blendMode: 'hue',
  opacity: 1,
  tolerance: 30,
  brushSize: 24,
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
        baseWorkCanvas: canvas,
        paintedNative: null,
        mask: null,
        feathered: null,
        undoStack: [],
        commitUndoStack: [],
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
      baseWorkCanvas: null,
      paintedNative: null,
      mask: null,
      feathered: null,
      undoStack: [],
      commitUndoStack: [],
      showBefore: false,
    })
  },

  setColor: (c) => set({ color: c }),
  setBlendMode: (m) => set({ blendMode: m }),
  setOpacity: (o) => set({ opacity: o }),
  setTolerance: (t) => set({ tolerance: t }),
  setBrushSize: (n) => set({ brushSize: Math.max(4, Math.min(80, Math.round(n))) }),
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

  /**
   * Pintar (botón de acción): hornea el blend actual dentro de workCanvas y de
   * una capa nativa acumulada (paintedNative, para export a resolución original),
   * limpia la selección y registra un commit deshacible.
   * Devuelve false si no hay imagen o selección.
   */
  commitPaint: () => {
    const { workCanvas, feathered, color, blendMode, opacity } = get()
    if (!workCanvas || !feathered) return false

    const result = applyPaint(workCanvas, workCanvas.width, workCanvas.height, feathered, color, blendMode, opacity)

    // Capa nativa: acumula los commits a resolución original (export §10).
    const original = get().original
    let native = get().paintedNative
    if (original) {
      if (!native) {
        native = document.createElement('canvas')
        native.width = original.width
        native.height = original.height
        native.getContext('2d')!.drawImage(original, 0, 0)
      }
      native = applyPaint(native, native.width, native.height, feathered, color, blendMode, opacity)
    }

    set((s) => ({
      workCanvas: result,
      paintedNative: native,
      mask: null,
      feathered: null,
      // Los edits de máscara quedan horneados: su historial ya no aplica.
      undoStack: [],
      commitUndoStack: [
        ...s.commitUndoStack,
        { work: s.workCanvas!, native: s.paintedNative },
      ].slice(-COMMIT_UNDO_LIMIT),
    }))
    return true
  },

  undo: () => {
    const stack = [...get().undoStack]
    if (stack.length > 0) {
      const prev = stack.pop()!
      set({ mask: prev, feathered: prev ? featherMask(prev) : null, undoStack: stack })
      return
    }
    const commits = [...get().commitUndoStack]
    if (commits.length === 0) return
    const prev = commits.pop()!
    set({
      workCanvas: prev.work,
      paintedNative: prev.native,
      mask: null,
      feathered: null,
      commitUndoStack: commits,
    })
  },
}))