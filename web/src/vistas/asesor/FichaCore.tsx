import type { FichaCore as Ficha } from '../../api/tipos'
import { num, pct, soles } from '../../lib/formato'

const TABS = ['Datos generales', 'Créditos', 'RCC', 'Garantías', 'Historial']

export default function FichaCore({ c, cargando }: { c: Ficha; cargando?: boolean }) {
  const filas: [string, string][] = [
    ['ID_REGISTRO', c.id],
    ['FECHA CORTE', c.fecha_corte],
    ['SALDO VIGENTE', soles(c.saldo_vigente)],
    ['TASA ACTUAL (TEA)', pct(c.tasa_actual)],
    ['CUOTAS PAGADAS', num(c.cuotas_pagadas)],
    ['MESES PENDIENTES', num(c.meses_pendientes)],
    ['AVANCE CUOTAS', pct(c.avance_cuotas)],
    ['CALIFICACIÓN RCC', c.calificacion_rcc || '—'],
    ['PEOR ATRASO RCC (DÍAS)', num(c.peor_atraso_rcc)],
    ['INGRESO', soles(c.ingreso)],
    ['DEUDA OTRAS ENTIDADES', soles(c.deuda_otras_entidades)],
    ['USO TARJETAS RCC', soles(c.uso_tarjetas_rcc)],
    ['ENTIDADES CON TARJETA', num(c.entidades_tarjeta)],
    ['PARTICIPACIÓN CMAC', pct(c.participacion_cmac)],
    ['ANTIGÜEDAD SF (MESES)', num(c.antiguedad_sf)],
    ['EDAD / GÉNERO', `${num(c.edad)} / ${c.genero ?? '—'}`],
  ]
  return (
    <section aria-label="Core bancario" className="flex flex-col border-2 border-core-borde bg-core-panel font-mono text-core-texto shadow-[inset_1px_1px_0_#fff]">
      <div className="bg-core-titulo px-3 py-1 text-xs font-bold tracking-wide text-white">Banco Andino · Consulta de Cliente</div>
      <div className="flex gap-px border-b border-core-borde bg-core-fondo px-2 pt-1 text-[11px]" role="tablist">
        {TABS.map((t, i) => (
          <span key={t} role="tab" aria-selected={i === 0} className={`border border-b-0 border-core-borde px-2 py-0.5 ${i === 0 ? 'bg-core-panel font-bold' : 'text-core-etiqueta'}`}>
            {t}
          </span>
        ))}
      </div>
      <dl className={`grid grid-cols-[auto_1fr] text-xs ${cargando ? 'opacity-50' : ''}`}>
        {filas.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="border-b border-r border-core-borde/60 bg-core-fondo/60 px-2 py-1 text-core-etiqueta">{k}</dt>
            <dd className="border-b border-core-borde/60 px-2 py-1 text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto bg-core-fondo px-3 py-0.5 text-[10px] text-core-etiqueta">F3=Salir  F5=Refrescar  F12=Cancelar</div>
    </section>
  )
}
