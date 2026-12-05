# CreditPulse — Diseño del Front + API (MVP)

Fecha: 2026-12-05 · Fuente de producto: `SPEC_PRODUCTO.md` + `specs/02_integrante_producto_mvp.md` (nuestro bloque) + `specs/01_integrante_datos_y_modelo.md` (lo que nos entrega Johan)

## 1. Intención

Demo en vivo hoy (Data League 2026, Reto 1) de un **plug-in del Core Bancario** que convierte las probabilidades del modelo `v9` en acciones: a quién llamar, qué ofrecer y cuántos créditos/soles esperar. Uso interno del banco (asesor, jefe comercial, riesgos/TI).

**Restricción dura:** los organizadores entregarán **datos nuevos** (mismo esquema que `prueba.csv`) para probarlo en vivo. La app debe **puntuar CSV nuevos de verdad**, no solo mostrar resultados precalculados.

## 2. Objetivos / No-objetivos / Anti-objetivos

**Objetivos**
- Las 3 pestañas de `SPEC_PRODUCTO.md` §3 completas y conectadas a datos reales.
- Subir un CSV nuevo → validar → calcular features → puntuar con v9 → se convierte en el dataset activo de las 3 pestañas.
- < 1 s por clic en interacciones (filtros, What-If, cambio de cliente). El scoring de un CSV grande puede tardar más, con progreso visible.
- 100 % offline: sin CDN, fuentes empaquetadas, LLM opcional.

**No-objetivos:** auth, base de datos, deploy en la nube, móvil, multiusuario.

**Anti-objetivos (fallo aunque "funcione")**
- La demo se cae sin Wi-Fi o con el CSV de los organizadores.
- Cifras inventadas o que no cuadran con el deck.
- Usar la marca de un banco real (el Core es de un banco ficticio).

## 3. Enfoques considerados

| Enfoque | Trade-off | Decisión |
|---|---|---|
| **A. React SPA + FastAPI delgada** | Control total del diseño, What-If instantáneo, scoring real en Python. Más código. | **Elegido** por el equipo. |
| B. Python + componentes (Reflex/NiceGUI) | Un solo lenguaje, menos control y ecosistema. | Descartado. |
| C. React 100 % estático | Más robusto offline, pero no puntúa datos nuevos (rompe la restricción dura). | Descartado. |
| Streamlit (propuesta original) | Rápido, look genérico de dashboard; el plug-in "flotante" queda forzado. | Reemplazado. |

## 4. Arquitectura y responsabilidades

- **Johan:** la API completa (FastAPI en `data-league`) con el motor v9, el scoring, la campaña, el drift, los sesgos y los guiones.
- **Nosotros:** solo el front, en `credit-pulse/web`. El front consume la API de Johan y no tiene lógica de modelo.

```
credit-pulse/
  web/                 Vite + React + TypeScript
    src/api/           cliente HTTP tipado (un archivo por recurso) + tipos del contrato
    src/mocks/         MSW: respuestas falsas con el contrato de §6, mientras la API no exista
    src/supuestos.ts   supuestos financieros del What-If
```

**Front:** Vite, React 18, TypeScript, Tailwind, shadcn/ui, ECharts (gráficos), TanStack Query (datos), TanStack Table (tablas), MSW (mock de la API), fuentes con `@fontsource` (offline).

**Conexión:** `VITE_API_URL` (por defecto `http://localhost:8000`). En desarrollo, el proxy de Vite evita CORS. Con `VITE_MOCK=1`, MSW intercepta las llamadas y el front funciona sin la API.

**Para la demo:** lo más simple es que la API de Johan sirva `web/dist` como estáticos (un solo proceso). Si no, son dos procesos: la API más `vite preview`.

## 5. Lo que necesitamos de Johan (riesgos a avisarle)

1. **Contrato §6 congelado temprano.** Cambiar un nombre de campo después nos cuesta re-trabajo; los campos nuevos no rompen nada.
2. **CORS abierto a `localhost:5173`** en desarrollo.
3. **Inferencia en CPU.** El XGBoost de v9 se entrenó en CUDA y la laptop de la demo puede no tener GPU.
4. **Datos nuevos de los organizadores:** `POST /api/cargar` debe aguantar BOM, `ANTIGÜEDAD_SF` con tilde, `PEOR_CALIFICACION_RCC_ULT12M` como texto ("0.NORMAL") y columnas faltantes, devolviendo un error legible (lo mostramos tal cual) y no un 500.
5. **Tiempo:** si puntuar tarda más de unos segundos, `POST /api/cargar` devuelve un `job_id` y nosotros consultamos `GET /api/cargar/{job_id}` para mostrar el progreso.

## 6. Contrato de la API (propuesto por nosotros, lo implementa Johan)

| Método y ruta | Uso |
|---|---|
| `GET /api/estado` | dataset activo (nombre, filas, fecha de corte), versión del motor (mock/real) |
| `GET /api/clientes?q&segmento&orden&limit&offset` | lista paginada para el buscador y la cola |
| `GET /api/clientes/{id}` | ficha cruda del Core (49 columnas) + bloque del plug-in |
| `GET /api/destacados` | alerta roja, fuga a CMAC, tarjetero multi-entidad (top N de cada uno) |
| `GET /api/campana?capacidad&ticket&conversion` | KPIs v9 / v1 / aleatorio + lista top-K |
| `GET /api/campana.csv?capacidad` | descarga para CRM (`ID_REGISTRO, p_v9, motivo, guion_corto`) |
| `POST /api/cargar` (multipart CSV) | validar → drift/calidad → puntuar → dataset activo; devuelve alertas y resumen |
| `GET /api/gobernanza` | sesgos, métricas, drift del dataset activo |
| `POST /api/guion` | `{id, canal: llamada\|whatsapp}` → plantilla offline; LLM solo si hay `ANTHROPIC_API_KEY` y red, con respaldo automático |

**Forma del bloque del plug-in** (`GET /api/clientes/{id}` → `plugin`):
```json
{ "p_v9": 0.74, "p_v1": 0.61,
  "nivel": "CRITICO|ALTO|MEDIO|BAJO",
  "alerta_roja": true,
  "motivo": "RETENCION_URGENTE|COMPRA_DEUDA_EXTERNA|CONSOLIDACION_TARJETA|RENOVACION",
  "factores": [{"texto": "Ingreso reportado cambió el último mes", "signo": 1, "peso": 0.31}],
  "contraoferta": { "ticket_estimado": 8500, "tasa_actual": 0.42,
                    "tasa_min": 0.29, "tasa_max": 0.38, "plazo_meses": 24,
                    "tasa_rentable_min": 0.27 } }
```
Los cortes de `nivel` los define Johan; el front solo los pinta. `ticket_estimado` también alimenta Σ pᵢ·ticketᵢ de la campaña.

**Campaña:** `GET /api/campana?capacidad=1000..20000&motivo=` → para v9, v1 y aleatorio: desembolsos esperados, soles en juego y ganancia incremental; más el top-N paginado. El costo por contacto y la conversión se aplican en el front con `supuestos.ts`.

**Ficha del Core:** `GET /api/clientes/{id}` → `core` con los campos de la Vista 1 del spec 02: `ID_REGISTRO`, saldo vigente, tasa actual, cuotas pagadas/pendientes, calificación RCC, ingreso, deuda en otras entidades, uso de tarjetas, `SOW_ENT` y participación en Cajas Municipales.
Los tipos completos de cada endpoint viven en `web/src/api/tipos.ts` y se le pasan a Johan como contrato.

**Sugerencia de cálculo honesto de campaña** (para Johan): sobre datos sin TARGET, se ordena por cada modelo, se toma el top-K y los desembolsos esperados = Σ `p_v9` de ese top-K (v9 calibrado como estimador común). Aleatorio = K × media(`p_v9`). La curva de lift "real" sale de la validación con TARGET y el front la rotula así.

## 7. Pantallas

**Shell:** barra superior con el logo de CreditPulse y un indicador del dataset activo y del motor (mock/real). Tres pestañas por rol.

**Pestaña 1 — Asesor (protagonista)**
```
┌ Core Banco Andino (ficticio) ─────────────┬ Plug-in v9 ────────────┐
│ buscador ID · chips: alerta roja / CMAC  │ semáforo + p_v9 (%)    │
│ ficha cruda: datos del cliente, deuda,   │ motivo comercial       │
│ RCC, tarjetas (look de sistema legado)   │ 4 factores (+/-)       │
│                                          │ What-If: tasa → margen │
│                                          │ [Guion llamada][WhatsApp]│
└──────────────────────────────────────────┴─────────────────────────┘
```
El What-If se calcula en el navegador, sin red. El asesor mueve la **tasa** (entre `tasa_min` y `tasa_max`) y el **monto**. Ve la **cuota mensual** (amortización francesa con `plazo_meses`), el margen en S/ y un sello de **rentable / no rentable** (tasa ≥ `tasa_rentable_min`). El guion en 1 clic se arma con una plantilla local por motivo e incluye la contraoferta simulada; el LLM es opcional. **Los supuestos (costo de fondeo, costo por contacto, conversión) los define el Integrante 3** y viven en `web/src/supuestos.ts`.

Accesos rápidos: buscador por `ID_REGISTRO` más 3–4 "casos estrella" que eligen los Integrantes 1 y 3 (`GET /api/destacados`).

**Pestaña 2 — Jefe Comercial:** sliders de capacidad, ticket y conversión → 3 tarjetas KPI (v9, v1, aleatorio) con la ganancia incremental, una barra comparativa, la curva de lift de validación, una tabla top-K (clic → abre en la Pestaña 1) y la descarga CSV.

**Pestaña 3 — Riesgos y TI:** diagrama del flujo mensual (cierre de mes → features → v9 → API/Core → CRM), zona de carga de CSV con progreso y alertas, gráficos de equidad por `GENERO`/`EDAD`, y caja de privacidad y uso de IA.

## 8. Decidido por el equipo
- Enfoque A (React + FastAPI). Streamlit queda descartado.
- Johan hace la API completa; nosotros, el front completo.
- La app debe aguantar datos nuevos de los organizadores.

## 9. Decisiones mías (corregibles)
- Nosotros proponemos el contrato de la API (§6) y lo mockeamos con MSW para no bloquearnos.
- Banco ficticio "Banco Andino" para el Core.
- What-If del lado del cliente (sin llamada a la API).

## 10. Pendientes / del builder
- Supuestos financieros exactos (Participante 3).
- Paleta y logo: se ajustan a los assets de ComfyUI.
- El usuario mencionó 4 CSV; en Descargas hay `entrenamiento.csv`, `prueba.csv` y `plantilla_envio.csv`. El 4.º no se identificó (el más reciente es `operaciones.csv`, sin relación).
