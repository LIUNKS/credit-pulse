import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { Motivo } from '../../api/tipos'
import { generarGuion } from '../../lib/guion'

type Canal = 'llamada' | 'whatsapp'
type P = { id: string; motivo: Motivo; tasa: number; monto: number; cuota: number; plazo: number }

export default function Guion(p: P) {
  const [canal, setCanal] = useState<Canal | null>(null)
  const [ok, setOk] = useState(false)
  // API opcional; si falla o tarda, se usa la plantilla local (siempre funciona offline)
  const remoto = useQuery({
    queryKey: ['guion', p.id, canal, p.tasa, p.monto],
    queryFn: () => api.guion({ id: p.id, canal: canal!, tasa: p.tasa, monto: p.monto }),
    enabled: !!canal, retry: false, staleTime: 60_000,
  })
  const texto = canal ? (remoto.data?.texto ?? generarGuion({ ...p, canal })) : ''
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1500) } catch { /* sin permiso de portapapeles */ }
  }
  const btn = (c: Canal, t: string) => (
    <button onClick={() => setCanal(c)} aria-pressed={canal === c} className={`rounded border px-3 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-plugin-primario ${canal === c ? 'border-plugin-primario bg-plugin-primario text-white' : 'border-plugin-borde hover:bg-plugin-fondo'}`}>{t}</button>
  )
  return (
    <div className="space-y-2">
      <div className="flex gap-2">{btn('llamada', 'Guion llamada')}{btn('whatsapp', 'Guion WhatsApp')}</div>
      {canal && (
        <div className="rounded border border-plugin-borde bg-plugin-fondo p-2">
          <pre className="max-h-28 overflow-auto whitespace-pre-wrap font-sans text-xs">{texto}</pre>
          <button onClick={copiar} className="mt-1 rounded bg-plugin-acento px-3 py-1 text-xs font-bold text-plugin-primario focus-visible:outline-2 focus-visible:outline-plugin-primario">{ok ? 'Copiado ✓' : 'Copiar'}</button>
        </div>
      )}
    </div>
  )
}
