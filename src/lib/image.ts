/**
 * Carga y preparación de imágenes — SPEC §6.1 paso 1, RF-02.
 * - Validación: JPG/PNG, máx 25 MB.
 * - EXIF: `createImageBitmap({ imageOrientation: 'from-image' })` (Chrome/FF/Safari ≥16.4).
 *   Fallback Ruta B: decodificar vía <img> + rotación manual por orientación EXIF (exifr).
 * - Downscale a resolución de trabajo ≤ 2048 px (SPEC §7.3).
 */
import exifr from 'exifr'

const MAX_WORK = 2048

/** Tabla EXIF estándar (orientaciones 1..8) → rotación + espejo */
function rotationFor(orientation: number): { degrees: 0 | 90 | 180 | 270; flipX?: boolean; flipY?: boolean } {
  switch (orientation) {
    case 2: return { degrees: 0, flipX: true }
    case 3: return { degrees: 180 }
    case 4: return { degrees: 0, flipY: true }
    case 5: return { degrees: 90, flipX: true }
    case 6: return { degrees: 90 }
    case 7: return { degrees: 90, flipY: true }
    case 8: return { degrees: 270 }
    default: return { degrees: 0 }
  }
}

export function validateFile(file: File): string | null {
  if (!['image/jpeg', 'image/png'].includes(file.type)) return 'Solo se aceptan JPG o PNG.'
  if (file.size > 25 * 1024 * 1024) return 'La imagen supera el máximo de 25 MB.'
  return null
}

export async function loadBitmap(file: File): Promise<ImageBitmap> {
  // Ruta A: el navegador aplica la orientación EXIF automáticamente
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      // createImageBitmap con opciones no lanza al ignorarlas (Safari <16.4):
      // verificar el resultado con exifr y rotar manualmente si hace falta
      const orientation = await exifr.orientation(file).catch(() => null)
      if (!orientation || orientation === 1) return bmp
      bmp.close()
      return decodeAndRotate(file, orientation)
    } catch {
      /* seguir a Ruta B */
    }
  }
  const orientation = (await exifr.orientation(file).catch(() => null)) ?? 1
  return decodeAndRotate(file, orientation)
}

/** Ruta B: <img> + canvas + rotación manual según orientación EXIF (1..8) */
async function decodeAndRotate(file: File, orientation: number): Promise<ImageBitmap> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (orientation === 1) return await createImageBitmap(img)
    const { degrees, flipX, flipY } = rotationFor(orientation)
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d')!
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((degrees * Math.PI) / 180)
    if (flipX) ctx.scale(-1, 1)
    if (flipY) ctx.scale(1, -1)
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
    return await createImageBitmap(canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Downscale a ≤ maxSide px manteniendo proporción; devuelve canvas de trabajo. */
export function toWorkCanvas(
  bitmap: ImageBitmap,
  maxSide = MAX_WORK,
): { canvas: HTMLCanvasElement; scale: number } {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(
    bitmap,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  return { canvas, scale }
}

/** Conversión Uint8Array (0|1) → ImageData RGBA (reuso para máscaras). */
export function maskToImageData(width: number, height: number, data: Uint8Array): ImageData {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const v = data[i] > 0 ? 255 : 0
    const j = i * 4
    rgba[j] = v
    rgba[j + 1] = v
    rgba[j + 2] = v
    rgba[j + 3] = 255
  }
  return new ImageData(rgba, width, height)
}