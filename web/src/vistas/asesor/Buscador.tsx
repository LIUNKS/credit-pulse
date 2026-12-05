import { useState } from 'react'
import { useClientes, useDestacados } from '../../api/hooks'
import { pct } from '../../lib/formato'

const chip = (act: boolean) =>
  `rounded-full border px-3 py-0.5 text-xs focus-visible:outline-2 focus-visible:outline-plugin-primario ${act ? 'border-plugin-primario bg-plugin-primario text-white' : 'border-plugin-borde bg-white hover:bg-plugin-fondo'}`

export default function Buscador({ actual, onElegir }: { actual: string; onElegir: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [rojas, setRojas] = useState(false)
  const sug = useClientes({ q: q.trim(), limit: 8 })
  const alertas = useClientes({ solo_alerta: true, limit: 8 })
  const dest = useDestacados()
  const elegir = (id: string) => { onElegir(id.trim()); setQ('') }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-plugin-borde bg-white px-5 py-2">
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) elegir(q) }}>
        <label htmlFor="buscar-id" className="text-xs font-semibold text-plugin-suave">ID cliente</label>
        <input id="buscar-id" list="sugerencias-id" value={q} onChange={(e) => setQ(e.target.value)} placeholder="DL1000000…" autoComplete="off"
          className="w-44 rounded border border-plugin-borde px-2 py-1 font-mono text-sm focus-visible:outline-2 focus-visible:outline-plugin-primario" />
        <datalist id="sugerencias-id">
          {q.trim() && sug.data?.items.map((c) => <option key={c.id} value={c.id}>{pct(c.p_v9)} · {c.nivel}</option>)}
        </datalist>
        <button className="rounded bg-plugin-primario px-3 py-1 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-plugin-acento">Buscar</button>
      </form>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Casos destacados">
        <span className="text-xs text-plugin-suave">Casos:</span>
        {dest.data?.map((d) => (
          <button key={d.id} title={d.descripcion} onClick={() => elegir(d.id)} className={chip(d.id === actual)}>{d.titulo}</button>
        ))}
      </div>
      <label className="ml-auto flex items-center gap-1.5 text-xs">
        <input type="checkbox" checked={rojas} onChange={(e) => setRojas(e.target.checked)} className="accent-critico" />
        Solo alerta roja
      </label>
      {rojas && (
        <div className="flex w-full flex-wrap gap-1.5" aria-label="Clientes en alerta roja">
          {alertas.data?.items.map((c) => (
            <button key={c.id} onClick={() => elegir(c.id)} className={`font-mono ${chip(c.id === actual)}`}>{c.id} · {pct(c.p_v9)}</button>
          ))}
          {alertas.data?.items.length === 0 && <span className="text-xs text-plugin-suave">Sin clientes en alerta roja.</span>}
        </div>
      )}
    </div>
  )
}
