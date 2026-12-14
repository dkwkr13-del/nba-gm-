"""실행 묶음은 설명과 게임 파일만 담고 장면 바로가기를 검증한다."""

from hashlib import sha256
from pathlib import Path
import tempfile
from unittest import TestCase
from zipfile import ZipFile

from pack_play import bundle, validate_links, START, GAME, TOUR, REPORT
from pack_tour import CHECKPOINTS


class PlayArchive(TestCase):
    def setUp(self):
        space = tempfile.TemporaryDirectory()
        self.addCleanup(space.cleanup)
        root = Path(space.name)
        self.inputs = [root / n for n in ("normal.html", "tour.html", "report.html")]
        self.inputs[0].write_text("nba-gm-unified-db")
        self.inputs[1].write_text(
            'nba-gm-tour-db id="tour-list" '
            + " ".join(f'id="tour-{s.key}"' for s in CHECKPOINTS)
        )
        self.inputs[2].write_text(
            'id="snapshot" '
            + " ".join(
                f'id="{x}"'
                for x in ("court", "claims", "screens", "rookies", "career", "intro")
            )
        )
        self.out = root / "test.zip"

    def test_verified_entries(self):
        bundle(*self.inputs, self.out)
        with ZipFile(self.out) as z:
            self.assertEqual(
                set(z.namelist()),
                {"index.html", "시작하기.txt", "SHA256.txt", GAME, TOUR, REPORT},
            )
            self.assertIsNone(z.testzip())
            check = z.read("SHA256.txt").decode()
            for name in ("index.html", "시작하기.txt", GAME, TOUR, REPORT):
                self.assertIn(sha256(z.read(name)).hexdigest() + "  " + name, check)
            self.assertIn("10-return", z.read("index.html").decode())
            self.assertEqual(z.read(GAME), self.inputs[0].read_bytes())
            self.assertIn("127.0.0.1", z.read("시작하기.txt").decode())

    def test_bad_files_do_not_replace_existing_archive(self):
        self.out.write_bytes(b"ok")
        for index in range(3):
            with self.subTest(index=index):
                value = self.inputs[index].read_bytes()
                self.inputs[index].write_bytes(b"nba-gm-tour-db")
                with self.assertRaises(ValueError):
                    bundle(*self.inputs, self.out)
                self.inputs[index].write_bytes(value)
                self.assertEqual(self.out.read_bytes(), b"ok")
        with self.assertRaises(ValueError):
            bundle(*self.inputs, self.inputs[0])
        self.assertEqual(self.inputs[0].read_text(), "nba-gm-unified-db")

    def test_invalid_anchors(self):
        src = START.read_text()
        validate_links(src, self.inputs[2].read_text())
        for target in (
            "#unknown",
            "#",
            "not-an-entry.html",
            "../private",
            "https://example.org",
        ):
            with self.assertRaises(ValueError):
                validate_links(
                    src + f'<a href="{target}">장면</a>', self.inputs[2].read_text()
                )
        for target in (TOUR + "#unknown", REPORT + "#unknown", GAME + "#a"):
            with self.assertRaises(ValueError):
                validate_links(
                    src + f'<a href="{target}">장면</a>', self.inputs[2].read_text()
                )
