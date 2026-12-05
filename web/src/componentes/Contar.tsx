import { useEffect, useRef } from 'react'
import gsap from 'gsap'

/** Cuenta desde el valor previo (o 0) hasta `valor`; termina siempre en fmt(valor). Sin animación con reduced-motion. */
export function Contar({ valor, fmt, dur = 0.7, desde0 = false }: { valor: number; fmt: (n: number) => string; dur?: number; desde0?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef(desde0 ? 0 : valor)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || prev.current === valor) { prev.current = valor; return }
    const o = { v: prev.current }
    prev.current = valor
    const t = gsap.to(o, { v: valor, duration: dur, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v) }, onComplete: () => { el.textContent = fmt(valor) } })
    return () => { t.kill(); el.textContent = fmt(valor) }
  }, [valor, fmt, dur])
  return <span ref={ref}>{fmt(valor)}</span>
}
