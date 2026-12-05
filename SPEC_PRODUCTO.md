# CreditPulse `v9` — Plug-in Inteligente de Retención y Captación para el Core Bancario

**Competencia:** Data League 2026 · Reto 1 (*Anticipa quién tomará un crédito*)  
**Jornada presencial:** Sábado 5 de diciembre · FIEECS-UNI (Construcción: 9:00 a. m. – 3:00 p. m. · Semifinal: 3:00 p. m. · Gran Final: 5:00 p. m.)  
**Motor predictivo base:** Ensamble calibrado `v9` (`output/envio_v9_auc0.7370.csv` · 4 familias en espacio log-odds · `AUC = 0.7299` temporal+grupo sin fuga / `0.7370` temporal · 171 variables estacionarias)

---

## 1. Objetivo General

Transformar el modelo predictivo `v9` en un **plug-in inteligente integrable al Core Bancario** que permita a la entidad financiera anticipar qué clientes con un crédito de consumo vigente desembolsarán un nuevo crédito en octubre 2025 (en cualquier entidad del sistema financiero), traduciendo cada probabilidad calibrada en **contraofertas rentables en tiempo real, priorización de campañas comerciales y monitoreo responsable en producción**.

---

## 2. Objetivos Específicos

1. **Asistir al asesor comercial en el punto de contacto (Core + Plug-in)**: mostrar en 1 clic la probabilidad calibrada de desembolso (`v9`), el motivo comercial detectado (*re-evaluación de ingreso*, *riesgo de compra de deuda externa*, *consolidación de tarjeta* o *renovación*), los factores explicativos clave, un simulador *What-If* de tasa/margen y un guion personalizado de llamada o WhatsApp.
2. **Optimizar la campaña mensual y cuantificar impacto frente a la línea base**: priorizar los 68,248 clientes de `prueba.csv` según la capacidad del call center, estimar desembolsos esperados ($\sum p_i$) y soles en juego ($\sum p_i \cdot \text{ticket}$), y demostrar la ganancia incremental de `v9` frente al baseline `v1` y frente a gestión sin modelo.
3. **Garantizar escalabilidad mensual y uso responsable**: evidenciar el flujo reproducible de actualización mensual (cierre de mes → `features.py` + `entrenar_v9.py` → API/Core + CRM), alertas automáticas de calidad/drift (`ANTIGÜEDAD_SF`, `AVANCE_MONTO_MAX < 0`, cortes anómalos tipo `jul-25`) y auditoría real de equidad/sesgos por género y edad.
4. **Alinear producto y storytelling al 100 % con las rúbricas**: asegurar puntaje *Excelente (4/4)* en *Entendimiento de negocio/datos*, *Modelo sin fuga*, *MVP accionable*, *Innovación* y *Escalabilidad/Uso responsable*.

---

## 3. Visión General de la Solución (1 producto · 3 roles del banco)

| Módulo / Rol | Qué hace en la demo en vivo | Criterio de rúbrica que asegura |
| :--- | :--- | :--- |
| **Pestaña 1 — Asesor Comercial *(Protagonista)***<br>*Core Bancario + Plug-in `v9` en 1 Clic* | Simula la pantalla interna del banco (datos crudos de cualquier `ID_REGISTRO` de `prueba.csv`) y despliega encima el **Plug-in `v9`**: semáforo de riesgo/oportunidad, acceso rápido a los **192 clientes de alerta roja (`D1_INGRESO != 0`, ~74 % prob. real)**, top 4 razones del score, **simulador What-If de contraoferta rentable** y **guion personalizado en 1 clic** (funciona 100 % offline). | **MVP (30 %)** + **Innovación (20 %)** + **Integración real (25 %)** |
| **Pestaña 2 — Jefe Comercial**<br>*Campaña del Mes (`v9` vs `v1`)* | Permite fijar la capacidad de llamadas del mes (ej. Top 5,000), muestra **a quién llamar**, **cuántos créditos y soles esperar**, compara **Aleatorio vs Baseline `v1` vs `v9`**, y permite descargar la lista priorizada en CSV para CRM o abrir cualquier cliente directo en el Core. | **MVP y resultados frente a línea base (30 % — 1.º desempate)** |
| **Pestaña 3 — Riesgos y TI**<br>*Batch Mensual y Uso Responsable* | Muestra el flujo mensual reproducible, permite subir un CSV de muestra para scoring en vivo, dispara alertas automáticas de drift/calidad y presenta la **auditoría real de sesgos de `v9` por `GENERO` y `EDAD`**, privacidad (solo `ID_REGISTRO`, sin PII) y uso declarado de IA. | **Escalabilidad y Uso Responsable (15 % — 2.º desempate)** |

---

## 4. Diferenciadores clave frente a otros equipos

- **No es un dashboard genérico**: se presenta como un **plug-in operativo embebido en el Core Bancario**, respondiendo visualmente cómo lo adopta el asesor sin cambiar de sistema.
- **Probabilidades calibradas (`v9` en log-odds)**: permite calcular desembolsos esperados ($\sum p_i$) y soles en riesgo reales, no solo un ranking abstracto.
- **Rigor técnico anti-fuga comprobable**: validación temporal agrupada por cliente (`0.7299` anidado vs `0.7160` de `v1`), auditoría documentada del solapamiento `99.83 %` en `jul → ago` (que llevó a descartar `v6–v8`), 171 variables estacionarias y 4 familias diversas (`LightGBM`, `CatBoost`, `XGBoost CUDA`, `Logística B-splines`).
- **Demo 100 % local y a prueba de fallos**: tabla maestra precalculada en `.parquet` (< 1 s de carga) y motor de guiones con respaldo local automático si falla el Wi-Fi.

---

## 5. División de Trabajo para 3 Participantes

Diseñada para trabajar en paralelo **sin pisarse archivos** y llegar con todo probado a las 2:15 p. m.:

### Participante 1 — **Datos, Motor `v9` y Gobernanza (Backend & Rigor Técnico)**
- **Archivos a cargo**: `src/preparar_mvp.py`, `output/mvp_datos.parquet` (generado), verificación de `src/entrenar_v9.py` y `src/verificar_envios.py`.
- **Entregables concretos**:
  1. Construir `src/preparar_mvp.py` uniendo `data/prueba.csv` (68,248 filas), probabilidades calibradas de `v9` (`output/envio_v9_auc0.7370.csv`) y baseline `v1` (reproducible desde `src/modelo.py` o caché), más variables clave de `v9` (`D1_INGRESO`, `SALDO_OTRAS_RCC`, `SOW_ENT`, `MTOUSO_TARJETA_RCC`, `TASA_MAXIMA_ACTUAL_ENT`, `AVANCE_CUO_TOT`, `SALDO_CMAC_ENTRE_SALDOTOT`, etc.).
  2. Calcular por cada cliente: **motivo comercial principal**, **top 4 factores explicativos** en lenguaje claro de negocio y **tasa mínima / monto sugerido de contraoferta**.
  3. Generar las tablas resumidas para las pestañas 2 y 3: curva de **Lift y ganancia (`v9` vs `v1` vs aleatorio)** por decil/capacidad de llamadas, y **auditoría de sesgos por `GENERO` y rangos de `EDAD`** + métricas de drift (`ANTIGÜEDAD_SF`, `AVANCE_MONTO_MAX < 0`).
  4. Preparar un **mini-CSV de prueba** (`50` clientes de `prueba.csv`) para la demo en vivo de carga mensual y confirmar que el código de `v9` corre limpio y reproduce la submission.
- **Rol en la exposición**: responde preguntas técnicas del jurado (validación sin fuga, anomalía `jul → ago`, por qué `v9` vence a `v1`, explicabilidad y auditoría de sesgos).

### Participante 2 — **Desarrollo del MVP (Frontend & Experiencia en Vivo)**
- **Archivos a cargo**: `src/app_mvp.py` (Streamlit + Plotly con CSS limpio tipo banca moderna).
- **Entregables concretos**:
  1. **Pestaña 1 (Asesor — Core + Plug-in `v9`)**: vista dividida con ficha cruda del Core a la izquierda y **Plug-in flotante `v9`** a la derecha; selector rápido de clientes destacados (ej. alerta roja `D1_INGRESO != 0`, fuga a Cajas Municipales, tarjetero multi-entidad), top 4 factores visuales, **simulador What-If de tasa/margen en soles** y botón de **guion comercial personalizado** (offline + opción LLM).
  2. **Pestaña 2 (Jefe Comercial — Campaña del Mes)**: sliders de capacidad de llamadas, ticket promedio y tasa de conversión; KPIs de desembolsos esperados ($\sum p_i$) y soles protegidos (`v9` vs `v1` vs aleatorio); tabla filtrable + botón de descarga CSV listo para CRM.
  3. **Pestaña 3 (Riesgos & TI — Producción y Uso Responsable)**: diagrama limpio del flujo mensual, cargador de mini-CSV en vivo con alertas de calidad/drift, gráficos de equidad (`GENERO`/`EDAD`) y caja de declaración de privacidad y uso de IA.
  4. Pruebas de velocidad (< 1 s por clic) y prueba completa **sin conexión a internet** antes de las 2:00 p. m.
- **Rol en la exposición**: ejecuta la **demo en vivo** del MVP de forma fluida mientras el equipo narra el caso de negocio.

### Participante 3 — **Negocio, Storytelling y Presentación (Pitch & Integración)**
- **Archivos a cargo**: `docs/presentacion` (diapositivas / Canva / PowerPoint) y `docs/guion_pitch.md` (guion cronometrado y banco de preguntas difíciles).
- **Entregables concretos**:
  1. **Definir los supuestos financieros realistas** junto al Participante 1 (costo por contacto, margen financiero por tasa, tasa de conversión de campaña) para que los soles mostrados en el simulador sean creíbles ante jurados de banca.
  2. **Armar el deck de 7–8 láminas** siguiendo exactamente el orden de las rúbricas:
     - *Lámina 1*: Problema del banco (fuga silenciosa a otras entidades en octubre) y decisión que apoyamos.
     - *Lámina 2*: Hallazgos clave del EDA conectados al negocio (censura `ANTIGÜEDAD_SF`, desfase RCC 1M, `D1_INGRESO != 0`, anomalía `jul → ago`).
     - *Lámina 3*: Estrategia de modelado sin fuga (`v1 → v5 → auditoría v6–v8 → v9` en log-odds, 4 familias).
     - *Lámina 4*: Transición a la **Demo en Vivo** (los 3 roles: Asesor → Jefe Comercial → Riesgos/TI).
     - *Lámina 5*: Impacto económico estimado (`v9` vs `v1` vs sin modelo en créditos y S/).
     - *Lámina 6*: Plan de escalabilidad mensual e integración al banco (batch de cierre de mes, API/plug-in en Core, volumen de clientes).
     - *Lámina 7*: Uso responsable (auditoría real de sesgos, privacidad con `ID_REGISTRO` anonimizado, uso declarado de IA).
  3. **Preparar Q&A del jurado** (10 preguntas probables: fuga de datos, costo de implementación, cómo se mantiene mensual, qué pasa si el cliente ya cerró el crédito, uso de IA).
  4. **Dirigir 2 ensayos cronometrados** con todo el equipo antes de las 3:00 p. m.
- **Rol en la exposición**: abre y cierra el pitch (narrativa de negocio, impacto económico y plan de implementación en el banco).

---

## 6. Cronograma de Trabajo Hoy (9:45 a. m. – 3:00 p. m.)

| Horario | Participante 1 (Datos/ML) | Participante 2 (App MVP) | Participante 3 (Negocio/Pitch) |
| :--- | :--- | :--- | :--- |
| **9:45 – 10:30** | Crear `src/preparar_mvp.py` y generar `output/mvp_datos.parquet` + mini-CSV. | Definir estructura visual de `src/app_mvp.py` y maqueta de Pestaña 1 (Core + Plug-in). | Definir supuestos financieros (S/) y esquema de 7 láminas alineado a rúbricas. |
| **10:30 – 12:00** | Validar métricas `v9` vs `v1`, tablas de lift, drift y auditoría de sesgos (`GENERO`/`EDAD`). | Conectar datos reales a Pestaña 1 (Core + What-If + guion) y construir Pestaña 2 (Campaña). | Redactar láminas de problema, EDA, modelo anti-fuga y arquitectura de producción. |
| **12:00 – 1:15** | Verificar reproducibilidad de `v9`, ajustar explicaciones por cliente y apoyar integración. | Construir Pestaña 3 (Batch + Drift + Sesgos) y pulir diseño/CSS. | Completar láminas de impacto económico y uso responsable; preparar banco de Q&A. |
| **1:15 – 2:00** | **Integración final** entre los 3: probar la app 100 % offline y validar que todos los números coincidan entre app y diapositivas. | ← Integración y pruebas sin Wi-Fi → | ← Ajustar cifras finales en el deck → |
| **2:00 – 2:45** | **Ensayo cronometrado #1 y #2** (Semifinal + preguntas técnicas y de negocio). | ← Ensayo de demo en vivo → | ← Control de tiempos y transiciones → |
| **2:45 – 3:00** | Revisión de batería, cargador, app levantada en local y respaldo del deck en PDF. | ← Checklist final → | ← Listos para Semifinal (3:00 p. m.) → |

---

## 7. Rúbricas Oficiales de Evaluación (Referencia para el Equipo)

Escala por criterio: **Excelente = 4**, **Bueno = 3**, **Adecuado = 2**, **Insuficiente = 1**.  
Fórmula: `Nota final (sobre 100) = Σ (nota del criterio × peso) × 25`.

### 7.1 Rúbrica de la Semifinal (3:00 p. m. · 10 equipos de Reto 1 · 3 jurados)

| Criterio | Peso | Qué exige el "Excelente (4 pts)" | Cómo lo cubrimos con CreditPulse `v9` |
| :--- | :---: | :--- | :--- |
| **1. Entendimiento del negocio y de los datos** | 20 % | Explica qué decisión del banco apoya el reto y explora la base a fondo (cortes, `TARGET`, faltantes, valores raros), conectando hallazgos con el negocio. | Fuga/captación en otras entidades + EDA real (censura `ANTIGÜEDAD_SF`, `AVANCE_MONTO_MAX < 0`, `PLAZO_MESES_MIN_ORI` en días, desfase RCC 1M, `D1_INGRESO != 0`, anomalía `jul → ago`). |
| **2. Modelo: preparación, validación y rendimiento** | 25 % | Prepara datos sin fuga, compara modelos con validación coherente con el tiempo y obtiene resultados estables. | Validación temporal + `GroupKFold` por cliente, descarte documentado de `v6–v8` (`99.83 %` solapamiento), evolución `v1 (0.7160)` → `v5 (0.7267)` → `v9 (0.7299` anidado / `0.7370` temporal, 4 familias). |
| **3. Escalabilidad del MVP** | 25 % | MVP funcional que usa el modelo y muestra cómo crecería: más clientes, actualización mensual e integración con el banco. | Plug-in integrable al Core Bancario + Pestaña 3 con flujo batch mensual, scoring en vivo de mini-CSV y alertas de drift. |
| **4. Código funcional y reproducible** | 10 % | Corre sin errores, ordenado, reproduce de principio a fin la submission elegida y explica decisiones y límites del modelo. | `src/entrenar_v9.py` + `src/verificar_envios.py` + `output/registro.md` verificados y ordenados en GitHub. |
| **5. Comunicación y presentación** | 20 % | Speech claro y convincente que conecta problema, solución y MVP apoyado en datos, dentro del tiempo y con respuestas solventes. | Deck de 7 láminas + 2 ensayos cronometrados + banco de Q&A (Participante 3). |

- **Desempate en Semifinal**: gana el equipo con mejor posición en el ranking privado de Kaggle.

### 7.2 Rúbrica de la Gran Final (5:00 p. m. · finalistas de los 3 retos · 6 jurados)

| Criterio | Peso | Qué exige el "Excelente (4 pts)" | Cómo lo cubrimos con CreditPulse `v9` |
| :--- | :---: | :--- | :--- |
| **1. Entendimiento del negocio** | 15 % | Explica qué decisión del banco apoya el reto, a quién beneficia y por qué importa. | Decisión de retención/captación comercial en octubre 2025; beneficia al asesor (mejor oferta) y al banco (defensa de cartera rentable). |
| **2. MVP, resultados y código reproducible** | **30 %** | Demo en vivo de principio a fin, fácil de usar por un analista/gestor, que traduce el modelo en acciones concretas (*a quién llamar, cuántos créditos esperar*), muestra ganancia frente a la línea base y corre sin errores. | Demo en vivo fluida (Pestañas 1 y 2): cola priorizada de llamadas, desembolsos esperados ($\sum p_i$) y soles en juego comparando `v9` vs `v1` vs aleatorio. |
| **3. Innovación** | **20 %** | Enfoque o funcionalidad original (IA generativa, simulación de escenarios o explicaciones automáticas) que aporta valor real frente a una solución estándar. | Plug-in embebido sobre Core Bancario + explicaciones automáticas por cliente + **simulador What-If de contraoferta/margen** + guion personalizado en 1 clic. |
| **4. Escalabilidad e implementación** | **15 %** | Plan realista a producción: actualización mensual, volumen de clientes, integración con sistemas del banco y **uso responsable (sesgos, privacidad, uso declarado de IA)**. | Arquitectura mensual + integración Core/CRM + **auditoría real de sesgos (`GENERO`/`EDAD`)**, privacidad (`ID_REGISTRO` sin PII) y declaración de IA. |
| **5. Comunicación y presentación** | 20 % | Speech claro y convincente con narrativa apoyada en datos, dentro del tiempo y respuestas solventes. | Historia centrada en impacto en soles + demo sin fallos (100 % local/offline). |

- **Desempate en Gran Final**: 1.º criterio **2 (MVP, resultados y código reproducible)**; 2.º criterio **4 (Escalabilidad e implementación)**; si continúa el empate, decide el panel.
