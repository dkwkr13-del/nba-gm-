"""실제 7월 FA 제안에서 1달러 차이와 오류 차단, 재협상 및 저장 후 복구를 확인한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect
from save_fixture import import_game, export_game
from ui_check import verify
from verify_world import check_sizes

PLAYER = "Grant Williams"


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    page.goto(url)
    click, loc = page.click, page.locator
    src = samples / "11-market.json"
    state = json.loads(src.read_bytes())["state"]
    who = next(f["id"] for f in state["freeAgents"] if f["name"] == PLAYER)
    assert state["freeAgency"]["isMoratorium"]
    del state
    import_game(page, src, 1)
    click("#tab-fa")
    loc("#input-fa-search").fill(PLAYER)
    panel = loc("#fa-proposal")
    loc(".fa-workspace table tbody tr").filter(has_text=PLAYER).first.click()
    raw = loc("#direct-salary")
    submit = loc("#btn-submit-fa-offer")
    slider = panel.get_by_role("slider", name="첫해 연봉", exact=True)
    expect(raw).to_be_visible()
    lo, hi = (int(slider.get_attribute(key)) for key in ("min", "max"))
    assert lo + 2 < hi
    for invalid in ("", "3e6", "3,00,000", str(lo - 1), str(hi + 1)):
        raw.fill(invalid)
        expect(raw).to_have_attribute("aria-invalid", "true")
        expect(submit).to_be_disabled()
    raw.fill(str(hi))
    expect(panel.get_by_role("button", name="25만 달러 올리기")).to_be_disabled()
    raw.fill(str(hi - 1))
    raw.blur()
    expect(raw).to_have_value(f"{hi - 1:,}")
    expect(slider).to_have_value(str(hi - 1))
    expect(submit).to_be_enabled()
    check_sizes(page, panel, folder, "168-offer")

    def checked(path, expected):
        copy = json.loads(path.read_bytes())["state"]
        offers = [
            o
            for o in copy["freeAgency"]["offers"]
            if o["faId"] == who and o["teamId"] == "ATL"
        ]
        assert len(offers) == 1 and offers[0]["firstYearSalary"] == expected, offers
        assert any(f["id"] == who for f in copy["freeAgents"])
        print(copy["currentDate"], expected, offers[0]["status"], flush=True)
        replies = [
            c for c in copy["wire"]["cards"] if c["id"] == "counter/" + offers[0]["id"]
        ]
        assert len(replies) == 1 and replies[0]["scope"] == "ATL"
        assert replies[0]["subject"] == who and replies[0]["body"]
        return offers[0], replies[0]

    with TemporaryDirectory() as temp:
        tmp = Path(temp)
        submit.click()
        expect(loc(".toast")).to_be_visible()
        first = checked(export_game(page, tmp, "first", "ATL"), hi - 1)
        assert first[0]["status"] == "pending"
        raw.fill(f"${hi:,}")
        expect(slider).to_have_value(str(hi))
        submit.click()
        counter = loc("#fa-counter")
        expect(counter).to_be_visible()
        expect(counter).to_contain_text("$18,028,730")
        expect(counter).to_contain_text("$16,097,080")
        expect(counter).to_contain_text("$1,931,650 부족")
        expect(counter).to_contain_text("다시 검토")
        expect(loc("#btn-apply-agent")).to_be_disabled()
        expect(slider).to_have_value(str(hi))
        expect(
            panel.get_by_role("button", name="옵션 없음", exact=True)
        ).to_have_attribute("aria-pressed", "true")
        expect(submit).to_be_enabled()
        check_sizes(page, panel, folder, "173-limit")
        updated = export_game(page, tmp, "offered", "ATL")
        second = checked(updated, hi)
        assert first[0]["id"] != second[0]["id"]
        assert second[0]["awaitingRevision"]
        assert second[1]["counter"] == dict(
            years=3, firstYearSalary=18_028_730, option="PO"
        )
        page.reload()
        import_game(page, updated, 2)
        assert checked(export_game(page, tmp, "restored", "ATL"), hi) == second
        page.reload()
        click("#btn-open-load-from-select")
        click("#btn-load-slot-0", timeout=12000)
        page.wait_for_selector("#tab-home")
        assert checked(export_game(page, tmp, "automatic", "ATL"), hi) == second
        assert hi == 16097080
        print("제안 상한", hi, "답변", second[1]["body"], flush=True)
        click("#tab-fa")
        loc("#input-fa-search").fill(PLAYER)
        loc(".fa-workspace table tbody tr").filter(has_text=PLAYER).first.click()
        expect(counter).to_contain_text("$1,931,650 부족")
        expect(loc("#btn-apply-agent")).to_be_disabled()
        click("#btn-fa-moratorium-lift")
        expect(loc("#btn-fa-moratorium-lift")).to_have_count(0, timeout=75000)
        path = export_game(page, tmp, "decision", "ATL")
        result = json.loads(path.read_bytes())["state"]
        assert result["currentDate"] == "2027-07-06"
        signed = [
            (t["id"], p["salary"])
            for t in result["teams"]
            for p in t["players"]
            if p["name"] == PLAYER
        ]
        assert signed == [("CHA", 15645885)], signed
        assert not any(f["id"] == who for f in result["freeAgents"])
        print("재제안 뒤 계약", signed, flush=True)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "FA 직접 제안", samples=True)
