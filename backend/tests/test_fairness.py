"""Fairness metrics against values computed by hand, and group analysis on a
synthetic dataset with a planted biased group."""

import numpy as np
import pandas as pd
import pytest

from services.fairness import (
    demographic_parity_difference,
    equal_opportunity_difference,
    group_report,
    load_groups,
    selection_rates,
    snapshot_groups,
    true_positive_rates,
)

# Tiny dataset, 8 rows, two groups:
#   group a: y_true 1 1 0 0   y_pred 1 0 1 0  -> selection 2/4, TPR 1/2
#   group b: y_true 1 1 1 0   y_pred 1 1 1 1  -> selection 4/4, TPR 3/3
GROUPS = ["a", "a", "a", "a", "b", "b", "b", "b"]
Y_TRUE = [1, 1, 0, 0, 1, 1, 1, 0]
Y_PRED = [1, 0, 1, 0, 1, 1, 1, 1]


def test_selection_rates_by_hand():
    assert selection_rates(Y_PRED, GROUPS, 1) == {"a": 0.5, "b": 1.0}


def test_demographic_parity_difference_by_hand():
    assert demographic_parity_difference(Y_PRED, GROUPS, 1) == pytest.approx(0.5)


def test_true_positive_rates_by_hand():
    assert true_positive_rates(Y_TRUE, Y_PRED, GROUPS, 1) == {"a": 0.5, "b": 1.0}


def test_equal_opportunity_difference_by_hand():
    assert equal_opportunity_difference(Y_TRUE, Y_PRED, GROUPS, 1) == pytest.approx(0.5)


def test_identical_groups_are_fair():
    groups = ["a", "a", "b", "b"]
    assert demographic_parity_difference([1, 0, 1, 0], groups, 1) == 0
    assert equal_opportunity_difference([1, 0, 1, 0], [1, 0, 1, 0], groups, 1) == 0


def test_group_without_real_positives_is_left_out_of_tpr():
    groups = ["a", "a", "b", "b"]
    assert true_positive_rates([1, 1, 0, 0], [1, 0, 0, 1], groups, 1) == {"a": 0.5}
    assert equal_opportunity_difference([1, 1, 0, 0], [1, 0, 0, 1], groups, 1) is None


def test_single_group_has_no_difference():
    assert demographic_parity_difference([1, 0], ["a", "a"], 1) is None


@pytest.fixture
def planted(tmp_path):
    """400 rows; the model is right 95 % of the time except for region "sur",
    where it is right 60 % of the time and almost never says "sí"."""
    rng = np.random.default_rng(1)
    n = 400
    region = rng.choice(["norte", "centro", "sur"], n, p=[0.4, 0.4, 0.2])
    edad = rng.integers(18, 80, n)
    y_true = rng.choice(["sí", "no"], n)
    right = np.where(region == "sur", rng.random(n) < 0.6, rng.random(n) < 0.95)
    y_pred = np.where(right, y_true, np.where(y_true == "sí", "no", "sí"))
    y_pred = np.where(
        (region == "sur") & (y_true == "sí") & (rng.random(n) < 0.5), "no", y_pred
    )
    df = pd.DataFrame(
        {
            "region": region,
            "edad": edad,
            "cliente": [f"c{i}" for i in range(n)],
            "compra": y_true,
        }
    )
    train, test = df.iloc[:200], df.iloc[200:]
    kept = snapshot_groups(train, test, "compra", y_pred[200:], tmp_path)
    return tmp_path, kept


def test_snapshot_keeps_group_columns_and_suggests_sensitive_ones(planted):
    path, kept = planted
    assert kept == ["region", "edad"]  # "cliente" has too many values
    frame, meta = load_groups(path)
    assert meta["suggested"] == ["edad"]
    assert len(meta["columns"]["edad"]["bins"]) == 5  # quartiles of train
    assert frame["edad"].nunique() <= 4


def test_planted_biased_group_is_the_worst(planted):
    path, _ = planted
    frame, meta = load_groups(path)
    report = group_report(frame, meta, "region", "binary", positive_class="sí")
    worst = [g["group"] for g in report["groups"] if g["worst"]]
    assert worst == ["sur"]
    assert report["demographic_parity_difference"] > 0.1
    assert report["equal_opportunity_difference"] > 0.2
    by_group = {g["group"]: g for g in report["groups"]}
    assert by_group["sur"]["metric"] < by_group["norte"]["metric"]
    assert sum(g["train_rows"] for g in report["groups"]) == 200
    assert sum(g["test_rows"] for g in report["groups"]) == 200


def test_small_groups_are_never_called_worst(tmp_path):
    train = pd.DataFrame({"g": ["a"] * 50 + ["b"] * 50 + ["c"] * 3, "y": [1] * 103})
    test = train.copy()
    y_pred = [1] * 100 + [0] * 3  # group c (3 rows) is always wrong
    snapshot_groups(train, test, "y", y_pred, tmp_path)
    frame, meta = load_groups(tmp_path)
    report = group_report(frame, meta, "g", "binary", positive_class="1")
    c = next(g for g in report["groups"] if g["group"] == "c")
    assert c["small"] and not c["worst"]
    assert not any(g["worst"] for g in report["groups"])  # a and b tie


def test_regression_uses_error_and_worst_is_highest(tmp_path):
    train = pd.DataFrame({"g": ["a"] * 20 + ["b"] * 20, "y": [10.0] * 40})
    y_pred = [10.0] * 20 + [14.0] * 20
    snapshot_groups(train, train, "y", y_pred, tmp_path)
    frame, meta = load_groups(tmp_path)
    report = group_report(frame, meta, "g", "regression")
    assert report["metric"] == "mae"
    assert [g["group"] for g in report["groups"] if g["worst"]] == ["b"]
    assert report["demographic_parity_difference"] is None


def test_unknown_column_is_rejected(planted):
    path, _ = planted
    frame, meta = load_groups(path)
    with pytest.raises(KeyError):
        group_report(frame, meta, "cliente", "binary", positive_class="sí")


def test_test_file_read_as_float_still_matches_an_int_model(tmp_path):
    # Review finding: a test target with one empty cell is read as float
    # (1.0), predictions are int (1); both must compare equal.
    train = pd.DataFrame({"g": [1, 2] * 15, "y": [1, 0] * 15})
    test = pd.DataFrame({"g": [1.0, 2.0] * 6, "y": [1.0, 0.0] * 5 + [1.0, np.nan]})
    y_pred = [1, 0] * 6  # every prediction right
    snapshot_groups(train, test, "y", y_pred, tmp_path)
    frame, meta = load_groups(tmp_path)
    assert len(frame) == 11  # the row without a true value is dropped
    report = group_report(frame, meta, "g", "binary", positive_class=1)
    assert {g["group"] for g in report["groups"]} == {"1", "2"}
    assert all(g["metric"] == 1.0 for g in report["groups"])
    assert all(g["train_rows"] == 15 for g in report["groups"])


def test_equal_opportunity_ignores_groups_with_few_real_positives():
    groups = ["a"] * 12 + ["b"] * 12
    y_true = [1] * 12 + [1] + [0] * 11  # group b has a single real positive
    y_pred = [1] * 12 + [0] * 12  # ...which the model misses: TPR 0 by chance
    assert equal_opportunity_difference(y_true, y_pred, groups, 1) == 1.0
    assert (
        equal_opportunity_difference(y_true, y_pred, groups, 1, min_positives=10)
        is None
    )


def test_sensitive_column_with_many_values_keeps_top_groups_and_others(tmp_path):
    countries = [f"país{i}" for i in range(30)]
    train = pd.DataFrame(
        {"pais": countries * 4, "otro": countries * 4, "y": [1, 0] * 60}
    )
    kept = snapshot_groups(train, train, "y", [1, 0] * 60, tmp_path)
    assert kept == ["pais"]  # a non-sensitive column with 30 values is not a group
    frame, _ = load_groups(tmp_path)
    assert frame["pais"].nunique() == 12
    assert "otros" in set(frame["pais"])
