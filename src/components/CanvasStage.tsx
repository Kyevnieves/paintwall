/**
 * CanvasStage — canvas visible con zoom/pan/pinch, clic → segmentar
 * (IA o varita), pincel/borrador, overlay del resultado y toggle antes/después.
 * SPEC §6.2, §9.2. Todo el render usa capas nativas (sin bucle por píxel).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { usePaintStore } from '@/stores/usePaintStore'
import { applyPaint } from '@/lib/blending/applyPaint'
import { loadModel, segmentWall, subscribeModelState } from '@/lib/segmentation/segmenter'
import { floodFill } from '@/lib/segmentation/magicWand'
import type { Mask } from '@/types'
import type { Point, View } from './canvasTypes'

interface PointerInfo {
  x: number
  y: number
}

type Gesture =
  | { mode: 'none' }
  | { mode: 'pan'; startView: View; startMid: PointerInfo }
  | { mode: 'pinch'; startDist: number; startView: View; startMid: PointerInfo }

export default function CanvasStage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null) // estela de la máscara (pincel/borrador)
  const cursorRef = useRef<HTMLDivElement>(null) // anillo del cursor con el grosor real
  const tempMaskRef = useRef<HTMLCanvasElement | null>(null) // tint reutilizable
  const overlayRafRef = useRef(0) // coalesce rebuilds (zoom/tool/mask)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 })
  const [resultVersion, setResultVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const resultRef = useRef<HTMLCanvasElement | null>(null)

  const workCanvas = usePaintStore((s) => s.workCanvas)
  const baseWorkCanvas = usePaintStore((s) => s.baseWorkCanvas)
  const feathered = usePaintStore((s) => s.feathered)
  const tool = usePaintStore((s) => s.tool)
  const color = usePaintStore((s) => s.color)
  const blendMode = usePaintStore((s) => s.blendMode)
  const opacity = usePaintStore((s) => s.opacity)
  const showBefore = usePaintStore((s) => s.showBefore)

  const pointersRef = useRef<Map<number, PointerInfo>>(new Map())
  const gestureRef = useRef<Gesture>({ mode: 'none' })
  const spaceRef = useRef(false)
  const clickRef = useRef<{ start: PointerInfo; img: Point; moved: boolean } | null>(null)
  const strokeRef = useRef<{ buf: Uint8Array | null; last: Point | null }>({ buf: null, last: null })
  const rafRef = useRef(0)

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1

  const fitFor = (workW: number, workH: number) =>
    size.w === 0 ? 1 : Math.min(size.w / workW, size.h / workH) * 0.95

  // observa el contenedor
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  // ajustar vista al cargar imagen / redimensionar
  useEffect(() => {
    if (!workCanvas || size.w === 0 || size.h === 0) return
    const fit = fitFor(workCanvas.width, workCanvas.height)
    setView({
      scale: fit,
      x: (size.w - workCanvas.width * fit) / 2,
      y: (size.h - workCanvas.height * fit) / 2,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workCanvas, size])

  // resultado compuesto cacheado (re-blend en tiempo real, RF-08)
  useEffect(() => {
    const st = usePaintStore.getState()
    if (st.workCanvas && st.feathered) {
      resultRef.current = applyPaint(
        st.workCanvas,
        st.workCanvas.width,
        st.workCanvas.height,
        st.feathered,
        st.color,
        st.blendMode,
        st.opacity,
      )
    } else {
      resultRef.current = null
    }
    setResultVersion((v) => v + 1)
  }, [workCanvas, feathered, color, blendMode, opacity])

  // tamaño físico del canvas (dpr)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = Math.max(1, Math.round(size.w * dpr))
    canvas.height = Math.max(1, Math.round(size.h * dpr))
    if (overlayRef.current) {
      overlayRef.current.width = Math.max(1, Math.round(size.w * dpr))
      overlayRef.current.height = Math.max(1, Math.round(size.h * dpr))
    }
  }, [size, dpr])

  /** Canvas RGBA con el tint de selección (azul 32 %) a resolución de trabajo. */
  const buildTintCanvas = useCallback((mask: Mask): HTMLCanvasElement => {
    let t = tempMaskRef.current
    if (!t || t.width !== mask.width || t.height !== mask.height) {
      t = document.createElement('canvas')
      t.width = mask.width
      t.height = mask.height
      tempMaskRef.current = t
    }
    const ctx = t.getContext('2d')!
    const rgba = new Uint8ClampedArray(mask.width * mask.height * 4)
    const data = mask.data
    for (let i = 0; i < data.length; i++) {
      const j = i * 4
      rgba[j] = 59
      rgba[j + 1] = 130
      rgba[j + 2] = 246
      rgba[j + 3] = data[i] ? 82 : 0
    }
    ctx.putImageData(new ImageData(rgba, mask.width, mask.height), 0, 0)
    return t
  }, [])

  /**
   * Estela: pinta la máscara actual como tinte sobre el overlay (con la vista).
   * Visible solo con pincel/borrador; coalescida con rAF (zoom/tool/mask cambian
   * en ráfagas y el trazo en vivo dibuja sus propios círculos por pointermove).
   */
  const rebuildOverlay = useCallback(() => {
    if (overlayRafRef.current) return
    overlayRafRef.current = requestAnimationFrame(() => {
      overlayRafRef.current = 0
      const ov = overlayRef.current
      if (!ov) return
      const ctx = ov.getContext('2d')
      if (!ctx) return
      const st = usePaintStore.getState()
      const mask = st.mask
      const work = st.workCanvas
      const show = (st.tool === 'brush' || st.tool === 'eraser') && mask && work
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, size.w, size.h)
      if (!show) return
      const tint = buildTintCanvas(mask)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(tint, view.x, view.y, work.width * view.scale, work.height * view.scale)
    })
  }, [buildTintCanvas, view, size, dpr])

  // dibujo
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.w, size.h)
    const work = usePaintStore.getState().workCanvas
    if (!work) return
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    const src = showBefore ? (baseWorkCanvas ?? work) : (resultRef.current ?? work)
    if (src) ctx.drawImage(src, view.x, view.y, work.width * view.scale, work.height * view.scale)
  }, [size, view, resultVersion, showBefore, dpr, baseWorkCanvas])

  // sync estado del modelo → store
  useEffect(() => subscribeModelState((s) => usePaintStore.setState({ modelState: s })), [])

  // estela: rebuild en cambios discretos (máscara/feathered, tool, imagen, vista).
  // Durante el trazo la máscara cambia por frame pero feathered NO (perf fix):
  // este efecto no se dispara por frame → sin re-renders por pixel.
  useEffect(() => {
    if (strokeRef.current.buf) return // trazo activo: los círculos en vivo lo manejan
    rebuildOverlay()
  }, [feathered, tool, workCanvas, view, size, rebuildOverlay])

  // ocultar el anillo al salir de pincel/borrador
  useEffect(() => {
    if (cursorRef.current && tool !== 'brush' && tool !== 'eraser') {
      cursorRef.current.style.display = 'none'
    }
  }, [tool])

  // space para pan + atajo undo (Ctrl/Cmd+Z) + cleanup
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceRef.current = true
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        usePaintStore.getState().undo()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceRef.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  // rueda → zoom en el cursor (nativo, preventDefault)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const st = usePaintStore.getState()
      if (!st.workCanvas || size.w === 0) return
      const rect = canvas.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const fit = fitFor(st.workCanvas.width, st.workCanvas.height)
      setView((v) => {
        const factor = Math.exp(-e.deltaY * 0.0012)
        const ns = Math.min(Math.max(v.scale * factor, fit * 0.5), fit * 4)
        if (ns === v.scale) return v
        const k = ns / v.scale
        return { scale: ns, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k }
      })
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size])

  const toImagePoint = useCallback(
    (clientX: number, clientY: number): Point | null => {
      const st = usePaintStore.getState()
      if (!st.workCanvas) return null
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return null
      const x = (clientX - rect.left - view.x) / view.scale
      const y = (clientY - rect.top - view.y) / view.scale
      if (x < 0 || y < 0 || x >= st.workCanvas.width || y >= st.workCanvas.height) return null
      return { x, y }
    },
    [view],
  )

  /** Trazo de pincel sobre el buffer de la máscara (interpolado), aplicado con rAF.
   *  También dibuja la estela en vivo: círculos del trazo sobre el overlay en las
   *  mismas coordenadas que la máscara (transform = vista). */
  const paintSegment = useCallback(
    (a: Point, b: Point, erase: boolean) => {
      const st = usePaintStore.getState()
      if (!st.workCanvas || !strokeRef.current.buf) return
      const w = st.workCanvas.width
      const h = st.workCanvas.height
      const buf = strokeRef.current.buf
      const r = Math.max(1, Math.min(st.brushSize / view.scale, Math.min(w, h) / 3))
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, r / 2)))
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const cx = a.x + (b.x - a.x) * t
        const cy = a.y + (b.y - a.y) * t
        const x0 = Math.max(0, Math.floor(cx - r))
        const x1 = Math.min(w - 1, Math.ceil(cx + r))
        const y0 = Math.max(0, Math.floor(cy - r))
        const y1 = Math.min(h - 1, Math.ceil(cy + r))
        const r2 = r * r
        for (let y = y0; y <= y1; y++) {
          const row = y * w
          for (let x = x0; x <= x1; x++) {
            const dx = x - cx
            const dy = y - cy
            if (dx * dx + dy * dy <= r2) buf[row + x] = erase ? 0 : 1
          }
        }
      }
      // estela en vivo: mismos círculos, mismo transform que la vista
      const ov = overlayRef.current
      if (ov) {
        const octx = ov.getContext('2d')
        if (octx) {
          octx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.x, dpr * view.y)
          octx.fillStyle = 'rgba(59, 130, 246, 0.32)'
          if (erase) octx.globalCompositeOperation = 'destination-out'
          for (let i = 0; i <= steps; i++) {
            const t = i / steps
            octx.beginPath()
            octx.arc(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, r, 0, Math.PI * 2)
            octx.fill()
          }
          if (erase) octx.globalCompositeOperation = 'source-over'
        }
      }
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = 0
          const s = usePaintStore.getState()
          if (s.workCanvas && strokeRef.current.buf) {
            s.applyMask(
              { width: s.workCanvas.width, height: s.workCanvas.height, data: strokeRef.current.buf },
              false,
            )
          }
        })
      }
    },
    [view, dpr],
  )

  /** Clic en modo IA/varita → segmentar (SPEC §7). */
  const handleClick = useCallback(async (img: Point) => {
    const st = usePaintStore.getState()
    if (!st.workCanvas) return
    const useAI = st.tool === 'ai'
    setBusy(true)
    try {
      if (useAI) {
        try {
          await loadModel((p) => usePaintStore.setState({ modelProgress: p }))
          usePaintStore.setState({ modelProgress: null })
        } catch {
          usePaintStore.setState({ modelProgress: null, modelState: 'failed' })
          toast.error('No se pudo cargar el modelo IA — se usará la varita')
        }
      }
      const { mask, source } = await segmentWall({
        workCanvas: st.workCanvas,
        point: img,
        tolerance: st.tolerance,
        useAI,
      })
      if (source === 'wand-fallback') {
        toast.info('La IA no respondió a tiempo — usé la varita', { duration: 3500 })
      }
      usePaintStore.getState().setMask(mask)
    } finally {
      setBusy(false)
    }
  }, [])

  /** Clic derecho / Alt en varita: quitar región contigua de la máscara. */
  const removeRegion = useCallback((img: Point) => {
    const st = usePaintStore.getState()
    if (!st.mask || !st.workCanvas) return
    const w = st.workCanvas.width
    const h = st.workCanvas.height
    const data = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      const v = st.mask.data[i] * 255
      const j = i * 4
      data[j] = v
      data[j + 1] = v
      data[j + 2] = v
      data[j + 3] = 255
    }
    const region = floodFill(data, w, h, img, 0)
    const next = st.mask.data.slice()
    for (let i = 0; i < region.data.length; i++) {
      if (region.data[i]) next[i] = 0
    }
    st.setMask({ width: w, height: h, data: next })
  }, [])

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()]
      gestureRef.current = {
        mode: 'pinch',
        startDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        startView: view,
        startMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      }
      clickRef.current = null
      strokeRef.current = { buf: null, last: null }
      return
    }

    const img = toImagePoint(e.clientX, e.clientY)
    if (e.button === 2 && img) {
      // quitar región (varita/IA) — Alt+clic o clic derecho
      if (usePaintStore.getState().tool === 'brush' || usePaintStore.getState().tool === 'eraser') return
      removeRegion(img)
      return
    }
    if (e.button === 1 || spaceRef.current) {
      gestureRef.current = { mode: 'pan', startView: view, startMid: { x: e.clientX, y: e.clientY } }
      return
    }
    if (!img) return

    const tool = usePaintStore.getState().tool
    if (tool === 'brush' || tool === 'eraser') {
      const st = usePaintStore.getState()
      if (!st.workCanvas) return
      let mask = st.mask
      if (!mask) {
        mask = {
          width: st.workCanvas.width,
          height: st.workCanvas.height,
          data: new Uint8Array(st.workCanvas.width * st.workCanvas.height),
        }
        st.applyMask(mask, true)
      }
      strokeRef.current = { buf: mask.data.slice(), last: img }
      paintSegment(img, img, tool === 'eraser')
    } else {
      clickRef.current = { start: { x: e.clientX, y: e.clientY }, img, moved: false }
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current
    if (g.mode === 'pinch') {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const pts = [...pointersRef.current.values()]
      if (pts.length === 2 && g.startDist && g.startView && g.startMid) {
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        if (dist > 0) {
          const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
          const st = usePaintStore.getState()
          if (st.workCanvas) {
            const fit = fitFor(st.workCanvas.width, st.workCanvas.height)
            setView(() => {
              const ns = Math.min(Math.max(g.startView!.scale * (dist / g.startDist!), fit * 0.5), fit * 4)
              const k = ns / g.startView!.scale
              return {
                scale: ns,
                x: g.startView!.x + (g.startMid!.x - g.startView!.x) * (1 - k) + (mid.x - g.startMid!.x),
                y: g.startView!.y + (g.startMid!.y - g.startView!.y) * (1 - k) + (mid.y - g.startMid!.y),
              }
            })
          }
        }
      }
      return
    }
    if (g.mode === 'pan') {
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return
      const dx = e.clientX - g.startMid!.x
      const dy = e.clientY - g.startMid!.y
      setView((v) => ({ ...v, x: g.startView!.x + dx, y: g.startView!.y + dy }))
      return
    }
    // anillo del cursor (pincel/borrador): tamaño = grosor real en pantalla
    const ring = cursorRef.current
    if (ring) {
      const stNow = usePaintStore.getState()
      const ringTool = stNow.tool === 'brush' || stNow.tool === 'eraser'
      if (ringTool && !spaceRef.current) {
        const rect = canvasRef.current?.getBoundingClientRect()
        if (rect) {
          const bs = stNow.brushSize
          const isEr = stNow.tool === 'eraser'
          ring.style.display = 'block'
          ring.style.width = `${bs}px`
          ring.style.height = `${bs}px`
          ring.style.left = `${e.clientX - rect.left - bs / 2}px`
          ring.style.top = `${e.clientY - rect.top - bs / 2}px`
          ring.style.borderColor = isEr ? '#f43f5e' : '#3b82f6'
          ring.style.backgroundColor = isEr ? 'rgba(244, 63, 94, 0.12)' : 'rgba(59, 130, 246, 0.12)'
        }
      } else {
        ring.style.display = 'none'
      }
    }
    const img = toImagePoint(e.clientX, e.clientY)
    if (!img) return
    if (strokeRef.current.buf && strokeRef.current.last) {
      const st = usePaintStore.getState()
      paintSegment(strokeRef.current.last, img, st.tool === 'eraser')
      strokeRef.current.last = img
      return
    }
    if (clickRef.current && !clickRef.current.moved) {
      const dx = e.clientX - clickRef.current.start.x
      const dy = e.clientY - clickRef.current.start.y
      if (Math.hypot(dx, dy) > 4) clickRef.current.moved = true
    }
  }

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId)
    const g = gestureRef.current
    if (g.mode === 'pinch' || g.mode === 'pan') {
      if (pointersRef.current.size === 0) gestureRef.current = { mode: 'none' }
      if (g.mode === 'pinch' && pointersRef.current.size === 1) {
        gestureRef.current = { mode: 'none' } // MVP: termina el gesto con 2 dedos
      }
      return
    }
    if (strokeRef.current.buf) {
      const st = usePaintStore.getState()
      const buf = strokeRef.current.buf
      strokeRef.current = { buf: null, last: null }
      if (st.workCanvas) {
        st.applyMask({ width: st.workCanvas.width, height: st.workCanvas.height, data: buf }, true)
        rebuildOverlay() // sincroniza la estela con la máscara final (coalescido con el efecto)
      }
      return
    }
    if (clickRef.current) {
      if (!clickRef.current.moved && e.button === 0) {
        const img = clickRef.current.img
        clickRef.current = null
        void handleClick(img)
      } else {
        clickRef.current = null
      }
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative h-[55vh] min-h-[360px] w-full overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100 lg:h-[calc(100vh-8.5rem)]"
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-crosshair touch-none select-none"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          if (cursorRef.current) cursorRef.current.style.display = 'none'
        }}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Lienzo con la foto. Clic para segmentar la pared, rueda o pellizco para zoom, espacio + arrastre para mover."
      />
      {/* estela de la máscara (pincel/borrador) */}
      <canvas
        ref={overlayRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />
      {/* anillo del cursor con el grosor real */}
      <div
        id="pw-cursor-ring"
        ref={cursorRef}
        aria-hidden
        className="pointer-events-none absolute z-10 rounded-full border-2"
        style={{ display: 'none' }}
      />
      {busy && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-medium shadow-sm">
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            Segmentando…
          </div>
        </div>
      )}
      {!workCanvas && (
        <div className="absolute inset-0 animate-pulse bg-neutral-200/60" aria-hidden />
      )}
    </div>
  )
}