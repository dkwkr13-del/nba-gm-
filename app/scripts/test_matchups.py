"""같은 상대와 난수로 한 수비만 교체한 비교의 산식과 거부 조건."""

import json
from unittest import TestCase
from matchups import collect


def fixture():
    # 한 경기는 18*2 + 15*2 + 10*3 + 16 = 112점이다.
    data = {
        "seed": 53,
        "cycles": 1,
        "offenses": ["balanced", "motion", "paint_attack", "pace_space"],
        "defenses": ["man", "press", "drop", "switch_all"],
        "clubs": [[f"T{n:02}", 50 + n, 85 - n] for n in range(30)],
        "pairs": [],
    }
    rows = []
    for h in range(30):
        for a in range(30):
            if h == a:
                continue
            conditions = []
            for _ in range(4):
                group = []
                for d in range(4):
                    rim = 16 if d == 2 else 18
                    trey = 11 if d == 2 else 10
                    pts = 2 * (rim + 15) + 3 * trey + 16
                    group.append([120, pts, 14, 35, rim, 30, 15, 32, trey, 20, 16])
                conditions.append(group)
            rows.append([h, a, (53 + len(rows) * 104729) % (2**32), conditions])
    data["pairs"] = rows
    return data


class TestMatchups(TestCase):
    def test_groups_and_scoring(self):
        summary = collect(fixture())
        self.assertEqual(summary["games"], 13920)
        self.assertEqual(len(summary["cells"]), 4 * 4 * 4)
        whole = summary["cells"][0]
        self.assertEqual(whole["n"], 870)
        self.assertEqual(whole["rows"][2]["change"], -1)
        self.assertEqual(whole["rows"][2]["interval"], [-1, -1])
        self.assertEqual(whole["rows"][2]["rim"], 32)
        self.assertEqual(whole["rows"][2]["three"], 33)
        self.assertEqual(
            sum(
                r["n"]
                for r in summary["cells"]
                if r["away"] and r["home"] and r["offense"] == "balanced"
            ),
            870,
        )
        json.dumps(summary, allow_nan=False)

    def test_incomplete_or_duplicated_pairs(self):
        data = fixture()
        data["pairs"][1][0:2] = data["pairs"][0][0:2]
        with self.assertRaises(ValueError):
            collect(data)
        data = fixture()
        data["pairs"][1][2] += 1
        with self.assertRaises(ValueError):
            collect(data)
        data = fixture()
        data["pairs"].pop()
        with self.assertRaises(ValueError):
            collect(data)

    def test_cross_check(self):
        for idx, value in ((1, 1), (6, 32), (8, -1), (2, 1.5)):
            data = fixture()
            data["pairs"][0][3][0][0][idx] = value
            with self.assertRaises(ValueError):
                collect(data)
        d = fixture()
        d["pairs"][0][3][0].pop()
        with self.assertRaises(ValueError):
            collect(d)
