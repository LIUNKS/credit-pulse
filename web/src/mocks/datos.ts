import type {
  Alerta, ClienteDetalle, ClienteResumen, Destacado, FichaCore, Gobernanza, Motivo, Nivel,
} from '../api/tipos'

// PRNG con semilla fija: los mismos 500 clientes sintéticos en cada recarga.
function mulberry32(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const FECHA_CORTE = '2025-09-30'
export const N_CLIENTES = 500
const r2 = (x: number) => Math.round(x * 100) / 100
const nivelDe = (p: number): Nivel => (p >= 0.5 ? 'CRITICO' : p >= 0.3 ? 'ALTO' : p >= 0.15 ? 'MEDIO' : 'BAJO')

interface Fila { resumen: ClienteResumen; detalle: ClienteDetalle }

function generar(): Fila[] {
  const rnd = mulberry32(20251205)
  const filas: Fila[] = []
  for (let i = 0; i < N_CLIENTES; i++) {
    // i 0..3 = destacados forzados (uno por categoría)
    const forzado = i < 4 ? i : -1
    const alerta = forzado === 0 || (forzado < 0 && rnd() < 0.05)
    const saldo = Math.round(1500 + Math.pow(rnd(), 2) * 38000)
    const tasa = r2(0.28 + rnd() * 0.45)
    const edad = Math.round(20 + rnd() * 48)
    const tarjetas = forzado === 2 ? 4 : Math.floor(Math.pow(rnd(), 2) * 4)
    const usoTarj = tarjetas ? Math.round(tarjetas * (800 + rnd() * 5000)) : 0
    const cmac = forzado === 1 ? 0.62 : r2(rnd() * 0.4)
    const sow = r2(rnd())
    const otras = Math.round(rnd() < 0.5 ? rnd() * 25000 : 0) + usoTarj
    const ingreso = alerta || rnd() < 0.08 ? null : Math.round(1200 + Math.pow(rnd(), 1.5) * 7000)

    let p9 = Math.min(0.95, 0.01 + Math.pow(rnd(), 2.6) * 0.8 + (alerta ? 0.25 : 0))
    if (forzado >= 0) p9 = [0.78, 0.52, 0.45, 0.41][forzado]
    p9 = Math.round(p9 * 1e4) / 1e4
    const p1 = Math.round(Math.min(0.95, 0.01 + p9 * 0.3 + Math.pow(rnd(), 2.6) * 0.55) * 1e4) / 1e4

    const motivo: Motivo =
      alerta || p9 >= 0.6 ? 'RETENCION_URGENTE'
      : tarjetas >= 3 ? 'CONSOLIDACION_TARJETA'
      : cmac >= 0.5 || otras > 15000 ? 'COMPRA_DEUDA_EXTERNA'
      : 'RENOVACION'
    const nivel = nivelDe(p9)
    const ticket = Math.round((saldo * (0.6 + rnd() * 0.5)) / 100) * 100 + 1000
    const id = `DL${1000000 + i}`

    const core: FichaCore = {
      id, fecha_corte: FECHA_CORTE, saldo_vigente: saldo, tasa_actual: tasa,
      cuotas_pagadas: Math.round(4 + rnd() * 30), meses_pendientes: Math.round(3 + rnd() * 30),
      avance_cuotas: r2(0.2 + rnd() * 0.7),
      calificacion_rcc: rnd() < 0.9 ? '0.NORMAL' : rnd() < 0.6 ? '1.CPP' : '2.DEFICIENTE',
      peor_atraso_rcc: rnd() < 0.8 ? 0 : Math.round(rnd() * 45),
      ingreso,
      ingreso_anterior: alerta ? 3200 : ingreso != null ? ingreso : null,
      cambio_ingreso: alerta ? -3200 : ingreso != null ? 0 : null,
      deuda_otras_entidades: otras, uso_tarjetas_rcc: usoTarj, entidades_tarjeta: tarjetas,
      entidades_consumo_3m: Math.min(tarjetas + 1, 5), entidades_sistema: Math.min(tarjetas + 2, 7),
      desembolsos_60m: Math.round(2 + rnd() * 8), monto_desembolsado: Math.round(saldo * (1 + rnd() * 0.6) / 100) * 100,
      cambio_deuda_otras: alerta ? 1800 : 0, cambio_uso_tarjetas: alerta ? 650 : 0, cambio_peor_atraso: 0,
      cambio_participacion_cmac: alerta ? 0.05 : 0, cambio_entidades_sistema: alerta ? 1 : 0, cambio_ratio_saldo: alerta ? -0.02 : 0,
      sow_ent: sow, participacion_cmac: cmac, antiguedad_sf: Math.round(12 + rnd() * 120),
      edad, genero: rnd() < 0.52 ? 'F' : 'M',
    }
    const factores = [
      { texto: alerta ? 'Ingreso declarado cambió a 0' : 'Ingreso estable', signo: alerta ? 1 : -1, peso: 0.9 },
      { texto: `Deuda en otras entidades S/ ${otras}`, signo: otras > 8000 ? 1 : -1, peso: 0.7 },
      { texto: `Participación en Cajas ${(cmac * 100).toFixed(0)}%`, signo: cmac > 0.3 ? 1 : -1, peso: 0.5 },
      { texto: `Tasa actual ${(tasa * 100).toFixed(1)}%`, signo: tasa > 0.5 ? 1 : -1, peso: 0.3 },
    ] as ClienteDetalle['plugin']['factores']
    filas.push({
      resumen: { id, p_v9: p9, p_v1: p1, nivel, motivo, alerta_roja: alerta, ticket_estimado: ticket },
      detalle: {
        core,
        plugin: {
          p_v9: p9, p_v1: p1, nivel, alerta_roja: alerta, motivo, factores,
          contraoferta: {
            ticket_estimado: ticket, tasa_actual: tasa,
            tasa_min: r2(Math.max(0.15, tasa - 0.2)), tasa_max: r2(tasa + 0.02),
            plazo_meses: 24, tasa_rentable_min: r2(Math.max(0.2, tasa - 0.12)),
          },
        },
      },
    })
  }
  return filas.sort((a, b) => b.resumen.p_v9 - a.resumen.p_v9)
}

export const FILAS = generar()

export const DESTACADOS: Destacado[] = [
  { id: 'DL1000000', titulo: 'Alerta roja', descripcion: 'El ingreso pasó a 0: re-evaluar antes de ofrecer.', categoria: 'ALERTA_ROJA' },
  { id: 'DL1000001', titulo: 'Fuga a Cajas', descripcion: 'Gran parte de su deuda ya está en Cajas.', categoria: 'FUGA_CMAC' },
  { id: 'DL1000002', titulo: 'Tarjetero multi-entidad', descripcion: 'Usa tarjetas en 4 entidades.', categoria: 'TARJETERO' },
  { id: 'DL1000003', titulo: 'Renovación', descripcion: 'Buen pagador con propensión media.', categoria: 'OTRO' },
]

export const ALERTAS: Alerta[] = [
  { codigo: 'ANTIGUEDAD_SF_CENSURA', severidad: 'MEDIA', mensaje: 'ANTIGÜEDAD_SF censurada en 120 meses', filas_afectadas: 1840 },
  { codigo: 'AVANCE_MONTO_NEGATIVO', severidad: 'ALTA', mensaje: 'Avance de monto negativo', filas_afectadas: 37 },
  { codigo: 'SALTO_TASA_OBJETIVO', severidad: 'INFO', mensaje: 'El lote no trae TARGET: no se puede medir el salto de tasa objetivo', filas_afectadas: 0 },
]

function sesgos(): Gobernanza['sesgos'] {
  const grupos: [('GENERO' | 'EDAD'), string, (f: FichaCore) => boolean][] = [
    ['GENERO', 'F', (f) => f.genero === 'F'], ['GENERO', 'M', (f) => f.genero === 'M'],
    ['EDAD', '18-29', (f) => f.edad < 30], ['EDAD', '30-44', (f) => f.edad >= 30 && f.edad < 45],
    ['EDAD', '45-59', (f) => f.edad >= 45 && f.edad < 60], ['EDAD', '60+', (f) => f.edad >= 60],
  ]
  const corte = FILAS[Math.floor(N_CLIENTES * 0.25)].resumen.p_v9
  return grupos.map(([variable, grupo, en]) => {
    const g = FILAS.filter((f) => en(f.detalle.core))
    const n = g.length
    return {
      variable, grupo, n,
      p_media: n ? g.reduce((s, f) => s + f.resumen.p_v9, 0) / n : 0,
      tasa_seleccion_top: n ? g.filter((f) => f.resumen.p_v9 >= corte).length / n : 0,
      tasa_real: Math.round((0.1 + (n % 7) / 100) * 1e4) / 1e4,
    }
  })
}

export const GOBERNANZA: Gobernanza = {
  metricas: [
    { modelo: 'v1', auc_temporal: 0.716, auc_anidado: null },
    { modelo: 'v9', auc_temporal: 0.737, auc_anidado: 0.7299 },
  ],
  lift: [
    { capacidad: 1000, v9: 410, v1: 320, aleatorio: 90 },
    { capacidad: 3000, v9: 980, v1: 790, aleatorio: 270 },
    { capacidad: 5000, v9: 1520, v1: 1260, aleatorio: 450 },
    { capacidad: 10000, v9: 2610, v1: 2240, aleatorio: 900 },
    { capacidad: 20000, v9: 4080, v1: 3720, aleatorio: 1800 },
  ],
  sesgos: sesgos(),
  alertas: ALERTAS,
}
