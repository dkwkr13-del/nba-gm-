"""플레이오프와 우승 분포 분모가 바뀌는 경계를 검사한다."""

from unittest import TestCase
from audit_report import postseason, concentration, assert_reportable


class AuditTests(TestCase):
    def test_shared_first_does_not_turn_two_champions_into_one(self):
        rows = [
            dict(ids=["A", "B", "C"], wins=[50, 50, 20], champion="A"),
            dict(ids=["A", "B", "C"], wins=[20, 50, 44], champion="C"),
        ]
        result = concentration(rows)
        self.assertEqual(result["different"], 2)
        self.assertEqual(result["first_share"], 25)
        self.assertEqual(result["ties"], 1)
        self.assertEqual(result["max_count"], 1)

    def test_totals_are_per_team_and_percentages_per_attempt(self):
        def make(n, points, made, shots):
            return {
                "playoff": dict(
                    n=n,
                    finals=6,
                    championWins=54,
                    mvp=28,
                    upsets=2,
                    game7=3,
                    sweeps=0,
                    totals=dict(
                        pts=points,
                        fgm=made,
                        fga=shots,
                        tpm=0,
                        tpa=15,
                        ftm=3,
                        fta=5,
                        ast=4,
                        reb=10,
                        stl=2,
                        blk=0,
                        tov=1,
                        fouls=5,
                    ),
                    adjustments=dict(plans=10, locks=3, behind=1, spells=2),
                )
            }

        p = postseason([make(2, 450, 60, 100), make(1, 180, 15, 50)])
        self.assertEqual(p["pts"], 105)
        self.assertEqual(p["fg"], 50)
        self.assertEqual(p["n"], 3)
        self.assertEqual(p["locks_pct"], 30)
        self.assertEqual(p["ft"], 60)

    def test_warning_and_missing_path_prevent_report(self):
        with self.assertRaises(ValueError):
            assert_reportable(
                "경고", [{"failures": ["시즌 불일치"], "years": [], "seed": 10}]
            )
        with self.assertRaises(ValueError):
            assert_reportable("누락", [])

    def test_lottery_draw_owner_and_frozen_rows_are_distinct(self):
        from audit_report import lottery_summary

        def sample(y):
            field = [
                [f"T{i}", group, 1, i + 1, 1000 / 16, False]
                for i, group in enumerate(
                    ["floor"] * 3
                    + ["outside"] * 7
                    + ["playin910"] * 4
                    + ["playin78"] * 2
                )
            ]
            return dict(year=y, lottery=dict(field=field, owner="T2", demoted=0))

        first = sample(2027)
        next_year = sample(2036)
        next_year["lottery"]["field"][-1][3:] = [30, 0, True]
        next_year["lottery"]["field"][0][4] += 1000 / 16
        next_year["lottery"]["owner"] = None
        next_year["lottery"]["demoted"] = 1
        actual = lottery_summary([first, next_year])
        self.assertEqual(actual["draws"], 2)
        self.assertEqual(actual["changed"], 1)
        self.assertEqual(actual["forfeited"], 1)
        self.assertEqual(actual["demoted"], 1)
        self.assertEqual(actual["groups"]["floor"]["n"], 6)
        self.assertAlmostEqual(actual["groups"]["floor"]["first"], 100 / 3)
        self.assertAlmostEqual(actual["groups"]["playin78"]["expected"], 100 * 3 / 64)
        self.assertEqual(actual["groups"]["playin78"]["demoted"], 1)
        next_year["lottery"]["field"][0][2] = 2
        with self.assertRaises(ValueError):
            lottery_summary([next_year])

    def test_lottery_summary_rejects_legacy_or_incomplete_series(self):
        from audit_report import lottery_summary

        for partial in (
            {},
            {"field": [["BOS", "floor", 1, 1, 1000]] * 16},
            {"field": []},
        ):
            with self.assertRaises(ValueError):
                lottery_summary([dict(year=2027, lottery=partial)])

    def test_paired_effect_uses_seed_once_across_modes(self):
        from audit_report import paired_effect

        before = [
            dict(seed=seed, mode=mode, club="BOS", score=50)
            for seed in range(20)
            for mode in ("default", "generated")
        ]
        after = [
            {**r, "score": r["score"] + (5 if r["mode"] == "default" else -3)}
            for r in reversed(before)
        ]
        measured = paired_effect(before, after, lambda r: r["score"])
        self.assertEqual(measured["n"], 20)
        self.assertEqual(measured["before"], 50)
        self.assertEqual(measured["after"], 51)
        self.assertEqual(measured["change"], 1)
        self.assertEqual(measured["lo"], 1)
        self.assertEqual(measured["hi"], 1)
        for wrong in [
            after[1:],
            [*after, after[0]],
            [{**after[0], "club": "PHX"}, *after[1:]],
        ]:
            with self.assertRaises(ValueError):
                paired_effect(before, wrong, lambda r: r["score"])

    def test_paired_effect_uses_unbiased_variance_of_differences(self):
        from audit_report import paired_effect

        before = [
            dict(seed=seed, mode=mode, club="BOS", score=seed * 2)
            for seed in range(20)
            for mode in ("default", "generated")
        ]
        after = [
            dict(**r, adjusted=r["score"] + int(r["seed"] == 1) * 20) for r in before
        ]
        v = paired_effect(before, after, lambda r: r.get("adjusted", r["score"]))
        self.assertAlmostEqual(v["change"], 1)
        self.assertAlmostEqual(v["hi"], 3.093)
        self.assertAlmostEqual(v["lo"], -1.093)


class ReentryTests(TestCase):
    def test_same_player_is_counted_once_across_two_drafts(self):
        from audit_report import trace_people

        def row(year=None, new_pick=None, active=False):
            return dict(
                pick=18,
                reentryYear=year,
                reentryPick=new_pick,
                history=[dict(active=False, activeById=False)] * 4
                + [dict(active=active, activeById=True, latestDraft=year or 2027)] * 7,
            )

        rows = [row(active=True), row(2031, 42), row(2031, 0)]
        runs = [dict(cohort=rows), dict(cohort=[row(active=True)])]
        summary = trace_people(runs)
        self.assertEqual(summary["10"]["by_original"], 1.0)
        self.assertEqual(summary["10"]["by_id"], 2.0)
        self.assertEqual(summary["10"]["returned"], 2)
        self.assertEqual(summary["10"]["reselected"], 1)
        self.assertEqual(summary["10"]["later_contracts"], 2)
        self.assertEqual(summary["3"]["returned"], 0)
        self.assertEqual(summary["3"]["by_id"], 0)

    def test_do_not_publish_a_gap_as_a_zero(self):
        from audit_report import trace_people

        bad = [dict(cohort=[dict(pick=1, history=[dict(active=True)] * 11)])]
        with self.assertRaises(ValueError):
            trace_people(bad)


class RightsTests(TestCase):
    def test_only_first_three_arrival_camps_are_used(self):
        from audit_report import stash_cohort

        def person(when):
            return dict(
                pick=24,
                contract="stash",
                key=str(when),
                reentryYear=2031 if when == 4 else None,
                reentryPick=51 if when == 4 else None,
                history=[
                    dict(active=i == when and i <= 3, activeById=i == when)
                    for i in range(11)
                ],
            )

        rows = [
            dict(seed=17, mode="default", club="BOS", cohort=[person(2), person(4)])
        ]
        self.assertEqual(
            stash_cohort(rows),
            dict(n=2, signed=1, expired=1, again=1, by_year=[0, 1, 0], rate=50.0),
        )
        rows[0]["cohort"][0]["reentryYear"] = 2031
        with self.assertRaises(ValueError):
            stash_cohort(rows)

    def test_stash_minutes_and_second_chances_use_distinct_denominators(self):
        from audit_report import stash_performance

        def person(pick, start, gp, minutes, steady, active, exists):
            return dict(
                pick=pick,
                contract="stash",
                history=[
                    dict(
                        active=(i == start or (i == 10 and active)),
                        activeById=(i == start or (i == 10 and exists)),
                        gp=gp if i == 10 else 0,
                        min=minutes if i == 10 else 0,
                        starts15=steady if i == 10 else 0,
                    )
                    for i in range(11)
                ],
            )

        first = person(30, 1, 60, 1100, 1, True, True)
        rows = [
            dict(
                cohort=[
                    first,
                    person(31, 2, 10, 15, 0, False, False),
                    person(45, 3, 0, 0, 0, False, False),
                    person(46, None, 0, 0, 0, False, True),
                    dict(pick=55, contract="two_way"),
                ]
            )
        ]
        out = stash_performance(rows)
        self.assertEqual(
            out["all"],
            dict(
                n=4,
                signed=3,
                appeared=2,
                steady=1,
                active=1,
                by_id=2,
                gp=10,
                minutes=15,
                total_gp=70,
                total_min=1115,
            ),
        )
        self.assertEqual([b["n"] for b in out["bands"]], [1, 2, 1])
        self.assertEqual(out["bands"][1]["minutes"], 7.5)
        self.assertIsNone(out["bands"][2]["gp"])
        self.assertEqual(out["bands"][2]["by_id"], 1)
        self.assertEqual(out["bands"][2]["appeared"], 0)
        first["history"][10]["activeById"] = False
        with self.assertRaises(ValueError):
            stash_performance(rows)

    def test_pair_by_seed_and_player_even_after_reentry(self):
        from audit_report import compare_stash

        def player(key, camps, reentry):
            return dict(
                key=key,
                pick=31 + key,
                contract="stash",
                reentryYear=2031 if reentry else None,
                reentryPick=54 if reentry and camps else None,
                history=[
                    dict(
                        active=not reentry and i in camps,
                        activeById=i in camps,
                        gp=0,
                        min=0,
                        starts15=0,
                    )
                    for i in range(11)
                ],
            )

        def sample(changed):
            return [
                dict(
                    seed=i,
                    club="BOS",
                    mode=mode,
                    cohort=[
                        player(
                            1, [1, 2, 3, 4, 5] if changed else [4, 5, 10], not changed
                        ),
                        player(2, [3, 10] if changed else [], not changed),
                        player(3, [4, 10], True),
                        player(4, [], True),
                    ],
                )
                for i in range(20)
                for mode in ("default", "generated")
            ]

        before, after = sample(False), sample(True)
        after[-1]["cohort"].reverse()
        out = compare_stash(before, after)["people"]
        self.assertEqual(out["active10"]["change"], 0)
        self.assertEqual(out["ever"]["change"], 1)
        self.assertEqual(out["camps"]["change"], 4)
        self.assertEqual(out["cross"], dict(both=40, before=40, after=40, neither=40))
        after[0]["cohort"][0]["key"] = 10
        with self.assertRaises(ValueError):
            compare_stash(before, after)


class ExecutiveTests(TestCase):
    def test_each_trade_has_all_of_its_participants(self):
        from audit_report import signing_totals

        weeks = [
            dict(trading=dict(trades=1, parties=4, signed=3, vacancy=1, former=1)),
            dict(trading=dict(trades=2, parties=4, signed=4, vacancy=0, former=2)),
        ]
        self.assertEqual(
            signing_totals(weeks),
            dict(trades=3, parties=8, signed=7, vacancy=1, former=3),
        )
        for patch in (
            dict(trades=3),
            dict(owners=2, parties=5),
            dict(former=4),
            dict(signed=-1),
            dict(vacancy=2),
        ):
            with self.assertRaises(ValueError):
                signing_totals([dict(trading=weeks[0]["trading"] | patch)])
        with self.assertRaises(ValueError):
            signing_totals([{}])

    def test_growth_totals_follow_people_not_just_opening_rosters(self):
        from audit_report import growth_totals

        rec = dict(
            checked=5,
            free=2,
            signed=4,
            vacancy=1,
            grades=[71, 99],
            byClub=[[0, 0]] * 28 + [[3, 2], [1, 1]],
        )
        out = growth_totals([dict(developed=rec), dict(developed=rec)])
        self.assertEqual(
            [out[k] for k in ("checked", "free", "signed", "vacancy")], [10, 4, 8, 2]
        )
        self.assertAlmostEqual(out["points"], 0.1)
        self.assertAlmostEqual(out["rated"], 85)
        self.assertAlmostEqual(out["elite"], 50)
        self.assertNotIn("leaps", out)
        enhanced = rec | dict(leaps=dict(third=1, breakout=2, summer=2))
        report = growth_totals([dict(developed=enhanced)] * 2)
        self.assertEqual(report["leaps"], dict(third=2, breakout=4, summer=4))
        with self.assertRaises(ValueError):
            growth_totals([dict(developed=rec), dict(developed=enhanced)])
        for patch in (
            dict(checked=6),
            dict(leaps=dict(third=1, breakout=2, summer=4)),
            dict(leaps=dict(third=2, breakout=4, summer=5)),
            dict(leaps=dict(third=2, breakout=1)),
            dict(leaps=dict(third=-1, breakout=2, summer=0)),
            dict(free=6),
            dict(signed=5),
            dict(vacancy=-1),
            dict(grades=[-1]),
            dict(byClub=[[4, 4]] + [[0, 0]] * 29),
        ):
            with self.assertRaises(ValueError):
                growth_totals([dict(developed=rec | patch)])

    def test_source_coverage(self):
        from audit_report import growth_totals

        row = dict(
            checked=4,
            free=1,
            signed=4,
            vacancy=0,
            grades=[80],
            byClub=[[0, 0]] * 29 + [[4, 1]],
            leaps=dict(third=1, breakout=2, summer=2),
            coverage=dict(coach=1, roster=1, report=1, unpublished=1),
        )
        out = growth_totals([dict(developed=row)] * 2)
        self.assertEqual(
            out["coverage"], dict(coach=2, roster=2, report=2, unpublished=2)
        )
        for key, n in [
            ("roster", 2),
            ("roster", -1),
            ("coach", 3),
            ("unpublished", False),
            ("report", 0),
        ]:
            with self.assertRaises(ValueError):
                growth_totals(
                    [dict(developed=row | dict(coverage=row["coverage"] | {key: n}))]
                )

    def test_same_growth_in_the_first_year_can_have_different_reputation(self):
        from audit_report import compare_credit

        def path(bonus):
            rec = dict(
                checked=90,
                free=1,
                signed=90,
                vacancy=0,
                grades=[72],
                byClub=[[3, bonus]] * 30,
            )
            return [
                dict(
                    seed=11,
                    club="BOS",
                    mode="default",
                    years=[dict(year=2027, developed=rec)],
                )
            ]

        base, final = path(2), path(0)
        self.assertEqual(compare_credit(base, final)["opening"]["after"]["points"], 0)
        with self.assertRaises(ValueError):
            compare_credit(final, base)
        final[0]["years"][0]["developed"]["byClub"][:2] = [[2, 0], [4, 1]]
        with self.assertRaises(ValueError):
            compare_credit(base, final)

    def test_opening_line_checks_real_gm_and_player(self):
        from compare_growth import season_rows

        row = dict(gm="one", club="OKC", id="player", age=25, before=78, after=80)

        def person(team, n):
            return dict(role="gm", terms=[dict(club=team, developed=n)])

        s = dict(
            seasonHistory=[dict(seasonStartYear=2026, growth=[row])],
            jobs=dict(people={"one": person("OKC", 1), "two": person("OKC", 0)}),
        )
        annual = {2027: {"checked": 1}}
        self.assertEqual(season_rows(s, annual), [row])
        row["gm"] = "two"
        with self.assertRaises(ValueError):
            season_rows(s, annual)


class EqualFollowupTests(TestCase):
    def test_counts_same_person_even_after_a_gap_and_guards_partial_followup(self):
        from audit_report import relative_camps

        def camps(*years):
            return [i in years for i in range(1, 11)]

        old = {
            1: camps(4, 5, 9),
            2: camps(4, 9),
            3: camps(7, 10),
            4: camps(),
            5: camps(10),
        }
        new = {
            1: camps(1, 2, 3, 4, 6),
            2: camps(1),
            3: camps(2, 7),
            4: camps(1, 4),
            5: camps(4, 9),
        }
        sample = relative_camps(old, new)
        self.assertEqual(sample["before"], dict(eligible=2, late=2, absent=1))
        self.assertEqual(sample["after"], dict(eligible=5, late=0, absent=0))
        self.assertEqual((sample["n"], sample["earlier"], sample["gain"]), (2, 2, 3))
        self.assertEqual(
            sample["years"][0],
            dict(
                year=1, before=1, after=1, both=1, beforeOnly=0, afterOnly=0, neither=1
            ),
        )
        self.assertEqual(
            sample["years"][-1],
            dict(
                year=5, before=2, after=1, both=1, beforeOnly=1, afterOnly=0, neither=0
            ),
        )
        self.assertEqual(relative_camps({1: camps()}, {1: camps(2)})["n"], 0)
        with self.assertRaises(ValueError):
            relative_camps({1: camps(2)}, {2: camps(2)})


class ApronTests(TestCase):
    def test_apron_boundaries_are_counted_per_team_and_per_year(self):
        from audit_report import apron_totals

        fees = dict(
            opening=43429384, closing=42500000, affected=17, different=["DEN", "ORL"]
        )
        row = dict(
            year=2027, ids=["DEN", "ORL", *[str(i) for i in range(28)]], apron=fees
        )
        changed = dict(opening=300, closing=260, affected=2, different=["ORL"])
        out = apron_totals([row, {**row, "year": 2028, "apron": changed}])
        self.assertEqual(out["shifts"], 3)
        self.assertEqual(out["closing"], 42500260)
        self.assertEqual(out["different"], {"ORL": 2, "DEN": 1})
        self.assertEqual(out["affected"], 19)
        for patch in [
            dict(affected=1),
            dict(affected=31),
            dict(affected=0, different=[]),
            dict(opening=3),
            dict(closing=43429385),
            dict(closing=-1),
            dict(different=["TEAM"]),
            dict(different=["DEN", "DEN"]),
        ]:
            with self.assertRaises(ValueError):
                apron_totals([{**row, "apron": fees | patch}])
        with self.assertRaises(ValueError):
            apron_totals([{**row, "year": 2033}])
