import { describe, expect, it } from 'vitest'
import { cuota, simular } from './finanzas'
import type { Contraoferta } from '../api/tipos'

const c: Contraoferta = { ticket_estimado: 8500, tasa_actual: 0.35, tasa_min: 0.2, tasa_max: 0.5, plazo_meses: 24, tasa_rentable_min: 0.25 }

describe('finanzas', () => {
  it('cuota', () => {
    expect(cuota(10000, 0.4, 24)).toBeCloseTo(580.6, 0)
    expect(cuota(1200, 0, 12)).toBe(100)
    expect(cuota(1000, 0.3, 0)).toBe(0)
  })
  it('simular', () => {
    const s = simular(c, 0.2, 8500)
    expect(s.rentable).toBe(false)
    expect(Object.values(s).every((v) => typeof v === 'boolean' || !Number.isNaN(v))).toBe(true)
    expect(simular(c, 0, 8500).cuota).toBeCloseTo(8500 / 24)
    expect(simular(c, 0.3, 8500).rentable).toBe(true)
    expect(simular({ ...c, plazo_meses: 0 }, 0.3, 8500).cuota).toBe(0)
  })
})
