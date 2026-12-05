import { describe, expect, it } from 'vitest'
import { aplicarSupuestos } from './campana'

describe('campana', () => {
  it('aplica supuestos', () => {
    expect(aplicarSupuestos({ modelo: 'v9', desembolsos_esperados: 1000, soles_en_juego: 5_000_000 }, 5000))
      .toEqual({ creditos: 300, soles: 1_500_000, costo: 12_500, neto: 77_500 })
  })
  it('acepta overrides', () => {
    expect(aplicarSupuestos({ modelo: 'v9', desembolsos_esperados: 1000, soles_en_juego: 5_000_000 }, 5000, { tasaConversion: 0.5 }))
      .toEqual({ creditos: 500, soles: 2_500_000, costo: 12_500, neto: 137_500 })
  })
})
