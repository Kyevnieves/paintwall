import { useEffect } from 'react'
import { Download, ImagePlus, PaintRoller, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { usePaintStore } from '@/stores/usePaintStore'
import { exportPng, triggerDownload } from '@/lib/export'
import DropZone from '@/components/DropZone'
import CanvasStage from '@/components/CanvasStage'
import ColorPanel from '@/components/ColorPanel'
import Toolbar from '@/components/Toolbar'

export default function App() {
  const hasImage = usePaintStore((s) => s.workCanvas !== null)
  const fileName = usePaintStore((s) => s.fileName)
  const reset = usePaintStore((s) => s.reset)
  const undo = usePaintStore((s) => s.undo)
  const hasMask = usePaintStore((s) => s.mask !== null)
  const hasPainted = usePaintStore((s) => s.paintedNative !== null)
  const modelState = usePaintStore((s) => s.modelState)

  // Ctrl/Cmd+Z → deshacer (RF-07)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo])

  const handleDownload = async () => {
    const st = usePaintStore.getState()
    if (!st.original || (!st.feathered && !st.paintedNative)) {
      toast.error('Primero pintá la pared')
      return
    }
    try {
      const { blob, downscaled } = await exportPng({
        base: st.paintedNative ?? st.original,
        feathered: st.feathered ?? undefined,
        color: st.color,
        mode: st.blendMode,
        opacity: st.opacity,
      })
      triggerDownload(blob, `paintwall-${Date.now()}.png`)
      toast.success(
        downscaled
          ? 'PNG listo (exportado a 4096 px — límite móvil)'
          : 'PNG listo a resolución original',
      )
    } catch (err) {
      toast.error('No se pudo exportar la imagen')
      console.error(err)
    }
  }

  const statusText =
    modelState === 'loading'
      ? 'Descargando el modelo de inteligencia artificial'
      : modelState === 'ready'
        ? 'Modelo de inteligencia artificial listo'
        : modelState === 'failed'
          ? 'El modelo de inteligencia artificial no está disponible, se usa la varita'
          : ''

  return (
    <div className="flex min-h-svh flex-col bg-neutral-50 text-neutral-900">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <PaintRoller className="size-5" aria-hidden />
          <h1 className="text-base font-semibold tracking-tight">PaintWall</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-xs text-neutral-500 sm:flex">
            <ShieldCheck className="size-4" aria-hidden />
            Tu foto no sale de tu dispositivo
          </span>
          {hasImage && (
            <Button type="button" variant="outline" size="sm" onClick={reset}>
              <ImagePlus className="size-4" aria-hidden />
              Nueva foto
            </Button>
          )}
        </div>
      </header>

      <div aria-live="polite" className="sr-only">
        {statusText}
      </div>

      {hasImage && fileName ? (
        <main className="grid flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <CanvasStage />
          <aside className="flex flex-col gap-4">
            <ColorPanel />
            <Toolbar />
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={!hasMask && !hasPainted}
              onClick={() => void handleDownload()}
            >
              <Download className="size-4" aria-hidden />
              Descargar PNG
            </Button>
            <p className="-mt-2 text-center text-xs text-neutral-400">
              Export a resolución original (máx 4096 px en móvil)
            </p>
          </aside>
        </main>
      ) : (
        <main className="flex flex-1 items-center justify-center p-6">
          <DropZone />
        </main>
      )}
    </div>
  )
}