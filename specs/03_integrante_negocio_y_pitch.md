# Spec — Integrante 3: Negocio, Storytelling y Presentación

**Rol en el equipo:** Responsable de la narrativa de negocio, los supuestos económicos bancarios, la presentación (Semifinal y Gran Final), la gestión de tiempos y la preparación de respuestas ante el jurado.  
**Documento maestro:** [`../SPEC_PRODUCTO.md`](../SPEC_PRODUCTO.md)

---

## 1. Visión de tu Bloque
Conectar el rigor técnico de `v9` y la demo en vivo de **CreditPulse `v9`** con el lenguaje que hablan los gerentes de banca y el jurado: **retención de cartera rentable, soles protegidos, adopción por el asesor y uso responsable**. En la Semifinal la comunicación pesa **20 %** (+ **20 %** negocio) y en la Gran Final pesa **20 %** (+ **15 %** negocio + **15 %** implementación).

---

## 2. Funcionalidades y Entregables a tu Cargo

### 2.1 Supuestos Financieros Realistas (en conjunto con Integrante 1)
Definir y documentar supuestos bancarios creíbles para el simulador de campaña y la presentación:
- **Capacidad mensual de campaña** (ej. Top 5,000 clientes contactados por call center / WhatsApp / red de asesores).
- **Costo unitario por contacto** (S/ por gestión) y **tasa de conversión comercial** esperada sobre clientes con alta propensión.
- **Ticket promedio y margen financiero neto** por crédito retenido o colocado, para expresar la ventaja de `v9` frente a `v1` y frente a gestión sin modelo en **créditos extra y soles (S/)**.

### 2.2 Estructura de Presentación (7–8 láminas alineadas a ambas rúbricas)
1. **El Problema del Banco (Negocio)**: clientes con crédito vigente que desembolsan en *otra* entidad financiera el mes siguiente (fuga silenciosa y pérdida de margen); a quién beneficia resolverlo (asesor, jefe comercial y banco).
2. **Hallazgos Críticos del EDA conectados al Negocio**:
   - Censura histórica de `ANTIGÜEDAD_SF` (jul-2006) y cómo distorsionaría modelos ingenuos.
   - Desfase exacto de 1 mes en el RCC (`SOW_ENT × SALCAP_TOT_RCC` vs `SALDO_VIGENTE`).
   - Señal de oro: **192 clientes con actualización reciente de ingreso (`D1_INGRESO != 0`)** con ~74 % de probabilidad real de desembolso.
   - Anomalía detectada en `jul-25` (`28.40 %` de `TARGET` y `99.83 %` de solapamiento hacia `ago-25`).
3. **Estrategia de Modelado sin Fuga (`v1 → v5 → auditoría v6–v8 → v9`)**: explicar en 30 segundos por qué validamos agrupando por cliente y por tiempo, por qué descartamos `v6–v8` para proteger el 70 % privado y cómo `v9` (4 familias en probabilidades calibradas log-odds) alcanza `0.7299` anidado / `0.7370` temporal.
4. **Transición a la Demo en Vivo — CreditPulse `v9`**: presentar los 3 roles (Asesor con Core + Plug-in → Jefe Comercial con Campaña `v9` vs `v1` → Riesgos/TI con Operación Mensual y Sesgos) y coordinar los 2–3 clientes estrella que mostrará Integrante 2.
5. **Impacto Económico vs. Línea Base**: tabla comparativa **Sin modelo vs Baseline `v1` vs `v9`** (créditos esperados $\sum p_i$, soles en juego y ganancia incremental con la misma capacidad de llamadas).
6. **Plan Realista de Escalabilidad e Implementación Mensual**: cómo corre el proceso al cierre de cada mes (nuevos clientes, actualización mensual de scores, integración sin fricción en el Core Bancario y CRM, monitoreo automático de drift).
7. **Uso Responsable y Gobierno de IA**: auditoría real de sesgos de `v9` por `GENERO` y `EDAD`, privacidad (`ID_REGISTRO` anonimizado, cero datos personales sensibles) y uso transparente y declarado de herramientas de IA.

### 2.3 Banco de Preguntas Difíciles del Jurado (Q&A)
Preparar respuestas cortas (20–30 segundos c/u) asignando quién responde cada tema:
- *Negocio/Escalabilidad (Integrante 3)*: costo de implementación, cómo se capacita al asesor, cómo se actualiza cada mes, cómo se mide el ROI real en octubre (grupo de control A/B).
- *Producto/Demo (Integrante 2)*: qué pasa si el asesor quiere simular otra tasa o exportar a CRM, cómo funciona si se cae la red externa.
- *Técnica/Ética (Integrante 1)*: cómo garantizaron cero fuga de clientes, por qué descartaron `v6–v8`, cómo auditaron sesgos por género/edad y límites conocidos del modelo.

### 2.4 Dirección de Ensayos Cronometrados
- Coordinar **2 ensayos completos con cronómetro** entre 2:00 p. m. y 2:45 p. m. (ajustando el ritmo al tiempo exacto que comunique el comité: versión Semifinal con foco técnico y versión Gran Final con foco en valor para el banco).

---

## 3. Criterios de Aceptación (Checklist antes de las 2:15 p. m.)
- [ ] Todos los números de la presentación coinciden 100 % con los mostrados en el MVP y en `output/registro.md`.
- [ ] El relato cubre explícitamente todos los puntos de *Excelente (4 pts)* de Semifinal y Gran Final.
- [ ] Las transiciones entre diapositivas y demo en vivo están ensayadas y cronometradas.
- [ ] Existe respaldo visual de las pantallas clave por si ocurre cualquier imprevisto con el proyector.

## 4. Rol en la Exposición (Semifinal y Gran Final)
- Abrir el pitch (problema, hallazgos clave y salto al valor de negocio), dar el pase limpio a la demo en vivo de Integrante 2 y cerrar con impacto económico, plan mensual y uso responsable.
