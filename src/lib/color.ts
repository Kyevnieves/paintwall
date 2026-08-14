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

/** Convierte HEX (#rgb/#rrggbb) a RGB. Devuelve null si es inválido. */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const normalized = validateHex(hex)
  if (!normalized) return null
  const r = parseInt(normalized.slice(1, 3), 16)
  const g = parseInt(normalized.slice(3, 5), 16)
  const b = parseInt(normalized.slice(5, 7), 16)
  return { r, g, b }
}

/**
 * True si el color es neutro (blanco, negro o gris) — sin croma suficiente para
 * los modos hue/color de Canvas, que solo transfieren tono/saturación.
 * Criterio: diferencia RGB máx−mín < 24 (~9 %). Cubre los tonos de la paleta
 * (Blanco #f4f1ea, Negro #1c1c1a, Gris perla, Grafito) y cualquier #rrggbb que
 * el usuario escriba (#ffffff, #000000, grises).
 */
export function isAchromatic(hex: string): boolean {
  const rgb = hexToRgb(hex)
  if (!rgb) return false
  const { r, g, b } = rgb
  return Math.max(r, g, b) - Math.min(r, g, b) < 24
}