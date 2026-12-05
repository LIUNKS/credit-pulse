import { describe, expect, it } from 'vitest'
import { aplicarSupuestos } from './campana'

const r = { modelo: 'v9' as const, desembolsos_esperados: 1000, soles_en_juego: 5_000_000 }

describe('campana', () => {
  it('aplica supuestos', () => {
    expect(aplicarSupuestos(r, 5000))
      .toEqual({ clientes: 1000, creditosGanados: 300, montoColocado: 1_500_000, ingreso: 90_000, costo: 12_500, neto: 77_500 })
  })
  it('acepta overrides', () => {
    expect(aplicarSupuestos(r, 5000, { tasaConversion: 0.5, margenNeto: 0.1 }))
      .toEqual({ clientes: 1000, creditosGanados: 500, montoColocado: 2_500_000, ingreso: 250_000, costo: 12_500, neto: 237_500 })
  })
  it('el costo usa los contactos efectivos, no la capacidad pedida', () => {
    // capacidad 68248 pero solo 37254 clientes disponibles (k_eff)
    expect(aplicarSupuestos(r, 37254).costo).toBe(37254 * 2.5)
  })
  it('creditosGanados es un conteo entero', () => {
    const a = aplicarSupuestos({ ...r, desembolsos_esperados: 2820.4 }, 5000)
    expect(a.creditosGanados).toBe(846) // 846.12
    expect(Number.isInteger(a.creditosGanados)).toBe(true)
    expect(a.clientes).toBe(2820.4)
  })
})
