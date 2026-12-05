import { useState } from 'react'
import type { FichaCore as Ficha } from '../../api/tipos'
import { num, pct, soles } from '../../lib/formato'

// "0.NORMAL" → "Normal", "1.CPP" → "CPP"
const calif = (v: string) => {
  const t = (v || '').replace(/^\d+\./, '')
  return !t ? '—' : t.length <= 3 ? t : t.charAt(0) + t.slice(1).toLowerCase()
}

const MENUS =[['A', 'rchivo'], ['C', 'onsulta'], ['O', 'peraciones'], ['R', 'eportes']]

export default function FichaCore({ c, cargando, activo, onToggle, onBuscar, onRefrescar }: { c: Ficha; cargando?: boolean; activo: boolean; onToggle: () => void; onBuscar: () => void; onRefrescar: () => void }) {
  const [tab, setTab] = useState(0)
  const grupos: { t: string; filas: [string, string][] }[] = [
    { t: 'Datos generales', filas: [
      ['Código de cliente', c.id],
      ['Fecha de corte', c.fecha_corte],
      ['Edad / género', `${num(c.edad)} / ${c.genero ?? '—'}`],
      ['Ingreso declarado', soles(c.ingreso)],
      ['Tiempo en el sistema financiero (meses)', num(c.antiguedad_sf)],
    ] },
    { t: 'Créditos', filas: [
      ['Saldo vigente', soles(c.saldo_vigente)],
      ['Tasa anual actual (TEA)', pct(c.tasa_actual)],
      ['Cuotas pagadas', num(c.cuotas_pagadas)],
      ['Meses pendientes', num(c.meses_pendientes)],
      ['Avance de cuotas pagadas (%)', pct(c.avance_cuotas)],
    ] },
    { t: 'Deudas en el sistema', filas: [
      ['Calificación en el sistema (SBS)', calif(c.calificacion_rcc)],
      ['Peor atraso reciente (días)', num(c.peor_atraso_rcc)],
      ['Deuda en otras entidades', soles(c.deuda_otras_entidades)],
      ['Uso de tarjetas en otros bancos (S/)', soles(c.uso_tarjetas_rcc)],
      ['Entidades con tarjeta', num(c.entidades_tarjeta)],
      ['Participación de nuestro banco en su deuda', pct(c.sow_ent)],
      ['Deuda en Cajas Municipales (% del total)', pct(c.participacion_cmac)],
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
  const FKEYS: [string, string, () => void][] = [['F3', 'Buscar', onBuscar], ['F5', 'Refrescar', onRefrescar]]
  return (
    <section aria-label="Core Banco Andino" className="flex min-w-0 max-w-[520px] flex-[1_1_470px] flex-col border border-core-sombra bg-core-panel font-core text-xs text-core-texto shadow-[inset_1px_1px_0_#fff]">
      <div className="flex h-7 items-center gap-2 bg-core-titulo px-2 text-white">
        <img src="/assets/logo-banco-andino.svg" alt="" className="h-[18px] w-[18px]" />
        <span className="font-bold tracking-[0.04em]">BANCO ANDINO</span>
        <span className="text-[#e3c9dd]">· SISCORE 4.2 · Consulta de Cliente</span>
        <img src="/assets/ilustraciones/asesor-avatar.webp" alt="" aria-hidden="true" loading="lazy" className="ml-auto h-5 w-5 rounded-full object-cover" />
        <span className="flex gap-[3px]" aria-hidden="true">
          <span className="h-3 w-3.5 border border-white bg-core-fondo" />
          <span className="h-3 w-3.5 border border-white bg-core-fondo" />
        </span>
      </div>
      <div className="flex items-center gap-3.5 border-b border-core-borde bg-core-fondo px-2 py-[3px]">
        {MENUS.map(([a, b]) => <span key={a} aria-hidden="true"><u>{a}</u>{b}</span>)}
        <span aria-hidden="true">Ay<u>u</u>da</span>
        <button type="button" onClick={onToggle} aria-pressed={activo}
          className={`ml-auto border border-plugin-acento px-2 py-px font-core text-[11px] font-bold focus-visible:outline-2 focus-visible:outline-plugin-acento ${activo ? 'bg-plugin-acento text-white' : 'bg-white text-plugin-acento'}`}>
          {activo ? 'CreditPulse v9 · ON' : 'Activar CreditPulse v9'}
        </button>
      </div>
      <div role="tablist" aria-label="Pestañas del Core" onKeyDown={teclas} className="flex gap-0.5 border-b border-core-sombra px-2 pt-1.5">
        {grupos.map(({ t }, i) => (
          <button key={t} type="button" role="tab" id={`core-tab-${i}`} aria-selected={i === tab} aria-controls="core-panel" tabIndex={i === tab ? 0 : -1} onClick={() => setTab(i)}
            className={`px-2.5 py-1 font-core text-xs focus-visible:outline-2 focus-visible:outline-plugin-acento ${i === tab ? '-mb-px border border-core-sombra border-b-white bg-white font-bold' : 'border border-b-0 border-core-borde bg-core-fondo'}`}>
            {t}
          </button>
        ))}
        <span className="ml-auto flex items-center pb-0.5 font-core-mono text-[11px] text-[#3e3a30]">
          ID {c.id}
        </span>
      </div>
      <div id="core-panel" role="tabpanel" aria-labelledby={`core-tab-${tab}`} className={`mx-2 flex-1 overflow-auto border border-t-0 border-core-sombra bg-white ${cargando ? 'opacity-50' : ''}`}>
        <table className="w-full border-collapse">
          <tbody>
            {filas.map(([k, v]) => (
              <tr key={k}>
                <th scope="row" className="w-[48%] border-b border-r border-[#e0dccb] bg-[#f1efe4] px-2 py-[3px] text-left font-normal text-[#3e3a30]">{k}</th>
                <td className="border-b border-[#e0dccb] px-2 py-[3px] text-right font-core-mono">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1 border-t border-white bg-core-fondo px-2 py-1.5">
        {FKEYS.map(([k, t, f]) => (
          <button key={k} type="button" onClick={f} className="border border-core-sombra bg-core-panel px-1.5 py-0.5 font-core text-[11px] hover:bg-white focus-visible:outline-2 focus-visible:outline-plugin-acento"><b>{k}</b> {t}</button>
        ))}
      </div>
    </section>
  )
}
