import { describe, expect, it } from 'vitest'
import { num, pct, soles } from './formato'

describe('formato', () => {
  it('formatea y maneja vacíos', () => {
    expect(pct(0.2914)).toBe('29.1%')
    expect(soles(8500)).toBe('S/ 8,500')
    expect(pct(null)).toBe('—')
    expect(num(NaN)).toBe('—')
  })
})
