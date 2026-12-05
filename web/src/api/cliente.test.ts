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

  it('error de red -> ErrorApi status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const e = await api.cliente('X').catch((x) => x)
    expect(e).toBeInstanceOf(ErrorApi)
    expect(e.status).toBe(0)
    expect(e.message).toBe('No se pudo conectar con la API')
  })
})
