"""선수 기회와 후속 기수 집계가 선발·출전·등록의 차이를 보존하는지 확인한다."""

from unittest import TestCase
from historical import BANDS
from opportunity import summarize_minutes, rounded, league_role, summarize_later


def trace():
    years = []
    for yr in range(2028, 2067):

        def band(low, high):
            n = high - low + 1 - int(2029 <= yr <= 2033 and high == 60)
            return dict(
                low=low,
                high=high,
                series=[
                    dict(n=n, played=n, regular=n, minutes10=n * 5000)
                    for _ in range(10)
                ],
            )

        years.append(dict(year=yr, series=[band(a, b) for a, b in BANDS]))
    return dict(
        seed=55001, mode="default", club="BOS", matched=600, complete=445, classes=years
    )


class DepthTest(TestCase):
    def test_same_rounding_as_game_for_an_entire_league(self):
        self.assertEqual(rounded(30, 4350), 15)
        self.assertEqual(rounded(30, 4349), 14)
        self.assertEqual(rounded(5, 1775), 36)
        counts = league_role(
            [(30, 15), (29, 37), (7, 12), (60, 28), (31, 14), (31, 32), (71, 36)]
        )
        self.assertEqual(
            counts,
            dict(people=7, short=1, bench=1, regular=4, core=2, heavy=2, extended=1),
        )
        with self.assertRaises(ValueError):
            league_role([(24, 11), (0, 0)])

    def test_game_and_actual_are_independent_samples(self):
        scenarios = {"after": [dict(years=[dict(gp=[30, 29], mpg=[14, 28], played=2)])]}
        rows = summarize_minutes(scenarios)
        self.assertEqual(len(rows), 20)
        self.assertEqual(rows[-1]["regular"], 0)
        self.assertEqual(rows[-1]["bench"], 1)
        self.assertEqual(rows[0]["year"], 2008)
        self.assertEqual(rows[-2]["year"], 2026)
        self.assertEqual(rows[-2]["version"], "actual")
        scenarios["after"][0]["years"][0]["gp"].append(42)
        with self.assertRaises(ValueError):
            summarize_minutes(scenarios)

    def test_later_uses_the_right_draft_size_and_checks_all_bands(self):
        path = trace()
        rows = summarize_later([path], [path])
        self.assertEqual(len(rows), 39 * 6 * 10)
        self.assertEqual(
            sum(
                r["n"]
                for r in rows
                if r["low"] == 1 and r["high"] == 60 and r["year"] == 10
            ),
            39 * 60 - 5,
        )
        with self.assertRaises(ValueError):
            summarize_later([path, path], [path])
        with self.assertRaises(ValueError):
            summarize_later([path], [dict(path, club="CLE")])
        path["classes"][1]["series"][-1]["series"][9]["n"] = 15
        with self.assertRaises(ValueError):
            summarize_later([path], [path])
        path["classes"].pop()
        with self.assertRaises(ValueError):
            summarize_later([path], [path])
