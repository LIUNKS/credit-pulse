import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ErrorApi } from './cliente'

afterEach(() => vi.unstubAllGlobals())

describe('cliente API', () => {
  it('404 con detail -> ErrorApi con status y mensaje', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: 'no existe' }), { status: 404 }),
    ))
    const e = await api.cliente('X').catch((x) => x)
    expect(e).toBeInstanceOf(ErrorApi)
    expect(e.status).toBe(404)
    expect(e.message).toBe('no existe')
  })

  it('422 de validación -> mensaje legible por campo', async () => {
    const detail = [{ loc: ['query', 'capacidad'], msg: 'Input should be less than or equal to 100000', type: 'less_than_equal' }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail }), { status: 422 })))
    const e = await api.campana({ capacidad: 999999 }).catch((x) => x)
    expect(e.status).toBe(422)
    expect(e.message).toBe('capacidad: Input should be less than or equal to 100000')
  })

  it('500 en texto plano -> mensaje del servidor', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Internal Server Error', { status: 500 })))
    const e = await api.estado().catch((x) => x)
    expect(e.status).toBe(500)
    expect(e.message).toBe('Error del servidor (500). Intenta de nuevo.')
  })

  it('no JSON no-500 -> Error status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 502 })))
    const e = await api.estado().catch((x) => x)
    expect(e.message).toBe('Error 502')
  })

  it('error de red -> ErrorApi status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const e = await api.cliente('X').catch((x) => x)
    expect(e).toBeInstanceOf(ErrorApi)
    expect(e.status).toBe(0)
    expect(e.message).toBe('No se pudo conectar con la API')
  })
})
