# Registro de Experimentos y Envíos — Reto 1 Data League 2026

## Esquema de validación y hallazgo crítico anti-fuga
- **Validación Temporal + Grupo por Cliente (`AUC Temporal + Grupo`, métrica principal de generalización)**: `GroupKFold` de 5 pliegues por cliente reconstruido (`cid`), entrenando únicamente con cortes anteriores (`2025-05-31` a `2025-07-31`) y evaluando sobre `2025-08-31` sin clientes compartidos entre entrenamiento y validación.
- **Validación Temporal simple (`AUC Temporal`)**: entrenamiento en `may-jul 2025` y evaluación en `ago-25` (5 semillas, usando el número mediano de iteraciones seleccionado sin fuga).
- **Por qué priorizamos `AUC Temporal + Grupo`**: en el EDA se detectó que ~85 % de los clientes se repiten mes a mes con distinto `ID_REGISTRO` y que el corte `2025-07-31` presenta una tasa anómala de `TARGET = 28.40 %` con fuerte solapamiento de etiquetas hacia `2025-08-31` (`AUC = 0.820` entre `TARGET_jul` y `TARGET_ago`, frente a `0.558` en `may->jun` y `jun->jul`). Una validación puramente temporal premia la memorización de clientes de julio (`v2` leaf-wise), mientras que `AUC Temporal + Grupo` mide la generalización real hacia octubre 2025 (`prueba.csv`).

## Tabla de rondas y envíos verificados

| Versión | Archivo de envío | AUC Temporal + Grupo (sin fuga, principal) | AUC Temporal simple (`2025-08-31`) | Cambios principales |
| :--- | :--- | :---: | :---: | :--- |
| **v1** | `output/envio_v1_auc0.7308.csv` (`output/envio_v1.csv`) | `0.7160` | `0.7308` | Baseline `HistGradientBoostingClassifier` (`src/modelo.py`, 5 semillas, 47 variables crudas, normalización UTF-8 de `ANTIGÜEDAD_SF`). |
| **v2** | `output/envio_v2_auc0.7367.csv` | `0.7224` (+0.0064) | `0.7367` | `HistGradientBoosting` (5 semillas) + **124 variables** (normalización de censura `ANTIGÜEDAD_SF`, cuota francesa, razones deuda/ingreso, saldo/monto, cuotas/plazo, desfase RCC 1M, razones con `PROM_INC_RCC_ULT60M`, cambios `D1_`/`R1_` entre cortes) + **ponderación por corte** para neutralizar el pico de julio. |
| **v3** | `output/envio_v3_auc0.7353.csv` | `0.7250` (+0.0026) | `0.7353` | **LightGBM** (5 semillas, categóricas nativas, `num_leaves=63`, `min_child_samples=120`, `colsample_bytree=0.75`, L1=2/L2=10) + 124 variables + ponderación por corte. |
| **v4** | `output/envio_v4_auc0.7325.csv` | `0.7255` (+0.0005) | `0.7325` | **CatBoost** (5 semillas, árboles simétricos `depth=6`, `border_count=254`, `l2_leaf_reg=8.0`, categóricas nativas) + 124 variables + ponderación por corte. |
| **v5** | `output/envio_v5_auc0.7349.csv` **(Recomendado)** | **`0.7267`** (+0.0012 / **+0.0107 vs v1**) | `0.7349` | **Ajuste moderado de hiperparámetros + Mezcla por promedio de rangos** de 6 modelos diversos (24 modelos en total): `40 %` `LightGBM ExtraTrees` (`0.7261`), `25 %` `CatBoost d=6` (`0.7255`), `20 %` `CatBoost d=7` (`0.7260`), `5 %` `LGBM tuned 95 hojas` (`0.7252`), `5 %` `LGBM base` (`0.7250`), `5 %` `HistGB` (`0.7224`). |

## Sub-modelos afinados de la ronda v5
| Sub-modelo | Hiperparámetros clave | AUC Temporal + Grupo | AUC Temporal simple |
| :--- | :--- | :---: | :---: |
| `v5a LGB_tuned_95l` | `num_leaves=95, min_child=180, colsample=0.65, reg_lambda=15, lr=0.025` (5 semillas) | `0.7252` | `0.7368` |
| `v5b LGB_extratrees` | `extra_trees=True, num_leaves=63, min_child=150, colsample=0.70, lr=0.03` (3 semillas) | `0.7261` | `0.7343` |
| `v5c CatBoost_d7` | `depth=7, l2_leaf_reg=12, border_count=254, lr=0.035` (3 semillas) | `0.7260` | `0.7347` |

## Ronda v6: ablación de las mejoras del README (`src/experimentos.py`)
LightGBM, 600 árboles fijos (sin parada temprana sobre validación), 3 pliegues por cliente. No comparable directamente con la tabla de v1-v5.

| Configuración | AUC jun (entrena may) | AUC ago (entrena may-jul) |
| :--- | :---: | :---: |
| Base (124 vars, pesos por corte) | 0.71140 | 0.72522 |
| Sin pesos por corte | - | 0.72346 |
| Julio con peso 0.5 | - | 0.72491 |
| Sin julio | - | 0.72046 |
| Decaimiento temporal | - | 0.72502 |
| + trayectorias multi-mes | 0.71140 | 0.72587 |
| + relativas al segmento | 0.71106 | 0.72549 |
| + historial de TARGET (t-1, t-2) | 0.71140 | 0.73382 |
| + todo | 0.71106 | 0.73461 |
| Historial de TARGET, sin julio en entrenamiento | - | 0.72342 |

- En jun no hay historial en entrenamiento ni trayectorias de 2 meses, así que esas filas no prueban nada.
- La ganancia del historial baja de +0.0086 a +0.0030 (frente a "sin julio") al quitar julio: depende en buena parte de la anomalía.
- Pendiente: XGBoost / MLP y poda de variables. Antes de usar el historial de TARGET, revisar que las reglas de la competencia lo permitan.

## Ronda v7: poda + otros modelos (`src/envio_v7.py`) — NO RECOMENDADO
- La poda por permutación (may-jun -> jul) dejó 19 de 145 variables, 15 de ellas protegidas (historial/trayectorias).
- Ago: LightGBM 145 vars 0.73461, podado 0.73024; ExtraTrees 0.73509, XGBoost 0.72686, CatBoost CPU 0.73348, logística 0.74477 (podados). Mezcla 80 % logística + 20 % CatBoost: 0.74563 (pesos elegidos en la otra mitad de clientes).
- Control en jun (sin historial ni julio): el set podado cae. ExtraTrees 0.69034 (145 vars: 0.71456); logística 0.67888 (145 vars: 0.70751).
- Conclusión: la subida de agosto de v7 no se sostiene en jun; probablemente depende del historial ligado a julio. `envio_v7.csv` no debería usarse como envío principal.
- Con 145 vars: ExtraTrees ago 0.73958 / jun 0.71456; logística ago 0.73875 / jun 0.70751 (candidato a una ronda v8).

## Ronda v8: ExtraTrees sin poda (`src/envio_v8.py`)
- LightGBM ExtraTrees, 145 vars, 900 árboles, pesos por corte. Validación (1 semilla): jun 0.71456, ago 0.73958.
- Envíos: `envio_v8_extratrees.csv` (solo) y `envio_v8_mezcla_v5.csv` (50/50 por rangos con v5, sin validación propia).
- El envío final usa los 4 cortes y 3 semillas.

## Ronda v9: Corrección integral + variables estacionarias + ensamble diverso en log-odds (`src/entrenar_v9.py`) — RECOMENDADO
- **Diagnóstico de la anomalía `jul -> ago` en datos reales**: el `99.83 %` (`6,352 / 6,363`) de los clientes que sobreviven en `sep` con `TARGET_ago = 1` ya tenían `TARGET_jul = 1`, mientras `ago` (`19.36 %`) tiene exactamente la misma tasa base y tasa de salida que `may` (`18.16 %`) y `jun` (`18.21 %`). Es decir, `TARGET_jul` (`28.40 %`) incluyó los desembolsos externos RCC de septiembre (ventana de 2 meses), por lo que `TARGET_LAG1` en `ago` era fuga del futuro; al reentrenar `v6`/`v8` incluyendo `ago`, el modelo distorsionó `17.7 %` de los clientes de `prueba.csv` con saltos bimodales (`Spearman = 0.928–0.932` vs `v5`).
- **Correcciones y mejoras validadas en doble corte limpio** (`GroupKFold` 5 pliegues en `ago` y control limpio `jun_clean = may+ago -> jun` sin julio, mes de 30 días como test):
  1. **Pesos por corte normalizados por masa total** (`get_balanced_corte_weights`): elimina el sobrepeso `1.49×` que `get_corte_weights` daba a julio (`+0.00048` AUC en `ago`).
  2. **171 variables estacionarias y sin fuga** (`0 TARGET_LAG`, `0 D2/ACC/RACHA`, `max KS nuevas = 0.0319`): 124 base + medias históricas exactas `SALDO_MEAN_ENT_6M/12M/24M/TOT = STDDEV / COEF_VAR` + estructura de amortización/refinanciamiento (`ANTIGUEDAD_ENT_BASE31`) + rezagos `D1` faltantes estables (destacando `D1_INGRESO != 0`: señal de re-evaluación crediticia con `P(TARGET=1) = 70–78 %` en `jun`, `jul` y `ago`, `192` casos y `KS = 0.0003` en `sep-25`).
  3. **Diversidad real de familias** (4 familias activas en el ensamble final: LightGBM, XGBoost CUDA, CatBoost y Regresión Logística con B-splines).

| Sub-modelo v9 | Familia / Configuración | `AUC_ago` (Temporal+Grupo 5-fold) | `AUC_jun_clean` (may+ago→jun, sin jul) | `AUC_ago` Temporal simple | Peso en `v9` (Logit) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `v9a_lgb_base` | LightGBM leaf-wise (63 hojas, 5 semillas) | `0.72911` | `0.72113` | `0.73875` | `14.12 %` |
| `v9b_lgb_et` | LightGBM ExtraTrees (63 hojas, 5 semillas) | `0.72903` | **`0.72170`** | `0.73571` | `15.62 %` |
| `v9c_lgb_deep` | LightGBM regularizado (95 hojas, 5 semillas) | `0.72891` | `0.71878` | `0.74041` | `6.09 %` |
| `v9d_xgb_cuda` | XGBoost CUDA `lossguide` (63 hojas, 5 semillas) | `0.72718` | `0.71844` | `0.73753` | `20.74 %` |
| `v9e_cb_gpu_d6` | CatBoost GPU (`depth=6`, 5 semillas) | `0.72872` | `0.72104` | `0.73392` | `11.63 %` |
| `v9f_cb_gpu_d7` | CatBoost GPU (`depth=7`, 5 semillas) | `0.72887` | `0.72145` | `0.73435` | `22.65 %` |
| `v9g_cb_cpu_d6` | CatBoost CPU Ordered TS (`depth=6`, 3 semillas) | `0.72832` | `0.72021` | `0.73261` | `0.55 %` |
| `v9h_mlp` | MLP tabular `(128, 64)` | `0.69917` | `0.70772` | `0.72313` | `0.00 %` |
| `v9i_spline_lr` | Regresión Logística + B-splines (`C=0.05`) | `0.72519` | `0.71906` | `0.72678` | `8.60 %` |
| **`v9` Final (Logit)** | **`output/envio_v9_auc0.7370.csv`** | **`0.72994` (anidado) / `0.73016` (OOF)** | **`0.72268`** | **`0.73698`** | **100 %** |

- **Sanity check en `prueba.csv`**: `Spearman(v9, v5) = 0.9939`; en el `99.72 %` de clientes sin cambio de ingreso, solo el `0.01 %` varía `|Δ logit| > 0.5` frente a `v3`, mientras los `192` clientes con actualización real de ingreso (`IS_INGRESO_CHG == 1`) reciben el ajuste calibrado (`+2.37` logit mediano).

## Para subir a Kaggle
1. **`envio_v9_auc0.7370.csv` (NUEVO RECOMENDADO PRINCIPAL)**: `+0.00324` (`0.72994` anidado honesto vs `0.7267` de `v5`) en `AUC Temporal + Grupo`, `+0.00440` en control limpio `jun_clean`, 100 % libre de `TARGET_LAG` y verificado con `src/verificar_envios.py`.
2. `envio_v5_auc0.7349.csv` (respaldo limpio anterior).
- No se recomienda subir `v6`, `v7` ni `v8` por contaminación de `TARGET_LAG` con la anomalía `jul -> ago`.
