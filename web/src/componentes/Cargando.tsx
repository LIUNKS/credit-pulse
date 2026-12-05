export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div role="status" aria-busy="true" className="flex items-center gap-2 p-6 text-[13px] font-semibold text-plugin-acento">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-plugin-tinte border-t-plugin-acento" />
      {texto}
    </div>
  )
}
