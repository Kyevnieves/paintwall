import { useState } from 'react'
import { usePaintStore } from '@/stores/usePaintStore'
import { PALETTE, validateHex } from '@/lib/color'
import { BLEND_MODES } from '@/types'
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

  const [hex, setHex] = useState(color)
  const [hexError, setHexError] = useState(false)

  const commitHex = () => {
    const normalized = validateHex(hex)
    if (!normalized) {
      setHexError(true)
      return
    }
    setHexError(false)
    setColor(normalized)
    setHex(normalized)
  }

  return (
    <div className="flex flex-col gap-5 rounded-xl border border-neutral-200 bg-white p-4">
      {/* Color */}
      <section aria-labelledby="pw-color-title">
        <h2 id="pw-color-title" className="mb-2 text-sm font-semibold">
          Color
        </h2>
        <div className="grid grid-cols-6 gap-2" role="group" aria-label="Paleta de colores">
          {PALETTE.map((c) => {
            const selected = color.toLowerCase() === c.hex
            return (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                aria-label={`${c.name} (${c.hex})`}
                aria-pressed={selected}
                onClick={() => setColor(c.hex)}
                className={`aspect-square rounded-full border transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 ${
                  selected ? 'border-neutral-900 ring-2 ring-neutral-900 ring-offset-2' : 'border-neutral-200'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            )
          })}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <label
            htmlFor="pw-native-color"
            className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-md border border-neutral-200"
            title="Selector nativo"
          >
            <input
              id="pw-native-color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="absolute -inset-2 size-14 cursor-pointer"
              aria-label="Elegir color con el selector nativo"
            />
          </label>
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
              onChange={(e) => {
                setHex(e.target.value)
                if (hexError) setHexError(false)
              }}
              onBlur={commitHex}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitHex()
              }}
              aria-invalid={hexError}
              aria-describedby={hexError ? 'pw-hex-error' : undefined}
              className={`w-full rounded-md border bg-white px-2 py-1.5 font-mono text-sm uppercase focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 ${
                hexError ? 'border-red-500' : 'border-neutral-200'
              }`}
              placeholder="#c4643f"
            />
            {hexError && (
              <p id="pw-hex-error" className="mt-1 text-xs text-red-600" role="alert">
                Hex inválido: usá #RGB o #RRGGBB
              </p>
            )}
          </div>
        </div>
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