import { Vacio } from '../../componentes/Vacio'
import type { Alerta } from '../../api/tipos'
import { num } from '../../lib/formato'

const PILL: Record<Alerta['severidad'], string> = {
  ALTA: 'bg-critico text-white',
  MEDIA: 'bg-medio text-medio-texto',
  INFO: 'bg-plugin-esqueleto text-plugin-ink2',
}
const ORDEN = { ALTA: 0, MEDIA: 1, INFO: 2 }

export function Alertas({ alertas }: { alertas: Alerta[] }) {
  if (!alertas.length) return <Vacio texto="Sin alertas de calidad." />
  return (
    <ul className="m-0 list-none p-0">
      {[...alertas].sort((a, b) => ORDEN[a.severidad] - ORDEN[b.severidad]).map((a) => (
        <li key={a.codigo} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3 border-b border-plugin-esqueleto2 py-2.5">
          <span className={`inline-block rounded-sm py-[3px] text-center text-[11px] font-bold tracking-[0.05em] ${PILL[a.severidad]}`}>{a.severidad}</span>
          <span className="text-[13px]">{a.mensaje}</span>
          <span className="text-right font-mono text-xs text-plugin-suave">{num(a.filas_afectadas)} filas</span>
        </li>
      ))}
    </ul>
  )
}
