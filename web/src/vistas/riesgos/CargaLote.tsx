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
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        aria-label="Cargar archivo CSV"
        onClick={() => !procesando && input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !procesando && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); if (!procesando) elegir(e.dataTransfer.files[0]) }}
        className={`cursor-pointer rounded border-2 border-dashed px-4 py-6 text-center text-sm transition-colors ${
          arrastrando ? 'border-plugin-acento bg-plugin-acento/10' : 'border-plugin-borde hover:border-plugin-suave'
        } ${procesando ? 'cursor-wait opacity-60' : ''}`}
      >
        <p className="font-medium">Arrastre el CSV del cierre de mes o haga clic para elegirlo</p>
        <p className="text-xs text-plugin-suave">Solo .csv · ID_REGISTRO anonimizado</p>
        <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => elegir(e.target.files?.[0])} />
      </div>

      {procesando && (
        <div role="progressbar" aria-valuenow={pctBarra} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de carga">
          <div className="h-2 overflow-hidden rounded bg-plugin-borde">
            <div className="h-full bg-plugin-acento transition-all" style={{ width: `${pctBarra}%` }} />
          </div>
          <p className="mt-1 text-xs text-plugin-suave">Procesando… {pctBarra}%</p>
        </div>
      )}

      {estado === 'LISTO' && c && (
        <div role="status" className="rounded border border-bajo/40 bg-bajo/10 px-3 py-2 text-sm">
          Carga completada: <b>{num(c.filas)}</b> filas · <b>{c.alertas.length}</b> alertas.
          <button onClick={reiniciar} className="ml-3 underline">Cargar otro lote</button>
        </div>
      )}

      {error && <Aviso mensaje={error} onReintentar={reiniciar} />}
    </div>
  )
}
