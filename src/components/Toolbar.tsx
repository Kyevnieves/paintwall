import { Brush, Crosshair, Eraser, Eye, EyeOff, RefreshCw, Undo2, WandSparkles } from 'lucide-react'
import { usePaintStore } from '@/stores/usePaintStore'
import { loadModel } from '@/lib/segmentation/segmenter'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import type { Tool } from '@/types'

const TOOLS: { id: Tool; label: string; icon: typeof Crosshair }[] = [
  { id: 'ai', label: 'IA', icon: Crosshair },
  { id: 'wand', label: 'Varita', icon: WandSparkles },
  { id: 'brush', label: 'Pincel', icon: Brush },
  { id: 'eraser', label: 'Borrador', icon: Eraser },
]

export default function Toolbar() {
  const tool = usePaintStore((s) => s.tool)
  const setTool = usePaintStore((s) => s.setTool)
  const tolerance = usePaintStore((s) => s.tolerance)
  const setTolerance = usePaintStore((s) => s.setTolerance)
  const brushSize = usePaintStore((s) => s.brushSize)
  const setBrushSize = usePaintStore((s) => s.setBrushSize)
  const canUndo = usePaintStore((s) => s.undoStack.length > 0 || s.commitUndoStack.length > 0)
  const undo = usePaintStore((s) => s.undo)
  const showBefore = usePaintStore((s) => s.showBefore)
  const setShowBefore = usePaintStore((s) => s.setShowBefore)
  const modelState = usePaintStore((s) => s.modelState)
  const modelProgress = usePaintStore((s) => s.modelProgress)

  const retryModel = async () => {
    try {
      await loadModel((p) => usePaintStore.setState({ modelProgress: p }))
      usePaintStore.setState({ modelProgress: null })
    } catch {
      usePaintStore.setState({ modelProgress: null, modelState: 'failed' })
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex items-center gap-2" role="toolbar" aria-label="Herramientas">
        {TOOLS.map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            type="button"
            variant={tool === id ? 'default' : 'outline'}
            size="icon"
            className="size-10"
            aria-label={label}
            aria-pressed={tool === id}
            title={label}
            onClick={() => setTool(id)}
          >
            <Icon className="size-4" aria-hidden />
          </Button>
        ))}
        <div className="flex-1" />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10"
          aria-label="Antes / después (mantener pulsado)"
          aria-pressed={showBefore}
          title="Ver antes (mantener)"
          onPointerDown={() => setShowBefore(true)}
          onPointerUp={() => setShowBefore(false)}
          onPointerLeave={() => setShowBefore(false)}
        >
          {showBefore ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10"
          aria-label="Deshacer (Ctrl+Z)"
          title="Deshacer (Ctrl+Z)"
          disabled={!canUndo}
          onClick={undo}
        >
          <Undo2 className="size-4" aria-hidden />
        </Button>
      </div>

      {tool === 'wand' && (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="pw-tolerance" className="text-xs text-neutral-500">
              Tolerancia
            </label>
            <span className="text-xs tabular-nums text-neutral-700">{tolerance}</span>
          </div>
          <Slider
            id="pw-tolerance"
            min={0}
            max={100}
            step={1}
            value={[tolerance]}
            onValueChange={([v]) => setTolerance(v ?? 0)}
            aria-label="Tolerancia de la varita mágica"
          />
        </div>
      )}

      {(tool === 'brush' || tool === 'eraser') && (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="pw-brush-size" className="text-xs text-neutral-500">
              Grosor del pincel
            </label>
            <span className="text-xs tabular-nums text-neutral-700">{brushSize} px</span>
          </div>
          <Slider
            id="pw-brush-size"
            min={4}
            max={80}
            step={1}
            value={[brushSize]}
            onValueChange={([v]) => setBrushSize(v ?? 24)}
            aria-label="Grosor del pincel"
          />
        </div>
      )}

      {modelState === 'loading' && (
        <div aria-live="polite" className="flex flex-col gap-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full rounded-full bg-neutral-900 transition-[width]"
              style={{
                width:
                  modelProgress === null
                    ? '100%'
                    : `${Math.max(2, Math.round(modelProgress * 100))}%`,
                opacity: modelProgress === null ? 0.4 : 1,
              }}
            />
          </div>
          <p className="text-xs text-neutral-500">
            Descargando el modelo IA… (~105–120 MB la 1ª vez)
          </p>
        </div>
      )}
      {modelState === 'failed' && (
        <div className="flex items-center justify-between gap-2 text-xs text-neutral-600">
          <p>El modelo IA no cargó. La varita sigue funcionando.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void retryModel()}>
            <RefreshCw className="size-3.5" aria-hidden />
            Reintentar
          </Button>
        </div>
      )}
    </div>
  )
}