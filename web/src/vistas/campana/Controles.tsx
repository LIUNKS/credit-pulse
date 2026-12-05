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

const campo = 'rounded border border-plugin-borde bg-white px-2 py-1 text-sm'

export function Controles({ capacidad, onCapacidad, motivo, onMotivo, supuestos, onSupuestos }: Props) {
  return (
    <div className="grid grid-cols-[2fr_1fr_1fr_1fr] items-end gap-4 rounded border border-plugin-borde bg-plugin-panel p-3">
      <label className="text-xs font-semibold text-plugin-suave">
        Capacidad de contacto: <span className="font-mono text-sm text-plugin-texto">{capacidad.toLocaleString('en-US')}</span> clientes
        <input type="range" min={1000} max={20000} step={500} value={capacidad}
          onChange={(e) => onCapacidad(Number(e.target.value))} className="mt-1 block w-full accent-plugin-acento" />
      </label>
      <label className="text-xs font-semibold text-plugin-suave">
        Motivo
        <select className={`${campo} mt-1 block w-full`} value={motivo ?? ''}
          onChange={(e) => onMotivo((e.target.value || null) as Motivo | null)}>
          <option value="">Todos</option>
          {MOTIVOS.map((m) => <option key={m.v} value={m.v}>{m.t}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold text-plugin-suave">
        Conversión (%)
        <input type="number" min={0} max={100} step={1} className={`${campo} mt-1 block w-full`}
          value={Math.round(supuestos.tasaConversion * 100)}
          onChange={(e) => onSupuestos({ ...supuestos, tasaConversion: Math.min(100, Math.max(0, Number(e.target.value))) / 100 })} />
      </label>
      <label className="text-xs font-semibold text-plugin-suave">
        Costo por contacto (S/)
        <input type="number" min={0} step={0.5} className={`${campo} mt-1 block w-full`}
          value={supuestos.costoPorContacto}
          onChange={(e) => onSupuestos({ ...supuestos, costoPorContacto: Math.max(0, Number(e.target.value)) })} />
      </label>
    </div>
  )
}
