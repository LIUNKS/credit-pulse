import type { ResultadoModelo } from '../api/tipos'
import { SUPUESTOS } from '../supuestos'

export function aplicarSupuestos(r: ResultadoModelo, capacidad: number, over: Partial<typeof SUPUESTOS> = {}) {
  const s = { ...SUPUESTOS, ...over }
  const creditos = r.desembolsos_esperados * s.tasaConversion
  const soles = r.soles_en_juego * s.tasaConversion
  const costo = capacidad * s.costoPorContacto
  return { creditos, soles, costo, neto: soles * s.margenNeto - costo }
}
