import ReactECharts from 'echarts-for-react'
import type { ResultadoModelo } from '../../api/tipos'
import { num, soles } from '../../lib/formato'

const TXT = '#5b6b80'
const ORDEN = ['aleatorio', 'v1', 'v9'] as const
const ETQ = { aleatorio: 'Sin modelo', v1: 'Baseline v1', v9: 'Modelo v9' }

export function Comparativa({ resultados }: { resultados: ResultadoModelo[] }) {
  const datos = ORDEN.map((m) => resultados.find((r) => r.modelo === m))
  const eje = (name: string) => ({ type: 'value' as const, name, nameTextStyle: { color: TXT }, axisLabel: { color: TXT } })
  const opcion = {
    animation: false,
    grid: { left: 56, right: 70, top: 36, bottom: 24 },
    tooltip: { trigger: 'axis' },
    legend: { top: 0, textStyle: { color: TXT } },
    xAxis: { type: 'category', data: ORDEN.map((m) => ETQ[m]), axisLabel: { color: TXT } },
    yAxis: [eje('Créditos'), eje('S/')],
    series: [
      { name: 'Créditos esperados', type: 'bar', itemStyle: { color: '#0b2545' }, data: datos.map((d) => d?.desembolsos_esperados ?? 0),
        tooltip: { valueFormatter: (v: number) => num(v) } },
      { name: 'S/ en juego', type: 'bar', yAxisIndex: 1, itemStyle: { color: '#13c4a3' }, data: datos.map((d) => d?.soles_en_juego ?? 0),
        tooltip: { valueFormatter: (v: number) => soles(v) } },
    ],
  }
  return (
    <div className="rounded border border-plugin-borde bg-plugin-panel p-3">
      <p className="text-xs font-semibold text-plugin-suave">Comparativa de modelos (misma capacidad)</p>
      <ReactECharts option={opcion} style={{ height: 190 }} notMerge />
    </div>
  )
}
