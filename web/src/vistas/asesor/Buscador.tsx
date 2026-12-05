import { useState, type RefObject } from 'react'
import { useClientes, useDestacados } from '../../api/hooks'
import { Vacio } from '../../componentes/Vacio'
import { pct } from '../../lib/formato'

const NIVEL: Record<string, string> = { CRITICO: 'Crítico', ALTO: 'Alto', MEDIO: 'Medio', BAJO: 'Bajo' }

const chip = (act: boolean, extra = '') =>
  `min-h-[30px] whitespace-nowrap rounded-full border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-acento ${extra} ${act ? 'border-plugin-acento bg-plugin-acento text-white' : 'border-plugin-input bg-white text-plugin-texto hover:bg-plugin-tinte'}`

export default function Buscador({ actual, onElegir, inputRef }: { actual: string; onElegir: (id: string) => void; inputRef: RefObject<HTMLInputElement> }) {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [sel, setSel] = useState(-1)
  const [rojas, setRojas] = useState(false)
  const sug = useClientes({ q: q.trim(), limit: 8 })
  const alertas = useClientes({ solo_alerta: true, limit: 8 })
  const dest = useDestacados()
  const elegir = (id: string) => { onElegir(id.trim()); setQ(''); setAbierto(false); setSel(-1) }
  const items = sug.data?.items ?? []
  const lista = abierto && !!q.trim()
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { setAbierto(false); setSel(-1) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); setAbierto(true)
      if (items.length) setSel((sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 relative z-10 border-b border-plugin-borde bg-white/60 px-3 sm:px-4 py-2.5 backdrop-blur-md">
      <form
        className="relative flex w-full items-center gap-2 sm:w-auto"
        onSubmit={(e) => { e.preventDefault(); if (lista && items[sel]) elegir(items[sel].id); else if (q.trim()) elegir(q) }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setAbierto(false); setSel(-1) } }}
      >
        <div className="flex h-[34px] min-w-0 flex-1 items-center sm:w-[300px] sm:flex-none gap-2 rounded-md border border-plugin-input bg-white px-2.5 focus-within:outline-2 focus-within:outline-plugin-acento">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-plugin-suave">
            <circle cx="11" cy="11" r="7" /><line x1="16.5" y1="16.5" x2="21" y2="21" />
          </svg>
          <label htmlFor="buscar-id" className="sr-only">Buscar cliente por ID</label>
          <input id="buscar-id" ref={inputRef} role="combobox" aria-expanded={lista} aria-controls="sugerencias-id" aria-autocomplete="list" aria-activedescendant={lista && sel >= 0 ? `sug-${sel}` : undefined}
            value={q} onChange={(e) => { setQ(e.target.value); setAbierto(true); setSel(-1) }} onFocus={() => setAbierto(true)} onKeyDown={teclas}
            placeholder="Buscar cliente por ID (ej. DL74…)" autoComplete="off"
            className="w-full min-w-0 bg-transparent font-mono text-[13px] text-plugin-texto outline-none placeholder:text-plugin-suave" />
        </div>
        <button type="submit" className="h-[34px] shrink-0 rounded-md bg-plugin-acento px-3.5 text-[13px] font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-acento">Buscar</button>
        {lista && (
          <ul id="sugerencias-id" role="listbox" aria-label="Sugerencias de clientes" className="absolute left-0 top-[38px] z-20 w-full sm:w-[300px] overflow-hidden rounded-md border border-plugin-input bg-white py-1 shadow-lg">
            {items.map((c, i) => (
              <li key={c.id} id={`sug-${i}`} role="option" aria-selected={i === sel} onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(c.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-[13px] ${i === sel ? 'bg-plugin-tinte' : 'hover:bg-plugin-tinte'}`}>
                <span className="font-mono">{c.id}</span>
                <span className="text-xs text-plugin-suave">{pct(c.p_v9)} · {NIVEL[c.nivel]}</span>
              </li>
            ))}
            {items.length === 0 && !sug.isFetching && <li role="option" aria-selected="false" aria-disabled="true" className="px-2.5 py-1.5 text-[13px] text-plugin-suave">Sin clientes con ese ID</li>}
          </ul>
        )}
      </form>
      <div className="scroll-oculto -mx-3 flex w-[calc(100%+1.5rem)] flex-nowrap items-center gap-1.5 overflow-x-auto px-3 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0" aria-label="Casos destacados">
        <span className="hidden text-xs sm:inline font-medium text-plugin-suave">Casos:</span>
        {dest.data?.map((d) => (
          <button key={d.id} type="button" title={d.descripcion} aria-pressed={d.id === actual} onClick={() => elegir(d.id)} className={chip(d.id === actual)}>{d.titulo}</button>
        ))}
      </div>
      <button type="button" role="switch" aria-checked={rojas} onClick={() => setRojas(!rojas)}
        className="ml-auto flex min-h-[34px] shrink-0 items-center gap-2 text-[13px] focus-visible:outline-2 focus-visible:outline-plugin-acento">
        <span className={`relative h-5 w-9 rounded-full ${rojas ? 'bg-critico' : 'bg-plugin-input'}`}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white ${rojas ? 'left-[18px]' : 'left-0.5'}`} />
        </span>
        Solo alerta roja
      </button>
      {rojas && (
        <div className="flex w-full flex-wrap gap-1.5" aria-label="Clientes en alerta roja">
          {alertas.data?.items.map((c) => (
            <button key={c.id} type="button" onClick={() => elegir(c.id)} className={chip(c.id === actual, 'font-mono')}>{c.id} · {pct(c.p_v9)}</button>
          ))}
          {alertas.data?.items.length === 0 && <Vacio compacto texto="Sin clientes en alerta roja." />}
        </div>
      )}
    </div>
  )
}
