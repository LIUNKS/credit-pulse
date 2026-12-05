import type { FichaCore as Ficha } from '../../api/tipos'
import { num, pct, soles } from '../../lib/formato'

const TABS = ['Datos generales', 'Créditos', 'Deudas en el sistema', 'Garantías', 'Historial']
const MENUS = [['A', 'rchivo'], ['C', 'onsulta'], ['O', 'peraciones'], ['R', 'eportes']]
const FKEYS = [['F3', 'Buscar'], ['F5', 'Refrescar'], ['F8', 'Cronograma'], ['F12', 'Salir']]

export default function FichaCore({ c, cargando, activo, onToggle }: { c: Ficha; cargando?: boolean; activo: boolean; onToggle: () => void }) {
  const filas: [string, string][] = [
    ['Código de cliente', c.id],
    ['Fecha de corte', c.fecha_corte],
    ['Saldo vigente', soles(c.saldo_vigente)],
    ['Tasa anual actual (TEA)', pct(c.tasa_actual)],
    ['Cuotas pagadas', num(c.cuotas_pagadas)],
    ['Meses pendientes', num(c.meses_pendientes)],
    ['Avance de cuotas pagadas (%)', pct(c.avance_cuotas)],
    ['Calificación en el sistema (SBS)', c.calificacion_rcc || '—'],
    ['Peor atraso reciente (días)', num(c.peor_atraso_rcc)],
    ['Ingreso declarado', soles(c.ingreso)],
    ['Deuda en otras entidades', soles(c.deuda_otras_entidades)],
    ['Uso de tarjetas en otros bancos (S/)', soles(c.uso_tarjetas_rcc)],
    ['Entidades con tarjeta', num(c.entidades_tarjeta)],
    ['Deuda en Cajas Municipales (% del total)', pct(c.participacion_cmac)],
    ['Tiempo en el sistema financiero (meses)', num(c.antiguedad_sf)],
    ['Edad / género', `${num(c.edad)} / ${c.genero ?? '—'}`],
  ]
  return (
    <section aria-label="Core Banco Andino" className="flex min-w-0 max-w-[520px] flex-[1_1_470px] flex-col border border-core-sombra bg-core-panel font-core text-xs text-core-texto shadow-[inset_1px_1px_0_#fff]">
      <div className="flex h-7 items-center gap-2 bg-core-titulo px-2 text-white">
        <img src="/assets/logo-banco-andino.svg" alt="" className="h-[18px] w-[18px]" />
        <span className="font-bold tracking-[0.04em]">BANCO ANDINO</span>
        <span className="text-[#e3c9dd]">· SISCORE 4.2 · Consulta de Cliente</span>
        <span className="ml-auto flex gap-[3px]" aria-hidden="true">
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
      <div role="tablist" aria-label="Pestañas del Core" className="flex gap-0.5 border-b border-core-sombra px-2 pt-1.5">
        {TABS.map((t, i) => (
          <span key={t} role="tab" aria-selected={i === 0}
            className={i === 0 ? '-mb-px border border-core-sombra border-b-white bg-white px-2.5 py-1 font-bold' : 'border border-b-0 border-core-borde bg-core-fondo px-2.5 py-1'}>
            {t}
          </span>
        ))}
        <span className="ml-auto flex items-end gap-1.5 pb-0.5 font-core-mono text-[11px] text-[#3e3a30]">
          ID {c.id}
          <img src="/assets/ilustraciones/asesor-avatar.webp" alt="" aria-hidden="true" loading="lazy" className="h-10 w-10 border border-core-sombra object-cover grayscale sepia" />
        </span>
      </div>
      <div className={`mx-2 flex-1 overflow-auto border border-t-0 border-core-sombra bg-white ${cargando ? 'opacity-50' : ''}`}>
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
      <div className="mt-1.5 flex flex-wrap gap-1 border-t border-white bg-core-fondo px-2 py-1.5" aria-hidden="true">
        {FKEYS.map(([k, t]) => (
          <span key={k} className="border border-core-sombra bg-core-panel px-1.5 py-0.5 text-[11px]"><b>{k}</b> {t}</span>
        ))}
      </div>
    </section>
  )
}
