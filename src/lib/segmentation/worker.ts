/**
 * Web Worker — MobileSAM con Transformers.js (SPEC §7.1, RF-05/RNF-03).
 * - Pipeline 'mask-generation' con Xenova/mobile-sam, dtype q8 pinneado
 *   (sin q8 baja el ONNX fp32 ~150 MB), revision concreta (reproducibilidad).
 * - Runtime WASM (estable); WebGPU queda como mejora post-MVP.
 * - Progreso de descarga → postMessage 'progress' (RF-11).
 */
import { pipeline, env } from '@huggingface/transformers'
import type { WorkerRequest, WorkerResponse } from './messages'

env.allowLocalModels = false // solo Hugging Face Hub
env.useBrowserCache = true // Cache API: la 2ª vez es instantáneo

// SAM no está en la unión PipelineType de esta versión de tipos; el runtime lo
// soporta bajo la tarea 'mask-generation'. Tipamos el modelo como any a propósito.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let model: any = null

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data
  try {
    if (req.type === 'load') {
      model = await pipeline('mask-generation' as never, 'Xenova/mobile-sam', {
        dtype: 'q8',
        revision: 'main',
        progress_callback: (p: { status?: string; file?: string; progress?: number; loaded?: number; total?: number }) => {
          self.postMessage({
            id: req.id,
            type: 'progress',
            payload: p,
          } satisfies WorkerResponse)
        },
      })
      self.postMessage({ id: req.id, type: 'ready' } satisfies WorkerResponse)
    } else if (req.type === 'segment' && model) {
      // Entrada ya downscaled a ≤1024 px (lo hace el main thread).
      // Puntos en coordenadas de la imagen de entrada (la pipeline escala internamente).
      const out = await model(req.bitmap, {
        points: [{ x: req.point.x, y: req.point.y, label: 1 }], // foreground
        multimask_output: true,
      })

      const masks = out.masks as unknown as {
        data: Float32Array
        dims: number[]
      }
      const scores = (out.scores ?? [0]) as unknown as Float32Array | number[]
      const n = Array.isArray(scores) ? scores.length : 1
      const dims = masks.dims
      const maskW = dims[dims.length - 1]
      const maskH = dims[dims.length - 2]

      // Elegir la máscara candidata de mayor score (multimask, SPEC §7.1)
      let best = 0
      for (let i = 1; i < n; i++) {
        if ((scores[i] ?? 0) > (scores[best] ?? 0)) best = i
      }
      const seg = n > 1 ? masks.data.subarray(best * maskW * maskH, (best + 1) * maskW * maskH) : masks.data
      const bytes = new Uint8Array(maskW * maskH)
      for (let i = 0; i < maskW * maskH; i++) bytes[i] = seg[i] > 0.5 ? 1 : 0

      self.postMessage(
        {
          id: req.id,
          type: 'result',
          payload: { mask: bytes, width: maskW, height: maskH, score: scores[best] ?? 0 },
        } satisfies WorkerResponse,
        { transfer: [bytes.buffer] },
      )
    }
  } catch (err) {
    self.postMessage({ id: req.id, type: 'error', payload: String(err) } satisfies WorkerResponse)
  }
}