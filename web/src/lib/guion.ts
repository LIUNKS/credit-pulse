import type { Motivo } from '../api/tipos'
import { pct, soles } from './formato'

type Datos = { motivo: Motivo; canal: 'llamada' | 'whatsapp'; tasa: number; monto: number; cuota: number; plazo: number }

const oferta = (d: Datos) =>
  `${soles(d.monto)} a ${d.plazo} meses, con una tasa de ${pct(d.tasa)} y una cuota de ${soles(d.cuota)} al mes`

const LLAMADA: Record<Motivo, (d: Datos) => string> = {
  RETENCION_URGENTE: (d) =>
    `Apertura: Buenos días, estimado/a cliente, le habla su asesor de Banco Andino. Lo/la llamo porque valoramos mucho su confianza.\n` +
    `Gancho: Hemos revisado su historial y queremos ofrecerle una mejora preferente antes de que lo necesite.\n` +
    `Oferta: ${oferta(d)}.\n` +
    `Cierre: ¿Le parece si lo dejamos listo hoy mismo? Solo toma unos minutos.`,
  COMPRA_DEUDA_EXTERNA: (d) =>
    `Apertura: Buenas tardes, estimado/a cliente, le saluda su asesor de Banco Andino.\n` +
    `Gancho: Sabemos que mantiene deudas en otras entidades; podemos reunirlas en una sola cuota más baja.\n` +
    `Oferta: ${oferta(d)}.\n` +
    `Cierre: Si le conviene, iniciamos la compra de deuda hoy y usted ahorra en intereses.`,
  CONSOLIDACION_TARJETA: (d) =>
    `Apertura: Buenos días, estimado/a cliente, habla su asesor de Banco Andino.\n` +
    `Gancho: Notamos que sus tarjetas le están costando más de lo necesario; podemos consolidarlas en un préstamo.\n` +
    `Oferta: ${oferta(d)}.\n` +
    `Cierre: ¿Coordinamos la consolidación esta semana para ordenar sus pagos?`,
  RENOVACION: (d) =>
    `Apertura: Buenas tardes, estimado/a cliente, le llama su asesor de Banco Andino para agradecerle su puntualidad.\n` +
    `Gancho: Por su buen comportamiento de pago, tiene una renovación disponible.\n` +
    `Oferta: ${oferta(d)}.\n` +
    `Cierre: ¿Desea que le dejemos el desembolso programado?`,
}

const WHATSAPP: Record<Motivo, (d: Datos) => string> = {
  RETENCION_URGENTE: (d) =>
    `Hola, estimado/a cliente 👋 Somos Banco Andino. Queremos mejorar su crédito: ${oferta(d)}. ¿Le interesa? Responda SÍ y su asesor lo contacta hoy.`,
  COMPRA_DEUDA_EXTERNA: (d) =>
    `Hola, estimado/a cliente 👋 Desde Banco Andino podemos unir sus deudas de otras entidades en una sola: ${oferta(d)}. Responda SÍ y le explicamos el ahorro.`,
  CONSOLIDACION_TARJETA: (d) =>
    `Hola, estimado/a cliente 👋 En Banco Andino le ayudamos a ordenar sus tarjetas con un solo préstamo: ${oferta(d)}. ¿Lo vemos? Responda SÍ.`,
  RENOVACION: (d) =>
    `Hola, estimado/a cliente 👋 Gracias por su puntualidad. En Banco Andino tiene una renovación lista: ${oferta(d)}. Responda SÍ para continuar.`,
}

export const generarGuion = (d: Datos): string => (d.canal === 'llamada' ? LLAMADA : WHATSAPP)[d.motivo](d)
