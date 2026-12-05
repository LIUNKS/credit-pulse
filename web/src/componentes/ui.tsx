import type { ReactNode } from 'react'

export type Nivel = 'critico' | 'alto' | 'medio' | 'bajo'

/** Superficie blanca del plug-in. `core` = ventana beige con bevel (Banco Andino). */
export function Card({ children, className = '', core = false }: { children: ReactNode; className?: string; core?: boolean }) {
  return (
    <div
      className={
        (core
          ? 'border border-core-borde bg-core-panel font-core text-core-texto shadow-bevel '
          : 'rounded-xl border border-plugin-borde bg-plugin-panel shadow-card ') + className
      }
    >
      {children}
    </div>
  )
}

const NIVEL: Record<Nivel, string> = {
  critico: 'bg-critico text-white',
  alto: 'bg-alto text-white',
  medio: 'bg-medio text-medio-texto',
  bajo: 'bg-bajo text-white',
}

/** Pastilla de semáforo; siempre con texto (el color no es la única señal). */
export function Badge({ nivel, children }: { nivel: Nivel; children?: ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-[0.06em] ${NIVEL[nivel]}`}>
      {children ?? nivel}
    </span>
  )
}

/** Etiqueta pequeña en mayúsculas sobre un bloque. */
export function Overline({ children }: { children: ReactNode }) {
  return <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-plugin-suave">{children}</div>
}

/** Título de sección (h2 Space Grotesk 17px). */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-[17px] font-semibold leading-snug">{children}</h2>
}

/** Cifra grande con etiqueta. `nivel` colorea el valor. */
export function Kpi({ valor, etiqueta, nivel, grande = false }: { valor: ReactNode; etiqueta: ReactNode; nivel?: Nivel; grande?: boolean }) {
  const color = nivel ? { critico: 'text-critico', alto: 'text-alto', medio: 'text-plugin-texto', bajo: 'text-bajo' }[nivel] : ''
  return (
    <div>
      <div className={`font-display font-bold tracking-[-0.03em] ${grande ? 'text-[52px] leading-[1.05]' : 'text-[30px] leading-tight'} ${color}`}>{valor}</div>
      <Overline>{etiqueta}</Overline>
    </div>
  )
}

/** Botón: primario (teal), secundario (borde teal) o neutro (borde gris). */
export function Boton({
  variante = 'primario',
  className = '',
  ...p
}: { variante?: 'primario' | 'secundario' | 'neutro' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const v = {
    primario: 'bg-plugin-acento text-white hover:bg-plugin-acento-hover',
    secundario: 'border border-plugin-acento bg-white text-plugin-acento hover:bg-plugin-tinte',
    neutro: 'border border-plugin-input bg-white text-plugin-texto hover:bg-plugin-fondo',
  }[variante]
  return <button type="button" {...p} className={`min-h-10 rounded-md px-4 text-[13px] font-semibold disabled:opacity-50 ${v} ${className}`} />
}

/** Chip de filtro (pill 32px). */
export function Chip({ activo = false, className = '', ...p }: { activo?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      {...p}
      className={`min-h-8 rounded-full border px-3 text-xs font-semibold ${activo ? 'border-plugin-acento bg-plugin-acento text-white' : 'border-plugin-input bg-white text-plugin-texto'} ${className}`}
    />
  )
}
