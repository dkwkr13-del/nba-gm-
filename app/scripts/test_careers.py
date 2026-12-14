"""장기 시뮬레이션 재개 시 다른 규칙, 점검 항목, 시드 또는 손상된 백업을 섞지 않는다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from careers import (
    career_build,
    check_path,
    write_receipt,
    verify_receipt,
    verify_group,
)


class CareerRunTest(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.entry = self.root / "gameStore.js"
        self.entry.write_text('import "./assets/simulation.js"')
        self.chunk = self.root / "assets/simulation.js"
        self.chunk.parent.mkdir()
        self.chunk.write_text("export const v=12")
        self.out = self.root / "default-137.json"
        self.save = self.root / "camp.json"
        self.row = dict(
            seed=137,
            mode="default",
            club="BOS",
            years=[dict(year=2027), dict(year=2028)],
            failures=[],
        )
        self.out.write_text(json.dumps(self.row))
        self.save.write_text('{"state":{"season":"2028-29"}}')
        self.build = career_build(self.entry, {"CHECK_APRON": "1"})
        write_receipt(self.out, self.save, self.build)

    def test_build_tracks_loaded_chunks_and_only_relevant_flags(self):
        make = lambda flags: career_build(self.entry, flags)
        self.assertEqual(make({"CHECK_APRON": "1", "PATH": "etc"}), self.build)
        self.assertNotEqual(make({}), self.build)
        self.chunk.write_text("export const v=13")
        self.assertNotEqual(make({"CHECK_APRON": "1"}), self.build)
        with self.assertRaisesRegex(ValueError, "빌드"):
            verify_receipt(self.out, self.save, make({"CHECK_APRON": "1"}))
        self.chunk.write_text("export const v=12")
        self.entry.write_text("export const empty=true")
        self.assertNotEqual(make({"CHECK_APRON": "1"}), self.build)

    def test_path_rejects_wrong_mode_seed_or_calendar_even_at_same_length(self):
        task = (137, "default", "BOS")
        check_path(self.row, task, 2)
        for override in (
            dict(mode="generated"),
            dict(club="CHI"),
            dict(seed=138),
            dict(years=[dict(year=2027)] * 2),
        ):
            with self.assertRaises(ValueError):
                check_path({**self.row, **override}, task, 2)

    def test_backup_must_still_match_its_result(self):
        verify_receipt(self.out, self.save, self.build)
        self.save.write_text("다른 저장")
        with self.assertRaisesRegex(ValueError, "백업"):
            verify_receipt(self.out, self.save, self.build)
        self.out.write_text("{}")
        with self.assertRaisesRegex(ValueError, "결과"):
            verify_receipt(self.out, None, self.build)
        with self.assertRaisesRegex(ValueError, "검증 기록"):
            verify_receipt(self.save, None, self.build)

    def test_summary_cannot_impersonate_saved_campaign(self):
        write_receipt(self.out, None, self.build)
        verify_receipt(self.out, None, self.build)
        with self.assertRaisesRegex(ValueError, "백업"):
            verify_receipt(self.out, self.save, self.build)

    def test_read_only_check_rejects_missing_and_stray_paths(self):
        args = (self.root, [(137, "default", "BOS")], 2, self.build)
        with self.assertRaisesRegex(ValueError, "camp.json"):
            verify_group(*args)
        folder = self.root / "backups"
        folder.mkdir()
        self.save.replace(folder / self.out.name)
        self.assertEqual(verify_group(*args, folder), 1)
        with self.assertRaisesRegex(ValueError, "CHI"):
            verify_group(self.root, [(137, "default", "CHI")], 2, self.build)
        self.out.unlink()
        with self.assertRaisesRegex(ValueError, "default-137.json"):
            verify_group(*args)
        self.assertFalse(self.out.exists())

    def test_read_only_check_requires_both_clean_results_and_receipts(self):
        self.save.unlink()
        args = (self.root, [(137, "default", "BOS")], 2, self.build)
        self.out.write_text(json.dumps({**self.row, "failures": ["중복 계약"]}))
        write_receipt(self.out, None, self.build)
        with self.assertRaisesRegex(ValueError, "경고"):
            verify_group(*args)
        self.out.with_suffix(".run").unlink()
        with self.assertRaisesRegex(ValueError, "default-137.run"):
            verify_group(*args)
