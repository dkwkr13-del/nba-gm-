"""개막 명단으로 만든 실제 복귀 승인 저장에서 서면 동의와 한 경기 복귀를 검증한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import import_game, export_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    path = samples / "11-rehab.json"
    before = json.loads(path.read_text())["state"]
    pid = next(
        v["targetPlayerId"]
        for v in before["inbox"]
        if v.get("quickLinkTab") == "dev"
        and v["id"].startswith("msg-heal-")
        and v["date"] == before["currentDate"]
    )
    team = before["userTeamId"]

    def get_player(s):
        return next(
            p
            for t in s["teams"]
            if t["id"] == team
            for p in t["players"]
            if p["id"] == pid
        )

    person = get_player(before)
    assert person["serviceRecord"]["total"] >= 3
    page.set_default_timeout(75000)
    loc = page.locator
    click = page.click
    page.goto(url)
    import_game(page, path, 1)
    click("#tab-inbox")
    click("#inbox-item-msg-heal-" + pid + "-" + before["currentDate"])
    page.get_by_role("button", name="G리그 복귀전 검토", exact=True).click()
    card = loc("#affiliate-consent")
    expect(card).to_contain_text(person["name"])
    expect(card).to_contain_text("선수협회 서면 동의")
    check_sizes(page, card, folder, "147-consent")
    card.locator("article[data-player='" + pid + "'] button").click()
    expect(loc("#affiliate-desk")).to_contain_text("파견 중")
    with TemporaryDirectory() as scratch:
        slot = export_game(page, Path(scratch), "파견-직후", team)
        page.reload()
        import_game(page, slot, 2)
        click("#tab-schedule")
        click("#btn-sim-7d")
        click("#tab-inbox")
        row = loc("[id^=inbox-item-rehab-return-]").filter(has_text=person["name"])
        expect(row).to_have_count(1, timeout=50000)
        row.click()
        page.get_by_role("button", name="파견 이력", exact=True).click()
        desk = loc("#affiliate-desk")
        page.select_option("#ad-exit", "복귀전 완료")
        row = desk.locator(".ad-visit").filter(has_text=person["name"])
        expect(row).to_contain_text("서면 동의")
        row.locator("summary").click()
        check_sizes(page, desk, folder, "148-rehab")
        done = export_game(page, Path(scratch), "복귀-완료", team)
        raw = json.loads(done.read_text())["state"]
        p = get_player(raw)
        visits = next(t for t in raw["teams"] if t["id"] == team)["affiliateLog"][
            "entries"
        ]
        proof = [a for a in visits if a["playerId"] == pid and a.get("rehab")]
        assert (
            len(proof) == 1
            and proof[0]["games"] == 1
            and proof[0]["closed"] == p["gLeagueStats"]["last"]
        )
        assert (
            proof[0]["rehab"]["player"]
            == proof[0]["rehab"]["association"]
            == proof[0]["opened"]
            == before["currentDate"]
        )
        assert not p["gLeagueAssigned"] and p["gLeagueStats"]["recent"][0]["min"] <= 24
        assert (
            p["salary"] == person["salary"]
            and p["contractEndYear"] == person["contractEndYear"]
        )
        assert not loc("#affiliate-consent [data-player='" + pid + "']").count()
        assert not errors, errors
        print("복귀전 검증", pid, p["gLeagueStats"]["recent"][0])


if __name__ == "__main__":
    verify(run, "복귀전", samples=True)
