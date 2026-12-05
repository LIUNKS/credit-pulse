import { useState, type ReactNode } from 'react'
import type { Plugin as P } from '../../api/tipos'
import { cuota } from '../../lib/finanzas'
import Factores from './Factores'
import Guion from './Guion'
import Semaforo, { Accion } from './Semaforo'
import WhatIf from './WhatIf'

/** Marco del plug-in: cabecera + estado de acople. */
export function Marco({ id, acoplado, children }: { id: string; acoplado: boolean; children: ReactNode }) {
  return (
    <aside aria-label="Plug-in CreditPulse (versión final)" className="relative flex min-w-0 flex-[999_1_560px] flex-col overflow-hidden rounded-xl border border-plugin-borde bg-plugin-panel shadow-card transition duration-500 ease-out starting:translate-x-10 starting:opacity-0 motion-reduce:transition-none">
      <div className="flex items-center gap-2.5 border-b border-plugin-esqueleto px-3.5 py-2">
        <img src="/assets/logo-creditpulse-icon.svg" alt="" className="h-6 w-6" />
        <span className="font-display text-[15px] font-semibold">CreditPulse (versión final)</span>
        <span className="text-xs text-plugin-suave">acoplado a SISCORE · ID {id}</span>
        <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-plugin-acento">
          <span className={`h-[7px] w-[7px] rounded-full ${acoplado ? 'bg-plugin-acento' : 'bg-plugin-grafico2'}`} />
          {acoplado ? 'Acoplado' : 'Desacoplado'}
        </span>
      </div>
      {children}
    </aside>
  )
}

// Se monta con key={id}: el What-If arranca en la contraoferta de cada cliente.
export default function Plugin({ id, p }: { id: string; p: P }) {
  const c = p.contraoferta
  const [tasa, setTasa] = useState(c.tasa_actual)
  const [monto, setMonto] = useState(c.ticket_estimado)
  return (
    <Marco id={id} acoplado>
      <div className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3 px-3.5 py-3">
        <div className="flex min-w-0 flex-col gap-2.5">
          <Semaforo p={p} />
          <Accion motivo={p.motivo} />
          <Factores f={p.factores} />
        </div>
        <div className="flex min-w-0 flex-col gap-2.5">
          <WhatIf c={c} tasa={tasa} monto={monto} onTasa={setTasa} onMonto={setMonto} />
          <Guion id={id} motivo={p.motivo} tasa={tasa} monto={monto} cuota={cuota(monto, tasa, c.plazo_meses)} plazo={c.plazo_meses} />
        </div>
      </div>
    </Marco>
  )
}
