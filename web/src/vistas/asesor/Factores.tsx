import type { Factor } from '../../api/tipos'

export default function Factores({ f }: { f: Factor[] }) {
  const max = Math.max(...f.map((x) => x.peso), 1e-9)
  return (
    <ul className="space-y-1.5">
      {f.slice(0, 4).map((x) => (
        <li key={x.texto} className="grid grid-cols-[1.25rem_1fr_6rem] items-center gap-2 text-sm">
          <span aria-label={x.signo > 0 ? 'Aumenta' : 'Reduce'} className={`font-bold ${x.signo > 0 ? 'text-critico' : 'text-bajo'}`}>{x.signo > 0 ? '↑' : '↓'}</span>
          <span className="truncate" title={x.texto}>{x.texto}</span>
          <span className="h-2 rounded bg-plugin-borde" aria-hidden>
            <span className={`block h-2 rounded ${x.signo > 0 ? 'bg-critico' : 'bg-bajo'}`} style={{ width: `${(x.peso / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}
