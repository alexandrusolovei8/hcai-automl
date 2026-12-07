"""Each data-quality warning fires exactly once on a fixture made to trigger it,
and never on a clean dataset."""

import numpy as np
import pandas as pd
import pytest

from services.data_quality import profile_dataset

ROWS = 200


def clean_frame() -> pd.DataFrame:
    rng = np.random.default_rng(0)
    return pd.DataFrame(
        {
            "edad": rng.normal(40, 10, ROWS).round(),
            "ingresos": rng.normal(2000, 300, ROWS),
            "ciudad": rng.choice(["Madrid", "Santander", "Bilbao"], ROWS),
            "compra": rng.choice(["sí", "no"], ROWS),
        }
    )


def codes(report: dict) -> list[tuple[str, str]]:
    return [(w["code"], w["column"]) for w in report["warnings"]]


def test_clean_dataset_has_no_warnings():
    report = profile_dataset(clean_frame(), target="compra", problem_type="binary")
    assert report["warnings"] == []
    assert report["rows"] == ROWS
    assert {c["name"]: c["kind"] for c in report["columns"]}["ciudad"] == "categorical"


def test_nulls_warn_once_and_suggest_dropping_when_severe():
    df = clean_frame()
    df.loc[: ROWS * 0.6, "ingresos"] = np.nan
    report = profile_dataset(df, target="compra")
    assert codes(report) == [("nulls", "ingresos")]
    assert report["warnings"][0]["severity"] == "warning"
    assert "excluirla" in report["warnings"][0]["action"]


def test_few_nulls_stay_silent():
    df = clean_frame()
    df.loc[:5, "ingresos"] = np.nan  # 3 %
    assert profile_dataset(df, target="compra")["warnings"] == []


def test_imbalanced_target_warns_once_with_the_minority_share():
    df = clean_frame()
    df["compra"] = ["sí"] * 20 + ["no"] * (ROWS - 20)
    report = profile_dataset(df, target="compra", problem_type="binary")
    assert codes(report) == [("imbalance", "compra")]
    assert "10 %" in report["warnings"][0]["message"]


def test_regression_target_is_not_checked_for_imbalance():
    df = clean_frame()
    report = profile_dataset(df, target="ingresos", problem_type="regression")
    assert report["warnings"] == []


def test_rare_categories_warn_once_per_column():
    df = clean_frame()
    df.loc[:3, "ciudad"] = "Laredo"  # 2 %
    report = profile_dataset(df, target="compra")
    assert codes(report) == [("rare_categories", "ciudad")]
    assert "Laredo" in report["warnings"][0]["message"]


def test_free_text_is_not_treated_as_categories():
    df = clean_frame()
    df["comentario"] = [f"texto {i % 120}" for i in range(ROWS)]
    assert ("rare_categories", "comentario") not in codes(profile_dataset(df))


def test_outliers_warn_once():
    df = clean_frame()
    df.loc[:5, "ingresos"] = 1_000_000
    report = profile_dataset(df, target="compra")
    assert codes(report) == [("outliers", "ingresos")]


@pytest.mark.parametrize(
    "column",
    [
        [f"c-{i:04d}" for i in range(ROWS)],  # text key
        list(range(1000, 1000 + ROWS)),  # integer counter
    ],
)
def test_likely_id_columns_warn_once(column):
    df = clean_frame()
    df.insert(0, "cliente", column)
    report = profile_dataset(df, target="compra")
    assert codes(report) == [("likely_id", "cliente")]
    assert report["warnings"][0]["action"].endswith("Exclúyela del entrenamiento.")


def test_columns_the_user_marked_get_no_warnings():
    df = clean_frame()
    df.insert(0, "cliente_id", range(ROWS))
    report = profile_dataset(df, target="compra", skip_columns=("cliente_id",))
    assert report["warnings"] == []


def test_tiny_datasets_only_get_numbers():
    df = clean_frame().head(10)
    df.loc[:5, "ingresos"] = np.nan
    report = profile_dataset(df, target="compra")
    assert report["too_small"] is True
    assert report["warnings"] == []
    assert report["columns"][1]["nulls"] == 6
