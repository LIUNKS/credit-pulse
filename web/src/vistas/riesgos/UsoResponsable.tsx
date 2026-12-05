import { Card, SectionTitle } from '../../componentes/ui'

const ico = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: '#0F766E', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export function UsoResponsable() {
  return (
    <section aria-label="Uso responsable" className="flex min-w-0 flex-col gap-4">
      <Card className="flex-1 px-4 py-4 sm:px-5 sm:py-[18px]">
        <img src="/assets/ilustraciones/riesgos-responsable.webp" alt="Balanza, escudo e ID anonimizado: uso responsable de datos" loading="lazy" className="mb-4 h-32 w-full object-contain" />
        <div className="flex items-center gap-2">
          <svg {...ico}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
          <SectionTitle>Privacidad</SectionTitle>
        </div>
        <ul className="mt-2.5 list-disc pl-[18px] text-[13px] leading-[1.6]">
          <li>Solo se procesa <span className="font-mono">ID_REGISTRO</span> anonimizado.</li>
          <li>Sin PII: ni nombres, DNI, teléfonos ni direcciones.</li>
          <li>Todo el procesamiento es local y offline.</li>
        </ul>
      </Card>
      <Card className="flex-1 px-4 py-4 sm:px-5 sm:py-[18px]">
        <div className="flex items-center gap-2">
          <svg {...ico}><circle cx="12" cy="12" r="9" /><line x1="12" y1="11" x2="12" y2="16" /><line x1="12" y1="8" x2="12" y2="8.5" /></svg>
          <SectionTitle>Declaración de uso de IA</SectionTitle>
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.6]">
          Se utiliza un modelo de lenguaje (LLM) para generar los guiones y mensajes sugeridos para los clientes. La IA apoya al asesor comercial y no reemplaza su decisión.
        </p>
      </Card>
    </section>
  )
}
