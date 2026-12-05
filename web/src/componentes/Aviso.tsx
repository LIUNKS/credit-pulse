import { Boton } from './ui'

export function Aviso({ mensaje, titulo, onReintentar }: { mensaje: string; titulo?: string; onReintentar?: () => void }) {
  return (
    <div role="alert" className="m-4 flex items-center gap-4 rounded-xl border border-[#f3c4bf] bg-white p-5">
      <img src="/assets/ilustraciones/estado-error.webp" alt="" aria-hidden="true" loading="lazy" className="hidden h-20 w-auto flex-none mix-blend-multiply sm:block" />
      <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2 font-semibold text-critico">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="7" x2="12" y2="13" />
          <line x1="12" y1="16.5" x2="12" y2="17" />
        </svg>
        {titulo ?? 'Algo salió mal'}
      </div>
      <div className="text-[13px] leading-normal text-plugin-ink2">{mensaje}</div>
      {onReintentar && (
        <div>
          <Boton onClick={onReintentar}>Reintentar</Boton>
        </div>
      )}
      </div>
    </div>
  )
}
