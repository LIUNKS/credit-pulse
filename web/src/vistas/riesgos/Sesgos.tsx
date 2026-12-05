import ReactECharts from 'echarts-for-react'
import type { Sesgo } from '../../api/tipos'
import { pct } from '../../lib/formato'

const TXT = '#5b6b80'

function Grafico({ titulo, datos }: { titulo: string; datos: Sesgo[] }) {
  const opcion = {
    animation: false,
    grid: { left: 44, right: 8, top: 28, bottom: 24 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => pct(v) },
    legend: { top: 0, textStyle: { color: TXT } },
    xAxis: { type: 'category', data: datos.map((d) => d.grupo), axisLabel: { color: TXT } },
    yAxis: { type: 'value', axisLabel: { color: TXT, formatter: (v: number) => pct(v) } },
    series: [
      { name: 'Prob. media (p)', type: 'bar', itemStyle: { color: '#0b2545' }, data: datos.map((d) => d.p_media) },
      { name: 'Selección en top', type: 'bar', itemStyle: { color: '#13c4a3' }, data: datos.map((d) => d.tasa_seleccion_top) },
    ],
  }
  return (
    <div>
      <p className="text-xs font-semibold text-plugin-suave">{titulo}</p>
      <ReactECharts option={opcion} style={{ height: 170 }} notMerge />
    </div>
  )
}

export function Sesgos({ sesgos }: { sesgos: Sesgo[] }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <Grafico titulo="Por género" datos={sesgos.filter((s) => s.variable === 'GENERO')} />
        <Grafico titulo="Por edad" datos={sesgos.filter((s) => s.variable === 'EDAD')} />
      </div>
      <p className="mt-2 text-xs text-plugin-suave">
        Cómo leerlo: si la tasa de selección en el top difiere mucho entre grupos con probabilidad media similar,
        la campaña podría estar excluyendo a un grupo sin justificación de riesgo. Barras parejas indican trato equitativo.
      </p>
    </div>
  )
}
