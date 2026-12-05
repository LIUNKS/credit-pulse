# Spec — Integrante 1: Datos, Motor `v9` y Gobernanza

**Rol en el equipo:** Responsable de la inteligencia detrás del producto (datos de clientes, probabilidades calibradas `v9` vs `v1`, explicabilidad, métricas de negocio y auditoría ética/calidad).  
**Documento maestro:** [`../SPEC_PRODUCTO.md`](../SPEC_PRODUCTO.md)

---

## 1. Visión de tu Bloque
Asegurar que **cada número, alerta, explicación y simulación que vea el jurado en vivo sea 100 % real, coherente y verificable** sobre los 68,248 clientes vigentes de septiembre 2025 (`prueba.csv`) y el modelo `v9`. Si el jurado pregunta *"¿de dónde sale ese porcentaje o ese monto en soles?"*, tú tienes la respuesta respaldada con datos reales.

---

## 2. Funcionalidades y Entregables a tu Cargo

### 2.1 Consolidado Maestro de Cartera (`sep-25`)
Preparar una vista unificada de los **68,248 clientes** de septiembre 2025 que cruce para cada `ID_REGISTRO`:
- **Probabilidad calibrada `v9`** (ensamble final en log-odds) y **probabilidad baseline `v1`** (para comparar mejora real frente a la línea base).
- **Perfil operativo del cliente** visible en el Core Bancario: saldo vigente en la entidad, tasa actual, avance de cuotas/monto, meses pendientes, ingreso mensual, antigüedad, calificación RCC, deuda externa en otras entidades (`SALDO_OTRAS_RCC`), uso de tarjetas (`MTOUSO_TARJETA_RCC`), share of wallet (`SOW_ENT`) y participación en Cajas Municipales.
- **Banderas de señales críticas de `v9`**:
  - **Alerta Roja (`D1_INGRESO != 0`)**: los **192 clientes** con actualización reciente de ingreso (~74 % de probabilidad empírica de desembolso).
  - **Desfase RCC de 1 mes**: variación implícita reciente del saldo en la entidad.
- **Formato listo para consumo inmediato por el MVP**: entregar tanto el **resumen agregado de los 68,248 clientes** (curvas de campaña, lift `v9` vs `v1`, sesgos y drift) como el **catálogo de clientes listos para consulta rápida en vivo** (garantizando cobertura de los 192 de alerta roja, casos estrella por motivo comercial y búsqueda por `ID_REGISTRO`).

### 2.2 Clasificación de Motivo Comercial y Explicabilidad por Cliente
Para cada cliente, derivar en lenguaje claro de negocio (entendible por un asesor comercial, no jerga técnica):
1. **Motivo comercial principal** (regla interpretable apoyada en las variables de mayor peso de `v9`):
   - *Re-evaluación de Ingreso (Urgente)*: actualización reciente de ingreso detectada.
   - *Consolidación de Tarjetas*: alto uso de tarjetas en el sistema y múltiples entidades tarjeteras.
   - *Riesgo de Compra de Deuda Externa*: calificación `0.NORMAL`, bajo `SOW_ENT` y tasa actual elevada frente a su perfil.
   - *Renovación / Ampliación*: crédito vigente con alto avance en cuotas o pocos meses pendientes.
2. **Top 4 factores explicativos del score**: las 4 razones concretas que más empujan (al alza o a la baja) la probabilidad de ese cliente, redactadas en formato corto para el Plug-in del asesor.
3. **Parámetros base de contraoferta sugerida**: ticket estimado de oportunidad (S/), rango de tasa competitiva y condición de rentabilidad mínima para alimentar el simulador *What-If*.

### 2.3 Tablas de Impacto Comercial (`v9` vs `v1` vs Sin Modelo)
Calcular los indicadores agregados para distintos tamaños de campaña (ej. Top 1,000 / 3,000 / 5,000 / 10,000 / 20,000 clientes):
- **Desembolsos esperados** ($\sum p_i$ usando probabilidades calibradas de `v9`).
- **Monto potencial en juego (S/)** ($\sum p_i \cdot \text{ticket}_i$).
- **Lift y ganancia incremental**: cuántos desembolsos y soles adicionales captura `v9` frente a llamar al azar y frente al baseline `v1` con exactamente la misma capacidad operativa.

### 2.4 Módulo de Gobernanza, Calidad Mensual y Uso Responsable
1. **Auditoría real de equidad/sesgos sobre `v9`**: distribución de probabilidades promedio y tasa de priorización en el Top de campaña segmentada por **`GENERO`** y por **rangos de `EDAD`**, verificando que no existan sesgos injustificados.
2. **Indicadores de monitoreo mensual y drift**: reglas de alerta automática que detecten:
   - Censura temporal en `ANTIGÜEDAD_SF` (tope que avanza mes a mes).
   - Valores negativos en `AVANCE_MONTO_MAX`.
   - Saltos anómalos en la tasa de `TARGET` (como el caso auditado de `jul-25` con `28.40 %`).
3. **Lote de prueba para la demo mensual**: extraer una muestra representativa (~50 clientes) lista para demostrar en vivo cómo el sistema procesa un nuevo corte mensual y dispara alertas de calidad.
4. **Verificación de reproducibilidad**: confirmar que el modelo `v9` y su archivo final de predicciones se reproducen limpiamente y sin errores antes de las 2:00 p. m.

---

## 3. Puntos de Coordinación con el Equipo
- **Con Integrante 2 (Producto MVP)**: acordar a las 10:00 a. m. el diccionario exacto de campos que consumen las 3 vistas (ficha del cliente, tabla de campaña, tabla de sesgos y lote de muestra) para que no haya cambios de última hora.
- **Con Integrante 3 (Negocio/Pitch)**: validar juntos los supuestos financieros (costo por contacto, margen y tasa de conversión) y entregar las cifras exactas de lift (`v9` vs `v1`) para la presentación.

## 4. Criterios de Aceptación (Checklist antes de las 2:00 p. m.)
- [ ] Los 68,248 clientes tienen probabilidad `v9`, `v1`, motivo comercial y top 4 razones sin valores vacíos.
- [ ] Las cifras de desembolsos esperados y soles coinciden exactamente entre la vista de campaña y la presentación.
- [ ] Auditoría de sesgos (`GENERO` y `EDAD`) y muestra mensual de prueba listas y verificadas.
- [ ] Reproducibilidad de `v9` comprobada de principio a fin.

## 5. Rol en la Exposición (Semifinal y Gran Final)
- Responder las preguntas técnicas del jurado: preparación de datos sin fuga, validación temporal agrupada por cliente, hallazgo y descarte de la anomalía `jul → ago` (`99.83 %`), por qué `v9` supera a `v1`, explicabilidad y auditoría de sesgos.
