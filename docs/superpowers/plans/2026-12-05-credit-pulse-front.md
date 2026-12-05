# CreditPulse Front Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Front React de 3 vistas (Asesor, Campaña, Riesgos y TI) que consume la API de Johan y funciona con mock hasta que la API exista.

**Architecture:** SPA con Vite en `web/`. Un cliente HTTP tipado (`src/api/`) contra el contrato de `equipo/ACUERDOS_FRONT_API.md`; MSW intercepta cuando `VITE_MOCK=1`. Lógica pura (What-If, guion, supuestos de campaña) en `src/lib/` con tests en Vitest; cada vista en su carpeta.

**Tech Stack:** Node ≥ 20, Vite 6, React 18, TypeScript 5 (strict), Tailwind CSS 4, ECharts 5 (`echarts-for-react`), TanStack Query 5, MSW 2, Vitest 2, `@fontsource` (IBM Plex Sans / IBM Plex Mono).

**Spec:** `docs/superpowers/specs/2026-12-05-credit-pulse-front-design.md` + contrato `equipo/ACUERDOS_FRONT_API.md` (fuente de verdad de tipos y endpoints).

## Global Constraints
- 100 % offline: ninguna URL externa en runtime (sin CDN, sin Google Fonts).
- < 1 s por interacción. Las listas siempre paginadas (`limit=50`); nunca traer 68k filas al navegador.
- Probabilidades y tasas llegan como fracción → se muestran como `%` con 1 decimal. Montos: `S/ 8,500` (`es-PE`, 0 decimales).
- Textos de UI en español. Banco ficticio del Core: **"Banco Andino"**. Nunca usar marcas de bancos reales.
- `VITE_API_URL` por defecto `http://localhost:8000`; `VITE_MOCK=1` activa MSW.
- Errores de la API: mostrar `detail` tal cual en un aviso visible; nunca pantalla en blanco.
- No hacer push. Commits locales solamente (Johan también hace push a `main`).

## Review Focus
1. **API caída o lenta:** cada vista muestra un estado de carga y un aviso con reintento; el resto de la app sigue usable. → test en Task 1 (`cliente.test.ts`: error de red → `ErrorApi` con mensaje).
2. **ID inexistente en el buscador (404):** aviso "Cliente no encontrado" y la ficha anterior se mantiene. → Task 3.
3. **`ingreso: null` o calificación desconocida:** la ficha muestra "—", sin `NaN` ni `undefined`. → test en Task 2 (`formato.test.ts`).
4. **Tasa 0 o plazo 0 en el What-If:** la cuota no da `Infinity` ni `NaN`. → test en Task 2 (`finanzas.test.ts`).
5. **Carga de CSV con error (422):** muestra `detail`, deja reintentar y el dataset activo no cambia. → mock en Task 1 (archivo llamado `malo.csv` → 422) + Task 5.

---

### Task 1: Scaffold, contrato tipado, mock y shell

**Files:**
- Create: `web/` (Vite react-ts), `web/src/api/tipos.ts`, `web/src/api/cliente.ts`, `web/src/api/cliente.test.ts`, `web/src/api/hooks.ts`, `web/src/mocks/{datos.ts,handlers.ts,browser.ts}`, `web/src/App.tsx`, `web/src/vistas/{Asesor,Campana,Riesgos}.tsx` (placeholders), `web/src/componentes/{Aviso,Cargando}.tsx`, `web/src/lib/formato.ts`, `web/public/logo.svg` (placeholder), `.gitignore`, `web/README.md`

**Interfaces:**
- Produces: tipos exactamente como en `equipo/ACUERDOS_FRONT_API.md` §2; `class ErrorApi extends Error { status: number }`; `api.estado()`, `api.clientes(params)`, `api.cliente(id)`, `api.destacados()`, `api.campana(params)`, `urlCampanaCsv(params): string`, `api.gobernanza()`, `api.cargar(file: File): Promise<{job_id: string}>`, `api.carga(jobId)`, `api.guion(body)`; hooks TanStack `useEstado`, `useClientes`, `useCliente(id)`, `useDestacados`, `useCampana`, `useGobernanza`, `useCarga(jobId)` (polling 500 ms hasta `LISTO|ERROR`). `formato.ts`: `pct(x: number|null): string`, `soles(x: number|null): string`, `num(x: number|null): string` → `"—"` para null/NaN. Shell: `App` con header (logo, `Estado` del dataset, chip "MOCK" si `motor==='mock'`) y 3 pestañas; la pestaña activa vive en `location.hash` (`#asesor`, `#campana`, `#riesgos`) y `#asesor?id=DL123` abre ese cliente.
- Mock: 500 clientes **sintéticos** con semilla fija (IDs `DL1000000…`, distribuciones creíbles; **no** copiar filas de `prueba.csv`). Implementa todos los endpoints; `cargar` simula 3 s de progreso; un archivo llamado `malo.csv` → 422 `{"detail":"Faltan columnas: INGRESO, EDAD"}`.

- [ ] Step 1: Scaffold con `npm create vite@latest web -- --template react-ts`, instalar deps del Tech Stack, configurar Tailwind 4, Vitest (`npm test` = `vitest run`), proxy `/api` → `VITE_API_URL`, `npx msw init public`.
- [ ] Step 2: Test `cliente.test.ts`: `fetch` mockeado con 404 `{"detail":"no existe"}` → `api.cliente('X')` lanza `ErrorApi` con `status 404` y `message 'no existe'`; con `TypeError` de red → `ErrorApi` `status 0`, mensaje `'No se pudo conectar con la API'`.
- [ ] Step 3: Implementar tipos, cliente, hooks, mock, shell y `formato.ts`.
- [ ] Step 4: `npm test` PASS · `npm run build` sin errores de TS · `VITE_MOCK=1 npm run dev` muestra las 3 pestañas con el chip MOCK.
- [ ] Step 5: Commit `feat(web): scaffold, contrato tipado, mock MSW y shell`.

### Task 2: Lógica pura — formato, What-If, guion, campaña

**Files:**
- Create: `web/src/supuestos.ts`, `web/src/lib/{finanzas,guion,campana}.ts` + `*.test.ts`, `web/src/lib/formato.test.ts`

**Interfaces:**
- Consumes: tipos de Task 1.
- Produces:
  - `supuestos.ts`: `export const SUPUESTOS = { costoFondeoTea: 0.08, costoPorContacto: 2.5, tasaConversion: 0.3, margenNeto: 0.06 }` (valores del §3 del acuerdo).
  - `teaAMensual(tea: number): number` = `(1+tea)^(1/12) - 1`.
  - `cuota(monto: number, tea: number, plazo: number): number`: amortización francesa; tasa 0 → `monto/plazo`; plazo ≤ 0 → 0.
  - `simular(c: Contraoferta, tasa: number, monto: number): { cuota: number; interesesTotales: number; costoFondeo: number; margen: number; rentable: boolean }`. `costoFondeo` = intereses con `SUPUESTOS.costoFondeoTea`; `margen = interesesTotales - costoFondeo`; `rentable = tasa >= c.tasa_rentable_min`.
  - `generarGuion(x: { motivo: Motivo; canal: 'llamada'|'whatsapp'; tasa: number; monto: number; cuota: number; plazo: number }): string`: una plantilla por motivo × canal, en tono de asesor de "Banco Andino"; sin datos personales.
  - `aplicarSupuestos(r: ResultadoModelo, capacidad: number): { creditos: number; soles: number; costo: number; neto: number }`: `creditos = desembolsos_esperados*tasaConversion`, `soles = soles_en_juego*tasaConversion`, `costo = capacidad*costoPorContacto`, `neto = soles*margenNeto - costo`.

- [ ] Step 1: Tests:
  - `cuota(10000, 0.4, 24)` ≈ `580.6` (`toBeCloseTo(580.6, 0)`); `cuota(1200, 0, 12) === 100`; `cuota(1000, 0.3, 0) === 0`.
  - `simular`: con tasa < `tasa_rentable_min` → `rentable false`; ningún campo es `NaN`.
  - `generarGuion`: contiene `"29.0%"` para tasa 0.29 y `"S/ 8,500"` para monto 8500; WhatsApp ≤ 600 caracteres; los 4 motivos producen textos distintos.
  - `aplicarSupuestos({modelo:'v9',desembolsos_esperados:1000,soles_en_juego:5_000_000}, 5000)` → `{creditos:300, soles:1_500_000, costo:12_500, neto:77_500}`.
  - `formato`: `pct(0.2914)==='29.1%'`, `soles(8500)==='S/ 8,500'`, `pct(null)==='—'`, `num(NaN)==='—'`.
- [ ] Step 2: Correr → FAIL. Step 3: Implementar. Step 4: `npm test` PASS.
- [ ] Step 5: Commit `feat(web): what-if, guion y supuestos de campaña`.

### Task 3: Vista 1 — Core Banco Andino + Plug-in v9

**Files:**
- Modify: `web/src/vistas/Asesor.tsx`
- Create: `web/src/vistas/asesor/{FichaCore,Plugin,Semaforo,Factores,WhatIf,Guion,Buscador}.tsx`

**Interfaces:**
- Consumes: `useCliente`, `useClientes`, `useDestacados`, `simular`, `generarGuion`, `formato`, `api.guion` (opcional, con respaldo local).

Diseño (de spec 02):
- **Izquierda, Core:** look de sistema legado sobrio (gris, IBM Plex Mono, tabla densa de etiqueta/valor, barra de título "Banco Andino · Consulta de Cliente"). Muestra solo `FichaCore`.
- **Derecha, Plug-in:** moderno, se acopla con una animación corta al pulsar "Activar CreditPulse v9" (1 clic). Contiene:
  - semáforo con `p_v9` grande, el nivel y la etiqueta "Alerta Roja · Re-evaluación de ingreso" si `alerta_roja`;
  - el motivo como acción recomendada;
  - 4 factores con flecha ↑/↓ y una barra según `peso`;
  - el What-If con sliders de tasa (`tasa_min..tasa_max`, paso 0.5 pp) y monto (50 %–150 % de `ticket_estimado`, paso S/ 100), que muestra cuota, margen y sello Rentable/No rentable en vivo;
  - los botones "Guion llamada" y "Guion WhatsApp", que abren el texto con un botón Copiar.
- **Arriba:** buscador por ID con autocompletado (`useClientes({q, limit:8})`), chips de destacados y un filtro "solo alerta roja".
- **Estados:** el cliente inicial es el primer destacado; un 404 muestra un aviso y mantiene el cliente anterior; mientras carga se ve un skeleton, nunca una pantalla vacía.

- [ ] Step 1: Implementar. Step 2: `npm run build` OK; con mock, seleccionar un destacado → la ficha y el plug-in cambian; mover la tasa por debajo de `tasa_rentable_min` → aparece "No rentable".
- [ ] Step 3: Commit `feat(web): vista asesor con core y plug-in v9`.

### Task 4: Vista 2 — Campaña del Mes

**Files:**
- Modify: `web/src/vistas/Campana.tsx`
- Create: `web/src/vistas/campana/{Controles,Kpis,Comparativa,TablaTop}.tsx`

**Interfaces:**
- Consumes: `useCampana`, `urlCampanaCsv`, `aplicarSupuestos`, `SUPUESTOS`, `formato`.

Contenido:
- **Controles:** slider de capacidad de 1.000 a 20.000 (paso 500, por defecto 5.000, debounce 250 ms), select de motivo (todos + 4) y supuestos editables en la sesión (conversión y costo por contacto, con valores iniciales de `SUPUESTOS`).
- **KPIs:** 3 tarjetas (Sin modelo / Baseline v1 / Modelo v9) con créditos esperados y S/ en juego; la de v9 resalta la ganancia incremental frente a v1 y frente al aleatorio (Δ créditos y Δ S/).
- **Comparativa:** barras ECharts con los 3 modelos (créditos y S/).
- **Tabla top-N:** paginada a 50 filas, con columnas ID, p_v9, nivel, motivo y ticket. Al hacer clic en una fila se navega a `#asesor?id=…`.
- **Descarga:** el botón "Descargar lista para CRM" es un `<a href={urlCampanaCsv(...)} download>`.

- [ ] Step 1: Implementar. Step 2: `npm run build` OK; con mock, mover la capacidad recalcula los KPIs en < 1 s, el clic en una fila abre la Vista 1 con ese cliente y el CSV se descarga.
- [ ] Step 3: Commit `feat(web): vista campaña v9 vs v1 vs aleatorio`.

### Task 5: Vista 3 — Riesgos y TI

**Files:**
- Modify: `web/src/vistas/Riesgos.tsx`
- Create: `web/src/vistas/riesgos/{FlujoMensual,CargaLote,Alertas,Sesgos,Metricas,UsoResponsable}.tsx`

**Interfaces:**
- Consumes: `useGobernanza`, `api.cargar`, `useCarga`, `useEstado` (invalidar todas las queries cuando la carga queda `LISTO`).

Contenido:
- **Flujo mensual:** diagrama de 5 pasos con SVG/CSS inline (Cierre de mes → Validación de calidad → Scoring v9 → Plug-in Core → Listas CRM). El paso activo se ilumina durante una carga.
- **Carga de lote:** zona drag-and-drop de `.csv` con barra de progreso (`Carga.progreso`). Si termina en `LISTO`, muestra el resumen (filas y alertas) y el header se actualiza con el nuevo dataset. Si termina en `ERROR` o 422, muestra `detail` y botón para reintentar.
- **Alertas:** lista por severidad (ALTA en rojo, MEDIA en ámbar, INFO en gris) con `filas_afectadas`.
- **Métricas:** tabla de AUC (temporal y anidado) por modelo, más la curva de lift de validación (ECharts, 3 líneas) rotulada "Validación con TARGET (datos históricos)".
- **Sesgos:** barras agrupadas por `GENERO` y por `EDAD` con `p_media` y `tasa_seleccion_top`, y una nota que explique cómo leerlas.
- **Uso responsable:** caja fija de privacidad ("Solo `ID_REGISTRO` anonimizado, sin PII") y declaración de uso de IA. El texto exacto lo provee el Integrante 3; mientras tanto, un placeholder claro.

- [ ] Step 1: Implementar. Step 2: `npm run build` OK; con mock, cargar un `ok.csv` → progreso, luego LISTO y el header cambia; cargar `malo.csv` → aviso con `"Faltan columnas: INGRESO, EDAD"`.
- [ ] Step 3: Commit `feat(web): vista riesgos, carga mensual y sesgos`.

### Task 6: Verificación de demo

- [ ] Step 1: `npm test` y `npm run build` PASS.
- [ ] Step 2: `npm run preview` con `VITE_MOCK=1` y la red desactivada en DevTools: las 3 vistas funcionan y no hay requests externos en la pestaña Network.
- [ ] Step 3: Recorrer la demo (Vista 1 → 2 → 3) a 1366×768 y 1920×1080 sin scroll horizontal.
- [ ] Step 4: Commit de los ajustes.

**Orden de ejecución:** Task 1 → Task 2 → Tasks 3, 4 y 5 en paralelo (archivos disjuntos) → Task 6.
