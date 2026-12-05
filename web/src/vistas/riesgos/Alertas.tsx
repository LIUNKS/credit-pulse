import type { Alerta } from '../../api/tipos'
import { num } from '../../lib/formato'

const ESTILO: Record<Alerta['severidad'], string> = {
  ALTA: 'border-critico/40 bg-critico/10 text-critico',
  MEDIA: 'border-medio/60 bg-medio/15 text-plugin-texto',
  INFO: 'border-plugin-borde bg-plugin-fondo text-plugin-suave',
}
const ORDEN = { ALTA: 0, MEDIA: 1, INFO: 2 }

export function Alertas({ alertas }: { alertas: Alerta[] }) {
  if (!alertas.length) return <p className="text-sm text-plugin-suave">Sin alertas de calidad.</p>
  return (
    <ul className="space-y-2">
      {[...alertas].sort((a, b) => ORDEN[a.severidad] - ORDEN[b.severidad]).map((a) => (
        <li key={a.codigo} className={`flex items-start gap-2 rounded border px-3 py-1.5 text-sm ${ESTILO[a.severidad]}`}>
          <span className="w-14 shrink-0 text-xs font-bold">{a.severidad}</span>
          <span className="flex-1">{a.mensaje}</span>
          <span className="shrink-0 font-mono text-xs">{num(a.filas_afectadas)} filas</span>
        </li>
      ))}
    </ul>
  )
}
