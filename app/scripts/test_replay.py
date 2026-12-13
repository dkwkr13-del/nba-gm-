"""배포 보고서와 다시 집계한 표가 실제로 같은지 검사한다."""

from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from replay_report import compare_tables


class ReplayTest(TestCase):
    def test_preexisting_source_files_and_line_endings_are_allowed(self):
        with TemporaryDirectory() as d:
            folder = Path(d)
            old, new = folder / "old", folder / "new"
            old.mkdir()
            new.mkdir()
            (old / "source-index.json").write_text("{}")
            (old / "credit-check.json").write_text("{}")
            (old / "paths.csv").write_bytes(b"a,b\r\n1,2\r\n")
            (old / "history.json").write_text('{"a":1,"b":2}')
            (new / "paths.csv").write_text("a,b\n1,2\n")
            (new / "history.json").write_text('{ "b": 2, "a": 1 }')
            self.assertEqual(compare_tables(old, new), 2)
            (new / "history.json").write_text('{ "b": 2, "a": 0 }')
            with self.assertRaisesRegex(ValueError, "history.json"):
                compare_tables(old, new)

    def test_empty_missing_extra_changed_and_duplicate_rows_are_rejected(self):
        with TemporaryDirectory() as d:
            expected, actual = Path(d) / "original", Path(d) / "tested"
            expected.mkdir()
            actual.mkdir()
            with self.assertRaises(ValueError):
                compare_tables(expected, actual)
            (expected / "paths.csv").write_text("sha256\naaa\n")
            with self.assertRaisesRegex(ValueError, "paths.csv"):
                compare_tables(expected, actual)
            for data in ["sha256\nbbb\n", "sha256\naaa\naaa\n"]:
                (actual / "paths.csv").write_text(data)
                with self.assertRaisesRegex(ValueError, "paths.csv"):
                    compare_tables(expected, actual)
            (actual / "paths.csv").write_text("sha256\naaa\n")
            (actual / "other.csv").write_text("x\n2\n")
            with self.assertRaisesRegex(ValueError, "other.csv"):
                compare_tables(expected, actual)
