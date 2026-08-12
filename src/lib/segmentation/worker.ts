/**
 * Web Worker — Segment Anything (SAM) con Transformers.js (SPEC §7.1, RF-05/RNF-03).
 * - API v3 directa: SamModel + AutoProcessor (la pipeline 'mask-generation' de
 *   v2 fue removida en transformers.js v3 — "Unsupported pipeline").
 * - Modelo Xenova/sam-vit-base, dtype q8 pinneado (encoder 96.4 MB + decoder
 *   4.7 MB ≈ 101 MB; fp32 ~375 MB), revision concreta (reproducibilidad).
 * - NOTA: Xenova/mobile-sam (el modelo original del SPEC) está gated en HF
 *   (401) desde 2026-08 → sam-vit-base público es el reemplazo funcional.
 * - Runtime WASM (estable); WebGPU queda como mejora post-MVP.
 * - Progreso de descarga → postMessage 'progress' (RF-11).
 */
import { SamModel, AutoProcessor, RawImage, env } from '@huggingface/transformers'
import type { WorkerRequest, WorkerResponse } from './messages'

env.allowLocalModels = false // solo Hugging Face Hub
env.useBrowserCache = true // Cache API: la 2ª vez es instantáneo

// Modelos tipados como any a propósito (los tipos de v3 son genéricos).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let model: any = null
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let processor: any = null

function progressCallback(
  onProgress: (p: { status?: string; file?: string; progress?: number; loaded?: number; total?: number }) => void,
) {
  return (p: { status?: string; file?: string; progress?: number; loaded?: number; total?: number }) => onProgress(p)
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data
  try {
    if (req.type === 'load') {
      const cb = (p: { status?: string; file?: string; progress?: number; loaded?: number; total?: number }) => {
        self.postMessage({
          id: req.id,
          type: 'progress',
          payload: p,
        } satisfies WorkerResponse)
      }
      model = await SamModel.from_pretrained('Xenova/sam-vit-base', {
        dtype: 'q8',
        revision: 'e9ff25bcbb',
        progress_callback: progressCallback(cb),
      })
      processor = await AutoProcessor.from_pretrained('Xenova/sam-vit-base', {
        revision: 'e9ff25bcbb',
        progress_callback: progressCallback(cb),
      })
      self.postMessage({ id: req.id, type: 'ready' } satisfies WorkerResponse)
    } else if (req.type === 'segment' && model && processor) {
      // ImageBitmap transferido del main thread → RawImage (la API v3 no
      // acepta ImageBitmap directamente, pero sí OffscreenCanvas).
      const canvas = new OffscreenCanvas(req.bitmap.width, req.bitmap.height)
      canvas.getContext('2d')!.drawImage(req.bitmap, 0, 0)
      const image = RawImage.fromCanvas(canvas)

      // Punto en coordenadas de la imagen de entrada (la pipeline escala internamente).
      // Shape [batch, point_batch, nb_points, 2] → [[[x, y]]]
      const inputs = await processor(image, {
        input_points: [[[req.point.x, req.point.y]]],
      })

      // Salida: pred_masks [1, 1, 3, 256, 256] (logits o probs) + iou_scores [1, 1, 3]
      const out = await model(inputs)
      const predMasks = out.pred_masks
      const iou = out.iou_scores
      const dims = predMasks.dims
      const maskH = dims[dims.length - 2]
      const maskW = dims[dims.length - 1]
      const n = dims[dims.length - 3] // 3 candidatos (multimask)

      const scores: number[] = Array.from(iou.data as Float32Array)
      let best = 0
      for (let i = 1; i < n; i++) {
        if ((scores[i] ?? 0) > (scores[best] ?? 0)) best = i
      }
      const seg = (predMasks.data as Float32Array).subarray(best * maskW * maskH, (best + 1) * maskW * maskH)

      // Robusto a logits (umbral 0) o probabilidades (umbral 0.5)
      let mn = Infinity
      let mx = -Infinity
      for (let i = 0; i < seg.length; i++) {
        const v = seg[i]
        if (v < mn) mn = v
        if (v > mx) mx = v
      }
      const th = mn < 0 ? 0 : 0.5
      const bytes = new Uint8Array(maskW * maskH)
      for (let i = 0; i < maskW * maskH; i++) bytes[i] = seg[i] > th ? 1 : 0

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
    console.error('[paintwall worker]', err)
    self.postMessage({ id: req.id, type: 'error', payload: String(err) } satisfies WorkerResponse)
  }
}
