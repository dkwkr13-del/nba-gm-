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

        years.append(
            dict(
                year=yr,
                ages=[19] + [22] * 58 + [None if 2029 <= yr <= 2033 else 22],
                series=[band(a, b) for a, b in BANDS],
            )
        )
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
            dict(
                people=7,
                totalGP=259,
                short=1,
                bench=1,
                regular=4,
                core=2,
                heavy=2,
                extended=1,
            ),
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
        self.assertAlmostEqual(rows[-2]["court"], 26652 / 2460)
        self.assertAlmostEqual(rows[-1]["court"], 59 / 2460)
        self.assertEqual(rows[-2]["version"], "actual")
        scenarios["after"][0]["years"][0]["gp"].append(42)
        with self.assertRaises(ValueError):
            summarize_minutes(scenarios)

    def test_later_uses_the_right_draft_size_and_checks_all_bands(self):
        path = trace()
        rows = summarize_later([path], [path])
        self.assertEqual(len(rows), 39 * 6 * 10)
        self.assertEqual(rows[0]["age_sum"], 60 * 22 - 3)
        self.assertEqual(rows[10]["age_sum"], 5 * 22 - 3)
        self.assertEqual(rows[60]["age_sum"], 59 * 22 - 3)
        faulty = trace()
        faulty["classes"][2]["ages"].append(21)
        with self.assertRaises(ValueError):
            summarize_later([faulty], [faulty])
        without_third = trace()
        entry = without_third["classes"][1]
        entry["ages"][2], entry["ages"][-1] = None, 22
        for group, change in ((entry["series"][1], -1), (entry["series"][-1], 1)):
            for s in group["series"]:
                s.update(
                    n=s["n"] + change,
                    played=s["played"] + change,
                    regular=s["regular"] + change,
                    minutes10=s["minutes10"] + change * 5000,
                )
        gaps = summarize_later([without_third], [without_third])
        self.assertEqual(gaps[70]["age_sum"], 4 * 22 - 3)
        self.assertEqual(gaps[110]["age_sum"], 15 * 22)
        faulty = trace()
        faulty["classes"][2]["ages"][2] = 16
        with self.assertRaises(ValueError):
            summarize_later([faulty], [faulty])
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

    def test_peak_is_from_the_first_eleven_camps_of_the_original_draft(self):
        from opportunity import summarize_peaks

        def athlete(pick):
            ongoing = dict(ovr=71, active=True)
            off = dict(ovr=None, active=False)
            return dict(
                pick=pick,
                ovr=92,
                history=[off, ongoing if pick != 1 else off]
                + [off] * 8
                + [
                    dict(active=True, ovr=84) if pick == 3 else off,
                    dict(ovr=95, active=True),
                ],
            )

        base = [athlete(i) for i in range(1, 62)]

        def stats(people):
            return summarize_peaks({"after": [dict(cohort=people, mode="default")]})

        rows = stats(base)
        self.assertEqual(len(rows), 4)
        self.assertEqual([r["n"] for r in rows], [3, 11, 16, 30])
        first = rows[0]
        self.assertEqual(
            (
                first["seen"],
                first["ovr71"],
                first["ovr78"],
                first["ovr84"],
                first["ovr90"],
            ),
            (2, 2, 1, 1, 0),
        )
        self.assertEqual(first["peak"], 77.5)
        self.assertEqual(first["entry"], 92)
        for bad in (base[1:], base + [base[0]]):
            with self.assertRaises(ValueError):
                stats(bad)
        base[0]["history"][3]["ovr"] = 82
        with self.assertRaises(ValueError):
            stats(base)
