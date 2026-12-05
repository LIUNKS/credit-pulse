const PASOS = ['Cierre de mes', 'Validación de calidad', 'Scoring v9', 'Plug-in Core', 'Listas CRM']

/** activo: índice iluminado (-1 ninguno); completos: cantidad de pasos terminados */
export function FlujoMensual({ activo, completos }: { activo: number; completos: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Flujo mensual">
      {PASOS.map((p, i) => {
        const on = i === activo
        const ok = i < completos
        return (
          <li key={p} className="flex flex-1 items-center gap-2">
            <div
              aria-current={on ? 'step' : undefined}
              className={`flex-1 rounded border px-2 py-2 text-center text-xs font-medium transition-colors ${
                on
                  ? 'animate-pulse border-plugin-acento bg-plugin-acento text-plugin-primario'
                  : ok
                    ? 'border-plugin-acento/60 bg-plugin-acento/10 text-plugin-primario'
                    : 'border-plugin-borde bg-plugin-panel text-plugin-suave'
              }`}
            >
              <span className="mr-1 font-mono">{i + 1}</span>
              {p}
            </div>
            {i < PASOS.length - 1 && <span aria-hidden className="text-plugin-suave">→</span>}
          </li>
        )
      })}
    </ol>
  )
}
