"""
Ronda v9: Pipeline limpio y reproducible que corrige los errores de v6-v8 y aplica
correctamente las mejoras del README:
  1. Pesos por corte normalizados por masa total (corrige el sobrepeso 1.49x de julio).
  2. Variables 100% estacionarias y libres de fuga (0 TARGET_LAG, 0 censura D2/RACHA):
     - 124 variables base de features.py
     - Medias históricas exactas recuperadas de STDDEV / COEF_VAR (6M, 12M, 24M, TOT)
     - Estructura de amortización/refinanciamiento + ANTIGUEDAD_ENT_BASE31 (corrige drift 30/31d)
     - Rezagos D1 faltantes y estables (destacando D1_INGRESO, D1_PROM_INC_RCC_ULT60M, D1_AVANCE_CUO_TOT)
  3. Diversidad real de 5 familias (9 modelos): LightGBM, LightGBM ExtraTrees, XGBoost CUDA
     (lossguide), CatBoost GPU (d6/d7), CatBoost CPU (Ordered TS), MLP tabular y Logística con Splines.
  4. Doble validación sin fuga (GroupKFold 5 pliegues por cliente):
     - Principal: may-jul -> ago (AUC Temporal + Grupo)
     - Control limpio: may+ago -> jun (cero julio, mes de 30 días como test)
  5. Selección anidada (out-of-fold) de pesos de ensamble (rangos vs log-odds).

Uso:
  python src/entrenar_v9.py --stage all
"""
import argparse
import os
import pickle
import time
import warnings

warnings.filterwarnings("ignore")

import lightgbm as lgb
import numpy as np
import pandas as pd
import xgboost as xgb
from catboost import CatBoostClassifier, Pool
from scipy.optimize import minimize
from scipy.special import expit, logit
from scipy.stats import ks_2samp, rankdata
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, QuantileTransformer, SplineTransformer

from features import (
    CORTE_MAP,
    IS_30DAY,
    assign_client_ids,
    build_features,
    load_csv_normalized,
    verify_submission,
)

SEEDS_5 = [42, 102, 202, 302, 402]
SEEDS_3 = [42, 102, 202]


def to_rank(p: np.ndarray) -> np.ndarray:
    return rankdata(p, method="average") / (len(p) + 1.0)


def to_logit(p: np.ndarray) -> np.ndarray:
    return logit(np.clip(p, 1e-5, 1.0 - 1e-5))


def get_balanced_corte_weights(y_sub: np.ndarray, c_sub: np.ndarray) -> np.ndarray:
    """
    Iguala tanto la prevalencia efectiva P(Y=1|c) como la masa total sum(w|c) por corte,
    corrigiendo el bug de get_corte_weights original que daba 1.49x de masa total a julio.
    """
    p_glob = float(np.mean(y_sub))
    w = np.ones(len(y_sub), dtype=np.float64)
    for m_id in np.unique(c_sub):
        mask = c_sub == m_id
        p_c = float(np.mean(y_sub[mask]))
        w[mask & (y_sub == 1)] = p_glob / p_c
        w[mask & (y_sub == 0)] = (1.0 - p_glob) / (1.0 - p_c)
    return w


def build_features_v9(both: pd.DataFrame) -> tuple[pd.DataFrame, list[str], list[str]]:
    X_all, base_cols, ccols = build_features(both, include_panel_lags=True)
    c_idx = X_all["FECHA"].map(CORTE_MAP).astype(int)
    is_30 = X_all["FECHA"].map(IS_30DAY).astype(int)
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

    # Bloque C: Nuevos rezagos D1 (c-1 -> c) estrictamente estables (sin D1_CUOTA por drift 30/31d)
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

    # Reemplazar infinitos y castear float32
    for col in fcols:
        if col not in ccols:
            arr = X_v9[col].to_numpy(dtype=np.float64, copy=True)
            arr[~np.isfinite(arr)] = np.nan
            X_v9[col] = arr.astype(np.float32)

    return X_v9, fcols, ccols, new_cols


def prepare_or_load(args, cache_dir: str):
    pkl_path = os.path.join(cache_dir, "prepared_v9.pkl")
    if os.path.exists(pkl_path):
        with open(pkl_path, "rb") as f:
            return pickle.load(f)

    t0 = time.time()
    print("Construyendo variables limpias v9 y verificando drift KS hacia prueba.csv...", flush=True)
    train = load_csv_normalized(args.train)
    test = load_csv_normalized(args.test)
    template = pd.read_csv(args.template, encoding="utf-8")

    both = pd.concat([train, test], ignore_index=True)
    both["cid"] = assign_client_ids(both)
    X_all, fcols, ccols, new_cols = build_features_v9(both)

    tr_len = len(train)
    tr_df = X_all.iloc[:tr_len].reset_index(drop=True)
    te_df = X_all.iloc[tr_len:].reset_index(drop=True)

    # Auditar KS de las variables nuevas (ago vs sep)
    ago_mask = tr_df["_c"].to_numpy() == 3
    max_ks, max_col = 0.0, ""
    for col in new_cols:
        a = tr_df.loc[ago_mask, col].dropna()
        b = te_df[col].dropna()
        if len(a) > 0 and len(b) > 0:
            ks = ks_2samp(a, b).statistic
            if ks > max_ks:
                max_ks, max_col = ks, col
    print(f"  Total variables v9: {len(fcols)} ({len(new_cols)} nuevas) | Max KS nuevas (ago vs sep): {max_ks:.4f} ({max_col})", flush=True)

    y = train["TARGET"].to_numpy().astype(int)
    c_arr = tr_df["_c"].to_numpy()
    cids = tr_df["cid"].to_numpy()

    def build_folds(tr_cuts, va_cut):
        va_idx = np.flatnonzero(c_arr == va_cut)
        folds = []
        for _, te_pos in GroupKFold(5).split(va_idx, groups=cids[va_idx]):
            vc = cids[va_idx[te_pos]]
            tr_idx = np.flatnonzero(np.isin(c_arr, tr_cuts) & ~np.isin(cids, vc))
            folds.append((tr_idx, te_pos, va_idx[te_pos]))
        return va_idx, folds

    va_ago, folds_ago = build_folds([0, 1, 2], 3)
    va_jun, folds_jun = build_folds([0, 3], 1)

    bundle = {
        "train_meta": train[["ID_REGISTRO", "FECHA", "TARGET"]].copy(),
        "test_ids": test["ID_REGISTRO"].copy(),
        "template": template,
        "tr_df": tr_df,
        "te_df": te_df,
        "fcols": fcols,
        "ccols": ccols,
        "y": y,
        "c_arr": c_arr,
        "cids": cids,
        "va_ago": va_ago,
        "folds_ago": folds_ago,
        "va_jun": va_jun,
        "folds_jun": folds_jun,
        "w_full": get_balanced_corte_weights(y, c_arr),
    }
    with open(pkl_path, "wb") as f:
        pickle.dump(bundle, f, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"  Preparado y cacheado en {time.time() - t0:.1f}s.", flush=True)
    return bundle


def load_or_run(cache_dir: str, key: str, fn):
    p = os.path.join(cache_dir, f"stage_{key}.npz")
    if os.path.exists(p):
        d = np.load(p)
        print(
            f"[CACHE {key:15s}] ago_grp={float(d['auc_ago']):.6f} | jun_clean={float(d['auc_jun']):.6f} | ago_temp={float(d['auc_temp']):.6f}",
            flush=True,
        )
        return dict(d)
    out = fn()
    np.savez_compressed(p, **out)
    return out


def run_lgb(name, params, b, seeds=SEEDS_5):
    t0 = time.time()
    fcols, ccols = b["fcols"], b["ccols"]
    D_tr = b["tr_df"][fcols].copy()
    D_te = b["te_df"][fcols].copy()
    for c in ccols:
        D_tr[c] = D_tr[c].astype("category")
        D_te[c] = D_te[c].astype("category")
    y, c_arr = b["y"], b["c_arr"]

    # 1. Val A: ago (5-fold GroupKFold)
    oof_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    best_iters = []
    for tr_idx, te_pos, va_pos in b["folds_ago"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        m = lgb.LGBMClassifier(**params, n_estimators=2000, random_state=42, n_jobs=-1, verbose=-1)
        m.fit(
            D_tr.iloc[tr_idx], y[tr_idx], sample_weight=w,
            eval_set=[(D_tr.iloc[va_pos], y[va_pos])],
            callbacks=[lgb.early_stopping(50, verbose=False)],
        )
        oof_ago[te_pos] = m.predict_proba(D_tr.iloc[va_pos])[:, 1]
        best_iters.append(m.best_iteration_)
    med_iter = max(int(np.median(best_iters)), 100)
    auc_ago = roc_auc_score(y[b["va_ago"]], oof_ago)

    # 2. Val B: jun_clean (may+ago -> jun, sin julio, 5-fold GroupKFold)
    oof_jun = np.zeros(len(b["va_jun"]), dtype=np.float64)
    for tr_idx, te_pos, va_pos in b["folds_jun"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        m = lgb.LGBMClassifier(**params, n_estimators=2000, random_state=42, n_jobs=-1, verbose=-1)
        m.fit(
            D_tr.iloc[tr_idx], y[tr_idx], sample_weight=w,
            eval_set=[(D_tr.iloc[va_pos], y[va_pos])],
            callbacks=[lgb.early_stopping(50, verbose=False)],
        )
        oof_jun[te_pos] = m.predict_proba(D_tr.iloc[va_pos])[:, 1]
    auc_jun = roc_auc_score(y[b["va_jun"]], oof_jun)

    # 3. Temporal simple ago (para trazabilidad vs v1-v5)
    tr_mask = c_arr < 3
    w_tr = get_balanced_corte_weights(y[tr_mask], c_arr[tr_mask])
    vt_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    for seed in seeds:
        m = lgb.LGBMClassifier(**params, n_estimators=med_iter, random_state=seed, n_jobs=-1, verbose=-1)
        m.fit(D_tr.loc[tr_mask], y[tr_mask], sample_weight=w_tr)
        vt_ago += m.predict_proba(D_tr.iloc[b["va_ago"]])[:, 1] / len(seeds)
    auc_temp = roc_auc_score(y[b["va_ago"]], vt_ago)

    # 4. Reentrenamiento completo (may-ago)
    retrain_iters = int(round(med_iter * 1.15))
    tp = np.zeros(len(D_te), dtype=np.float64)
    for seed in seeds:
        m = lgb.LGBMClassifier(**params, n_estimators=retrain_iters, random_state=seed, n_jobs=-1, verbose=-1)
        m.fit(D_tr, y, sample_weight=b["w_full"])
        tp += m.predict_proba(D_te)[:, 1] / len(seeds)

    print(
        f"[{name:15s}] ago_grp={auc_ago:.6f} | jun_clean={auc_jun:.6f} | ago_temp={auc_temp:.6f} | it={med_iter}->{retrain_iters} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return dict(oof_ago=oof_ago, oof_jun=oof_jun, vt_ago=vt_ago, tp=tp, auc_ago=auc_ago, auc_jun=auc_jun, auc_temp=auc_temp)


def run_xgb_cuda(name, params, b, seeds=SEEDS_5):
    t0 = time.time()
    fcols, ccols = b["fcols"], b["ccols"]
    D_tr = b["tr_df"][fcols].copy()
    D_te = b["te_df"][fcols].copy()
    for c in ccols:
        cats = pd.Categorical(pd.concat([D_tr[c], D_te[c]], ignore_index=True)).categories
        D_tr[c] = pd.Categorical(D_tr[c], categories=cats)
        D_te[c] = pd.Categorical(D_te[c], categories=cats)
    y, c_arr = b["y"], b["c_arr"]

    oof_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    best_iters = []
    for tr_idx, te_pos, va_pos in b["folds_ago"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        m = xgb.XGBClassifier(**params, n_estimators=2000, early_stopping_rounds=50, random_state=42)
        m.fit(D_tr.iloc[tr_idx], y[tr_idx], sample_weight=w, eval_set=[(D_tr.iloc[va_pos], y[va_pos])], verbose=False)
        oof_ago[te_pos] = m.predict_proba(D_tr.iloc[va_pos])[:, 1]
        best_iters.append(m.best_iteration + 1)
    med_iter = max(int(np.median(best_iters)), 100)
    auc_ago = roc_auc_score(y[b["va_ago"]], oof_ago)

    oof_jun = np.zeros(len(b["va_jun"]), dtype=np.float64)
    for tr_idx, te_pos, va_pos in b["folds_jun"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        m = xgb.XGBClassifier(**params, n_estimators=2000, early_stopping_rounds=50, random_state=42)
        m.fit(D_tr.iloc[tr_idx], y[tr_idx], sample_weight=w, eval_set=[(D_tr.iloc[va_pos], y[va_pos])], verbose=False)
        oof_jun[te_pos] = m.predict_proba(D_tr.iloc[va_pos])[:, 1]
    auc_jun = roc_auc_score(y[b["va_jun"]], oof_jun)

    tr_mask = c_arr < 3
    w_tr = get_balanced_corte_weights(y[tr_mask], c_arr[tr_mask])
    vt_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    for seed in seeds:
        m = xgb.XGBClassifier(**params, n_estimators=med_iter, random_state=seed)
        m.fit(D_tr.loc[tr_mask], y[tr_mask], sample_weight=w_tr, verbose=False)
        vt_ago += m.predict_proba(D_tr.iloc[b["va_ago"]])[:, 1] / len(seeds)
    auc_temp = roc_auc_score(y[b["va_ago"]], vt_ago)

    retrain_iters = int(round(med_iter * 1.15))
    tp = np.zeros(len(D_te), dtype=np.float64)
    for seed in seeds:
        m = xgb.XGBClassifier(**params, n_estimators=retrain_iters, random_state=seed)
        m.fit(D_tr, y, sample_weight=b["w_full"], verbose=False)
        tp += m.predict_proba(D_te)[:, 1] / len(seeds)

    print(
        f"[{name:15s}] ago_grp={auc_ago:.6f} | jun_clean={auc_jun:.6f} | ago_temp={auc_temp:.6f} | it={med_iter}->{retrain_iters} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return dict(oof_ago=oof_ago, oof_jun=oof_jun, vt_ago=vt_ago, tp=tp, auc_ago=auc_ago, auc_jun=auc_jun, auc_temp=auc_temp)


def run_catboost(name, cb_params, use_gpu, b, seeds=SEEDS_5):
    t0 = time.time()
    fcols, ccols = b["fcols"], b["ccols"]
    D_tr = b["tr_df"][fcols].copy()
    D_te = b["te_df"][fcols].copy()
    for c in ccols:
        D_tr[c] = D_tr[c].fillna("_MISSING_").astype(str)
        D_te[c] = D_te[c].fillna("_MISSING_").astype(str)
    y, c_arr = b["y"], b["c_arr"]

    eval_kw = (
        {"task_type": "GPU", "border_count": 254, "eval_metric": "AUC", "metric_period": 20}
        if use_gpu
        else {"thread_count": -1, "eval_metric": "AUC"}
    )
    fit_kw = (
        {"task_type": "GPU", "border_count": 254, "loss_function": "Logloss"}
        if use_gpu
        else {"thread_count": -1, "loss_function": "Logloss"}
    )

    oof_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    best_iters = []
    for tr_idx, te_pos, va_pos in b["folds_ago"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        p_tr = Pool(D_tr.iloc[tr_idx], y[tr_idx], cat_features=ccols, weight=w)
        p_va = Pool(D_tr.iloc[va_pos], y[va_pos], cat_features=ccols)
        cb = CatBoostClassifier(**cb_params, **eval_kw, iterations=2000, random_seed=42, allow_writing_files=False, verbose=0)
        cb.fit(p_tr, eval_set=p_va, early_stopping_rounds=80, verbose=False)
        oof_ago[te_pos] = cb.predict_proba(p_va)[:, 1]
        best_iters.append(cb.get_best_iteration() or 700)
    med_iter = max(int(np.median(best_iters)), 150)
    auc_ago = roc_auc_score(y[b["va_ago"]], oof_ago)

    oof_jun = np.zeros(len(b["va_jun"]), dtype=np.float64)
    for tr_idx, te_pos, va_pos in b["folds_jun"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        p_tr = Pool(D_tr.iloc[tr_idx], y[tr_idx], cat_features=ccols, weight=w)
        p_va = Pool(D_tr.iloc[va_pos], y[va_pos], cat_features=ccols)
        cb = CatBoostClassifier(**cb_params, **eval_kw, iterations=2000, random_seed=42, allow_writing_files=False, verbose=0)
        cb.fit(p_tr, eval_set=p_va, early_stopping_rounds=80, verbose=False)
        oof_jun[te_pos] = cb.predict_proba(p_va)[:, 1]
    auc_jun = roc_auc_score(y[b["va_jun"]], oof_jun)

    tr_mask = c_arr < 3
    w_tr = get_balanced_corte_weights(y[tr_mask], c_arr[tr_mask])
    p_tr_t = Pool(D_tr.loc[tr_mask], y[tr_mask], cat_features=ccols, weight=w_tr)
    p_va_t = Pool(D_tr.iloc[b["va_ago"]], cat_features=ccols)
    vt_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    for seed in seeds:
        cb = CatBoostClassifier(**cb_params, **fit_kw, iterations=med_iter, random_seed=seed, allow_writing_files=False, verbose=0)
        cb.fit(p_tr_t, verbose=False)
        vt_ago += cb.predict_proba(p_va_t)[:, 1] / len(seeds)
    auc_temp = roc_auc_score(y[b["va_ago"]], vt_ago)

    retrain_iters = int(round(med_iter * 1.15))
    p_full = Pool(D_tr, y, cat_features=ccols, weight=b["w_full"])
    p_test = Pool(D_te, cat_features=ccols)
    tp = np.zeros(len(D_te), dtype=np.float64)
    for seed in seeds:
        cb = CatBoostClassifier(**cb_params, **fit_kw, iterations=retrain_iters, random_seed=seed, allow_writing_files=False, verbose=0)
        cb.fit(p_full, verbose=False)
        tp += cb.predict_proba(p_test)[:, 1] / len(seeds)

    print(
        f"[{name:15s}] ago_grp={auc_ago:.6f} | jun_clean={auc_jun:.6f} | ago_temp={auc_temp:.6f} | it={med_iter}->{retrain_iters} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return dict(oof_ago=oof_ago, oof_jun=oof_jun, vt_ago=vt_ago, tp=tp, auc_ago=auc_ago, auc_jun=auc_jun, auc_temp=auc_temp)


def run_mlp_tabular(name, b, seeds=SEEDS_3):
    """Red Neuronal tabular (MLP + QuantileTransformer normal + OneHot) - familia no-árbol."""
    t0 = time.time()
    fcols, ccols = b["fcols"], b["ccols"]
    num_cols = [c for c in fcols if c not in ccols]
    D_tr = b["tr_df"][fcols].copy()
    D_te = b["te_df"][fcols].copy()
    for c in ccols:
        D_tr[c] = D_tr[c].fillna("_MISSING_").astype(str)
        D_te[c] = D_te[c].fillna("_MISSING_").astype(str)
    y, c_arr = b["y"], b["c_arr"]

    def make_pre():
        return ColumnTransformer([
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), ccols),
            ("num", make_pipeline(
                SimpleImputer(strategy="median", add_indicator=True),
                QuantileTransformer(n_quantiles=500, subsample=50000, output_distribution="normal", random_state=42),
            ), num_cols),
        ])

    def fit_pred_fold(Xtr_df, ytr, wtr, Xva_df, fold_seeds):
        pre = make_pre()
        Xtr_m = pre.fit_transform(Xtr_df).astype(np.float32)
        Xva_m = pre.transform(Xva_df).astype(np.float32)
        # Reponderar por muestreo con probabilidad proporcional a wtr (MLPClassifier no acepta sample_weight)
        preds = np.zeros(len(Xva_m), dtype=np.float64)
        p_draw = wtr / wtr.sum()
        for sd in fold_seeds:
            rng = np.random.default_rng(sd)
            idx_bal = rng.choice(len(Xtr_m), size=len(Xtr_m), replace=True, p=p_draw)
            clf = MLPClassifier(
                hidden_layer_sizes=(128, 64),
                activation="relu",
                alpha=0.10,
                batch_size=1024,
                learning_rate_init=1.5e-3,
                max_iter=30,
                early_stopping=True,
                validation_fraction=0.1,
                n_iter_no_change=5,
                random_state=sd,
            )
            clf.fit(Xtr_m[idx_bal], ytr[idx_bal])
            preds += clf.predict_proba(Xva_m)[:, 1] / len(fold_seeds)
        return preds

    oof_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    for tr_idx, te_pos, va_pos in b["folds_ago"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        oof_ago[te_pos] = fit_pred_fold(D_tr.iloc[tr_idx], y[tr_idx], w, D_tr.iloc[va_pos], [42])
    auc_ago = roc_auc_score(y[b["va_ago"]], oof_ago)

    oof_jun = np.zeros(len(b["va_jun"]), dtype=np.float64)
    for tr_idx, te_pos, va_pos in b["folds_jun"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        oof_jun[te_pos] = fit_pred_fold(D_tr.iloc[tr_idx], y[tr_idx], w, D_tr.iloc[va_pos], [42])
    auc_jun = roc_auc_score(y[b["va_jun"]], oof_jun)

    tr_mask = c_arr < 3
    w_tr = get_balanced_corte_weights(y[tr_mask], c_arr[tr_mask])
    vt_ago = fit_pred_fold(D_tr.loc[tr_mask], y[tr_mask], w_tr, D_tr.iloc[b["va_ago"]], [42, 102])
    auc_temp = roc_auc_score(y[b["va_ago"]], vt_ago)

    tp = fit_pred_fold(D_tr, y, b["w_full"], D_te, seeds)

    print(
        f"[{name:15s}] ago_grp={auc_ago:.6f} | jun_clean={auc_jun:.6f} | ago_temp={auc_temp:.6f} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return dict(oof_ago=oof_ago, oof_jun=oof_jun, vt_ago=vt_ago, tp=tp, auc_ago=auc_ago, auc_jun=auc_jun, auc_temp=auc_temp)


def run_spline_logreg(name, b):
    """Regresión Logística regularizada con B-splines sobre cuantiles uniformes - familia lineal/aditiva."""
    t0 = time.time()
    fcols, ccols = b["fcols"], b["ccols"]
    num_cols = [c for c in fcols if c not in ccols]
    D_tr = b["tr_df"][fcols].copy()
    D_te = b["te_df"][fcols].copy()
    for c in ccols:
        D_tr[c] = D_tr[c].fillna("_MISSING_").astype(str)
        D_te[c] = D_te[c].fillna("_MISSING_").astype(str)
    y, c_arr = b["y"], b["c_arr"]

    def make_model():
        pre = ColumnTransformer([
            ("cat", OneHotEncoder(handle_unknown="ignore"), ccols),
            ("num", make_pipeline(
                SimpleImputer(strategy="median", add_indicator=True),
                QuantileTransformer(n_quantiles=500, subsample=50000, output_distribution="uniform", random_state=42),
                SplineTransformer(n_knots=5, degree=2, include_bias=False),
            ), num_cols),
        ])
        return make_pipeline(pre, LogisticRegression(C=0.05, max_iter=1000))

    oof_ago = np.zeros(len(b["va_ago"]), dtype=np.float64)
    for tr_idx, te_pos, va_pos in b["folds_ago"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        m = make_model()
        m.fit(D_tr.iloc[tr_idx], y[tr_idx], logisticregression__sample_weight=w)
        oof_ago[te_pos] = m.predict_proba(D_tr.iloc[va_pos])[:, 1]
    auc_ago = roc_auc_score(y[b["va_ago"]], oof_ago)

    oof_jun = np.zeros(len(b["va_jun"]), dtype=np.float64)
    for tr_idx, te_pos, va_pos in b["folds_jun"]:
        w = get_balanced_corte_weights(y[tr_idx], c_arr[tr_idx])
        m = make_model()
        m.fit(D_tr.iloc[tr_idx], y[tr_idx], logisticregression__sample_weight=w)
        oof_jun[te_pos] = m.predict_proba(D_tr.iloc[va_pos])[:, 1]
    auc_jun = roc_auc_score(y[b["va_jun"]], oof_jun)

    tr_mask = c_arr < 3
    w_tr = get_balanced_corte_weights(y[tr_mask], c_arr[tr_mask])
    m_t = make_model()
    m_t.fit(D_tr.loc[tr_mask], y[tr_mask], logisticregression__sample_weight=w_tr)
    vt_ago = m_t.predict_proba(D_tr.iloc[b["va_ago"]])[:, 1]
    auc_temp = roc_auc_score(y[b["va_ago"]], vt_ago)

    m_f = make_model()
    m_f.fit(D_tr, y, logisticregression__sample_weight=b["w_full"])
    tp = m_f.predict_proba(D_te)[:, 1]

    print(
        f"[{name:15s}] ago_grp={auc_ago:.6f} | jun_clean={auc_jun:.6f} | ago_temp={auc_temp:.6f} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return dict(oof_ago=oof_ago, oof_jun=oof_jun, vt_ago=vt_ago, tp=tp, auc_ago=auc_ago, auc_jun=auc_jun, auc_temp=auc_temp)


def fit_dirichlet_weights(P_tr: np.ndarray, y_tr: np.ndarray, rng: np.random.Generator, n_trials: int = 3000) -> np.ndarray:
    """Búsqueda regularizada en el simplex con tope máximo 0.35 por modelo para evitar sobreajuste."""
    k = P_tr.shape[1]
    best_w = np.ones(k) / k
    best_auc = roc_auc_score(y_tr, P_tr @ best_w)

    # Malla Dirichlet + refinamiento local
    for alpha in (1.5, 3.0):
        for _ in range(n_trials // 2):
            w = rng.dirichlet(np.ones(k) * alpha)
            w = np.round(w * 40.0) / 40.0
            if w.sum() <= 0:
                continue
            w = w / w.sum()
            if w.max() > 0.35:
                continue
            auc = roc_auc_score(y_tr, P_tr @ w)
            if auc > best_auc:
                best_auc = auc
                best_w = w.copy()

    # Coordinate ascent fino (±0.025)
    improved = True
    while improved:
        improved = False
        for i in range(k):
            for j in range(k):
                if i == j or best_w[j] < 0.025 or best_w[i] > 0.325:
                    continue
                cand = best_w.copy()
                cand[i] += 0.025
                cand[j] -= 0.025
                auc = roc_auc_score(y_tr, P_tr @ cand)
                if auc > best_auc + 1e-7:
                    best_auc = auc
                    best_w = cand
                    improved = True
    return best_w


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", default="data/entrenamiento.csv")
    parser.add_argument("--test", default="data/prueba.csv")
    parser.add_argument("--template", default="data/plantilla_envio.csv")
    parser.add_argument("--out-dir", default="output")
    parser.add_argument("--stage", default="all", choices=["all", "prep", "trees", "nontrees", "blend"])
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    cache_dir = os.path.join(args.out_dir, ".cache_v9")
    os.makedirs(cache_dir, exist_ok=True)

    b = prepare_or_load(args, cache_dir)
    if args.stage == "prep":
        return

    if args.stage in ("all", "trees"):
        load_or_run(
            cache_dir, "v9a_lgb_base",
            lambda: run_lgb(
                "v9a_lgb_base",
                dict(learning_rate=0.025, num_leaves=63, min_child_samples=150, subsample=0.8,
                     subsample_freq=1, colsample_bytree=0.65, reg_alpha=2.0, reg_lambda=12.0),
                b, seeds=SEEDS_5,
            ),
        )
        load_or_run(
            cache_dir, "v9b_lgb_et",
            lambda: run_lgb(
                "v9b_lgb_et",
                dict(learning_rate=0.025, num_leaves=63, min_child_samples=150, extra_trees=True,
                     subsample=0.8, subsample_freq=1, colsample_bytree=0.65, reg_alpha=2.0, reg_lambda=12.0),
                b, seeds=SEEDS_5,
            ),
        )
        load_or_run(
            cache_dir, "v9c_lgb_deep",
            lambda: run_lgb(
                "v9c_lgb_deep",
                dict(learning_rate=0.02, num_leaves=95, min_child_samples=220, subsample=0.8,
                     subsample_freq=1, colsample_bytree=0.55, reg_alpha=4.0, reg_lambda=20.0),
                b, seeds=SEEDS_5,
            ),
        )
        load_or_run(
            cache_dir, "v9d_xgb_cuda",
            lambda: run_xgb_cuda(
                "v9d_xgb_cuda",
                dict(learning_rate=0.025, tree_method="hist", device="cuda", grow_policy="lossguide",
                     max_leaves=63, max_depth=0, min_child_weight=80, subsample=0.8,
                     colsample_bytree=0.75, colsample_bylevel=0.65, reg_alpha=3.0, reg_lambda=15.0,
                     enable_categorical=True, eval_metric="auc"),
                b, seeds=SEEDS_5,
            ),
        )
        load_or_run(
            cache_dir, "v9e_cb_gpu_d6",
            lambda: run_catboost("v9e_cb_gpu_d6", dict(learning_rate=0.035, depth=6, l2_leaf_reg=10.0), True, b, seeds=SEEDS_5),
        )
        load_or_run(
            cache_dir, "v9f_cb_gpu_d7",
            lambda: run_catboost("v9f_cb_gpu_d7", dict(learning_rate=0.035, depth=7, l2_leaf_reg=14.0), True, b, seeds=SEEDS_5),
        )
        load_or_run(
            cache_dir, "v9g_cb_cpu_d6",
            lambda: run_catboost("v9g_cb_cpu_d6", dict(learning_rate=0.04, depth=6, l2_leaf_reg=10.0), False, b, seeds=SEEDS_3),
        )

    if args.stage in ("all", "nontrees"):
        load_or_run(cache_dir, "v9h_mlp", lambda: run_mlp_tabular("v9h_mlp", b, seeds=SEEDS_3))
        load_or_run(cache_dir, "v9i_spline_lr", lambda: run_spline_logreg("v9i_spline_lr", b))

    if args.stage in ("all", "blend"):
        model_keys = [
            "v9a_lgb_base", "v9b_lgb_et", "v9c_lgb_deep",
            "v9d_xgb_cuda", "v9e_cb_gpu_d6", "v9f_cb_gpu_d7",
            "v9g_cb_cpu_d6", "v9h_mlp", "v9i_spline_lr",
        ]
        loaded = {k: dict(np.load(os.path.join(cache_dir, f"stage_{k}.npz"))) for k in model_keys}

        y_ago = b["y"][b["va_ago"]]
        y_jun = b["y"][b["va_jun"]]
        cids_ago = b["cids"][b["va_ago"]]

        print("\n=== CORRELACION DE RANGOS (SPEARMAN) EN OOF AGO ===", flush=True)
        oof_df = pd.DataFrame({k: loaded[k]["oof_ago"] for k in model_keys})
        print(oof_df.corr(method="spearman").round(4).to_string(), flush=True)

        # Comparar 2 espacios de mezcla: Rangos vs Log-odds (con validacion ANIDADA 5-fold por cliente!)
        best_mode, best_score_tuple, best_nested_auc, best_jun_auc, best_weights = None, (-1.0, -1.0), -1.0, -1.0, None
        for mode_name, tfm in [("RANK", to_rank), ("LOGIT", to_logit)]:
            P_ago = np.column_stack([tfm(loaded[k]["oof_ago"]) for k in model_keys])
            P_jun = np.column_stack([tfm(loaded[k]["oof_jun"]) for k in model_keys])

            # Evaluacion anidada 5-fold por cliente en ago
            nested_pred = np.zeros(len(y_ago))
            fold_ws = []
            rng = np.random.default_rng(2026)
            for tr_f, va_f in GroupKFold(5).split(P_ago, y_ago, groups=cids_ago):
                wf = fit_dirichlet_weights(P_ago[tr_f], y_ago[tr_f], rng, n_trials=2000)
                nested_pred[va_f] = P_ago[va_f] @ wf
                fold_ws.append(wf)
            nested_auc_ago = roc_auc_score(y_ago, nested_pred)
            mean_w = np.mean(fold_ws, axis=0)
            mean_w = mean_w / mean_w.sum()

            auc_jun_ens = roc_auc_score(y_jun, P_jun @ mean_w)
            auc_ago_meanw = roc_auc_score(y_ago, P_ago @ mean_w)
            eq_ago = roc_auc_score(y_ago, P_ago.mean(axis=1))
            eq_jun = roc_auc_score(y_jun, P_jun.mean(axis=1))

            print(f"\n[{mode_name} ENSEMBLE]", flush=True)
            print(f"  Equal-9   : ago_grp={eq_ago:.6f} | jun_clean={eq_jun:.6f}", flush=True)
            print(f"  Nested-CV : ago_grp_honest={nested_auc_ago:.6f} | ago_meanW={auc_ago_meanw:.6f} | jun_clean_meanW={auc_jun_ens:.6f}", flush=True)
            print("  Pesos promedio anidados:", {k: round(float(w), 4) for k, w in zip(model_keys, mean_w)}, flush=True)

            # Criterio dual: promedio de ago_honest y jun_clean (evita elegir por ruido de 1e-6 en un solo corte)
            score_tuple = (round(nested_auc_ago, 4), auc_jun_ens)
            if score_tuple > best_score_tuple:
                best_score_tuple = score_tuple
                best_nested_auc = nested_auc_ago
                best_jun_auc = auc_jun_ens
                best_mode = (mode_name, tfm)
                best_weights = mean_w

        mode_name, tfm = best_mode
        P_vt = np.column_stack([tfm(loaded[k]["vt_ago"]) for k in model_keys])
        P_tp = np.column_stack([tfm(loaded[k]["tp"]) for k in model_keys])
        auc_temp_v9 = roc_auc_score(y_ago, P_vt @ best_weights)

        if mode_name == "LOGIT":
            final_tp = expit(P_tp @ best_weights)
        else:
            final_tp = to_rank(P_tp @ best_weights)

        # Limpiar envios v9 previos para no duplicar archivos
        for old in os.listdir(args.out_dir):
            if old.startswith("envio_v9_auc") and old.endswith(".csv"):
                os.remove(os.path.join(args.out_dir, old))

        # Guardar envío verificado
        out_path = os.path.join(args.out_dir, f"envio_v9_auc{auc_temp_v9:.4f}.csv")
        sub = pd.DataFrame({"ID_REGISTRO": b["test_ids"].values, "PROBABILIDAD": final_tp})
        verify_submission(sub, b["template"])
        sub.to_csv(out_path, index=False)
        print(f"\n=== ENVIO FINAL v9 ({mode_name}) ===", flush=True)
        print(f"  Archivo: {out_path}", flush=True)
        print(f"  AUC Temporal + Grupo (nested honest): {best_nested_auc:.6f}", flush=True)
        print(f"  AUC Control limpio (jun_clean)      : {best_jun_auc:.6f}", flush=True)
        print(f"  AUC Temporal simple (ago-25)        : {auc_temp_v9:.6f}", flush=True)

        # Sanity check frente a envíos previos si existen en output/
        v5_path = os.path.join(args.out_dir, "envio_v5_auc0.7349.csv")
        v3_path = os.path.join(args.out_dir, "envio_v3_auc0.7353.csv")
        if os.path.exists(v5_path):
            v5 = pd.read_csv(v5_path)["PROBABILIDAD"].values
            sp_v5 = pd.Series(final_tp).corr(pd.Series(v5), method="spearman")
            print(f"  Sanity check Spearman vs v5: {sp_v5:.4f}", flush=True)
        if os.path.exists(v3_path):
            v3 = pd.read_csv(v3_path)["PROBABILIDAD"].values
            sp_v3 = pd.Series(final_tp).corr(pd.Series(v3), method="spearman")
            print(f"  Sanity check Spearman vs v3: {sp_v3:.4f}", flush=True)
            if mode_name == "LOGIT":
                dl = to_logit(final_tp) - to_logit(v3)
                print(
                    f"  delta_logit(v9 - v3): p05={np.percentile(dl,5):.3f}, p50={np.percentile(dl,50):.3f}, "
                    f"p95={np.percentile(dl,95):.3f} | |dl|>0.5: {(np.abs(dl)>0.5).mean():.4f}",
                    flush=True,
                )


if __name__ == "__main__":
    main()
