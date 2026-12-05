import type { Contraoferta } from '../../api/tipos'
import { pct, soles } from '../../lib/formato'
import { simular } from '../../lib/finanzas'

export default function WhatIf({ c, tasa, monto, onTasa, onMonto }: {
  c: Contraoferta; tasa: number; monto: number; onTasa: (x: number) => void; onMonto: (x: number) => void
}) {
  const s = simular(c, tasa, monto)
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-2">
      <label className="text-xs text-plugin-suave">
        Tasa (TEA): <b className="text-plugin-texto">{pct(tasa)}</b>
        <input type="range" className="mt-1 block w-full accent-plugin-acento focus-visible:outline-2 focus-visible:outline-plugin-primario" min={c.tasa_min} max={c.tasa_max} step={0.005} value={tasa} onChange={(e) => onTasa(+e.target.value)} />
      </label>
      <label className="text-xs text-plugin-suave">
        Monto: <b className="text-plugin-texto">{soles(monto)}</b>
        <input type="range" className="mt-1 block w-full accent-plugin-acento focus-visible:outline-2 focus-visible:outline-plugin-primario" min={Math.round(c.ticket_estimado * 0.5)} max={Math.round(c.ticket_estimado * 1.5)} step={100} value={monto} onChange={(e) => onMonto(+e.target.value)} />
      </label>
      <div className="col-span-2 flex items-center gap-4" aria-live="polite">
        <div><div className="text-[11px] text-plugin-suave">Cuota mensual ({c.plazo_meses} m)</div><div className="text-xl font-bold">{soles(s.cuota)}</div></div>
        <div><div className="text-[11px] text-plugin-suave">Margen del banco</div><div className="text-xl font-bold">{soles(s.margen)}</div></div>
        <span className={`ml-auto -rotate-3 rounded border-2 px-3 py-1 text-sm font-extrabold uppercase tracking-wider ${s.rentable ? 'border-bajo text-bajo' : 'border-critico text-critico'}`}>
          {s.rentable ? 'Rentable' : 'No rentable'}
        </span>
      </div>
    </div>
  )
}
