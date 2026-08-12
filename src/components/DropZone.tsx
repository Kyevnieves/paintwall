import { useCallback, useRef, useState } from 'react'
import { ImagePlus, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { usePaintStore } from '@/stores/usePaintStore'

export default function DropZone() {
  const setImage = usePaintStore((s) => s.setImage)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback(
    async (file?: File | null) => {
      if (!file) return
      const err = await setImage(file)
      if (err) toast.error(err)
      // éxito: App cambia al estado 2 automáticamente
    },
    [setImage],
  )

  return (
    <div className="w-full max-w-xl">
      <div
        role="button"
        tabIndex={0}
        aria-label="Subir foto de la habitación: arrastrá y soltá, o presioná para elegir archivo"
        className={`flex cursor-pointer flex-col items-center gap-4 rounded-2xl border-2 border-dashed bg-white p-10 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 ${
          dragging ? 'border-neutral-900 bg-neutral-50' : 'border-neutral-300 hover:border-neutral-400'
        }`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void handleFile(e.dataTransfer.files?.[0])
        }}
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-neutral-100 text-neutral-900">
          <ImagePlus className="size-7" aria-hidden />
        </span>
        <div>
          <p className="text-lg font-semibold tracking-tight">Arrastrá tu foto o hacé clic</p>
          <p className="mt-1 text-sm text-neutral-500">JPG o PNG · hasta 25 MB</p>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-neutral-500">
          <ShieldCheck className="size-4" aria-hidden />
          Tu foto no sale de tu dispositivo
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}