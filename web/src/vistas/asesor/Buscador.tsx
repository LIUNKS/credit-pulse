import { useState } from 'react'
import { useClientes, useDestacados } from '../../api/hooks'
import { Vacio } from '../../componentes/Vacio'
import { pct } from '../../lib/formato'

const chip = (act: boolean, extra = '') =>
  `min-h-[30px] rounded-full border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-acento ${extra} ${act ? 'border-plugin-acento bg-plugin-acento text-white' : 'border-plugin-input bg-white text-plugin-texto hover:bg-plugin-tinte'}`

export default function Buscador({ actual, onElegir }: { actual: string; onElegir: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [rojas, setRojas] = useState(false)
  const sug = useClientes({ q: q.trim(), limit: 8 })
  const alertas = useClientes({ solo_alerta: true, limit: 8 })
  const dest = useDestacados()
  const elegir = (id: string) => { onElegir(id.trim()); setQ('') }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-plugin-borde bg-white px-4 py-2.5">
      <form
        className="flex h-[34px] w-[260px] items-center gap-2 rounded-md border border-plugin-input bg-white px-2.5 focus-within:outline-2 focus-within:outline-plugin-acento"
        onSubmit={(e) => { e.preventDefault(); if (q.trim()) elegir(q) }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-plugin-suave">
          <circle cx="11" cy="11" r="7" /><line x1="16.5" y1="16.5" x2="21" y2="21" />
        </svg>
        <label htmlFor="buscar-id" className="sr-only">Buscar por ID de cliente</label>
        <input id="buscar-id" list="sugerencias-id" value={q} onChange={(e) => setQ(e.target.value)} placeholder={actual || 'ID_REGISTRO'} autoComplete="off"
          className="w-full bg-transparent font-mono text-[13px] text-plugin-texto outline-none placeholder:text-plugin-suave" />
        <datalist id="sugerencias-id">
          {q.trim() && sug.data?.items.map((c) => <option key={c.id} value={c.id}>{pct(c.p_v9)} · {c.nivel}</option>)}
        </datalist>
      </form>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Casos destacados">
        <span className="text-xs font-medium text-plugin-suave">Casos:</span>
        {dest.data?.map((d) => (
          <button key={d.id} type="button" title={d.descripcion} aria-pressed={d.id === actual} onClick={() => elegir(d.id)} className={chip(d.id === actual)}>{d.titulo}</button>
        ))}
      </div>
      <button type="button" role="switch" aria-checked={rojas} onClick={() => setRojas(!rojas)}
        className="ml-auto flex min-h-[34px] items-center gap-2 text-[13px] focus-visible:outline-2 focus-visible:outline-plugin-acento">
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
