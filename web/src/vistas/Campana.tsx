import { useEffect, useState } from 'react'
import { urlCampanaCsv } from '../api/cliente'
import { useCampana } from '../api/hooks'
import type { Motivo } from '../api/tipos'
import { Aviso } from '../componentes/Aviso'
import { Cargando } from '../componentes/Cargando'
import { SUPUESTOS } from '../supuestos'
import { Comparativa } from './campana/Comparativa'
import { Controles, type SupuestosUI } from './campana/Controles'
import { Kpis } from './campana/Kpis'
import { POR_PAGINA, TablaTop } from './campana/TablaTop'

export default function Campana() {
  const [capacidad, setCapacidad] = useState(5000)
  const [debounced, setDebounced] = useState(5000)
  const [motivo, setMotivo] = useState<Motivo | null>(null)
  const [offset, setOffset] = useState(0)
  const [supuestos, setSupuestos] = useState<SupuestosUI>({
    tasaConversion: SUPUESTOS.tasaConversion, costoPorContacto: SUPUESTOS.costoPorContacto,
  })

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(capacidad); setOffset(0) }, 250)
    return () => clearTimeout(t)
  }, [capacidad])

  const q = useCampana({ capacidad: debounced, motivo, offset, limit: POR_PAGINA })

  return (
    <div className="space-y-3 bg-plugin-fondo p-4 text-plugin-texto">
      <Controles capacidad={capacidad} onCapacidad={setCapacidad} motivo={motivo}
        onMotivo={(m) => { setMotivo(m); setOffset(0) }} supuestos={supuestos} onSupuestos={setSupuestos} />
      {q.isError && <Aviso mensaje={q.error.message} onReintentar={() => q.refetch()} />}
      {!q.data && q.isPending && <Cargando texto="Calculando campaña…" />}
      {q.data && (
        <div className={q.isPlaceholderData ? 'opacity-70 transition-opacity' : ''}>
          <div className="space-y-3">
            <Kpis resultados={q.data.resultados} capacidad={q.data.capacidad} supuestos={supuestos} />
            <div className="grid grid-cols-[2fr_3fr] gap-3">
              <Comparativa resultados={q.data.resultados} />
              <TablaTop top={q.data.top} offset={offset} onOffset={setOffset}
                csv={urlCampanaCsv({ capacidad: debounced, motivo })} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
