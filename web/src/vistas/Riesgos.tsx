import { useCallback, useState } from 'react'
import { useGobernanza } from '../api/hooks'
import { Aviso } from '../componentes/Aviso'
import { Card, Overline, SectionTitle } from '../componentes/ui'
import { Alertas } from './riesgos/Alertas'
import { CargaLote } from './riesgos/CargaLote'
import { FlujoMensual } from './riesgos/FlujoMensual'
import { Lift, Tabla } from './riesgos/Metricas'
import { Sesgos } from './riesgos/Sesgos'
import { UsoResponsable } from './riesgos/UsoResponsable'

function Panel({ titulo, children, className = '', extra }: { titulo: string; children: React.ReactNode; className?: string; extra?: React.ReactNode }) {
  return (
    <Card className={`min-w-0 px-4 py-4 sm:px-5 sm:py-[18px] ${className}`}>
      <section aria-label={titulo}>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <SectionTitle>{titulo}</SectionTitle>
          {extra && <div className="ml-auto text-xs text-plugin-suave">{extra}</div>}
        </div>
        {children}
      </section>
    </Card>
  )
}

const Esqueleto = ({ h }: { h: number }) => <div className="animate-pulse rounded-lg bg-plugin-esqueleto" style={{ height: h }} />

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
    <div className="mx-auto flex max-w-[1366px] flex-col gap-3 px-3 pb-7 pt-3 sm:gap-4 sm:px-6 sm:pt-5">
      <div>
        <Overline>Riesgos y TI</Overline>
        <h1 className="mt-0.5 font-display text-[22px] sm:text-[26px] font-semibold tracking-[-0.01em]">Operación mensual y uso responsable</h1>
      </div>
      <Card className="px-4 py-4 sm:px-5 sm:py-[18px]"><FlujoMensual activo={activo} completos={completos} /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel titulo="Carga de lote"><CargaLote onProgreso={onProgreso} /></Panel>
        <Panel titulo="Alertas de calidad">
          {g.isPending ? <Esqueleto h={140} /> : g.error ? <Aviso mensaje={g.error.message} onReintentar={() => g.refetch()} /> : <Alertas alertas={g.data.alertas} />}
        </Panel>
      </div>
      {g.error ? null : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Panel titulo="¿El modelo trata igual a todos?">{g.isPending ? <Esqueleto h={250} /> : <Sesgos sesgos={g.data.sesgos} />}</Panel>
            <UsoResponsable />
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            <Panel titulo="Precisión del modelo por versión">{g.isPending ? <Esqueleto h={150} /> : <Tabla g={g.data} />}</Panel>
            <Panel titulo="Créditos reales encontrados según cuántos clientes se llaman (datos de agosto)">{g.isPending ? <Esqueleto h={250} /> : <Lift g={g.data} />}</Panel>
          </div>
        </>
      )}
      {g.error && <UsoResponsable />}
    </div>
  )
}
