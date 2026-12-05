import type { Motivo, Plugin } from '../../api/tipos'
import { pct } from '../../lib/formato'

export const MOTIVO: Record<Motivo, string> = {
  RETENCION_URGENTE: 'Retención urgente',
  COMPRA_DEUDA_EXTERNA: 'Compra de deuda externa',
  CONSOLIDACION_TARJETA: 'Consolidación de tarjeta',
  RENOVACION: 'Renovación',
}
const COLOR = { CRITICO: 'bg-critico', ALTO: 'bg-alto', MEDIO: 'bg-medio', BAJO: 'bg-bajo' }

export default function Semaforo({ p }: { p: Plugin }) {
  return (
    <div className="flex items-center gap-4">
      <div className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full text-white ${COLOR[p.nivel]}`} aria-label={`Probabilidad ${pct(p.p_v9)}, nivel ${p.nivel}`}>
        <span className="text-2xl font-bold leading-none">{pct(p.p_v9)}</span>
        <span className="mt-1 text-[10px] font-semibold tracking-wider">{p.nivel}</span>
      </div>
      <div className="min-w-0 space-y-1.5">
        {p.alerta_roja && (
          <span className="inline-block rounded bg-critico px-2 py-0.5 text-xs font-bold text-white">Alerta Roja · Re-evaluación de ingreso</span>
        )}
        <div className="text-[11px] uppercase tracking-wide text-plugin-suave">Acción recomendada</div>
        <div className="text-lg font-semibold leading-tight">{MOTIVO[p.motivo]}</div>
        <div className="text-xs text-plugin-suave">Baseline v1: {pct(p.p_v1)}</div>
      </div>
    </div>
  )
}
