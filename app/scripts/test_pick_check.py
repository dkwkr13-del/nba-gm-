"""같은 수령 후보 집합 안에서도 순번이나 연도가 바뀌면 잡아낸다."""

import unittest

from pick_check import teams, distribute, validate_year, distinctions


def encoded(year, first, second, outcomes):
    return "".join(
        origin + outcomes[rd][origin] if origin in outcomes[rd] else "------"
        for rd, order in enumerate((first, second))
        for origin in order
    )


def ordered(start):
    early = start.split()
    return early + sorted(set(teams) - set(early))


class Checks(unittest.TestCase):
    def test_swap_keeps_same_candidates(self):
        first = ordered("BKN HOU")
        second = ordered("GSW PHX")
        actual = distribute(2027, first, second, {})
        self.assertEqual(actual[0]["BKN"], "HOU")
        self.assertEqual(actual[0]["HOU"], "BKN")
        self.assertEqual(actual[0]["NYK"], "BKN")
        ok = encoded(2027, first, second, actual)
        validate_year(2027, ok, {})
        with self.assertRaisesRegex(ValueError, "BKN"):
            validate_year(2027, "BKNBKNHOUHOU" + ok[12:], {})
        with self.assertRaises(ValueError):
            validate_year(2027, ok[:6] + ok[0:6] + ok[12:], {})
        with self.assertRaises(ValueError):
            validate_year(2027, ok[:-6] + "------", {})

    def test_fork_and_rolling(self):
        first = ordered("BOS SAS LAC PHI")
        second = ordered("BOS")
        past = {2027: {k: i + 1 for i, k in enumerate(ordered("MIA DAL"))}}
        out = distribute(2028, first, second, past)
        self.assertEqual(out[0]["MIA"], "CHA")
        self.assertEqual(out[1]["MIA"], "CHA")
        self.assertEqual(out[1]["BOS"], "SAS")
        past[2027] = {"MIA": 15, "DAL": 3, "DEN": 7}
        expected = distribute(2028, first, second, past)
        self.assertEqual(expected[0]["MIA"], "MIA")
        self.assertNotEqual(expected[1]["MIA"], "CHA")

    def test_denver_stops_at_two(self):
        first = ordered("BOS CHA BKN SAS PHI DEN")
        for mask in range(16):
            prior = {}
            times = []
            for i in range(4):
                year = 2027 + i
                slot = ordered("DEN") if mask & (1 << i) else first
                own = distribute(year, slot, first, prior)[0]
                if own["DEN"] != "DEN":
                    times.append(year)
                prior[year] = {id: j for j, id in enumerate(slot, 1)}
            self.assertLessEqual(len(times), 2)
            if len(times) == 2:
                self.assertGreaterEqual(times[1] - times[0], 2)
            if not mask:
                self.assertEqual(times, [2027, 2029])

    def test_difference_details(self):
        from pathlib import Path
        import json

        x = json.loads(
            (Path(__file__).resolve().parents[1] / "audit/allocations.json").read_text()
        )
        picks = json.loads(
            (
                Path(__file__).resolve().parents[2]
                / "reports/phase11/source-index.json"
            ).read_text()
        )["picks"]
        review = distinctions(x["owners"], x["examples"], picks)
        self.assertEqual(len(review["gaps"]), 77)
        self.assertEqual(review["gaps"]["MIN:2029:1"]["kind"], "interpret")
        self.assertEqual(review["gaps"]["BKN:2028:2"]["kind"], "date")
        self.assertEqual(review["gaps"]["BOS:2028:2"]["kind"], "constrained")
        self.assertEqual(
            review["gaps"]["PHI:2027:2"],
            dict(kind="both", game=["PHI"], listed=["LAC"]),
        )
        self.assertEqual(review["gaps"]["TOR:2031:2"]["kind"], "transfer")
        self.assertEqual(review["gaps"]["UTA:2027:1"]["kind"], "more")
        self.assertEqual(review["gaps"]["POR:2027:1"]["kind"], "less")
        self.assertNotIn("IND:2029:1", review["gaps"])
        self.assertEqual(sum(g["n"] for g in review["groups"].values()), 77)

    def test_forfeit(self):
        first = ordered("IND LAC")
        second = ordered("BOS")
        actual = distribute(2029, first, second, {2027: {"DEN": 7}, 2028: {"DEN": 15}})
        self.assertNotIn("IND", actual[0])
        text = encoded(2029, first, second, actual)
        validate_year(2029, text, {2027: {"DEN": 7}, 2028: {"DEN": 15}})
        with self.assertRaises(ValueError):
            validate_year(
                2029, "INDLAC" + text[6:], {2027: {"DEN": 7}, 2028: {"DEN": 15}}
            )
