import ReactECharts from 'echarts-for-react'
import type { Gobernanza } from '../../api/tipos'
import { num } from '../../lib/formato'

const COLOR = { v9: '#13c4a3', v1: '#5b6b80', aleatorio: '#f77f00' }
const TXT = '#5b6b80'

export function Metricas({ g }: { g: Gobernanza }) {
  const opcion = {
    animation: false,
    grid: { left: 72, right: 12, top: 28, bottom: 32 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => num(v) },
    legend: { top: 0, textStyle: { color: TXT } },
    xAxis: { type: 'category', name: 'Capacidad', nameLocation: 'middle', nameGap: 22, data: g.lift.map((p) => num(p.capacidad)), axisLabel: { color: TXT } },
    yAxis: { type: 'value', name: 'Desembolsos reales', nameGap: 52, nameLocation: 'middle', axisLabel: { color: TXT, formatter: (v: number) => num(v) } },
    series: (['v9', 'v1', 'aleatorio'] as const).map((k) => ({
      name: k === 'aleatorio' ? 'Aleatorio' : k, type: 'line', smooth: true, symbol: 'none',
      lineStyle: { color: COLOR[k], width: k === 'v9' ? 3 : 2 }, itemStyle: { color: COLOR[k] },
      data: g.lift.map((p) => p[k]),
    })),
  }
  return (
    <div>
      <table className="mb-3 w-full text-sm">
        <thead className="text-left text-xs text-plugin-suave">
          <tr><th className="py-1">Modelo</th><th className="text-right">AUC temporal</th><th className="text-right">AUC anidado</th></tr>
        </thead>
        <tbody>
          {g.metricas.map((m) => (
            <tr key={m.modelo} className="border-t border-plugin-borde">
              <td className="py-1 font-medium">{m.modelo}</td>
              <td className="text-right font-mono">{m.auc_temporal.toFixed(3)}</td>
              <td className="text-right font-mono">{m.auc_anidado == null ? '—' : m.auc_anidado.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs font-semibold text-plugin-suave">Validación con TARGET (datos históricos)</p>
      <ReactECharts option={opcion} style={{ height: 200 }} notMerge />
    </div>
  )
}
