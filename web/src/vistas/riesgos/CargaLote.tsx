import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { useCarga } from '../../api/hooks'
import { Aviso } from '../../componentes/Aviso'
import { num } from '../../lib/formato'

export function CargaLote({ onProgreso }: { onProgreso: (p: number | null, listo: boolean) => void }) {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [falloLocal, setFalloLocal] = useState<string | null>(null)
  const subir = useMutation({
    mutationFn: api.cargar,
    onSuccess: (r) => setJobId(r.job_id),
    onError: (e: Error) => setFalloLocal(e.message),
  })
  const carga = useCarga(jobId)
  const c = carga.data
  const estado = c?.estado

  useEffect(() => {
    if (estado === 'LISTO') qc.invalidateQueries() // refresca header Estado y demás vistas
  }, [estado, qc])

  const procesando = subir.isPending || (!!jobId && !c) || estado === 'PROCESANDO'
  useEffect(() => {
    onProgreso(procesando ? (c?.progreso ?? 0) : null, estado === 'LISTO')
  }, [procesando, c?.progreso, estado, onProgreso])

  const elegir = (f?: File) => {
    if (!f) return
    setJobId(null)
    setFalloLocal(null)
    if (!f.name.toLowerCase().endsWith('.csv')) return setFalloLocal('El archivo debe ser .csv')
    subir.mutate(f)
  }
  const reiniciar = () => {
    setJobId(null)
    setFalloLocal(null)
    subir.reset()
    if (input.current) input.current.value = ''
  }
  const error = falloLocal ?? (estado === 'ERROR' ? (c?.mensaje ?? 'La carga falló') : carga.error?.message)
  const pctBarra = Math.round((c?.progreso ?? 0) * 100)

  return (
    <div className="flex flex-col gap-3.5">
      <div
        role="button"
        tabIndex={0}
        aria-label="Cargar archivo CSV"
        onClick={() => !procesando && input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !procesando && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); if (!procesando) elegir(e.dataTransfer.files[0]) }}
        className={`flex flex-col items-center gap-2 rounded-[10px] border-2 border-dashed p-[22px] text-center transition-colors ${
          arrastrando ? 'border-plugin-acento bg-plugin-tinte' : 'border-[#9FB3B6] bg-[#F7FAFA]'
        } ${procesando ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}
      >
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#0F766E" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3" /><polyline points="7,8 12,3 17,8" /><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" /></svg>
        <div className="text-sm font-semibold">Arrastra aquí el CSV del cierre de mes</div>
        <div className="text-xs text-plugin-suave">Solo .csv · ID_REGISTRO anonimizado</div>
        <span className="inline-flex min-h-10 items-center rounded-md border border-plugin-acento bg-white px-4 text-[13px] font-semibold text-plugin-acento">Seleccionar archivo</span>
        <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => elegir(e.target.files?.[0])} />
      </div>

      {procesando && (
        <div className="rounded-[10px] border border-plugin-borde px-3.5 py-3">
          <div className="flex items-center text-[13px]">
            <span>Procesando lote…</span>
            <span className="ml-auto font-mono font-medium">{pctBarra}%</span>
          </div>
          <div role="progressbar" aria-valuenow={pctBarra} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de carga" className="mt-2 h-2 overflow-hidden rounded-sm bg-plugin-esqueleto">
            <span className="block h-full bg-plugin-acento transition-all" style={{ width: `${pctBarra}%` }} />
          </div>
        </div>
      )}

      {estado === 'LISTO' && c && (
        <div role="status" className="flex items-center gap-2.5 rounded-[10px] bg-plugin-tinte px-3.5 py-2.5 text-[13px]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0F766E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="5,12 10,17 19,7" /></svg>
          <span>Carga completada: <b className="font-mono">{num(c.filas)}</b> filas · <b className="font-mono">{c.alertas.length}</b> alertas</span>
          <button type="button" onClick={reiniciar} className="ml-auto font-semibold text-plugin-acento underline">Cargar otro lote</button>
        </div>
      )}

      {error && <Aviso mensaje={error} onReintentar={reiniciar} />}
    </div>
  )
}
