import type { ClienteResumen, Pagina } from '../../api/tipos'
import { Badge } from '../../componentes/ui'
import { Vacio } from '../../componentes/Vacio'
import { pct, soles } from '../../lib/formato'
import { MOTIVOS } from './Controles'

export const POR_PAGINA = 50

interface Props { top: Pagina<ClienteResumen>; offset: number; onOffset: (n: number) => void }

const TITULO: Record<string, string> = { critico: 'Crítico', alto: 'Alto', medio: 'Medio', bajo: 'Bajo' }
const th = 'border-b border-plugin-borde px-2.5 py-2 font-semibold'
const pag = 'h-8 rounded-md border border-plugin-input bg-white px-3 text-plugin-texto hover:bg-plugin-fondo disabled:opacity-40'

export function TablaTop({ top, offset, onOffset }: Props) {
  const paginas = Math.max(1, Math.ceil(top.total / POR_PAGINA))
  const actual = Math.floor(offset / POR_PAGINA) + 1
  const etq = (m: string) => MOTIVOS.find((x) => x.v === m)?.t ?? m
  const ir = (id: string) => { location.hash = '#asesor?id=' + id }
  const desde = top.total === 0 ? 0 : offset + 1
  const hasta = offset + top.items.length
  return (
    <section aria-label="Clientes a contactar" className="flex min-w-0 flex-[999_1_560px] flex-col rounded-xl border border-plugin-borde bg-plugin-panel px-5 py-[18px]">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-2.5">
        <h2 className="font-display text-[17px] font-semibold">Clientes a contactar</h2>
        <span className="text-xs text-plugin-suave">ordenados por probabilidad · clic en una fila para abrir en Asesor</span>
      </div>
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full min-w-[520px] border-collapse text-[13px]">
          <thead className="sticky top-0 bg-plugin-panel">
            <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-plugin-suave">
              <th scope="col" className={th}>Cliente</th>
              <th scope="col" className={`${th} text-right`}>Probabilidad</th>
              <th scope="col" className={th}>Nivel</th>
              <th scope="col" className={th}>Motivo</th>
              <th scope="col" className={`${th} text-right`}>Monto estimado</th>
            </tr>
          </thead>
          <tbody>
            {top.items.map((c) => (
              <tr key={c.id} tabIndex={0} onClick={() => ir(c.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') ir(c.id) }}
                className="cursor-pointer hover:bg-plugin-tinte focus:bg-plugin-tinte">
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px] font-mono font-medium text-plugin-acento">{c.id}</td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px] text-right font-mono">{pct(c.p_v9)}</td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px]"><Badge nivel={c.nivel.toLowerCase() as 'critico' | 'alto' | 'medio' | 'bajo'}><span className="normal-case tracking-normal">{TITULO[c.nivel.toLowerCase()] ?? c.nivel}</span></Badge></td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px]">{etq(c.motivo)}</td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px] text-right font-mono">{soles(c.ticket_estimado)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {top.items.length === 0 && <Vacio texto="Sin clientes para esta selección." />}
      </div>
      <nav aria-label="Paginación" className="mt-auto flex items-center gap-1.5 pt-3 text-xs text-plugin-suave">
        <span className="mr-auto">{desde.toLocaleString('en-US')}–{hasta.toLocaleString('en-US')} de {top.total.toLocaleString('en-US')}</span>
        <button type="button" aria-label="Página anterior" disabled={actual <= 1} onClick={() => onOffset(offset - POR_PAGINA)} className={pag}>‹</button>
        <span>Página {actual} de {paginas}</span>
        <button type="button" aria-label="Página siguiente" disabled={actual >= paginas} onClick={() => onOffset(offset + POR_PAGINA)} className={pag}>›</button>
      </nav>
    </section>
  )
}
