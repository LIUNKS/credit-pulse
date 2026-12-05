import type { ResultadoModelo } from '../api/tipos'
import { SUPUESTOS } from '../supuestos'

/** Cascada económica de una campaña de `contactos` reales (top.total de la API, = k_eff, no la capacidad pedida) (ver "¿De dónde salen estos números?"). */
export function aplicarSupuestos(r: ResultadoModelo, contactos: number, over: Partial<typeof SUPUESTOS> = {}) {
  const s = { ...SUPUESTOS, ...over }
  const montoColocado = r.soles_en_juego * s.tasaConversion
  const ingreso = montoColocado * s.margenNeto
  const costo = contactos * s.costoPorContacto
  return {
    clientes: r.desembolsos_esperados,
    creditosGanados: Math.round(r.desembolsos_esperados * s.tasaConversion),
    montoColocado, ingreso, costo, neto: ingreso - costo,
  }
}
