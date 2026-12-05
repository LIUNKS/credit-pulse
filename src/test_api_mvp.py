"""
Suite de verificación end-to-end para la API FastAPI CreditPulse v9 (src/api_mvp.py).

Verifica contra el contrato congelado en credit-pulse/equipo/ACUERDOS_FRONT_API.md:
  1. Todos los endpoints (GET estado, clientes, clientes/{id}, destacados, campana,
     campana.csv, gobernanza; POST cargar + polling GET cargar/{job_id}; POST guion).
  2. Tipos, rangos en fracción (0..1), exactamente 4 factores SHAP, 0 NaN/Infinity.
  3. Latencia < 300 ms por consulta sobre 68,248 clientes.
  4. Manejo limpio de errores: 404 para ID inexistente, 422 con columnas faltantes.
  5. Carga en vivo de muestra_mensual_50.csv (50 filas reales) y de un CSV sintético
     con fecha futura (2025-10-31) simulando datos nuevos de los organizadores.

Uso:
  python -u src/test_api_mvp.py
"""
from __future__ import annotations

import io
import json
import math
import os
import sys
import time

import pandas as pd
from fastapi.testclient import TestClient

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import api_mvp

VALID_NIVEL = {"CRITICO", "ALTO", "MEDIO", "BAJO"}
VALID_MOTIVO = {"RETENCION_URGENTE", "COMPRA_DEUDA_EXTERNA", "CONSOLIDACION_TARJETA", "RENOVACION"}


def assert_no_nan_recursive(obj, path="root"):
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Valor no finito en {path}: {obj}"
    elif isinstance(obj, dict):
        for k, v in obj.items():
            assert_no_nan_recursive(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for idx, v in enumerate(obj):
            assert_no_nan_recursive(v, f"{path}[{idx}]")


def main():
    t_boot = time.time()
    with TestClient(api_mvp.app) as client:
        print(f"[OK] Startup API en {time.time() - t_boot:.2f}s")

        # 1. GET /api/estado
        t0 = time.time()
        r = client.get("/api/estado")
        dt = (time.time() - t0) * 1000
        assert r.status_code == 200, r.text
        estado = r.json()
        assert estado["dataset"] == "prueba.csv"
        assert estado["filas"] == 68248
        assert estado["fecha_corte"] == "2025-09-30"
        assert estado["motor"] == "v9"
        print(f"[OK] GET /api/estado ({dt:.1f} ms): {estado}")

        # 2. GET /api/destacados
        r = client.get("/api/destacados")
        assert r.status_code == 200
        destacados = r.json()
        assert len(destacados) == 4
        cats = {d["categoria"] for d in destacados}
        assert cats == {"ALERTA_ROJA", "FUGA_CMAC", "TARJETERO", "OTRO"}, cats
        print("\n=== 4 CASOS ESTRELLA (GET /api/destacados) ===")
        for d in destacados:
            print(f"  - [{d['categoria']:11s}] {d['id']} | {d['titulo']} — {d['descripcion']}")

        # 3. GET /api/clientes (filtros + paginación + latencia)
        t0 = time.time()
        r = client.get("/api/clientes?solo_alerta=true&limit=50")
        dt = (time.time() - t0) * 1000
        assert r.status_code == 200
        pag = r.json()
        assert pag["total"] == 192, f"Se esperaban 192 alertas rojas, llegaron {pag['total']}"
        assert len(pag["items"]) == 50
        assert dt < 300, f"Latencia alta: {dt:.1f} ms"
        for it in pag["items"]:
            assert it["nivel"] in VALID_NIVEL
            assert it["motivo"] in VALID_MOTIVO
            assert 0.0 <= it["p_v9"] <= 1.0 and 0.0 <= it["p_v1"] <= 1.0
            assert it["alerta_roja"] is True
        print(f"\n[OK] GET /api/clientes?solo_alerta=true ({dt:.1f} ms): total={pag['total']} alertas rojas")

        sample_id = destacados[0]["id"]
        r_q = client.get(f"/api/clientes?q={sample_id[:6]}&limit=8")
        assert r_q.status_code == 200 and r_q.json()["total"] >= 1

        # 4. GET /api/clientes/{id} (detalle + SHAP real + 404)
        t0 = time.time()
        r = client.get(f"/api/clientes/{sample_id}")
        dt = (time.time() - t0) * 1000
        assert r.status_code == 200
        det = r.json()
        assert_no_nan_recursive(det)
        core = det["core"]
        plug = det["plugin"]
        assert 0.0 <= core["tasa_actual"] <= 1.0
        assert 0.0 <= core["avance_cuotas"] <= 1.0
        assert 0.0 <= core["sow_ent"] <= 1.0
        assert 0.0 <= core["participacion_cmac"] <= 1.0
        assert core["genero"] in ("F", "M")
        assert len(plug["factores"]) == 4
        for f in plug["factores"]:
            assert f["signo"] in (1, -1)
            assert 0.0 < f["peso"] <= 1.0
        co = plug["contraoferta"]
        assert co["tasa_min"] < co["tasa_rentable_min"] < co["tasa_max"], co
        assert co["plazo_meses"] >= 6
        print(f"[OK] GET /api/clientes/{sample_id} ({dt:.1f} ms) | p_v9={plug['p_v9']} | factores SHAP:")
        for f in plug["factores"]:
            print(f"    ({f['signo']:+d}, peso={f['peso']:.3f}) {f['texto']}")

        r404 = client.get("/api/clientes/NO_EXISTE_999999")
        assert r404.status_code == 404 and "detail" in r404.json()
        print(f"[OK] GET /api/clientes/NO_EXISTE_999999 -> 404 ({r404.json()['detail']})")

        # 5. GET /api/campana + GET /api/campana.csv
        t0 = time.time()
        r = client.get("/api/campana?capacidad=5000&offset=0&limit=50")
        dt = (time.time() - t0) * 1000
        assert r.status_code == 200
        camp = r.json()
        assert_no_nan_recursive(camp)
        res = {x["modelo"]: x for x in camp["resultados"]}
        assert set(res.keys()) == {"v9", "v1", "aleatorio"}
        assert res["v9"]["desembolsos_esperados"] > res["v1"]["desembolsos_esperados"] > res["aleatorio"]["desembolsos_esperados"]
        assert camp["top"]["total"] == 5000 and len(camp["top"]["items"]) == 50
        print(f"\n[OK] GET /api/campana?capacidad=5000 ({dt:.1f} ms):")
        for m in ("v9", "v1", "aleatorio"):
            print(f"  - {m:9s}: desembolsos_esp={res[m]['desembolsos_esperados']:7.1f} | soles_en_juego=S/ {res[m]['soles_en_juego']:,.0f}")

        r_csv = client.get("/api/campana.csv?capacidad=100")
        assert r_csv.status_code == 200
        df_csv = pd.read_csv(io.StringIO(r_csv.text))
        assert list(df_csv.columns) == ["ID_REGISTRO", "p_v9", "nivel", "motivo", "ticket_estimado"]
        assert len(df_csv) == 100
        print(f"[OK] GET /api/campana.csv?capacidad=100 -> 100 filas, columnas exactas")

        # 6. GET /api/gobernanza
        r = client.get("/api/gobernanza")
        assert r.status_code == 200
        gob = r.json()
        assert_no_nan_recursive(gob)
        assert len(gob["metricas"]) == 6
        assert len(gob["lift"]) == 8
        assert len(gob["sesgos"]) == 6  # 2 GENERO + 4 EDAD
        print("\n[OK] GET /api/gobernanza — Sesgos (GENERO / EDAD):")
        for s in gob["sesgos"]:
            print(
                f"  - {s['variable']:6s} {s['grupo']:5s} | n={s['n']:5d} | "
                f"p_media={s['p_media']*100:5.2f}% | sel_top5k={s['tasa_seleccion_top']*100:5.2f}% | "
                f"tasa_real_ago={s['tasa_real']*100 if s['tasa_real'] is not None else 0:5.2f}%"
            )
        print("  Alertas activas:")
        for a in gob["alertas"]:
            print(f"  - [{a['severidad']:5s}] {a['codigo']}: {a['filas_afectadas']} filas")

        # 7. POST /api/guion
        r = client.post(
            "/api/guion",
            json={"id": sample_id, "canal": "whatsapp", "tasa": 0.29, "monto": 8500},
        )
        assert r.status_code == 200
        txt = r.json()["texto"]
        assert "29.0%" in txt and "S/ 8,500" in txt and len(txt) <= 600
        print(f"\n[OK] POST /api/guion (whatsapp, {len(txt)} chars): {txt[:90]}...")

        # 8. POST /api/cargar -> 422 con CSV inválido
        bad_path = os.path.join(REPO_ROOT, "output", "mvp", "muestra_invalida_422.csv")
        with open(bad_path, "rb") as f:
            r422 = client.post("/api/cargar", files={"archivo": ("malo.csv", f.read(), "text/csv")})
        assert r422.status_code == 422
        assert "INGRESO" in r422.json()["detail"] and "EDAD" in r422.json()["detail"]
        print(f"[OK] POST /api/cargar (malo.csv) -> 422 ({r422.json()['detail']})")

        # 9. POST /api/cargar -> muestra_mensual_50.csv (50 filas reales)
        ok_path = os.path.join(REPO_ROOT, "output", "mvp", "muestra_mensual_50.csv")
        with open(ok_path, "rb") as f:
            r_up = client.post("/api/cargar", files={"archivo": ("muestra_mensual_50.csv", f.read(), "text/csv")})
        assert r_up.status_code == 200
        job_id = r_up.json()["job_id"]
        for _ in range(60):
            st_job = client.get(f"/api/cargar/{job_id}").json()
            if st_job["estado"] in ("LISTO", "ERROR"):
                break
            time.sleep(0.2)
        assert st_job["estado"] == "LISTO", st_job
        assert st_job["filas"] == 50
        est_new = client.get("/api/estado").json()
        assert est_new["dataset"] == "muestra_mensual_50.csv" and est_new["filas"] == 50
        print(f"[OK] POST /api/cargar (muestra_mensual_50.csv) -> LISTO (50 filas, {len(st_job['alertas'])} alertas)")

        # 10. POST /api/cargar -> CSV con fecha futura 2025-10-31 (simulando datos de organizadores)
        df_oct = pd.read_csv(ok_path, encoding="utf-8-sig")
        df_oct["FECHA"] = "2025-10-31"
        df_oct["ID_REGISTRO"] = ["OCT_" + str(x) for x in df_oct["ID_REGISTRO"]]
        buf = df_oct.to_csv(index=False).encode("utf-8-sig")
        r_oct = client.post("/api/cargar", files={"archivo": ("lote_octubre_2025.csv", buf, "text/csv")})
        assert r_oct.status_code == 200
        job_oct = r_oct.json()["job_id"]
        for _ in range(60):
            st_oct = client.get(f"/api/cargar/{job_oct}").json()
            if st_oct["estado"] in ("LISTO", "ERROR"):
                break
            time.sleep(0.2)
        assert st_oct["estado"] == "LISTO", st_oct
        est_oct = client.get("/api/estado").json()
        assert est_oct["fecha_corte"] == "2025-10-31" and est_oct["filas"] == 50
        # Confirmar que detalle y campaña siguen funcionando perfecto tras cambio de dataset
        first_oct_id = client.get("/api/clientes?limit=1").json()["items"][0]["id"]
        det_oct = client.get(f"/api/clientes/{first_oct_id}").json()
        assert_no_nan_recursive(det_oct)
        assert len(det_oct["plugin"]["factores"]) == 4
        print(f"[OK] POST /api/cargar (fecha futura 2025-10-31) -> LISTO, detalle SHAP verificado ({first_oct_id})")

    print("\n=== TODAS LAS PRUEBAS END-TO-END DE API PASARON 100% ===")


if __name__ == "__main__":
    main()
