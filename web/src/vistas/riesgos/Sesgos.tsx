import type { Sesgo } from '../../api/tipos'
import { pct } from '../../lib/formato'

function Grupo({ titulo, datos }: { titulo: string; datos: Sesgo[] }) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold text-plugin-suave">{titulo}</div>
      {datos.map((d) => (
        <div key={d.grupo} className="mb-2.5 grid grid-cols-[52px_minmax(0,1fr)] items-center gap-2">
          <span className="text-xs">{d.grupo}</span>
          <div className="flex flex-col gap-[3px]">
            <div className="flex items-center gap-1.5">
              <span className="block h-2.5 rounded-sm bg-plugin-grafico2" style={{ width: `${Math.min(100, d.p_media * 160)}%` }} />
              <span className="font-mono text-[11px]">{pct(d.p_media)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="block h-2.5 rounded-sm bg-plugin-acento" style={{ width: `${Math.min(100, d.tasa_seleccion_top * 90)}%` }} />
              <span className="font-mono text-[11px]">{pct(d.tasa_seleccion_top)}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function Sesgos({ sesgos }: { sesgos: Sesgo[] }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3.5 text-xs text-plugin-suave">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-plugin-grafico2" />Probabilidad promedio de nuevo crédito</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-plugin-acento" />Clientes elegidos para la campaña</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4 sm:gap-6">
        <Grupo titulo="Por género" datos={sesgos.filter((s) => s.variable === 'GENERO')} />
        <Grupo titulo="Por rango de edad" datos={sesgos.filter((s) => s.variable === 'EDAD')} />
      </div>
      <p className="mt-1.5 rounded-md bg-plugin-fondo px-3 py-2.5 text-[13px] leading-normal">
        <b>Cómo leerlo:</b> si la proporción de clientes elegidos difiere mucho entre grupos con probabilidad promedio similar,
        la campaña podría estar excluyendo a un grupo sin justificación de riesgo. Barras parejas indican trato equitativo.
      </p>
    </div>
  )
}
