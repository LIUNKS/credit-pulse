export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div role="status" className="animate-pulse p-6 text-sm text-plugin-suave">
      {texto}
    </div>
  )
}
