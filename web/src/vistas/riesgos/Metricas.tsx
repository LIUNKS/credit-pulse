import ReactECharts from 'echarts-for-react'
import type { Gobernanza } from '../../api/tipos'
import { num, pct } from '../../lib/formato'

const COLOR = { v9: '#0F766E', v1: '#5E7A80', aleatorio: '#8FA3A7' }
const TXT = '#4B5E63'
const NOMBRE = { v9: 'Versión final', v1: 'Versión inicial', aleatorio: 'Al azar' }
const ETIQUETA: Record<string, string> = { v1: 'Modelo base (v1)', v9: 'CreditPulse v9 (final)' }
const etiqueta = (m: string) => { const v = m.match(/^v(\d+)/)?.[1]; return v ? (ETIQUETA[`v${v}`] ?? `Versión ${v}`) : m }

export function Tabla({ g }: { g: Gobernanza }) {
  return (
    <>
    <p className="mb-2 text-xs text-plugin-suave">AUC: 0.5 = azar, 1.0 = perfecto. v9 acierta mejor que el modelo base en la priorización.</p>
    <div className="overflow-x-auto"><table className="w-full min-w-[460px] border-collapse text-[13px]">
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
          const numVer = Number(m.modelo.match(/^v(\d+)/i)?.[1])
          const ocultarSub = numVer >= 2 && numVer <= 5
          const cel = v9 ? 'font-display text-[22px] font-bold text-plugin-acento' : 'font-mono'
          return (
            <tr key={m.modelo}>
              <th scope="row" className={`border-b border-plugin-esqueleto2 py-3 text-left ${v9 ? 'font-bold text-plugin-acento' : 'font-medium'}`}>
                {etiqueta(m.modelo)}
                {!ocultarSub && <span className="block text-[11px] font-normal text-plugin-suave" title={m.modelo}>{m.modelo}</span>}
              </th>
              <td className={`border-b border-plugin-esqueleto2 text-right ${cel}`}>{m.auc_temporal.toFixed(3)}</td>
              <td className={`border-b border-plugin-esqueleto2 text-right ${cel}`}>{m.auc_anidado == null ? '—' : m.auc_anidado.toFixed(3)}</td>
            </tr>
          )
        })}
      </tbody>
    </table></div>
    </>
  )
}

const HITOS = new Set([1000, 3000, 5000, 10000, 20000])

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
  const filas = g.lift.length <= 5
    ? g.lift
    : (() => {
        const sel = g.lift.filter((p) => HITOS.has(p.capacidad))
        return sel.length >= 3 ? sel : g.lift.slice(0, 5)
      })()

  return (
    <>
      <ReactECharts option={opcion} style={{ height: 270 }} notMerge />
      {filas.length > 0 && (
        <div className="mt-3 overflow-x-auto border-t border-plugin-esqueleto2 pt-3">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.05em] text-plugin-suave">
                <th scope="col" className="border-b border-plugin-borde py-1.5 text-left font-semibold">Llamadas</th>
                <th scope="col" className="border-b border-plugin-borde py-1.5 text-right font-semibold">Versión final</th>
                <th scope="col" className="border-b border-plugin-borde py-1.5 text-right font-semibold">Tasa de acierto</th>
                <th scope="col" className="border-b border-plugin-borde py-1.5 text-right font-semibold">Lift vs azar</th>
                <th scope="col" className="border-b border-plugin-borde py-1.5 text-right font-semibold">Extra vs versión inicial</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((p) => {
                const extra = Math.round(p.v9 - p.v1)
                return (
                  <tr key={p.capacidad} className="border-b border-plugin-esqueleto2 last:border-0">
                    <th scope="row" className="py-1.5 text-left font-mono font-medium">{num(p.capacidad)}</th>
                    <td className="py-1.5 text-right font-mono font-semibold text-plugin-acento">{num(Math.round(p.v9))}</td>
                    <td className="py-1.5 text-right font-mono">{p.capacidad > 0 ? pct(p.v9 / p.capacidad) : '—'}</td>
                    <td className="py-1.5 text-right font-mono">{p.aleatorio > 0 ? `${(p.v9 / p.aleatorio).toFixed(2)}×` : '—'}</td>
                    <td className={`py-1.5 text-right font-mono ${extra > 0 ? 'font-semibold text-plugin-acento' : ''}`}>
                      {extra > 0 ? `+${num(extra)}` : num(extra)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
