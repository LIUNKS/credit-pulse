import { describe, expect, it } from 'vitest'
import { filtrarOrdenar, parseCsv, puntosCaptura, resumirNiveles } from './listaCampana'

const csv = `ID_REGISTRO,p_v9,nivel,motivo,ticket_estimado
DL1,0.93,CRITICO,RETENCION_URGENTE,7600
DL2,0.30,ALTO,RENOVACION,25000
DL3,0.10,BAJO,RENOVACION,3000
`
describe('listaCampana', () => {
  const filas = parseCsv(csv)
  it('parsea', () => {
    expect(filas).toHaveLength(3)
    expect(filas[0]).toEqual({ id: 'DL1', prob: 0.93, nivel: 'CRITICO', motivo: 'RETENCION_URGENTE', monto: 7600 })
  })
  it('resume niveles', () => {
    expect(resumirNiveles(filas)).toEqual({ CRITICO: 1, ALTO: 1, MEDIO: 0, BAJO: 1 })
  })
  it('filtra por nivel y monto', () => {
    expect(filtrarOrdenar(filas, ['CRITICO', 'ALTO'], 'medio', 'prob').map((f) => f.id)).toEqual(['DL1'])
    expect(filtrarOrdenar(filas, [], 'alto', 'prob').map((f) => f.id)).toEqual(['DL2'])
  })
  it('ordena por monto', () => {
    expect(filtrarOrdenar(filas, [], 'todos', 'monto').map((f) => f.id)).toEqual(['DL2', 'DL1', 'DL3'])
  })
  it('puntos de captura 50% y 80%', () => {
    // suma 1.9: 50% -> 0.95 (2 llamadas: 1.4); 80% -> 1.52 (4 llamadas: 1.6)
    expect(puntosCaptura([0.1, 0.1, 0.9, 0.1, 0.5, 0.1, 0.1])).toEqual([{ fraccion: 0.5, llamadas: 2 }, { fraccion: 0.8, llamadas: 4 }])
    expect(puntosCaptura([])).toEqual([])
  })
})
