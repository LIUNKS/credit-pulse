import type { Motivo } from '../../api/tipos'

export const MOTIVOS: { v: Motivo; t: string }[] = [
  { v: 'RETENCION_URGENTE', t: 'Retención urgente' },
  { v: 'COMPRA_DEUDA_EXTERNA', t: 'Compra de deuda externa' },
  { v: 'CONSOLIDACION_TARJETA', t: 'Consolidación de tarjeta' },
  { v: 'RENOVACION', t: 'Renovación' },
]

export interface SupuestosUI { tasaConversion: number; costoPorContacto: number }

interface Props {
  capacidad: number
  onCapacidad: (n: number) => void
  motivo: Motivo | null
  onMotivo: (m: Motivo | null) => void
  supuestos: SupuestosUI
  onSupuestos: (s: SupuestosUI) => void
}

const campo = 'h-10 w-full rounded-md border border-plugin-input bg-white px-2.5 text-sm text-plugin-texto'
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
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="conv" className={etq}>Conversión (%)</label>
          <input id="conv" type="number" min={0} max={100} step={1} className={`${campo} font-mono`}
            value={Math.round(supuestos.tasaConversion * 100)}
            onChange={(e) => onSupuestos({ ...supuestos, tasaConversion: Math.min(100, Math.max(0, Number(e.target.value))) / 100 })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="costo" className={etq}>Costo / contacto (S/)</label>
          <input id="costo" type="number" min={0} step={0.5} className={`${campo} font-mono`}
            value={supuestos.costoPorContacto}
            onChange={(e) => onSupuestos({ ...supuestos, costoPorContacto: Math.max(0, Number(e.target.value)) })} />
        </div>
      </div>
    </div>
  )
}
