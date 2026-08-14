import { useState } from 'react'
import { PaintBucket } from 'lucide-react'
import { toast } from 'sonner'
import { usePaintStore } from '@/stores/usePaintStore'
import { isAchromatic, validateHex } from '@/lib/color'
import { BLEND_MODES } from '@/types'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export default function ColorPanel() {
  const color = usePaintStore((s) => s.color)
  const setColor = usePaintStore((s) => s.setColor)
  const blendMode = usePaintStore((s) => s.blendMode)
  const setBlendMode = usePaintStore((s) => s.setBlendMode)
  const opacity = usePaintStore((s) => s.opacity)
  const setOpacity = usePaintStore((s) => s.setOpacity)
  const hasSelection = usePaintStore((s) => s.feathered !== null)
  const commitPaint = usePaintStore((s) => s.commitPaint)

  const [hex, setHex] = useState(color)
  const [hexError, setHexError] = useState(false)

  const commitHex = (): boolean => {
    const normalized = validateHex(hex)
    if (!normalized) {
      setHexError(true)
      return false
    }
    setHexError(false)
    setColor(normalized)
    setHex(normalized)
    return true
  }

  const handlePaint = () => {
    if (!commitHex()) return // hex inválido → no pintar
    const ok = commitPaint()
    if (!ok) {
      toast.error('Seleccioná primero la zona a pintar (clic sobre la pared)')
      return
    }
    toast.success('Pintura aplicada')
  }

  return (
    <div className="flex flex-col gap-5 rounded-xl border border-neutral-200 bg-white p-4">
      {/* Color: solo hexadecimal + botón de acción */}
      <section aria-labelledby="pw-color-title">
        <h2 id="pw-color-title" className="mb-2 text-sm font-semibold">
          Color
        </h2>
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-9 shrink-0 rounded-md border border-neutral-200"
            style={{ backgroundColor: color }}
          />
          <div className="flex-1">
            <label htmlFor="pw-hex" className="sr-only">
              Color en hexadecimal
            </label>
            <input
              id="pw-hex"
              type="text"
              value={hex}
              maxLength={7}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => {
                setHex(e.target.value)
                if (hexError) setHexError(false)
              }}
              onBlur={commitHex}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitHex()
              }}
              aria-invalid={hexError}
              aria-describedby={hexError ? 'pw-hex-error' : 'pw-hex-hint'}
              className={`w-full rounded-md border bg-white px-2 py-1.5 font-mono text-sm uppercase focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 ${
                hexError ? 'border-red-500' : 'border-neutral-200'
              }`}
              placeholder="#c4643f"
            />
            {hexError ? (
              <p id="pw-hex-error" className="mt-1 text-xs text-red-600" role="alert">
                Hex inválido: usá #RGB o #RRGGBB
              </p>
            ) : (
              <p id="pw-hex-hint" className="mt-1 text-xs text-neutral-400">
                {isAchromatic(color)
                  ? 'Color neutro: se pinta de forma directa'
                  : 'Código hexadecimal (formato #RRGGBB)'}
              </p>
            )}
          </div>
        </div>
        <Button
          type="button"
          size="lg"
          className="mt-3 w-full"
          disabled={!hasSelection}
          title={hasSelection ? 'Aplicar el color a la zona seleccionada' : 'Seleccioná una zona con clic en la pared'}
          onClick={handlePaint}
        >
          <PaintBucket className="size-4" aria-hidden />
          Pintar
        </Button>
        {!hasSelection && (
          <p className="mt-2 text-center text-xs text-neutral-400">
            Seleccioná la pared con un clic y elegí el color
          </p>
        )}
      </section>

      {/* Mezcla */}
      <section aria-labelledby="pw-blend-title">
        <h2 id="pw-blend-title" className="mb-2 text-sm font-semibold">
          Mezcla
        </h2>
        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="pw-blend-mode" className="mb-1 block text-xs text-neutral-500">
              Modo de mezcla
            </label>
            <Select value={blendMode} onValueChange={(v) => setBlendMode(v as typeof blendMode)}>
              <SelectTrigger id="pw-blend-mode" className="w-full">
                <SelectValue placeholder="Modo" />
              </SelectTrigger>
              <SelectContent>
                {BLEND_MODES.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="pw-opacity" className="text-xs text-neutral-500">
                Opacidad
              </label>
              <span className="text-xs tabular-nums text-neutral-700">{Math.round(opacity * 100)} %</span>
            </div>
            <Slider
              id="pw-opacity"
              min={0}
              max={100}
              step={1}
              value={[Math.round(opacity * 100)]}
              onValueChange={([v]) => setOpacity((v ?? 0) / 100)}
              aria-label="Opacidad de la pintura"
            />
          </div>
        </div>
      </section>
    </div>
  )
}
