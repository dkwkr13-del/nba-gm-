"""소집 예약 뒤 결장한 사례를 검사용 임시 사본에서 재현한다. 체험 저장 원본은 유지한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify


def run(page, url, folder, errors, samples):
    page.set_default_timeout(80000)
    path = samples / "11-affiliate.json"
    snapshot = path.read_bytes()
    backup = json.loads(snapshot)

    def club(s):
        return next(t for t in s["teams"] if t["id"] == "BOS")

    team = club(backup["state"])
    spell = next(
        v
        for v in team["affiliateLog"]["entries"]
        if v.get("returnAt") and not v.get("closed")
    )
    pid = spell["playerId"]

    def player(t):
        return next(p for p in t["players"] if p["id"] == pid)

    assert spell["games"] + 2 == spell["returnAt"]
    # 먼저 관측한 허벅지 타박상과 잔여 결장 6경기를 재현한다. 실제 개막 자료에는 넣지 않는다.
    player(team)["injury"] = dict(
        team="BOS",
        injury="허벅지 타박상",
        site="thigh",
        recurrence=False,
        occurred="2026-12-19",
        missed=5,
        carry=0,
        rehabProtocol="standard",
        reinjuryRiskBonus=0,
        baseGamesOut=11,
        gamesOut=6,
        severity="managed",
        status="6경기 결장 예정 · 표준 재활",
        rehabElapsed=5,
    )

    def receipts(s):
        return [
            m
            for m in s["inbox"]
            if m["id"].startswith("planned-return-") and m.get("targetPlayerId") == pid
        ]

    with TemporaryDirectory() as temp:
        d = Path(temp)
        test = d / "injured.json"
        test.write_text(json.dumps(backup, ensure_ascii=False))
        # 같은 날짜에 재부상이 생기는 경우와 기본 복귀 조건을 분리한다. 선수 판정 함수는 그대로 실행한다.
        page.add_init_script("""{
            let seed = 3711;
            Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
        }""")
        page.goto(url)
        import_game(page, test, 1)
        page.click("#tab-dev")
        plan = page.locator(f'.ad-plan[data-player="{pid}"]')
        expect(plan).to_contain_text("허벅지 타박상")
        expect(plan).to_contain_text("부상 결장")
        for week in range(10):
            page.click("#tab-schedule")
            page.click("#btn-sim-7d")
            page.click("#tab-dev")
            expect(page.locator("#affiliate-desk")).to_be_visible()
            if week > 0 and page.locator("#btn-recall-" + pid).count() == 0:
                break
            if week == 0:
                expect(plan).to_contain_text("앞으로 2경기")
                saved = export_game(page, d, "during")
                midway = json.loads(saved.read_text())["state"]
                assert 0 < player(club(midway))["injury"]["gamesOut"] < 6
                assert not receipts(midway)
                assert spell["games"] == next(
                    v["games"]
                    for v in club(midway)["affiliateLog"]["entries"]
                    if v["playerId"] == pid and not v.get("closed")
                )
                page.reload()
                import_game(page, saved, 2)
                page.click("#tab-dev")
                expect(plan).to_contain_text("부상 결장")
        after = json.loads(export_game(page, d, "after").read_text())["state"]
        [closed] = [
            v
            for v in club(after)["affiliateLog"]["entries"]
            if v["playerId"] == pid and v.get("scheduled")
        ]
        assert closed["games"] == spell["returnAt"] and closed["reason"] == "소집"
        [note] = receipts(after)
        assert note["date"] == closed["closed"] and not player(club(after)).get(
            "gLeagueAssigned"
        )
        assert closed["closed"] > midway["currentDate"]
        print(
            pid,
            "부상 중",
            midway["currentDate"],
            "누적 경기",
            spell["games"],
            "소집",
            closed["closed"],
            "누적 경기",
            closed["games"],
            "안내",
            note["date"],
        )
    assert not errors and path.read_bytes() == snapshot


if __name__ == "__main__":
    verify(run, "부상 중 소집", samples=True)
