import { useMemo, useState, type ReactNode } from 'react'
import { Background, BackgroundVariant, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { ClienteDetalle, Nivel } from '../../api/tipos'
import { pct, soles } from '../../lib/formato'
import { simular } from '../../lib/finanzas'
import { MOTIVO } from './Semaforo'

// Solo lectura: diagrama explicativo, sin edición ni arrastre.
const calif = (v: string) => {
  const t = (v || '').replace(/^\d+\./, '')
  return !t ? '—' : t.length <= 3 ? t : t.charAt(0) + t.slice(1).toLowerCase()
}
const PASTILLA: Record<Nivel, string> = { CRITICO: 'bg-critico text-white', ALTO: 'bg-alto text-white', MEDIO: 'bg-medio text-medio-texto', BAJO: 'bg-bajo text-white' }

const Fila = ({ k, v, cls = '' }: { k: string; v: ReactNode; cls?: string }) => (
  <div className="flex items-baseline justify-between gap-2 py-[3px] text-xs">
    <span className="text-plugin-suave">{k}</span>
    <span className={`font-mono font-medium tabular-nums ${cls}`}>{v}</span>
  </div>
)

const manija = '!h-3 !w-3 !border-2 !border-white !bg-plugin-acento'

type Datos = { t: string; i: number; ent: boolean; sal: boolean; cuerpo: ReactNode }
function NodoFlujo({ data }: NodeProps<Node<Datos>>) {
  const { t, i, ent, sal, cuerpo } = data
  return (
    <div style={{ animationDelay: `${i * 120}ms` }} className="flujo-nodo w-[230px] rounded-lg border border-plugin-borde bg-white shadow-card">
      <div className="rounded-t-lg bg-plugin-primario px-3 py-1.5 font-display text-[13px] font-semibold text-plugin-sobre-ink">{t}</div>
      <div className="px-3 py-2">{cuerpo}</div>
      {ent && <Handle type="target" position={Position.Left} className={manija} style={{ top: 16 }} />}
      {sal && <Handle type="source" position={Position.Right} className={manija} style={{ top: 16 }} />}
    </div>
  )
}
const tipos = { paso: NodoFlujo }

export default function FlujoNodos({ d, tasa, monto }: { d: ClienteDetalle; tasa: number; monto: number }) {
  const { core: c, plugin: p } = d
  const [abierto, setAbierto] = useState(true)
  const reducido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const o = p.contraoferta
  const s = simular(o, tasa, monto)

  const nodos: { t: string; puertos: 'in' | 'out' | 'ambos' | 'in2'; cuerpo: ReactNode }[] = [
    { t: 'Datos del Core', puertos: 'out', cuerpo: <>
      <Fila k="Ingreso" v={soles(c.ingreso)} />
      <Fila k="Deuda otras entidades" v={soles(c.deuda_otras_entidades)} />
      <Fila k="Uso de tarjetas" v={soles(c.uso_tarjetas_rcc)} />
      <Fila k="Avance de cuotas" v={pct(c.avance_cuotas)} />
      <Fila k="Calificación SBS" v={calif(c.calificacion_rcc)} />
    </> },
    { t: 'Modelo CreditPulse', puertos: 'ambos', cuerpo: <>
      <div className="flex items-center gap-2">
        <span className="font-display text-2xl font-bold sm:text-3xl tabular-nums">{pct(p.p_v9)}</span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${PASTILLA[p.nivel]}`}>{p.nivel === 'CRITICO' ? 'CRÍTICO' : p.nivel}</span>
      </div>
      <div className="mt-1 text-[11px] text-plugin-suave">prob. de nuevo crédito · próximo mes</div>
      <Fila k="Versión inicial" v={pct(p.p_v1)} />
    </> },
    { t: 'Factores principales', puertos: 'ambos', cuerpo: (
      <ul>
        {p.factores.slice(0, 3).map((x) => (
          <li key={x.texto} className="flex items-start gap-1.5 py-[3px] text-xs">
            <span aria-label={x.signo > 0 ? 'Aumenta' : 'Reduce'} className={`font-bold ${x.signo > 0 ? 'text-critico' : 'text-bajo'}`}>{x.signo > 0 ? '↑' : '↓'}</span>
            <span className="line-clamp-2 min-w-0 flex-1" title={x.texto}>{x.texto}</span>
            <span className="font-mono text-[11px] text-plugin-suave">{x.signo > 0 ? '+' : '−'}{x.peso.toFixed(2)}</span>
          </li>
        ))}
      </ul>
    ) },
    { t: 'Acción recomendada', puertos: 'ambos', cuerpo: <>
      <div className="font-display text-lg font-semibold leading-tight">{MOTIVO[p.motivo]}</div>
      {p.alerta_roja && <div className="mt-2 rounded-md bg-critico px-2 py-1 text-xs font-semibold text-white">Alerta Roja · Re-evaluación de ingreso</div>}
    </> },
    { t: 'Oferta', puertos: 'ambos', cuerpo: <>
      <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${s.rentable ? 'bg-plugin-acento' : 'bg-critico'}`}>{s.rentable ? 'RENTABLE' : 'NO RENTABLE'}</span>
      <Fila k="Tasa (TEA)" v={pct(tasa)} />
      <Fila k="Monto" v={soles(monto)} />
      <Fila k={`Cuota (${o.plazo_meses} m)`} v={soles(s.cuota)} />
      <Fila k="Margen" v={`${s.margen < 0 ? '−' : ''}${soles(Math.abs(s.margen))}`} cls={s.rentable ? 'text-bajo' : 'text-critico'} />
    </> },
    { t: 'Guion', puertos: 'in2', cuerpo: <>
      <div className="text-xs text-plugin-suave">Listo para generar</div>
      {['Llamada', 'WhatsApp'].map((k) => (
        <div key={k} className="relative mt-2 rounded-md bg-plugin-fondo px-2 py-1 text-xs font-semibold">
          {k}<Handle id={k} type="source" position={Position.Right} className={manija} />
        </div>
      ))}
    </> },
  ]

  const resumen = nodos.map((n, i) => `Paso ${i + 1}: ${n.t}`)
  const { rfNodos, rfAristas } = useMemo(() => ({
    rfNodos: nodos.map((n, i): Node<Datos> => ({
      id: String(i), type: 'paso', position: { x: i * 290, y: 0 }, draggable: false, selectable: false,
      data: { t: n.t, i, ent: n.puertos === 'ambos' || n.puertos === 'in2', sal: n.puertos === 'ambos' || n.puertos === 'out', cuerpo: n.cuerpo },
    })),
    rfAristas: nodos.slice(1).map((_, i): Edge => ({
      id: `e${i}`, source: String(i), target: String(i + 1), animated: !reducido, selectable: false,
      sourceHandle: undefined, style: { stroke: '#0f766e', strokeWidth: 2 },
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [d, reducido, tasa, monto])

  return (
    <section aria-label="Cómo llegó CreditPulse a esta recomendación" className="mx-6 mb-6 rounded-xl border border-plugin-borde bg-plugin-panel shadow-card">
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold">Cómo llegó CreditPulse a esta recomendación</h2>
          <p className="text-xs text-plugin-suave">De los datos del Core a la oferta y el guion, con los valores reales de este cliente.</p>
        </div>
        <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}
          className="ml-auto shrink-0 rounded-md border border-plugin-acento bg-white px-3 py-1.5 text-xs font-semibold text-plugin-acento hover:bg-plugin-tinte focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-acento">
          {abierto ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      {abierto && (
        <div className="border-t border-plugin-esqueleto">
          <ol className="sr-only">{resumen.map((r) => <li key={r}>{r}</li>)}</ol>
          <div role="group" aria-label="Diagrama del flujo: datos del Core, modelo, factores, acción, oferta y guion" className="h-[360px] bg-plugin-fondo">
            <ReactFlow key={c.id} nodes={rfNodos} edges={rfAristas} nodeTypes={tipos} fitView fitViewOptions={{ padding: 0.1 }} minZoom={0.2}
              style={{ background: 'transparent' }}
              nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} zoomOnScroll={false} panOnDrag>
              <Background variant={BackgroundVariant.Dots} color="#b9c7c9" bgColor="transparent" gap={18} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        </div>
      )}
    </section>
  )
}
