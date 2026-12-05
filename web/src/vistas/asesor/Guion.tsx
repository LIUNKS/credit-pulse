import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { Motivo } from '../../api/tipos'
import { Overline } from '../../componentes/ui'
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
    <button type="button" onClick={() => setCanal(c)} aria-pressed={canal === c}
      className={`min-h-7 rounded-md border px-2.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-acento ${canal === c ? 'border-plugin-primario bg-plugin-primario text-white' : 'border-plugin-input bg-white text-plugin-texto hover:bg-plugin-fondo'}`}>{t}</button>
  )
  return (
    <div className="flex flex-1 flex-col rounded-lg border border-plugin-borde px-3.5 py-2.5">
      <div className="flex items-center gap-1.5">
        <span className="mr-auto"><Overline>Guion en 1 clic</Overline></span>
        {btn('llamada', 'Guion llamada')}{btn('whatsapp', 'Guion WhatsApp')}
      </div>
      <p className="my-2 max-h-36 min-h-16 flex-1 overflow-auto whitespace-pre-line rounded-md bg-plugin-fondo px-3 py-2.5 text-[13px] leading-normal">
        {texto || <span className="text-plugin-suave">Elige llamada o WhatsApp para generar el guion con la oferta simulada.</span>}
      </p>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-plugin-suave">Sin datos personales: completar [Nombre] en la llamada.</span>
        {canal && (
          <button type="button" onClick={copiar}
            className="ml-auto flex min-h-8 items-center gap-1.5 rounded-md border border-plugin-acento bg-white px-3 text-[13px] font-semibold text-plugin-acento hover:bg-plugin-tinte focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plugin-acento">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" />
            </svg>
            {ok ? 'Copiado ✓' : 'Copiar'}
          </button>
        )}
      </div>
    </div>
  )
}
