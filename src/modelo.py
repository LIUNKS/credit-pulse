import sys
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score
from sklearn.preprocessing import OrdinalEncoder

CAT_COLS = [
    "GENERO",
    "ESTADO_CIVIL",
    "TIPO_VIVIENDA",
    "NIVEL_EDUCATIVO",
    "PEOR_CALIFICACION_RCC_ULT12M",
]
SEEDS = [42, 102, 202, 302, 402]


def load_csv_normalized(path: str) -> pd.DataFrame:
    df = pd.read_csv(path, encoding="utf-8")
    rename_map = {}
    for col in df.columns:
        if col.startswith("ANTIG") and col.endswith("EDAD_SF"):
            rename_map[col] = "ANTIGUEDAD_SF"
    if rename_map:
        df = df.rename(columns=rename_map)
    return df


def verify_submission(sub: pd.DataFrame, template: pd.DataFrame) -> None:
    assert list(sub.columns) == ["ID_REGISTRO", "PROBABILIDAD"], f"Columnas inválidas: {list(sub.columns)}"
    assert len(sub) == len(template), f"Filas distintas: {len(sub)} vs {len(template)}"
    assert (sub["ID_REGISTRO"].values == template["ID_REGISTRO"].values).all(), "ID_REGISTRO no coincide con plantilla"
    assert not sub["PROBABILIDAD"].isna().any(), "Hay nulos en PROBABILIDAD"
    assert ((sub["PROBABILIDAD"] >= 0.0) & (sub["PROBABILIDAD"] <= 1.0)).all(), "PROBABILIDAD fuera de [0, 1]"


def main():
    if len(sys.argv) != 5:
        raise SystemExit("Uso: python src/modelo.py <train.csv> <test.csv> <plantilla.csv> <output.csv>")

    train_path, test_path, template_path, out_path = sys.argv[1:5]
    train = load_csv_normalized(train_path)
    test = load_csv_normalized(test_path)
    template = pd.read_csv(template_path, encoding="utf-8")

    feature_cols = [c for c in test.columns if c not in ("ID_REGISTRO", "FECHA")]
    cat_cols = [c for c in CAT_COLS if c in feature_cols]
    num_cols = [c for c in feature_cols if c not in cat_cols]

    cortes = sorted(train["FECHA"].unique())
    last_corte = cortes[-1]
    tr_mask = train["FECHA"] < last_corte
    va_mask = train["FECHA"] == last_corte

    pre = ColumnTransformer(
        transformers=[
            (
                "cat",
                OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1, encoded_missing_value=-2),
                cat_cols,
            ),
            ("num", "passthrough", num_cols),
        ]
    )
    cat_indices = list(range(len(cat_cols)))

    X_tr = pre.fit_transform(train.loc[tr_mask, feature_cols])
    y_tr = train.loc[tr_mask, "TARGET"].values
    X_va = pre.transform(train.loc[va_mask, feature_cols])
    y_va = train.loc[va_mask, "TARGET"].values

    val_preds = np.zeros(len(y_va), dtype=np.float64)
    best_iters = []
    for seed in SEEDS:
        clf = HistGradientBoostingClassifier(
            max_iter=500,
            learning_rate=0.05,
            max_leaf_nodes=63,
            min_samples_leaf=50,
            categorical_features=cat_indices,
            early_stopping=True,
            validation_fraction=0.1,
            n_iter_no_change=20,
            scoring="roc_auc",
            random_state=seed,
        )
        clf.fit(X_tr, y_tr)
        val_preds += clf.predict_proba(X_va)[:, 1] / len(SEEDS)
        best_iters.append(clf.n_iter_)
        print(f"  [Val seed={seed}] AUC={roc_auc_score(y_va, clf.predict_proba(X_va)[:, 1]):.6f} (iters={clf.n_iter_})")

    val_auc = roc_auc_score(y_va, val_preds)
    retrain_iters = int(np.median(best_iters))
    print(f"Validación temporal ({last_corte}) 5-seed promedio AUC: {val_auc:.6f} | retrain_iters={retrain_iters}")

    # Reentrenar con todos los cortes promediando 5 semillas
    X_full = pre.fit_transform(train[feature_cols])
    y_full = train["TARGET"].values
    X_test = pre.transform(test[feature_cols])

    test_preds = np.zeros(len(test), dtype=np.float64)
    for seed in SEEDS:
        clf = HistGradientBoostingClassifier(
            max_iter=retrain_iters,
            learning_rate=0.05,
            max_leaf_nodes=63,
            min_samples_leaf=50,
            categorical_features=cat_indices,
            early_stopping=False,
            random_state=seed,
        )
        clf.fit(X_full, y_full)
        test_preds += clf.predict_proba(X_test)[:, 1] / len(SEEDS)

    sub = pd.DataFrame({"ID_REGISTRO": test["ID_REGISTRO"], "PROBABILIDAD": test_preds})
    # Asegurar mismo orden que plantilla_envio.csv
    if not (sub["ID_REGISTRO"].values == template["ID_REGISTRO"].values).all():
        sub = template[["ID_REGISTRO"]].merge(sub, on="ID_REGISTRO", how="left")

    verify_submission(sub, template)
    sub.to_csv(out_path, index=False)
    print(f"Envío guardado y verificado en: {out_path}")


if __name__ == "__main__":
    main()
