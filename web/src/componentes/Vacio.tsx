/** Estado vacío: ilustración + texto. `compacto` para espacios chicos (inline). */
export function Vacio({ texto, compacto = false }: { texto: string; compacto?: boolean }) {
  return (
    <div className={`flex items-center ${compacto ? 'gap-2' : 'flex-col gap-1 py-4 text-center'} text-plugin-suave`}>
      <img src="/assets/ilustraciones/estado-vacio.webp" alt="" aria-hidden="true" loading="lazy" className={`${compacto ? 'h-9' : 'h-24'} w-auto mix-blend-multiply`} />
      <span className={compacto ? 'text-xs' : 'text-sm'}>{texto}</span>
    </div>
  )
}
