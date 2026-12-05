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
    <>
      {d1 && (
        <div className="rounded-xl bg-plugin-primario px-[26px] py-[22px] text-white">
          <p className="max-w-[980px] font-display text-[30px] font-medium leading-tight tracking-[-0.01em]">
            {d1.c > 0 ? (
              <>v9 captura <span className="font-bold text-plugin-lima">{num(Math.round(d1.c))} créditos</span> y{' '}
              <span className="font-bold text-plugin-lima">{soles(Math.max(0, d1.s))}</span> más que v1 con la misma capacidad ({capacidad.toLocaleString('en-US')} contactos).</>
            ) : 'v9 y v1 rinden igual con esta capacidad'}
          </p>
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
        {(['aleatorio', 'v1', 'v9'] as const).map((m) => {
          const r = por(m)
          if (!r) return null
          const a = aplicarSupuestos(r, capacidad, supuestos)
          const esV9 = m === 'v9'
          const fila = (t: string, v: string) => (<><dt className="text-plugin-suave">{t}</dt><dd className="text-right font-mono font-medium">{v}</dd></>)
          return (
            <article key={m} className={`rounded-xl bg-plugin-panel px-5 py-[18px] ${esV9 ? 'border-2 border-plugin-acento shadow-hero' : 'border border-plugin-borde'}`}>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-semibold">{NOMBRE[m]}</h2>
                {esV9 && <span className="rounded-full bg-plugin-lima px-2 py-0.5 text-[11px] font-bold tracking-[0.06em] text-plugin-primario">RECOMENDADO</span>}
              </div>
              <dl className="mt-3.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-[13px]">
                {fila('Créditos esperados', num(Math.round(r.desembolsos_esperados)))}
                {fila('S/ en juego', soles(r.soles_en_juego))}
                {fila(`Captados (${Math.round(supuestos.tasaConversion * 100)}%)`, soles(a.soles))}
                {fila('Costo de campaña', soles(a.costo))}
              </dl>
              <div className="mt-3 flex items-baseline justify-between border-t border-plugin-borde pt-2.5">
                <span className="text-[13px] font-semibold">Neto</span>
                <span className={`font-display font-bold ${esV9 ? 'text-[26px] text-plugin-acento' : 'text-xl'}`}>{soles(a.neto)}</span>
              </div>
              {esV9 && d1 && da && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[['vs. Baseline v1', d1], ['vs. Aleatorio', da]].map(([t, d]) => {
                    const x = d as typeof d1
                    return (
                      <div key={t as string} className="rounded-md bg-plugin-tinte px-2.5 py-2 font-mono text-[13px]">
                        <div className="font-sans text-[11px] font-semibold text-plugin-acento-hover">{t as string}</div>
                        <div className="font-medium">{signo(x.c)}{num(Math.round(Math.abs(x.c)))} créditos</div>
                        <div>{signo(x.s)}{soles(Math.abs(x.s))} en juego</div>
                      </div>
                    )
                  })}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}
