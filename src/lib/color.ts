import type { BlendMode } from '@/types'

/** Paleta de 12 tonos pintura — SPEC §9.1 */
export const PALETTE: { name: string; hex: string }[] = [
  { name: 'Blanco', hex: '#f4f1ea' },
  { name: 'Alabastro', hex: '#e8e2d5' },
  { name: 'Arena', hex: '#d8c9a3' },
  { name: 'Terracota', hex: '#c4643f' },
  { name: 'Salmón', hex: '#e08e7b' },
  { name: 'Mostaza', hex: '#d9a83f' },
  { name: 'Verde salvia', hex: '#93a186' },
  { name: 'Petróleo', hex: '#2e6b6e' },
  { name: 'Azul acero', hex: '#7c8da6' },
  { name: 'Gris perla', hex: '#b7b4ad' },
  { name: 'Grafito', hex: '#4a4a45' },
  { name: 'Negro', hex: '#1c1c1a' },
]

export const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: 'hue', label: 'Hue — realista (default)' },
  { value: 'multiply', label: 'Multiply — tonos profundos' },
  { value: 'soft-light', label: 'Soft light — lavado sutil' },
  { value: 'color', label: 'Color — recoloreado' },
  { value: 'screen', label: 'Screen — pasteles' },
  { value: 'overlay', label: 'Overlay — contraste' },
]

/** Valida y normaliza HEX (#rgb o #rrggbb). Devuelve null si es inválido. */
export function validateHex(raw: string): string | null {
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(raw.trim())
  if (!match) return null
  let hex = match[1]
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('')
  return `#${hex.toLowerCase()}`
}