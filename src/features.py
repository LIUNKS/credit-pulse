import numpy as np
import pandas as pd

CAT_COLS = [
    "GENERO",
    "ESTADO_CIVIL",
    "TIPO_VIVIENDA",
    "NIVEL_EDUCATIVO",
    "PEOR_CALIFICACION_RCC_ULT12M",
]

CORTE_MAP = {
    "2025-05-31": 0,
    "2025-06-30": 1,
    "2025-07-31": 2,
    "2025-08-31": 3,
    "2025-09-30": 4,
}
IS_30DAY = {
    "2025-05-31": 0,
    "2025-06-30": 1,
    "2025-07-31": 0,
    "2025-08-31": 0,
    "2025-09-30": 1,
}


def normalize_dataframe_columns(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df.columns = [str(c).lstrip("\ufeff").strip() for c in df.columns]
    rename_map = {
        col: "ANTIGUEDAD_SF"
        for col in df.columns
        if col.startswith("ANTIG") and col.endswith("EDAD_SF")
    }
    if rename_map:
        df = df.rename(columns=rename_map)
    return df


def load_csv_normalized(path: str) -> pd.DataFrame:
    df = pd.read_csv(path, encoding="utf-8-sig")
    return normalize_dataframe_columns(df)


def map_corte_index(fecha_series: pd.Series) -> pd.Series:
    """Mapea FECHA a índice mensual entero (2025-05-31 = 0), soportando cortes futuros dinámicamente."""
    mapped = fecha_series.astype(str).str.strip().map(CORTE_MAP)
    if mapped.isna().any():
        missing_mask = mapped.isna()
        dt = pd.to_datetime(fecha_series.loc[missing_mask], errors="coerce")
        dyn = (dt.dt.year - 2025) * 12 + (dt.dt.month - 5)
        mapped.loc[missing_mask] = dyn.fillna(4)
    return mapped.astype(int)


def map_is_30day(fecha_series: pd.Series) -> pd.Series:
    """Devuelve 1 si el mes de FECHA tiene 30 días, 0 en caso contrario (dinámico para fechas futuras)."""
    mapped = fecha_series.astype(str).str.strip().map(IS_30DAY)
    if mapped.isna().any():
        missing_mask = mapped.isna()
        dt = pd.to_datetime(fecha_series.loc[missing_mask], errors="coerce")
        dyn = (dt.dt.days_in_month == 30).astype(float)
        mapped.loc[missing_mask] = dyn.fillna(0.0)
    return mapped.astype(int)


def verify_submission(sub: pd.DataFrame, template: pd.DataFrame) -> None:
    assert list(sub.columns) == ["ID_REGISTRO", "PROBABILIDAD"], f"Columnas inválidas: {list(sub.columns)}"
    assert len(sub) == len(template), f"Filas distintas: {len(sub)} vs {len(template)}"
    assert (sub["ID_REGISTRO"].values == template["ID_REGISTRO"].values).all(), "ID_REGISTRO no coincide"
    assert not sub["PROBABILIDAD"].isna().any(), "Hay nulos en PROBABILIDAD"
    assert ((sub["PROBABILIDAD"] >= 0.0) & (sub["PROBABILIDAD"] <= 1.0)).all(), "PROBABILIDAD fuera de [0, 1]"


def get_corte_weights(df_sub: pd.DataFrame) -> np.ndarray:
    """
    Pondera los negativos por corte para igualar la prevalencia efectiva P(TARGET=1 | FECHA),
    evitando que el pico anómalo de jul-25 (28.4 %) sesgue particiones sensibles al mes.
    """
    sub = df_sub.reset_index(drop=True)
    y = sub["TARGET"].values
    p_glob = y.mean()
    w = np.ones(len(sub), dtype=np.float64)
    for _, idx in sub.groupby("FECHA").groups.items():
        idx_arr = np.asarray(idx)
        p_c = y[idx_arr].mean()
        w_neg = (p_c / (1.0 - p_c)) * ((1.0 - p_glob) / p_glob)
        w[idx_arr[y[idx_arr] == 0]] = w_neg
    return w


def assign_client_ids(df_all: pd.DataFrame) -> np.ndarray:
    """
    Reconstruye determinísticamente la identidad del cliente a través de los cortes (may-sep 2025)
    usando únicamente variables invariantes de corte (sin tocar TARGET ni INGRESO).
    """
    tmp = df_all[
        [
            "ID_REGISTRO",
            "FECHA",
            "GENERO",
            "EDAD",
            "ESTADO_CIVIL",
            "TIPO_VIVIENDA",
            "NIVEL_EDUCATIVO",
            "ANTIGUEDAD_SF",
            "ANTIGUEDAD_PRIMER_DESEM_ENT",
        ]
    ].copy()
    tmp["c_idx"] = map_corte_index(tmp["FECHA"])
    tmp["is_30"] = map_is_30day(tmp["FECHA"])

    ant = tmp["ANTIGUEDAD_PRIMER_DESEM_ENT"]
    ant31_raw = np.round(ant * 31)
    is_frac_nonzero = np.abs(ant - np.round(ant)) > 1e-5
    tmp["ant31_base"] = ant31_raw + np.where((tmp["is_30"] == 1) & is_frac_nonzero, 1, 0) - 31 * tmp["c_idx"]
    tmp["sf_base"] = tmp["ANTIGUEDAD_SF"] - tmp["c_idx"]

    client_ids = np.full(len(tmp), -1, dtype=np.int64)
    next_cid = 0
    pool = None
    demog_cols = ["ESTADO_CIVIL", "TIPO_VIVIENDA", "NIVEL_EDUCATIVO"]

    for c in sorted(tmp["c_idx"].unique()):
        curr = tmp[tmp["c_idx"] == c].copy()
        if pool is None:
            cids = np.arange(len(curr), dtype=np.int64)
            next_cid = len(curr)
            client_ids[curr.index.values] = cids
            curr["cid"] = cids
            pool = curr.copy()
            continue

        matched_cids = pd.Series(-1, index=curr.index, dtype=np.int64)
        curr_rem = curr.copy()
        pool_rem = pool.copy()

        for pass_id in (1, 2, 3, 4):
            if len(curr_rem) == 0 or len(pool_rem) == 0:
                break
            p, q = pool_rem, curr_rem
            if pass_id == 1:
                k = ["GENERO", "sf_base", "ant31_base", "EDAD"] + demog_cols
                p_k, q_k = p, q
            elif pass_id == 2:
                k = ["GENERO", "sf_base", "ant31_base", "_edad_k"] + demog_cols
                p_k = p.assign(_edad_k=p["EDAD"] + 1)
                q_k = q.assign(_edad_k=q["EDAD"])
            elif pass_id == 3:
                k = ["GENERO", "sf_base", "ant31_base", "EDAD"]
                p_k, q_k = p, q
            else:
                k = ["GENERO", "sf_base", "_ant2", "EDAD"] + demog_cols
                p_k = p.assign(_ant2=np.round(p["ant31_base"] / 2.0))
                q_k = q.assign(_ant2=np.round(q["ant31_base"] / 2.0))

            p_u = p_k.dropna(subset=["GENERO", "sf_base", "ant31_base"]).drop_duplicates(subset=k, keep=False)
            q_u = q_k.dropna(subset=["GENERO", "sf_base", "ant31_base"]).drop_duplicates(subset=k, keep=False)
            m = q_u[["ID_REGISTRO"] + k].merge(p_u[["cid"] + k], on=k, how="inner")
            if len(m) > 0:
                id_to_idx = pd.Series(q_u.index, index=q_u["ID_REGISTRO"])
                orig_q_idx = id_to_idx.loc[m["ID_REGISTRO"]].values
                matched_cids.loc[orig_q_idx] = m["cid"].values
                used_cids = set(m["cid"].values)
                pool_rem = pool_rem[~pool_rem["cid"].isin(used_cids)]
                curr_rem = curr_rem.drop(index=orig_q_idx)

        unmatched_idx = matched_cids[matched_cids == -1].index.values
        if len(unmatched_idx) > 0:
            matched_cids.loc[unmatched_idx] = np.arange(next_cid, next_cid + len(unmatched_idx), dtype=np.int64)
            next_cid += len(unmatched_idx)

        client_ids[curr.index.values] = matched_cids.values
        curr["cid"] = matched_cids.values
        pool = pd.concat([pool[~pool["cid"].isin(curr["cid"])], curr], ignore_index=True)

    return client_ids


def build_features(df_all: pd.DataFrame, include_panel_lags: bool = True) -> tuple[pd.DataFrame, list[str], list[str]]:
    """
    Construye variables de dominio financiero y cambios entre cortes por cliente,
    estrictamente hacia atrás en el tiempo (s <= t) y SIN tocar jamás TARGET.
    """
    X = df_all.copy()
    c_idx = map_corte_index(X["FECHA"]).astype(float)

    # 1. Corrección de drift temporal (censura jul-2006 en ANTIGUEDAD_SF) y unidades
    X["ANTIGUEDAD_SF_NORM"] = X["ANTIGUEDAD_SF"] - c_idx
    X["ANTIGUEDAD_ENT_NORM"] = np.round(X["ANTIGUEDAD_PRIMER_DESEM_ENT"] - c_idx, 1)
    avance_clip = X["AVANCE_MONTO_MAX"].clip(lower=0.0)
    X["AVANCE_MONTO_CLIP"] = avance_clip
    plazo_min_meses = X["PLAZO_MESES_MIN_ORI"] / 30.4375
    X["PLAZO_MIN_ORI_MESES"] = plazo_min_meses
    X["ANTIGUEDAD_PRIMER_DESEM_ENT"] = np.round(X["ANTIGUEDAD_PRIMER_DESEM_ENT"] * 4.0) / 4.0

    # 2. Descomposición exacta de desfase RCC (1 mes) vs saldo vigente actual
    saldo_ent_rcc_1m = X["SALCAP_TOT_RCC"] * (X["SOW_ENT"] / 100.0)
    saldo_otras_rcc = (X["SALCAP_TOT_RCC"] - saldo_ent_rcc_1m).clip(lower=0.0)
    delta_saldo_ent_1m = X["SALDO_VIGENTE"] - saldo_ent_rcc_1m
    amort_impl = (-delta_saldo_ent_1m).clip(lower=0.0)

    X["SALDO_ENT_RCC_1M"] = saldo_ent_rcc_1m
    X["SALDO_OTRAS_RCC"] = saldo_otras_rcc
    X["DELTA_SALDO_ENT_1M"] = delta_saldo_ent_1m
    X["RATIO_SALDO_ENT_1M"] = (X["SALDO_VIGENTE"] + 10.0) / (saldo_ent_rcc_1m + 10.0)
    X["AMORT_MENSUAL_ENT_IMPL"] = amort_impl

    # 3. Capacidad de pago, cuotas estimadas y razones deuda/ingreso
    inc = X["INGRESO"].clip(lower=1.0)
    X["DEUDA_TOT_INGRESO"] = X["SALCAP_TOT_RCC"] / inc
    X["DEUDA_ENT_INGRESO"] = X["SALDO_VIGENTE"] / inc
    X["DEUDA_OTRAS_INGRESO"] = saldo_otras_rcc / inc
    X["TARJETA_INGRESO"] = X["MTOUSO_TARJETA_RCC"] / inc
    X["CONSUMO_3M_INGRESO"] = X["SALDO_CONSUMO_PROM_RCC_ULT3M"] / inc
    X["CONVENIO_12M_INGRESO"] = X["SALDO_CONVENIO_PROM_RCC_ULT12M"] / inc
    X["TICKET_INGRESO"] = X["TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL"] / inc
    X["PROM_INC_INGRESO"] = X["PROM_INC_RCC_ULT60M"] / inc
    X["AMORT_IMPL_INGRESO"] = amort_impl / inc

    tasa_mensual = ((1.0 + X["TASA_MAXIMA_ACTUAL_ENT"].clip(lower=0.0) / 100.0) ** (1.0 / 12.0)) - 1.0
    n_pend = X["MESES_PENDIENTES_MAX"].clip(lower=1.0)
    factor_frances = np.where(
        tasa_mensual > 1e-5,
        (tasa_mensual * (1.0 + tasa_mensual) ** n_pend) / (((1.0 + tasa_mensual) ** n_pend) - 1.0),
        1.0 / n_pend,
    )
    cuota_est_ent = X["SALDO_VIGENTE"] * factor_frances
    X["CUOTA_EST_ENT"] = cuota_est_ent
    X["CUOTA_EST_INGRESO"] = cuota_est_ent / inc

    # 4. Ciclo de vida del crédito: saldo/monto desembolsado y cuotas pagadas/plazo
    X["SALDO_ENTRE_MONTO_DESEM"] = X["SALDO_VIGENTE"] / (X["MONTO_DESEMBOLSADO_ENT"] + 1.0)
    monto_act_est = X["TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL"] * X["NRO_CREDITOS_ACTUAL_ENT"].clip(lower=1.0)
    X["SALDO_ENTRE_MONTO_ACT_EST"] = X["SALDO_VIGENTE"] / (monto_act_est + 1.0)

    plazo_tot_impl = X["NRO_CUO_PAG_MIN"] + X["MESES_PENDIENTES_MAX"]
    X["PLAZO_TOT_IMPL"] = plazo_tot_impl
    X["CUO_PAG_ENTRE_PLAZO_IMPL"] = X["NRO_CUO_PAG_MIN"] / (plazo_tot_impl + 0.1)
    X["CUO_PAG_ENTRE_PLAZO_PROM"] = X["NRO_CUO_PAG_MIN"] / (X["PLAZO_PROM_MESES_ENT"] + 0.1)
    X["MESES_VIG_ENTRE_PLAZO_MIN"] = X["MESES_VIG_CREORI_MIN"] / (plazo_min_meses + 0.1)
    X["DIFF_AVANCE_CUO_MONTO"] = X["AVANCE_CUO_TOT"] - avance_clip
    X["GAP_MESES_VIG_CUO_PAG"] = X["MESES_VIG_CREORI_MIN"] - X["NRO_CUO_PAG_MIN"]

    # 5. Estructura competitiva RCC, razones de apilamiento PROM_INC_RCC_ULT60M e interacciones clave
    nro_tot = X["NROENT_TOT_RCC"].clip(lower=0.0)
    nro_otras = (nro_tot - 1.0).clip(lower=0.0)
    prom_inc = X["PROM_INC_RCC_ULT60M"].clip(lower=1.0)
    salcap = X["SALCAP_TOT_RCC"] + 1.0

    X["NROENT_OTRAS_RCC"] = nro_otras
    X["RATIO_ENT_CONSUMO_TOT"] = X["NROENT_DIR_CONSUMO_RCC_3M"] / (nro_tot + 0.1)
    X["RATIO_ENT_TARJ_TOT"] = X["NROENT_USO_TARJ_RCC"] / (nro_tot + 0.1)
    X["DIFF_ENT_CONSUMO_TARJ"] = X["NROENT_DIR_CONSUMO_RCC_3M"] - X["NROENT_USO_TARJ_RCC"]
    X["NROENT_ENTRE_SOW"] = X["NROENT_DIR_CONSUMO_RCC_3M"] / (X["SOW_ENT"] + 5.0)

    salcap_prom_inc = X["SALCAP_TOT_RCC"] / prom_inc
    X["SALCAP_ENTRE_PROM_INC"] = salcap_prom_inc
    X["OTRAS_ENTRE_PROM_INC"] = saldo_otras_rcc / prom_inc
    X["CONSUMO3M_ENTRE_PROM_INC"] = X["SALDO_CONSUMO_PROM_RCC_ULT3M"] / prom_inc
    X["TARJ_ENTRE_PROM_INC"] = X["MTOUSO_TARJETA_RCC"] / prom_inc
    X["PROM_INC_POR_ENT"] = prom_inc / (nro_tot + 0.5)
    X["NROENT_X_STACK_INC"] = X["NROENT_DIR_CONSUMO_RCC_3M"] * np.log1p(salcap_prom_inc.clip(lower=0.0))
    X["TASA_ACT_X_NROENT"] = X["TASA_MAXIMA_ACTUAL_ENT"] * X["NROENT_DIR_CONSUMO_RCC_3M"]
    X["TASA_ACT_X_LOG_OTRAS"] = X["TASA_MAXIMA_ACTUAL_ENT"] * np.log1p(saldo_otras_rcc)

    salcap_3m_ago = X["SALCAP_TOT_RCC"] / (X["RATIOSALDO_RCC_3M"].clip(lower=1.0) / 100.0)
    X["DELTA_3M_ENTRE_PROM_INC"] = (X["SALCAP_TOT_RCC"] - salcap_3m_ago) / prom_inc

    X["SALDO_POR_ENT_RCC"] = X["SALCAP_TOT_RCC"] / (nro_tot + 0.1)
    X["SALDO_OTRAS_POR_ENT"] = saldo_otras_rcc / (nro_otras + 0.1)
    X["TARJETA_POR_ENT_TARJ"] = X["MTOUSO_TARJETA_RCC"] / (X["NROENT_USO_TARJ_RCC"] + 0.1)
    X["SHARE_TARJETA_RCC"] = X["MTOUSO_TARJETA_RCC"] / salcap
    X["SHARE_CONSUMO_3M_RCC"] = X["SALDO_CONSUMO_PROM_RCC_ULT3M"] / salcap
    X["SHARE_CONVENIO_12M_RCC"] = X["SALDO_CONVENIO_PROM_RCC_ULT12M"] / salcap
    X["SHARE_OTROS_TIPOS_RCC"] = (
        X["SALCAP_TOT_RCC"] - X["SALDO_CONSUMO_PROM_RCC_ULT3M"] - X["SALDO_CONVENIO_PROM_RCC_ULT12M"]
    ) / salcap

    X["DELTA_CMAC_SHARE_3M"] = X["SALDO_CMAC_ENTRE_SALDOTOT"] - X["SALDO_CMAC_ENTRE_SALDOTOT_3M"]
    X["SALDO_CMAC_SOLES"] = X["SALCAP_TOT_RCC"] * (X["SALDO_CMAC_ENTRE_SALDOTOT"] / 100.0)

    # Velocidad histórica de desembolsos, tasas y volatilidad
    ventana_ent = np.minimum(X["ANTIGUEDAD_PRIMER_DESEM_ENT"], 60.0).clip(lower=1.0)
    X["FREQ_DESEM_ENT_60M"] = X["NRO_DESEMBOLSOS_ENT_ULT60M"] / ventana_ent
    X["MESES_POR_DESEM_ENT"] = ventana_ent / (X["NRO_DESEMBOLSOS_ENT_ULT60M"] + 0.1)
    X["RATIO_MESES_ACTIVO_60M"] = X["NRO_MESES_ACTIVO_ENT_ULT60M"] / ventana_ent
    X["RATIO_DESEM_POR_PROD"] = X["NRO_DESEMBOLSOS_ENT_ULT60M"] / (X["NRO_PRODUCTOS_ENT_ULTTOTAL"] + 0.1)
    X["RATIO_ANT_ENT_SF"] = X["ANTIGUEDAD_PRIMER_DESEM_ENT"] / (X["ANTIGUEDAD_SF"] + 1.0)
    X["EDAD_INGRESO_SF"] = X["EDAD"] - (X["ANTIGUEDAD_SF"] / 12.0)

    X["SPREAD_TASA_ACT_MIN"] = X["TASA_MAXIMA_ACTUAL_ENT"] - X["TASA_MIN_ENT"]
    X["SPREAD_TASA_MAX_ACT"] = X["TASA_MAX_ENT"] - X["TASA_MAXIMA_ACTUAL_ENT"]
    X["SPREAD_TASA_MAX_MIN"] = X["TASA_MAX_ENT"] - X["TASA_MIN_ENT"]
    X["RATIO_STD_6M_12M"] = X["SALDO_STDDEV_ENT_ULT6M"] / (X["SALDO_STDDEV_ENT_ULT12M"] + 1.0)
    X["RATIO_STD_6M_24M"] = X["SALDO_STDDEV_ENT_ULT6M"] / (X["SALDO_STDDEV_ENT_ULT24M"] + 1.0)
    X["RATIO_STD_12M_60M"] = X["SALDO_STDDEV_ENT_ULT12M"] / (X["SALDO_STDDEV_ENT_ULT60M"] + 1.0)
    X["RATIO_CV_6M_24M"] = X["SALDO_COEF_VAR_ENT_ULT6M"] / (X["SALDO_COEF_VAR_ENT_ULT24M"] + 1e-4)
    X["RATIO_CV_6M_TOT"] = X["SALDO_COEF_VAR_ENT_ULT6M"] / (X["SALDO_COEF_VAR_ENT_ULTTOTAL"] + 1e-4)

    drop_cols = {"ID_REGISTRO", "FECHA", "TARGET", "cid", "ANTIGUEDAD_SF"}

    # 6. Cambios entre cortes consecutivos por cliente (c-1 -> c)
    if include_panel_lags and "cid" in X.columns:
        X["_c_idx"] = c_idx
        X_sorted = X.sort_values(["cid", "_c_idx"])
        prev_c = X_sorted.groupby("cid")["_c_idx"].shift(1)
        is_consec = (X_sorted["_c_idx"] - prev_c) == 1.0

        lag_vars = [
            "NROENT_DIR_CONSUMO_RCC_3M",
            "MTOUSO_TARJETA_RCC",
            "SALCAP_TOT_RCC",
            "SOW_ENT",
            "SALDO_VIGENTE",
            "SALDO_OTRAS_RCC",
            "SALDO_CONSUMO_PROM_RCC_ULT3M",
            "RATIOSALDO_RCC_3M",
            "AVANCE_MONTO_CLIP",
            "SHARE_TARJETA_RCC",
            "RATIO_SALDO_ENT_1M",
        ]
        new_lag_cols = {}
        for v in lag_vars:
            prev_val = X_sorted.groupby("cid")[v].shift(1)
            prev_val = np.where(is_consec, prev_val, np.nan)
            new_lag_cols[f"D1_{v}"] = X_sorted[v].values - prev_val

        prev_salcap = np.where(is_consec, X_sorted.groupby("cid")["SALCAP_TOT_RCC"].shift(1), np.nan)
        prev_tarj = np.where(is_consec, X_sorted.groupby("cid")["MTOUSO_TARJETA_RCC"].shift(1), np.nan)
        new_lag_cols["R1_SALCAP_TOT_RCC"] = (X_sorted["SALCAP_TOT_RCC"].values + 10.0) / (prev_salcap + 10.0)
        new_lag_cols["R1_MTOUSO_TARJETA"] = (X_sorted["MTOUSO_TARJETA_RCC"].values + 10.0) / (prev_tarj + 10.0)

        lag_df = pd.DataFrame(new_lag_cols, index=X_sorted.index).loc[X.index]
        X = pd.concat([X.drop(columns=["_c_idx"]), lag_df], axis=1)

    feature_cols = [c for c in X.columns if c not in drop_cols]
    cat_cols = [c for c in CAT_COLS if c in feature_cols]
    return X, feature_cols, cat_cols
