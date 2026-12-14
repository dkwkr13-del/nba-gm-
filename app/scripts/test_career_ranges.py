"""지명 순위별 경력 분포에서 급여 관측과 0분 출전을 구분한다."""

import unittest
from career_ranges import distribution, career_ranges


def observation(minutes, games, salary, share, missed=0):
    return dict(
        min=minutes,
        gp=games,
        missed=missed,
        active=bool(salary),
        salary=salary,
        share=share,
        starts15=int(games >= 30 and minutes / games >= 15),
        retired=not salary and games > 0,
        tw=False,
    )


def item(pick, obs):
    return dict(pick=pick, history=[obs] * 11)


class TestCareerRanges(unittest.TestCase):
    def test_non_contract_is_not_a_zero_salary_and_non_play_is_zero_minutes(self):
        data = [
            observation(0, 0, 0, 0),
            observation(0, 0, 4_000_000, 0.02, 20),
            observation(1200, 60, 16_000_000, 0.08),
            observation(450, 30, 0, 0, 4),
        ]
        result = distribution(data)
        self.assertEqual(
            (
                result["n"],
                result["active"],
                result["played"],
                result["rotation"],
                result["retired"],
            ),
            (4, 2, 2, 2, 1),
        )
        self.assertEqual(result["min_p10"], 0)
        self.assertEqual(result["min_p50"], 225)
        self.assertAlmostEqual(result["min_p90"], 975)
        self.assertEqual(result["pay_p50"], 10_000_000)
        self.assertEqual(result["share_p50"], 5)
        self.assertEqual(result["mpg_p50"], 17.5)
        self.assertEqual(result["missed_p50"], 2)
        self.assertAlmostEqual(result["gp_p90"], 51)

    def test_no_observations(self):
        result = distribution([observation(0, 0, 0, 0)])
        for key in ("pay_p10", "share_p50", "mpg_p90"):
            self.assertIsNone(result[key])
        self.assertEqual(result["min_p90"], 0)
        with self.assertRaises(ValueError):
            distribution([])
        for change in (dict(active=True), dict(gp=-1), dict(min=20), dict(share=0.07)):
            with self.assertRaises(ValueError):
                distribution([{**observation(0, 0, 0, 0), **change}])

    def test_multi_path_bands(self):
        def career(mode):
            n = 101 if mode == "default" else 140
            return dict(
                mode=mode,
                cohort=[
                    item(min(i, 61), observation(i, 1, 300_000, 0.02))
                    for i in range(1, n + 1)
                ],
            )

        cases = dict(
            after=[career("default"), career("generated"), career("default")],
            holdout=[career("generated")],
        )
        rows = career_ranges(cases)
        self.assertEqual(len(rows), 3 * 7 * 5)

        def row(key, mode, low, high, year):
            hits = [
                r
                for r in rows
                if (r["version"], r["mode"], r["low"], r["high"], r["after_years"])
                == (key, mode, low, high, year)
            ]
            self.assertEqual(len(hits), 1)
            return hits[0]

        self.assertEqual(row("after", "default", 1, 60, 10)["n"], 120)
        self.assertEqual(row("after", "default", 61, 61, 3)["n"], 82)
        self.assertEqual(row("after", "generated", 61, 61, 5)["n"], 80)
        self.assertEqual(row("holdout", "generated", 1, 5, 0)["min_p50"], 3)
        self.assertEqual(row("after", "default", 31, 45, 1)["careers"], 2)
        self.assertEqual(row("after", "generated", 46, 60, 1)["n"], 15)
        self.assertEqual(row("after", "default", 6, 14, 1)["n"], 18)
        self.assertEqual(row("after", "generated", 15, 30, 1)["n"], 16)

    def test_distribution_retains_small_samples_without_zero_filling(self):
        first = observation(0, 0, 510_000, 0.002)
        first["tw"] = True
        values = distribution([first, observation(0, 0, 0, 0)])
        self.assertEqual(values["tw"], 1)
        self.assertEqual(values["pay_p90"], 510_000)
        self.assertEqual(values["share_p10"], 0.2)
        self.assertEqual(values["retired"], 0)
