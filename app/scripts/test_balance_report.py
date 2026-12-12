"""7단계 시뮬레이션 집계용 작은 고정 표본. app에서 python scripts/test_balance_report.py로 실행한다."""

import unittest
from balance_report import bands, matched, paired, quantile


def player(pick, age, start, end, pos="PG", ovr=70):
    def entry(active):
        return dict(
            age=age if active else None,
            active=active,
            tw=False,
            gp=0,
            min=0,
            missed=0,
            starts15=0,
            stars=0,
            retired=False,
            share=0.1 if active else 0,
            salary=100 if active else 0,
        )

    return dict(pick=pick, ovr=ovr, pos=pos, history=[entry(start) for _ in range(10)] + [entry(end)])


def sample(mode, cohort, seed=137):
    return dict(mode=mode, cohort=cohort, seed=seed, club="BOS")


class SummaryTests(unittest.TestCase):
    def test_equal_stratum_weights(self):
        # 두 집단의 크기는 각각 3:1, 2:3이다. 두 버전 모두 각 집단의 평균에 1:2만큼 가중한다.
        a = [player(15 + i, 18, True, i < 2, "PG/SG") for i in range(3)]
        a.extend(player(18 + i, 20, True, False) for i in range(2))
        a.append(player(20, 18, False, True))
        b = [player(16, 18, True, False)]
        b.extend(player(17 + i, 20, True, i == 0) for i in range(3))
        b.append(player(21, 20, True, True, "SG"))
        row = next(
            r
            for r in matched([sample("default", a), sample("generated", b)])
            if r["low"] == 15 and r["match"] == "age_ovr_pos"
        )
        self.assertEqual((row["cells"], row["weight"], row["default_n"], row["generated_n"]), (2, 3, 5, 4))
        self.assertAlmostEqual(row["default_active"], 200 / 9)
        self.assertAlmostEqual(row["difference_pp"], 0)

    def test_missing_overlap_is_not_a_zero_outcome(self):
        groups = [
            sample("default", [player(3, 18, True, True)]),
            sample("generated", [player(3, 22, True, False)]),
        ]
        row = next(r for r in matched(groups) if r["match"] == "age" and r["high"] == 5)
        self.assertEqual(row["weight"], 0)
        self.assertIsNone(row["default_active"])
        self.assertIsNone(row.get("difference_pp"))

    def test_pairing_by_seed_and_excluding_undrafted(self):
        first = player(1, 18, True, True)
        stash = player(29, 20, False, True)
        undrafted = player(61, 22, True, True)
        a = [sample("default", [first], 2), sample("default", [stash, undrafted], 1)]
        b = [sample("default", [undrafted], 1), sample("default", [first, stash], 2)]
        results = list(paired(a, b))
        self.assertEqual([r["delta"] for r in results if r["after_years"] == 10], [-1, 1])
        self.assertEqual([r["delta"] for r in results if r["after_years"] == 1], [0, 0])

    def test_draft_groups_and_salary_distribution(self):
        group = [player(i, 19, True, i % 2 == 0) for i in range(1, 62)]
        group[1]["history"][10].update(tw=True, min=0, salary=1000)
        data = [sample(m, group) for m in ["default", "generated"]]
        rows = [r for r in bands(data, "after") if r["mode"] == "default" and r["after_years"] == 10]
        self.assertEqual([r["n"] for r in rows], [5, 9, 16, 15, 15, 1, 60])
        self.assertEqual((rows[-1]["tw"], rows[-1]["active"], rows[-1]["median_salary"]), (1, 30, 100))
        self.assertIsNone(rows[-2]["median_salary"])
        self.assertEqual(quantile([2, 12], 0.9), 11)


if __name__ == "__main__":
    unittest.main()
