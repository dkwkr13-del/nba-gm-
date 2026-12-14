"""같은 상대와 난수로 한 수비만 교체한 비교의 산식과 거부 조건."""

import json
from unittest import TestCase
from matchups import collect, with_calibration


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


def second_seed():
    data = fixture()
    data["seed"] += 1
    for row in data["pairs"]:
        row[2] += 1
    return data


class TestMatchups(TestCase):
    def test_separate_validation_and_paired_change(self):
        before, adjusted, separate = fixture(), fixture(), second_seed()
        for row in adjusted["pairs"]:
            for match in row[3]:
                match[2][1] -= 2
                match[2][4] -= 1
        chart = with_calibration(before, adjusted, separate)
        self.assertEqual(chart["seed"], 54)
        self.assertEqual(chart["calibration"]["seed"], 53)
        self.assertEqual(chart["calibration"]["unchanged"], 10440)
        for cell in chart["cells"]:
            values = cell["drop"]
            self.assertEqual(values["before"]["change"], -1)
            self.assertEqual(values["adjusted"]["change"], -3)
            self.assertEqual(cell["rows"][2]["change"], -1)
            self.assertEqual(values["effect"], -2)
            self.assertEqual(values["interval"], [-2, -2])

    def test_reject_changed_controls_and_reused_seeds(self):
        a, b, c = fixture(), fixture(), second_seed()
        with self.assertRaisesRegex(ValueError, "별도 시드"):
            with_calibration(a, b, a)
        b["pairs"][10][3][0][1][0] += 2
        with self.assertRaisesRegex(ValueError, "다른 수비"):
            with_calibration(a, b, c)
        with self.assertRaisesRegex(ValueError, "조정 전후"):
            with_calibration(a, c, b)
        c["clubs"][5][2] -= 1
        with self.assertRaisesRegex(ValueError, "구단 능력"):
            with_calibration(a, a, c)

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
