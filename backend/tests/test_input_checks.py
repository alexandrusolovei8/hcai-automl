"""Per-prediction confidence, the time-series band and out-of-range warnings."""

import os

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

import pandas as pd  # noqa: E402

from services.input_checks import (  # noqa: E402
    feature_ranges,
    load_feature_ranges,
    out_of_range,
    write_feature_ranges,
)
from services.prediction import (  # noqa: E402
    _format_tabular_predictions,
    _format_timeseries_predictions,
    confidence_of,
)

TRAIN = pd.DataFrame(
    {
        "edad": [20, 35, 60],
        "ciudad": ["Madrid", "Bilbao", "Madrid"],
        "activo": [True, False, True],
        "compra": ["sí", "no", "sí"],
    }
)


def test_ranges_keep_numeric_bounds_and_known_categories():
    ranges = feature_ranges(TRAIN, "compra")
    assert ranges["edad"] == {"kind": "numeric", "min": 20.0, "max": 60.0}
    assert ranges["ciudad"] == {"kind": "categorical", "values": ["Bilbao", "Madrid"]}
    assert "compra" not in ranges and "activo" not in ranges


def test_ranges_round_trip(tmp_path):
    write_feature_ranges(TRAIN, "compra", tmp_path)
    assert load_feature_ranges(tmp_path) == feature_ranges(TRAIN, "compra")
    assert load_feature_ranges(tmp_path / "missing") is None


def test_out_of_range_notes_each_unseen_value_per_row():
    rows = pd.DataFrame(
        {"edad": [30, 85, None], "ciudad": ["Madrid", "Sevilla", "Bilbao"]}
    )
    notes = out_of_range(rows, feature_ranges(TRAIN, "compra"))
    assert notes[0] == []
    assert len(notes[1]) == 2
    assert "85" in notes[1][0] and "20 a 60" in notes[1][0]
    assert "Sevilla" in notes[1][1]
    assert notes[2] == []  # empty values are not out of range


def test_confidence_is_the_top_probability_and_flags_coin_flips():
    proba = pd.DataFrame({"no": [0.9, 0.45], "sí": [0.1, 0.55]})
    confidence, low = confidence_of(proba, ["no", "sí"])
    assert confidence == [0.9, 0.55]
    assert low == [False, True]


def test_multiclass_bar_is_lower():
    proba = pd.DataFrame({"a": [0.52], "b": [0.3], "c": [0.18]})
    assert confidence_of(proba, ["a"])[1] == [False]


def test_confidence_is_of_the_predicted_class_with_a_calibrated_threshold():
    # Threshold moved to 0.3: P(sí) = 0.35 is predicted "sí", with 35 % confidence.
    proba = pd.DataFrame({"no": [0.65], "sí": [0.35]})
    assert confidence_of(proba, ["sí"]) == ([0.35], [True])


def test_tabular_rows_carry_confidence_and_notes():
    rows = _format_tabular_predictions(
        pd.Series(["sí"]),
        pd.DataFrame({"edad": [85]}),
        pd.DataFrame({"no": [0.42], "sí": [0.58]}),
        [["fuera de rango"]],
    )
    assert rows[0].confidence == 0.58
    assert rows[0].low_confidence is True
    assert rows[0].out_of_range == ["fuera de rango"]


def test_regression_rows_have_no_confidence():
    rows = _format_tabular_predictions(pd.Series([3.2]), pd.DataFrame({"x": [1]}))
    assert rows[0].confidence is None and rows[0].low_confidence is False


def test_time_series_rows_carry_the_80_percent_band():
    forecast = pd.DataFrame(
        {
            "item_id": ["A"],
            "timestamp": ["2026-01-01"],
            "mean": [10.0],
            "0.1": [8.0],
            "0.9": [12.5],
        }
    )
    row = _format_timeseries_predictions(forecast)[0]
    assert (row.lower, row.upper) == (8.0, 12.5)
