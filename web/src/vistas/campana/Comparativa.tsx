import ReactECharts from 'echarts-for-react'
import type { ResultadoModelo } from '../../api/tipos'
import { num, soles } from '../../lib/formato'

// Tokens de gráfico (hex fijos: ECharts no lee CSS vars)
const ORDEN = ['aleatorio', 'v1', 'v9'] as const
const ETQ = ['Sin modelo', 'Baseline v1', 'Modelo v9']
const COLOR = ['#B9C7C9', '#5E7A80', '#0F766E']

function barras(titulo: string, valores: number[], fmt: (n: number) => string) {
  const opcion = {
    animation: false,
    grid: { left: 84, right: 90, top: 4, bottom: 4 },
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

export function Comparativa({ resultados, capacidad }: { resultados: ResultadoModelo[]; capacidad: number }) {
  const datos = ORDEN.map((m) => resultados.find((r) => r.modelo === m))
  return (
    <section aria-label="Comparativo de modelos" className="min-w-0 flex-[1_1_380px] rounded-xl border border-plugin-borde bg-plugin-panel px-5 py-[18px]">
      <h2 className="mb-1 font-display text-[17px] font-semibold">Comparativo con {capacidad.toLocaleString('en-US')} contactos</h2>
      <div className="mb-3.5 text-xs text-plugin-suave">Créditos esperados y S/ en juego por modelo</div>
      <div className="space-y-3.5">
        {barras('Créditos esperados', datos.map((d) => d?.desembolsos_esperados ?? 0), (v) => num(Math.round(v)))}
        {barras('S/ en juego', datos.map((d) => d?.soles_en_juego ?? 0), soles)}
      </div>
    </section>
  )
}
