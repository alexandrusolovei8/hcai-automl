"""What-If simulator: form schema, one-row prediction and cached explanations."""

import json
from types import SimpleNamespace
from unittest import mock

import pandas as pd
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from test_experiments import make_session

from db import models
from db.database import get_db
from routers import prediction as prediction_router
from schemas import ProjectStatus
from services import automl, sample_datasets, shap_service, what_if
from services.auth_utils import create_access_token
from services.errors import UserFacingError
from services.input_checks import feature_ranges

TRAIN = pd.DataFrame(
    {
        "edad": [20, 30, 40, 50],
        "saldo": [1.5, 2.25, 3.0, 9.75],
        "ciudad": ["Lugo", "Lugo", "Vigo", "Vigo"],
        "socio": [True, False, True, True],
        "y": ["no", "sí", "no", "sí"],
    }
)


class FakePredictor:
    """Probability of "sí" grows with age; counts how often it is called."""

    label = "y"
    problem_type = "binary"
    class_labels = ["no", "sí"]

    def __init__(self):
        self.calls = 0

    def predict_proba(self, df):
        self.calls += 1
        yes = (pd.to_numeric(df["edad"]) / 100).clip(0, 1)
        return pd.DataFrame({"no": 1 - yes, "sí": yes})

    def predict(self, df):
        return self.predict_proba(df).idxmax(axis=1)


@pytest.fixture
def model_dir(tmp_path):
    TRAIN.to_csv(tmp_path / "train_sample.csv", index=False)
    ranges = feature_ranges(TRAIN, "y")
    (tmp_path / "feature_ranges.json").write_text(
        json.dumps(ranges, ensure_ascii=False), encoding="utf-8"
    )
    return str(tmp_path)


def test_form_fields_follow_the_training_types(model_dir):
    fields = {
        f["name"]: f for f in what_if.input_fields(model_dir, "y", {"edad": "Años"})
    }
    assert list(fields) == ["edad", "saldo", "ciudad", "socio"]
    age = fields["edad"]
    assert (age["kind"], age["integer"], age["default"]) == ("numeric", True, 35)
    assert (age["min"], age["max"], age["description"]) == (20, 50, "Años")
    assert fields["saldo"]["integer"] is False
    assert fields["ciudad"]["options"] == ["Lugo", "Vigo"]
    assert fields["socio"] == {
        "name": "socio",
        "description": "",
        "kind": "boolean",
        "default": True,
    }


def test_row_is_converted_and_checked(model_dir):
    fields = what_if.input_fields(model_dir, "y")
    row = what_if.build_row(
        {"edad": "33", "saldo": "2,5", "ciudad": "", "socio": "no", "extra": 1}, fields
    )
    assert list(row.columns) == ["edad", "saldo", "ciudad", "socio"]
    values = row.iloc[0]
    assert (values["edad"], values["saldo"], values["socio"]) == (33, 2.5, False)
    assert values["ciudad"] is None

    with pytest.raises(UserFacingError, match="edad"):
        what_if.build_row({"edad": "treinta"}, fields)
    with pytest.raises(UserFacingError, match="al menos un valor"):
        what_if.build_row({}, fields)


def test_explaining_the_same_case_twice_uses_the_cache(model_dir):
    predictor = FakePredictor()
    project = SimpleNamespace(model_path=model_dir)
    case = {"edad": 45, "saldo": 2.0, "ciudad": "Vigo", "socio": True}

    first = shap_service.explain_tabular_prediction(project, predictor, case)
    calls = predictor.calls
    assert shap_service.explain_tabular_prediction(project, predictor, case) == first
    assert predictor.calls == calls
    top = max(first["explanations"], key=lambda e: abs(e["contribution"]))
    assert top["feature"] == "edad"

    shap_service.explain_tabular_prediction(project, predictor, {**case, "edad": 21})
    assert predictor.calls > calls
    shap_service.forget_explanations(model_dir)
    assert not [k for k in shap_service._explanations if k[0] == model_dir]


def api_client(model_dir, problem_type="binary"):
    Session = make_session()

    def override_get_db():
        with Session() as db:
            yield db

    app = FastAPI()
    app.include_router(prediction_router.prediction_router, prefix="/datasets")
    app.dependency_overrides[get_db] = override_get_db
    with Session() as db:
        user = models.User(email="ana@example.com", experience_level="Bajo")
        db.add(user)
        db.flush()
        project = models.ProjectContext(
            name="p",
            scope="s",
            criticality="low",
            file_path="unused.csv",
            status=ProjectStatus.READY,
            model_path=model_dir,
            problem_type=problem_type,
            user_id=user.id,
        )
        db.add(project)
        db.flush()
        db.add(
            models.DataDictionary(
                project_id=project.id, column_name="y", is_target=True
            )
        )
        db.commit()
        project_id = project.id
    client = TestClient(app)
    client.cookies.set(
        "session_token",
        create_access_token({"sub": "ana@example.com", "exp_level": "Bajo"}),
    )
    return client, project_id


def test_predict_one_endpoint(model_dir):
    client, project_id = api_client(model_dir)
    with mock.patch.object(
        prediction_router, "load_cached_predictor", return_value=FakePredictor()
    ):
        schema = client.get(f"/datasets/{project_id}/input-schema")
        assert schema.status_code == 200, schema.text
        assert [f["name"] for f in schema.json()["fields"]][:2] == ["edad", "saldo"]

        url = f"/datasets/{project_id}/predict-one"
        response = client.post(
            url, json={"edad": 80, "saldo": 2, "ciudad": "Lugo", "socio": True}
        )
        assert response.status_code == 200, response.text
        data = response.json()
        assert data["prediction"] == "sí"
        assert data["probabilities"] == {"no": 0.2, "sí": 0.8}
        assert "edad" in json.dumps(data, ensure_ascii=False)
        bad = client.post(url, json={"edad": "mucha"})
        assert bad.status_code == 400 and "edad" in bad.json()["detail"]


def test_simulator_is_not_offered_for_time_series(model_dir):
    client, project_id = api_client(model_dir, problem_type="time_series")
    response = client.get(f"/datasets/{project_id}/input-schema")
    assert response.status_code == 400
    assert "series temporales" in response.json()["detail"]


@pytest.mark.slow
def test_credit_sample_end_to_end(tmp_path):
    """The bundled example: stratified split, real training, prediction, SHAP."""
    sample = sample_datasets.SAMPLES[0]
    df = pd.read_csv(sample.path)
    config = automl.TrainingConfig(
        time_limit=20, excluded_model_types=["NN_TORCH", "FASTAI", "CAT"]
    )
    train, test = automl.split_tabular(df, config, sample.target, sample.problem_type)
    automl.fit_tabular(
        train,
        test,
        sample.target,
        config,
        str(tmp_path),
        problem_type=sample.problem_type,
    )
    from autogluon.tabular import TabularPredictor

    predictor = TabularPredictor.load(str(tmp_path))
    predictor.persist()
    assert predictor.problem_type == "binary"
    fields = what_if.input_fields(str(tmp_path), sample.target)
    row = what_if.build_row({f["name"]: f["default"] for f in fields}, fields)
    result = what_if.predict_row(predictor, row, str(tmp_path))
    assert set(result["probabilities"]) == {"sí", "no"}

    explanation = shap_service.explain_tabular_prediction(
        SimpleNamespace(model_path=str(tmp_path)), predictor, row.iloc[0].to_dict()
    )
    assert len(explanation["explanations"]) == len(fields)
    print("SHAP seconds:", shap_service._measured_seconds[str(tmp_path)])
