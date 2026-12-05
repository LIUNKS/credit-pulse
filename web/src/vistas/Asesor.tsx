import { useEffect, useRef, useState } from 'react'
import { useCliente, useDestacados } from '../api/hooks'
import type { ClienteDetalle } from '../api/tipos'
import { Aviso } from '../componentes/Aviso'
import { Boton } from '../componentes/ui'
import { useHash } from '../lib/useHash'
import Buscador from './asesor/Buscador'
import FlujoNodos from './asesor/FlujoNodos'
import FichaCore from './asesor/FichaCore'
import Plugin, { Marco } from './asesor/Plugin'

const Cargando = ({ cls }: { cls: string }) => (
  <div role="status" aria-label="Cargando" aria-busy="true" className={`flex flex-col gap-2.5 rounded-xl border border-plugin-borde bg-plugin-panel p-4 sm:p-5 ${cls}`}>
    <span className="block h-12 w-[45%] animate-pulse rounded-md bg-plugin-esqueleto" />
    <span className="block h-2 w-full animate-pulse rounded-sm bg-plugin-esqueleto" />
    <span className="block h-3.5 w-[70%] animate-pulse rounded-sm bg-plugin-esqueleto2" />
    <span className="block h-3.5 w-[85%] animate-pulse rounded-sm bg-plugin-esqueleto2" />
    <span className="block h-3.5 w-[60%] animate-pulse rounded-sm bg-plugin-esqueleto2" />
  </div>
)

export default function Asesor() {
  const { params } = useHash()
  const dest = useDestacados()
  const id = params.get('id') ?? dest.data?.[0]?.id ?? null
  const q = useCliente(id)
  const [previo, setPrevio] = useState<{ id: string; d: ClienteDetalle }>()
  const buscarRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const f3 = (e: KeyboardEvent) => { if (e.key === 'F3') { e.preventDefault(); buscarRef.current?.focus() } }
    window.addEventListener('keydown', f3)
    return () => window.removeEventListener('keydown', f3)
  }, [])
  const [activo, setActivo] = useState(false)
  useEffect(() => { if (q.data && id) setPrevio({ id, d: q.data }) }, [q.data, id])
  // 404: se conserva la ficha anterior
  const vista = q.data && id ? { id, d: q.data } : previo
  const no404 = q.error?.message
  // Estado del What-If: se reinicia a la contraoferta al cambiar de cliente.
  const [sim, setSim] = useState<{ id: string; tasa: number; monto: number }>()
  const co = vista?.d.plugin.contraoferta
  const tasa = sim && sim.id === vista?.id ? sim.tasa : co?.tasa_actual ?? 0
  const monto = sim && sim.id === vista?.id ? sim.monto : co?.ticket_estimado ?? 0
  const onTasa = (x: number) => vista && setSim({ id: vista.id, tasa: x, monto })
  const onMonto = (x: number) => vista && setSim({ id: vista.id, tasa, monto: x })
  return (
    <div>
      <Buscador inputRef={buscarRef} actual={vista?.id ?? ''} onElegir={(x) => { location.hash = `asesor?id=${encodeURIComponent(x)}` }} />
      {q.error && (
        <Aviso
          mensaje={(q.error as { status?: number }).status === 404 ? `Cliente no encontrado: ${id}` : no404 ?? 'Error'}
          onReintentar={() => q.refetch()}
        />
      )}
      <div className="flex flex-wrap items-stretch gap-3 px-3 pb-6 pt-3 sm:gap-5 sm:px-6 sm:pt-5">
        {vista ? <FichaCore c={vista.d.core} cargando={q.isFetching} activo={activo} onToggle={() => setActivo(!activo)} onRefrescar={() => void q.refetch()} /> : <Cargando cls="min-w-0 max-w-[520px] flex-[1_1_470px]" />}
        {!vista ? (
          <Cargando cls="min-w-0 flex-[999_1_560px]" />
        ) : activo ? (
          <Plugin key={vista.id} id={vista.id} p={vista.d.plugin} tasa={tasa} monto={monto} onTasa={onTasa} onMonto={onMonto} />
        ) : (
          <Marco id={vista.id} acoplado={false}>
            <div className="m-4 flex flex-1 flex-col items-center justify-center gap-5 rounded-xl border-2 border-dashed border-plugin-grafico1 p-4 sm:p-8 text-center">
              <img src="/assets/ilustraciones/plugin-vacio.webp" alt="" aria-hidden="true" loading="lazy" className="h-44 w-auto" />
              <div className="font-display text-xl font-semibold">Score, acción y guion sobre este mismo cliente</div>
              <p className="max-w-[420px] text-sm text-plugin-suave">CreditPulse lee solo el ID_REGISTRO y los campos visibles del Core. No modifica datos del sistema.</p>
              <Boton onClick={() => setActivo(true)} className="min-h-11 px-[22px] text-[15px]">Activar CreditPulse (versión final)</Boton>
            </div>
          </Marco>
        )}
      </div>
      {vista && activo && <FlujoNodos d={vista.d} tasa={tasa} monto={monto} />}
    </div>
  )
}
