"""
Motor predictivo CreditPulse v9 para inferencia en vivo (CPU), explicabilidad SHAP
y artefactos de validación real (ago-25).

Responsabilidades:
  1. Reproducir exactamente las 171 variables estacionarias de v9 soportando fechas futuras.
  2. Entrenar y serializar el ensamble CPU calibrado en log-odds (LightGBM base,
     LightGBM ExtraTrees, CatBoost CPU d6, Regresión Logística + B-splines) y el
     baseline v1 (HistGradientBoosting sobre 47 cols crudas) para puntuar CSV nuevos.
  3. Calcular artefactos de validación real sobre ago-25 con TARGET (GroupKFold sin fuga):
     curva de lift real (PuntoLift) y tasas reales por GENERO y EDAD (Sesgo.tasa_real).
  4. Calcular contribuciones SHAP reales por cliente (pred_contrib=True) agrupadas
     en factores bancarios legibles con signo (+1/-1) y peso normalizado (0..1).
  5. Exportar muestras de prueba para la demo en vivo (muestra_mensual_50.csv y
     muestra_invalida_422.csv).

Uso:
  python -u src/motor_v9.py
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import warnings
from typing import Any

warnings.filterwarnings("ignore")

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
from catboost import CatBoostClassifier, Pool
from scipy.special import expit, logit
from scipy.stats import ks_2samp
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, QuantileTransformer, SplineTransformer

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
SAMPLES_DIR = os.path.join(REPO_ROOT, "output", "mvp")  # filas reales: NO versionar
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from features import (
    CAT_COLS,
    assign_client_ids,
    build_features,
    load_csv_normalized,
    map_corte_index,
    map_is_30day,
    normalize_dataframe_columns,
)

# 49 columnas requeridas (normalizadas sin tilde en ANTIGUEDAD_SF)
REQUIRED_RAW_COLS = [
    "ID_REGISTRO",
    "FECHA",
    "MESES_PENDIENTES_MAX",
    "AVANCE_MONTO_MAX",
    "NRO_CUO_PAG_MIN",
    "MESES_VIG_CREORI_MIN",
    "AVANCE_CUO_TOT",
    "ANTIGUEDAD_PRIMER_DESEM_ENT",
    "NRO_MESES_ACTIVO_ENT_ULT60M",
    "PEOR_CALIFICACION_RCC_ULT12M",
    "ANTIGUEDAD_SF",
    "MONTO_DESEMBOLSADO_ENT",
    "TASA_MIN_ENT",
    "PLAZO_PROM_MESES_ENT",
    "TASA_MAX_ENT",
    "SALDO_STDDEV_ENT_ULT6M",
    "SALDO_STDDEV_ENT_ULT12M",
    "SALDO_STDDEV_ENT_ULT24M",
    "SALDO_STDDEV_ENT_ULT60M",
    "SALDO_COEF_VAR_ENT_ULT6M",
    "SALDO_COEF_VAR_ENT_ULT12M",
    "SALDO_COEF_VAR_ENT_ULT24M",
    "SALDO_COEF_VAR_ENT_ULTTOTAL",
    "TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL",
    "NRO_DESEMBOLSOS_ENT_ULT60M",
    "NRO_PRODUCTOS_ENT_ULTTOTAL",
    "NRO_CREDITOS_ACTUAL_ENT",
    "PLAZO_MESES_MIN_ORI",
    "SALDO_VIGENTE",
    "TASA_MAXIMA_ACTUAL_ENT",
    "NROENT_USO_TARJ_RCC",
    "NROENT_TOT_RCC",
    "SOW_ENT",
    "SALCAP_TOT_RCC",
    "NROENT_DIR_CONSUMO_RCC_3M",
    "MTOUSO_TARJETA_RCC",
    "RATIOSALDO_RCC_3M",
    "PEOR_ATRASO_RCC",
    "SALDO_CMAC_ENTRE_SALDOTOT",
    "SALDO_CMAC_ENTRE_SALDOTOT_3M",
    "PROM_INC_RCC_ULT60M",
    "INGRESO",
    "GENERO",
    "EDAD",
    "ESTADO_CIVIL",
    "TIPO_VIVIENDA",
    "NIVEL_EDUCATIVO",
    "SALDO_CONVENIO_PROM_RCC_ULT12M",
    "SALDO_CONSUMO_PROM_RCC_ULT3M",
]

V1_FEATURE_COLS = [c for c in REQUIRED_RAW_COLS if c not in ("ID_REGISTRO", "FECHA")]

# Pesos log-odds del sub-ensamble CPU renormalizados a partir de los pesos óptimos de v9
CPU_ENSEMBLE_WEIGHTS = {
    "lgb_base": 0.28,
    "lgb_et": 0.26,
    "cb_cpu": 0.34,
    "spline_lr": 0.12,
}

# Rangos exactos de EDAD acordados en ACUERDOS_FRONT_API.md
EDAD_BINS = [0, 29, 44, 59, 200]
EDAD_LABELS = ["18-29", "30-44", "45-59", "60+"]

LIFT_CAPACITIES = [1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000]


def to_logit(p: np.ndarray) -> np.ndarray:
    return logit(np.clip(np.asarray(p, dtype=np.float64), 1e-5, 1.0 - 1e-5))


def get_balanced_corte_weights(y_sub: np.ndarray, c_sub: np.ndarray) -> np.ndarray:
    """Iguala prevalencia efectiva y masa total por corte (idéntico a entrenar_v9.py)."""
    p_glob = float(np.mean(y_sub))
    w = np.ones(len(y_sub), dtype=np.float64)
    for m_id in np.unique(c_sub):
        mask = c_sub == m_id
        p_c = float(np.mean(y_sub[mask]))
        if 0.0 < p_c < 1.0:
            w[mask & (y_sub == 1)] = p_glob / p_c
            w[mask & (y_sub == 0)] = (1.0 - p_glob) / (1.0 - p_c)
    return w


def build_features_v9_dynamic(both: pd.DataFrame) -> tuple[pd.DataFrame, list[str], list[str], list[str]]:
    """
    Construye exactamente las 171 variables estacionarias de v9, usando mapeo dinámico
    de FECHA para tolerar cortes nuevos/futuros de los organizadores.
    """
    X_all, base_cols, ccols = build_features(both, include_panel_lags=True)
    c_idx = map_corte_index(X_all["FECHA"])
    is_30 = map_is_30day(X_all["FECHA"])
    X_all["_c"] = c_idx

    # Bloque A: Medias históricas exactas recuperadas de STDDEV / COEF_VAR + desembolsos totales
    grp_A = {}
    for w_lbl, std_col, cv_col in [
        ("6M", "SALDO_STDDEV_ENT_ULT6M", "SALDO_COEF_VAR_ENT_ULT6M"),
        ("12M", "SALDO_STDDEV_ENT_ULT12M", "SALDO_COEF_VAR_ENT_ULT12M"),
        ("24M", "SALDO_STDDEV_ENT_ULT24M", "SALDO_COEF_VAR_ENT_ULT24M"),
        ("TOT", "SALDO_STDDEV_ENT_ULT60M", "SALDO_COEF_VAR_ENT_ULTTOTAL"),
    ]:
        cv = X_all[cv_col].where(X_all[cv_col] > 1e-6)
        mean_s = (X_all[std_col] / cv).clip(lower=0.0, upper=1e7)
        grp_A[f"SALDO_MEAN_ENT_{w_lbl}"] = mean_s
        grp_A[f"RATIO_SALDO_VS_MEAN_{w_lbl}"] = (X_all["SALDO_VIGENTE"] + 10.0) / (mean_s + 10.0)
        grp_A[f"ZSCORE_SALDO_{w_lbl}"] = (X_all["SALDO_VIGENTE"] - mean_s) / (X_all[std_col] + 10.0)

    grp_A["RATIO_MEAN_6M_12M"] = (grp_A["SALDO_MEAN_ENT_6M"] + 10.0) / (grp_A["SALDO_MEAN_ENT_12M"] + 10.0)
    grp_A["RATIO_MEAN_6M_24M"] = (grp_A["SALDO_MEAN_ENT_6M"] + 10.0) / (grp_A["SALDO_MEAN_ENT_24M"] + 10.0)
    grp_A["MEAN_6M_ENTRE_INGRESO"] = grp_A["SALDO_MEAN_ENT_6M"] / X_all["INGRESO"].clip(lower=1.0)
    grp_A["NRO_DESEM_TOT_EST"] = X_all["MONTO_DESEMBOLSADO_ENT"] / (X_all["TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL"] + 1.0)
    grp_A["DIFF_DESEM_TOT_60M"] = grp_A["NRO_DESEM_TOT_EST"] - X_all["NRO_DESEMBOLSOS_ENT_ULT60M"]
    df_A = pd.DataFrame(grp_A, index=X_all.index)

    # Bloque B: Ciclo de refinanciamiento / amortización + corrección 30/31d en antigüedad entidad
    grp_B = {}
    tasa_m = ((1.0 + X_all["TASA_MAXIMA_ACTUAL_ENT"].clip(lower=0.0) / 100.0) ** (1.0 / 12.0)) - 1.0
    interes_m = X_all["SALDO_VIGENTE"] * tasa_m
    grp_B["INTERES_MENSUAL_EST"] = interes_m
    grp_B["PRINC_MENSUAL_EST"] = (X_all["CUOTA_EST_ENT"] - interes_m).clip(lower=0.0)
    grp_B["RATIO_INTERES_CUOTA"] = interes_m / (X_all["CUOTA_EST_ENT"] + 1.0)
    grp_B["REM_MESES_ORI_MIN"] = X_all["PLAZO_MIN_ORI_MESES"] - X_all["MESES_VIG_CREORI_MIN"]
    grp_B["SALDO_POR_CREDITO_ENT"] = X_all["SALDO_VIGENTE"] / X_all["NRO_CREDITOS_ACTUAL_ENT"].clip(lower=1.0)
    grp_B["RATIO_CRED_ACT_DESEM60M"] = X_all["NRO_CREDITOS_ACTUAL_ENT"] / (X_all["NRO_DESEMBOLSOS_ENT_ULT60M"] + 0.1)
    grp_B["AVANCE_X_FREQ_DESEM"] = X_all["AVANCE_MONTO_CLIP"] * X_all["FREQ_DESEM_ENT_60M"]
    grp_B["CUO_PAG_X_FREQ_DESEM"] = X_all["CUO_PAG_ENTRE_PLAZO_IMPL"] * X_all["FREQ_DESEM_ENT_60M"]
    grp_B["SALDO_ENTRE_PROM_INC"] = X_all["SALDO_VIGENTE"] / X_all["PROM_INC_RCC_ULT60M"].clip(lower=1.0)

    ant = both["ANTIGUEDAD_PRIMER_DESEM_ENT"]
    ant31_raw = np.round(ant * 31)
    is_frac = np.abs(ant - np.round(ant)) > 1e-5
    grp_B["ANTIGUEDAD_ENT_BASE31"] = (ant31_raw + np.where((is_30 == 1) & is_frac, 1, 0) - 31 * c_idx) / 31.0
    df_B = pd.DataFrame(grp_B, index=X_all.index)

    # Bloque C: Nuevos rezagos D1 (c-1 -> c) estrictamente estables
    lag_vars = [
        "INGRESO",
        "PROM_INC_RCC_ULT60M",
        "AVANCE_CUO_TOT",
        "SALDO_CONVENIO_PROM_RCC_ULT12M",
        "SALDO_CMAC_ENTRE_SALDOTOT",
        "NROENT_TOT_RCC",
        "NROENT_USO_TARJ_RCC",
        "PEOR_ATRASO_RCC",
        "NRO_MESES_ACTIVO_ENT_ULT60M",
        "NRO_CREDITOS_ACTUAL_ENT",
        "NRO_DESEMBOLSOS_ENT_ULT60M",
        "TASA_MAXIMA_ACTUAL_ENT",
    ]
    lag_src = pd.concat([X_all[["cid", "_c"] + lag_vars], df_A[["SALDO_MEAN_ENT_6M"]]], axis=1)
    s = lag_src.sort_values(["cid", "_c"])
    prev_c = s.groupby("cid")["_c"].shift(1)
    is_consec = (s["_c"] - prev_c) == 1

    d1 = {}
    for v in lag_vars + ["SALDO_MEAN_ENT_6M"]:
        pv = np.where(is_consec, s.groupby("cid")[v].shift(1), np.nan)
        d1[f"D1_{v}"] = s[v].values - pv
        if v in ("INGRESO", "PROM_INC_RCC_ULT60M", "SALDO_MEAN_ENT_6M"):
            d1[f"R1_{v}"] = (s[v].values + 10.0) / (pv + 10.0)

    d1["ABS_D1_INGRESO"] = np.abs(d1["D1_INGRESO"])
    d1["ABS_D1_PROM_INC"] = np.abs(d1["D1_PROM_INC_RCC_ULT60M"])
    d1["IS_INGRESO_CHG"] = np.where(np.isnan(d1["D1_INGRESO"]), np.nan, (d1["D1_INGRESO"] != 0).astype(float))
    d1["IS_PROM_INC_CHG"] = np.where(
        np.isnan(d1["D1_PROM_INC_RCC_ULT60M"]), np.nan, (d1["D1_PROM_INC_RCC_ULT60M"] != 0).astype(float)
    )
    df_C = pd.DataFrame(d1, index=s.index).loc[X_all.index]

    X_v9 = pd.concat([X_all, df_A, df_B, df_C], axis=1)
    new_cols = list(df_A.columns) + list(df_B.columns) + list(df_C.columns)
    fcols = base_cols + new_cols

    for col in fcols:
        if col not in ccols:
            arr = X_v9[col].to_numpy(dtype=np.float64, copy=True)
            arr[~np.isfinite(arr)] = np.nan
            X_v9[col] = arr.astype(np.float32)

    return X_v9, fcols, ccols, new_cols


def coerce_raw_types(df: pd.DataFrame) -> pd.DataFrame:
    """Asegura tipos limpios en un CSV nuevo (tolera comillas, espacios, nulos en INGRESO, etc.)."""
    out = normalize_dataframe_columns(df)
    cat_set = set(CAT_COLS) | {"ID_REGISTRO", "FECHA"}
    for col in REQUIRED_RAW_COLS:
        if col in out.columns:
            if col in cat_set:
                out[col] = out[col].astype(str).replace({"nan": np.nan, "None": np.nan, "": np.nan})
                if col == "ID_REGISTRO":
                    out[col] = out[col].astype(str).str.strip()
                elif col == "FECHA":
                    out[col] = out[col].astype(str).str.strip()
            else:
                out[col] = pd.to_numeric(out[col], errors="coerce")
    if "TARGET" in out.columns:
        out["TARGET"] = pd.to_numeric(out["TARGET"], errors="coerce")
    return out


def validate_required_columns(df: pd.DataFrame) -> list[str]:
    """Devuelve lista de columnas faltantes respecto al esquema de 49 columnas."""
    norm = normalize_dataframe_columns(df)
    return [c for c in REQUIRED_RAW_COLS if c not in norm.columns]


def _prep_lgb_frame(df: pd.DataFrame, fcols: list[str], ccols: list[str], cat_levels: dict[str, list[str]]) -> pd.DataFrame:
    X = df[fcols].copy()
    for c in ccols:
        vals = X[c].astype(str).replace({"nan": "__NA__", "None": "__NA__"})
        X[c] = pd.Categorical(vals, categories=cat_levels[c])
    return X


def _prep_cb_frame(df: pd.DataFrame, fcols: list[str], ccols: list[str]) -> pd.DataFrame:
    X = df[fcols].copy()
    for c in ccols:
        X[c] = X[c].fillna("__NA__").astype(str)
    return X


def _fit_v1_model(train_raw: pd.DataFrame) -> tuple[ColumnTransformer, HistGradientBoostingClassifier]:
    fcols = [c for c in V1_FEATURE_COLS if c in train_raw.columns]
    ccols = [c for c in CAT_COLS if c in fcols]
    ncols = [c for c in fcols if c not in ccols]
    pre = ColumnTransformer(
        [
            (
                "cat",
                OrdinalEncoder(
                    handle_unknown="use_encoded_value",
                    unknown_value=-1,
                    encoded_missing_value=-2,
                ),
                ccols,
            ),
            ("num", "passthrough", ncols),
        ]
    )
    X_tr = pre.fit_transform(train_raw[fcols])
    clf = HistGradientBoostingClassifier(
        max_iter=176,
        learning_rate=0.05,
        max_leaf_nodes=63,
        min_samples_leaf=50,
        categorical_features=list(range(len(ccols))),
        early_stopping=False,
        random_state=42,
    )
    clf.fit(X_tr, train_raw["TARGET"].to_numpy(dtype=int))
    return pre, clf


def _fit_spline_lr(X_tr: pd.DataFrame, y_tr: np.ndarray, w_tr: np.ndarray, fcols: list[str], ccols: list[str]):
    num_cols = [c for c in fcols if c not in ccols]
    pre = ColumnTransformer(
        [
            (
                "num",
                make_pipeline(
                    SimpleImputer(strategy="median"),
                    QuantileTransformer(n_quantiles=200, output_distribution="uniform", random_state=42),
                    SplineTransformer(n_knots=6, degree=3, include_bias=False),
                ),
                num_cols,
            ),
            (
                "cat",
                make_pipeline(
                    SimpleImputer(strategy="constant", fill_value="__NA__"),
                    OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                ),
                ccols,
            ),
        ]
    )
    Z_tr = pre.fit_transform(X_tr[fcols])
    clf = LogisticRegression(C=0.05, max_iter=300, solver="lbfgs")
    clf.fit(Z_tr, y_tr, sample_weight=w_tr)
    return pre, clf


def train_and_export_artifacts(
    train_path: str,
    test_path: str,
    v9_csv_path: str,
    out_dir: str,
) -> dict[str, Any]:
    """Entrena el motor CPU v9 + baseline v1 + validación real ago-25 y exporta artefacto y JSON en models/ (muestras de demo en output/mvp/, ignoradas por git)."""
    t0 = time.time()
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(SAMPLES_DIR, exist_ok=True)

    print("1/5 Cargando entrenamiento.csv, prueba.csv y envio_v9...", flush=True)
    train_raw = load_csv_normalized(train_path)
    test_raw = load_csv_normalized(test_path)
    sub_v9 = pd.read_csv(v9_csv_path, encoding="utf-8")
    assert len(sub_v9) == len(test_raw) and (sub_v9["ID_REGISTRO"].values == test_raw["ID_REGISTRO"].values).all(), (
        "envio_v9 no coincide con prueba.csv"
    )

    both = pd.concat([train_raw, test_raw], ignore_index=True)
    both["cid"] = assign_client_ids(both)
    X_all, fcols, ccols, _ = build_features_v9_dynamic(both)

    tr_len = len(train_raw)
    tr_df = X_all.iloc[:tr_len].reset_index(drop=True)
    te_df = X_all.iloc[tr_len:].reset_index(drop=True)
    te_df["ANTIGUEDAD_SF"] = test_raw["ANTIGUEDAD_SF"].values

    y = train_raw["TARGET"].to_numpy(dtype=int)
    c_arr = tr_df["_c"].to_numpy(dtype=int)
    cids = tr_df["cid"].to_numpy()
    w_full = get_balanced_corte_weights(y, c_arr)

    # Niveles categóricos fijos para LightGBM (incluye __NA__)
    cat_levels: dict[str, list[str]] = {}
    for c in ccols:
        vals = sorted(set(tr_df[c].astype(str).replace({"nan": "__NA__", "None": "__NA__"}).unique().tolist()) | {"__NA__"})
        cat_levels[c] = vals

    X_tr_lgb = _prep_lgb_frame(tr_df, fcols, ccols, cat_levels)
    X_te_lgb = _prep_lgb_frame(te_df, fcols, ccols, cat_levels)

    # ------------------------------------------------------------------
    # 2/5 Validación real sin fuga sobre ago-25 (GroupKFold 5 pliegues)
    #     para curva Lift real con TARGET y Sesgos.tasa_real
    # ------------------------------------------------------------------
    print("2/5 Calculando validación sin fuga en ago-25 (Lift real y tasa_real de sesgos)...", flush=True)
    va_ago = np.flatnonzero(c_arr == 3)
    y_ago = y[va_ago]
    oof_v9_ago = np.zeros(len(va_ago), dtype=np.float64)
    oof_v1_ago = np.zeros(len(va_ago), dtype=np.float64)

    for fold_i, (_, te_pos) in enumerate(GroupKFold(5).split(va_ago, groups=cids[va_ago])):
        tf = time.time()
        vc = cids[va_ago[te_pos]]
        tr_idx = np.flatnonzero(np.isin(c_arr, [0, 1, 2]) & ~np.isin(cids, vc))
        va_idx = va_ago[te_pos]
        w_tr = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])

        # Baseline v1 en el mismo fold sin fuga
        pre_v1_f, clf_v1_f = _fit_v1_model(train_raw.iloc[tr_idx])
        oof_v1_ago[te_pos] = clf_v1_f.predict_proba(pre_v1_f.transform(train_raw.iloc[va_idx][V1_FEATURE_COLS]))[:, 1]

        # Ensamble rápido v9 (LGBM base + LGBM ET) en log-odds
        m_a = lgb.LGBMClassifier(
            n_estimators=400,
            learning_rate=0.03,
            num_leaves=63,
            min_child_samples=150,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.65,
            reg_alpha=2.0,
            reg_lambda=12.0,
            n_jobs=-1,
            random_state=42 + fold_i,
            verbose=-1,
        )
        m_a.fit(X_tr_lgb.iloc[tr_idx], y[tr_idx], sample_weight=w_tr)
        pa = m_a.predict_proba(X_tr_lgb.iloc[va_idx])[:, 1]

        m_b = lgb.LGBMClassifier(
            n_estimators=450,
            learning_rate=0.03,
            num_leaves=63,
            min_child_samples=150,
            extra_trees=True,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.65,
            reg_alpha=2.0,
            reg_lambda=12.0,
            n_jobs=-1,
            random_state=142 + fold_i,
            verbose=-1,
        )
        m_b.fit(X_tr_lgb.iloc[tr_idx], y[tr_idx], sample_weight=w_tr)
        pb = m_b.predict_proba(X_tr_lgb.iloc[va_idx])[:, 1]

        oof_v9_ago[te_pos] = expit(0.5 * to_logit(pa) + 0.5 * to_logit(pb))
        print(f"    Fold {fold_i + 1}/5 completado en {time.time() - tf:.1f}s", flush=True)

    auc_oof_v9 = float(roc_auc_score(y_ago, oof_v9_ago))
    auc_oof_v1 = float(roc_auc_score(y_ago, oof_v1_ago))
    print(f"    Validación ago-25 GroupKFold5 -> AUC v9_cpu={auc_oof_v9:.5f} | AUC v1={auc_oof_v1:.5f}", flush=True)

    # Curva de Lift REAL con TARGET en ago-25
    ord_v9_ago = np.argsort(-oof_v9_ago)
    ord_v1_ago = np.argsort(-oof_v1_ago)
    base_rate_ago = float(y_ago.mean())
    lift_val = []
    for k in LIFT_CAPACITIES:
        k_eff = min(k, len(y_ago))
        lift_val.append(
            {
                "capacidad": int(k),
                "v9": int(y_ago[ord_v9_ago[:k_eff]].sum()),
                "v1": int(y_ago[ord_v1_ago[:k_eff]].sum()),
                "aleatorio": round(float(k_eff * base_rate_ago), 1),
            }
        )

    # Tasas reales por GENERO y EDAD en ago-25
    ago_raw = train_raw.iloc[va_ago].reset_index(drop=True)
    tasa_real_genero: dict[str, float] = {}
    for g_lbl, grp in ago_raw.groupby("GENERO", dropna=False):
        if str(g_lbl) in ("F", "M"):
            tasa_real_genero[str(g_lbl)] = round(float(grp["TARGET"].mean()), 4)

    edad_cat_ago = pd.cut(ago_raw["EDAD"], bins=EDAD_BINS, labels=EDAD_LABELS)
    tasa_real_edad: dict[str, float] = {}
    for e_lbl, grp in ago_raw.groupby(edad_cat_ago, observed=False):
        tasa_real_edad[str(e_lbl)] = round(float(grp["TARGET"].mean()), 4) if len(grp) > 0 else 0.0

    # Estadísticas históricas de entrenamiento para detección de drift
    cortes_tasa_train = {
        str(f): round(float(g["TARGET"].mean()), 4) for f, g in train_raw.groupby("FECHA")
    }
    ant_sf_train_sample = train_raw["ANTIGUEDAD_SF"].dropna().to_numpy(dtype=np.float32)

    validacion_ago25 = {
        "corte_validacion": "2025-08-31",
        "n_validacion": int(len(y_ago)),
        "tasa_target_ago": round(base_rate_ago, 4),
        "auc_v9_cpu_oof": round(auc_oof_v9, 5),
        "auc_v1_oof": round(auc_oof_v1, 5),
        "lift": lift_val,
        "tasa_real_genero": tasa_real_genero,
        "tasa_real_edad": tasa_real_edad,
        "cortes_tasa_train": cortes_tasa_train,
    }
    with open(os.path.join(out_dir, "validacion_ago25.json"), "w", encoding="utf-8") as f:
        json.dump(validacion_ago25, f, ensure_ascii=False, indent=2)

    # ------------------------------------------------------------------
    # 3/5 Entrenamiento final en CPU sobre 100% entrenamiento.csv
    # ------------------------------------------------------------------
    print("3/5 Entrenando ensamble CPU v9 (4 familias) + baseline v1 sobre 100% entrenamiento.csv...", flush=True)
    tm = time.time()
    pre_v1, clf_v1 = _fit_v1_model(train_raw)
    p_v1_test = clf_v1.predict_proba(pre_v1.transform(test_raw[V1_FEATURE_COLS]))[:, 1]
    print(f"    [v1 HistGB] {time.time() - tm:.1f}s", flush=True)

    tm = time.time()
    lgb_base_models = []
    for seed in (42, 102):
        m = lgb.LGBMClassifier(
            n_estimators=480,
            learning_rate=0.025,
            num_leaves=63,
            min_child_samples=150,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.65,
            reg_alpha=2.0,
            reg_lambda=12.0,
            n_jobs=-1,
            random_state=seed,
            verbose=-1,
        )
        m.fit(X_tr_lgb, y, sample_weight=w_full)
        lgb_base_models.append(m)
    print(f"    [LGBM base x2] {time.time() - tm:.1f}s", flush=True)

    tm = time.time()
    lgb_et_models = []
    for seed in (42, 102):
        m = lgb.LGBMClassifier(
            n_estimators=580,
            learning_rate=0.025,
            num_leaves=63,
            min_child_samples=150,
            extra_trees=True,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.65,
            reg_alpha=2.0,
            reg_lambda=12.0,
            n_jobs=-1,
            random_state=seed,
            verbose=-1,
        )
        m.fit(X_tr_lgb, y, sample_weight=w_full)
        lgb_et_models.append(m)
    print(f"    [LGBM ExtraTrees x2] {time.time() - tm:.1f}s", flush=True)

    tm = time.time()
    X_tr_cb = _prep_cb_frame(tr_df, fcols, ccols)
    X_te_cb = _prep_cb_frame(te_df, fcols, ccols)
    cat_idx = [fcols.index(c) for c in ccols]
    cb_model = CatBoostClassifier(
        iterations=750,
        learning_rate=0.045,
        depth=6,
        l2_leaf_reg=10.0,
        loss_function="Logloss",
        random_seed=42,
        thread_count=-1,
        verbose=False,
    )
    cb_model.fit(Pool(X_tr_cb, y, cat_features=cat_idx, weight=w_full))
    print(f"    [CatBoost CPU d6] {time.time() - tm:.1f}s", flush=True)

    tm = time.time()
    spline_pre, spline_clf = _fit_spline_lr(tr_df, y, w_full, fcols, ccols)
    print(f"    [Spline Logistic] {time.time() - tm:.1f}s", flush=True)

    # Sanity check vs envio_v9_auc0.7370.csv
    p_lgb_base = np.mean([m.predict_proba(X_te_lgb)[:, 1] for m in lgb_base_models], axis=0)
    p_lgb_et = np.mean([m.predict_proba(X_te_lgb)[:, 1] for m in lgb_et_models], axis=0)
    p_cb = cb_model.predict_proba(Pool(X_te_cb, cat_features=cat_idx))[:, 1]
    p_sp = spline_clf.predict_proba(spline_pre.transform(te_df[fcols]))[:, 1]

    p_v9_cpu_test = expit(
        CPU_ENSEMBLE_WEIGHTS["lgb_base"] * to_logit(p_lgb_base)
        + CPU_ENSEMBLE_WEIGHTS["lgb_et"] * to_logit(p_lgb_et)
        + CPU_ENSEMBLE_WEIGHTS["cb_cpu"] * to_logit(p_cb)
        + CPU_ENSEMBLE_WEIGHTS["spline_lr"] * to_logit(p_sp)
    )
    p_v9_official = sub_v9["PROBABILIDAD"].to_numpy(dtype=np.float64)
    sp_corr = float(pd.Series(p_v9_cpu_test).corr(pd.Series(p_v9_official), method="spearman"))
    mae_prob = float(np.mean(np.abs(p_v9_cpu_test - p_v9_official)))
    print(f"    Sanity check CPU vs envio_v9 oficial -> Spearman={sp_corr:.5f} | MAE={mae_prob:.5f}", flush=True)

    # ------------------------------------------------------------------
    # 4/5 Guardar historial de panel mínimo (ago-25 y sep-25) para D1 en lotes nuevos
    # ------------------------------------------------------------------
    print("4/5 Serializando motor_v9_cpu.joblib y preparando muestras de demo...", flush=True)
    panel_ago = train_raw[train_raw["FECHA"] == "2025-08-31"][REQUIRED_RAW_COLS].copy()
    panel_sep = test_raw[REQUIRED_RAW_COLS].copy()
    panel_history = pd.concat([panel_ago, panel_sep], ignore_index=True)

    artifact = {
        "fcols": fcols,
        "ccols": ccols,
        "cat_levels": cat_levels,
        "cat_idx": cat_idx,
        "weights": CPU_ENSEMBLE_WEIGHTS,
        "lgb_base_models": lgb_base_models,
        "lgb_et_models": lgb_et_models,
        "cb_model": cb_model,
        "spline_pre": spline_pre,
        "spline_clf": spline_clf,
        "pre_v1": pre_v1,
        "clf_v1": clf_v1,
        "p_v1_prueba": p_v1_test.astype(np.float32),
        "validacion_ago25": validacion_ago25,
        "panel_history": panel_history,
        "ant_sf_train_ref": ant_sf_train_sample[::5],  # submuestra ligera para KS rápido
        "spearman_vs_official": round(sp_corr, 5),
    }
    artifact_path = os.path.join(out_dir, "motor_v9_cpu.joblib")
    joblib.dump(artifact, artifact_path, compress=3)

    # ------------------------------------------------------------------
    # 5/5 Exportar muestras de demo (50 clientes reales + CSV inválido 422)
    # ------------------------------------------------------------------
    is_ing_chg = te_df["IS_INGRESO_CHG"].fillna(0) == 1.0
    m_alert = test_raw[is_ing_chg].head(10)
    m_neg = test_raw[test_raw["AVANCE_MONTO_MAX"] < 0].head(5)
    m_cens = test_raw[test_raw["ANTIGUEDAD_SF"] >= 230].head(15)
    used = set(m_alert.index) | set(m_neg.index) | set(m_cens.index)
    rem = test_raw.drop(index=list(used)).sample(n=50 - len(used), random_state=42)
    muestra_50 = pd.concat([m_alert, m_neg, m_cens, rem]).copy()
    # Restaurar nombre original con tilde ANTIGÜEDAD_SF igual que prueba.csv
    muestra_50_export = muestra_50.rename(columns={"ANTIGUEDAD_SF": "ANTIGÜEDAD_SF"})
    muestra_50_path = os.path.join(SAMPLES_DIR, "muestra_mensual_50.csv")
    muestra_50_export.to_csv(muestra_50_path, index=False, encoding="utf-8-sig")

    muestra_bad_path = os.path.join(SAMPLES_DIR, "muestra_invalida_422.csv")
    muestra_50_export.drop(columns=["INGRESO", "EDAD"]).head(10).to_csv(
        muestra_bad_path, index=False, encoding="utf-8-sig"
    )

    elapsed = time.time() - t0
    size_mb = os.path.getsize(artifact_path) / (1024 * 1024)
    print(f"\n[OK] Motor v9 CPU exportado en {elapsed:.1f}s ({size_mb:.1f} MB):", flush=True)
    print(f"  - {artifact_path}")
    print(f"  - {os.path.join(out_dir, 'validacion_ago25.json')}")
    print(f"  - {muestra_50_path} (50 filas reales, esquema 49 cols)")
    print(f"  - {muestra_bad_path} (prueba de error 422)")
    return validacion_ago25


# ==============================================================================
# Funciones de inferencia, SHAP real, clasificación de motivo y contraoferta
# (consumidas en tiempo real por src/api_mvp.py)
# ==============================================================================


def score_dataframe(
    df_raw_in: pd.DataFrame,
    artifact: dict[str, Any],
    official_probs: np.ndarray | None = None,
    official_v1: np.ndarray | None = None,
    progress_cb=None,
) -> tuple[pd.DataFrame, pd.DataFrame, np.ndarray, np.ndarray]:
    """
    Construye las 171 variables v9 emparejando contra panel_history (si existe corte previo c-1)
    y puntúa con el ensamble CPU v9 + baseline v1.
    Devuelve: (df_raw_norm, X_v9_target, p_v9, p_v1)
    """
    if progress_cb:
        progress_cb(0.15)

    df_raw = coerce_raw_types(df_raw_in).reset_index(drop=True)
    c_target = map_corte_index(df_raw["FECHA"])
    min_c = int(c_target.min())

    # Tomar solo cortes estrictamente anteriores del panel_history (para D1 sin fuga ni duplicados)
    hist_all: pd.DataFrame = artifact["panel_history"]
    hist_c = map_corte_index(hist_all["FECHA"])
    hist_prev = hist_all[hist_c == (min_c - 1)].copy()

    if len(hist_prev) > 0:
        hist_cols = [c for c in REQUIRED_RAW_COLS if c in hist_prev.columns]
        both = pd.concat([hist_prev[hist_cols], df_raw[hist_cols]], ignore_index=True)
        offset = len(hist_prev)
    else:
        both = df_raw[REQUIRED_RAW_COLS].copy()
        offset = 0

    if progress_cb:
        progress_cb(0.35)

    both["cid"] = assign_client_ids(both)
    X_all, _, _, _ = build_features_v9_dynamic(both)
    X_target = X_all.iloc[offset:].reset_index(drop=True)
    X_target["ANTIGUEDAD_SF"] = df_raw["ANTIGUEDAD_SF"].values

    if progress_cb:
        progress_cb(0.55)

    fcols = artifact["fcols"]
    ccols = artifact["ccols"]
    cat_levels = artifact["cat_levels"]
    cat_idx = artifact["cat_idx"]
    w = artifact["weights"]

    if official_probs is not None and len(official_probs) == len(df_raw):
        p_v9 = np.asarray(official_probs, dtype=np.float64)
    else:
        X_lgb = _prep_lgb_frame(X_target, fcols, ccols, cat_levels)
        p_lgb_base = np.mean([m.predict_proba(X_lgb)[:, 1] for m in artifact["lgb_base_models"]], axis=0)
        if progress_cb:
            progress_cb(0.70)
        p_lgb_et = np.mean([m.predict_proba(X_lgb)[:, 1] for m in artifact["lgb_et_models"]], axis=0)
        if progress_cb:
            progress_cb(0.82)
        X_cb = _prep_cb_frame(X_target, fcols, ccols)
        p_cb = artifact["cb_model"].predict_proba(Pool(X_cb, cat_features=cat_idx))[:, 1]
        p_sp = artifact["spline_clf"].predict_proba(artifact["spline_pre"].transform(X_target[fcols]))[:, 1]

        p_v9 = expit(
            w["lgb_base"] * to_logit(p_lgb_base)
            + w["lgb_et"] * to_logit(p_lgb_et)
            + w["cb_cpu"] * to_logit(p_cb)
            + w["spline_lr"] * to_logit(p_sp)
        )

    if official_v1 is not None and len(official_v1) == len(df_raw):
        p_v1 = np.asarray(official_v1, dtype=np.float64)
    else:
        p_v1 = artifact["clf_v1"].predict_proba(artifact["pre_v1"].transform(df_raw[V1_FEATURE_COLS]))[:, 1]

    p_v9 = np.clip(np.nan_to_num(p_v9, nan=0.18), 0.0, 1.0)
    p_v1 = np.clip(np.nan_to_num(p_v1, nan=0.18), 0.0, 1.0)

    if progress_cb:
        progress_cb(0.95)

    return df_raw, X_target, p_v9, p_v1


def classify_business_fields(df_raw: pd.DataFrame, X_v9: pd.DataFrame, p_v9: np.ndarray) -> pd.DataFrame:
    """
    Calcula nivel, alerta_roja, motivo (4 valores exactos del contrato) y parámetros de contraoferta
    (todas las tasas como fracción TEA 0..1 y montos en soles).
    """
    n = len(df_raw)
    is_alerta = (X_v9["IS_INGRESO_CHG"].fillna(0).to_numpy() == 1.0)

    nivel = np.where(
        is_alerta | (p_v9 >= 0.45),
        "CRITICO",
        np.where(p_v9 >= 0.28, "ALTO", np.where(p_v9 >= 0.16, "MEDIO", "BAJO")),
    )

    # Exactamente los 4 motivos del contrato ACUERDOS_FRONT_API.md:
    # 'RETENCION_URGENTE' | 'COMPRA_DEUDA_EXTERNA' | 'CONSOLIDACION_TARJETA' | 'RENOVACION'
    motivo = np.full(n, "RENOVACION", dtype=object)

    sow_pct = df_raw["SOW_ENT"].fillna(100.0).to_numpy()
    tasa_pct = df_raw["TASA_MAXIMA_ACTUAL_ENT"].fillna(30.0).to_numpy()
    saldo_otras = X_v9["SALDO_OTRAS_RCC"].fillna(0.0).to_numpy()
    calif = df_raw["PEOR_CALIFICACION_RCC_ULT12M"].fillna("").astype(str).to_numpy()
    mtouso_tarj = df_raw["MTOUSO_TARJETA_RCC"].fillna(0.0).to_numpy()
    nro_tarj = df_raw["NROENT_USO_TARJ_RCC"].fillna(0.0).to_numpy()

    mask_fuga = (calif == "0.NORMAL") & (sow_pct <= 65.0) & ((tasa_pct >= 28.0) | (saldo_otras >= 5000.0))
    motivo[mask_fuga] = "COMPRA_DEUDA_EXTERNA"

    mask_tarj = (mtouso_tarj >= 2000.0) & (nro_tarj >= 1.0)
    motivo[mask_tarj] = "CONSOLIDACION_TARJETA"

    mask_urg = is_alerta | (p_v9 >= 0.50)
    motivo[mask_urg] = "RETENCION_URGENTE"

    # Ticket estimado en soles (múltiplos de S/ 100)
    ticket_base = (
        df_raw["TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL"]
        .fillna(df_raw["SALDO_VIGENTE"])
        .fillna(5000.0)
        .clip(lower=1500.0, upper=80000.0)
        .to_numpy()
    )
    cap_ing = (df_raw["INGRESO"].fillna(2500.0).clip(lower=800.0).to_numpy() * 10.0).clip(max=100000.0)
    ticket_est = np.round(np.minimum(np.maximum(ticket_base, mtouso_tarj * 0.8), cap_ing) / 100.0) * 100.0
    ticket_est = np.clip(ticket_est, 1500.0, 100000.0)

    # Tasas en fracción TEA (asegurando tasa_min < tasa_rentable_min < tasa_max para el What-If)
    tasa_act_frac = np.clip(np.where(tasa_pct > 1.0, tasa_pct / 100.0, 0.30), 0.12, 0.80)
    tasa_rent_min = np.round(np.maximum(0.14, np.minimum(tasa_act_frac * 0.72, tasa_act_frac - 0.03)), 4)
    tasa_min = np.round(np.maximum(0.10, tasa_rent_min - 0.04), 4)
    tasa_max = np.round(np.maximum(tasa_act_frac, tasa_rent_min + 0.08), 4)

    plazo_raw = (
        df_raw["PLAZO_PROM_MESES_ENT"]
        .fillna(df_raw["MESES_PENDIENTES_MAX"])
        .fillna(24.0)
        .clip(lower=6.0, upper=60.0)
        .to_numpy()
    )
    plazo_meses = np.round(plazo_raw).astype(int)

    return pd.DataFrame(
        {
            "nivel": nivel,
            "alerta_roja": is_alerta,
            "motivo": motivo,
            "ticket_estimado": ticket_est,
            "tasa_actual_frac": np.round(tasa_act_frac, 4),
            "tasa_min": tasa_min,
            "tasa_max": tasa_max,
            "tasa_rentable_min": tasa_rent_min,
            "plazo_meses": plazo_meses,
        }
    )


# Agrupación semántica de las 171 features v9 -> conceptos de negocio para SHAP real
SHAP_GROUPS: list[tuple[str, tuple[str, ...]]] = [
    ("cambio_ingreso", ("IS_INGRESO_CHG", "D1_INGRESO", "ABS_D1_INGRESO", "R1_INGRESO")),
    (
        "multi_entidad_consumo",
        (
            "NROENT_DIR_CONSUMO_RCC_3M",
            "D1_NROENT_DIR_CONSUMO_RCC_3M",
            "NROENT_TOT_RCC",
            "D1_NROENT_TOT_RCC",
            "NROENT_OTRAS_RCC",
            "RATIO_ENT_CONSUMO_TOT",
            "NROENT_ENTRE_SOW",
            "NROENT_X_STACK_INC",
            "TASA_ACT_X_NROENT",
        ),
    ),
    (
        "uso_tarjetas",
        (
            "MTOUSO_TARJETA_RCC",
            "D1_MTOUSO_TARJETA_RCC",
            "R1_MTOUSO_TARJETA",
            "NROENT_USO_TARJ_RCC",
            "D1_NROENT_USO_TARJ_RCC",
            "TARJETA_INGRESO",
            "TARJETA_POR_ENT_TARJ",
            "SHARE_TARJETA_RCC",
            "D1_SHARE_TARJETA_RCC",
            "TARJ_ENTRE_PROM_INC",
            "RATIO_ENT_TARJ_TOT",
            "DIFF_ENT_CONSUMO_TARJ",
        ),
    ),
    (
        "sow_y_deuda_externa",
        (
            "SOW_ENT",
            "D1_SOW_ENT",
            "SALDO_OTRAS_RCC",
            "D1_SALDO_OTRAS_RCC",
            "DEUDA_OTRAS_INGRESO",
            "OTRAS_ENTRE_PROM_INC",
            "SALDO_OTRAS_POR_ENT",
            "TASA_ACT_X_LOG_OTRAS",
            "SALCAP_TOT_RCC",
            "D1_SALCAP_TOT_RCC",
            "R1_SALCAP_TOT_RCC",
            "RATIOSALDO_RCC_3M",
            "D1_RATIOSALDO_RCC_3M",
            "SALDO_CONSUMO_PROM_RCC_ULT3M",
            "D1_SALDO_CONSUMO_PROM_RCC_ULT3M",
        ),
    ),
    (
        "tasa_vigente",
        (
            "TASA_MAXIMA_ACTUAL_ENT",
            "D1_TASA_MAXIMA_ACTUAL_ENT",
            "TASA_MIN_ENT",
            "TASA_MAX_ENT",
            "SPREAD_TASA_ACT_MIN",
            "SPREAD_TASA_MAX_ACT",
            "SPREAD_TASA_MAX_MIN",
            "INTERES_MENSUAL_EST",
            "RATIO_INTERES_CUOTA",
        ),
    ),
    (
        "ciclo_cuotas_renovacion",
        (
            "AVANCE_CUO_TOT",
            "D1_AVANCE_CUO_TOT",
            "AVANCE_MONTO_MAX",
            "AVANCE_MONTO_CLIP",
            "D1_AVANCE_MONTO_CLIP",
            "MESES_PENDIENTES_MAX",
            "NRO_CUO_PAG_MIN",
            "MESES_VIG_CREORI_MIN",
            "PLAZO_TOT_IMPL",
            "CUO_PAG_ENTRE_PLAZO_IMPL",
            "CUO_PAG_ENTRE_PLAZO_PROM",
            "DIFF_AVANCE_CUO_MONTO",
            "REM_MESES_ORI_MIN",
            "AVANCE_X_FREQ_DESEM",
            "CUO_PAG_X_FREQ_DESEM",
        ),
    ),
    (
        "recurrencia_desembolsos",
        (
            "NRO_DESEMBOLSOS_ENT_ULT60M",
            "D1_NRO_DESEMBOLSOS_ENT_ULT60M",
            "FREQ_DESEM_ENT_60M",
            "MESES_POR_DESEM_ENT",
            "NRO_CREDITOS_ACTUAL_ENT",
            "D1_NRO_CREDITOS_ACTUAL_ENT",
            "RATIO_CRED_ACT_DESEM60M",
            "NRO_DESEM_TOT_EST",
            "DIFF_DESEM_TOT_60M",
            "NRO_PRODUCTOS_ENT_ULTTOTAL",
            "RATIO_DESEM_POR_PROD",
        ),
    ),
    (
        "exposicion_cmac",
        (
            "SALDO_CMAC_ENTRE_SALDOTOT",
            "SALDO_CMAC_ENTRE_SALDOTOT_3M",
            "D1_SALDO_CMAC_ENTRE_SALDOTOT",
            "DELTA_CMAC_SHARE_3M",
            "SALDO_CMAC_SOLES",
        ),
    ),
    (
        "calificacion_y_atraso",
        ("PEOR_CALIFICACION_RCC_ULT12M", "PEOR_ATRASO_RCC", "D1_PEOR_ATRASO_RCC"),
    ),
    (
        "dinamica_saldo_entidad",
        (
            "SALDO_VIGENTE",
            "D1_SALDO_VIGENTE",
            "DELTA_SALDO_ENT_1M",
            "RATIO_SALDO_ENT_1M",
            "D1_RATIO_SALDO_ENT_1M",
            "AMORT_MENSUAL_ENT_IMPL",
            "SALDO_MEAN_ENT_6M",
            "RATIO_SALDO_VS_MEAN_6M",
            "ZSCORE_SALDO_6M",
            "SALDO_ENTRE_MONTO_DESEM",
            "SALDO_ENTRE_MONTO_ACT_EST",
        ),
    ),
    (
        "capacidad_pago_ingreso",
        (
            "INGRESO",
            "DEUDA_TOT_INGRESO",
            "DEUDA_ENT_INGRESO",
            "CUOTA_EST_ENT",
            "CUOTA_EST_INGRESO",
            "TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL",
            "TICKET_INGRESO",
            "PROM_INC_RCC_ULT60M",
            "D1_PROM_INC_RCC_ULT60M",
            "IS_PROM_INC_CHG",
            "SALCAP_ENTRE_PROM_INC",
        ),
    ),
    (
        "antiguedad_y_perfil",
        (
            "ANTIGUEDAD_SF_NORM",
            "ANTIGUEDAD_ENT_NORM",
            "ANTIGUEDAD_ENT_BASE31",
            "ANTIGUEDAD_PRIMER_DESEM_ENT",
            "EDAD",
            "EDAD_INGRESO_SF",
            "GENERO",
            "ESTADO_CIVIL",
            "TIPO_VIVIENDA",
            "NIVEL_EDUCATIVO",
        ),
    ),
]


def _format_group_text(group_key: str, raw_row: pd.Series, x_row: pd.Series, signo: int) -> str:
    if group_key == "cambio_ingreso":
        d1 = x_row.get("D1_INGRESO")
        if pd.notna(d1) and float(d1) != 0.0:
            s = "+" if float(d1) > 0 else ""
            return f"Ingreso reportado cambió el último mes ({s}S/ {float(d1):,.0f})"
        return "Estabilidad reciente en ingreso declarado"
    if group_key == "multi_entidad_consumo":
        n_cons = int(raw_row.get("NROENT_DIR_CONSUMO_RCC_3M") or 0)
        n_tot = int(raw_row.get("NROENT_TOT_RCC") or 0)
        if signo > 0:
            return f"Actividad multi-entidad: {n_cons} entidades de consumo ({n_tot} en el sistema)"
        return f"Baja dispersión crediticia ({n_cons} entidad de consumo en RCC)"
    if group_key == "uso_tarjetas":
        mto = float(raw_row.get("MTOUSO_TARJETA_RCC") or 0)
        nt = int(raw_row.get("NROENT_USO_TARJ_RCC") or 0)
        if mto >= 500:
            return f"Uso de tarjetas en el sistema por S/ {mto:,.0f} ({max(nt, 1)} entidad(es))"
        return "Uso acotado de tarjetas de crédito en el sistema"
    if group_key == "sow_y_deuda_externa":
        sow = float(raw_row.get("SOW_ENT") or 0)
        otras = float(x_row.get("SALDO_OTRAS_RCC") or 0)
        if signo > 0:
            return f"Participación del banco de {sow:.1f}% con S/ {otras:,.0f} en otras entidades"
        return f"Alta concentración de deuda en Banco Andino (SOW {sow:.1f}%)"
    if group_key == "tasa_vigente":
        tasa = float(raw_row.get("TASA_MAXIMA_ACTUAL_ENT") or 0)
        if signo > 0:
            return f"Tasa vigente de {tasa:.1f}% TEA sensible a ofertas competitivas"
        return f"Tasa vigente competitiva de {tasa:.1f}% TEA"
    if group_key == "ciclo_cuotas_renovacion":
        av = float(raw_row.get("AVANCE_CUO_TOT") or 0)
        mp = int(raw_row.get("MESES_PENDIENTES_MAX") or 0)
        if signo > 0:
            return f"Avance de cuotas en {av:.1f}% ({mp} meses pendientes): ventana de renovación"
        return f"Crédito en etapa temprana/estable ({av:.1f}% cuotas pagadas, {mp}m pendientes)"
    if group_key == "recurrencia_desembolsos":
        ndes = int(raw_row.get("NRO_DESEMBOLSOS_ENT_ULT60M") or 0)
        if signo > 0:
            return f"Alta recurrencia histórica: {ndes} desembolsos en los últimos 60 meses"
        return f"Baja frecuencia histórica de desembolsos ({ndes} en 60 meses)"
    if group_key == "exposicion_cmac":
        cmac = float(raw_row.get("SALDO_CMAC_ENTRE_SALDOTOT") or 0)
        return f"Exposición del {cmac:.0f}% de su saldo total en Cajas Municipales (CMAC)"
    if group_key == "calificacion_y_atraso":
        cal = str(raw_row.get("PEOR_CALIFICACION_RCC_ULT12M") or "N/D").split(".", 1)[-1]
        cal = cal.capitalize() if cal.isupper() and len(cal) > 4 else cal
        atr = int(raw_row.get("PEOR_ATRASO_RCC") or 0)
        if signo > 0:
            return f"Perfil elegible en RCC ({cal}, {atr} días de peor atraso)"
        return f"Restricción por comportamiento RCC ({cal}, {atr} días de atraso)"
    if group_key == "dinamica_saldo_entidad":
        sal = float(raw_row.get("SALDO_VIGENTE") or 0)
        return f"Evolución del saldo vigente en el banco (S/ {sal:,.0f})"
    if group_key == "capacidad_pago_ingreso":
        ing = raw_row.get("INGRESO")
        if pd.notna(ing):
            return f"Relación deuda/capacidad de pago (ingreso S/ {float(ing):,.0f})"
        return "Relación deuda/capacidad de pago y ticket histórico"
    ant = int(raw_row.get("ANTIGUEDAD_SF") or 0)
    return f"Antigüedad en el sistema financiero ({ant} meses) y perfil del cliente"


def compute_shap_factors_single(
    raw_row: pd.Series,
    x_row: pd.Series,
    artifact: dict[str, Any],
) -> list[dict[str, Any]]:
    """
    Calcula exactamente 4 factores explicativos reales usando SHAP nativo de LightGBM
    (pred_contrib=True) sobre 1 cliente (< 5 ms), con signo (+1/-1) y peso en 0..1.
    """
    fcols = artifact["fcols"]
    ccols = artifact["ccols"]
    cat_levels = artifact["cat_levels"]

    one_df = pd.DataFrame([x_row[fcols].to_dict()])
    X_lgb = _prep_lgb_frame(one_df, fcols, ccols, cat_levels)

    # Promediar contribuciones SHAP exactas de los modelos LightGBM base del ensamble
    shap_vals = np.mean(
        [m.predict(X_lgb, pred_contrib=True)[0, :-1] for m in artifact["lgb_base_models"]],
        axis=0,
    )
    shap_by_col = dict(zip(fcols, shap_vals))

    group_scores: list[tuple[str, float]] = []
    for gkey, cols in SHAP_GROUPS:
        s_val = float(sum(shap_by_col.get(c, 0.0) for c in cols))
        group_scores.append((gkey, s_val))

    # Ordenar por magnitud absoluta descendente y quedarse con exactamente 4 factores
    group_scores.sort(key=lambda kv: abs(kv[1]), reverse=True)
    top4 = group_scores[:4]
    total_abs = sum(abs(v) for _, v in top4) or 1.0

    factores = []
    for gkey, val in top4:
        signo = 1 if val >= 0 else -1
        peso = round(max(0.01, min(1.0, abs(val) / total_abs)), 3)
        factores.append(
            {
                "texto": _format_group_text(gkey, raw_row, x_row, signo),
                "signo": signo,
                "peso": peso,
            }
        )
    # Reordenar estrictamente por peso descendente
    factores.sort(key=lambda d: d["peso"], reverse=True)
    return factores


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", default=os.path.join(REPO_ROOT, "data", "entrenamiento.csv"))
    parser.add_argument("--test", default=os.path.join(REPO_ROOT, "data", "prueba.csv"))
    parser.add_argument("--v9", default=os.path.join(REPO_ROOT, "output", "envio_v9_auc0.7370.csv"))
    parser.add_argument("--out-dir", default=os.path.join(REPO_ROOT, "models"))
    args = parser.parse_args()
    train_and_export_artifacts(args.train, args.test, args.v9, args.out_dir)


if __name__ == "__main__":
    main()
