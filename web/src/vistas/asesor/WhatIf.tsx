import type { Contraoferta } from '../../api/tipos'
import { Overline } from '../../componentes/ui'
import { pct, soles } from '../../lib/formato'
import { simular } from '../../lib/finanzas'

const rango = 'block h-6 w-full accent-plugin-acento focus-visible:outline-2 focus-visible:outline-plugin-acento'
const marca = 'flex justify-between font-mono text-[10px] text-plugin-suave'
const lbl = 'flex justify-between text-xs text-plugin-suave'

export default function WhatIf({ c, tasa, monto, onTasa, onMonto }: {
  c: Contraoferta; tasa: number; monto: number; onTasa: (x: number) => void; onMonto: (x: number) => void
}) {
  const s = simular(c, tasa, monto)
  const color = s.rentable ? 'text-bajo' : 'text-critico'
  return (
    <div className="rounded-lg border border-plugin-borde px-3.5 py-2.5">
      <div className="flex items-center justify-between">
        <Overline>Simulador What-If</Overline>
        <span className={`-rotate-3 rounded-sm border-2 px-2 py-[3px] text-[11px] font-bold uppercase tracking-[0.08em] ${s.rentable ? 'border-bajo text-bajo' : 'border-critico text-critico'}`}>
          {s.rentable ? 'Rentable' : 'No rentable'}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="wi-tasa" className={lbl}>Tasa anual (TEA) <b className="font-mono text-plugin-texto">{pct(tasa)}</b></label>
          <input id="wi-tasa" type="range" className={rango} min={c.tasa_min} max={c.tasa_max} step={0.005} value={tasa} onChange={(e) => onTasa(+e.target.value)} />
          <div className={marca}><span>{pct(c.tasa_min)}</span><span>actual {pct(c.tasa_actual)}</span><span>{pct(c.tasa_max)}</span></div>
        </div>
        <div>
          <label htmlFor="wi-monto" className={lbl}>Monto <b className="font-mono text-plugin-texto">{soles(monto)}</b></label>
          <input id="wi-monto" type="range" className={rango} min={Math.round(c.ticket_estimado * 0.5)} max={Math.round(c.ticket_estimado * 1.5)} step={100} value={monto} onChange={(e) => onMonto(+e.target.value)} />
          <div className={marca}><span>{soles(Math.round(c.ticket_estimado * 0.5))}</span><span>{soles(Math.round(c.ticket_estimado * 1.5))}</span></div>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2.5" aria-live="polite">
        <div className="rounded-md bg-plugin-fondo px-2.5 py-2">
          <div className="text-[11px] text-plugin-suave">Cuota mensual ({c.plazo_meses} m)</div>
          <div className="font-display text-[22px] font-semibold tabular-nums">{soles(s.cuota)}</div>
        </div>
        <div className="rounded-md bg-plugin-fondo px-2.5 py-2">
          <div className="text-[11px] text-plugin-suave">Margen del banco ({c.plazo_meses} m)</div>
          <div className={`font-display text-[22px] font-semibold tabular-nums ${color}`}>{s.margen < 0 ? '−' : ''}{soles(Math.abs(s.margen))}</div>
        </div>
      </div>
      <div className="mt-1 text-[10px] text-plugin-suave">Tasa mínima rentable: {pct(c.tasa_rentable_min)} anual</div>
    </div>
  )
}
