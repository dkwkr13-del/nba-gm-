"""지역별 이동과 한 선수의 복수 계약을 중복 없이 합산한다."""

from copy import deepcopy
from unittest import TestCase
from assignment_report import season_counts, assignment_table


class AssignmentCase(TestCase):
    def setUp(self):
        self.loan = ["A", "id", "standard", 0, "2026-10-30", "2026-11-10", 3, "이적"]
        self.rehab = [
            "B",
            "v",
            "standard",
            10,
            "2026-11-12",
            "2026-11-15",
            1,
            "복귀전 완료",
            ["2026-11-10", 15, "2026-11-12", "2026-11-12"],
        ]
        self.data = dict(
            year=2027,
            ids=["A", "B"],
            assignments=[
                self.loan,
                ["B", "id", "standard", 0, "2026-11-10", "2026-11-11", 0, "방출"],
                ["B", "id", "twoWay", 0, "2026-11-20", "2027-03-29", 34, "일정 종료"],
                self.rehab,
            ],
        )

    def test_reuse(self):
        out = season_counts(self.data)
        for key, n in dict(
            people=2,
            visits=3,
            games=4,
            empty=1,
            clubs=2,
            consent=1,
            completed=1,
            twoPeople=1,
            twoVisits=1,
            twoGames=34,
            shared=1,
            repeat=1,
            multi=1,
            rookies=2,
        ).items():
            self.assertEqual(out[key], n, key)
        runs = dict(after=[dict(seed=1, club="A", mode="generated", years=[self.data])])
        self.assertEqual(
            assignment_table(runs),
            [dict(group="after", seed=1, club="A", mode="generated", year=2027, **out)],
        )

    def test_invalid(self):
        for i, k, value in [
            (0, 0, "C"),
            (0, 3, 3),
            (0, 4, "2025-12-12"),
            (0, 5, "2026-11-12"),
            (3, 8, None),
            (3, 6, 2),
            (3, 8, ["2026-11-10", 11, "2026-11-12", "2026-11-11"]),
            (2, 6, 48),
            (1, 7, None),
        ]:
            row = deepcopy(self.data)
            row["assignments"][i][k] = value
            with self.subTest(k=k, value=value), self.assertRaises(ValueError):
                season_counts(row)
        with self.assertRaises(ValueError):
            season_counts(dict(year=2027, ids=["A"]))
