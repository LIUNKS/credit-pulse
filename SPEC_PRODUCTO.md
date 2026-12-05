# CreditPulse `v9` — Especificación General del Producto (MVP)

**Competencia:** Data League 2026 · Reto 1 (*Anticipa quién tomará un crédito*)  
**Jornada presencial:** Sábado 5 de diciembre · FIEECS-UNI (Construcción: 9:00 a. m. – 3:00 p. m. · Semifinal: 3:00 p. m. · Gran Final: 5:00 p. m.)  
**Base predictiva:** Ensamble calibrado `v9` (`AUC = 0.7299` temporal+grupo sin fuga / `0.7370` temporal · 4 familias de modelos en espacio log-odds · 171 variables estacionarias)

---

## 1. Visión del Producto

La mayoría de soluciones analíticas se quedan en un reporte estático que el asesor comercial nunca abre en su jornada diaria. **CreditPulse `v9`** plantea un enfoque diferente: un **plug-in inteligente integrable al Core Bancario** que actúa directamente en el punto de contacto y se complementa con una vista de campaña para el jefe comercial y una vista de gobernanza para Riesgos/TI.

Su propósito es convertir las probabilidades calibradas de `v9` (sobre los 68,248 clientes vigentes de septiembre 2025) en **decisiones comerciales concretas, rentables y auditables** antes de que la competencia capte al cliente en octubre 2025.

---

## 2. Objetivo General

Transformar el modelo predictivo `v9` en un **plug-in inteligente para el Core Bancario** que permita anticipar qué clientes con un crédito de consumo vigente desembolsarán un nuevo crédito en octubre 2025 (en cualquier entidad del sistema financiero), traduciendo cada probabilidad calibrada en **contraofertas rentables en tiempo real, priorización de campañas comerciales y monitoreo responsable en producción**.

## 3. Objetivos Específicos

1. **Asistir al asesor comercial en el punto de contacto (Core + Plug-in)**: mostrar en 1 clic la probabilidad calibrada de desembolso (`v9`), el motivo comercial detectado, los factores explicativos clave, un simulador *What-If* de tasa/margen y un guion personalizado de oferta.
2. **Optimizar la campaña mensual y cuantificar impacto frente a la línea base**: priorizar los 68,248 clientes según la capacidad del call center, estimar desembolsos esperados ($\sum p_i$) y soles en juego ($\sum p_i \cdot \text{ticket}$), y demostrar la ganancia incremental de `v9` frente al baseline `v1` y frente a gestión sin modelo.
3. **Garantizar escalabilidad mensual y uso responsable**: demostrar cómo la solución opera mes a mes al cierre de corte, con alertas automáticas de calidad/drift y una auditoría real de equidad por género y edad, privacidad y uso transparente de IA.
4. **Alinear producto y storytelling al 100 % con las rúbricas**: asegurar puntaje *Excelente (4/4)* en Semifinal y Gran Final (incluyendo los criterios de desempate).

---

## 4. Arquitectura Funcional (1 producto · 3 roles del banco)

| Vista / Rol | Propósito principal | Funcionalidades clave |
| :--- | :--- | :--- |
| **1. Asesor Comercial *(Protagonista)***<br>*Core Bancario + Plug-in `v9`* | Acompañar al asesor mientras atiende o llama a un cliente sin sacarlo de su sistema habitual. | Pantalla sobria de ficha del Core + **Plug-in `v9`** embebido: semáforo de probabilidad calibrada, acceso directo a casos críticos (ej. **192 clientes con `D1_INGRESO != 0`, ~74 % prob.**), motivo comercial, top 4 razones del score, **simulador What-If de contraoferta rentable** y **guion personalizado en 1 clic** (funcional sin conexión). |
| **2. Jefe Comercial**<br>*Campaña del Mes (`v9` vs `v1`)* | Decidir a cuántos y a quiénes contactar en octubre y medir el valor económico del modelo. | Selector de capacidad de llamadas/campaña, cálculo en vivo de **desembolsos esperados ($\sum p_i$)** y **soles en juego**, comparativa **Sin modelo vs Baseline `v1` vs `v9`**, filtros por motivo comercial, envío directo de un cliente a la vista del Core y descarga de lista priorizada para CRM. |
| **3. Riesgos y TI**<br>*Operación Mensual y Uso Responsable* | Demostrar que la solución escala al banco real de forma segura, auditable y ética. | Esquema del ciclo mensual de actualización, prueba en vivo con carga de un lote de clientes nuevos, alertas automáticas de calidad/drift (`ANTIGÜEDAD_SF`, `AVANCE_MONTO_MAX < 0`, cortes anómalos tipo `jul-25`) y **auditoría real de sesgos (`GENERO`/`EDAD`)**, privacidad (`ID_REGISTRO` anonimizado) y uso declarado de IA. |

---

## 5. División de Trabajo para 3 Integrantes

Cada integrante tiene su especificación detallada en `specs/` para trabajar en paralelo sin dependencias bloqueantes:

- **Integrante 1 — Datos, Explicabilidad y Gobernanza**: ver [`specs/01_integrante_datos_y_modelo.md`](specs/01_integrante_datos_y_modelo.md)
- **Integrante 2 — Experiencia Interactiva del MVP**: ver [`specs/02_integrante_producto_mvp.md`](specs/02_integrante_producto_mvp.md)
- **Integrante 3 — Negocio, Storytelling y Presentación**: ver [`specs/03_integrante_negocio_y_pitch.md`](specs/03_integrante_negocio_y_pitch.md)

### Cronograma coordinado (9:45 a. m. – 3:00 p. m.)

| Bloque | Integrante 1 (Datos/ML) | Integrante 2 (Producto MVP) | Integrante 3 (Negocio/Pitch) |
| :--- | :--- | :--- | :--- |
| **9:45 – 10:30** | Generar tabla consolidada de clientes `sep-25` (`v9` vs `v1`), motivos comerciales y muestra de 50 clientes. | Diseñar navegación de las 3 vistas y construir maqueta funcional de Vista 1 (Core + Plug-in). | Definir supuestos financieros (S/) junto a Integrante 1 y estructurar narrativa de 7 bloques. |
| **10:30 – 12:00** | Calcular top 4 factores por cliente, tablas de lift/impacto (`v9` vs `v1`), alertas de drift y auditoría de sesgos. | Conectar datos reales a Vista 1 (incluyendo simulador What-If y guion) y completar Vista 2 (Campaña). | Desarrollar contenido de problema, hallazgos EDA, validación anti-fuga y plan de escalabilidad. |
| **12:00 – 1:15** | Validar coherencia de todas las cifras y confirmar reproducibilidad limpia de `v9`. | Completar Vista 3 (Operación Mensual + Drift + Sesgos) y pulir experiencia visual. | Completar impacto económico, uso responsable y banco de 10 preguntas difíciles del jurado. |
| **1:15 – 2:00** | **Integración conjunta**: verificar que 100 % de cifras coincidan entre MVP y presentación, y probar demo sin conexión. | ← Integración y prueba offline → | ← Sincronizar cifras finales en presentación → |
| **2:00 – 2:45** | **Ensayos cronometrados #1 y #2** (simulación de Semifinal + ronda de preguntas). | ← Ensayo de demo en vivo → | ← Control de tiempos y transiciones → |
| **2:45 – 3:00** | Revisión final de equipo, respaldo de presentación y herramienta lista para exponer. | ← Checklist final → | ← Listos para Semifinal (3:00 p. m.) → |

---

## 6. Rúbricas Oficiales de Evaluación (Referencia del Equipo)

Escala por criterio: **Excelente = 4**, **Bueno = 3**, **Adecuado = 2**, **Insuficiente = 1**.  
Fórmula: `Nota final (sobre 100) = Σ (nota del criterio × peso) × 25`.

### Semifinal (3:00 p. m. · 10 equipos de Reto 1 · 3 jurados)

| Criterio | Peso | Requisito para Excelente (4 pts) | Cómo lo cubre CreditPulse `v9` |
| :--- | :---: | :--- | :--- |
| **1. Entendimiento del negocio y datos** | 20 % | Explica la decisión del banco y explora a fondo (cortes, `TARGET`, faltantes, valores raros) conectando con negocio. | Fuga/captación externa + EDA profundo (censura `ANTIGÜEDAD_SF`, `AVANCE_MONTO_MAX < 0`, `PLAZO_MESES_MIN_ORI` en días, desfase RCC 1M, `D1_INGRESO != 0`, anomalía `jul → ago`). |
| **2. Modelo: preparación, validación y rendimiento** | 25 % | Datos sin fuga, comparación de modelos con validación temporal coherente y resultados estables. | Validación temporal agrupada por cliente, auditoría y descarte de `v6–v8` (`99.83 %` solapamiento), evolución `v1 (0.7160)` → `v5 (0.7267)` → `v9 (0.7299` anidado / `0.7370` temporal). |
| **3. Escalabilidad del MVP** | 25 % | MVP funcional con el modelo que muestra cómo crecer: más clientes, actualización mensual e integración bancaria. | Plug-in integrable al Core + Vista 3 con ciclo mensual, carga de lote de prueba y alertas de drift. |
| **4. Código funcional y reproducible** | 10 % | Corre sin errores, ordenado, reproduce la submission elegida y explica decisiones y límites. | Repositorio ordenado y verificable de principio a fin para `v9`. |
| **5. Comunicación y presentación** | 20 % | Speech claro y convincente apoyado en datos, dentro del tiempo y con respuestas solventes. | Narrativa centrada en negocio + demo fluida + ensayos cronometrados. |

- **Desempate en Semifinal**: mejor posición en el ranking privado de Kaggle.

### Gran Final (5:00 p. m. · finalistas de los 3 retos · 6 jurados)

| Criterio | Peso | Requisito para Excelente (4 pts) | Cómo lo cubre CreditPulse `v9` |
| :--- | :---: | :--- | :--- |
| **1. Entendimiento del negocio** | 15 % | Explica qué decisión apoya, a quién beneficia y por qué importa. | Retención y captación comercial en octubre; beneficia al asesor (mejor oferta) y al banco (margen y cartera). |
| **2. MVP, resultados y código reproducible** | **30 %** | Demo en vivo de principio a fin, fácil de usar por un analista/gestor, traduce el modelo en acciones (*a quién llamar, cuántos créditos esperar*), muestra mejora frente a línea base y corre sin errores. | Vistas 1 y 2 en vivo: priorización de llamadas, desembolsos esperados ($\sum p_i$) y soles en juego comparando `v9` vs `v1` vs aleatorio. |
| **3. Innovación** | **20 %** | Funcionalidad original (IA generativa, simulación de escenarios o explicaciones automáticas) con valor real frente a solución estándar. | Plug-in sobre Core Bancario + explicaciones por cliente + **simulador What-If de contraoferta/margen** + guion en 1 clic. |
| **4. Escalabilidad e implementación** | **15 %** | Plan realista a producción: actualización mensual, volumen, integración bancaria y **uso responsable (sesgos, privacidad, uso declarado de IA)**. | Ciclo mensual + integración Core/CRM + **auditoría real de sesgos (`GENERO`/`EDAD`)**, privacidad (`ID_REGISTRO` sin PII) y declaración de IA. |
| **5. Comunicación y presentación** | 20 % | Speech claro y convincente apoyado en datos, dentro del tiempo y respuestas solventes. | Historia enfocada en valor económico + demo 100 % local a prueba de fallos. |

- **Desempate en Gran Final**: 1.º criterio **2 (MVP, resultados y código)**; 2.º criterio **4 (Escalabilidad e implementación)**; si continúa, decide el panel.
