export function Aviso({ mensaje, onReintentar }: { mensaje: string; onReintentar?: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded border border-critico/40 bg-critico/10 px-4 py-2 text-sm text-critico">
      <span className="flex-1">{mensaje}</span>
      {onReintentar && (
        <button onClick={onReintentar} className="rounded border border-critico/50 px-2 py-0.5 hover:bg-critico/10">
          Reintentar
        </button>
      )}
    </div>
  )
}
