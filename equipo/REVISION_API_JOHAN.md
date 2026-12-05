# Revisión de la API v9 (data-league `src/api_mvp.py`) — para Johan

Front revisado contra el commit `4fb46db`. **El contrato encaja**: los 10 endpoints y todos los nombres de campos coinciden con `equipo/ACUERDOS_FRONT_API.md`. CORS está bien para `:5173` y `:4173`.

## URGENTE: fijar versiones en `requirements.txt`
El `motor_v9_cpu.joblib` solo puntúa lotes nuevos (`POST /api/cargar`) con la misma versión de scipy con la que se guardó. Probado en otra PC:
- `scipy 1.18.x` → no carga el joblib (`ValueError: too many values to unpack` en `BSpline.__setstate__`).
- `scipy 1.17.1` → carga, pero `/api/cargar` falla (`'BSpline' object has no attribute '_asarray'`).
- **`scipy 1.16.3` → funciona** (lote de 50 puntuado, 4 alertas).

Pon versiones exactas, no `>=`: `scipy==1.16.3`, `scikit-learn==1.9.0` (el joblib avisa que se guardó con 1.9.0) y, ya que estás, lightgbm/catboost/xgboost/numpy/pandas con `pip freeze` de tu PC. En la laptop de la demo hay que instalar exactamente esas.

## Bloqueante para correrla fuera de tu PC (resuelto: ya subiste el joblib)
- `output/mvp/motor_v9_cpu.joblib` no está en el repo (y no debe estarlo si es pesado). **Compártelo por Drive o USB** para que el front pueda probar contra la API real. Generarlo requiere `python -u src/motor_v9.py` (entrenamiento completo).
- `data/prueba.csv` y `data/entrenamiento.csv`: cada uno los copia de Kaggle (están en `.gitignore`, bien).

## Bugs probables (línea en `src/api_mvp.py`)
1. **`_pick` devuelve índice 0 y es falsy** → en las cadenas `a or b`, la fila 0 nunca se elige (líneas ~317, 341, 364, 387). Usa `is not None`.
2. **`_safe_frac_from_pct` (~95-98)** asume que todo valor ≤ 1.0 ya es fracción. Un porcentaje como `0.8 %` queda 100 veces más grande en `avance_cuotas`, `sow_ent` y `participacion_cmac` (~472, 479, 480). Mejor decidir la unidad por columna, no por valor.
3. **`/api/guion` (~866)** interpreta `tasa > 1` como porcentaje; el contrato dice que siempre es fracción. El front manda fracción, así que no rompe, pero sobra.
4. **Filtros `motivo` y `nivel` (~610-613)** sin validar: un valor raro devuelve una página vacía en vez de un 422. Sugerencia: tiparlos como `Literal[...]`.
5. **Rango de `capacidad`** acepta 1..100000; el contrato dice 1000..20000. No rompe (el slider del front va de 1,000 a 20,000).
6. **`/api/destacados`** puede devolver menos de 4: asegúrate de tener los 4 casos de la demo (uno por categoría), que el pitch depende de ellos.
7. **Excepciones no controladas** devuelven un 500 en texto plano. El front ya lo muestra como "Error del servidor (500)", pero un handler global que responda `{"detail": ...}` sería mejor.
8. **`JOBS` y el dataset activo viven en memoria**: si se reinicia la API durante la demo, el lote cargado se pierde y vuelve a `prueba.csv`. Para la demo está bien; solo no la reinicies entre la Vista 3 y las demás.

## Para correr juntos
```bash
uvicorn src.api_mvp:app --host 0.0.0.0 --port 8000
```
La API ya sirve `credit-pulse/web/dist` en `/` si existe: para la demo basta un `npm run build` en el front y abrir `http://localhost:8000`.
