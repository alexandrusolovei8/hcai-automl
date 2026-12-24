"""The glossary is never empty and never overwrites edited terms."""

from fastapi import FastAPI
from fastapi.testclient import TestClient
from test_experiments import make_session

from db import models
from db.database import get_db
from db.seed import GLOSSARY, seed_glossary
from routers.glossary import glossary_router
from services.auth_utils import create_access_token


def test_seed_fills_every_level_once():
    with make_session()() as db:
        seed_glossary(db)
        seed_glossary(db)
        for level in ("Bajo", "Medio", "Alto"):
            terms = db.query(models.Glossary).filter_by(expert_level=level).all()
            assert len(terms) == len(GLOSSARY)
            assert all(term.definition for term in terms)


def test_seed_keeps_a_level_that_already_has_terms():
    with make_session()() as db:
        db.add(models.Glossary(term="Mío", definition="x", expert_level="Bajo"))
        db.commit()
        seed_glossary(db)
        low = db.query(models.Glossary).filter_by(expert_level="Bajo").all()
        assert [term.term for term in low] == ["Mío"]
        assert db.query(models.Glossary).filter_by(expert_level="Alto").count() > 0


def test_endpoint_defaults_to_the_users_level():
    Session = make_session()
    with Session() as db:
        db.add(models.User(email="ana@example.com", experience_level="Medio"))
        db.commit()
        seed_glossary(db)

    def override_get_db():
        with Session() as db:
            yield db

    app = FastAPI()
    app.include_router(glossary_router, prefix="/glossary")
    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    client.cookies.set(
        "session_token",
        create_access_token({"sub": "ana@example.com", "exp_level": "Medio"}),
    )
    [route] = [r.path for r in app.routes if r.path.startswith("/glossary")]

    mine = client.get(route)
    assert mine.status_code == 200, mine.text
    assert mine.json() == client.get(route, params={"expert_level": "Medio"}).json()
    assert mine.json() != client.get(route, params={"expert_level": "Alto"}).json()
    assert client.get(route, params={"expert_level": "Otro"}).status_code == 422
