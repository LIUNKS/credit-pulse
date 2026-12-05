import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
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

const Puerto = ({ lado, top = 22, data }: { lado: 'in' | 'out'; top?: number; data: string }) => (
  <span aria-hidden="true" {...{ [`data-${lado}`]: data }} style={{ top }}
    className={`absolute z-10 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-white bg-plugin-acento ring-1 ring-plugin-acento ${lado === 'in' ? '-left-1.5' : '-right-1.5'}`} />
)

type Wire = { d: string }

export default function FlujoNodos({ d }: { d: ClienteDetalle }) {
  const { core: c, plugin: p } = d
  const [abierto, setAbierto] = useState(true)
  const [wires, setWires] = useState<Wire[]>([])
  const caja = useRef<HTMLDivElement>(null)
  const o = p.contraoferta
  const s = simular(o, o.tasa_actual, o.ticket_estimado)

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
        <span className="font-display text-3xl font-bold tabular-nums">{pct(p.p_v9)}</span>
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
            <span className="min-w-0 flex-1">{x.texto}</span>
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
      <Fila k="Tasa (TEA)" v={pct(o.tasa_actual)} />
      <Fila k="Monto" v={soles(o.ticket_estimado)} />
      <Fila k={`Cuota (${o.plazo_meses} m)`} v={soles(s.cuota)} />
      <Fila k="Margen" v={`${s.margen < 0 ? '−' : ''}${soles(Math.abs(s.margen))}`} cls={s.rentable ? 'text-bajo' : 'text-critico'} />
    </> },
    { t: 'Guion', puertos: 'in2', cuerpo: <>
      <div className="text-xs text-plugin-suave">Listo para generar</div>
      {['Llamada', 'WhatsApp'].map((k, i) => (
        <div key={k} className="relative mt-2 rounded-md bg-plugin-fondo px-2 py-1 text-xs font-semibold">
          {k}<Puerto lado="out" data={`6-${i}`} top={14} />
        </div>
      ))}
    </> },
  ]

  useLayoutEffect(() => {
    const el = caja.current
    if (!el || !abierto) return
    const calc = () => {
      const r = el.getBoundingClientRect()
      const pos = (q: string) => { const b = el.querySelector(q)?.getBoundingClientRect(); return b ? { x: b.left + b.width / 2 - r.left, y: b.top + b.height / 2 - r.top } : null }
      const w: Wire[] = []
      for (let i = 1; i < nodos.length; i++) {
        const a = pos(`[data-out="${i}"]`), b = pos(`[data-in="${i + 1}"]`)
        if (!a || !b) continue
        const k = Math.max(40, Math.abs(b.x - a.x) / 2)
        w.push({ d: `M${a.x} ${a.y} C${a.x + k} ${a.y} ${b.x - k} ${b.y} ${b.x} ${b.y}` })
      }
      setWires(w)
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, d])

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
        <div className="overflow-x-auto border-t border-plugin-esqueleto">
          <div ref={caja} className="relative min-w-[900px] bg-plugin-fondo p-5 min-[1100px]:min-w-0">
            <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
              {wires.map((w, i) => (
                <g key={i}>
                  <path d={w.d} fill="none" stroke="#0f766e" strokeOpacity="0.35" strokeWidth="2" />
                  <path d={w.d} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinecap="round" className="flujo-pulso" style={{ animationDelay: `${i * 350}ms` }} />
                </g>
              ))}
            </svg>
            <ol key={c.id} className="relative flex flex-wrap justify-center gap-x-10 gap-y-6">
              {nodos.map((n, i) => (
                <li key={n.t} aria-label={`Paso ${i + 1}: ${n.t}`} style={{ animationDelay: `${i * 120}ms` }}
                  className="flujo-nodo relative min-w-[190px] flex-1 basis-[190px] rounded-lg border border-plugin-borde bg-white shadow-card">
                  <div className="rounded-t-lg bg-plugin-primario px-3 py-1.5 font-display text-[13px] font-semibold text-plugin-sobre-ink">{n.t}</div>
                  <div className="px-3 py-2">{n.cuerpo}</div>
                  {(n.puertos === 'ambos' || n.puertos === 'in2') && <Puerto lado="in" data={String(i + 1)} />}
                  {(n.puertos === 'ambos' || n.puertos === 'out') && <Puerto lado="out" data={String(i + 1)} />}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  )
}
