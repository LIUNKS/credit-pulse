import type { Motivo } from '../../api/tipos'

export const MOTIVOS: { v: Motivo; t: string }[] = [
  { v: 'RETENCION_URGENTE', t: 'Retención urgente' },
  { v: 'COMPRA_DEUDA_EXTERNA', t: 'Compra de deuda externa' },
  { v: 'CONSOLIDACION_TARJETA', t: 'Consolidación de tarjeta' },
  { v: 'RENOVACION', t: 'Renovación' },
]

export interface SupuestosUI { tasaConversion: number; costoPorContacto: number; margenNeto: number }

interface Props {
  capacidad: number
  onCapacidad: (n: number) => void
  motivo: Motivo | null
  onMotivo: (m: Motivo | null) => void
  supuestos: SupuestosUI
  onSupuestos: (s: SupuestosUI) => void
}

const campo = 'h-10 w-full rounded-md border border-plugin-input bg-white px-2.5 text-sm text-plugin-texto'
const ayuda = 'text-[11px] leading-snug text-plugin-suave'
const etq = 'text-[13px] font-medium text-plugin-suave'

export function Controles({ capacidad, onCapacidad, motivo, onMotivo, supuestos, onSupuestos }: Props) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5 rounded-xl border border-plugin-borde bg-plugin-panel px-5 py-4">
      <div className="min-w-0 sm:col-span-2">
        <label htmlFor="cap" className={`flex justify-between ${etq}`}>
          Capacidad de contacto
          <b className="font-mono font-bold text-plugin-texto">{capacidad.toLocaleString('en-US')} contactos</b>
        </label>
        <input id="cap" type="range" min={1000} max={20000} step={500} value={capacidad}
          onChange={(e) => onCapacidad(Number(e.target.value))} className="h-7 w-full accent-plugin-acento" />
        <div className="flex justify-between font-mono text-[11px] text-plugin-suave"><span>1,000</span><span>20,000</span></div>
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
