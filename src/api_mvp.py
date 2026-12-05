"""
API FastAPI de CreditPulse v9 (Integrante 1 — Datos, Motor v9 y Gobernanza).

Implementa el 100 % del contrato congelado en credit-pulse/equipo/ACUERDOS_FRONT_API.md:
  - GET  /api/estado
  - GET  /api/clientes
  - GET  /api/clientes/{id}
  - GET  /api/destacados
  - GET  /api/campana
  - GET  /api/campana.csv
  - GET  /api/gobernanza
  - POST /api/cargar
  - GET  /api/cargar/{job_id}
  - POST /api/guion

Ejecución local (desde data-league/):
  uvicorn src.api_mvp:app --host 0.0.0.0 --port 8000
"""
from __future__ import annotations

import io
import math
import os
import sys
import threading
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Literal

import httpx
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from scipy.stats import ks_2samp

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from features import assign_client_ids, load_csv_normalized
from motor_v9 import (
    EDAD_BINS,
    EDAD_LABELS,
    build_features_v9_dynamic,
    classify_business_fields,
    compute_shap_factors_single,
    score_dataframe,
    validate_required_columns,
)

DEFAULT_TRAIN_PATH = os.path.join(REPO_ROOT, "data", "entrenamiento.csv")
DEFAULT_TEST_PATH = os.path.join(REPO_ROOT, "data", "prueba.csv")
DEFAULT_V9_CSV = os.path.join(REPO_ROOT, "output", "envio_v9_auc0.7370.csv")
DEFAULT_ARTIFACT_PATH = os.path.join(REPO_ROOT, "models", "motor_v9_cpu.joblib")
DEFAULT_WEB_DIST = os.path.join(REPO_ROOT, "web", "dist")


def _load_dotenv_if_exists(env_path: str) -> None:
    """Carga variables clave=valor desde .env local (ignorado en Git) sin dependencias extra."""
    if not os.path.isfile(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                s = line.strip()
                if not s or s.startswith("#") or "=" not in s:
                    continue
                k, v = s.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
    except OSError:
        pass


_load_dotenv_if_exists(os.path.join(REPO_ROOT, ".env"))

MODEL_METRICS_HISTORY = [
    {"modelo": "v1 — HistGB Baseline (47 cols)", "auc_temporal": 0.7308, "auc_anidado": 0.7160},
    {"modelo": "v2 — HistGB + 124 vars + pesos", "auc_temporal": 0.7367, "auc_anidado": 0.7224},
    {"modelo": "v3 — LightGBM (5 semillas)", "auc_temporal": 0.7353, "auc_anidado": 0.7250},
    {"modelo": "v4 — CatBoost d=6 (5 semillas)", "auc_temporal": 0.7325, "auc_anidado": 0.7255},
    {"modelo": "v5 — Ensamble Rangos (6 modelos)", "auc_temporal": 0.7349, "auc_anidado": 0.7267},
    {"modelo": "v9 — Ensamble Log-Odds (171 vars, 4 familias)", "auc_temporal": 0.7370, "auc_anidado": 0.7299},
]


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        f = float(val)
        return default if not math.isfinite(f) else f
    except (TypeError, ValueError):
        return default


def _safe_opt_float(val: Any) -> float | None:
    if val is None or pd.isna(val):
        return None
    try:
        f = float(val)
        return None if not math.isfinite(f) else round(f, 2)
    except (TypeError, ValueError):
        return None


def _safe_int(val: Any, default: int = 0) -> int:
    return int(round(_safe_float(val, float(default))))


def _safe_frac_from_pct(val: Any, default: float = 0.0) -> float:
    """Convierte columnas porcentuales (0..100, como AVANCE_CUO_TOT, SOW_ENT, CMAC) a fracción 0..1."""
    f = _safe_float(val, default * 100.0)
    return round(max(0.0, min(1.0, f / 100.0)), 4)


def _compute_alerts(df_raw: pd.DataFrame, X_v9: pd.DataFrame, artifact: dict[str, Any]) -> list[dict[str, Any]]:
    alertas: list[dict[str, Any]] = []
    n = len(df_raw)

    # 1. Censura histórica ANTIGUEDAD_SF (tope jul-2006)
    ant_series = df_raw["ANTIGUEDAD_SF"].dropna()
    n_cens = int((ant_series >= 229).sum())
    ks_val = 0.0
    if len(ant_series) > 10 and len(artifact.get("ant_sf_train_ref", [])) > 10:
        ks_val = float(ks_2samp(artifact["ant_sf_train_ref"], ant_series.to_numpy(dtype=np.float32)).statistic)
    if n_cens > 0 or ks_val >= 0.08:
        alertas.append(
            {
                "codigo": "ANTIGUEDAD_SF_CENSURA",
                "severidad": "MEDIA" if ks_val >= 0.08 else "INFO",
                "mensaje": (
                    f"Censura histórica SBS en ANTIGÜEDAD_SF detectada (KS={ks_val:.3f}, "
                    f"{n_cens:,} clientes en tope); mitigada automáticamente con ANTIGUEDAD_SF_NORM."
                ),
                "filas_afectadas": n_cens,
            }
        )

    # 2. AVANCE_MONTO_MAX negativo (créditos recientes)
    n_neg = int((df_raw["AVANCE_MONTO_MAX"].fillna(0) < 0).sum())
    if n_neg > 0:
        alertas.append(
            {
                "codigo": "AVANCE_MONTO_NEGATIVO",
                "severidad": "MEDIA",
                "mensaje": (
                    f"{n_neg:,} créditos recién desembolsados presentan AVANCE_MONTO_MAX < 0 "
                    "(intereses/periodo de gracia); acotados automáticamente en inferencia."
                ),
                "filas_afectadas": n_neg,
            }
        )

    # 3. Señal de alerta roja D1_INGRESO != 0
    n_ing_chg = int((X_v9["IS_INGRESO_CHG"].fillna(0) == 1.0).sum())
    if n_ing_chg > 0:
        alertas.append(
            {
                "codigo": "ALERTA_REVALUACION_INGRESO",
                "severidad": "ALTA",
                "mensaje": (
                    f"{n_ing_chg:,} clientes registran actualización reciente de ingreso (D1_INGRESO != 0): "
                    "señal fuerte de gestión crediticia activa (~70–78 % tasa empírica)."
                ),
                "filas_afectadas": n_ing_chg,
            }
        )

    # 4. Ingresos faltantes
    n_ing_null = int(df_raw["INGRESO"].isna().sum())
    if n_ing_null > 0:
        alertas.append(
            {
                "codigo": "INGRESOS_FALTANTES",
                "severidad": "INFO",
                "mensaje": f"{n_ing_null:,} clientes ({n_ing_null / max(n, 1) * 100:.2f} %) sin INGRESO declarado; gestionados nativamente sin imputación sesgada.",
                "filas_afectadas": n_ing_null,
            }
        )

    # 5. SALTO_TASA_OBJETIVO (regla explícita del contrato ACUERDOS_FRONT_API.md)
    if "TARGET" in df_raw.columns and df_raw["TARGET"].notna().any():
        tasa_lote = float(df_raw["TARGET"].dropna().mean())
        ref_tasa = 0.186  # tasa base normal may/jun/ago (~18.2–19.4 %)
        salto_pp = (tasa_lote - ref_tasa) * 100.0
        if abs(salto_pp) >= 4.0:
            alertas.append(
                {
                    "codigo": "SALTO_TASA_OBJETIVO",
                    "severidad": "ALTA",
                    "mensaje": (
                        f"Salto anómalo en tasa TARGET del lote ({tasa_lote * 100:.2f} % vs ~18.6 % histórico, "
                        f"{salto_pp:+.1f} pp): revisar ventana de etiquetado tipo jul-25."
                    ),
                    "filas_afectadas": int(df_raw["TARGET"].notna().sum()),
                }
            )
        else:
            alertas.append(
                {
                    "codigo": "SALTO_TASA_OBJETIVO",
                    "severidad": "INFO",
                    "mensaje": f"Tasa TARGET del lote dentro del rango esperado ({tasa_lote * 100:.2f} %, sin anomalía de ventana).",
                    "filas_afectadas": int(df_raw["TARGET"].notna().sum()),
                }
            )
    else:
        alertas.append(
            {
                "codigo": "SALTO_TASA_OBJETIVO",
                "severidad": "INFO",
                "mensaje": (
                    "El lote cargado no incluye columna TARGET (inferencia productiva); "
                    "el monitoreo de salto de tasa objetivo se activa al cierre del mes siguiente."
                ),
                "filas_afectadas": 0,
            }
        )

    return alertas


def _compute_sesgos(
    df_raw: pd.DataFrame,
    p_v9: np.ndarray,
    order_v9: np.ndarray,
    val_ago: dict[str, Any],
) -> list[dict[str, Any]]:
    n = len(df_raw)
    top_k = min(5000, max(1, int(round(n * 0.20)))) if n < 5000 else 5000
    in_top = np.zeros(n, dtype=bool)
    in_top[order_v9[:top_k]] = True

    has_target = "TARGET" in df_raw.columns and df_raw["TARGET"].notna().any()
    sesgos: list[dict[str, Any]] = []

    # Por GENERO ("F", "M")
    tasa_ref_gen = val_ago.get("tasa_real_genero", {})
    for grp_lbl in ("F", "M"):
        mask = df_raw["GENERO"].fillna("").astype(str).to_numpy() == grp_lbl
        cnt = int(mask.sum())
        if cnt == 0:
            sesgos.append(
                {
                    "variable": "GENERO",
                    "grupo": grp_lbl,
                    "n": 0,
                    "p_media": 0.0,
                    "tasa_seleccion_top": 0.0,
                    "tasa_real": tasa_ref_gen.get(grp_lbl),
                }
            )
            continue
        tasa_real = (
            round(float(df_raw.loc[mask, "TARGET"].mean()), 4)
            if has_target and df_raw.loc[mask, "TARGET"].notna().any()
            else tasa_ref_gen.get(grp_lbl)
        )
        sesgos.append(
            {
                "variable": "GENERO",
                "grupo": grp_lbl,
                "n": cnt,
                "p_media": round(float(p_v9[mask].mean()), 4),
                "tasa_seleccion_top": round(float(in_top[mask].mean()), 4),
                "tasa_real": tasa_real,
            }
        )

    # Por EDAD ("18-29", "30-44", "45-59", "60+")
    tasa_ref_edad = val_ago.get("tasa_real_edad", {})
    edad_cat = pd.cut(df_raw["EDAD"], bins=EDAD_BINS, labels=EDAD_LABELS)
    for grp_lbl in EDAD_LABELS:
        mask = (edad_cat == grp_lbl).fillna(False).to_numpy()
        cnt = int(mask.sum())
        if cnt == 0:
            sesgos.append(
                {
                    "variable": "EDAD",
                    "grupo": grp_lbl,
                    "n": 0,
                    "p_media": 0.0,
                    "tasa_seleccion_top": 0.0,
                    "tasa_real": tasa_ref_edad.get(grp_lbl),
                }
            )
            continue
        tasa_real = (
            round(float(df_raw.loc[mask, "TARGET"].mean()), 4)
            if has_target and df_raw.loc[mask, "TARGET"].notna().any()
            else tasa_ref_edad.get(grp_lbl)
        )
        sesgos.append(
            {
                "variable": "EDAD",
                "grupo": grp_lbl,
                "n": cnt,
                "p_media": round(float(p_v9[mask].mean()), 4),
                "tasa_seleccion_top": round(float(in_top[mask].mean()), 4),
                "tasa_real": tasa_real,
            }
        )

    return sesgos


def _select_destacados(
    df_raw: pd.DataFrame,
    X_v9: pd.DataFrame,
    biz: pd.DataFrame,
    p_v9: np.ndarray,
    order_v9: np.ndarray,
) -> list[dict[str, Any]]:
    """Elige 4 casos estrella reales del dataset activo (ALERTA_ROJA, FUGA_CMAC, TARJETERO, OTRO)."""
    chosen_idx: set[int] = set()
    destacados: list[dict[str, Any]] = []

    def _pick(mask: np.ndarray) -> int | None:
        for idx in order_v9:
            i = int(idx)
            if i not in chosen_idx and bool(mask[i]):
                chosen_idx.add(i)
                return i
        return None

    def _pick_first(*masks: np.ndarray) -> int | None:
        for mask in masks:
            res = _pick(mask)
            if res is not None:
                return res
        return None

    # 1. ALERTA_ROJA: cambio de ingreso detectado con ingreso no nulo y tasa atractiva
    m_alerta = (
        biz["alerta_roja"].to_numpy()
        & df_raw["INGRESO"].notna().to_numpy()
        & (df_raw["PEOR_CALIFICACION_RCC_ULT12M"].astype(str).to_numpy() == "0.NORMAL")
    )
    idx1 = _pick_first(m_alerta, biz["alerta_roja"].to_numpy(), np.ones(len(df_raw), dtype=bool))
    if idx1 is not None:
        d1 = _safe_float(X_v9.at[idx1, "D1_INGRESO"])
        s = "+" if d1 >= 0 else ""
        destacados.append(
            {
                "id": str(df_raw.at[idx1, "ID_REGISTRO"]),
                "titulo": "Alerta Roja · Re-evaluación de ingreso",
                "descripcion": (
                    f"Cambio reciente de ingreso ({s}S/ {d1:,.0f}) con {p_v9[idx1] * 100:.1f}% "
                    f"prob. v9 y ticket est. S/ {biz.at[idx1, 'ticket_estimado']:,.0f}."
                ),
                "categoria": "ALERTA_ROJA",
            }
        )

    # 2. FUGA_CMAC: calificación normal, fuerte exposición en Cajas Municipales y baja SOW (sin alerta roja)
    m_cmac = (
        (~biz["alerta_roja"].to_numpy())
        & (df_raw["PEOR_CALIFICACION_RCC_ULT12M"].astype(str).to_numpy() == "0.NORMAL")
        & (df_raw["SALDO_CMAC_ENTRE_SALDOTOT"].fillna(0).to_numpy() >= 50.0)
        & (df_raw["SOW_ENT"].fillna(100).to_numpy() <= 60.0)
        & (df_raw["TASA_MAXIMA_ACTUAL_ENT"].fillna(0).to_numpy() >= 28.0)
    )
    idx2 = _pick_first(m_cmac, biz["motivo"].to_numpy() == "COMPRA_DEUDA_EXTERNA", np.ones(len(df_raw), dtype=bool))
    if idx2 is not None:
        cmac = _safe_float(df_raw.at[idx2, "SALDO_CMAC_ENTRE_SALDOTOT"])
        tasa = _safe_float(df_raw.at[idx2, "TASA_MAXIMA_ACTUAL_ENT"])
        destacados.append(
            {
                "id": str(df_raw.at[idx2, "ID_REGISTRO"]),
                "titulo": "Riesgo de fuga a Cajas Municipales",
                "descripcion": (
                    f"Cliente Normal con {cmac:.0f}% de deuda en CMAC, tasa actual {tasa:.1f}% TEA "
                    f"y {p_v9[idx2] * 100:.1f}% prob. v9."
                ),
                "categoria": "FUGA_CMAC",
            }
        )

    # 3. TARJETERO: consolidación de tarjetas multi-entidad (sin alerta roja)
    m_tarj = (
        (~biz["alerta_roja"].to_numpy())
        & (biz["motivo"].to_numpy() == "CONSOLIDACION_TARJETA")
        & (df_raw["NROENT_USO_TARJ_RCC"].fillna(0).to_numpy() >= 2.0)
        & (df_raw["MTOUSO_TARJETA_RCC"].fillna(0).to_numpy() >= 4000.0)
    )
    idx3 = _pick_first(m_tarj, biz["motivo"].to_numpy() == "CONSOLIDACION_TARJETA", np.ones(len(df_raw), dtype=bool))
    if idx3 is not None:
        mto_t = _safe_float(df_raw.at[idx3, "MTOUSO_TARJETA_RCC"])
        n_t = _safe_int(df_raw.at[idx3, "NROENT_USO_TARJ_RCC"])
        destacados.append(
            {
                "id": str(df_raw.at[idx3, "ID_REGISTRO"]),
                "titulo": "Tarjetero multi-entidad · Consolidación",
                "descripcion": (
                    f"S/ {mto_t:,.0f} usados en {n_t} entidades tarjeteras y {p_v9[idx3] * 100:.1f}% "
                    "prob. v9: candidato ideal a consolidación en cuota fija."
                ),
                "categoria": "TARJETERO",
            }
        )

    # 4. OTRO: renovación con alto avance de cuotas (sin alerta roja)
    m_ren = (
        (~biz["alerta_roja"].to_numpy())
        & (biz["motivo"].to_numpy() == "RENOVACION")
        & (df_raw["AVANCE_CUO_TOT"].fillna(0).to_numpy() >= 60.0)
        & (df_raw["PEOR_CALIFICACION_RCC_ULT12M"].astype(str).to_numpy() == "0.NORMAL")
    )
    idx4 = _pick_first(m_ren, biz["motivo"].to_numpy() == "RENOVACION", np.ones(len(df_raw), dtype=bool))
    if idx4 is not None:
        av = _safe_float(df_raw.at[idx4, "AVANCE_CUO_TOT"])
        mp = _safe_int(df_raw.at[idx4, "MESES_PENDIENTES_MAX"])
        destacados.append(
            {
                "id": str(df_raw.at[idx4, "ID_REGISTRO"]),
                "titulo": "Ventana activa de renovación",
                "descripcion": (
                    f"{av:.0f}% de cuotas pagadas ({mp} meses pendientes), perfil Normal "
                    f"y {p_v9[idx4] * 100:.1f}% prob. v9."
                ),
                "categoria": "OTRO",
            }
        )

    return destacados


class DatasetState:
    """Dataset activo completo en memoria para respuestas < 50 ms."""

    def __init__(
        self,
        dataset_name: str,
        df_raw: pd.DataFrame,
        X_v9: pd.DataFrame,
        p_v9: np.ndarray,
        p_v1: np.ndarray,
        artifact: dict[str, Any],
    ):
        self.dataset_name = dataset_name
        self.df_raw = df_raw.reset_index(drop=True)
        self.X_v9 = X_v9.reset_index(drop=True)
        self.p_v9 = np.asarray(p_v9, dtype=np.float64)
        self.p_v1 = np.asarray(p_v1, dtype=np.float64)
        self.biz = classify_business_fields(self.df_raw, self.X_v9, self.p_v9)
        self.actualizado = datetime.now(timezone.utc).isoformat()

        fechas = self.df_raw["FECHA"].dropna().astype(str)
        self.fecha_corte = str(fechas.mode().iloc[0]) if len(fechas) > 0 else "2025-09-30"

        self.order_v9 = np.argsort(-self.p_v9, kind="mergesort")
        self.order_v1 = np.argsort(-self.p_v1, kind="mergesort")
        self.ids_arr = self.df_raw["ID_REGISTRO"].astype(str).to_numpy()
        self.ids_upper = np.char.upper(self.ids_arr.astype(str))
        self.id_to_pos: dict[str, int] = {cid: idx for idx, cid in enumerate(self.ids_arr)}
        self.id_upper_to_pos: dict[str, int] = {cid.upper(): idx for idx, cid in enumerate(self.ids_arr)}

        self.motivo_arr = self.biz["motivo"].to_numpy()
        self.nivel_arr = self.biz["nivel"].to_numpy()
        self.alerta_arr = self.biz["alerta_roja"].to_numpy(dtype=bool)
        self.ticket_arr = self.biz["ticket_estimado"].to_numpy(dtype=np.float64)

        self.alertas = _compute_alerts(self.df_raw, self.X_v9, artifact)
        self.sesgos = _compute_sesgos(self.df_raw, self.p_v9, self.order_v9, artifact["validacion_ago25"])
        self.destacados = _select_destacados(self.df_raw, self.X_v9, self.biz, self.p_v9, self.order_v9)

    def summarize_idx(self, idx: int) -> dict[str, Any]:
        return {
            "id": str(self.ids_arr[idx]),
            "p_v9": round(float(self.p_v9[idx]), 4),
            "p_v1": round(float(self.p_v1[idx]), 4),
            "nivel": str(self.nivel_arr[idx]),
            "motivo": str(self.motivo_arr[idx]),
            "alerta_roja": bool(self.alerta_arr[idx]),
            "ticket_estimado": float(self.ticket_arr[idx]),
        }

    def detail_idx(self, idx: int, artifact: dict[str, Any]) -> dict[str, Any]:
        raw = self.df_raw.iloc[idx]
        xrow = self.X_v9.iloc[idx]
        brow = self.biz.iloc[idx]

        genero_val = str(raw.get("GENERO") or "M").strip().upper()
        if genero_val not in ("F", "M"):
            genero_val = "M"

        ingreso_val = _safe_opt_float(raw.get("INGRESO"))
        d1_ingreso_val = _safe_opt_float(xrow.get("D1_INGRESO"))
        ingreso_anterior_val = (
            round(ingreso_val - d1_ingreso_val, 2)
            if ingreso_val is not None and d1_ingreso_val is not None
            else None
        )

        d1_cmac = _safe_opt_float(xrow.get("D1_SALDO_CMAC_ENTRE_SALDOTOT"))

        core = {
            "id": str(raw["ID_REGISTRO"]),
            "fecha_corte": str(raw.get("FECHA") or self.fecha_corte),
            "saldo_vigente": round(_safe_float(raw.get("SALDO_VIGENTE")), 2),
            "tasa_actual": float(brow["tasa_actual_frac"]),
            "cuotas_pagadas": _safe_int(raw.get("NRO_CUO_PAG_MIN")),
            "meses_pendientes": _safe_int(raw.get("MESES_PENDIENTES_MAX")),
            "avance_cuotas": _safe_frac_from_pct(raw.get("AVANCE_CUO_TOT")),
            "calificacion_rcc": str(raw.get("PEOR_CALIFICACION_RCC_ULT12M") or "N/D"),
            "peor_atraso_rcc": _safe_int(raw.get("PEOR_ATRASO_RCC")),
            "ingreso": ingreso_val,
            "ingreso_anterior": ingreso_anterior_val,
            "cambio_ingreso": d1_ingreso_val,
            "deuda_otras_entidades": round(_safe_float(xrow.get("SALDO_OTRAS_RCC")), 2),
            "uso_tarjetas_rcc": round(_safe_float(raw.get("MTOUSO_TARJETA_RCC")), 2),
            "entidades_tarjeta": _safe_int(raw.get("NROENT_USO_TARJ_RCC")),
            "sow_ent": _safe_frac_from_pct(raw.get("SOW_ENT")),
            "participacion_cmac": _safe_frac_from_pct(raw.get("SALDO_CMAC_ENTRE_SALDOTOT")),
            "antiguedad_sf": _safe_int(raw.get("ANTIGUEDAD_SF")),
            "edad": _safe_int(raw.get("EDAD")),
            "genero": genero_val,
            "entidades_consumo_3m": _safe_int(raw.get("NROENT_DIR_CONSUMO_RCC_3M")),
            "entidades_sistema": _safe_int(raw.get("NROENT_TOT_RCC")),
            "desembolsos_60m": _safe_int(raw.get("NRO_DESEMBOLSOS_ENT_ULT60M")),
            "monto_desembolsado": _safe_opt_float(raw.get("MONTO_DESEMBOLSADO_ENT")),
            "cambio_deuda_otras": _safe_opt_float(xrow.get("D1_SALDO_OTRAS_RCC")),
            "cambio_uso_tarjetas": _safe_opt_float(xrow.get("D1_MTOUSO_TARJETA_RCC")),
            "cambio_peor_atraso": _safe_opt_float(xrow.get("D1_PEOR_ATRASO_RCC")),
            # D1 en puntos porcentuales (0..100) -> fracción, igual que participacion_cmac
            "cambio_participacion_cmac": None if d1_cmac is None else round(d1_cmac / 100.0, 4),
            "cambio_entidades_sistema": _safe_opt_float(xrow.get("D1_NROENT_TOT_RCC")),
            "cambio_ratio_saldo": _safe_opt_float(xrow.get("D1_RATIO_SALDO_ENT_1M")),
        }

        factores = compute_shap_factors_single(raw, xrow, artifact)
        plugin = {
            "p_v9": round(float(self.p_v9[idx]), 4),
            "p_v1": round(float(self.p_v1[idx]), 4),
            "nivel": str(brow["nivel"]),
            "alerta_roja": bool(brow["alerta_roja"]),
            "motivo": str(brow["motivo"]),
            "factores": factores,
            "contraoferta": {
                "ticket_estimado": float(brow["ticket_estimado"]),
                "tasa_actual": float(brow["tasa_actual_frac"]),
                "tasa_min": float(brow["tasa_min"]),
                "tasa_max": float(brow["tasa_max"]),
                "plazo_meses": int(brow["plazo_meses"]),
                "tasa_rentable_min": float(brow["tasa_rentable_min"]),
            },
        }
        return {"core": core, "plugin": plugin}


# Estado global del servidor (protegido con lock ligero en swap)
STATE_LOCK = threading.Lock()
ARTIFACT: dict[str, Any] | None = None
ACTIVE_STATE: DatasetState | None = None
JOBS: dict[str, dict[str, Any]] = {}


def initialize_server_state() -> None:
    global ARTIFACT, ACTIVE_STATE
    if ARTIFACT is not None and ACTIVE_STATE is not None:
        return
    if not os.path.exists(DEFAULT_ARTIFACT_PATH):
        raise RuntimeError(
            f"No existe {DEFAULT_ARTIFACT_PATH}. Ejecuta primero: python -u src/motor_v9.py"
        )

    art = joblib.load(DEFAULT_ARTIFACT_PATH)
    test_raw = load_csv_normalized(DEFAULT_TEST_PATH)
    sub_v9 = pd.read_csv(DEFAULT_V9_CSV, encoding="utf-8")
    p_v9_official = sub_v9["PROBABILIDAD"].to_numpy(dtype=np.float64)
    p_v1_prueba = art.get("p_v1_prueba")

    if os.path.exists(DEFAULT_TRAIN_PATH):
        train_raw = load_csv_normalized(DEFAULT_TRAIN_PATH)
        both = pd.concat([train_raw, test_raw], ignore_index=True)
        both["cid"] = assign_client_ids(both)
        X_all, _, _, _ = build_features_v9_dynamic(both)
        X_v9 = X_all.iloc[len(train_raw) :].reset_index(drop=True)
        X_v9["ANTIGUEDAD_SF"] = test_raw["ANTIGUEDAD_SF"].values
        df_raw = test_raw.reset_index(drop=True)
        p_v9 = p_v9_official
        p_v1 = np.asarray(p_v1_prueba, dtype=np.float64)
    else:
        df_raw, X_v9, p_v9, p_v1 = score_dataframe(
            test_raw,
            art,
            official_probs=p_v9_official,
            official_v1=p_v1_prueba,
        )
    state = DatasetState("prueba.csv", df_raw, X_v9, p_v9, p_v1, art)
    with STATE_LOCK:
        ARTIFACT = art
        ACTIVE_STATE = state


@asynccontextmanager
async def lifespan(_app: FastAPI):
    initialize_server_state()
    yield


app = FastAPI(title="CreditPulse v9 API", version="1.0.0", lifespan=lifespan)


@app.exception_handler(Exception)
async def global_exception_handler(_request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": f"Error interno al procesar la solicitud: {type(exc).__name__}"},
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_state() -> tuple[DatasetState, dict[str, Any]]:
    if ACTIVE_STATE is None or ARTIFACT is None:
        initialize_server_state()
    assert ACTIVE_STATE is not None and ARTIFACT is not None
    return ACTIVE_STATE, ARTIFACT


@app.get("/api/estado")
def get_estado():
    st, _ = _get_state()
    return {
        "dataset": st.dataset_name,
        "filas": int(len(st.df_raw)),
        "fecha_corte": st.fecha_corte,
        "motor": "v9",
        "actualizado": st.actualizado,
    }


@app.get("/api/clientes")
def get_clientes(
    q: str = Query(default=""),
    motivo: str = Query(default=""),
    nivel: str = Query(default=""),
    solo_alerta: bool = Query(default=False),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
):
    st, _ = _get_state()
    idx_ordered = st.order_v9

    mask = np.ones(len(st.df_raw), dtype=bool)
    q_clean = q.strip().upper()
    if q_clean:
        mask &= np.char.startswith(st.ids_upper, q_clean)
    if motivo.strip():
        mask &= st.motivo_arr == motivo.strip()
    if nivel.strip():
        mask &= st.nivel_arr == nivel.strip()
    if solo_alerta:
        mask &= st.alerta_arr

    filtered = idx_ordered[mask[idx_ordered]]
    total = int(len(filtered))
    page_idx = filtered[offset : offset + limit]
    return {
        "total": total,
        "items": [st.summarize_idx(int(i)) for i in page_idx],
    }


@app.get("/api/clientes/{cliente_id}")
def get_cliente_detalle(cliente_id: str):
    st, art = _get_state()
    cid = cliente_id.strip()
    pos = st.id_to_pos.get(cid)
    if pos is None:
        pos = st.id_upper_to_pos.get(cid.upper())
    if pos is None:
        raise HTTPException(status_code=404, detail=f"Cliente no encontrado: {cid}")
    return st.detail_idx(pos, art)


@app.get("/api/destacados")
def get_destacados():
    st, _ = _get_state()
    return st.destacados


def _filter_campaign_indices(st: DatasetState, motivo: str) -> np.ndarray:
    m = motivo.strip()
    if not m:
        return np.arange(len(st.df_raw))
    return np.flatnonzero(st.motivo_arr == m)


@app.get("/api/campana")
def get_campana(
    capacidad: int = Query(default=5000, ge=1, le=100000),
    motivo: str = Query(default=""),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
):
    st, _ = _get_state()
    mot_clean = motivo.strip() or None
    sub_idx = _filter_campaign_indices(st, motivo)
    n_sub = len(sub_idx)
    if n_sub == 0:
        return {
            "capacidad": capacidad,
            "motivo": mot_clean,
            "resultados": [
                {"modelo": "v9", "desembolsos_esperados": 0.0, "soles_en_juego": 0.0},
                {"modelo": "v1", "desembolsos_esperados": 0.0, "soles_en_juego": 0.0},
                {"modelo": "aleatorio", "desembolsos_esperados": 0.0, "soles_en_juego": 0.0},
            ],
            "top": {"total": 0, "items": []},
        }

    k_eff = min(capacidad, n_sub)
    p9_sub = st.p_v9[sub_idx]
    p1_sub = st.p_v1[sub_idx]
    tk_sub = st.ticket_arr[sub_idx]

    ord9_local = np.argsort(-p9_sub, kind="mergesort")
    ord1_local = np.argsort(-p1_sub, kind="mergesort")

    top9_local = ord9_local[:k_eff]
    top1_local = ord1_local[:k_eff]

    # Estimador común calibrado (p_v9) para comparar honestamente top-N de v9 vs v1 vs aleatorio
    des_v9 = float(p9_sub[top9_local].sum())
    sol_v9 = float((p9_sub[top9_local] * tk_sub[top9_local]).sum())

    des_v1 = float(p9_sub[top1_local].sum())
    sol_v1 = float((p9_sub[top1_local] * tk_sub[top1_local]).sum())

    des_rnd = float(k_eff * p9_sub.mean())
    sol_rnd = float(k_eff * (p9_sub * tk_sub).mean())

    top_global = sub_idx[top9_local]
    page_global = top_global[offset : offset + limit]

    return {
        "capacidad": int(capacidad),
        "motivo": mot_clean,
        "resultados": [
            {"modelo": "v9", "desembolsos_esperados": round(des_v9, 1), "soles_en_juego": round(sol_v9, 0)},
            {"modelo": "v1", "desembolsos_esperados": round(des_v1, 1), "soles_en_juego": round(sol_v1, 0)},
            {"modelo": "aleatorio", "desembolsos_esperados": round(des_rnd, 1), "soles_en_juego": round(sol_rnd, 0)},
        ],
        "top": {
            "total": int(k_eff),
            "items": [st.summarize_idx(int(i)) for i in page_global],
        },
    }


@app.get("/api/campana.csv")
def get_campana_csv(
    capacidad: int = Query(default=5000, ge=1, le=100000),
    motivo: str = Query(default=""),
):
    st, _ = _get_state()
    sub_idx = _filter_campaign_indices(st, motivo)
    if len(sub_idx) == 0:
        csv_body = "ID_REGISTRO,p_v9,nivel,motivo,ticket_estimado\n"
    else:
        k_eff = min(capacidad, len(sub_idx))
        ord9_local = np.argsort(-st.p_v9[sub_idx], kind="mergesort")[:k_eff]
        top_idx = sub_idx[ord9_local]
        out_df = pd.DataFrame(
            {
                "ID_REGISTRO": st.ids_arr[top_idx],
                "p_v9": np.round(st.p_v9[top_idx], 4),
                "nivel": st.nivel_arr[top_idx],
                "motivo": st.motivo_arr[top_idx],
                "ticket_estimado": np.round(st.ticket_arr[top_idx], 0).astype(int),
            }
        )
        csv_body = out_df.to_csv(index=False)

    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="campana_creditpulse_v9.csv"'},
    )


@app.get("/api/gobernanza")
def get_gobernanza():
    st, art = _get_state()
    val_ago = art["validacion_ago25"]
    return {
        "metricas": MODEL_METRICS_HISTORY,
        "lift": val_ago["lift"],
        "sesgos": st.sesgos,
        "alertas": st.alertas,
    }


def _read_uploaded_csv(raw_bytes: bytes) -> pd.DataFrame:
    if not raw_bytes or not raw_bytes.strip():
        raise HTTPException(status_code=422, detail="El archivo CSV está vacío.")
    for enc in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            df = pd.read_csv(io.BytesIO(raw_bytes), encoding=enc)
            if len(df) == 0:
                raise HTTPException(status_code=422, detail="El archivo CSV no contiene filas de clientes.")
            return df
        except UnicodeDecodeError:
            continue
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"No se pudo interpretar el archivo CSV: {exc}") from exc
    raise HTTPException(status_code=422, detail="No se pudo decodificar el archivo CSV (UTF-8 / Latin-1).")


def _run_scoring_job(job_id: str, filename: str, df_in: pd.DataFrame) -> None:
    global ACTIVE_STATE
    try:
        _, art = _get_state()

        def _upd(prog: float):
            JOBS[job_id]["progreso"] = round(float(prog), 2)

        df_raw, X_v9, p_v9, p_v1 = score_dataframe(df_in, art, progress_cb=_upd)
        new_state = DatasetState(filename, df_raw, X_v9, p_v9, p_v1, art)
        with STATE_LOCK:
            ACTIVE_STATE = new_state

        JOBS[job_id].update(
            {
                "estado": "LISTO",
                "progreso": 1.0,
                "mensaje": f"Lote {filename} puntuado con motor v9 ({len(df_raw):,} clientes).",
                "filas": int(len(df_raw)),
                "alertas": new_state.alertas,
            }
        )
    except Exception as exc:
        JOBS[job_id].update(
            {
                "estado": "ERROR",
                "progreso": 1.0,
                "mensaje": f"Error al puntuar el lote: {exc}",
                "filas": None,
                "alertas": [],
            }
        )


@app.post("/api/cargar")
async def post_cargar(archivo: UploadFile = File(...)):
    raw_bytes = await archivo.read()
    df_in = _read_uploaded_csv(raw_bytes)
    missing = validate_required_columns(df_in)
    if missing:
        raise HTTPException(status_code=422, detail=f"Faltan columnas: {', '.join(missing)}")

    filename = archivo.filename or "lote_cargado.csv"
    job_id = uuid.uuid4().hex[:12]
    JOBS[job_id] = {
        "estado": "PROCESANDO",
        "progreso": 0.05,
        "mensaje": f"Validando y puntuando {filename}...",
        "filas": int(len(df_in)),
        "alertas": [],
    }
    worker = threading.Thread(target=_run_scoring_job, args=(job_id, filename, df_in), daemon=True)
    worker.start()
    return {"job_id": job_id}


@app.get("/api/cargar/{job_id}")
def get_carga_estado(job_id: str):
    job = JOBS.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail=f"Proceso de carga no encontrado: {job_id}")
    return job


class GuionRequest(BaseModel):
    id: str
    canal: Literal["llamada", "whatsapp"]
    tasa: float
    monto: float


def _cuota_francesa(monto: float, tea: float, plazo: int) -> float:
    if plazo <= 0:
        return 0.0
    if tea <= 0:
        return monto / plazo
    tm = (1.0 + tea) ** (1.0 / 12.0) - 1.0
    return monto * (tm * (1.0 + tm) ** plazo) / (((1.0 + tm) ** plazo) - 1.0)


def _generate_llm_script(prompt: str, canal: str) -> tuple[str | None, str | None]:
    """
    Intenta redactar el guion comercial vía LLM si existe una API key y conexión a internet
    (soporta GROQ_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY y OPENAI_API_KEY).
    Ante cualquier fallo de red, timeout (> 6s) o ausencia de clave, devuelve (None, None)
    para activar automáticamente la plantilla local offline.
    """
    timeout = httpx.Timeout(8.0, connect=3.0)
    max_tokens = 450 if canal == "whatsapp" else 550

    # 1. Groq (ultra rápido para demo en vivo)
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key:
        model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
        try:
            payload: dict[str, Any] = {
                "model": model,
                "temperature": 0.4,
                "max_tokens": max_tokens,
                "messages": [{"role": "user", "content": prompt}],
            }
            if model.startswith("openai/gpt-oss"):
                payload["reasoning_effort"] = "low"
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {groq_key}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
            if resp.status_code == 200:
                choices = resp.json().get("choices", [])
                if choices:
                    text = str(choices[0].get("message", {}).get("content", "")).replace("\u202f", " ").strip()
                    if text:
                        return text, f"groq/{model}"
        except Exception:
            pass

    # 2. Anthropic Claude (mencionado en spec del equipo)
    anthropic_key = os.getenv("ANTHROPIC_API_KEY", "").strip()
    if anthropic_key:
        model = os.getenv("ANTHROPIC_MODEL", "claude-3-5-haiku-latest")
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": anthropic_key,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json",
                    },
                    json={
                        "model": model,
                        "max_tokens": max_tokens,
                        "temperature": 0.4,
                        "messages": [{"role": "user", "content": prompt}],
                    },
                )
            if resp.status_code == 200:
                parts = resp.json().get("content", [])
                text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
                if text:
                    return text, model
        except Exception:
            pass

    # 3. Google Gemini
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        model = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(
                    url,
                    params={"key": gemini_key},
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.4, "maxOutputTokens": max_tokens},
                    },
                )
            if resp.status_code == 200:
                cands = resp.json().get("candidates", [])
                if cands:
                    parts = cands[0].get("content", {}).get("parts", [])
                    text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
                    if text:
                        return text, model
        except Exception:
            pass

    # 3. OpenAI
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if openai_key:
        model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {openai_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": model,
                        "temperature": 0.4,
                        "max_tokens": max_tokens,
                        "messages": [{"role": "user", "content": prompt}],
                    },
                )
            if resp.status_code == 200:
                choices = resp.json().get("choices", [])
                if choices:
                    text = str(choices[0].get("message", {}).get("content", "")).strip()
                    if text:
                        return text, model
        except Exception:
            pass

    return None, None


@app.post("/api/guion")
def post_guion(req: GuionRequest):
    st, art = _get_state()
    cid = req.id.strip()
    pos = st.id_to_pos.get(cid)
    if pos is None:
        pos = st.id_upper_to_pos.get(cid.upper())
    if pos is None:
        raise HTTPException(status_code=404, detail=f"Cliente no encontrado: {cid}")

    motivo = str(st.motivo_arr[pos])
    plazo = int(st.biz.at[pos, "plazo_meses"])
    tasa_frac = req.tasa / 100.0 if req.tasa > 1.0 else max(0.0, req.tasa)
    monto = max(0.0, float(req.monto))
    cuota = _cuota_francesa(monto, tasa_frac, plazo)

    tasa_str = f"{tasa_frac * 100:.1f}%"
    monto_str = f"S/ {monto:,.0f}"
    cuota_str = f"S/ {cuota:,.0f}"

    # 1. Intentar generación personalizada con LLM (si hay API key y red), sin enviar PII
    has_any_key = any(
        os.getenv(k, "").strip()
        for k in ("GROQ_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY")
    )
    if has_any_key:
        factores = compute_shap_factors_single(st.df_raw.iloc[pos], st.X_v9.iloc[pos], art)
        top_factores = "; ".join(f["texto"] for f in factores[:3])
        regla_canal = (
            "Formato WhatsApp: máximo 480 caracteres, cercano, claro, sin emojis excesivos y en 1 solo párrafo."
            if req.canal == "whatsapp"
            else "Formato llamada telefónica: 3 a 4 oraciones fluidas para leer en voz alta por un asesor."
        )
        prompt = (
            "Eres un asesor comercial senior de Banco Andino (banco ficticio en Perú). "
            "Redacta ÚNICAMENTE el guion listo para enviar o leer (sin títulos, sin comillas y sin corchetes tipo [Nombre]) "
            "en español peruano cordial y profesional.\n"
            f"- Canal: {req.canal}. {regla_canal}\n"
            f"- Motivo comercial: {motivo}\n"
            f"- Oferta simulada: monto {monto_str}, tasa {tasa_str} TEA, plazo {plazo} meses, cuota aproximada {cuota_str}.\n"
            f"- Contexto interno del modelo (solo para orientar tu enfoque comercial): {top_factores}.\n"
            "- Reglas estrictas de banca responsable: preséntate como 'tu/su asesor de Banco Andino' (nunca uses placeholders), "
            "NO menciones ni recites cifras privadas de ingresos, saldos en otras entidades ni número de entidades RCC "
            "(tradúcelo con tacto comercial, ej. 'por tu buen perfil', 'para consolidar tus consumos en una cuota fija' o 'mejorar tu tasa').\n"
            "- Incluye explícitamente el monto, la tasa TEA, el plazo y la cuota aproximada, y cierra con una pregunta breve de avance."
        )
        llm_text, llm_model = _generate_llm_script(prompt, req.canal)
        if llm_text:
            if req.canal == "whatsapp" and len(llm_text) > 580:
                llm_text = llm_text[:577].rstrip() + "..."
            return {"texto": llm_text, "origen": "llm", "modelo": llm_model}

    # 2. Respaldo automático 100 % offline (plantilla local personalizada)
    if req.canal == "whatsapp":
        plantillas_wa = {
            "RETENCION_URGENTE": (
                f"Hola, te escribimos de Banco Andino. Por tu excelente perfil hemos habilitado hoy una "
                f"ampliación preferencial preaprobada de {monto_str} a {tasa_str} TEA en {plazo} cuotas "
                f"(cuota aprox. {cuota_str}), con desembolso en 24h y sin trámites adicionales. "
                "¿Te envío el detalle para activarla hoy?"
            ),
            "COMPRA_DEUDA_EXTERNA": (
                f"Hola, te contactamos de Banco Andino. Por tu calificación Normal calificas a nuestra campaña "
                f"de mejora de condiciones: podemos unificar hasta {monto_str} a una tasa preferencial de {tasa_str} TEA "
                f"({plazo} cuotas de {cuota_str} aprox.) y reducir tu carga mensual. ¿Revisamos tu simulación?"
            ),
            "CONSOLIDACION_TARJETA": (
                f"Hola, desde Banco Andino tenemos una oferta para consolidar tus consumos de tarjetas en una sola "
                f"cuota fija: hasta {monto_str} a {tasa_str} TEA en {plazo} meses (cuota aprox. {cuota_str}), "
                "ahorrando frente al costo revolvente. ¿Te muestro cuánto ahorrarías al mes?"
            ),
            "RENOVACION": (
                f"Hola, desde Banco Andino felicitamos tu buen cumplimiento. Ya calificas a una renovación preferencial "
                f"de {monto_str} a {tasa_str} TEA en {plazo} cuotas (aprox. {cuota_str}/mes). "
                "¿Te gustaría activarla esta semana?"
            ),
        }
        texto = plantillas_wa.get(motivo, plantillas_wa["RENOVACION"])
    else:
        plantillas_call = {
            "RETENCION_URGENTE": (
                f"Buenos días, le saluda su asesor de Banco Andino. Lo llamo porque, reconociendo su buen historial "
                f"con nosotros, hoy tiene activa una línea preferencial preaprobada por {monto_str} con una tasa "
                f"especial de {tasa_str} TEA a {plazo} meses (cuota estimada de {cuota_str}). Como el desembolso es "
                "en 24 horas y sin papeleo adicional, ¿le parece si confirmamos la simulación en este momento?"
            ),
            "COMPRA_DEUDA_EXTERNA": (
                f"Buenos días, le saluda su asesor de Banco Andino. Por su calificación Normal en el sistema hemos "
                f"habilitado una campaña exclusiva de compra de deuda y mejora de tasa: podemos ofrecerle {monto_str} "
                f"a {tasa_str} TEA en {plazo} meses (cuota aprox. {cuota_str}), ordenando sus pagos en una sola cuota "
                "más cómoda. ¿Le gustaría que comparemos su ahorro mensual ahora?"
            ),
            "CONSOLIDACION_TARJETA": (
                f"Buenos días, le saluda su asesor de Banco Andino. Hemos preparado una propuesta para consolidar el "
                f"saldo revolvente de sus tarjetas en un crédito personal de cuota fija por {monto_str} a {tasa_str} TEA "
                f"en {plazo} meses (cuota estimada {cuota_str}), liberando liquidez mensual desde el primer mes. "
                "¿Revisamos juntos los montos a consolidar?"
            ),
            "RENOVACION": (
                f"Buenos días, le saluda su asesor de Banco Andino. Queríamos felicitarlo por el avance puntual de su "
                f"crédito vigente: ya tiene disponible una renovación preferencial de {monto_str} a {tasa_str} TEA en "
                f"{plazo} cuotas de aproximadamente {cuota_str}. ¿Desea que dejemos lista su oferta para esta semana?"
            ),
        }
        texto = plantillas_call.get(motivo, plantillas_call["RENOVACION"])

    return {"texto": texto, "origen": "plantilla_local", "modelo": None}


# Si existe el build del front en credit-pulse/web/dist, servirlo automáticamente en /
if os.path.isdir(DEFAULT_WEB_DIST) and os.path.isfile(os.path.join(DEFAULT_WEB_DIST, "index.html")):
    app.mount("/", StaticFiles(directory=DEFAULT_WEB_DIST, html=True), name="web")
