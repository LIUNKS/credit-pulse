import { useEffect, useState } from 'react'

export const RUTAS = ['asesor', 'campana', 'riesgos'] as const
export type Ruta = (typeof RUTAS)[number]

function leer(): { ruta: Ruta; params: URLSearchParams } {
  const [r, q = ''] = location.hash.replace(/^#/, '').split('?')
  return { ruta: (RUTAS as readonly string[]).includes(r) ? (r as Ruta) : 'asesor', params: new URLSearchParams(q) }
}

export function useHash() {
  const [h, setH] = useState(leer)
  useEffect(() => {
    const f = () => setH(leer())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return h
}
