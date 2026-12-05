import { useEffect, useMemo, useState } from 'react'
import { urlCampanaCsv } from '../api/cliente'
import { useCampana, useEstado, useListaCampana } from '../api/hooks'
import type { Motivo } from '../api/tipos'
import { Aviso } from '../componentes/Aviso'
import { Cargando } from '../componentes/Cargando'
import { puntosCaptura } from '../lib/listaCampana'
import { Overline } from '../componentes/ui'
import { SUPUESTOS } from '../supuestos'
import { Comparativa } from './campana/Comparativa'
import { Controles, type SupuestosUI } from './campana/Controles'
import { Kpis } from './campana/Kpis'
import { TablaTop } from './campana/TablaTop'

export default function Campana() {
  const [capacidad, setCapacidad] = useState(5000)
  const [debounced, setDebounced] = useState(5000)
  const [motivo, setMotivo] = useState<Motivo | null>(null)
  const [supuestos, setSupuestos] = useState<SupuestosUI>({
    tasaConversion: SUPUESTOS.tasaConversion, costoPorContacto: SUPUESTOS.costoPorContacto, margenNeto: SUPUESTOS.margenNeto,
  })

  // ponytail: la API acepta capacidad 1..100000; el tope real es el total de clientes del dataset.
  const total = Math.min(useEstado().data?.filas ?? 20000, 100000)
  // lotes chicos: permitir llamar a ~5% de la cartera para que se vea la priorización
  const minimo = total >= 20000 ? 1000 : Math.max(10, Math.round(total * 0.05))
  const cap = Math.min(capacidad, total) // si el dataset se achica (nuevo CSV), no pasamos del total

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(cap) }, 250)
    return () => clearTimeout(t)
  }, [cap])

  // lista completa del motivo (misma key que TablaTop si cap == total; si no, react-query la trae una vez)
  const lista = useListaCampana({ capacidad: total, motivo })
  const captura = useMemo(
    () => (lista.data ? { puntos: puntosCaptura(lista.data.map((f) => f.prob)), n: lista.data.length } : null),
    [lista.data],
  )

  const q = useCampana({ capacidad: debounced, motivo, limit: 1 })

  // contactos reales: la API recorta a min(capacidad, clientes del motivo) y lo devuelve en top.total
  const efectivo = q.data ? (q.data.top?.total ?? Math.min(q.data.capacidad, total)) : null
  const limitado = q.data && efectivo !== null && efectivo < q.data.capacidad
  // sin motivo la cartera es `total`; con motivo solo sabemos el tamaño si la capacidad lo superó
  const cartera = limitado ? efectivo : motivo ? null : total
  const casiToda = efectivo !== null && cartera !== null && efectivo >= 0.9 * cartera

  return (
    <div className="flex flex-col gap-4 px-3 pb-10 pt-4 sm:gap-6 sm:px-8 sm:pt-7 text-plugin-texto">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <Overline>Jefe comercial</Overline>
          <h1 className="mt-0.5 font-display text-[22px] sm:text-[26px] font-semibold tracking-[-0.01em]">Campaña del mes</h1>
        </div>
        <img src="/assets/ilustraciones/campana-hero.webp" alt="" aria-hidden="true" loading="lazy"
          className="ml-auto mr-2 hidden h-20 w-20 shrink-0 object-contain lg:block [filter:drop-shadow(0_0_20px_rgba(45,212,191,.25))]" />
        {/* sin imagen en pantallas chicas: el botón sigue a la derecha */}
        <span className="ml-auto lg:hidden" />
        <a href={urlCampanaCsv({ capacidad: debounced, motivo })} download
          className="flex min-h-11 items-center gap-2 rounded-md bg-plugin-acento px-[18px] text-sm font-semibold text-white hover:bg-plugin-acento-hover">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12" /><polyline points="7,10 12,15 17,10" /><path d="M4 19h16" />
          </svg>
          Descargar lista para CRM
        </a>
      </div>
      <Controles capacidad={cap} total={total} minimo={minimo} onCapacidad={setCapacidad} motivo={motivo}
        onMotivo={setMotivo} supuestos={supuestos} onSupuestos={setSupuestos} limitadoA={limitado ? efectivo : null} captura={captura} />
      {q.isError && <Aviso mensaje={q.error.message} onReintentar={() => q.refetch()} />}
      {!q.data && q.isPending && <Cargando texto="Calculando campaña…" />}
      {q.data && (
        <div className={`flex flex-col gap-4 sm:gap-6 ${q.isPlaceholderData ? 'opacity-70 transition-opacity' : ''}`}>
          <Kpis resultados={q.data.resultados} contactos={efectivo ?? 0} casiToda={casiToda} supuestos={supuestos} />
          <div className="flex flex-wrap items-stretch gap-4 sm:gap-6">
            <Comparativa resultados={q.data.resultados} contactos={efectivo ?? 0} supuestos={supuestos} />
            <TablaTop capacidad={debounced} motivo={motivo} />
          </div>
        </div>
      )}
    </div>
  )
}
