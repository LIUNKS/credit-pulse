import type { Motivo } from '../../api/tipos'
import { num } from '../../lib/formato'

export const MOTIVOS: { v: Motivo; t: string }[] = [
  { v: 'RETENCION_URGENTE', t: 'Retención urgente' },
  { v: 'COMPRA_DEUDA_EXTERNA', t: 'Compra de deuda externa' },
  { v: 'CONSOLIDACION_TARJETA', t: 'Consolidación de tarjeta' },
  { v: 'RENOVACION', t: 'Renovación' },
]

export interface SupuestosUI { tasaConversion: number; costoPorContacto: number; margenNeto: number }

interface Props {
  capacidad: number
  total: number
  minimo: number
  onCapacidad: (n: number) => void
  motivo: Motivo | null
  onMotivo: (m: Motivo | null) => void
  supuestos: SupuestosUI
  onSupuestos: (s: SupuestosUI) => void
  /** contactos reales cuando hay menos clientes que la capacidad pedida */
  limitadoA?: number | null
  /** llamadas necesarias para captar cada fracción de los créditos esperados; n = tamaño de la lista */
  captura?: { puntos: { fraccion: number; llamadas: number }[]; n: number } | null
}

const campo = 'h-10 w-full rounded-md border border-plugin-input bg-white px-2.5 text-sm text-plugin-texto'
const ayuda = 'text-[11px] leading-snug text-plugin-suave'
const etq = 'text-[13px] font-medium text-plugin-suave'

export function Controles({ capacidad, total, minimo, onCapacidad, motivo, onMotivo, supuestos, onSupuestos, limitadoA, captura }: Props) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 rounded-xl border border-plugin-borde bg-plugin-panel px-4 py-4 sm:gap-5 sm:px-5">
      <div className="min-w-0 sm:col-span-2">
        <label htmlFor="cap" className={`flex justify-between ${etq}`}>
          Capacidad de contacto
          <b className="font-mono font-bold text-plugin-texto">{capacidad.toLocaleString('en-US')} contactos</b>
        </label>
        <input id="cap" type="range" min={minimo} max={total} step={total >= 20000 ? 500 : Math.max(1, Math.round(total / 100))} value={capacidad}
          onChange={(e) => onCapacidad(Number(e.target.value))} className="h-7 w-full accent-plugin-acento" />
        <div className="flex items-center justify-between gap-3 font-mono text-[11px] text-plugin-suave">
          <span>{minimo.toLocaleString('en-US')}</span>
          <input type="number" aria-label="Capacidad exacta" min={1} max={total} value={capacidad}
            onChange={(e) => onCapacidad(Math.min(total, Math.max(1, Math.round(Number(e.target.value) || 1))))}
            className="h-8 w-28 rounded-md border border-plugin-input bg-white px-2 text-right text-xs text-plugin-texto" />
          <button type="button" onClick={() => onCapacidad(total)} disabled={capacidad === total}
            className="h-8 rounded-md border border-plugin-input px-3 text-xs font-semibold text-plugin-texto hover:bg-white disabled:opacity-50">
            Todos ({total.toLocaleString('en-US')})
          </button>
        </div>
        {captura && captura.puntos.length === 2 && (
          <div className="mt-3">
            <p className={ayuda}>¿Cuántas llamadas necesitas? Clic para usar:</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {captura.puntos.map((p) => {
                const activo = capacidad === Math.min(total, Math.max(minimo, p.llamadas))
                return (
                  <button key={p.fraccion} type="button" aria-pressed={activo}
                    onClick={() => onCapacidad(Math.min(total, Math.max(minimo, p.llamadas)))}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-plugin-acento ${activo ? 'border-plugin-acento bg-plugin-tinte' : 'border-plugin-borde bg-white hover:bg-plugin-tinte'}`}>
                    <span className="block text-xs text-plugin-suave">{p.fraccion === 0.5 ? 'La mitad' : `El ${Math.round(p.fraccion * 100)}%`} de los créditos</span>
                    <span className="block font-mono text-sm font-semibold text-plugin-texto">{num(p.llamadas)} llamadas</span>
                    <span className="block text-xs text-plugin-suave">{Math.round((p.llamadas / captura.n) * 100)}% de la cartera</span>
                  </button>
                )
              })}
            </div>
            <p className={`mt-1.5 ${ayuda}`}>Llamando primero a los de mayor probabilidad. Más allá del 80%, cada llamada rinde menos.</p>
          </div>
        )}
        {limitadoA != null && <p className={`mt-1 ${ayuda}`}>Solo hay {num(limitadoA)} clientes con este motivo: se contactan esos.</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="motivo" className={etq}>Motivo</label>
        <select id="motivo" className={campo} value={motivo ?? ''}
          onChange={(e) => onMotivo((e.target.value || null) as Motivo | null)}>
          <option value="">Todos los motivos</option>
          {MOTIVOS.map((m) => <option key={m.v} value={m.v}>{m.t}</option>)}
        </select>
      </div>
      <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="conv" className={etq}>Conversión (%)</label>
          <input id="conv" type="number" min={0} max={100} step={1} className={`${campo} font-mono`} aria-describedby="conv-ayuda"
            value={Math.round(supuestos.tasaConversion * 100)}
            onChange={(e) => onSupuestos({ ...supuestos, tasaConversion: Math.min(100, Math.max(0, Number(e.target.value))) / 100 })} />
          <p id="conv-ayuda" className={ayuda}>De los que sacarán crédito, % que lo toma con nosotros.</p>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="margen" className={etq}>Margen neto anual (%)</label>
          <input id="margen" type="number" min={0} max={100} step={0.5} className={`${campo} font-mono`} aria-describedby="margen-ayuda"
            value={Math.round(supuestos.margenNeto * 1000) / 10}
            onChange={(e) => onSupuestos({ ...supuestos, margenNeto: Math.min(100, Math.max(0, Number(e.target.value))) / 100 })} />
          <p id="margen-ayuda" className={ayuda}>Ganancia por sol colocado, tras fondeo y riesgo.</p>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="costo" className={etq}>Costo / contacto (S/)</label>
          <input id="costo" type="number" min={0} step={0.5} className={`${campo} font-mono`} aria-describedby="costo-ayuda"
            value={supuestos.costoPorContacto}
            onChange={(e) => onSupuestos({ ...supuestos, costoPorContacto: Math.max(0, Number(e.target.value)) })} />
          <p id="costo-ayuda" className={ayuda}>Lo que cuesta cada llamada o mensaje.</p>
        </div>
      </div>
    </div>
  )
}
