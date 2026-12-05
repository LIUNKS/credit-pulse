# CreditPulse — Data League 2026, Reto 1

CreditPulse estima la probabilidad de que cada cliente con crédito de consumo vigente (corte `2025-09-30`) reciba un **nuevo desembolso de crédito de consumo en octubre 2025** en cualquier entidad financiera, y la convierte en una herramienta de campaña: ranking de clientes, casos destacados, explicación por cliente (SHAP), gobernanza de sesgos y guiones de contacto. Incluye el modelo (ensamble `v9`), una API FastAPI y un front React/Vite.

Demo (temporal, durante la presentación): https://creditpulse.francopm.dev

## Métrica

**ROC AUC** (importa solo el ranking de probabilidades). Envío elegido en Kaggle: `output/envio_v9_auc0.7370.csv` con **AUC = 0.7370**.

| Validación | AUC |
| :--- | :---: |
| Kaggle / temporal `ago-25` (`envio_v9`) | **0.7370** |
| Temporal + Grupo por cliente (anidado) | 0.7299 |
| Temporal + Grupo por cliente (OOF) | 0.7302 |

Modelo `v9`: 171 variables estacionarias y ensamble Logit anidado de 4 familias (35.8 % LightGBM, 34.8 % CatBoost, 20.7 % XGBoost, 8.6 % Logística con B-splines). Detalle de todas las rondas en [`notebooks/registro.md`](notebooks/registro.md).

## Estructura

| Carpeta / archivo | Contenido |
| :--- | :--- |
| `data/` | Vacía (reglas Kaggle: no se redistribuyen datos). Ver [`data/README.md`](data/README.md) para los 4 archivos que van aquí. |
| `notebooks/` | Análisis: vive en los scripts de `src/`; bitácora de experimentos en `registro.md`. |
| `src/` | `features.py` (limpieza y variables), `modelo.py` (baseline v1), `entrenar_mejoras.py` (v2–v5), `entrenar_v9.py` (**modelo ganador, genera el envío**), `motor_v9.py` (artefacto CPU para la API), `api_mvp.py` (API FastAPI), `verificar_envios.py`, `test_api_mvp.py`. |
| `models/` | `motor_v9_cpu.joblib` (motor entrenado que usa la API) y `validacion_ago25.json` (curva de lift). |
| `output/` | Envío de Kaggle `envio_v9_auc0.7370.csv` (solo IDs y probabilidades). Lo demás se ignora. |
| `web/` | Front React + Vite (ver `web/README.md`). |
| `equipo/`, `docs/`, `design/`, `specs/` | Documentación del equipo (contrato front–API en `equipo/ACUERDOS_FRONT_API.md`). |

## Reproducir el modelo paso a paso

1. Python 3.12 y entorno virtual:
   ```bash
   python -m venv .venv
   .venv\Scripts\activate          # Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt
   ```
   Importante: `scikit-learn==1.9.0` y `scipy==1.16.0` deben quedar exactamente así (versiones de `requirements.txt`); `models/motor_v9_cpu.joblib` se serializó con ellos.
2. Descarga los datos de Kaggle y colócalos en `data/` (`entrenamiento.csv`, `prueba.csv`, `plantilla_envio.csv`, `diccionario.xlsx`).
3. Entrena `v9` y genera el envío (`--stage prep|trees|nontrees|blend|all`; usa XGBoost, con CUDA si hay GPU):
   ```bash
   python -u src/entrenar_v9.py --stage all
   ```
   Escribe `output/envio_v9_auc<AUC>.csv` (el AUC temporal `ago-25` queda en el nombre; el entregado es `0.7370`).
4. Verifica el formato del envío (filas, columnas, `ID_REGISTRO` contra la plantilla, sin nulos, rango `[0, 1]`) y la correlación entre envíos:
   ```bash
   python src/verificar_envios.py
   ```
   El AUC en sí lo calcula Kaggle al subir el CSV (las etiquetas de `prueba.csv` no son públicas).
5. (Opcional) Regenera el motor que usa la API a partir del envío v9 (escribe `models/motor_v9_cpu.joblib` y `models/validacion_ago25.json`; crea además muestras de demo en `output/mvp/`, ignoradas por git):
   ```bash
   python -u src/motor_v9.py
   ```

Otros: baseline `python src/modelo.py data/entrenamiento.csv data/prueba.csv data/plantilla_envio.csv output/envio_v1.csv`; rondas v2–v5 con `python src/entrenar_mejoras.py --stage all`.

## Correr el MVP (API + front)

Con `data/prueba.csv` y `models/motor_v9_cpu.joblib` presentes (no hace falta reentrenar):

```bash
npm --prefix web install
npm --prefix web run build
python -m uvicorn src.api_mvp:app --host 127.0.0.1 --port 8000
```

Abre http://127.0.0.1:8000 (la API sirve `web/dist`). Si además existe `data/entrenamiento.csv`, la API calcula las variables sobre el panel completo. Para guiones con IA generativa copia `.env.example` a `.env` y completa una API key; sin clave usa una plantilla local offline.

Pruebas de la API: `python -u src/test_api_mvp.py` (necesita `data/entrenamiento.csv` y las muestras que crea el paso 5).

## Desarrollo del front con mocks

```bash
npm --prefix web run dev:mock
```
