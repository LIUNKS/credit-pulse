// Fuente de verdad: equipo/ACUERDOS_FRONT_API.md §2. No cambiar sin avisar.
export type Nivel = 'CRITICO' | 'ALTO' | 'MEDIO' | 'BAJO'
export type Motivo =
  | 'RETENCION_URGENTE'
  | 'COMPRA_DEUDA_EXTERNA'
  | 'CONSOLIDACION_TARJETA'
  | 'RENOVACION'

export interface Pagina<T> {
  total: number
  items: T[]
}

export interface Estado {
  dataset: string
  filas: number
  fecha_corte: string
  motor: 'v9' | 'mock'
  actualizado: string
}

export interface ClienteResumen {
  id: string
  p_v9: number
  p_v1: number
  nivel: Nivel
  motivo: Motivo
  alerta_roja: boolean
  ticket_estimado: number
}

export interface FichaCore {
  id: string
  fecha_corte: string
  saldo_vigente: number
  tasa_actual: number
  cuotas_pagadas: number
  meses_pendientes: number
  avance_cuotas: number
  calificacion_rcc: string
  peor_atraso_rcc: number
  ingreso: number | null
  ingreso_anterior?: number | null
  cambio_ingreso?: number | null
  deuda_otras_entidades: number
  entidades_consumo_3m?: number | null
  entidades_sistema?: number | null
  desembolsos_60m?: number | null
  monto_desembolsado?: number | null
  cambio_deuda_otras?: number | null
  cambio_uso_tarjetas?: number | null
  cambio_peor_atraso?: number | null
  cambio_participacion_cmac?: number | null
  cambio_entidades_sistema?: number | null
  cambio_ratio_saldo?: number | null
  uso_tarjetas_rcc: number
  entidades_tarjeta: number
  sow_ent: number
  participacion_cmac: number
  antiguedad_sf: number
  edad: number
  genero: 'F' | 'M'
}

export interface Factor {
  texto: string
  signo: 1 | -1
  peso: number
}

export interface Contraoferta {
  ticket_estimado: number
  tasa_actual: number
  tasa_min: number
  tasa_max: number
  plazo_meses: number
  tasa_rentable_min: number
}

export interface Plugin {
  p_v9: number
  p_v1: number
  nivel: Nivel
  alerta_roja: boolean
  motivo: Motivo
  factores: Factor[]
  contraoferta: Contraoferta
}

export interface ClienteDetalle {
  core: FichaCore
  plugin: Plugin
}

export interface Destacado {
  id: string
  titulo: string
  descripcion: string
  categoria: 'ALERTA_ROJA' | 'FUGA_CMAC' | 'TARJETERO' | 'OTRO'
}

export interface ResultadoModelo {
  modelo: 'v9' | 'v1' | 'aleatorio'
  desembolsos_esperados: number
  soles_en_juego: number
}

export interface Campana {
  capacidad: number
  motivo: Motivo | null
  resultados: ResultadoModelo[]
  top: Pagina<ClienteResumen>
}

export interface PuntoLift {
  capacidad: number
  v9: number
  v1: number
  aleatorio: number
}

export interface Sesgo {
  variable: 'GENERO' | 'EDAD'
  grupo: string
  n: number
  p_media: number
  tasa_seleccion_top: number
  tasa_real: number | null
}

export interface Alerta {
  codigo: string
  severidad: 'ALTA' | 'MEDIA' | 'INFO'
  mensaje: string
  filas_afectadas: number
}

export interface Gobernanza {
  metricas: { modelo: string; auc_temporal: number; auc_anidado: number | null }[]
  lift: PuntoLift[]
  sesgos: Sesgo[]
  alertas: Alerta[]
}

export interface Carga {
  estado: 'PROCESANDO' | 'LISTO' | 'ERROR'
  progreso: number
  mensaje: string | null
  filas: number | null
  alertas: Alerta[]
}
