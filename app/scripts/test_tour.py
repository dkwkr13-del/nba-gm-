"""체험 자료가 틀렸거나 다른 시점이면 배포 전에 중단한다."""

import base64
import gzip
import json
from pathlib import Path
import tempfile
from unittest import TestCase

from pack_tour import CHECKPOINTS, prepare, render, require_reunion


class TourCase(TestCase):
    def test_real_game_roster_for_medical_and_assignment_stops(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            photo = root / "x.png"
            photo.write_bytes(b"\x89PNG\r\n\x1a\nabc")
            for key in ("11-affiliate", "11-rehab"):
                stop = next(v for v in CHECKPOINTS if v.key == key)
                info = dict(userTeamId=stop.team, currentDate=f"{stop.year}-01-11")
                team = dict(id=stop.team, players=[])
                data = dict(
                    meta=info,
                    state=dict(
                        teams=[team] + [dict(id=str(i)) for i in range(29)], **info
                    ),
                )
                path = root / (key + ".json")
                path.write_text(json.dumps(data))
                with self.assertRaises(ValueError):
                    prepare(stop, path, photo)

    def test_scene_summary_uses_the_selected_season(self):
        from pack_tour import development_line

        for name, games, minutes in [
            ("줄리언 벤슨", 57, 1432),
            ("다른 선수", 73, 1781),
        ]:
            detail = f"NBA {games}경기 · 평균 {minutes / games:.1f}분"
            card = {
                "person": name,
                "body": "코치 평가입니다. " + detail + " / G리그 2경기",
            }
            line = {"leap": {"played": games, "minutes": minutes}}
            self.assertEqual(development_line(card, line), f"{name} · {detail}")
            with self.assertRaisesRegex(ValueError, "출전"):
                development_line(dict(card, body="NBA 58경기 · 평균 25.1분"), line)
            with self.assertRaisesRegex(ValueError, "출전"):
                development_line(dict(card, body=f"NBA {games}경기 · 평균 1.5분"), line)
        self.assertEqual(
            development_line(
                {
                    "person": "다른 선수",
                    "body": "코치 의견. G리그 31경기 / 서머리그 5경기",
                },
                {"leap": {"played": 0, "minutes": 0, "games": 31}},
            ),
            "다른 선수 · G리그 31경기",
        )
        with self.assertRaisesRegex(ValueError, "출전"):
            development_line(
                {"person": "선수", "body": "내부 보고"},
                {"leap": {"played": 0, "minutes": 0}},
            )

    def test_development_report_is_private_and_current(self):
        from pack_tour import development_report

        today = "2030-06-30"
        leap = {"kind": "third", "minutes": 735, "played": 45, "games": 0}
        row = {"id": "p", "club": "DET", "leap": leap}
        event = {
            "date": today,
            "event": "시즌 결산",
            "from": 70,
            "to": 74,
            "leap": leap,
        }
        p = {"id": "p", "developmentProfile": {"history": [event]}}
        news = {
            "id": "leap/2029-30/p",
            "topic": "prospect",
            "scope": "DET",
            "kind": "internal",
            "date": today,
            "subject": "p",
            "body": "45경기",
            "person": "선수",
        }
        state = {
            "userTeamId": "DET",
            "currentDate": today,
            "teams": [{"id": "DET", "players": [p]}],
            "seasonHistory": [{"growth": [row]}],
            "wire": {"cards": [news], "read": []},
        }
        self.assertEqual(development_report(state), (news, event))
        for card in [
            dict(news, scope="BOS"),
            dict(news, kind="report"),
            dict(news, subject="q"),
            dict(news, date="2029-06-30"),
        ]:
            with self.assertRaises(ValueError):
                development_report({**state, "wire": {"cards": [card], "read": []}})
        with self.assertRaises(ValueError):
            development_report({**state, "teams": [{"id": "DET", "players": []}]})
        for replacement in [None, dict(leap, minutes=700)]:
            row["leap"] = replacement
            with self.assertRaises(ValueError):
                development_report(state)

    def test_lottery_stop_requires_the_four_assets_before_the_first_pick(self):
        from pack_tour import require_draft_exchange

        a, b = (
            {"id": "BOS", "players": [{"name": "Neemias Queta"}]},
            {"id": "TOR", "players": [{"name": "Jamal Shead"}]},
        )
        picks = [
            {"pickNumber": n, "ownerTeamId": c}
            for n, c in [(1, "CHI"), (26, "BOS"), (30, "TOR")]
        ]
        off = {"currentPickIdx": 0, "stage": "draft", "pickSlots": picks}
        state = dict(
            teams=[a, b], offseason=off, userTeamId="BOS", currentDate="2027-06-25"
        )
        require_draft_exchange(state)
        for change in [
            dict(teams=[a, dict(b, players=[])]),
            dict(teams=[dict(a, players=[]), b]),
            dict(offseason=dict(off, currentPickIdx=1)),
            dict(offseason=dict(off, stage="summer")),
            dict(offseason=dict(off, pickSlots=picks[:-1])),
            dict(
                offseason=dict(
                    off,
                    pickSlots=[picks[0], dict(picks[1], ownerTeamId="TOR"), picks[2]],
                )
            ),
            dict(currentDate="2028-06-25"),
            dict(userTeamId="TOR"),
        ]:
            with self.assertRaises(ValueError):
                require_draft_exchange({**state, **change})

    def test_sign_trade_requires_one_matching_origin_and_two_assets(self):
        from pack_tour import require_sign_trade

        fa = dict(
            id="fa-2027-cha-grant-williams", prevTeamId="CHA", name="Grant Williams"
        )
        asset = dict(id="CLE:2029:2", round=2, year=2029)
        club = dict(
            id="ATL",
            players=[dict(name="Corey Kispert")],
            picks={"ledger": {"assets": [asset]}},
        )
        day = "2027-07-06"
        market = dict(currentDate=day, isMoratorium=False, offers=[])
        data = dict(
            userTeamId="ATL",
            currentDate=day,
            freeAgency=market,
            teams=[club],
            freeAgents=[fa],
        )
        require_sign_trade(data)
        other = dict(id="atl-noah", name="Noah Clowney", askingSalary=13_082_793)
        start = dict(
            data,
            freeAgents=[fa, other],
            currentDate="2027-07-01",
            freeAgency=dict(
                market,
                currentDate="2027-07-01",
                isMoratorium=True,
                moratoriumEndDate=day,
            ),
        )
        require_sign_trade(start, opening=True)
        for closed in (
            data,
            dict(start, freeAgents=[]),
            dict(start, freeAgents=[fa]),
            dict(start, freeAgents=[fa, dict(other, askingSalary=100)]),
            dict(
                start,
                freeAgency=dict(
                    start["freeAgency"],
                    offers=[dict(faId=other["id"], status="verbal_agreed")],
                ),
            ),
            dict(
                start,
                freeAgency=dict(start["freeAgency"], moratoriumEndDate="2027-07-09"),
            ),
        ):
            with self.assertRaises(ValueError):
                require_sign_trade(closed, opening=True)
        with self.assertRaises(ValueError):
            require_sign_trade(start)
        for change in (
            dict(freeAgents=[dict(fa, prevTeamId="IND")]),
            dict(freeAgents=[dict(fa, renounced=True)]),
            dict(freeAgents=[fa, fa]),
            dict(freeAgency=dict(market, isMoratorium=True)),
            dict(
                freeAgency=dict(
                    market, offers=[dict(faId=fa["id"], status="verbal_agreed")]
                )
            ),
            dict(teams=[dict(club, players=[])]),
            dict(teams=[dict(club, picks={})]),
            dict(userTeamId="IND"),
        ):
            with self.assertRaises(ValueError):
                require_sign_trade({**data, **change})

    def test_inbox_scene_needs_two_live_offers_and_the_right_original_picks(self):
        from pack_tour import require_counter

        def msg(partner):
            leg = dict(playerId="bos-derrick-white", fromTeamId="BOS", toTeamId=partner)
            player = (
                "hou-jabari-smith-jr" if partner == "HOU" else "sas-julian-champagnie"
            )
            other = dict(playerId=player, fromTeamId=partner, toTeamId="BOS")
            proposal = dict(
                teamIds=["BOS", partner], playerTransfers=[leg, other], pickTransfers=[]
            )
            return dict(
                id="m" + partner,
                requiresAction=True,
                tradeOffer=dict(
                    proposingTeamId=partner,
                    inboxMessageId="m" + partner,
                    status="pending",
                    expiresDate="2026-10-08",
                    proposal=proposal,
                ),
            )

        a, b = msg("HOU"), msg("SAS")
        teams = [
            dict(id=x, picks=dict(ledger=dict(assets=[dict(id=x + ":2030:1")])))
            for x in ("BOS", "HOU")
        ]
        state = dict(
            currentDate="2026-10-01",
            userTeamId="BOS",
            inbox=[a, b],
            teams=teams,
            leagueTrades=[],
        )
        require_counter(state)
        for kwargs in [
            dict(inbox=[b, a]),
            dict(inbox=[a]),
            dict(teams=teams[:1]),
            dict(
                inbox=[a, dict(b, tradeOffer=dict(b["tradeOffer"], status="rejected"))]
            ),
            dict(leagueTrades=[{}]),
            dict(inbox=[dict(a, requiresAction=False), b]),
        ]:
            with self.assertRaises(ValueError):
                require_counter({**state, **kwargs})

    def test_two_questions_share_one_on_record_statement(self):
        from pack_tour import require_briefs

        coach, player = "coach/BOS", "bos-jayson-tatum"
        opening = dict(
            id="press",
            subject=player,
            statement=dict(coach=coach, gm="gm/BOS"),
            teams=["BOS"],
        )
        trade = dict(
            id="q1",
            parent="press",
            question="trade",
            date="2026-10-01",
            deadline="2026-10-04",
            subject=player,
            scope="BOS",
        )
        dismissal = dict(
            id="q2",
            parent="press",
            question="dismiss",
            date="2026-10-02",
            deadline="2026-10-05",
            subject=coach,
            scope="BOS",
        )
        sale = dict(
            date="2026-10-01",
            teams=["BOS", "HOU"],
            summary=[dict(teamId="HOU", receivedPlayerIds=[player])],
        )
        decision = dict(
            date="2026-10-02", club="BOS", person=coach, role="coach", kind="해임"
        )
        state = dict(
            currentDate="2026-10-02",
            userTeamId="BOS",
            wire=dict(cards=[opening, trade, dismissal], handled=[]),
            jobs=dict(user="gm/BOS", events=[decision]),
            leagueTrades=[sale],
        )
        require_briefs(state)
        for bad in [
            dict(currentDate="2026-10-03"),
            dict(leagueTrades=[]),
            dict(jobs=dict(user="gm/BOS", events=[])),
            dict(wire=dict(cards=[opening, trade, dismissal], handled=["q1"])),
            dict(wire=dict(cards=[opening, trade])),
            *[
                dict(wire=dict(cards=[opening, trade, dict(dismissal, **changes)]))
                for changes in (
                    dict(subject=player),
                    dict(scope="UTA"),
                    dict(id="q1"),
                    dict(parent="old"),
                    dict(deadline="2026-10-03"),
                )
            ],
        ]:
            with self.assertRaises(ValueError):
                require_briefs({**state, **bad})

    def test_rfa_match_needs_the_received_and_unsettled_memphis_offer(self):
        from pack_tour import require_rfa

        player = dict(
            id="s",
            name="Scoot Henderson",
            prevTeamId="POR",
            isRfa=True,
            birdRights="full_bird",
        )
        day = "2027-07-03"
        sheet = dict(
            faId="s",
            teamId="MEM",
            firstYearSalary=44_127_068,
            years=4,
            option="PO",
            status="offer_sheet_rfa",
            rfaReceipt=dict(date=day, period="moratorium"),
            rfaMatchDeadline="2027-07-07",
        )
        market = dict(currentDate=day, isMoratorium=True, offers=[sheet])
        state = dict(currentDate=day, freeAgency=market, freeAgents=[player])
        require_rfa(state)
        for bad in [
            dict(freeAgents=[dict(player, renounced=True)]),
            dict(freeAgents=[dict(player, isRfa=False)]),
            dict(freeAgents=[dict(player, prevTeamId="LAL")]),
            dict(freeAgency=dict(market, isMoratorium=False)),
            dict(freeAgency=dict(market, offers=[sheet, sheet])),
            *[
                dict(freeAgency=dict(market, offers=[dict(sheet, **change)]))
                for change in (
                    dict(status="verbal_agreed"),
                    dict(teamId="LAL"),
                    dict(firstYearSalary=44_127_067),
                    dict(option="none"),
                    dict(years=3),
                    dict(rfaReceipt=None),
                    dict(rfaMatchDeadline="2027-07-08"),
                )
            ],
        ]:
            with self.assertRaises(ValueError):
                require_rfa({**state, **bad})

    def test_campaign_and_identity(self):
        self.assertEqual(len(CHECKPOINTS), 20)
        self.assertEqual(len({v.key for v in CHECKPOINTS}), 20)
        game = CHECKPOINTS[0]
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            picture = root / (game.photo + ".png")
            picture.write_bytes(b"\x89PNG\r\n\x1a\nabc")
            meta = dict(userTeamId=game.team, currentDate="2028-04-11")
            data = dict(
                meta=meta,
                state=dict(
                    teams=[dict(id=game.team)] + [dict(id=str(i)) for i in range(29)],
                    **meta,
                ),
            )
            path = root / (game.key + ".json")
            path.write_text(json.dumps(data))
            facts, encoded = prepare(game, path, picture)
            raw = gzip.decompress(base64.b64decode(encoded))
            self.assertEqual(json.loads(raw), data)
            self.assertEqual(facts["bytes"], len(raw))
            self.assertNotIn("teams", facts)
            self.assertTrue(facts["image"].startswith("data:image/png;base64,"))
            data["state"]["userTeamId"] = "ATL"
            path.write_text(json.dumps(data))
            with self.assertRaises(ValueError):
                prepare(game, path, picture)
            data["state"]["userTeamId"] = game.team
            data["state"]["teams"].pop()
            path.write_text(json.dumps(data))
            with self.assertRaises(ValueError):
                prepare(game, path, picture)

    def test_first_employer_can_rehire_and_other_offer_is_current(self):
        me = dict(club=None, terms=[dict(club="BOS"), dict(club="BKN")])
        posts = {"BOS": dict(gm="a"), "DEN": dict(gm=None)}
        offers = [
            dict(person="me", team=k, until="2029-10-15", incumbent=v["gm"])
            for k, v in posts.items()
        ]
        jobs = dict(
            people=dict(me=me), user="me", posts=posts, offers=offers, mode="career"
        )
        snap = dict(
            currentDate="2029-10-08",
            userTeamId="BKN",
            seasonHistory=[1, 2, 3],
            jobs=jobs,
        )
        require_reunion(snap)
        for patch in [
            dict(offers=offers[:1]),
            dict(offers=offers[1:]),
            dict(mode="club"),
            dict(offers=[*offers, offers[0]]),
            dict(pendingClub=offers[0]),
            dict(people=dict(me={**me, "club": "DET"})),
            dict(posts={**posts, "BOS": {"gm": "b"}}),
        ]:
            with self.assertRaises(ValueError):
                require_reunion({**snap, "jobs": {**jobs, **patch}})
        with self.assertRaises(ValueError):
            require_reunion({**snap, "currentDate": "2029-10-16"})

    def test_isolated_build_only(self):
        with self.assertRaises(ValueError):
            render("<html><body>nba-gm-unified-db</body></html>", [], [])
        with self.assertRaises(ValueError):
            render("<html><body>nba-gm-tour-db</body></html>", [], [])
