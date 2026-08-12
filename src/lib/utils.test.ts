import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('fusiona clases y resuelve conflictos de tailwind-merge', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4')
    expect(cn('bg-red-500', undefined, false, 'text-white')).toBe('bg-red-500 text-white')
  })
})
