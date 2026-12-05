import glob
import os
import pandas as pd
import numpy as np


def main():
    template = pd.read_csv("data/plantilla_envio.csv", encoding="utf-8")
    files = sorted(glob.glob(os.path.join("output", "envio_*.csv")))
    assert len(files) > 0, "No se encontraron archivos de envío en output/"

    preds_dict = {}
    print(f"Plantilla: {len(template)} filas | ID_REGISTRO primero={template['ID_REGISTRO'].iloc[0]}, último={template['ID_REGISTRO'].iloc[-1]}\n")
    for f in files:
        sub = pd.read_csv(f, encoding="utf-8")
        assert list(sub.columns) == ["ID_REGISTRO", "PROBABILIDAD"], f"{f}: columnas incorrectas {list(sub.columns)}"
        assert len(sub) == len(template), f"{f}: longitud {len(sub)} != {len(template)}"
        assert (sub["ID_REGISTRO"].values == template["ID_REGISTRO"].values).all(), f"{f}: ID_REGISTRO no coincide"
        assert not sub["PROBABILIDAD"].isna().any(), f"{f}: contiene nulos"
        assert np.isfinite(sub["PROBABILIDAD"].values).all(), f"{f}: contiene infinitos"
        p = sub["PROBABILIDAD"]
        assert (p >= 0.0).all() and (p <= 1.0).all(), f"{f}: valores fuera de [0, 1]"
        bname = os.path.basename(f)
        preds_dict[bname] = p.values
        print(f"[OK] {bname:30s} | n={len(sub)} | min={p.min():.5f} | mean={p.mean():.5f} | p50={p.median():.5f} | max={p.max():.5f}")

    if len(preds_dict) > 1:
        corr = pd.DataFrame(preds_dict).corr(method="spearman").round(4)
        print("\nCorrelación de rangos (Spearman) entre envíos:")
        print(corr.to_string())


if __name__ == "__main__":
    main()
