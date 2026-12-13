"""원자료에 있는 시간 순서와 선수 ID로만 관찰 실험과 커리어를 결합한다."""

import copy
import unittest
from scout_report import align, combine, experiments


def fixture():
    core = dict(seed=137, club="BOS", mode="default")
    board = dict(**core, date="2027-06-25", rows=[])
    career = dict(
        **core, cohort=[], failures=[], years=[dict(year=2027 + i) for i in range(11)]
    )
    for i in range(1, 102):
        ids = dict(key="p" + str(i), pick=min(61, i), ovr=66)
        early = dict(
            games=2,
            current=[63, 69],
            ceiling=[68, 80],
            rank=i,
            split=False,
            stale=True,
            sources=1,
        )
        readings = dict(
            public=dict(early, current=[58, 70], games=0, sources=0, stale=False),
            hill=early,
            park=early,
            novak=early,
            pair=dict(early, sources=2),
            late=dict(early, games=0, stale=False),
        )
        board["rows"].append(dict(**ids, region="domestic", readings=readings))
        spells = 3 if i <= 14 or i >= 55 else 2
        history = [
            dict(
                gp=year * 30,
                min=min(year, spells) * 450 + max(0, year - spells) * 449,
                starts15=min(year, spells),
            )
            for year in range(11)
        ]
        career["cohort"].insert(0, dict(**ids, history=history))
    return board, career


class ForecastTests(unittest.TestCase):
    def test_paired_modifiers_and_completion_denominator(self):
        a, b = fixture()
        paired = align(a, b)
        g = combine([paired])
        self.assertEqual(g["boards"], 1)
        self.assertEqual(g["candidates"], 101)
        self.assertEqual(g["drafted"], 60)
        row = g["methods"]["public"]
        self.assertEqual((row["mae"], row["width"], row["cover"]), (2, 12, 100))
        self.assertEqual((row["topHit"], row["lowerHit"]), (14, 6))
        self.assertEqual(row["topN"], 15)
        self.assertEqual(row["lowerN"], 30)
        self.assertEqual(g["methods"]["hill"]["mae"], 0)
        self.assertEqual(g["methods"]["hill"]["paired"], [1, 0, 0])
        self.assertEqual(len(experiments()), 60)
        self.assertEqual(len(set(experiments())), 60)

    def test_public_tie_breaks_are_independent_of_future_and_pick(self):
        a, b = fixture()
        for rows in (a["rows"], b["cohort"]):
            for r in rows:
                if r["pick"] <= 60:
                    r["pick"] = 61 - r["pick"]
        a["rows"].reverse()
        m = combine([align(a, b)])["methods"]["public"]
        self.assertEqual((m["topHit"], m["lowerHit"]), (14, 6))

    def test_reject_wrong_seed_missing_year_wrong_pick_and_spurious_game(self):
        a, b = fixture()
        for change in [
            lambda x, y: y.update(seed=9301),
            lambda x, y: y.update(failures=["stale"]),
            lambda x, y: y["cohort"][50]["history"].pop(),
            lambda x, y: y["cohort"][98].update(ovr=70),
            lambda x, y: y["cohort"][0].update(key="p50"),
            lambda x, y: x["rows"][0].update(pick=50),
            lambda x, y: x["rows"][1]["readings"]["public"].update(games=1),
            lambda x, y: x["rows"][1]["readings"]["park"].update(current=[70, 60]),
            lambda x, y: x["rows"][2]["readings"]["pair"].update(rank=22),
            lambda x, y: x["rows"][3]["readings"]["hill"].update(stale=False),
            lambda x, y: x["rows"].pop(),
        ]:
            x, y = copy.deepcopy((a, b))
            change(x, y)
            with self.assertRaises(ValueError):
                align(x, y)

    def test_csv_distinguishes_source_bytes_even_if_values_are_identical(self):
        from scout_report import export_paths
        import csv
        import json
        import hashlib
        from tempfile import TemporaryDirectory
        from pathlib import Path

        a, b = fixture()
        row = align(a, b)
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "default-137.json"
            path.write_text(json.dumps(a))
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            table = root / "scout-paths.csv"

            def create():
                export_paths(table, root, {"after": [row], "fresh": [], "all": [row]})
                with table.open(encoding="utf-8-sig") as f:
                    return list(csv.DictReader(f))

            rows = create()
            self.assertEqual(len(rows), 6)
            self.assertEqual({r["sha256"] for r in rows}, {digest})
            self.assertEqual({r["topHit"] for r in rows}, {"14"})
            self.assertEqual({r["topN"] for r in rows}, {"15"})
            path.write_text(json.dumps(a, indent=1))
            self.assertNotEqual(create()[0]["sha256"], digest)

    def test_no_duplicate_replays(self):
        pair = align(*fixture())
        with self.assertRaises(ValueError):
            combine([pair, pair])
