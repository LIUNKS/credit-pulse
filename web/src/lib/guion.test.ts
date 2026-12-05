import { describe, expect, it } from 'vitest'
import { generarGuion } from './guion'
import type { Motivo } from '../api/tipos'

const motivos: Motivo[] = ['RETENCION_URGENTE', 'COMPRA_DEUDA_EXTERNA', 'CONSOLIDACION_TARJETA', 'RENOVACION']
const base = { tasa: 0.29, monto: 8500, cuota: 420, plazo: 24 }

describe('guion', () => {
  it('incluye tasa y monto, whatsapp corto, motivos distintos', () => {
    for (const canal of ['llamada', 'whatsapp'] as const) {
      const ts = motivos.map((motivo) => generarGuion({ motivo, canal, ...base }))
      for (const t of ts) {
        expect(t).toContain('29.0%')
        expect(t).toContain('S/ 8,500')
        expect(t).toContain('S/ 420')
        expect(t).toContain('24')
        if (canal === 'whatsapp') expect(t.length).toBeLessThanOrEqual(600)
      }
      expect(new Set(ts).size).toBe(4)
    }
  })
})
