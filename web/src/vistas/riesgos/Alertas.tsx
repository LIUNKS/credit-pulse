import { Vacio } from '../../componentes/Vacio'
import type { Alerta } from '../../api/tipos'
import { num } from '../../lib/formato'
import { TEXTOS_ALERTA } from '../../lib/textos'

const PILL: Record<Alerta['severidad'], string> = {
  ALTA: 'bg-critico text-white',
  MEDIA: 'bg-medio text-medio-texto',
  INFO: 'bg-plugin-esqueleto text-plugin-ink2',
}
const ORDEN = { ALTA: 0, MEDIA: 1, INFO: 2 }

function TextoAlerta({ a }: { a: Alerta }) {
  const t = TEXTOS_ALERTA[a.codigo]
  if (!t) return <span className="text-[13px]">{a.mensaje}</span>
  return (
    <div className="text-[13px]">
      <div className="font-semibold">{t.titulo}</div>
      <div>{t.explicacion}</div>
      <div className="text-plugin-suave">Qué hace el sistema: {t.accion}</div>
      <details className="mt-1 text-xs text-plugin-suave">
        <summary className="cursor-pointer">Detalle técnico</summary>
        <p className="m-0 mt-1 font-mono">{a.mensaje}</p>
      </details>
    </div>
  )
}

export function Alertas({ alertas }: { alertas: Alerta[] }) {
  if (!alertas.length) return <Vacio texto="Sin alertas de calidad." />
  return (
    <ul className="m-0 list-none p-0">
      {[...alertas].sort((a, b) => ORDEN[a.severidad] - ORDEN[b.severidad]).map((a) => (
        <li key={a.codigo} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-start gap-3 border-b border-plugin-esqueleto2 py-2.5">
          <span className={`inline-block rounded-sm py-[3px] text-center text-[11px] font-bold tracking-[0.05em] ${PILL[a.severidad]}`}>{a.severidad}</span>
          <TextoAlerta a={a} />
          <span className="text-right font-mono text-xs text-plugin-suave">{num(a.filas_afectadas)} clientes</span>
        </li>
      ))}
    </ul>
  )
}
