"""Reading only what is needed from large uploads, and checking a separate
test file against the training file."""

import os
import sys
import tempfile
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

import pandas as pd  # noqa: E402

from schemas.training import TrainingConfig  # noqa: E402
from services import dataset_loader  # noqa: E402
from services.data_quality import confirm_likely_ids  # noqa: E402
from services.dataset_training import _validate_test_file_columns  # noqa: E402
from services.errors import UserFacingError  # noqa: E402


class DatasetLoaderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def write(self, text: str, name: str = "data.csv") -> str:
        path = Path(self.tmp.name) / name
        path.write_text(text)
        return str(path)

    def test_count_csv_rows_with_and_without_final_newline(self):
        self.assertEqual(
            dataset_loader.count_csv_rows(self.write("a,b\n1,2\n3,4\n")), 2
        )
        self.assertEqual(dataset_loader.count_csv_rows(self.write("a,b\n1,2\n3,4")), 2)
        self.assertEqual(dataset_loader.count_csv_rows(self.write("a,b\n")), 0)

    def test_count_csv_rows_counts_records_not_lines(self):
        text = "id,note\n" + "".join(f'{i},"line one\nline two"\n' for i in range(10))
        path = self.write(text)
        self.assertEqual(dataset_loader.count_csv_rows(path), 10)
        df, total = dataset_loader.load_dataframe_sample(path, 5)
        self.assertEqual((len(df), total), (5, 10))

    def test_column_names_ignore_rows_past_the_check(self):
        rows = "".join(f"{i},{i}\n" for i in range(300))
        path = self.write("x,y\n" + rows + "1,2,3\n")
        self.assertEqual(dataset_loader.load_column_names(path), ["x", "y"])

    def test_sample_is_seeded_and_keeps_file_order(self):
        path = self.write("x\n" + "".join(f"{i}\n" for i in range(1000)))
        first, total = dataset_loader.load_dataframe_sample(path, 100)
        again, _ = dataset_loader.load_dataframe_sample(path, 100)
        self.assertEqual(total, 1000)
        self.assertEqual(len(first), 100)
        self.assertEqual(first["x"].tolist(), again["x"].tolist())
        self.assertEqual(first["x"].tolist(), sorted(first["x"].tolist()))
        self.assertEqual(first["x"].nunique(), 100)

    def test_small_file_is_read_whole(self):
        path = self.write("x\n1\n2\n3\n")
        df, total = dataset_loader.load_dataframe_sample(path, 100)
        self.assertEqual((len(df), total), (3, 3))


class SampledIdCheckTests(unittest.TestCase):
    def test_likely_id_warning_is_rechecked_on_the_whole_column(self):
        # All-distinct in a sample, but values repeat in the whole file.
        whole = {
            "code": pd.Series(list(range(50)) * 4, name="code"),
            "key": pd.Series(range(200), name="key"),
        }
        warnings = [
            {"code": "likely_id", "column": "code"},
            {"code": "likely_id", "column": "key"},
            {"code": "nulls", "column": "x"},
        ]
        report = confirm_likely_ids({"warnings": warnings}, whole.__getitem__)
        self.assertEqual(
            [(w["code"], w["column"]) for w in report["warnings"]],
            [("likely_id", "key"), ("nulls", "x")],
        )


class TestFileColumnsTests(unittest.TestCase):
    train = pd.DataFrame({"id": [1], "a": [1.0], "b": [2.0], "target": [0]})

    def test_matching_columns_pass(self):
        _validate_test_file_columns(self.train, self.train, "target", TrainingConfig())

    def test_test_file_without_target_explains_what_to_do(self):
        test = self.train.drop(columns=["target"])
        with self.assertRaises(UserFacingError) as ctx:
            _validate_test_file_columns(self.train, test, "target", TrainingConfig())
        message = str(ctx.exception)
        self.assertIn("no tiene la columna objetivo 'target'", message)
        self.assertIn("Un archivo", message)

    def test_missing_feature_is_named(self):
        test = self.train.drop(columns=["b"])
        with self.assertRaises(UserFacingError) as ctx:
            _validate_test_file_columns(self.train, test, "target", TrainingConfig())
        self.assertIn("'b'", str(ctx.exception))

    def test_missing_excluded_column_is_allowed(self):
        test = self.train.drop(columns=["id"])
        config = TrainingConfig(excluded_columns=["id"])
        _validate_test_file_columns(self.train, test, "target", config)


if __name__ == "__main__":
    unittest.main()
