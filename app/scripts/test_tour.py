"""체험 자료가 틀렸거나 다른 시점이면 배포 전에 중단한다."""

import base64
import gzip
import json
from pathlib import Path
import tempfile
from unittest import TestCase

from pack_tour import CHECKPOINTS, prepare, render


class TourCase(TestCase):
    def test_campaign_and_identity(self):
        self.assertEqual(len(CHECKPOINTS), 11)
        self.assertEqual(len({v.key for v in CHECKPOINTS}), 11)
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

    def test_isolated_build_only(self):
        with self.assertRaises(ValueError):
            render("<html><body>nba-gm-unified-db</body></html>", [], [])
        with self.assertRaises(ValueError):
            render("<html><body>nba-gm-tour-db</body></html>", [], [])
