import { useState } from 'react'
import type { Factor } from '../../api/tipos'
import { Overline } from '../../componentes/ui'

export default function Factores({ f }: { f: Factor[] }) {
  const [abierto, setAbierto] = useState(false)
  const items = f.slice(0, 4)
  const max = Math.max(...f.map((x) => x.peso), 1e-9)
  return (
    <div className="flex-1 rounded-lg border border-plugin-borde px-3.5 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Overline>Por qué este score</Overline>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setAbierto((v) => !v)}
            aria-expanded={abierto}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-plugin-acento hover:bg-plugin-tinte focus-visible:outline-2 focus-visible:outline-plugin-acento"
          >
            {abierto ? 'Contraer' : 'Ver detalle'}
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={`transition-transform ${abierto ? 'rotate-180' : ''}`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        )}
      </div>
      <ul>
        {items.map((x) => (
          <li key={x.texto} className={`py-1 text-xs ${abierto ? 'border-b border-plugin-esqueleto2/70 last:border-0' : ''}`}>
            {abierto ? (
              <div className="flex flex-col gap-1 py-0.5">
                <div className="flex items-start gap-2">
                  <span aria-label={x.signo > 0 ? 'Aumenta' : 'Reduce'} className={`mt-0.5 shrink-0 text-sm font-bold leading-none ${x.signo > 0 ? 'text-critico' : 'text-bajo'}`}>{x.signo > 0 ? '↑' : '↓'}</span>
                  <span className="leading-snug text-plugin-texto">{x.texto}</span>
                </div>
                <div className="flex items-center gap-2 pl-6">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-sm bg-plugin-esqueleto" aria-hidden="true">
                    <span className={`block h-full ${x.signo > 0 ? 'bg-critico' : 'bg-bajo'}`} style={{ width: `${(x.peso / max) * 100}%` }} />
                  </span>
                  <span className="w-[42px] shrink-0 text-right font-mono text-[11px] text-plugin-suave">{x.signo > 0 ? '+' : '−'}{x.peso.toFixed(2)}</span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAbierto(true)}
                title={x.texto}
                className="grid w-full cursor-pointer grid-cols-[16px_minmax(0,1fr)_90px_42px] items-center gap-2 rounded text-left hover:bg-plugin-fondo focus-visible:outline-2 focus-visible:outline-plugin-acento"
              >
                <span aria-label={x.signo > 0 ? 'Aumenta' : 'Reduce'} className={`text-sm font-bold ${x.signo > 0 ? 'text-critico' : 'text-bajo'}`}>{x.signo > 0 ? '↑' : '↓'}</span>
                <span className="truncate">{x.texto}</span>
                <span className="h-1.5 overflow-hidden rounded-sm bg-plugin-esqueleto" aria-hidden="true">
                  <span className={`block h-full ${x.signo > 0 ? 'bg-critico' : 'bg-bajo'}`} style={{ width: `${(x.peso / max) * 100}%` }} />
                </span>
                <span className="text-right font-mono text-[11px] text-plugin-suave">{x.signo > 0 ? '+' : '−'}{x.peso.toFixed(2)}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
