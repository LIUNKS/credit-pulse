import type { Motivo, Nivel, Plugin } from '../../api/tipos'
import { Overline } from '../../componentes/ui'
import { Contar } from '../../componentes/Contar'
import { pct } from '../../lib/formato'

const fmtPct = (n: number) => pct(n)

export const MOTIVO: Record<Motivo, string> = {
  RETENCION_URGENTE: 'Retención urgente',
  COMPRA_DEUDA_EXTERNA: 'Compra de deuda externa',
  CONSOLIDACION_TARJETA: 'Consolidación de tarjeta',
  RENOVACION: 'Renovación',
}
// Clases literales para que Tailwind las detecte.
const NIVEL: Record<Nivel, { caja: string; texto: string; pastilla: string }> = {
  CRITICO: { caja: 'border-[#f3c4bf] bg-[#fff6f5]', texto: 'text-critico', pastilla: 'bg-critico text-white' },
  ALTO: { caja: 'border-alto/30 bg-alto-tinte/40', texto: 'text-alto', pastilla: 'bg-alto text-white' },
  MEDIO: { caja: 'border-medio/50 bg-medio-tinte/50', texto: 'text-plugin-texto', pastilla: 'bg-medio text-medio-texto' },
  BAJO: { caja: 'border-bajo/30 bg-bajo-tinte/40', texto: 'text-bajo', pastilla: 'bg-bajo text-white' },
}

export default function Semaforo({ p }: { p: Plugin }) {
  const n = NIVEL[p.nivel]
  return (
    <div className={`rounded-lg border px-3.5 py-3 ${n.caja}`}>
      <div className="flex items-center justify-between gap-2">
        <Overline>Probabilidad de nuevo crédito · próximo mes</Overline>
        <span className="font-mono text-[11px] text-plugin-suave">Versión inicial: {pct(p.p_v1)}</span>
      </div>
      <div className="mt-0.5 flex items-baseline gap-3" aria-label={`Probabilidad ${pct(p.p_v9)}, nivel ${p.nivel}`}>
        <span className={`font-display text-[52px] font-bold leading-[1.05] tracking-[-0.03em] tabular-nums ${n.texto}`}><Contar valor={p.p_v9} fmt={fmtPct} dur={0.8} desde0 /> </span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold tracking-[0.06em] ${n.pastilla}`}>{p.nivel === 'CRITICO' ? 'CRÍTICO' : p.nivel}</span>
      </div>
      <div className="relative mb-1 mt-2" aria-hidden="true">
        <div className="flex h-2 overflow-hidden rounded-sm">
          <span className="w-1/4 bg-bajo" /><span className="w-1/4 bg-medio" /><span className="w-1/5 bg-alto" /><span className="w-[30%] bg-critico" />
        </div>
        <span className="absolute -top-[3px] h-3.5 w-0.5 bg-plugin-suave" style={{ left: `${Math.min(p.p_v1, 1) * 100}%` }} />
        <span className="absolute -top-0.5 -ml-1.5 h-3 w-3 rounded-full transition-[left] duration-[800ms] ease-out starting:left-0 motion-reduce:transition-none border-[3px] border-plugin-primario bg-white" style={{ left: `${Math.min(p.p_v9, 1) * 100}%` }} />
      </div>
      <div className="flex justify-between font-mono text-[10px] text-plugin-suave" aria-hidden="true"><span>BAJO</span><span>MEDIO</span><span>ALTO</span><span>CRÍTICO</span></div>
      {p.alerta_roja && (
        <div className="mt-2 flex items-center gap-1.5 rounded-md bg-critico px-2 py-[5px] text-xs font-semibold text-white">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3 2 20h20z" /><line x1="12" y1="10" x2="12" y2="14" /><line x1="12" y1="17" x2="12" y2="17.5" />
          </svg>
          Alerta Roja · Re-evaluación de ingreso
        </div>
      )}
    </div>
  )
}

export function Accion({ motivo }: { motivo: Motivo }) {
  return (
    <div className="rounded-lg border border-plugin-borde px-3.5 py-2.5">
      <Overline>Acción recomendada</Overline>
      <div className="mt-1 font-display text-xl font-semibold">{MOTIVO[motivo]}</div>
    </div>
  )
}
