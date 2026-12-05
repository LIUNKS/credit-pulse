import { useEffect, useState } from 'react'
import { useCliente, useDestacados } from '../api/hooks'
import type { ClienteDetalle } from '../api/tipos'
import { Aviso } from '../componentes/Aviso'
import { useHash } from '../lib/useHash'
import Buscador from './asesor/Buscador'
import FichaCore from './asesor/FichaCore'
import Plugin from './asesor/Plugin'

const Esqueleto = ({ h }: { h: string }) => <div role="status" aria-label="Cargando" className={`animate-pulse rounded bg-plugin-borde ${h}`} />

export default function Asesor() {
  const { params } = useHash()
  const dest = useDestacados()
  const id = params.get('id') ?? dest.data?.[0]?.id ?? null
  const q = useCliente(id)
  const [previo, setPrevio] = useState<{ id: string; d: ClienteDetalle }>()
  const [activo, setActivo] = useState(false)
  useEffect(() => { if (q.data && id) setPrevio({ id, d: q.data }) }, [q.data, id])
  // 404: se conserva la ficha anterior
  const vista = q.data && id ? { id, d: q.data } : previo
  const no404 = q.error?.message
  return (
    <div>
      <Buscador actual={vista?.id ?? ''} onElegir={(x) => { location.hash = `asesor?id=${encodeURIComponent(x)}` }} />
      <div className="mx-auto max-w-[1500px] space-y-3 p-4">
        {q.error && (
          <Aviso
            mensaje={(q.error as { status?: number }).status === 404 ? `Cliente no encontrado: ${id}` : no404 ?? 'Error'}
            onReintentar={() => q.refetch()}
          />
        )}
        <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start gap-4">
          {vista ? <FichaCore c={vista.d.core} cargando={q.isFetching} /> : <Esqueleto h="h-[28rem]" />}
          {!vista ? (
            <Esqueleto h="h-[28rem]" />
          ) : activo ? (
            <Plugin key={vista.id} id={vista.id} p={vista.d.plugin} />
          ) : (
            <div className="flex h-full min-h-[20rem] flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-plugin-borde bg-plugin-panel p-6 text-center">
              <p className="text-sm text-plugin-suave">Este cliente solo muestra datos operativos del core.</p>
              <button onClick={() => setActivo(true)} className="rounded-lg bg-plugin-acento px-6 py-3 text-base font-bold text-plugin-primario shadow hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-primario">
                Activar CreditPulse v9
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
