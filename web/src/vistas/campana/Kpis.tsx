import type { ResultadoModelo } from '../../api/tipos'
import { aplicarSupuestos } from '../../lib/campana'
import { num, soles } from '../../lib/formato'
import type { SupuestosUI } from './Controles'

const NOMBRE = { aleatorio: 'Llamar al azar', v1: 'Versión inicial', v9: 'Versión final' } as const
const miles = (n: number) => n.toLocaleString('en-US')

export function Kpis({ resultados, contactos, casiToda, supuestos }: { resultados: ResultadoModelo[]; contactos: number; casiToda: boolean; supuestos: SupuestosUI }) {
  const A = Object.fromEntries(resultados.map((r) => [r.modelo, aplicarSupuestos(r, contactos, supuestos)]))
  const v9 = A.v9, v1 = A.v1, al = A.aleatorio
  const pc = Math.round(supuestos.tasaConversion * 100)
  const mg = Math.round(supuestos.margenNeto * 1000) / 10
  const mas = (n: number) => (n === 1 ? '1 crédito más' : `${miles(n)} créditos más`)
  const filas = (a: NonNullable<typeof v9>) => [
    ['Clientes que tomarán un crédito', num(Math.round(a.clientes)), `De las ${miles(contactos)} personas contactadas, cuántas sacarán un crédito nuevo el próximo mes en cualquier banco o caja. Suma de las probabilidades.`],
    ['Créditos que ganamos con la llamada', miles(a.creditosGanados), `Clientes que tomarán un crédito × ${pc}% (supuesto): los que lo toman con nosotros en vez de la competencia.`],
    ['Monto colocado', soles(a.montoColocado), `Soles en juego de esos clientes × ${pc}%: lo que desembolsaríamos nosotros.`],
    ['Ingreso por intereses (año 1)', soles(a.ingreso), `Monto colocado × ${mg}% (supuesto): margen neto anual tras costo de fondeo y riesgo.`],
    ['Costo de la campaña', `− ${soles(a.costo)}`, `${miles(contactos)} contactos × S/ ${supuestos.costoPorContacto} por contacto.`],
  ]
  return (
    <>
      {v9 && v1 && al && (
        <div className="rounded-xl bg-plugin-primario px-[26px] py-5 text-white">
          <p className="max-w-[980px] font-display text-[26px] font-medium leading-tight tracking-[-0.01em]">
            {v9.creditosGanados - v1.creditosGanados > 0 ? (
              <>Con {miles(contactos)} llamadas, la versión final consigue <span className="font-bold text-plugin-lima">{mas(v9.creditosGanados - v1.creditosGanados)}</span> que
              la versión inicial y <span className="font-bold text-plugin-lima">{mas(v9.creditosGanados - al.creditosGanados)}</span> que llamar al azar.</>
            ) : 'La versión final y la versión inicial rinden igual con esta capacidad.'}
          </p>
          {casiToda && (
            <p className="mt-1.5 text-sm text-white/80">
              Con casi toda la cartera, los tres métodos eligen a los mismos clientes: el modelo aporta cuando la capacidad es limitada.
            </p>
          )}
          <p className="mt-1.5 text-sm text-white/80">
            ≈ {soles(v9.neto - v1.neto)} más de ganancia neta estimada en el primer año que con la versión inicial ({soles(v9.neto - al.neto)} más que al azar).
          </p>
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
        {(['aleatorio', 'v1', 'v9'] as const).map((m) => {
          const a = A[m]
          if (!a) return null
          const esV9 = m === 'v9'
          return (
            <article key={m} className={`rounded-xl bg-plugin-panel px-5 py-[18px] ${esV9 ? 'border-2 border-plugin-acento shadow-hero' : 'border border-plugin-borde'}`}>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-semibold">{NOMBRE[m]}</h2>
                {esV9 && <span className="rounded-full bg-plugin-lima px-2 py-0.5 text-[11px] font-bold tracking-[0.06em] text-plugin-primario">RECOMENDADO</span>}
              </div>
              <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-[13px]">
                {filas(a).map(([t, v, ayuda], i) => (
                  <div key={t} className={`col-span-2 grid grid-cols-subgrid items-baseline ${i === 1 ? 'font-semibold' : ''}`}>
                    <dt className="text-plugin-suave">{t}{' '}
                      <span role="img" aria-label={ayuda} title={ayuda} className="cursor-help text-plugin-acento">ⓘ</span>
                    </dt>
                    <dd className="text-right font-mono font-medium text-plugin-texto">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-2.5 flex items-baseline justify-between border-t border-plugin-borde pt-2.5">
                <span className="text-[13px] font-semibold">Ganancia neta estimada{' '}
                  <span role="img" aria-label="Ingreso por intereses menos costo de la campaña." title="Ingreso por intereses menos costo de la campaña." className="cursor-help text-plugin-acento">ⓘ</span>
                </span>
                <span className={`font-display font-bold ${esV9 ? 'text-[26px] text-plugin-acento' : 'text-xl'}`}>{soles(a.neto)}</span>
              </div>
            </article>
          )
        })}
      </div>
      <details className="rounded-xl border border-plugin-borde bg-plugin-panel px-5 py-3 text-[13px]">
        <summary className="cursor-pointer font-semibold">¿De dónde salen estos números?</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-plugin-suave">
          <li>Clientes que tomarán un crédito = suma de las probabilidades de los {miles(contactos)} contactados.</li>
          <li>Créditos que ganamos = clientes × {pc}% de conversión.</li>
          <li>Monto colocado = soles en juego × {pc}%.</li>
          <li>Ingreso por intereses = monto colocado × {mg}% de margen neto anual.</li>
          <li>Costo de la campaña = {miles(contactos)} contactos × S/ {supuestos.costoPorContacto}.</li>
          <li>Ganancia neta estimada = ingreso por intereses − costo de la campaña.</li>
        </ol>
        <p className="mt-2 text-plugin-suave">
          Los supuestos (conversión {pc}%, margen neto {mg}% anual y S/ {supuestos.costoPorContacto} por contacto) son del equipo de negocio y se pueden editar arriba.
        </p>
      </details>
    </>
  )
}
