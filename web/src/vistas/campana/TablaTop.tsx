import { useMemo, useState } from 'react'
import { useListaCampana } from '../../api/hooks'
import type { Motivo, Nivel } from '../../api/tipos'
import { Aviso } from '../../componentes/Aviso'
import { Cargando } from '../../componentes/Cargando'
import { Badge, Chip } from '../../componentes/ui'
import { Vacio } from '../../componentes/Vacio'
import { pct, soles } from '../../lib/formato'
import { filtrarOrdenar, NIVELES, RANGOS, resumirNiveles, type Orden, type RangoMonto } from '../../lib/listaCampana'
import { MOTIVOS } from './Controles'

export const POR_PAGINA = 50

interface Props { capacidad: number; motivo: Motivo | null }

const TITULO: Record<Nivel, string> = { CRITICO: 'Crítico', ALTO: 'Alto', MEDIO: 'Medio', BAJO: 'Bajo' }
const clase = (n: Nivel) => n.toLowerCase() as 'critico' | 'alto' | 'medio' | 'bajo'
const fmt = (n: number) => n.toLocaleString('en-US')
const th = 'border-b border-plugin-borde px-2.5 py-2 font-semibold'
const pag = 'h-8 rounded-md border border-plugin-input bg-white px-3 text-plugin-texto hover:bg-plugin-fondo disabled:opacity-40'

export function TablaTop({ capacidad, motivo }: Props) {
  const q = useListaCampana({ capacidad, motivo })
  const [niveles, setNiveles] = useState<Nivel[]>([])
  const [rango, setRango] = useState<RangoMonto>('todos')
  const [orden, setOrden] = useState<Orden>('prob')
  const [pagina, setPagina] = useState(0)
  const todas = q.data
  const conteo = useMemo(() => resumirNiveles(todas ?? []), [todas])
  const filas = useMemo(() => filtrarOrdenar(todas ?? [], niveles, rango, orden), [todas, niveles, rango, orden])
  const total = todas?.length ?? 0
  const montoFiltrado = filas.reduce((a, f) => a + f.monto, 0)
  const hayFiltro = niveles.length > 0 || rango !== 'todos'
  const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA))
  const actual = Math.min(pagina, paginas - 1) + 1
  const offset = (actual - 1) * POR_PAGINA
  const items = filas.slice(offset, offset + POR_PAGINA)
  const etq = (m: string) => MOTIVOS.find((x) => x.v === m)?.t ?? m
  const ir = (id: string) => { location.hash = '#asesor?id=' + id }
  const cambiar = (fn: () => void) => { fn(); setPagina(0) }
  const unico = total > 0 ? NIVELES.find((n) => conteo[n] === total) : undefined
  const desde = filas.length === 0 ? 0 : offset + 1
  const hasta = offset + items.length
  return (
    <section aria-label="Clientes a contactar" className="flex min-w-0 flex-[999_1_560px] flex-col rounded-xl border border-plugin-borde bg-plugin-panel px-4 py-4 sm:px-5 sm:py-[18px]">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-2.5">
        <h2 className="font-display text-[17px] font-semibold">Clientes a contactar</h2>
        <span className="text-xs text-plugin-suave">clic en una fila para abrir en Asesor</span>
      </div>
      {q.isError && <Aviso mensaje={q.error.message} onReintentar={() => q.refetch()} />}
      {!todas && q.isPending && <Cargando texto="Cargando la lista…" />}
      {todas && (
        <div className={`flex flex-col ${q.isPlaceholderData ? 'opacity-70 transition-opacity' : ''}`}>
          <div className="sm:hidden" aria-label="Resumen por nivel">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-plugin-esqueleto2" aria-hidden="true">
              {NIVELES.map((n) => <span key={n} className={{ CRITICO: "bg-critico", ALTO: "bg-alto", MEDIO: "bg-medio", BAJO: "bg-bajo" }[n]} style={{ width: `${total ? (conteo[n] / total) * 100 : 0}%` }} />)}
            </div>
            <p className="mt-1 text-[11px] text-plugin-suave">
              {NIVELES.map((n, i) => <span key={n}>{i > 0 && ' · '}{TITULO[n]} <b className="font-mono text-plugin-texto">{fmt(conteo[n])}</b></span>)}
            </p>
          </div>
          <div className="mb-1.5 hidden flex-wrap items-center gap-x-4 gap-y-1.5 sm:flex" aria-label="Resumen por nivel">
            {NIVELES.map((n) => (
              <span key={n} className={`flex items-center gap-1.5 text-xs ${conteo[n] === 0 ? 'opacity-40' : ''}`}>
                <Badge nivel={clase(n)}><span className="normal-case tracking-normal">{TITULO[n]}</span></Badge>
                <span className="font-mono font-semibold">{fmt(conteo[n])}</span>
                <span className="text-plugin-suave">({total ? Math.round((conteo[n] / total) * 100) : 0}%)</span>
              </span>
            ))}
          </div>
          <details className="mb-1 text-xs text-plugin-suave sm:hidden">
            <summary className="cursor-pointer font-semibold text-plugin-acento">¿Qué significa cada nivel?</summary>
            Crítico = 45% o más de probabilidad de tomar un crédito el próximo mes (o ingreso revaluado); Alto 28–45%; Medio 16–28%; Bajo &lt; 16%.
          </details>
          <p className="mb-1 hidden text-xs text-plugin-suave sm:block">
            Crítico = 45% o más de probabilidad de tomar un crédito el próximo mes (o ingreso revaluado); Alto 28–45%; Medio 16–28%; Bajo &lt; 16%.
          </p>
          {unico && NIVELES.indexOf(unico) < NIVELES.length - 1 && (
            <p className="mb-1 text-xs font-semibold text-plugin-texto">
              Toda la lista es {TITULO[unico]}: sube la capacidad para incluir clientes {TITULO[NIVELES[NIVELES.indexOf(unico) + 1]]}.
            </p>
          )}
          <div className="mb-2 mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="scroll-oculto flex items-center gap-2 overflow-x-auto sm:contents">
            {NIVELES.map((n) => (
              <Chip key={n} className="shrink-0 whitespace-nowrap" activo={niveles.includes(n)}
                onClick={() => cambiar(() => setNiveles((a) => (a.includes(n) ? a.filter((x) => x !== n) : [...a, n])))}>
                {TITULO[n]} ({fmt(conteo[n])})
              </Chip>
            ))}
            </div>
            <span className="mx-1 hidden h-5 w-px bg-plugin-borde sm:block" aria-hidden="true" />
            <div className="scroll-oculto flex items-center gap-2 overflow-x-auto sm:contents">
            {RANGOS.map((r) => (
              <Chip key={r.v} className="shrink-0 whitespace-nowrap" activo={rango === r.v} onClick={() => cambiar(() => setRango(r.v))}>{r.t}</Chip>
            ))}
            </div>
            <label className="hidden sm:ml-auto sm:flex sm:items-center sm:gap-1.5 text-xs text-plugin-suave">
              Ordenar por
              <select value={orden} onChange={(e) => cambiar(() => setOrden(e.target.value as Orden))}
                className="h-8 rounded-md border border-plugin-input bg-white px-2 text-plugin-texto">
                <option value="prob">Probabilidad ↓</option>
                <option value="monto">Monto ↓</option>
              </select>
            </label>
          </div>
          <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-plugin-suave">
            <span>Mostrando {fmt(filas.length)} de {fmt(total)} clientes · {soles(montoFiltrado)} de monto filtrado</span>
            {hayFiltro && (
              <button type="button" className="font-semibold text-plugin-acento underline"
                onClick={() => cambiar(() => { setNiveles([]); setRango('todos') })}>Limpiar filtros</button>
            )}
            <label className="ml-auto flex items-center gap-1.5 sm:hidden text-xs text-plugin-suave">
              Ordenar por
              <select value={orden} onChange={(e) => cambiar(() => setOrden(e.target.value as Orden))}
                className="h-8 rounded-md border border-plugin-input bg-white px-2 text-plugin-texto">
                <option value="prob">Probabilidad ↓</option>
                <option value="monto">Monto ↓</option>
              </select>
            </label>
          </div>
      <div className="max-h-[420px] overflow-auto sm:hidden">
        <ul className="m-0 list-none p-0">
          {items.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => ir(c.id)} className="block w-full border-b border-plugin-esqueleto2 px-1 py-2 text-left hover:bg-plugin-tinte focus:bg-plugin-tinte">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[13px] font-medium text-plugin-acento">{c.id}</span>
                  <Badge nivel={clase(c.nivel)}><span className="normal-case tracking-normal">{TITULO[c.nivel]}</span></Badge>
                </span>
                <span className="mt-0.5 block text-xs text-plugin-suave">
                  <span className="font-mono text-plugin-texto">{pct(c.prob)}</span> · {etq(c.motivo)} · <span className="font-mono text-plugin-texto">{soles(c.monto)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {items.length === 0 && <Vacio texto="Sin clientes para esta selección." />}
      </div>
      <div className="hidden max-h-[420px] overflow-auto sm:block">
        <table className="w-full min-w-[520px] border-collapse text-[13px]">
          <thead className="sticky top-0 bg-plugin-panel">
            <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-plugin-suave">
              <th scope="col" className={th}>Cliente</th>
              <th scope="col" className={`${th} text-right`}>Probabilidad</th>
              <th scope="col" className={th}>Nivel</th>
              <th scope="col" className={th}>Motivo</th>
              <th scope="col" className={`${th} text-right`}>Monto estimado</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} tabIndex={0} onClick={() => ir(c.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') ir(c.id) }}
                className="cursor-pointer hover:bg-plugin-tinte focus:bg-plugin-tinte">
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px] font-mono font-medium text-plugin-acento">{c.id}</td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px] text-right font-mono">{pct(c.prob)}</td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px]"><Badge nivel={clase(c.nivel)}><span className="normal-case tracking-normal">{TITULO[c.nivel]}</span></Badge></td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px]">{etq(c.motivo)}</td>
                <td className="border-b border-plugin-esqueleto2 px-2.5 py-[7px] text-right font-mono">{soles(c.monto)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <Vacio texto="Sin clientes para esta selección." />}
      </div>
      <nav aria-label="Paginación" className="mt-auto flex items-center gap-1.5 pt-3 text-xs text-plugin-suave">
        <span className="mr-auto">{fmt(desde)}–{fmt(hasta)} de {fmt(filas.length)}</span>
        <button type="button" aria-label="Página anterior" disabled={actual <= 1} onClick={() => setPagina(actual - 2)} className={pag}>‹</button>
        <span>Página {actual} de {paginas}</span>
        <button type="button" aria-label="Página siguiente" disabled={actual >= paginas} onClick={() => setPagina(actual)} className={pag}>›</button>
      </nav>
      </div>
      )}
    </section>
  )
}
