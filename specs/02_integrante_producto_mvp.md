# Spec — Integrante 2: Experiencia Interactiva del MVP

**Rol en el equipo:** Responsable de diseñar y construir la experiencia interactiva de **CreditPulse `v9`** (las 3 vistas por rol bancario) y conducir la demostración en vivo frente al jurado.  
**Documento maestro:** [`../SPEC_PRODUCTO.md`](../SPEC_PRODUCTO.md)

---

## 1. Visión de tu Bloque
Lograr que en los primeros **15 segundos de la demo**, el jurado sienta que está viendo una **herramienta real de un banco**, no un reporte genérico. El protagonista absoluto es el **Core Bancario + Plug-in Inteligente `v9`**, complementado con dos vistas limpias para el Jefe Comercial y Riesgos/TI.

La experiencia debe ser **rápida, clara, intuitiva para un asesor real y 100 % operativa sin conexión a internet** durante la presentación.

---

## 2. Funcionalidades por Vista

### Vista 1 — Asesor Comercial *(Protagonista · ~60 % de la demo)*: **Core Bancario + Plug-in `v9` en 1 Clic**
- **Disposición visual**: pantalla dividida en dos zonas bien diferenciadas:
  - **Izquierda — Pantalla tradicional del Core Bancario**: diseño sobrio/clásico que muestra únicamente los datos operativos crudos del cliente seleccionado (`ID_REGISTRO`, saldo vigente, tasa actual, cuotas pagadas/pendientes, calificación, ingreso, deuda en otras entidades).
  - **Derecha — Plug-in Inteligente `v9` (activable en 1 clic)**: panel moderno que "se acopla" sobre la ficha del cliente y muestra:
    1. **Semáforo de oportunidad**: probabilidad calibrada `v9` (porcentaje claro + nivel: Crítico / Alto / Medio / Bajo) y etiqueta destacada si pertenece a la **Alerta Roja de Re-evaluación de Ingreso (`D1_INGRESO != 0`)**.
    2. **Motivo comercial detectado**: acción recomendada concreta (*Retención Urgente*, *Compra de Deuda Externa*, *Consolidación de Tarjeta* o *Renovación*).
    3. **Explicación automática del score**: los top 4 factores reales del cliente que justifican su priorización, en lenguaje comprensible para el asesor.
    4. **Simulador "What-If" de contraoferta**: controles interactivos para que el asesor (o el jurado en vivo) ajuste la tasa ofrecida y el monto a consolidar/ampliar, viendo en tiempo real el impacto en la cuota del cliente y si la operación sigue siendo **rentable para el banco**.
    5. **Guion personalizado en 1 clic**: genera un mensaje corto de llamada o WhatsApp adaptado al motivo comercial y a la contraoferta simulada (con generación local instantánea garantizada aunque no haya internet).
- **Acceso rápido para la demo**: buscador por `ID_REGISTRO` + 3–4 accesos directos a "casos estrella" reales de `prueba.csv` (ej. cliente con `D1_INGRESO != 0`, cliente con alta deuda en tarjetas, cliente en riesgo de fuga a Cajas Municipales).

### Vista 2 — Jefe Comercial *(Complemento 1 · ~25 % de la demo)*: **Campaña del Mes (`v9` vs `v1`)**
- **Controles operativos de campaña**: capacidad de llamadas del mes (ej. 1,000 a 20,000 clientes), filtro por motivo comercial y supuestos de conversión/costo.
- **Indicadores clave en vivo**:
  - **A quién llamar**: listado priorizado con el Top $N$ de clientes seleccionados.
  - **Cuántos créditos y soles esperar**: desembolsos esperados ($\sum p_i$) y volumen potencial (S/) calculados con las probabilidades calibradas de `v9`.
  - **Comparativa frente a línea base**: gráfico y tabla directa comparando **Sin modelo (aleatorio) vs Baseline `v1` vs Modelo `v9`**, resaltando la ganancia incremental en créditos y soles.
- **Acciones operativas**:
  - Botón para **descargar la lista priorizada** lista para cargar al CRM/call center.
  - Acción rápida para **abrir cualquier cliente de la lista directamente en la Vista 1 (Core + Plug-in)**.

### Vista 3 — Riesgos y TI *(Complemento 2 · ~15 % de la demo)*: **Operación Mensual y Uso Responsable**
- **Ciclo mensual de actualización**: esquema visual claro del flujo mensual (cierre de mes → validación de calidad → scoring `v9` → actualización del Plug-in en Core y listas CRM).
- **Prueba en vivo de carga mensual**: opción para cargar el lote de muestra (~50 clientes), mostrar el procesamiento exitoso y activar **alertas automáticas de calidad/drift** (censura en `ANTIGÜEDAD_SF`, negativos en `AVANCE_MONTO_MAX`, detección de saltos anómalos de tasa objetivo como `jul-25`).
- **Panel de Uso Responsable**:
  - Visualización de la **auditoría real de equidad/sesgos de `v9`** por `GENERO` y rangos de `EDAD`.
  - Resumen explícito de **privacidad** (operación con `ID_REGISTRO` anonimizado, sin datos personales sensibles) y **declaración transparente de uso de IA**.

---

## 3. Puntos de Coordinación con el Equipo
- **Con Integrante 1 (Datos/ML)**: recibir el contrato de campos a las 10:00 a. m. y conectar los datos reales a partir de las 10:30 a. m. para validar consistencia de cifras.
- **Con Integrante 3 (Negocio/Pitch)**: definir los 2 o 3 clientes exactos que se mostrarán en la demo en vivo para que la narrativa del pitch y tus clics estén 100 % sincronizados.

## 4. Criterios de Aceptación (Checklist antes de las 2:00 p. m.)
- [ ] Las 3 vistas cargan de forma fluida (< 1–2 segundos por interacción) con los 68,248 clientes reales.
- [ ] El contraste visual entre la pantalla sobria del Core y el Plug-in `v9` se entiende al instante.
- [ ] El simulador *What-If* y el guion en 1 clic funcionan en vivo sin errores.
- [ ] La demo completa funciona **100 % offline** (probada desconectando el Wi-Fi).
- [ ] La descarga de la lista priorizada y la prueba de carga del lote mensual funcionan sin fallas.

## 5. Rol en la Exposición (Semifinal y Gran Final)
- Conducir la **demostración en vivo** de principio a fin (Vista 1 Asesor → Vista 2 Jefe Comercial → Vista 3 Riesgos/TI), dejando espacio si el jurado quiere probar un cambio de tasa en el simulador *What-If* o inspeccionar otro cliente.
