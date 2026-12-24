"""Project lifecycle around training: samples, names, running list, deletion."""

import pandas as pd
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from test_experiments import add_project, make_session

from db import models
from db.database import get_db
from routers.dataset import project_router
from services import dataset_training, sample_datasets, uploads
from services.auth_utils import create_access_token


@pytest.fixture
def world(tmp_path, monkeypatch):
    """API on an in-memory database with its files under ``tmp_path``."""
    monkeypatch.setattr(uploads, "USER_DATASETS_DIR", tmp_path / "user_datasets")
    monkeypatch.setattr(dataset_training, "BASE_DIR", tmp_path)
    Session = make_session()

    def override_get_db():
        with Session() as db:
            yield db

    app = FastAPI()
    app.include_router(project_router, prefix="/dataset")
    app.dependency_overrides[get_db] = override_get_db
    with Session() as db:
        user = models.User(email="ana@example.com", experience_level="Alto")
        db.add(user)
        db.commit()
        user_id = user.id
    client = TestClient(app)
    client.cookies.set(
        "session_token",
        create_access_token({"sub": "ana@example.com", "exp_level": "Alto"}),
    )
    return client, Session, user_id, tmp_path


def make_files(root, user_id, project_id):
    dataset = root / "user_datasets" / f"user_{user_id}" / f"{'a' * 32}.csv"
    dataset.parent.mkdir(parents=True, exist_ok=True)
    dataset.write_text("x\n1\n")
    model = root / "user_models" / f"project_{project_id}" / "experiment_1"
    model.mkdir(parents=True)
    (model / "metrics.json").write_text("{}")
    return dataset, model


def test_delete_removes_rows_models_and_upload(world):
    client, Session, user_id, root = world
    with Session() as db:
        project = add_project(db, user_id)
        project_id = project.id
        dataset, model = make_files(root, user_id, project_id)
        project.file_path = str(dataset)
        db.add(
            models.Experiment(
                project_id=project_id, status="ready", config={}, model_path=str(model)
            )
        )
        db.commit()

    assert client.delete(f"/dataset/{project_id}").status_code == 204
    assert client.get(f"/dataset/{project_id}/status").status_code == 404
    assert not dataset.exists()
    assert not model.parent.exists()
    with Session() as db:
        assert db.query(models.Experiment).count() == 0
        assert db.query(models.DataDictionary).count() == 0


def test_delete_is_refused_while_training(world):
    client, Session, user_id, _ = world
    with Session() as db:
        project_id = add_project(db, user_id).id
        db.add(models.Experiment(project_id=project_id, status="training", config={}))
        db.commit()

    response = client.delete(f"/dataset/{project_id}")
    assert response.status_code == 409
    assert "Cancela el entrenamiento" in response.json()["detail"]
    assert client.get(f"/dataset/{project_id}/status").status_code == 200


def test_delete_never_touches_shared_or_foreign_files(world):
    client, Session, user_id, root = world
    outside = root / "elsewhere.csv"
    outside.write_text("x\n1\n")
    with Session() as db:
        first = add_project(db, user_id)
        dataset, _ = make_files(root, user_id, first.id)
        first.file_path = str(dataset)
        first.test_file_path = str(outside)
        second = add_project(db, user_id, file_path=str(dataset))
        db.commit()
        first_id, second_id = first.id, second.id

    assert client.delete(f"/dataset/{first_id}").status_code == 204
    assert dataset.exists() and outside.exists()
    assert client.delete(f"/dataset/{second_id}").status_code == 204
    assert not dataset.exists()


@pytest.mark.parametrize("name", ["", "   "])
def test_project_needs_a_name(world, name):
    client, *_ = world
    body = {
        "name": name,
        "scope": "s",
        "criticality": "low",
        "file_path": "",
        "openml_task_id": 31,
        "columns": [],
    }
    assert client.post("/dataset/save-configuration", json=body).status_code == 422


def test_active_trainings_lists_only_running_ones(world):
    client, Session, user_id, _ = world
    with Session() as db:
        other = models.User(email="bob@example.com", experience_level="Bajo")
        db.add(other)
        db.flush()
        mine, theirs = add_project(db, user_id), add_project(db, other.id)
        db.add_all(
            [
                models.Experiment(project_id=mine.id, status="ready", config={}),
                models.Experiment(project_id=mine.id, status="training", config={}),
                models.Experiment(project_id=theirs.id, status="training", config={}),
            ]
        )
        db.commit()
        mine_id = mine.id

    [running] = client.get("/dataset/active-trainings").json()
    assert (running["project_id"], running["status"]) == (mine_id, "training")


@pytest.mark.parametrize("sample", sample_datasets.SAMPLES, ids=lambda s: s.key)
def test_bundled_sample_matches_its_description(sample):
    df = pd.read_csv(sample.path)
    assert list(df.columns) == list(sample.columns)
    assert len(df) == sample.rows
    assert not df.isna().any().any()
    assert {sample.target, *sample.id_columns} <= set(df.columns)


def test_sample_can_be_loaded_and_saved_as_a_project(world):
    client, *_ = world
    listed = client.get("/dataset/samples").json()
    assert [s["key"] for s in listed] == [s.key for s in sample_datasets.SAMPLES]

    loaded = client.post("/dataset/samples/riesgo_crediticio/load")
    assert loaded.status_code == 200, loaded.text
    data = loaded.json()
    assert [c["column_name"] for c in data["columns"] if c["is_target"]] == ["impago"]
    saved = client.post(
        "/dataset/save-configuration",
        json={
            key: data[key]
            for key in (
                "name",
                "scope",
                "criticality",
                "file_path",
                "problem_type",
                "columns",
            )
        },
    )
    assert saved.status_code == 200, saved.text
    assert client.post("/dataset/samples/otro/load").status_code == 404
