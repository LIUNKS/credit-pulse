# CreditPulse — Acuerdos Front ↔ API ↔ Negocio

Para: **Johan (Integrante 1 · API y motor v9)** y **Integrante 3 (Negocio y pitch)**
De: equipo front (Integrante 2) · 2026-12-05
Diseño completo: [`docs/superpowers/specs/2026-12-05-credit-pulse-front-design.md`](../docs/superpowers/specs/2026-12-05-credit-pulse-front-design.md)

---

## 1. Stack y reparto

| Pieza | Quién | Stack |
|---|---|---|
| API + motor v9 | Johan | FastAPI (Python) en `data-league` |
| Front (3 vistas) | Front | Vite + React + TypeScript + Tailwind + ECharts, en `credit-pulse/web` |
| Supuestos financieros, casos de demo, pitch | Integrante 3 | — |

- **Front sin lógica de modelo:** el front solo consume la API. Hasta que la API exista, usamos un **mock con este mismo contrato**, así que **no estás bloqueando a nadie**, pero cualquier cambio de nombre de campo nos cuesta re-trabajo.
- **Demo 100 % offline:** la API corre en la laptop (`http://localhost:8000`) y el front no usa CDN.

---

## 2. Para Johan — Contrato de la API

Todo bajo `/api`, en JSON y con `snake_case`. **Las probabilidades y las tasas van como fracción** (0.42 = 42 %; las tasas son TEA). Los montos van en soles, sin formato.

Los errores responden con 4xx y `{"detail": "mensaje legible para el usuario"}`: el front muestra `detail` tal cual. **Nunca un 500 con stacktrace por datos raros.**

**Necesitamos de tu lado:**
- **CORS** abierto a `http://localhost:5173`.
- **Inferencia en CPU:** XGBoost con `device="cpu"`; la laptop de la demo puede no tener GPU.
- **Respuestas rápidas:** < 300 ms por endpoint con 68k clientes. Tener el DataFrame en memoria alcanza.

### Tipos (TypeScript, fuente de verdad: `web/src/api/tipos.ts`)

```ts
type Nivel  = 'CRITICO' | 'ALTO' | 'MEDIO' | 'BAJO'          // cortes los defines tú
type Motivo = 'RETENCION_URGENTE' | 'COMPRA_DEUDA_EXTERNA' | 'CONSOLIDACION_TARJETA' | 'RENOVACION'

interface Pagina<T> { total: number; items: T[] }

interface Estado {               // GET /api/estado
  dataset: string                // ej. "prueba.csv" o el nombre del archivo cargado
  filas: number
  fecha_corte: string            // "2025-09-30"
  motor: 'v9' | 'mock'
  actualizado: string            // ISO datetime
}

interface ClienteResumen {
  id: string                     // ID_REGISTRO
  p_v9: number; p_v1: number
  nivel: Nivel; motivo: Motivo
  alerta_roja: boolean           // D1_INGRESO != 0
  ticket_estimado: number        // S/
}

interface FichaCore {            // datos crudos, lo que mostraría el Core
  id: string; fecha_corte: string
  saldo_vigente: number          // SALDO_VIGENTE
  tasa_actual: number            // TASA_MAXIMA_ACTUAL_ENT (fracción)
  cuotas_pagadas: number         // NRO_CUO_PAG_MIN
  meses_pendientes: number       // MESES_PENDIENTES_MAX
  avance_cuotas: number          // AVANCE_CUO_TOT (fracción)
  calificacion_rcc: string       // PEOR_CALIFICACION_RCC_ULT12M, ej. "0.NORMAL"
  peor_atraso_rcc: number        // PEOR_ATRASO_RCC (días)
  ingreso: number | null         // INGRESO
  ingreso_anterior?: number | null        // INGRESO - D1_INGRESO (ingreso del mes anterior)
  cambio_ingreso?: number | null          // D1_INGRESO (variación mensual, S/)
  deuda_otras_entidades: number  // SALDO_OTRAS_RCC (derivada tuya)
  entidades_consumo_3m?: number | null    // NROENT_DIR_CONSUMO_RCC_3M
  entidades_sistema?: number | null       // NROENT_TOT_RCC
  desembolsos_60m?: number | null         // NRO_DESEMBOLSOS_ENT_ULT60M
  monto_desembolsado?: number | null      // MONTO_DESEMBOLSADO_ENT (S/)
  cambio_deuda_otras?: number | null      // D1_SALDO_OTRAS_RCC (S/, variación mensual)
  cambio_uso_tarjetas?: number | null     // D1_MTOUSO_TARJETA_RCC (S/, variación mensual)
  cambio_peor_atraso?: number | null      // D1_PEOR_ATRASO_RCC (días, variación mensual)
  cambio_participacion_cmac?: number | null // D1_SALDO_CMAC_ENTRE_SALDOTOT (fracción, puntos porcentuales/100)
  cambio_entidades_sistema?: number | null  // D1_NROENT_TOT_RCC (variación mensual)
  cambio_ratio_saldo?: number | null      // D1_RATIO_SALDO_ENT_1M (variación mensual del ratio de saldo, fracción)
  uso_tarjetas_rcc: number       // MTOUSO_TARJETA_RCC
  entidades_tarjeta: number      // NROENT_USO_TARJ_RCC
  sow_ent: number                // SOW_ENT (fracción)
  participacion_cmac: number     // SALDO_CMAC_ENTRE_SALDOTOT (fracción)
  antiguedad_sf: number          // ANTIGÜEDAD_SF
  edad: number; genero: 'F' | 'M'
}

interface Factor { texto: string; signo: 1 | -1; peso: number }  // peso 0..1, ordenados desc, exactamente 4

interface Contraoferta {
  ticket_estimado: number        // S/
  tasa_actual: number
  tasa_min: number; tasa_max: number   // rango competitivo para el slider
  plazo_meses: number
  tasa_rentable_min: number      // por debajo de esto el banco pierde
}

interface Plugin {
  p_v9: number; p_v1: number; nivel: Nivel; alerta_roja: boolean
  motivo: Motivo; factores: Factor[]; contraoferta: Contraoferta
}

interface ClienteDetalle { core: FichaCore; plugin: Plugin }

interface Destacado {
  id: string; titulo: string; descripcion: string
  categoria: 'ALERTA_ROJA' | 'FUGA_CMAC' | 'TARJETERO' | 'OTRO'
}

interface ResultadoModelo {
  modelo: 'v9' | 'v1' | 'aleatorio'
  desembolsos_esperados: number  // Σ p_v9 del top-N según ese modelo (aleatorio = N × media p_v9)
  soles_en_juego: number         // Σ p_v9 · ticket_estimado del mismo top-N
}

interface Campana {
  capacidad: number; motivo: Motivo | null
  resultados: ResultadoModelo[]  // siempre los 3
  top: Pagina<ClienteResumen>    // top-N por v9, paginado
}

interface PuntoLift { capacidad: number; v9: number; v1: number; aleatorio: number }  // desembolsos REALES en validación con TARGET

interface Sesgo {
  variable: 'GENERO' | 'EDAD'
  grupo: string                  // "F", "M", "18-29", "30-44", "45-59", "60+"
  n: number
  p_media: number                // prob. media v9
  tasa_seleccion_top: number     // % del grupo que entra al top de campaña
  tasa_real: number | null       // tasa TARGET en validación (null si no aplica)
}

interface Alerta {
  codigo: string                 // ej. "ANTIGUEDAD_SF_CENSURA", "AVANCE_MONTO_NEGATIVO", "SALTO_TASA_OBJETIVO"
  severidad: 'ALTA' | 'MEDIA' | 'INFO'
  mensaje: string; filas_afectadas: number
}

interface Gobernanza {
  metricas: { modelo: string; auc_temporal: number; auc_anidado: number | null }[]
  lift: PuntoLift[]; sesgos: Sesgo[]
  alertas: Alerta[]              // del dataset activo
}

interface Carga {
  estado: 'PROCESANDO' | 'LISTO' | 'ERROR'
  progreso: number               // 0..1
  mensaje: string | null
  filas: number | null
  alertas: Alerta[]
}
```

### Endpoints

| Método y ruta | Respuesta |
|---|---|
| `GET /api/estado` | `Estado` |
| `GET /api/clientes?q=&motivo=&nivel=&solo_alerta=&offset=0&limit=50` | `Pagina<ClienteResumen>`, ordenado por `p_v9` desc. `q` = prefijo de `ID_REGISTRO` |
| `GET /api/clientes/{id}` | `ClienteDetalle` (404 si no existe) |
| `GET /api/destacados` | `Destacado[]` (3–4 casos estrella que eliges con el Integrante 3) |
| `GET /api/campana?capacidad=5000&motivo=&offset=0&limit=50` | `Campana`. `capacidad` entre 1 y 100000 (límite de la API); el front usa 1..total de clientes (`/api/estado.filas`) |
| `GET /api/campana.csv?capacidad=&motivo=` | CSV: `ID_REGISTRO,p_v9,nivel,motivo,ticket_estimado` |
| `GET /api/gobernanza` | `Gobernanza` |
| `POST /api/cargar` (multipart, campo `archivo`) | `{ "job_id": string }`; valida, revisa drift y puntúa en segundo plano |
| `GET /api/cargar/{job_id}` | `Carga`. Al quedar `LISTO`, **ese lote pasa a ser el dataset activo** de todos los endpoints |
| `POST /api/guion` *(opcional)* | body `{id, canal: 'llamada'\|'whatsapp', tasa, monto}` → `{texto}`. Si no existe o falla, el front usa su plantilla local |

### Ojo con los datos de los organizadores (`POST /api/cargar`)
- **Formato:** mismo esquema que `prueba.csv` (49 columnas). Hay que tolerar BOM, `ANTIGÜEDAD_SF` con tilde, `PEOR_CALIFICACION_RCC_ULT12M` como texto (`"0.NORMAL"`) y `INGRESO` vacío.
- **Columnas faltantes:** responder 422 con `detail` que diga cuáles faltan.
- **`SALTO_TASA_OBJETIVO` (caso jul-25):** un lote sin `TARGET` no puede medirlo. Emite la alerta solo si el lote trae `TARGET`; si no, envía una `INFO` que lo diga.

---

## 3. Para Integrante 3 — Lo que necesita el front

Llenar estos valores y **pasárselos al front antes de las 11:30**. Viven en `web/src/supuestos.ts` y las cifras del deck deben salir de aquí:

| Supuesto | Valor de trabajo (cámbialo) | Para qué |
|---|---|---|
| Costo de fondeo (TEA) | 0.08 | margen del What-If |
| Costo por contacto (S/) | 2.50 | costo de la campaña |
| Tasa de conversión de la campaña | 0.30 | créditos que realmente capturamos de los esperados |
| Margen neto sobre el monto (fracción) | 0.06 | retorno neto en S/ de la campaña |

**Casos de demo:** acordar con Johan 3–4 `ID_REGISTRO` reales para la Vista 1 (una alerta roja, uno con fuga a Cajas, un tarjetero multi-entidad y uno de renovación). Llegan por `GET /api/destacados`, y tu guion del pitch debe seguir ese mismo orden de clics.

**Orden de la demo:** Vista 1 Asesor (~60 %) → Vista 2 Campaña (~25 %) → Vista 3 Riesgos y TI (~15 %).

---

## 4. Horario de integración
- **11:30:** Johan levanta la API con `estado`, `clientes` y `clientes/{id}` reales → el front apaga el mock para la Vista 1.
- **13:15:** integración total, probando sin Wi-Fi.
- **Cualquier cambio de contrato:** avisar en el chat antes de hacer push.
