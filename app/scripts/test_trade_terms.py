"""로스터의 과거 서명·이적 문구와 새 계약의 서명일을 구별한다."""

import unittest
from trade_terms import signing, identify


class TestTradeTerms(unittest.TestCase):
    def test_dates(self):
        self.assertEqual(
            signing(
                "Signed 2-yr/$8.8M contract September 17, 2026. Traded from ATL to DET October 4, 2026."
            ),
            ("2026-09-17", "standard"),
        )
        self.assertEqual(
            signing(
                "Signed 2-yr/$8.8M contract extension July 21, 2026. Signed 2-yr contract September 9, 2024."
            ),
            ("2026-07-21", "extension"),
        )
        self.assertEqual(
            signing("SIgned 1-yr minimum contract October 2, 2026."),
            ("2026-10-02", "standard"),
        )
        self.assertEqual(
            signing("Signed two-way contract July 4, 2026."), ("2026-07-04", "two_way")
        )

    def test_no_guess(self):
        for s in (
            "Signed a four-year contract in 2026.",
            "Traded to DET September 4, 2026.",
            "Signed 1-yr contract July 8, 2024. Option exercised June 28, 2026.",
            "Signed 10-day contract September 1, 2026.",
            "Signed extension June 31, 2026.",
        ):
            self.assertIsNone(signing(s), s)

    def test_rookie_extension(self):
        p = {
            "draft": {"year": 2023, "round": 1},
            "contract": {"raw": "Signed extension August 1, 2026."},
        }
        self.assertEqual(identify(p, False)["kind"], "rookie_extension")
        p["draft"]["round"] = 2
        self.assertEqual(identify(p, False)["kind"], "extension")

    def test_draft(self):
        p = {
            "draft": {"year": 2026, "pick": 41},
            "contract": {"raw": "Signed 3-yr/$8M contract July 27, 2026."},
        }
        self.assertEqual(identify(p, False), {"date": "2026-07-27", "kind": "draft"})
        self.assertIsNone(identify(p, True))
        p["draft"] = None
        self.assertEqual(identify(p, False), {"date": "2026-07-27", "kind": "standard"})
        p["contract"]["raw"] = "Signed two-way contract October 11, 2026."
        self.assertEqual(identify(p, True), {"date": "2026-10-11", "kind": "two_way"})
        self.assertIsNone(identify(p, False))
