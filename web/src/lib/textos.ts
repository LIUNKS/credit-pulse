/** Textos en lenguaje de negocio para las alertas de calidad de datos (clave: `codigo` del API). */
export const TEXTOS_ALERTA: Record<string, { titulo: string; explicacion: string; accion: string }> = {
  ANTIGUEDAD_SF_CENSURA: {
    titulo: 'Antigüedad en el sistema financiero limitada por la SBS',
    explicacion: 'La SBS solo registra hasta cierto punto el tiempo que una persona lleva en el sistema financiero, así que muchos clientes de larga data aparecen con la misma antigüedad.',
    accion: 'El modelo corrige este tope automáticamente.',
  },
  AVANCE_MONTO_NEGATIVO: {
    titulo: 'Créditos recientes con avance negativo',
    explicacion: 'Algunos créditos recién desembolsados muestran un avance de pago negativo por los intereses o el periodo de gracia.',
    accion: 'El sistema ajusta esos valores antes de calcular.',
  },
  ALERTA_REVALUACION_INGRESO: {
    titulo: 'Clientes con ingreso actualizado el mes pasado',
    explicacion: 'Es la señal más fuerte: cerca de 3 de cada 4 de estos clientes toman un nuevo crédito.',
    accion: 'Los prioriza en la lista de campaña.',
  },
  INGRESOS_FALTANTES: {
    titulo: 'Clientes sin ingreso declarado',
    explicacion: 'Algunos clientes no tienen ingreso registrado.',
    accion: 'El modelo los evalúa igual, sin inventar valores.',
  },
  SALTO_TASA_OBJETIVO: {
    titulo: 'Monitoreo de cambios bruscos en la toma de créditos',
    explicacion: 'Vigila si de pronto cambia cuántos clientes toman un crédito. Necesita conocer el resultado del mes siguiente.',
    accion: 'Se activa al cierre del mes siguiente.',
  },
}
