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

    def test_campaign_and_identity(self):
        self.assertEqual(len(CHECKPOINTS), 14)
        self.assertEqual(len({v.key for v in CHECKPOINTS}), 14)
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
