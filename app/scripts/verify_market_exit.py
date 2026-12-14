"""다른 팀이 먼저 영입했을 때 작성 중이던 제안이 바뀐 후보에게 넘어가지 않아야 한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect
from save_fixture import import_game, export_game
from ui_check import verify
from verify_world import check_sizes

PLAYER = "Grant Williams"


def run(page, url, folder, errors, samples):
    source = samples / "11-market.json"
    state = json.loads(source.read_bytes())["state"]
    assert state["currentDate"] == "2027-07-01" and state["freeAgency"]["isMoratorium"]
    target = next(x for x in state["freeAgents"] if x["name"] == PLAYER)
    assert target["prevTeamId"] == "CHA" and not target.get("renounced")
    del state
    click, loc = page.click, page.locator
    page.set_default_timeout(75000)
    page.goto(url)
    import_game(page, source, 1)
    click("#tab-fa")
    search = loc("#input-fa-search")
    search.fill(PLAYER)
    rows = loc(".fa-workspace table tbody tr")
    rows.filter(has_text=PLAYER).first.click()
    click("#btn-mode-snt")
    panel = loc("#fa-proposal")
    panel.get_by_role("checkbox", name="Corey Kispert 송출").check()
    pick = panel.get_by_role("button", name="2029 2R CLE")
    pick.click()
    panel.get_by_role("button", name="4년", exact=True).click()
    click("#snt-option")
    loc("#snt-salary").fill("18350000")
    expect(pick).to_have_attribute("aria-pressed", "true")
    expect(loc("#snt-option")).to_have_attribute("aria-pressed", "true")
    expect(loc("#btn-submit-snt")).to_be_disabled()
    check_sizes(page, panel, folder, "172-review")
    click("#btn-fa-moratorium-lift")
    expect(loc("#btn-fa-moratorium-lift")).to_have_count(0, timeout=75000)
    with TemporaryDirectory() as temp:
        path = export_game(page, Path(temp), "re-signed", "ATL")
        after = json.loads(path.read_bytes())["state"]
        print("해제일", after["currentDate"], flush=True)
        assert after["currentDate"] == "2027-07-06"
        assert all(f["name"] != PLAYER for f in after["freeAgents"])
        assert not any(
            o["teamId"] == "ATL" and o["faId"] == target["id"]
            for o in after["freeAgency"]["offers"]
        )
        signed = [
            (t["id"], p["salary"])
            for t in after["teams"]
            for p in t["players"]
            if p["name"] == PLAYER
        ]
        print("재계약", signed, flush=True)
        assert signed == [("CHA", 15645885)]
        atl = next(t for t in after["teams"] if t["id"] == "ATL")
        assert any(p["name"] == "Corey Kispert" for p in atl["players"])
        assert any(p["id"] == "CLE:2029:2" for p in atl["picks"]["ledger"]["assets"])
        expect(panel).to_have_count(0)
        expect(loc(".fa-workspace")).to_contain_text(
            "선택한 선수의 FA 협상이 끝났습니다."
        )
        expect(rows.filter(has_text=PLAYER)).to_have_count(0)
        expect(loc("#btn-submit-snt")).to_have_count(0)
        search.fill("")
        other = rows.filter(has=loc("td")).first
        other.click()
        expect(loc("#btn-submit-fa-offer")).to_be_visible()
        click("#btn-mode-snt")
        expect(loc("#snt-option")).to_have_attribute("aria-pressed", "false")
        expect(pick).to_have_attribute("aria-pressed", "false")
        expect(
            panel.get_by_role("checkbox", name="Corey Kispert 송출")
        ).not_to_be_checked()
        expect(loc("#snt-salary")).not_to_have_value("18350000")
        page.reload()
        import_game(page, path, 2)
        click("#tab-fa")
        search.fill(PLAYER)
        expect(rows.filter(has_text=PLAYER)).to_have_count(0)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "모라토리엄과 재계약", samples=True)
