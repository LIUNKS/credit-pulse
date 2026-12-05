# data/

Esta carpeta va vacía en el repositorio: los datos de la competencia **no se redistribuyen** (reglas de Kaggle / Data League 2026) y `entrenamiento.csv` pesa ~110 MB.

Descarga de Kaggle y coloca aquí, con estos nombres exactos:

| Archivo | Lo usan |
| :--- | :--- |
| `entrenamiento.csv` | `entrenar_v9.py`, `entrenar_mejoras.py`, `motor_v9.py`, `modelo.py`; opcional en `api_mvp.py` |
| `prueba.csv` | todos los scripts y la API (obligatorio para levantar la API) |
| `plantilla_envio.csv` | `entrenar_v9.py`, `entrenar_mejoras.py`, `verificar_envios.py` |
| `diccionario.xlsx` | solo documentación de columnas |

No modifiques estos archivos. Todos están ignorados por git.
