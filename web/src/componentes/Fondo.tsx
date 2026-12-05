import { useEffect, useRef } from 'react'
import gsap from 'gsap'

// Fondo decorativo: manchas con degradado radial (sin filtros), curvas de nivel y una línea de pulso.
const BLOBS = [
  { id: 'a', cx: 160, cy: 140, r: 420, c: '#0f766e', o: 0.16 },
  { id: 'b', cx: 1300, cy: 220, r: 380, c: '#5eead4', o: 0.2 },
  { id: 'c', cx: 980, cy: 820, r: 460, c: '#b6f03c', o: 0.12 },
  { id: 'd', cx: 120, cy: 780, r: 340, c: '#4b2142', o: 0.07 },
]
const PULSO = 'M-40 640 H260 L310 640 L350 540 L410 740 L460 600 L500 640 H900 L950 640 L990 560 L1040 700 L1080 640 H1500'

export default function Fondo() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      gsap.utils.toArray<SVGElement>('[data-blob]').forEach((el, i) => {
        gsap.to(el, { x: gsap.utils.random(-60, 60), y: gsap.utils.random(-50, 50), scale: gsap.utils.random(0.9, 1.12), svgOrigin: `${el.dataset.blob}`, duration: 14 + i * 3, ease: 'sine.inOut', repeat: -1, yoyo: true })
      })
      gsap.to('[data-curva]', { rotation: 360, svgOrigin: '720 450', duration: 240, ease: 'none', repeat: -1 })
      gsap.to('[data-pulso]', { strokeDashoffset: -1200, duration: 18, ease: 'none', repeat: -1 })
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <svg ref={ref} aria-hidden="true" focusable="false" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="pointer-events-none fixed inset-0 -z-10 h-full w-full">
      <defs>
        {BLOBS.map((b) => (
          <radialGradient key={b.id} id={`fondo-${b.id}`}>
            <stop offset="0" stopColor={b.c} stopOpacity={b.o} />
            <stop offset="1" stopColor={b.c} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      {BLOBS.map((b) => <circle key={b.id} data-blob={`${b.cx} ${b.cy}`} cx={b.cx} cy={b.cy} r={b.r} fill={`url(#fondo-${b.id})`} />)}
      <g fill="none" stroke="#0f766e" strokeOpacity="0.07" strokeWidth="1.5">
        <g data-curva>
          <ellipse cx="720" cy="450" rx="360" ry="220" />
          <ellipse cx="720" cy="450" rx="520" ry="330" />
          <ellipse cx="720" cy="450" rx="700" ry="440" />
        </g>
      </g>
      <path data-pulso d={PULSO} fill="none" stroke="#0f766e" strokeOpacity="0.14" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="300 300" />
    </svg>
  )
}
