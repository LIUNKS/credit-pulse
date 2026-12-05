import type {
  Campana, Carga, ClienteDetalle, ClienteResumen, Destacado, Estado, Gobernanza, Motivo, Nivel, Pagina,
} from './tipos'
import { parseCsv } from '../lib/listaCampana'

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000') + '/api'

export class ErrorApi extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ErrorApi'
    this.status = status
  }
}

type Params = Record<string, string | number | boolean | null | undefined>

function qs(params?: Params): string {
  const u = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== '' && v !== false) u.set(k, String(v))
  }
  const s = u.toString()
  return s ? `?${s}` : ''
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  let r: Response
  try {
    r = await fetch(BASE + ruta, init)
  } catch {
    throw new ErrorApi(0, 'No se pudo conectar con la API')
  }
  if (!r.ok) {
    let detail = r.status === 500 ? `Error del servidor (${r.status}). Intenta de nuevo.` : `Error ${r.status}`
    try {
      const j = await r.json()
      if (typeof j?.detail === 'string') detail = j.detail
      else if (Array.isArray(j?.detail)) {
        // 422 de FastAPI: [{loc, msg, type}]
        const partes = j.detail.map((d: { loc?: unknown[]; msg?: string }) => {
          const campo = d.loc?.at(-1)
          return campo !== undefined ? `${campo}: ${d.msg}` : String(d.msg)
        })
        if (partes.length) detail = partes.join('; ')
      }
    } catch {
      /* cuerpo no JSON: se deja el mensaje genérico */
    }
    throw new ErrorApi(r.status, detail)
  }
  return (await r.json()) as T
}

export interface ParamsClientes {
  q?: string; motivo?: Motivo; nivel?: Nivel; solo_alerta?: boolean; offset?: number; limit?: number
}
export interface ParamsCampana {
  capacidad: number; motivo?: Motivo | null; offset?: number; limit?: number
}
export interface BodyGuion {
  id: string; canal: 'llamada' | 'whatsapp'; tasa: number; monto: number
}

export const api = {
  estado: () => pedir<Estado>('/estado'),
  clientes: (p: ParamsClientes = {}) => pedir<Pagina<ClienteResumen>>('/clientes' + qs({ limit: 50, ...p })),
  cliente: (id: string) => pedir<ClienteDetalle>(`/clientes/${encodeURIComponent(id)}`),
  destacados: () => pedir<Destacado[]>('/destacados'),
  campana: (p: ParamsCampana) => pedir<Campana>('/campana' + qs({ limit: 50, ...p })),
  campanaCsv: async (p: Pick<ParamsCampana, 'capacidad' | 'motivo'>) => {
    let r: Response
    try { r = await fetch(urlCampanaCsv(p)) } catch { throw new ErrorApi(0, 'No se pudo conectar con la API') }
    if (!r.ok) throw new ErrorApi(r.status, `Error ${r.status}`)
    return parseCsv(await r.text())
  },
  gobernanza: () => pedir<Gobernanza>('/gobernanza'),
  cargar: (file: File) => {
    const fd = new FormData()
    fd.append('archivo', file)
    return pedir<{ job_id: string }>('/cargar', { method: 'POST', body: fd })
  },
  carga: (jobId: string) => pedir<Carga>(`/cargar/${encodeURIComponent(jobId)}`),
  guion: (body: BodyGuion) =>
    pedir<{ texto: string }>('/guion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
}

export const urlCampanaCsv = (p: Pick<ParamsCampana, 'capacidad' | 'motivo'>): string =>
  BASE + '/campana.csv' + qs(p)
