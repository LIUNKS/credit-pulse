import argparse
import os
import pickle
import time
import warnings

warnings.filterwarnings("ignore")

import lightgbm as lgb
import numpy as np
import pandas as pd
from catboost import CatBoostClassifier, Pool
from scipy.stats import rankdata
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.preprocessing import OrdinalEncoder

from features import (
    assign_client_ids,
    build_features,
    get_corte_weights,
    load_csv_normalized,
    verify_submission,
)

SEEDS = [42, 102, 202, 302, 402]


def to_rank(p: np.ndarray) -> np.ndarray:
    return rankdata(p, method="average") / (len(p) + 1.0)


def save_verified_submission(
    test_ids: pd.Series,
    preds: np.ndarray,
    template: pd.DataFrame,
    out_dir: str,
    version_tag: str,
    auc_for_name: float,
) -> str:
    sub = pd.DataFrame({"ID_REGISTRO": test_ids.values, "PROBABILIDAD": preds})
    if not (sub["ID_REGISTRO"].values == template["ID_REGISTRO"].values).all():
        sub = template[["ID_REGISTRO"]].merge(sub, on="ID_REGISTRO", how="left")
    verify_submission(sub, template)
    # Eliminar versiones previas del mismo tag si existieran para no duplicar envíos de la misma versión
    for old in os.listdir(out_dir):
        if old.startswith(f"envio_{version_tag}_auc") and old.endswith(".csv"):
            os.remove(os.path.join(out_dir, old))
    fname = f"envio_{version_tag}_auc{auc_for_name:.4f}.csv"
    fpath = os.path.join(out_dir, fname)
    sub.to_csv(fpath, index=False)
    return fpath


def load_or_run_stage(cache_dir: str, stage_key: str, runner_fn):
    cpath = os.path.join(cache_dir, f"stage_{stage_key}.npz")
    if os.path.exists(cpath):
        d = np.load(cpath)
        oof, vt, tp = d["oof"], d["vt"], d["tp"]
        at, ag = float(d["auc_temp"]), float(d["auc_group"])
        print(f"[CACHE {stage_key}] AUC_temp={at:.6f} | AUC_temp_group={ag:.6f}", flush=True)
        return oof, vt, tp, at, ag
    oof, vt, tp, at, ag = runner_fn()
    np.savez_compressed(cpath, oof=oof, vt=vt, tp=tp, auc_temp=at, auc_group=ag)
    return oof, vt, tp, at, ag


def prepare_or_load_data(args, cache_dir: str):
    pkl_path = os.path.join(cache_dir, "prepared_data.pkl")
    if os.path.exists(pkl_path):
        with open(pkl_path, "rb") as f:
            return pickle.load(f)

    t0 = time.time()
    print("Generando ingeniería de variables (124 cols) y enlace temporal de clientes...", flush=True)
    train = load_csv_normalized(args.train)
    test = load_csv_normalized(args.test)
    template = pd.read_csv(args.template, encoding="utf-8")

    both = pd.concat([train, test], ignore_index=True)
    both["cid"] = assign_client_ids(both)
    X_all, fcols, ccols = build_features(both, include_panel_lags=True)

    # Optimizar memoria numérica a float32
    for c in fcols:
        if c not in ccols:
            X_all[c] = X_all[c].astype(np.float32)

    train_len = len(train)
    train_df_ref = X_all.iloc[:train_len].reset_index(drop=True)
    test_df_ref = X_all.iloc[train_len:].reset_index(drop=True)

    bundle = {
        "train_meta": train[["ID_REGISTRO", "FECHA", "TARGET"]],
        "test_ids": test["ID_REGISTRO"],
        "template": template,
        "train_df_ref": train_df_ref,
        "test_df_ref": test_df_ref,
        "fcols": fcols,
        "ccols": ccols,
        "weights_tr_all": get_corte_weights(train),
    }
    with open(pkl_path, "wb") as f:
        pickle.dump(bundle, f, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"Datos preparados y cacheados en {time.time()-t0:.1f}s ({len(fcols)} variables).", flush=True)
    return bundle


def run_hgb_v2(train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all):
    t0 = time.time()
    y_train = train_meta["TARGET"].values
    cids_train = train_df_ref["cid"].values
    tr_mask = (train_meta["FECHA"] < "2025-08-31").values
    va_mask = (train_meta["FECHA"] == "2025-08-31").values

    num_cols = [c for c in fcols if c not in ccols]
    pre = ColumnTransformer(
        [
            (
                "cat",
                OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1, encoded_missing_value=-2),
                ccols,
            ),
            ("num", "passthrough", num_cols),
        ]
    )
    X_tr_mat = pre.fit_transform(train_df_ref[fcols]).astype(np.float32)
    X_te_mat = pre.transform(test_df_ref[fcols]).astype(np.float32)
    cat_idx = list(range(len(ccols)))

    gkf = GroupKFold(n_splits=5)
    oof_group = np.zeros(va_mask.sum(), dtype=np.float64)
    best_iters = []

    for _, g_va_idx in gkf.split(X_tr_mat, y_train, groups=cids_train):
        val_cids = np.unique(cids_train[g_va_idx])
        f_tr = tr_mask & (~np.isin(cids_train, val_cids))
        f_va = va_mask & np.isin(cids_train, val_cids)
        w_f = get_corte_weights(train_meta.loc[f_tr])

        clf = HistGradientBoostingClassifier(
            max_iter=350,
            learning_rate=0.06,
            max_leaf_nodes=63,
            min_samples_leaf=100,
            l2_regularization=5.0,
            categorical_features=cat_idx,
            early_stopping=True,
            validation_fraction=0.1,
            n_iter_no_change=18,
            scoring="roc_auc",
            random_state=42,
        )
        clf.fit(X_tr_mat[f_tr], y_train[f_tr], sample_weight=w_f)
        oof_group[np.isin(cids_train[va_mask], val_cids)] = clf.predict_proba(X_tr_mat[f_va])[:, 1]
        best_iters.append(clf.n_iter_)

    med_iter = int(np.median(best_iters))
    auc_group = roc_auc_score(y_train[va_mask], oof_group)

    w_tr = get_corte_weights(train_meta.loc[tr_mask])
    val_temp = np.zeros(va_mask.sum(), dtype=np.float64)
    for seed in SEEDS:
        clf = HistGradientBoostingClassifier(
            max_iter=med_iter,
            learning_rate=0.06,
            max_leaf_nodes=63,
            min_samples_leaf=100,
            l2_regularization=5.0,
            categorical_features=cat_idx,
            early_stopping=False,
            random_state=seed,
        )
        clf.fit(X_tr_mat[tr_mask], y_train[tr_mask], sample_weight=w_tr)
        val_temp += clf.predict_proba(X_tr_mat[va_mask])[:, 1] / len(SEEDS)

    auc_temp = roc_auc_score(y_train[va_mask], val_temp)

    retrain_iters = int(round(med_iter * 1.15))
    test_preds = np.zeros(len(X_te_mat), dtype=np.float64)
    for seed in SEEDS:
        clf = HistGradientBoostingClassifier(
            max_iter=retrain_iters,
            learning_rate=0.06,
            max_leaf_nodes=63,
            min_samples_leaf=100,
            l2_regularization=5.0,
            categorical_features=cat_idx,
            early_stopping=False,
            random_state=seed,
        )
        clf.fit(X_tr_mat, y_train, sample_weight=weights_tr_all)
        test_preds += clf.predict_proba(X_te_mat)[:, 1] / len(SEEDS)

    print(
        f"[v2 HistGB+FE] AUC_temp={auc_temp:.6f} | AUC_temp_group={auc_group:.6f} | "
        f"iters={med_iter}->{retrain_iters} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return oof_group, val_temp, test_preds, auc_temp, auc_group


def run_lgb_family(name, params_base, train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all, seeds=SEEDS):
    t0 = time.time()
    y_train = train_meta["TARGET"].values
    cids_train = train_df_ref["cid"].values
    tr_mask = (train_meta["FECHA"] < "2025-08-31").values
    va_mask = (train_meta["FECHA"] == "2025-08-31").values

    D_tr = train_df_ref[fcols].copy()
    D_te = test_df_ref[fcols].copy()
    for c in ccols:
        D_tr[c] = D_tr[c].astype("category")
        D_te[c] = D_te[c].astype("category")

    gkf = GroupKFold(n_splits=5)
    oof_group = np.zeros(va_mask.sum(), dtype=np.float64)
    best_iters = []

    for _, g_va_idx in gkf.split(D_tr, y_train, groups=cids_train):
        val_cids = np.unique(cids_train[g_va_idx])
        f_tr = tr_mask & (~np.isin(cids_train, val_cids))
        f_va = va_mask & np.isin(cids_train, val_cids)
        w_f = get_corte_weights(train_meta.loc[f_tr])

        m = lgb.LGBMClassifier(**params_base, n_estimators=1500, random_state=42, n_jobs=-1, verbose=-1)
        m.fit(
            D_tr.loc[f_tr],
            y_train[f_tr],
            sample_weight=w_f,
            eval_set=[(D_tr.loc[f_va], y_train[f_va])],
            callbacks=[lgb.early_stopping(45, verbose=False)],
        )
        oof_group[np.isin(cids_train[va_mask], val_cids)] = m.predict_proba(D_tr.loc[f_va])[:, 1]
        best_iters.append(m.best_iteration_)

    med_iter = int(np.median(best_iters))
    auc_group = roc_auc_score(y_train[va_mask], oof_group)

    w_tr = get_corte_weights(train_meta.loc[tr_mask])
    val_temp = np.zeros(va_mask.sum(), dtype=np.float64)
    for seed in seeds:
        m = lgb.LGBMClassifier(**params_base, n_estimators=med_iter, random_state=seed, n_jobs=-1, verbose=-1)
        m.fit(D_tr.loc[tr_mask], y_train[tr_mask], sample_weight=w_tr)
        val_temp += m.predict_proba(D_tr.loc[va_mask])[:, 1] / len(seeds)

    auc_temp = roc_auc_score(y_train[va_mask], val_temp)

    retrain_iters = int(round(med_iter * 1.15))
    test_preds = np.zeros(len(D_te), dtype=np.float64)
    for seed in seeds:
        m = lgb.LGBMClassifier(**params_base, n_estimators=retrain_iters, random_state=seed, n_jobs=-1, verbose=-1)
        m.fit(D_tr, y_train, sample_weight=weights_tr_all)
        test_preds += m.predict_proba(D_te)[:, 1] / len(seeds)

    print(
        f"[{name}] AUC_temp={auc_temp:.6f} | AUC_temp_group={auc_group:.6f} | "
        f"iters={med_iter}->{retrain_iters} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return oof_group, val_temp, test_preds, auc_temp, auc_group


def run_catboost_family(name, cb_params, use_gpu, train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all, seeds=SEEDS):
    t0 = time.time()
    y_train = train_meta["TARGET"].values
    cids_train = train_df_ref["cid"].values
    tr_mask = (train_meta["FECHA"] < "2025-08-31").values
    va_mask = (train_meta["FECHA"] == "2025-08-31").values

    D_tr = train_df_ref[fcols].copy()
    D_te = test_df_ref[fcols].copy()
    for c in ccols:
        D_tr[c] = D_tr[c].fillna("_MISSING_").astype(str)
        D_te[c] = D_te[c].fillna("_MISSING_").astype(str)

    gkf = GroupKFold(n_splits=5)
    oof_group = np.zeros(va_mask.sum(), dtype=np.float64)
    best_iters = []

    hw_kwargs = (
        {"task_type": "GPU", "border_count": 254, "eval_metric": "AUC", "metric_period": 20}
        if use_gpu
        else {"thread_count": -1, "eval_metric": "AUC"}
    )

    for _, g_va_idx in gkf.split(D_tr, y_train, groups=cids_train):
        val_cids = np.unique(cids_train[g_va_idx])
        f_tr = tr_mask & (~np.isin(cids_train, val_cids))
        f_va = va_mask & np.isin(cids_train, val_cids)
        w_f = get_corte_weights(train_meta.loc[f_tr])

        p_tr = Pool(D_tr.loc[f_tr], y_train[f_tr], cat_features=ccols, weight=w_f)
        p_va = Pool(D_tr.loc[f_va], y_train[f_va], cat_features=ccols)
        cb = CatBoostClassifier(**cb_params, **hw_kwargs, iterations=1400, random_seed=42, allow_writing_files=False, verbose=0)
        cb.fit(p_tr, eval_set=p_va, early_stopping_rounds=80, verbose=False)
        oof_group[np.isin(cids_train[va_mask], val_cids)] = cb.predict_proba(p_va)[:, 1]
        best_iters.append(cb.get_best_iteration() or 600)

    med_iter = max(int(np.median(best_iters)), 100)
    auc_group = roc_auc_score(y_train[va_mask], oof_group)

    # Para reentrenamiento sin eval_set en GPU usamos Logloss (no requiere métrica CPU cada paso, 3x más rápido y misma pérdida de entrenamiento!)
    fit_kwargs = {"task_type": "GPU", "border_count": 254, "loss_function": "Logloss"} if use_gpu else {"thread_count": -1}

    w_tr = get_corte_weights(train_meta.loc[tr_mask])
    p_tr_temp = Pool(D_tr.loc[tr_mask], y_train[tr_mask], cat_features=ccols, weight=w_tr)
    p_va_temp = Pool(D_tr.loc[va_mask], y_train[va_mask], cat_features=ccols)
    val_temp = np.zeros(va_mask.sum(), dtype=np.float64)
    for seed in seeds:
        cb = CatBoostClassifier(**cb_params, **fit_kwargs, iterations=med_iter, random_seed=seed, allow_writing_files=False, verbose=0)
        cb.fit(p_tr_temp, verbose=False)
        val_temp += cb.predict_proba(p_va_temp)[:, 1] / len(seeds)

    auc_temp = roc_auc_score(y_train[va_mask], val_temp)

    retrain_iters = int(round(med_iter * 1.15))
    p_full = Pool(D_tr, y_train, cat_features=ccols, weight=weights_tr_all)
    p_test = Pool(D_te, cat_features=ccols)
    test_preds = np.zeros(len(D_te), dtype=np.float64)
    for seed in seeds:
        cb = CatBoostClassifier(**cb_params, **fit_kwargs, iterations=retrain_iters, random_seed=seed, allow_writing_files=False, verbose=0)
        cb.fit(p_full, verbose=False)
        test_preds += cb.predict_proba(p_test)[:, 1] / len(seeds)

    print(
        f"[{name}] AUC_temp={auc_temp:.6f} | AUC_temp_group={auc_group:.6f} | "
        f"iters={med_iter}->{retrain_iters} | {time.time()-t0:.1f}s",
        flush=True,
    )
    return oof_group, val_temp, test_preds, auc_temp, auc_group


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", default="data/entrenamiento.csv")
    parser.add_argument("--test", default="data/prueba.csv")
    parser.add_argument("--template", default="data/plantilla_envio.csv")
    parser.add_argument("--out-dir", default="output")
    parser.add_argument("--stage", default="all", choices=["all", "prep", "v2", "v3", "v4", "v5"])
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    cache_dir = os.path.join(args.out_dir, ".cache_stages")
    os.makedirs(cache_dir, exist_ok=True)

    b = prepare_or_load_data(args, cache_dir)
    if args.stage == "prep":
        return

    train_meta = b["train_meta"]
    test_ids = b["test_ids"]
    template = b["template"]
    train_df_ref = b["train_df_ref"]
    test_df_ref = b["test_df_ref"]
    fcols, ccols = b["fcols"], b["ccols"]
    weights_tr_all = b["weights_tr_all"]
    va_mask = (train_meta["FECHA"] == "2025-08-31").values
    y_va = train_meta["TARGET"].values[va_mask]

    if args.stage in ("all", "v2"):
        oof_v2, vt_v2, tp_v2, auc_t_v2, auc_g_v2 = load_or_run_stage(
            cache_dir,
            "v2_hgb",
            lambda: run_hgb_v2(train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all),
        )
        p2 = save_verified_submission(test_ids, tp_v2, template, args.out_dir, "v2", auc_t_v2)
        print(f"  -> Guardado: {p2}", flush=True)

    if args.stage in ("all", "v3"):
        lgb_v3_params = dict(
            learning_rate=0.03,
            num_leaves=63,
            min_child_samples=120,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.75,
            reg_alpha=2.0,
            reg_lambda=10.0,
        )
        oof_v3, vt_v3, tp_v3, auc_t_v3, auc_g_v3 = load_or_run_stage(
            cache_dir,
            "v3_lgb",
            lambda: run_lgb_family("v3 LightGBM", lgb_v3_params, train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all),
        )
        p3 = save_verified_submission(test_ids, tp_v3, template, args.out_dir, "v3", auc_t_v3)
        print(f"  -> Guardado: {p3}", flush=True)

    if args.stage in ("all", "v4"):
        cb_v4_params = dict(learning_rate=0.035, depth=6, l2_leaf_reg=8.0)
        oof_v4, vt_v4, tp_v4, auc_t_v4, auc_g_v4 = load_or_run_stage(
            cache_dir,
            "v4_cb_d6",
            lambda: run_catboost_family(
                "v4 CatBoost_d6", cb_v4_params, True, train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all
            ),
        )
        p4 = save_verified_submission(test_ids, tp_v4, template, args.out_dir, "v4", auc_t_v4)
        print(f"  -> Guardado: {p4}", flush=True)

    if args.stage in ("all", "v5"):
        lgb_tuned_params = dict(
            learning_rate=0.025,
            num_leaves=95,
            min_child_samples=180,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.65,
            reg_alpha=3.0,
            reg_lambda=15.0,
        )
        load_or_run_stage(
            cache_dir,
            "v5a_lgb95",
            lambda: run_lgb_family(
                "v5a LGB_tuned_95l", lgb_tuned_params, train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all
            ),
        )

        lgb_et_params = dict(
            learning_rate=0.03,
            num_leaves=63,
            min_child_samples=150,
            extra_trees=True,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.70,
            reg_alpha=2.0,
            reg_lambda=10.0,
        )
        load_or_run_stage(
            cache_dir,
            "v5b_lgb_et",
            lambda: run_lgb_family(
                "v5b LGB_extratrees", lgb_et_params, train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all, seeds=[42, 102, 202]
            ),
        )

        cb_d7_params = dict(learning_rate=0.035, depth=7, l2_leaf_reg=12.0)
        load_or_run_stage(
            cache_dir,
            "v5c_cb_d7",
            lambda: run_catboost_family(
                "v5c CatBoost_d7", cb_d7_params, True, train_df_ref, test_df_ref, train_meta, fcols, ccols, weights_tr_all, seeds=[42, 102, 202]
            ),
        )

        stage_names = ["v2_hgb", "v3_lgb", "v4_cb_d6", "v5a_lgb95", "v5b_lgb_et", "v5c_cb_d7"]
        loaded = {k: np.load(os.path.join(cache_dir, f"stage_{k}.npz")) for k in stage_names}

        oof_ranks = np.column_stack([to_rank(loaded[k]["oof"]) for k in stage_names])
        vt_ranks = np.column_stack([to_rank(loaded[k]["vt"]) for k in stage_names])
        tp_ranks = np.column_stack([to_rank(loaded[k]["tp"]) for k in stage_names])

        candidate_weights = [
            ("Equal_6", [1 / 6] * 6),
            ("Balanced", [0.10, 0.20, 0.25, 0.20, 0.10, 0.15]),
            ("CB_LGB_Strong", [0.05, 0.20, 0.25, 0.20, 0.10, 0.20]),
        ]
        rng = np.random.default_rng(2026)
        for i in range(800):
            w = rng.dirichlet(np.ones(len(stage_names)) * 3.0)
            w = np.round(w * 20.0) / 20.0
            if w.sum() > 0 and w.max() <= 0.40:
                w = w / w.sum()
                candidate_weights.append((f"Grid_{i}", w.tolist()))

        best_name, best_w, best_g_auc = None, None, -1.0
        for cname, w in candidate_weights:
            w_arr = np.asarray(w, dtype=np.float64)
            g_auc = roc_auc_score(y_va, oof_ranks @ w_arr)
            if g_auc > best_g_auc:
                best_g_auc = g_auc
                best_w = w_arr
                best_name = cname

        blend_vt = vt_ranks @ best_w
        blend_tp_norm = to_rank(tp_ranks @ best_w)
        auc_t_v5 = roc_auc_score(y_va, blend_vt)

        w_str = ", ".join(f"{k}:{w:.2f}" for k, w in zip(stage_names, best_w) if w > 0)
        print(f"\n[v5 Rank Ensemble ({best_name}: {w_str})]", flush=True)
        print(f"  AUC_temp={auc_t_v5:.6f} | AUC_temp_group={best_g_auc:.6f}", flush=True)
        p5 = save_verified_submission(test_ids, blend_tp_norm, template, args.out_dir, "v5", auc_t_v5)
        print(f"  -> Guardado: {p5}", flush=True)


if __name__ == "__main__":
    main()
