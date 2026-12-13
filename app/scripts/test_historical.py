"""지명 뒤 같은 기간의 정규시즌 출전과 특정 시점의 계약을 구분한다."""

from unittest import TestCase
from historical import season_series, band_metrics, validate_paths, snapshot, measure


class HistoryTests(TestCase):
    def test_opportunity_is_season_specific_and_counts_a_late_return(self):
        a = [[0, 0], [30, 4500], [20, 4000], [0, 0], [40, 5999]]
        stats = band_metrics([a, [[0, 0]] * 5], 5)
        self.assertEqual(stats["played"], 1)
        self.assertEqual(stats["regular"], 0)
        self.assertEqual(stats["ever"], 1)
        self.assertEqual(stats["ever_regular"], 1)
        self.assertEqual(stats["minutes"], 724.95)
        self.assertEqual(stats["total_gp"], 90)
        self.assertEqual(stats["minutes_in_year"], 299.95)
        self.assertEqual(stats["in_past_year"], 0)

    def test_difference_of_running_totals_is_not_all_time_minutes(self):
        path = [dict(gp=0, min=0), dict(gp=30, min=459), dict(gp=41, min=759)]
        self.assertEqual(season_series(path, 2), [[30, 4590], [11, 3000]])
        for tail in [dict(gp=21, min=760), dict(gp=31, min=455)]:
            with self.assertRaises(ValueError):
                season_series(path[:2] + [tail], 2)
        with self.assertRaises(ValueError):
            season_series(path, 10)

    def test_observed_paths_are_unique_and_expiring_players_stay_in_the_denominator(
        self,
    ):
        from historical import history_input

        raw = history_input()
        byYear = raw["cohorts"]
        paths = [[line[1:] for line in group] for group in byYear.values()]
        rows = list(measure(paths, "actual"))
        self.assertEqual(len(rows), 60)
        full = next(
            s for s in rows if s["year"] == 10 and s["low"] == 1 and s["high"] == 60
        )
        self.assertEqual(
            (full["n"], full["careers"], full["played"], full["regular"]),
            (600, 10, 186, 141),
        )
        self.assertEqual((full["lo"], full["hi"]), (11, 24))
        self.assertEqual(
            sum(r["played"] for r in rows if r["year"] == 10 and r is not full),
            full["played"],
        )
        with self.assertRaises(ValueError):
            list(measure([paths[0][1:]], "actual"))
        for bad in [
            {**byYear, "2007": byYear["2008"]},
            {**byYear, "2016": byYear["2016"][:59]},
        ]:
            with self.assertRaises(ValueError):
                validate_paths(bad)
        byYear["2016"][0][2] = [0, 24]
        with self.assertRaises(ValueError):
            validate_paths(byYear)

    def test_current_contract_link_is_a_separate_measure(self):
        from historical import history_input

        raw = history_input()
        obs = snapshot(raw)
        self.assertEqual(sum(r["n"] for r in obs.values()), 773)
        self.assertEqual(obs[2016]["signed"], 14)
        self.assertEqual(obs[2016]["bands"], [4, 5, 3, 1, 1])
        self.assertEqual(sum(obs[y]["signed"] for y in range(2023, 2027)), 194)
        raw["classes"]["2014"][0] = raw["classes"]["2016"][0]
        with self.assertRaises(ValueError):
            snapshot(raw)
