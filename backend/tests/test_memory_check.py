"""A training run that clearly does not fit in memory stops with a message
instead of getting the API process killed."""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

from services import memory_check  # noqa: E402
from services.errors import UserFacingError  # noqa: E402

GB = 1024**3


class MemoryCheckTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = str(Path(tmp.name) / "train.csv")
        with open(self.path, "wb") as f:
            f.write(b"x" * 1000)

    def available(self, nbytes):
        return mock.patch.object(
            memory_check.psutil,
            "virtual_memory",
            return_value=SimpleNamespace(available=nbytes),
        )

    def test_estimate_adds_files_and_ignores_missing_test_file(self):
        self.assertEqual(
            memory_check.estimated_training_bytes([self.path, None]),
            1000 * memory_check.MEMORY_PER_FILE_BYTE,
        )

    def test_enough_memory_passes(self):
        with self.available(10 * GB):
            memory_check.check_memory_for_training([self.path])

    def test_not_enough_memory_says_what_to_do(self):
        with mock.patch.object(memory_check, "MEMORY_PER_FILE_BYTE", 3 * GB // 1000):
            with self.available(1 * GB), self.assertRaises(UserFacingError) as ctx:
                memory_check.check_memory_for_training([self.path])
        message = str(ctx.exception)
        self.assertIn("unos 3.0 GB", message)
        self.assertIn("1.0 GB libres", message)
        self.assertIn("Settings > Resources > Memory", message)


if __name__ == "__main__":
    unittest.main()
