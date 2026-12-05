import type { Factor } from '../../api/tipos'
import { Overline } from '../../componentes/ui'

export default function Factores({ f }: { f: Factor[] }) {
  const max = Math.max(...f.map((x) => x.peso), 1e-9)
  return (
    <div className="flex-1 rounded-lg border border-plugin-borde px-3.5 py-2.5">
      <div className="mb-1.5"><Overline>Por qué este score</Overline></div>
      <ul>
        {f.slice(0, 4).map((x, i) => (
          <li key={x.texto} className="grid grid-cols-[16px_minmax(0,1fr)_90px_42px] items-center gap-2 py-1 text-xs">
            <span aria-label={x.signo > 0 ? 'Aumenta' : 'Reduce'} className={`text-sm font-bold ${x.signo > 0 ? 'text-critico' : 'text-bajo'}`}>{x.signo > 0 ? '↑' : '↓'}</span>
            <span className="truncate" title={x.texto}>{x.texto}</span>
            <span className="h-1.5 overflow-hidden rounded-sm bg-plugin-esqueleto" aria-hidden="true">
              <span className={`factor-barra block h-full ${x.signo > 0 ? 'bg-critico' : 'bg-bajo'}`} style={{ width: `${(x.peso / max) * 100}%`, animationDelay: `${150 + i * 90}ms` }} />
            </span>
            <span className="text-right font-mono text-[11px] text-plugin-suave">{x.signo > 0 ? '+' : '−'}{x.peso.toFixed(2)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
