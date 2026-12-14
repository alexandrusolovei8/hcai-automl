"""Dataset uploads: session required, allowed formats, size limit, per-user files,
and /save-configuration only accepts files the caller uploaded."""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from db import models  # noqa: E402
from db.database import Base, get_db  # noqa: E402
from routers import dataset as dataset_router  # noqa: E402
from routers.dataset import project_router  # noqa: E402
from services import uploads  # noqa: E402
from services.auth_utils import create_access_token  # noqa: E402

CSV = b"feature,target\n1,yes\n2,no\n"


class UploadTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=engine)
        self.Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

        def override_get_db():
            db = self.Session()
            try:
                yield db
            finally:
                db.close()

        app = FastAPI()
        app.include_router(project_router, prefix="/dataset")
        app.dependency_overrides[get_db] = override_get_db
        self.app = app

        with self.Session() as db:
            db.add_all(
                [
                    models.User(email="alice@example.com", experience_level="Alto"),
                    models.User(email="bob@example.com", experience_level="Alto"),
                ]
            )
            db.commit()

        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        patcher = mock.patch.object(uploads, "USER_DATASETS_DIR", Path(self.tmp.name))
        patcher.start()
        self.addCleanup(patcher.stop)

    def client_for(self, email=None):
        client = TestClient(self.app)
        if email:
            client.cookies.set(
                "session_token",
                create_access_token({"sub": email, "exp_level": "Alto"}),
            )
        return client

    def upload(self, client, content=CSV, name="data.csv"):
        return client.post(
            "/dataset/get-columns", files={"file": (name, content, "text/csv")}
        )

    def stored_files(self):
        return [p for p in Path(self.tmp.name).rglob("*") if p.is_file()]

    def save_config(self, client, file_path, test_file_path=None):
        return client.post(
            "/dataset/save-configuration",
            json={
                "name": "p",
                "scope": "s",
                "criticality": "low",
                "file_path": file_path,
                "test_file_path": test_file_path,
                "columns": [],
            },
        )

    def test_upload_requires_session(self):
        self.assertEqual(self.upload(self.client_for()).status_code, 401)
        self.assertEqual(self.stored_files(), [])

    def test_upload_returns_only_file_name_and_stores_in_user_folder(self):
        response = self.upload(self.client_for("alice@example.com"))
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["columns"], ["feature", "target"])
        self.assertNotIn("/", body["file_path"])
        self.assertNotIn("\\", body["file_path"])
        (stored,) = self.stored_files()
        self.assertEqual(stored.name, body["file_path"])
        self.assertTrue(stored.parent.name.startswith("user_"))

    def test_upload_rejects_unknown_extension(self):
        response = self.upload(
            self.client_for("alice@example.com"), b"x", name="evil.exe"
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.stored_files(), [])

    def test_upload_over_size_limit_is_413_and_not_kept(self):
        with mock.patch.object(uploads, "max_upload_bytes", return_value=10):
            response = self.upload(self.client_for("alice@example.com"))
        self.assertEqual(response.status_code, 413)
        self.assertEqual(self.stored_files(), [])

    def test_unreadable_file_hides_internal_error(self):
        response = self.upload(
            self.client_for("alice@example.com"), b"{not json", name="broken.json"
        )
        self.assertEqual(response.status_code, 400)
        detail = response.json()["detail"]
        self.assertTrue(detail.startswith("No se pudo leer el archivo"))
        self.assertNotIn("Expected", detail)
        self.assertEqual(self.stored_files(), [])

    def test_save_configuration_accepts_own_upload(self):
        alice = self.client_for("alice@example.com")
        name = self.upload(alice).json()["file_path"]
        response = self.save_config(alice, name)
        self.assertEqual(response.status_code, 200, response.text)
        with self.Session() as db:
            project = db.get(models.ProjectContext, response.json()["project_id"])
            self.assertEqual(Path(project.file_path).name, name)
            self.assertTrue(Path(project.file_path).is_file())

    def test_save_configuration_rejects_other_users_file(self):
        name = self.upload(self.client_for("alice@example.com")).json()["file_path"]
        bob = self.client_for("bob@example.com")
        self.assertEqual(self.save_config(bob, name).status_code, 400)
        self.assertEqual(self.save_config(bob, "x.csv", name).status_code, 400)

    def test_save_configuration_rejects_paths(self):
        alice = self.client_for("alice@example.com")
        name = self.upload(alice).json()["file_path"]
        own_full_path = str(self.stored_files()[0])
        for bad in [
            own_full_path,
            "/etc/passwd",
            "C:\\Windows\\win.ini",
            f"../user_2/{name}",
            "",
        ]:
            with self.subTest(file_path=bad):
                self.assertEqual(self.save_config(alice, bad).status_code, 400)

    def test_openml_project_ignores_file_path(self):
        alice = self.client_for("alice@example.com")
        response = alice.post(
            "/dataset/save-configuration",
            json={
                "name": "p",
                "scope": "s",
                "criticality": "low",
                "file_path": "/etc/passwd",
                "openml_task_id": 31,
                "columns": [],
            },
        )
        self.assertEqual(response.status_code, 200, response.text)
        with self.Session() as db:
            project = db.get(models.ProjectContext, response.json()["project_id"])
            self.assertEqual(project.file_path, "")

    def test_openml_endpoints_require_session(self):
        client = self.client_for()
        self.assertEqual(
            client.get("/dataset/get-columns-openml?task_id=31").status_code, 401
        )
        self.assertEqual(client.get("/dataset/openml-test?task_id=31").status_code, 401)

    def test_data_quality_reports_on_own_upload(self):
        alice = self.client_for("alice@example.com")
        rows = "".join(f"c{i},{i % 7},{'yes' if i < 5 else 'no'}\n" for i in range(60))
        content = ("client,feature,target\n" + rows).encode()
        name = self.upload(alice, content).json()["file_path"]
        response = alice.post(
            "/dataset/data-quality",
            json={"file_path": name, "target": "target", "problem_type": "binary"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        found = {(w["code"], w["column"]) for w in response.json()["warnings"]}
        self.assertEqual(found, {("likely_id", "client"), ("imbalance", "target")})

    def test_columns_of_a_large_csv_come_from_its_first_rows(self):
        # A 300 MB CSV used to be parsed whole just to list its columns, which
        # killed the backend on a 2 GB Docker VM. A broken row far down the
        # file proves that only the first rows are read now.
        rows = "".join(f"{i},{i % 2}\n" for i in range(500))
        content = ("feature,target\n" + rows + "1,2,3,4\n").encode()
        response = self.upload(self.client_for("alice@example.com"), content)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["columns"], ["feature", "target"])

    def test_data_quality_of_a_large_file_uses_a_sample(self):
        alice = self.client_for("alice@example.com")
        rows = "".join(f"{i % 7},{i % 2}\n" for i in range(200))
        name = self.upload(alice, ("feature,target\n" + rows).encode()).json()[
            "file_path"
        ]
        with mock.patch.object(dataset_router, "DATA_QUALITY_MAX_ROWS", 50):
            response = alice.post("/dataset/data-quality", json={"file_path": name})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["rows"], 200)
        self.assertEqual(body["sampled_rows"], 50)

    def test_data_quality_of_a_small_file_is_not_sampled(self):
        alice = self.client_for("alice@example.com")
        name = self.upload(alice).json()["file_path"]
        body = alice.post("/dataset/data-quality", json={"file_path": name}).json()
        self.assertIsNone(body["sampled_rows"])

    def test_data_quality_rejects_other_users_file(self):
        name = self.upload(self.client_for("alice@example.com")).json()["file_path"]
        bob = self.client_for("bob@example.com")
        response = bob.post("/dataset/data-quality", json={"file_path": name})
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
