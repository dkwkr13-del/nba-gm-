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

    def test_game_benchmarks_are_the_same_six_series_as_the_offline_report(self):
        from historical import export_game, compare_records

        actual, _ = compare_records({})
        slim = export_game()
        self.assertEqual(sum(len(b["series"]) for b in slim), len(actual))
        for i, row in enumerate(actual):
            band = slim[i // 10]
            self.assertEqual((band["low"], band["high"]), (row["low"], row["high"]))
            entry = band["series"][i % 10]
            for key in ("played", "regular", "n"):
                self.assertEqual(entry[key], row[key])
            self.assertEqual(
                entry["minutes10"], round(10 * row["n"] * row["minutes_in_year"])
            )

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

    def test_new_confirmation_seeds_do_not_reuse_the_calibration_seeds(self):
        from careers import matrix

        baseline = matrix(20)
        extra = matrix(5, 30)
        recent = matrix(5, 50)
        final = matrix(10, 70)
        long = matrix(0, 0, "six")
        trials = [baseline, extra, recent, final, long]
        self.assertEqual([len(x) for x in trials], [40, 10, 10, 20, 6])
        self.assertEqual(long[:3], matrix(0, 0, "three"))
        for cohort in (final, long):
            self.assertEqual(
                sum(mode == "generated" for _, mode, _ in cohort), len(cohort) // 2
            )
        for i, x in enumerate(trials):
            for y in trials[i + 1 :]:
                self.assertTrue({v[0] for v in x}.isdisjoint(v[0] for v in y))
        for n, step, w in [(-2, 0, None), (4, -1, None), (0, 0, "seven")]:
            with self.assertRaises(ValueError):
                matrix(n, step, w)

    def test_pairing_is_by_same_settings_and_first_pool_not_by_rank_or_file_order(self):
        from historical import paired_development

        def row(seed, playing):
            history = [dict(gp=0, min=0)] * 10 + [
                dict(gp=40 if playing else 0, min=640 if playing else 0)
            ]
            return dict(
                seed=seed,
                club="ATL",
                mode="default",
                cohort=[
                    dict(
                        pick=i + 1,
                        key=str((60 - i) if playing else i + 1),
                        history=history,
                    )
                    for i in range(60)
                ],
            )

        a = [row(i, False) for i in range(20)]
        b = [row(i, True) for i in reversed(range(20))]
        result = paired_development(a, b, modes=("default",))
        full = result["default"][0]
        self.assertEqual(full["regular"]["change"], 60)
        self.assertEqual(full["played"]["lo"], 60)
        self.assertEqual(result["default"][2]["played"]["hi"], 9)
        b[0]["cohort"][1]["key"] = "changed"
        with self.assertRaises(ValueError):
            paired_development(a, b, modes=("default",))
        with self.assertRaises(ValueError):
            paired_development(a, a[:-1], modes=("default",))

    def test_age_at_selection_includes_the_recent_short_drafts(self):
        from historical import compare_records, history_input, validate_ages

        raw = history_input()
        _, info = compare_records({})
        self.assertEqual(len(info["sources"]), 48)
        self.assertEqual(info["entryAges"], raw["entryAges"])
        ages = raw["entryAges"]
        self.assertEqual(sum(map(len, ages.values())), 1193)
        recent = [a for key, group in ages.items() if int(key) >= 2017 for a in group]
        self.assertEqual(len(recent), 593)
        self.assertAlmostEqual(sum(recent) / len(recent), 20.38, places=2)
        for edit in [
            {"2024": ages["2025"]},
            {"2021": [None] * 60},
            {"2026": [16] * 60},
            {"2027": [18] * 60},
        ]:
            with self.assertRaises(ValueError):
                validate_ages({**ages, **edit})
