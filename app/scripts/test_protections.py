"""같은 연도의 인접한 순번을 비교하고 앞선 의무와 다른 해의 수령자를 구분한다."""

import json
import unittest
from copy import deepcopy
from pathlib import Path

from protections import BOUNDARIES, compare, validate


def lookup(team, year, cut, title=""):
    return next(
        b
        for b in BOUNDARIES
        if b.origin == f"{team}:{year}:{1 if cut < 30 else 2}"
        and b.cut == cut
        and title in b.title
    )


def heat(first):
    return {
        "MIA:2027:1": (first, "MIA" if first <= 14 else "CHA"),
        "MIA:2028:1": (17, "CHA" if first <= 14 else "MIA"),
    }


def denver(a, b, c, d):
    return {
        "DEN:2027:1": (a, "DEN" if a <= 5 else "OKC"),
        "DEN:2028:1": (b, "DEN" if b <= 5 or a > 5 else "OKC"),
        "DEN:2029:1": (c, "DEN" if c <= 5 or a <= 5 < b else "OKC"),
        "DEN:2030:1": (d, "DEN"),
        "DEN:2029:2": (53, "OKC" if max(a, b, c) <= 5 else "CHA"),
    }


class ProtectionChecks(unittest.TestCase):
    def test_adjacent_slots_keep_linked_year_and_earliest_case(self):
        cases = compare(
            [heat(i) for i in (16, 13, 14, 15, 14)], [lookup("MIA", 2027, 14)]
        )
        self.assertEqual(len(cases), 1)
        left, right = cases[0]
        self.assertEqual((left["count"], left["run"]), (2, 3))
        self.assertEqual((right["count"], right["run"]), (1, 4))
        self.assertEqual(left["slots"], [(14, "MIA"), (17, "CHA")])
        self.assertEqual(right["slots"], [(15, "CHA"), (17, "MIA")])

    def test_denver_2029_not_due_during_gap_after_first_transfer(self):
        first = lookup("DEN", 2029, 5, "첫 번째")
        later = lookup("DEN", 2029, 5, "두 번째")
        rows = [
            denver(3, 18, 5, 24),
            denver(3, 18, 6, 24),
            denver(4, 5, 6, 22),
            denver(9, 2, 5, 21),
            denver(28, 7, 6, 21),
        ]
        a, b = compare(rows, [first, later])
        self.assertEqual(a[0], {"count": 0, "run": None, "slots": []})
        self.assertEqual(a[1]["run"], 3)
        self.assertEqual([t["run"] for t in b], [4, 5])
        self.assertEqual([t["count"] for t in b], [1, 1])

    def test_milwaukee_only_when_later_than_new_orleans(self):
        cases = compare(
            [
                {"MIL:2027:1": (4, "NOP"), "NOP:2027:1": (9, "ATL")},
                {"MIL:2027:1": (4, "NOP"), "NOP:2027:1": (3, "NOP")},
                {"MIL:2027:1": (5, "ATL"), "NOP:2027:1": (3, "NOP")},
            ],
            [lookup("MIL", 2027, 4)],
        )
        self.assertEqual([r["run"] for r in cases[0]], [2, 3])

    def test_missing_link_is_not_an_empty_case(self):
        with self.assertRaisesRegex(ValueError, "MIA:2028:1"):
            compare([{"MIA:2027:1": (14, "MIA")}], [lookup("MIA", 2027, 14)])

    def test_published_displays_all_boundaries_and_rejects_another_seed(self):
        audit = Path(__file__).resolve().parents[1] / "audit"
        data = json.loads((audit / "protections.json").read_text())
        checks = json.loads((audit / "allocations.json").read_text())["checks"]
        validate(data, checks)
        self.assertEqual(len(data["cases"]), len(BOUNDARIES))
        bad = deepcopy(data)
        bad["cases"][0]["lottery"][0]["run"] = checks["lottery"]["runs"] + 1
        with self.assertRaises(ValueError):
            validate(bad, checks)
        bad = deepcopy(data)
        bad["cases"][0]["lottery"][0]["slots"][0][0] += 1
        with self.assertRaises(ValueError):
            validate(bad, checks)
        bad = deepcopy(data)
        bad["sha256"]["mixed"] = "0" * 64
        with self.assertRaises(ValueError):
            validate(bad, checks)
        bad = deepcopy(data)
        bad["cases"].pop()
        with self.assertRaises(ValueError):
            validate(bad, checks)
