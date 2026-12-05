const PASOS = ['Cierre de mes', 'Validación de calidad', 'Scoring versión final', 'Plug-in Core', 'Listas CRM']
const ICONOS = ['1-cierre', '2-calidad', '3-scoring', '4-plugin', '5-crm']

/** activo: índice iluminado (-1 ninguno); completos: cantidad de pasos terminados */
export function FlujoMensual({ activo, completos }: { activo: number; completos: number }) {
  return (
    <ol aria-label="Flujo mensual" className="grid list-none grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5 p-0">
      {PASOS.map((p, i) => {
        const on = i === activo
        const ok = !on && i < completos
        const caja = on ? 'bg-plugin-primario text-white shadow-[0_0_0_3px_#B6F03C]' : ok ? 'bg-plugin-tinte text-plugin-texto' : 'bg-plugin-fondo text-plugin-suave'
        const dot = on ? 'bg-plugin-lima text-plugin-primario' : ok ? 'bg-plugin-acento text-white' : 'border border-plugin-input bg-white text-plugin-suave'
        return (
          <li key={p} aria-current={on ? 'step' : undefined} className={`flex items-center gap-2.5 rounded-[10px] p-3 ${caja}`}>
            <span className="relative flex-none">
              <img src={`/assets/ilustraciones/flujo-${ICONOS[i]}.webp`} alt="" aria-hidden="true" loading="lazy" className={`h-11 w-11 rounded-lg ${on ? '' : ok ? 'mix-blend-multiply' : 'opacity-60 grayscale'}`} />
              <span className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${dot}`}>{ok ? '✓' : i + 1}</span>
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold">{p}</span>
              <span className={`text-xs ${on ? 'text-plugin-lima' : 'text-plugin-suave'}`}>{on ? 'en curso' : ok ? 'listo' : 'pendiente'}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
