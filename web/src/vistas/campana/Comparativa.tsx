import ReactECharts from 'echarts-for-react'
import type { ResultadoModelo } from '../../api/tipos'
import { aplicarSupuestos } from '../../lib/campana'
import { num, soles } from '../../lib/formato'
import type { SupuestosUI } from './Controles'

// Tokens de gráfico (hex fijos: ECharts no lee CSS vars)
const ORDEN = ['aleatorio', 'v1', 'v9'] as const
const ETQ = ['Sin modelo', 'Versión inicial', 'Versión final']
const COLOR = ['#B9C7C9', '#5E7A80', '#0F766E']

function barras(titulo: string, valores: number[], fmt: (n: number) => string) {
  const opcion = {
    animation: false,
    grid: { left: 104, right: 90, top: 4, bottom: 4 },
    tooltip: { trigger: 'item', valueFormatter: (v: number) => fmt(v) },
    xAxis: { type: 'value' as const, show: false },
    yAxis: { type: 'category' as const, inverse: true, data: ETQ, axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { color: '#0B1A1E', fontSize: 12 } },
    series: [{
      type: 'bar', barWidth: 18, data: valores.map((v, i) => ({ value: v, itemStyle: { color: COLOR[i], borderRadius: 4 } })),
      label: { show: true, position: 'right', color: '#0B1A1E', fontFamily: 'JetBrains Mono, monospace', fontSize: 12, formatter: (p: { value: number }) => fmt(p.value) },
    }],
  }
  return (
    <div>
      <div className="mb-1.5 text-xs font-semibold text-plugin-suave">{titulo}</div>
      <ReactECharts option={opcion} style={{ height: 96 }} notMerge />
    </div>
  )
}

export function Comparativa({ resultados, contactos, supuestos }: { resultados: ResultadoModelo[]; contactos: number; supuestos: SupuestosUI }) {
  const datos = ORDEN.map((m) => { const r = resultados.find((x) => x.modelo === m); return r ? aplicarSupuestos(r, contactos, supuestos) : null })
  return (
    <section aria-label="Comparativo de modelos" className="min-w-0 flex-[1_1_380px] rounded-xl border border-plugin-borde bg-plugin-panel px-4 py-4 sm:px-5 sm:py-[18px]">
      <h2 className="mb-1 font-display text-[17px] font-semibold">Comparativo con {contactos.toLocaleString('en-US')} llamadas</h2>
      <div className="mb-3.5 text-xs text-plugin-suave">Créditos que ganamos y ganancia neta estimada (año 1) por modelo</div>
      <div className="space-y-3.5">
        {barras('Créditos que ganamos', datos.map((d) => d?.creditosGanados ?? 0), (v) => num(v))}
        {barras('Ganancia neta estimada', datos.map((d) => d?.neto ?? 0), soles)}
      </div>
    </section>
  )
}
