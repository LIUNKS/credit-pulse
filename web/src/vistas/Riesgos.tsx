import { useCallback, useState } from 'react'
import { useGobernanza } from '../api/hooks'
import { Aviso } from '../componentes/Aviso'
import { Alertas } from './riesgos/Alertas'
import { CargaLote } from './riesgos/CargaLote'
import { FlujoMensual } from './riesgos/FlujoMensual'
import { Metricas } from './riesgos/Metricas'
import { Sesgos } from './riesgos/Sesgos'
import { UsoResponsable } from './riesgos/UsoResponsable'

function Panel({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded border border-plugin-borde bg-plugin-panel p-3">
      <h2 className="mb-2 text-sm font-semibold text-plugin-primario">{titulo}</h2>
      {children}
    </section>
  )
}

const Esqueleto = ({ h }: { h: number }) => <div className="animate-pulse rounded bg-plugin-borde/60" style={{ height: h }} />

export default function Riesgos() {
  const g = useGobernanza()
  const [activo, setActivo] = useState(-1)
  const [completos, setCompletos] = useState(0)
  // progreso 0..1 -> pasos 2..4 (calidad, scoring, plug-in) se iluminan en secuencia
  const onProgreso = useCallback((p: number | null, listo: boolean) => {
    if (p !== null) { setActivo(Math.min(3, 1 + Math.floor(p * 3))); setCompletos(Math.min(4, 1 + Math.floor(p * 3))) }
    else { setActivo(-1); setCompletos(listo ? 5 : 0) }
  }, [])

  return (
    <div className="mx-auto max-w-[1280px] space-y-3 p-4">
      <Panel titulo="Flujo mensual"><FlujoMensual activo={activo} completos={completos} /></Panel>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-3">
          <Panel titulo="Carga de lote"><CargaLote onProgreso={onProgreso} /></Panel>
          <Panel titulo="Uso responsable"><UsoResponsable /></Panel>
        </div>
        <Panel titulo="Alertas de calidad">
          {g.isPending ? <Esqueleto h={140} /> : g.error ? <Aviso mensaje={g.error.message} onReintentar={() => g.refetch()} /> : <Alertas alertas={g.data.alertas} />}
        </Panel>
      </div>
      {g.error ? null : (
        <div className="grid grid-cols-2 gap-3">
          <Panel titulo="Métricas del modelo">{g.isPending ? <Esqueleto h={300} /> : <Metricas g={g.data} />}</Panel>
          <Panel titulo="Sesgos">{g.isPending ? <Esqueleto h={300} /> : <Sesgos sesgos={g.data.sesgos} />}</Panel>
        </div>
      )}
    </div>
  )
}
