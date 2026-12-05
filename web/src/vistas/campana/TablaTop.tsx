import type { ClienteResumen, Pagina } from '../../api/tipos'
import { pct, soles } from '../../lib/formato'
import { MOTIVOS } from './Controles'

export const POR_PAGINA = 50

interface Props { top: Pagina<ClienteResumen>; offset: number; onOffset: (n: number) => void; csv: string }

export function TablaTop({ top, offset, onOffset, csv }: Props) {
  const paginas = Math.max(1, Math.ceil(top.total / POR_PAGINA))
  const actual = Math.floor(offset / POR_PAGINA) + 1
  const etq = (m: string) => MOTIVOS.find((x) => x.v === m)?.t ?? m
  return (
    <div className="rounded border border-plugin-borde bg-plugin-panel">
      <div className="flex items-center justify-between border-b border-plugin-borde px-3 py-2">
        <p className="text-xs font-semibold text-plugin-suave">Clientes a contactar ({top.total.toLocaleString('en-US')})</p>
        <div className="flex items-center gap-3 text-xs">
          <button disabled={actual <= 1} onClick={() => onOffset(offset - POR_PAGINA)} className="rounded border border-plugin-borde px-2 py-0.5 disabled:opacity-40">Anterior</button>
          <span>Página {actual} de {paginas}</span>
          <button disabled={actual >= paginas} onClick={() => onOffset(offset + POR_PAGINA)} className="rounded border border-plugin-borde px-2 py-0.5 disabled:opacity-40">Siguiente</button>
          <a href={csv} download className="rounded bg-plugin-primario px-3 py-1 font-semibold text-white hover:opacity-90">Descargar lista para CRM</a>
        </div>
      </div>
      <div className="max-h-[220px] overflow-y-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-plugin-fondo text-xs text-plugin-suave">
            <tr><th className="px-3 py-1">ID</th><th>p_v9</th><th>Nivel</th><th>Motivo</th><th className="pr-3 text-right">Ticket</th></tr>
          </thead>
          <tbody>
            {top.items.map((c) => (
              <tr key={c.id} tabIndex={0} onClick={() => { location.hash = '#asesor?id=' + c.id }}
                onKeyDown={(e) => { if (e.key === 'Enter') location.hash = '#asesor?id=' + c.id }}
                className="cursor-pointer border-t border-plugin-borde hover:bg-plugin-fondo focus:bg-plugin-fondo">
                <td className="px-3 py-1 font-mono">{c.id}</td>
                <td className="font-mono">{pct(c.p_v9)}</td>
                <td>{c.nivel}</td>
                <td>{etq(c.motivo)}</td>
                <td className="pr-3 text-right font-mono">{soles(c.ticket_estimado)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
