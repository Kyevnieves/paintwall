import type { Point } from '@/types'

export type WorkerRequest =
  | { id: number; type: 'load' }
  | { id: number; type: 'segment'; bitmap: ImageBitmap; point: Point }

export interface WorkerProgressPayload {
  status?: string
  file?: string
  progress?: number // 0..100
  loaded?: number
  total?: number
}

export type WorkerResponse =
  | { id: number; type: 'progress'; payload: WorkerProgressPayload }
  | { id: number; type: 'ready' }
  | {
      id: number
      type: 'result'
      payload: { mask: Uint8Array; width: number; height: number; score: number }
    }
  | { id: number; type: 'error'; payload: string }