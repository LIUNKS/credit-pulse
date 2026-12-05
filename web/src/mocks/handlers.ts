import { http, HttpResponse } from 'msw'
import type { Campana, Carga, ClienteResumen, Estado, Motivo, ResultadoModelo } from '../api/tipos'
import { ALERTAS, DESTACADOS, FECHA_CORTE, FILAS, GOBERNANZA, N_CLIENTES } from './datos'

const resumenes = FILAS.map((f) => f.resumen)
let dataset = 'prueba.csv'
let actualizado = new Date().toISOString()
const jobs = new Map<string, { inicio: number; nombre: string }>()

const pagina = (items: ClienteResumen[], offset: number, limit: number) => ({
  total: items.length, items: items.slice(offset, offset + limit),
})
const num = (v: string | null, def: number) => (v !== null && v !== '' && !Number.isNaN(+v) ? +v : def)

// Las 500 filas del mock son una muestra de las 68,248 que declara Estado: n se reduce a escala y los totales se reescalan.
const TOTAL = 68248
const ESCALA = TOTAL / N_CLIENTES
function calcCampana(capacidad: number, motivo: Motivo | null): { n: number; kEff: number; res: ResultadoModelo[]; v9: ClienteResumen[] } {
  const base = motivo ? resumenes.filter((c) => c.motivo === motivo) : resumenes
  const n = Math.min(Math.max(1, Math.round((capacidad * N_CLIENTES) / TOTAL)), base.length)
  const suma = (xs: ClienteResumen[]) => ({
    d: xs.reduce((s, c) => s + c.p_v9, 0),
    s: xs.reduce((s, c) => s + c.p_v9 * c.ticket_estimado, 0),
  })
  const v9 = [...base].sort((a, b) => b.p_v9 - a.p_v9).slice(0, n)
  const v1 = [...base].sort((a, b) => b.p_v1 - a.p_v1).slice(0, n)
  const todo = suma(base)
  const k = base.length ? n / base.length : 0
  const res: ResultadoModelo[] = [
    { modelo: 'v9', desembolsos_esperados: suma(v9).d * ESCALA, soles_en_juego: suma(v9).s * ESCALA },
    { modelo: 'v1', desembolsos_esperados: suma(v1).d * ESCALA, soles_en_juego: suma(v1).s * ESCALA },
    { modelo: 'aleatorio', desembolsos_esperados: todo.d * k * ESCALA, soles_en_juego: todo.s * k * ESCALA },
  ]
  // k_eff de la API: min(capacidad, clientes del subconjunto) a escala real
  const kEff = Math.min(capacidad, Math.round(base.length * ESCALA))
  return { n, kEff, res, v9 }
}

const err = (status: number, detail: string) => HttpResponse.json({ detail }, { status })

export const handlers = [
  http.get('*/api/estado', () =>
    HttpResponse.json<Estado>({ dataset, filas: TOTAL, fecha_corte: FECHA_CORTE, motor: 'mock', actualizado })),

  http.get('*/api/clientes', ({ request }) => {
    const u = new URL(request.url).searchParams
    const q = (u.get('q') ?? '').toUpperCase()
    let xs = resumenes
    if (q) xs = xs.filter((c) => c.id.startsWith(q))
    if (u.get('motivo')) xs = xs.filter((c) => c.motivo === u.get('motivo'))
    if (u.get('nivel')) xs = xs.filter((c) => c.nivel === u.get('nivel'))
    if (u.get('solo_alerta') === 'true' || u.get('solo_alerta') === '1') xs = xs.filter((c) => c.alerta_roja)
    return HttpResponse.json(pagina(xs, num(u.get('offset'), 0), num(u.get('limit'), 50)))
  }),

  http.get('*/api/clientes/:id', ({ params }) => {
    const f = FILAS.find((x) => x.resumen.id === String(params.id).toUpperCase())
    return f ? HttpResponse.json(f.detalle) : err(404, `Cliente ${params.id} no encontrado`)
  }),

  http.get('*/api/destacados', () => HttpResponse.json(DESTACADOS)),

  http.get('*/api/campana', ({ request }) => {
    const u = new URL(request.url).searchParams
    const capacidad = num(u.get('capacidad'), 5000)
    if (capacidad < 1 || capacidad > 100000) return err(422, 'La capacidad debe estar entre 1 y 100000')
    const motivo = (u.get('motivo') || null) as Motivo | null
    const { res, v9, kEff } = calcCampana(capacidad, motivo)
    return HttpResponse.json<Campana>({
      capacidad, motivo, resultados: res, top: { ...pagina(v9, num(u.get('offset'), 0), num(u.get('limit'), 50)), total: kEff },
    })
  }),

  http.get('*/api/campana.csv', ({ request }) => {
    const u = new URL(request.url).searchParams
    const { v9 } = calcCampana(num(u.get('capacidad'), 5000), (u.get('motivo') || null) as Motivo | null)
    const csv = ['ID_REGISTRO,p_v9,nivel,motivo,ticket_estimado',
      ...v9.map((c) => `${c.id},${c.p_v9},${c.nivel},${c.motivo},${c.ticket_estimado}`)].join('\n')
    return new HttpResponse(csv, {
      headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="campana.csv"' },
    })
  }),

  http.get('*/api/gobernanza', () => HttpResponse.json({ ...GOBERNANZA, alertas: ALERTAS })),

  http.post('*/api/cargar', async ({ request }) => {
    const archivo = (await request.formData()).get('archivo')
    const nombre = archivo instanceof File ? archivo.name : 'lote.csv'
    if (nombre === 'malo.csv') return err(422, 'Faltan columnas: INGRESO, EDAD')
    const job_id = `job-${jobs.size + 1}`
    jobs.set(job_id, { inicio: Date.now(), nombre })
    return HttpResponse.json({ job_id })
  }),

  http.get('*/api/cargar/:jobId', ({ params }) => {
    const j = jobs.get(String(params.jobId))
    if (!j) return err(404, 'Carga no encontrada')
    const progreso = Math.min(1, (Date.now() - j.inicio) / 3000)
    if (progreso < 1) {
      return HttpResponse.json<Carga>({ estado: 'PROCESANDO', progreso, mensaje: null, filas: null, alertas: [] })
    }
    if (dataset !== j.nombre) { dataset = j.nombre; actualizado = new Date().toISOString() }
    return HttpResponse.json<Carga>({ estado: 'LISTO', progreso: 1, mensaje: null, filas: N_CLIENTES, alertas: ALERTAS })
  }),

  http.post('*/api/guion', () => err(404, 'Guion remoto no disponible en el mock')),
]
