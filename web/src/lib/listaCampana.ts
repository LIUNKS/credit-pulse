import type { Motivo, Nivel } from '../api/tipos'

export interface FilaLista { id: string; prob: number; nivel: Nivel; motivo: Motivo; monto: number }
export type RangoMonto = 'todos' | 'bajo' | 'medio' | 'alto'
export type Orden = 'prob' | 'monto'

export const NIVELES: Nivel[] = ['CRITICO', 'ALTO', 'MEDIO', 'BAJO']
export const RANGOS: { v: RangoMonto; t: string }[] = [
  { v: 'todos', t: 'Todos' }, { v: 'bajo', t: '< S/ 5,000' }, { v: 'medio', t: 'S/ 5,000–20,000' }, { v: 'alto', t: '> S/ 20,000' },
]

/** CSV de /api/campana.csv: ID_REGISTRO,p_v9,nivel,motivo,ticket_estimado (sin comillas). */
export function parseCsv(texto: string): FilaLista[] {
  const filas: FilaLista[] = []
  for (const linea of texto.split(/\r?\n/).slice(1)) {
    if (!linea.trim()) continue
    const [id, p, nivel, motivo, monto] = linea.split(',')
    filas.push({ id, prob: Number(p), nivel: nivel as Nivel, motivo: motivo as Motivo, monto: Number(monto) })
  }
  return filas
}

export function resumirNiveles(filas: FilaLista[]): Record<Nivel, number> {
  const r: Record<Nivel, number> = { CRITICO: 0, ALTO: 0, MEDIO: 0, BAJO: 0 }
  for (const f of filas) if (f.nivel in r) r[f.nivel]++
  return r
}

const enRango = (m: number, r: RangoMonto) =>
  r === 'todos' || (r === 'bajo' ? m < 5000 : r === 'medio' ? m >= 5000 && m <= 20000 : m > 20000)

/** `niveles` vacío = todos. */
export function filtrarOrdenar(filas: FilaLista[], niveles: Nivel[], rango: RangoMonto, orden: Orden): FilaLista[] {
  const out = filas.filter((f) => (niveles.length === 0 || niveles.includes(f.nivel)) && enRango(f.monto, rango))
  return out.sort(orden === 'monto' ? (a, b) => b.monto - a.monto || b.prob - a.prob : (a, b) => b.prob - a.prob)
}
