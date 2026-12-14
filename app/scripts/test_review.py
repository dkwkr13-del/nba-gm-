"""출판용 보고서의 경로 누락·숫자·특수문자 검증."""

from pathlib import Path
from unittest import TestCase
from importlib.util import spec_from_file_location, module_from_spec
import json

spec = spec_from_file_location(
    "phase11", Path(__file__).resolve().parents[2] / "reports/phase11/render.py"
)
report = module_from_spec(spec)
spec.loader.exec_module(report)


class ReviewCase(TestCase):
    def test_all_salary_and_minute_distributions_keep_denominators_and_known_medians(
        self,
    ):
        from career_ranges import career_ranges
        from balance_report import bands
        import copy

        def observation(minutes, games, pay, share):
            return dict(
                min=minutes,
                gp=games,
                salary=pay,
                active=bool(pay),
                share=share,
                tw=False,
                missed=0,
                starts15=0,
                retired=False,
                stars=0,
            )

        def item(pick, obs):
            return dict(pick=pick, history=[obs] * 11, ovr=75)

        def template(mode):
            n = 101 if mode == "default" else 140
            rows = [
                item(min(i, 61), observation(i * 2, 1, i * 100_000, 0.01))
                for i in range(1, 61)
            ]
            rows.extend(item(61, observation(0, 0, 0, 0)) for _ in range(n - 60))
            return dict(mode=mode, cohort=rows, years=[{"league": {}}])

        presets = [template("default"), template("generated")]
        groups = {
            label: presets * (count // 2) for label, (count, _) in report.GROUPS.items()
        }
        ranges = career_ranges(groups)
        cohorts = [
            row for label, paths in groups.items() for row in bands(paths, label)
        ]
        report.verify_ranges(ranges, cohorts)
        for target, change in [
            (0, dict(n=1)),
            (0, dict(min_p10=500)),
            (0, dict(mpg_p90=None)),
            (0, dict(share_p50=99)),
            (0, dict(pay_p90=float("inf"))),
            (0, dict(tw=999)),
            (0, dict(played=0)),
            (0, dict(rotation=999)),
            (0, dict(injured=1)),
            (0, dict(low=70)),
            (0, dict(retired=-1)),
            (25, dict(pay_p50=0)),
        ]:
            broken = copy.deepcopy(ranges)
            broken[target].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                report.verify_ranges(broken, cohorts)
        for broken in (ranges[:-1], ranges + [ranges[0]], ranges[:-1] + [ranges[0]]):
            with self.assertRaises(ValueError):
                report.verify_ranges(broken, cohorts)

    def test_scout_replay_requires_the_same_denominators_in_all_nine_views(self):
        def sample(n, mode):
            count = n * {"both": 241, "default": 101, "generated": 140}[mode]
            boards = n * (2 if mode == "both" else 1)
            entry = dict(
                mae=2,
                width=6,
                cover=90,
                games=0,
                zero=count,
                split=0,
                paired=[0, boards, 0],
            )
            for key, factor in [("top", 15), ("lower", 30)]:
                entry.update(
                    {
                        key + "N": boards * factor,
                        key + "Hit": boards,
                        key + "Dnp": 0,
                        key + "MeanMinutes": 1200,
                    }
                )
            return dict(
                boards=boards,
                candidates=count,
                drafted=boards * 60,
                rotation=boards * 6,
                minutes=1500,
                never=0,
                methods={
                    k: dict(entry)
                    for k in ["public", "hill", "park", "novak", "pair", "late"]
                },
            )

        def make():
            return {
                k: {m: sample(n, m) for m in ("both", "default", "generated")}
                for k, n in [("after", 20), ("fresh", 10), ("all", 30)]
            }

        report.check_scouts(make())
        for change in [
            lambda d: d["all"]["both"].update(candidates=7200),
            lambda d: d["after"]["generated"]["methods"].pop("late"),
            lambda d: d["fresh"]["default"]["methods"]["park"].update(topHit=151),
            lambda d: d["fresh"]["default"]["methods"]["hill"].update(paired=[0, 0, 0]),
            lambda d: d["all"]["generated"]["methods"]["pair"].update(lowerHit=27),
            lambda d: d["all"]["default"]["methods"]["hill"].update(cover=111),
        ]:
            data = make()
            change(data)
            with self.assertRaises(ValueError):
                report.check_scouts(data)

    def test_mask_close_tag_and_keep_korean(self):
        obj = {"team": "공격 </script><strong>", "wins": 42.5}
        html = report.payload(obj)
        self.assertNotIn("<", html)
        self.assertEqual(json.loads(html), obj)

    def test_g_league_windows(self):
        path = dict(group="long", seed=2, mode="generated", club="WAS", years=1)
        row = dict(
            group="long",
            seed=2,
            mode="generated",
            club="WAS",
            year=2027,
            people=108,
            visits=465,
            games=1940,
            empty=4,
            repeat=55,
            multi=11,
            clubs=30,
            rookies=218,
            first=132,
            second=91,
            consent=24,
            completed=22,
            shortage=68,
            recall=320,
            released=15,
            traded=8,
            ended=30,
            treatment=2,
            twoPeople=56,
            twoVisits=79,
            twoGames=1000,
            converted=10,
            shared=13,
        )
        report.verify_assignments([path], [row])
        for rows in [
            [],
            [row, row],
            [{**row, "shortage": 69}],
            [{**row, "year": 2028}],
            [{**row, "first": 0}],
            [{**row, "consent": 22, "completed": 23, "rookies": 220}],
            [{**row, "twoVisits": 55}],
            [{**row, "shared": 60}],
        ]:
            with self.assertRaises(ValueError):
                report.verify_assignments([path], rows)

    def test_reject_missing_or_reused_careers(self):
        rows = []
        for version, (count, years) in report.GROUPS.items():
            rows.extend(
                dict(
                    group=version,
                    seed=i,
                    mode="default",
                    club="BOS",
                    n=1230 * years,
                    years=years,
                    warnings=0,
                    sha256=f"{len(rows):064x}",
                )
                for i in range(count)
            )
        report.validate(rows)
        for edits in [
            dict(years=10),
            dict(n=1229),
            dict(warnings=1),
            dict(sha256=rows[1]["sha256"]),
            dict(seed=1),
            dict(group="misc"),
        ]:
            with self.assertRaises(ValueError):
                report.validate([{**rows[0], **edits}, *rows[1:]])
        with self.assertRaises(ValueError):
            report.validate(rows[1:])

    def test_read_picks_without_source_markup(self):
        data = report.public_data()
        self.assertEqual(len(data["paths"]), 420)
        self.assertEqual(len(data["sources"]), 266)
        self.assertEqual(sum(v["diff"] for v in data["paths"]), 77)
        self.assertEqual(sum(v["changed"] for v in data["paths"]), 2)
        self.assertEqual(sum(bool(v["later"]) for v in data["paths"]), 4)
        self.assertEqual(sum(v["status"] == "lost" for v in data["paths"]), 5)
        self.assertEqual(data["players"], 526)

    def test_club_salary_totals(self):
        clubs = {v["club"]: v for v in report.public_data()["aprons"]}
        self.assertEqual(len(clubs), 30)
        self.assertEqual(sum(c["extra"] for c in clubs.values()), 43429384)
        self.assertEqual(sum(c["included"] for c in clubs.values()), 12933061)
        self.assertEqual(clubs["DEN"]["apron"], 225078012)
        self.assertEqual(clubs["GSW"]["space"], 347569)
        self.assertEqual(clubs["NOP"]["extra"], 4482804)
        self.assertEqual(clubs["BKN"]["extra"], 0)
        self.assertEqual(
            {c for c, v in clubs.items() if v["apron"] > 221686000}, {"DEN", "ORL"}
        )
        self.assertTrue(
            all(c["space"] is None or c["space"] >= 0 for c in clubs.values())
        )

    def test_contract_and_pick_explanations_match_the_game(self):
        data = report.public_data()
        players = {p["key"]: p for p in data["contracts"]}
        self.assertEqual(len(players), 526)
        self.assertEqual(sum(p["unresolved"] for p in players.values()), 10)
        self.assertEqual(sum("espn" in p for p in players.values()), 525)
        rank = [
            p["ranking"] for p in players.values() if p.get("ranking") and not p["tw"]
        ]
        self.assertEqual(len(rank), 426)
        self.assertEqual(sum(r["amount"] is None for r in rank), 12)
        self.assertEqual(sum("impact" in r for r in rank), 15)
        result = players["cha-coby-white"]["ranking"]["impact"]
        self.assertEqual((result["previousSpace"], result["space"]), (351894, -3620193))
        self.assertEqual(players["hou-tari-eason"]["rows"][1]["delta"], -60000)
        self.assertFalse(
            any(p["unresolved"] and p["rows"][0]["delta"] for p in players.values())
        )
        self.assertEqual(len(data["unmatchedEspn"]), 4)
        self.assertEqual(players["lal-luka-doncic"]["maximum"]["byPrior"], 48299643)
        self.assertEqual(
            players["phi-vj-edgecombe"]["precision"][1]["before"], 12219720
        )
        self.assertTrue(players["nop-aj-johnson"]["subsequentDecline"])
        self.assertEqual(players["phx-dillon-brooks"]["rows"][0]["delta"], 0)
        self.assertEqual(players["phx-dillon-brooks"]["rows"][0]["incentive"], 1000000)
        self.assertEqual(players["den-trevon-brazile"]["rows"][-1]["amount"], 2918152)
        self.assertEqual(sum("deal" in p for p in players.values()), 78)
        self.assertEqual(
            sum(p.get("deal", {}).get("option") == "MO" for p in players.values()), 6
        )
        self.assertEqual(
            players["mia-ryan-conwell"]["rows"][1]["gameGuarantee"], 1147185
        )
        self.assertEqual(players["bos-payton-pritchard"]["rows"][-1]["option"], "MO")
        self.assertTrue(players["hou-isaiah-crawford"]["unresolved"])
        self.assertEqual(data["checks"]["lottery"]["entries"], 860160)
        self.assertEqual(sum(v["n"] for v in data["groups"].values()), 77)
        self.assertEqual(sum(bool(v.get("gap")) for v in data["paths"]), 77)
        self.assertIn("총액은 같습니다", players["bkn-keon-ellis"]["note"])
        for item in data["paths"]:
            self.assertIn(item["key"], item["related"])
            self.assertIn("draft" + str(item["year"]), item["sources"])
            self.assertTrue(item["rule"])
            self.assertEqual(
                sum(v[0] for v in item["witnesses"].values()),
                0 if item["status"] == "lost" else 2048,
            )

    def test_rank_totals_do_not_confuse_duplicate_salaries_with_players(self):
        data = report.public_data()
        result = data["salaryRanks"]
        self.assertEqual(
            (result["n"], result["unique"], result["outside"]), (513, 458, 17)
        )
        self.assertEqual(
            result["statuses"],
            {"ambiguous": 12, "match": 371, "base": 4, "different": 39, "missing": 9},
        )
        self.assertEqual(result["shift"], 6072103)
        self.assertEqual(result["clubs"], 12)
        self.assertEqual(result["players"], 15)
        entry = next(p for p in data["contracts"] if p["key"] == "min-ayo-dosunmu")
        entry["ranking"]["impact"]["previous"] += 1
        with self.assertRaises(ValueError):
            report.verify_salaries(data["contracts"], data["aprons"], data["cba"])

    def test_rejects_previous_or_incomplete_followup_tables(self):
        rows = [
            dict(
                year=i, before=1, after=2, both=1, beforeOnly=0, afterOnly=1, neither=1
            )
            for i in range(1, 6)
        ]
        rec = dict(n=3, years=rows)
        report.check_followup(rec)
        for case in (
            None,
            {},
            dict(n=3),
            dict(n=4, years=rows),
            dict(n=3, years=rows[:-1]),
            dict(n=3, years=[{**rows[0], "before": 2}, *rows[1:]]),
            dict(
                n=3,
                years=[
                    {**rows[0], "afterOnly": -1, "neither": 3, "after": 0},
                    *rows[1:],
                ],
            ),
        ):
            with self.assertRaises(ValueError):
                report.check_followup(case)

    def test_history_requires_every_band_for_both_opening_options(self):
        rows = []
        for name, n in report.class_samples().items():
            for a, b in report.BANDS:
                for year in range(1, 11):
                    rows.append(
                        dict(
                            version=name,
                            low=a,
                            high=b,
                            careers=n,
                            year=year,
                            n=(b - a + 1) * n,
                            played=n,
                            regular=0,
                        )
                    )
        report.class_coverage(rows)
        self.assertEqual(len(rows), 780)
        for edit in (
            dict(played=601),
            dict(regular=11),
            dict(version="v7"),
            dict(year=2),
            dict(n=599),
            dict(careers=9),
        ):
            with self.assertRaises(ValueError):
                report.class_coverage([{**rows[0], **edit}] + rows[1:])
        with self.assertRaises(ValueError):
            report.class_coverage(rows[:-1])

    def test_peak_rate_subsets_and_denominators(self):
        rows = []
        for name, n in report.class_samples().items():
            if name == "actual":
                continue
            version, mode = name.split("-")
            for lo, hi in [(1, 3), (4, 14), (15, 30), (31, 60)]:
                size = n * (hi - lo + 1)
                rows.append(
                    dict(
                        version=version,
                        mode=mode,
                        low=lo,
                        high=hi,
                        n=size,
                        seen=size,
                        ovr71=6,
                        ovr73=4,
                        ovr78=3,
                        ovr84=1,
                        ovr90=0,
                    )
                )
        self.assertEqual(len(rows), 48)
        report.peak_coverage(rows)
        for edit in (
            dict(seen=2),
            dict(ovr84=4),
            dict(n=61),
            dict(ovr90=-1),
            dict(mode="real"),
        ):
            with self.assertRaises(ValueError):
                report.peak_coverage([{**rows[0], **edit}, *rows[1:]])
        with self.assertRaises(ValueError):
            report.peak_coverage(rows[:-1])

    def test_minutes_require_every_league_year_and_allow_shortened_seasons(self):
        rows = []
        for label, (n, years) in {
            **report.GROUPS,
            "tuning": (40, 11),
            "actual": (1, 19),
        }.items():
            for i in range(1, years + 1):
                year = i + 2007 if label == "actual" else i
                games = 990 if year == 2012 else 1230
                rows.append(
                    dict(
                        version=label,
                        year=year,
                        careers=n,
                        people=510,
                        short=44,
                        bench=75,
                        regular=310,
                        core=102,
                        heavy=64,
                        extended=13,
                        totalGP=games * 21,
                        court=10.5,
                    )
                )
        # 실제 2011–12는 990경기였고 다른 단축 시즌의 경기 수도 서로 다르다.
        years = {
            int(y): r["games"]
            for y, r in json.loads((report.APP / "audit/historical.json").read_text())[
                "samples"
            ].items()
        }
        for v in rows:
            if v["version"] == "actual":
                v["totalGP"] = years[v["year"]] * 21
        report.minute_coverage(rows)
        for change in (
            dict(version="xxx"),
            dict(year=12),
            dict(careers=20),
            dict(totalGP=24600),
            dict(bench=157),
            dict(core=311),
            dict(extended=66),
            dict(short=-1),
        ):
            with self.assertRaises(ValueError):
                report.minute_coverage([{**rows[0], **change}, *rows[1:]])
        for broken in (rows[:-1], [*rows, rows[-1]]):
            with self.assertRaises(ValueError):
                report.minute_coverage(broken)
