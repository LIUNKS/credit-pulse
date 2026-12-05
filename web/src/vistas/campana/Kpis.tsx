import type { ResultadoModelo } from '../../api/tipos'
import { aplicarSupuestos } from '../../lib/campana'
import { num, soles } from '../../lib/formato'
import type { SupuestosUI } from './Controles'

const NOMBRE = { aleatorio: 'Sin modelo (aleatorio)', v1: 'Baseline v1', v9: 'Modelo v9' } as const
const signo = (n: number) => (n >= 0 ? '+' : '−')

export function Kpis({ resultados, capacidad, supuestos }: { resultados: ResultadoModelo[]; capacidad: number; supuestos: SupuestosUI }) {
  const por = (m: ResultadoModelo['modelo']) => resultados.find((r) => r.modelo === m)
  const v9 = por('v9'), v1 = por('v1'), al = por('aleatorio')
  const d1 = v9 && v1 ? { c: v9.desembolsos_esperados - v1.desembolsos_esperados, s: v9.soles_en_juego - v1.soles_en_juego } : null
  const da = v9 && al ? { c: v9.desembolsos_esperados - al.desembolsos_esperados, s: v9.soles_en_juego - al.soles_en_juego } : null
  return (
    <div className="space-y-2">
      {d1 && (
        <p className="rounded bg-plugin-primario px-4 py-2 text-lg font-semibold text-white">
          {d1.c > 0 ? (
            <>v9 captura <span className="text-plugin-acento">{num(d1.c)} créditos</span> y{' '}
            <span className="text-plugin-acento">{soles(Math.max(0, d1.s))}</span> más que v1 con la misma capacidad ({capacidad.toLocaleString('en-US')} contactos).</>
          ) : 'v9 y v1 rinden igual con esta capacidad'}
        </p>
      )}
      <div className="grid grid-cols-3 gap-3">
        {(['aleatorio', 'v1', 'v9'] as const).map((m) => {
          const r = por(m)
          if (!r) return null
          const a = aplicarSupuestos(r, capacidad, supuestos)
          const esV9 = m === 'v9'
          return (
            <div key={m} className={`rounded border p-3 ${esV9 ? 'border-plugin-acento bg-white ring-2 ring-plugin-acento' : 'border-plugin-borde bg-plugin-panel'}`}>
              <p className="text-xs font-semibold uppercase text-plugin-suave">{NOMBRE[m]}</p>
              <p className="mt-1 font-mono text-2xl text-plugin-texto">{num(r.desembolsos_esperados)} <span className="text-xs">créditos esperados</span></p>
              <p className="font-mono text-lg text-plugin-texto">{soles(r.soles_en_juego)} <span className="text-xs">en juego</span></p>
              <dl className="mt-2 grid grid-cols-3 gap-1 border-t border-plugin-borde pt-2 text-xs text-plugin-suave">
                <div><dt>Captados</dt><dd className="font-mono text-plugin-texto">{num(a.creditos)}</dd></div>
                <div><dt>Costo</dt><dd className="font-mono text-plugin-texto">{soles(a.costo)}</dd></div>
                <div><dt>Neto</dt><dd className={`font-mono ${a.neto >= 0 ? 'text-bajo' : 'text-critico'}`}>{soles(a.neto)}</dd></div>
              </dl>
              {esV9 && d1 && da && (
                <div className="mt-2 space-y-0.5 border-t border-plugin-borde pt-2 text-xs font-semibold text-bajo">
                  <p>vs v1: {signo(d1.c)}{num(Math.abs(d1.c))} créditos · {signo(d1.s)}{soles(Math.abs(d1.s))}</p>
                  <p>vs aleatorio: {signo(da.c)}{num(Math.abs(da.c))} créditos · {signo(da.s)}{soles(Math.abs(da.s))}</p>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
