import type { Contraoferta } from '../api/tipos'
import { SUPUESTOS } from '../supuestos'

export const teaAMensual = (tea: number): number => Math.pow(1 + tea, 1 / 12) - 1

/** Cuota mensual, amortización francesa. Tasa 0 -> monto/plazo; plazo <= 0 -> 0. */
export function cuota(monto: number, tea: number, plazo: number): number {
  if (!(plazo > 0) || !(monto > 0)) return 0
  const i = teaAMensual(tea)
  if (!(i > 0)) return monto / plazo
  return (monto * i) / (1 - Math.pow(1 + i, -plazo))
}

export function simular(c: Contraoferta, tasa: number, monto: number) {
  const q = cuota(monto, tasa, c.plazo_meses)
  const interesesTotales = Math.max(0, q * c.plazo_meses - monto)
  const costoFondeo = Math.max(0, cuota(monto, SUPUESTOS.costoFondeoTea, c.plazo_meses) * c.plazo_meses - monto)
  return {
    cuota: q,
    interesesTotales,
    costoFondeo,
    margen: interesesTotales - costoFondeo,
    rentable: tasa >= c.tasa_rentable_min,
  }
}
