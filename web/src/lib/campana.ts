import type { ResultadoModelo } from '../api/tipos'
import { SUPUESTOS } from '../supuestos'

export function aplicarSupuestos(r: ResultadoModelo, capacidad: number) {
  const creditos = r.desembolsos_esperados * SUPUESTOS.tasaConversion
  const soles = r.soles_en_juego * SUPUESTOS.tasaConversion
  const costo = capacidad * SUPUESTOS.costoPorContacto
  return { creditos, soles, costo, neto: soles * SUPUESTOS.margenNeto - costo }
}
