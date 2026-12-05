# Brief para Claude Design — CreditPulse v9

Pega esto en Claude Design junto con capturas de las 3 vistas actuales (`http://localhost:5173` con `npm run dev:mock`).

**Adjunta, si ya existen:** `logo-creditpulse.png`, `logo-creditpulse-icon.png` y `logo-banco-andino.png` (PNG transparentes, generados en ComfyUI). Si todavía no existen, envía el brief igual: la sección "Marca" le pide a Claude Design que proponga la paleta y la dirección de los logos, y luego se generan en ComfyUI con esos colores.

---

Diseña mockups de alta fidelidad para **CreditPulse v9**, un plug-in de IA que se acopla al sistema Core de un banco peruano ficticio ("Banco Andino"). Lo usan equipos internos: asesor comercial, jefe comercial y riesgos/TI. Es la demo en vivo de un hackathon ante jurados de banca: en los primeros 15 segundos debe sentirse como una **herramienta bancaria real**, no un dashboard genérico ni "hecho con IA".

**Restricciones**
- Desktop a 1366×768 sin scroll horizontal; la Vista 1 debe caber sin scroll vertical.
- Español (Perú), montos `S/ 8,500`, porcentajes `29.1%`.
- No usar marcas de bancos reales.
- Reutilizable en React + Tailwind: dame tokens (colores, tipografía, espaciado, radios, sombras) y componentes, no solo imágenes.
- Fuentes disponibles offline (Google Fonts que yo empaquete localmente).

## Marca
- **CreditPulse** (el plug-in): moderno, confiable, tecnológico sin ser "IA genérica". Si adjunto su logo, construye la paleta del plug-in a partir de él. Si no lo adjunto, propón la paleta (primario, acento, neutros y los 4 colores de semáforo CRÍTICO/ALTO/MEDIO/BAJO con contraste AA) y una descripción breve del logo: concepto, forma y colores en hex, para generarlo después en una herramienta de imágenes.
- **Banco Andino** (el Core, ficticio): sobrio e institucional, estilo sistema bancario de los 2000. Su paleta debe contrastar con la del plug-in. **No debe parecerse a ningún banco real peruano** (evitar rojo/blanco tipo BCP, azul/naranja tipo Interbank, azul/amarillo tipo BBVA, rojo tipo Scotiabank).
- **Nombres de archivo** que debe referenciar el mockup, para que encaje con el código: `assets/logo-creditpulse.png` (horizontal, en el header), `assets/logo-creditpulse-icon.png` (cuadrado, en el header del plug-in) y `assets/logo-banco-andino.png` (en la barra de título del Core).
- No hacen falta ilustraciones, avatares ni fotos.

**Shell:** header con logo CreditPulse, 3 pestañas (Asesor · Campaña · Riesgos y TI) y un indicador del dataset activo ("prueba.csv · 68,248 filas · corte 2025-09-30").

## Vista 1 — Asesor (protagonista)
La clave es el **contraste**:
- **Izquierda, Core legado de "Banco Andino":** sobrio y denso, estilo sistema bancario antiguo (pestañas Datos generales / Créditos / RCC / Garantías / Historial, tabla de etiqueta y valor, barra de atajos F3/F5/F12). Campos: ID_REGISTRO, fecha de corte, saldo vigente, tasa actual (TEA), cuotas pagadas, meses pendientes, avance de cuotas, calificación RCC, peor atraso RCC (días), ingreso, deuda en otras entidades, uso de tarjetas RCC (S/), entidades con tarjeta, participación CMAC, antigüedad SF, edad/género.
- **Derecha, Plug-in CreditPulse moderno** que "se acopla" al Core con 1 clic ("Activar CreditPulse v9"):
  1. **Semáforo:** probabilidad grande (78.0%), nivel CRÍTICO/ALTO/MEDIO/BAJO, badge "Alerta Roja · Re-evaluación de ingreso" y "Baseline v1: 57.8%".
  2. **Acción recomendada:** Retención urgente / Compra de deuda externa / Consolidación de tarjeta / Renovación.
  3. **"Por qué este score":** 4 factores con flecha ↑/↓ y una barra de peso.
  4. **Simulador What-If:** sliders de tasa (TEA) y monto, que muestran cuota mensual (24 m), margen del banco y un sello RENTABLE / NO RENTABLE.
  5. **Guion en 1 clic:** botones "Guion llamada" y "Guion WhatsApp", con el texto generado y un botón Copiar.
- **Arriba:** buscador por ID de cliente, chips de casos (Alerta roja, Fuga a Cajas, Tarjetero multi-entidad, Renovación) y el toggle "Solo alerta roja".

## Vista 2 — Jefe Comercial: Campaña del mes
- **Controles:** slider de capacidad de contacto (1,000–20,000), select de motivo, conversión (%) y costo por contacto (S/).
- **Titular grande:** "v9 captura 1,718 créditos y S/ 16,237,777 más que v1 con la misma capacidad (5,000 contactos)."
- **3 tarjetas:** Sin modelo / Baseline v1 / **Modelo v9 (destacada)**, cada una con créditos esperados, S/ en juego, captados, costo y neto; la de v9 lleva además los deltas frente a v1 y frente al aleatorio.
- **Gráfico:** barras comparativas de los 3 modelos.
- **Tabla "Clientes a contactar":** ID, p_v9, nivel, motivo y ticket, paginada; un clic en la fila abre el cliente en la Vista 1. Botón "Descargar lista para CRM".

## Vista 3 — Riesgos y TI: Operación mensual y uso responsable
- **Flujo mensual en 5 pasos:** Cierre de mes → Validación de calidad → Scoring v9 → Plug-in Core → Listas CRM. El paso activo se ilumina durante una carga.
- **Carga de lote:** zona drag & drop de CSV con barra de progreso, resultado (filas y alertas) y estado de error.
- **Alertas de calidad** por severidad (ALTA / MEDIA / INFO) con el número de filas afectadas.
- **Métricas:** AUC temporal y anidado de v1 y v9, más la curva de lift "Validación con TARGET (datos históricos)" con 3 líneas.
- **Sesgos:** barras por género y por rango de edad (probabilidad media vs. selección en el top) con una nota de lectura.
- **Uso responsable:** privacidad (solo ID_REGISTRO anonimizado, sin PII) y declaración de uso de IA.

**Entrega:** una pantalla por vista, una hoja de tokens (colores en hex, tipografías, escala de espaciado, radios y sombras), los estados vacío, cargando y error de cada vista y, si no adjunté logos, la descripción de cada logo con sus colores en hex.
