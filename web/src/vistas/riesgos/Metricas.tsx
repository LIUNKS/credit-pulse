import ReactECharts from 'echarts-for-react'
import type { Gobernanza } from '../../api/tipos'
import { num } from '../../lib/formato'

const COLOR = { v9: '#0F766E', v1: '#5E7A80', aleatorio: '#8FA3A7' }
const TXT = '#4B5E63'
const NOMBRE = { v9: 'CreditPulse v9', v1: 'Modelo base (v1)', aleatorio: 'Al azar' }
const ETIQUETA: Record<string, string> = { v1: 'Modelo base (v1)', v9: 'CreditPulse v9 (final)' }
const etiqueta = (m: string) => { const v = m.match(/^v(\d+)/)?.[1]; return v ? (ETIQUETA[`v${v}`] ?? `Versión ${v}`) : m }

export function Tabla({ g }: { g: Gobernanza }) {
  return (
    <>
    <p className="mb-2 text-xs text-plugin-suave">AUC: 0.5 = azar, 1.0 = perfecto. v9 acierta mejor que el modelo base en la priorización.</p>
    <table className="w-full border-collapse text-[13px]">
      <thead>
        <tr className="text-[11px] uppercase tracking-[0.05em] text-plugin-suave">
          <th scope="col" className="border-b border-plugin-borde py-2 text-left font-semibold">Modelo</th>
          <th scope="col" className="border-b border-plugin-borde py-2 text-right font-semibold">Precisión (validación por tiempo)</th>
          <th scope="col" className="border-b border-plugin-borde py-2 text-right font-semibold">Precisión (validación estricta por cliente)</th>
        </tr>
      </thead>
      <tbody>
        {g.metricas.map((m) => {
          const v9 = m.modelo.toLowerCase().includes('v9')
          const cel = v9 ? 'font-display text-[22px] font-bold text-plugin-acento' : 'font-mono'
          return (
            <tr key={m.modelo}>
              <th scope="row" className={`border-b border-plugin-esqueleto2 py-3 text-left ${v9 ? 'font-bold text-plugin-acento' : 'font-medium'}`}>{etiqueta(m.modelo)}<span className="block text-[11px] font-normal text-plugin-suave" title={m.modelo}>{m.modelo}</span></th>
              <td className={`border-b border-plugin-esqueleto2 text-right ${cel}`}>{m.auc_temporal.toFixed(3)}</td>
              <td className={`border-b border-plugin-esqueleto2 text-right ${cel}`}>{m.auc_anidado == null ? '—' : m.auc_anidado.toFixed(3)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
    </>
  )
}

export function Lift({ g }: { g: Gobernanza }) {
  const opcion = {
    animation: false,
    textStyle: { fontFamily: 'JetBrains Mono, monospace' },
    grid: { left: 72, right: 12, top: 28, bottom: 32 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => num(v) },
    legend: { top: 0, right: 0, textStyle: { color: TXT } },
    xAxis: { type: 'category', name: 'Clientes a los que se llama', nameLocation: 'middle', nameGap: 22, nameTextStyle: { color: TXT }, data: g.lift.map((p) => num(p.capacidad)), axisLabel: { color: TXT }, axisLine: { lineStyle: { color: '#9FB3B6' } } },
    yAxis: { type: 'value', name: 'Créditos reales encontrados', nameGap: 52, nameLocation: 'middle', nameTextStyle: { color: TXT }, axisLabel: { color: TXT, formatter: (v: number) => num(v) }, splitLine: { lineStyle: { color: '#EDF1F2' } } },
    series: (['aleatorio', 'v1', 'v9'] as const).map((k) => ({
      name: NOMBRE[k], type: 'line', smooth: true, symbol: 'none',
      lineStyle: { color: COLOR[k], width: k === 'v9' ? 3.5 : 2.5, type: k === 'aleatorio' ? 'dashed' : 'solid' }, itemStyle: { color: COLOR[k] },
      data: g.lift.map((p) => p[k]),
    })),
  }
  return <ReactECharts option={opcion} style={{ height: 250 }} notMerge />
}
