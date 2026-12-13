"""장기 성장·부상 보고서의 분모와 중복 집계 검사."""

from copy import deepcopy
from unittest import TestCase

from experience import season_totals, development_tables, validate_periods


def fixture(year=2028):
    rows = [
        [20, 3, 30, 450, 0, 22, 1, 75, 84, 0],
        [20, 1, 30, 449, 22, 0, 1, 75, 84, 1],
        [20, -1, 31, 580, 0, 30, 2, 77, 83, 0],
        [23, 3, 2, 4, 10, 0, 1, 77, 80, 0],
        [26, 0, 0, 0, 0, 0, 0, 77, 0, 0],
    ]
    return dict(
        year=year,
        experience=rows,
        growth=[x[:2] for x in rows],
        returning=5,
        injuries=3,
        missed=60,
        league={
            "medical": {
                "injuries": 3,
                "absent": 2,
                "recurring": 1,
                "major": 1,
                "sites": {
                    "knee": {"incidents": 2, "missed": 58, "recurrence": 1, "major": 1},
                    "illness": {
                        "incidents": 1,
                        "missed": 2,
                        "recurrence": 0,
                        "major": 0,
                    },
                },
            }
        },
    )


class Progress(TestCase):
    def test_age_and_roles_partition(self):
        growth, sites = season_totals(fixture())
        self.assertEqual(sum(row["players"] for row in growth.values()), 5)
        for code in ("rotation", "bench", "injury"):
            self.assertEqual(growth[19, code]["players"], 1)
        self.assertEqual(growth[19, "injury"]["loss"], 1)
        self.assertEqual(growth[19, "bench"]["two"], 1)
        self.assertEqual(growth[19, "rotation"]["nba"], 30)
        self.assertEqual(growth[23, "affiliate"]["up"], 1)
        self.assertEqual(growth[23, "affiliate"]["games"], 10)
        self.assertEqual(growth[26, "limited"]["change"], 0)
        self.assertEqual(sum(v["missed"] for v in sites.values()), 60)

    def test_integrity(self):
        for field, value in enumerate([15, 9, -1, -1, 51, -1, -5, 110, 74, 2]):
            s = fixture()
            s["experience"][0][field] = value
            s["growth"][0] = s["experience"][0][:2]
            with self.subTest(field=field), self.assertRaises(ValueError):
                season_totals(s)
        for key, value in [
            ("experience", []),
            ("growth", []),
            ("missed", 0),
            ("returning", 3),
        ]:
            with self.assertRaises(ValueError):
                season_totals({**fixture(), key: value})
        s = fixture()
        medical = s["league"]["medical"]
        medical["sites"]["illness"]["major"] = 1
        medical["major"] += 1
        with self.assertRaises(ValueError):
            season_totals(s)

    def test_calendar_and_integrity(self):
        data = {
            "before": [{}],
            "long": [
                {"mode": "generated", "years": [fixture(y) for y in range(2027, 2077)]}
            ],
        }
        growth, sites = development_tables(data)
        paths = [dict(group="long", mode="generated", years=50)]
        validate_periods(paths, growth, sites)
        a = [r for r in growth if r["period"] == "later"]
        self.assertEqual(sum(r["players"] for r in a), 45 * 5)
        self.assertEqual(sum(r["squared"] for r in a), (9 + 1 + 1 + 9) * 45)
        for g, m in [
            (growth + growth[:1], sites),
            (growth, sites[:-1]),
            (growth[1:], sites),
        ]:
            with self.assertRaises(ValueError):
                validate_periods(paths, g, m)
        other = deepcopy(growth)
        other[0]["squared"] += 1
        with self.assertRaises(ValueError):
            validate_periods(paths, other, sites)
