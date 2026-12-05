import { useState } from 'react'
import type { Plugin as P } from '../../api/tipos'
import { cuota } from '../../lib/finanzas'
import Factores from './Factores'
import Guion from './Guion'
import Semaforo from './Semaforo'
import WhatIf from './WhatIf'

const Sec = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section className="border-t border-plugin-borde pt-2.5">
    <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-plugin-suave">{t}</h3>
    {children}
  </section>
)

// Se monta con key={id}: el What-If arranca en la contraoferta de cada cliente.
export default function Plugin({ id, p }: { id: string; p: P }) {
  const c = p.contraoferta
  const [tasa, setTasa] = useState(c.tasa_actual)
  const [monto, setMonto] = useState(c.ticket_estimado)
  return (
    <aside aria-label="Plug-in CreditPulse v9" className="space-y-2.5 rounded-lg border border-plugin-borde bg-plugin-panel p-4 shadow-lg transition duration-500 ease-out starting:translate-x-10 starting:opacity-0 motion-reduce:transition-none">
      <div className="-mx-4 -mt-4 flex items-center gap-2 rounded-t-lg bg-plugin-primario px-4 py-1.5 text-sm font-semibold text-white">
        <span className="h-2 w-2 rounded-full bg-plugin-acento" /> CreditPulse v9
      </div>
      <Semaforo p={p} />
      <Sec t="Por qué este score"><Factores f={p.factores} /></Sec>
      <Sec t="Simulador What-If"><WhatIf c={c} tasa={tasa} monto={monto} onTasa={setTasa} onMonto={setMonto} /></Sec>
      <Sec t="Guion en 1 clic"><Guion id={id} motivo={p.motivo} tasa={tasa} monto={monto} cuota={cuota(monto, tasa, c.plazo_meses)} plazo={c.plazo_meses} /></Sec>
    </aside>
  )
}
