import { useState } from 'react'
import type { FichaCore as Ficha } from '../../api/tipos'
import { num, pct, soles } from '../../lib/formato'

// "0.NORMAL" → "Normal", "1.CPP" → "CPP"
const calif = (v: string) => {
  const t = (v || '').replace(/^\d+\./, '')
  return !t ? '—' : t.length <= 3 ? t : t.charAt(0) + t.slice(1).toLowerCase()
}

export default function FichaCore({ c, cargando, activo, onToggle, onRefrescar }: { c: Ficha; cargando?: boolean; activo: boolean; onToggle: () => void; onRefrescar: () => void }) {
  const [tab, setTab] = useState(0)
  const deltaIng = c.ingreso != null && c.cambio_ingreso != null && c.cambio_ingreso !== 0
    ? ` (${c.cambio_ingreso > 0 ? '+' : '−'}${soles(Math.abs(c.cambio_ingreso))})`
    : ''
  // variación mensual: solo si es distinta de cero; f formatea el valor absoluto
  const dl = (v: number | null | undefined, f: (n: number) => string) =>
    v != null && v !== 0 ? ` (${v > 0 ? '+' : '−'}${f(Math.abs(v))})` : ''
  const dSoles = (v?: number | null) => dl(v, (n) => soles(n))
  const grupos: { t: string; filas: [string, string][] }[] = [
    { t: 'Datos generales', filas: [
      ['Código de cliente', c.id],
      ['Fecha de corte', c.fecha_corte],
      ['Edad / género', `${num(c.edad)} / ${c.genero ?? '—'}`],
      ['Ingreso declarado', `${soles(c.ingreso)}${deltaIng}`],
      ['Ingreso mes anterior', soles(c.ingreso_anterior ?? null)],
      ['Tiempo en el sistema financiero (meses)', num(c.antiguedad_sf)],
    ] },
    { t: 'Créditos', filas: [
      ['Saldo vigente', `${soles(c.saldo_vigente)}${dl(c.cambio_ratio_saldo, pct)}`],
      ['Desembolsos en el banco (últimos 60 meses)', num(c.desembolsos_60m ?? null)],
      ['Monto desembolsado', soles(c.monto_desembolsado ?? null)],
      ['Tasa anual actual (TEA)', pct(c.tasa_actual)],
      ['Cuotas pagadas', num(c.cuotas_pagadas)],
      ['Meses pendientes', num(c.meses_pendientes)],
      ['Avance de cuotas pagadas (%)', pct(c.avance_cuotas)],
    ] },
    { t: 'Deudas en el sistema', filas: [
      ['Calificación en el sistema (SBS)', calif(c.calificacion_rcc)],
      ['Entidades de consumo (últimos 3 meses)', num(c.entidades_consumo_3m ?? null)],
      ['Entidades en el sistema', `${num(c.entidades_sistema ?? null)}${dl(c.cambio_entidades_sistema, (n) => num(n))}`],
      ['Peor atraso reciente (días)', `${num(c.peor_atraso_rcc)}${dl(c.cambio_peor_atraso, (n) => num(n))}`],
      ['Deuda en otras entidades', `${soles(c.deuda_otras_entidades)}${dSoles(c.cambio_deuda_otras)}`],
      ['Uso de tarjetas en otros bancos (S/)', `${soles(c.uso_tarjetas_rcc)}${dSoles(c.cambio_uso_tarjetas)}`],
      ['Entidades con tarjeta', num(c.entidades_tarjeta)],
      ['Participación de nuestro banco en su deuda', pct(c.sow_ent)],
      ['Deuda en Cajas Municipales (% del total)', `${pct(c.participacion_cmac)}${dl(c.cambio_participacion_cmac, (n) => `${(n * 100).toFixed(1)} pp`)}`],
    ] },
  ]
  const filas = grupos[tab].filas
  const teclas = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    const n = (tab + d + grupos.length) % grupos.length
    setTab(n)
    ;(e.currentTarget.children[n] as HTMLElement).focus()
  }
  return (
    <section aria-label="Core Banco Andino" className="flex min-w-0 max-w-[520px] flex-[1_1_470px] flex-col overflow-hidden rounded-xl border border-plugin-borde bg-plugin-panel text-sm shadow-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-plugin-borde bg-core-titulo/5 px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-3">
          <img src="/assets/ilustraciones/asesor-avatar.webp" alt="" aria-hidden="true" loading="lazy" className="h-9 w-9 shrink-0 rounded-full object-cover" />
          <div>
            <div className="flex items-center gap-1.5">
              <img src="/assets/logo-banco-andino.webp" alt="" className="h-7 w-7" />
              <span className="text-xs font-bold tracking-[0.06em] text-core-titulo">BANCO ANDINO</span>
            </div>
            <div className="text-[13px] text-plugin-suave">SISCORE · Consulta de cliente</div>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={onRefrescar} aria-label="Refrescar datos del cliente" title="Refrescar"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-plugin-input bg-white text-plugin-suave hover:bg-plugin-fondo focus-visible:outline-2 focus-visible:outline-plugin-acento">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>
          </button>
          <button type="button" onClick={onToggle} aria-pressed={activo}
            className={`shrink-0 rounded-md border border-plugin-acento px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-acento ${activo ? 'bg-plugin-acento text-white' : 'bg-white text-plugin-acento hover:bg-plugin-tinte'}`}>
            {activo ? 'CreditPulse (versión final) · ON' : 'Activar CreditPulse (versión final)'}
          </button>
        </div>
      </div>
      <div role="tablist" aria-label="Pestañas del Core" onKeyDown={teclas} className="scroll-oculto flex gap-1 overflow-x-auto border-b border-plugin-borde px-2 sm:px-4">
        {grupos.map(({ t }, i) => (
          <button key={t} type="button" role="tab" id={`core-tab-${i}`} aria-selected={i === tab} aria-controls="core-panel" tabIndex={i === tab ? 0 : -1} onClick={() => setTab(i)}
            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm sm:px-2.5 sm:text-[13px] focus-visible:outline-2 focus-visible:outline-plugin-acento ${i === tab ? 'border-core-titulo font-semibold text-plugin-texto' : 'border-transparent text-plugin-suave hover:text-plugin-texto'}`}>
            {t}
          </button>
        ))}
      </div>
      <div id="core-panel" role="tabpanel" aria-labelledby={`core-tab-${tab}`} className={`flex-1 overflow-auto px-4 py-1 ${cargando ? 'opacity-50' : ''}`}>
        <table className="w-full border-collapse">
          <tbody>
            {filas.map(([k, v]) => (
              <tr key={k} className="border-b border-plugin-esqueleto last:border-0">
                <th scope="row" className="w-[55%] py-2 pr-3 text-left font-normal text-plugin-suave">{k}</th>
                <td className="py-2 text-right font-medium tabular-nums">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
