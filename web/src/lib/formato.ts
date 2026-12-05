const vacio = (x: number | null | undefined): x is null | undefined => x == null || Number.isNaN(x)

const fmtSoles = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 })
const fmtNum = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 })

/** Fracción -> "29.1%" */
export const pct = (x: number | null): string => (vacio(x) ? '—' : `${(x * 100).toFixed(1)}%`)

/** Monto -> "S/ 8,500" (separador de miles con coma, fijo para no depender del ICU) */
export const soles = (x: number | null): string =>
  vacio(x) ? '—' : `S/ ${fmtSoles.format(Math.round(x)).replace(/[.\s ]/g, ',')}`

export const num = (x: number | null): string =>
  vacio(x) ? '—' : fmtNum.format(x)
