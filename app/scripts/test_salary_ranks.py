"""급여 순위는 명단의 선수 ID와 경기 시작 구단을 함께 확인한 뒤 금액을 비교한다."""

import unittest
from copy import deepcopy
import salary_ranks as audit


class SalaryTests(unittest.TestCase):
    def setUp(self):
        self.facts, self.index = audit.load()
        self.row = {
            "team": "CHA",
            "espn": {"name": "Coby White", "id": 4395651, "team": "CHA"},
        }

    def test_links(self):
        self.assertEqual(len(self.facts["sources"]), 13)
        self.assertEqual(len(self.index), 458)
        self.assertEqual(len(self.facts["rows"]), 513)
        self.assertEqual(audit.match(self.index, self.row), 26811593)
        self.assertEqual(
            self.row["ranking"], [dict(rank=81, page=3, team="CHA", amount=26811593)]
        )

    def test_conflicts_and_unrelated_rows(self):
        for wrong in (
            {"team": "MIN"},
            {"espn": dict(name="Other", id=4395651, team="CHA")},
            {"espn": dict(name="Coby White", id=0, team="CHA")},
        ):
            row = {**self.row, **wrong}
            self.assertIsNone(audit.match(self.index, row))
            self.assertNotIn("ranking", row)
        values = self.index[4395651]
        values.append(deepcopy(values[0]))
        self.assertEqual(audit.match(self.index, self.row), 26811593)
        values[1][4] += 1
        self.assertIsNone(audit.match(self.index, self.row))
        self.assertEqual(len(self.row["ranking"]), 2)

    def test_rejects_mislabeled_pages_or_repeated_ranks(self):
        for field, bad in [(0, 2), (1, 3), (2, 0), (3, "XX"), (4, -1), (5, "")]:
            altered = deepcopy(self.facts)
            altered["rows"][0][field] = bad
            with self.assertRaises(ValueError):
                audit.validate(altered)
        self.facts["sources"]["salary-espn-3"]["url"] = (
            "https://www.espn.com/nba/salaries"
        )
        with self.assertRaises(ValueError):
            audit.validate(self.facts)


if __name__ == "__main__":
    unittest.main()
