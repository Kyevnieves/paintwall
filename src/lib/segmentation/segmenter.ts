/**
 * Fachada de segmentación — SPEC §7: decide ruta IA vs varita (RF-13) con
 * degradación automática (timeout/error → flood fill + aviso).
 */
import type { Mask, ModelState, Point, SegmentResult } from '@/types'
import { floodFill } from './magicWand'
import type { WorkerRequest, WorkerResponse } from './messages'

let worker: Worker | null = null
let modelState: ModelState = 'idle'
let loadPromise: Promise<void> | null = null
/** Primera inferencia tras cargar el modelo: incluye warm-up WASM/grafo ONNX
 * (puede tardar 10–30 s en ARM o la 1ª vez); las siguientes van calientes. */
let warmedUp = false

const listeners = new Set<(s: ModelState) => void>()

function setState(s: ModelState): void {
  modelState = s
  listeners.forEach((l) => l(s))
}

export function getModelState(): ModelState {
  return modelState
}

export function subscribeModelState(l: (s: ModelState) => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

function ensureWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  }
  return worker
}

/** Descarga lazy del modelo (~105–120 MB 1ª vez: ONNX q8 SAM + runtime WASM). RF-11. */
export function loadModel(onProgress?: (p: number | null) => void): Promise<void> {
  if (modelState === 'ready') return Promise.resolve()
  if (modelState === 'loading' && loadPromise) return loadPromise

  setState('loading')
  loadPromise = new Promise<void>((resolve, reject) => {
    const w = ensureWorker()
    const id = Date.now()
    const handler = (e: MessageEvent<WorkerResponse>) => {
      const r = e.data
      if (r.id !== id) return
      if (r.type === 'progress') {
        const p = r.payload
        onProgress?.(typeof p.progress === 'number' ? p.progress / 100 : null)
      } else if (r.type === 'ready') {
        w.removeEventListener('message', handler)
        warmedUp = false // cada carga real reinicia el warm-up
        setState('ready')
        resolve()
      } else if (r.type === 'error') {
        w.removeEventListener('message', handler)
        setState('failed')
        reject(new Error(r.payload))
      }
    }
    w.addEventListener('message', handler)
    w.postMessage({ id, type: 'load' } satisfies WorkerRequest)
  })
  return loadPromise
}

function scaleMaskToWork(
  payload: { mask: Uint8Array; width: number; height: number; score: number },
  w: number,
  h: number,
): Mask {
  const src = document.createElement('canvas')
  src.width = payload.width
  src.height = payload.height
  const rgba = new Uint8ClampedArray(payload.width * payload.height * 4)
  for (let i = 0; i < payload.width * payload.height; i++) {
    const v = payload.mask[i] > 0 ? 255 : 0
    const j = i * 4
    rgba[j] = v
    rgba[j + 1] = v
    rgba[j + 2] = v
    rgba[j + 3] = 255
  }
  src.getContext('2d')!.putImageData(new ImageData(rgba, payload.width, payload.height), 0, 0)

  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  out.getContext('2d')!.drawImage(src, 0, 0, w, h)
  const px = out.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data
  const bytes = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) bytes[i] = px[i * 4] > 127 ? 1 : 0
  return { width: w, height: h, data: bytes }
}

/** Inferencia SAM (RNF-04: <3 s desktop, <10 s móvil → timeout). */
export async function requestAI(
  workCanvas: HTMLCanvasElement,
  point: Point,
): Promise<{ mask: Mask; score: number }> {
  const scale = Math.min(1, 1024 / Math.max(workCanvas.width, workCanvas.height))
  const bw = Math.max(1, Math.round(workCanvas.width * scale))
  const bh = Math.max(1, Math.round(workCanvas.height * scale))
  const c = document.createElement('canvas')
  c.width = bw
  c.height = bh
  c.getContext('2d')!.drawImage(workCanvas, 0, 0, bw, bh)
  const bitmap = await createImageBitmap(c)

  const isCoarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  // RNF-04: <3 s desktop / <10 s móvil → timeout. La PRIMERA inferencia tras la
  // carga recibe holgura (warm-up WASM + grafo ONNX puede tardar 30–120 s en
  // ARM/1ª vez): 120 s con overlay de espera visible.
  const timeoutMs = warmedUp ? (isCoarse ? 10_000 : 3_000) : 120_000

  const w = ensureWorker()
  const id = Date.now()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs)
    const handler = (e: MessageEvent<WorkerResponse>) => {
      const r = e.data
      if (r.id !== id) return
      if (r.type === 'result') {
        clearTimeout(timer)
        w.removeEventListener('message', handler)
        warmedUp = true // la próxima inferencia usa el timeout RNF-04
        resolve({
          mask: scaleMaskToWork(r.payload, workCanvas.width, workCanvas.height),
          score: r.payload.score,
        })
      } else if (r.type === 'error') {
        clearTimeout(timer)
        w.removeEventListener('message', handler)
        reject(new Error(r.payload))
      }
    }
    w.addEventListener('message', handler)
    w.postMessage({ id, type: 'segment', bitmap, point } satisfies WorkerRequest, [bitmap])
  })
}

/** Punto de entrada único: IA si está ready, si no varita. */
export async function segmentWall(params: {
  workCanvas: HTMLCanvasElement
  point: Point
  tolerance: number
  useAI: boolean
}): Promise<SegmentResult> {
  if (params.useAI && modelState === 'ready') {
    try {
      const { mask } = await requestAI(params.workCanvas, params.point)
      return { mask, source: 'ai' }
    } catch {
      // degradación automática a varita (RF-13)
    }
  }
  const ctx = params.workCanvas.getContext('2d', { willReadFrequently: true })!
  const { data, width, height } = ctx.getImageData(0, 0, params.workCanvas.width, params.workCanvas.height)
  const mask = floodFill(data, width, height, params.point, params.tolerance)
  return { mask, source: modelState === 'ready' ? 'wand-fallback' : 'wand' }
}