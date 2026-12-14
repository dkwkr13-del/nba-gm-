"""2027년 추첨 저장본에서 6월 거래 제한, 픽 교환, 7월 하드캡 이월을 검증한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(60000)
    click, loc = page.click, page.locator
    page.goto(url)
    import_game(page, samples / "11-lottery.json", 1)
    click("#tab-draft")
    # 결과 화면과 지명권 협상을 같은 추첨으로 남긴다.
    click("#dr-tab-lottery")
    panel = loc("#lottery-321")
    expect(panel).to_contain_text("추첨 결과")
    expect(panel.locator("[data-balls]")).to_have_count(16)
    check_sizes(page, panel, folder, "124-order")
    click("#btn-trade-up-clock")
    modal = loc(".draft-trade-modal")
    change = modal.get_by_label("협상 상대 구단 선택")
    ask = loc("#btn-check-draft-trade")
    confirm = loc("#btn-confirm-draft-trade")

    def outgoing(name):
        return modal.get_by_role("checkbox", name=name + " 송출", exact=True)

    def pick(number):
        return (
            modal.get_by_text(f"1R #{number}", exact=True)
            .locator("..")
            .locator("input")
        )

    for player, message in (
        ("Luka Garza", "6월 계약 만료"),
        ("Paul George", "다음 시즌 옵션 미결"),
    ):
        expect(outgoing(player)).to_be_disabled()
        expect(outgoing(player).locator("..")).to_contain_text(message)

    expect(pick(26)).to_be_checked()
    pick(26).uncheck()
    change.select_option("BKN")
    outgoing("Sam Hauser").check()
    outgoing("Obi Toppin").check()
    blocked = modal.locator('.draft-next[data-club="BOS"]')
    expect(blocked).to_have_attribute("data-over", "true")
    expect(blocked).to_contain_text("초과 $21,007,026")
    expect(ask).to_be_disabled()
    check_sizes(page, blocked.locator(".."), folder, "156-limit")
    outgoing("Sam Hauser").uncheck()
    change.select_option("TOR")
    outgoing("Neemias Queta").check()
    outgoing("Jamal Shead").check()
    next_year = modal.locator('.draft-next[data-club="TOR"]')
    expect(next_year).to_contain_text("잔여 $1,875,659")
    pick(26).check()
    pick(30).check()
    expect(next_year).to_contain_text("잔여 $1,725,539")
    expect(next_year).to_have_attribute("data-over", "false")
    expect(ask).to_be_enabled()
    ask.click()
    expect(confirm).to_be_enabled()
    check_sizes(page, next_year.locator(".."), folder, "157-approval")
    for width in (320, 390, 768, 1024, 1500):
        page.set_viewport_size({"width": width, "height": 1110})
        assert modal.evaluate("(e)=>e.scrollWidth<=e.clientWidth+2"), (
            width,
            "협상 창 가로 폭",
        )
        assert modal.locator(".draft-trade-grid").evaluate(
            "(e)=>e.scrollWidth<=e.clientWidth+2"
        ), (width, "자산 가로 폭")
    confirm.click()
    expect(modal).to_be_hidden()

    def team(state, key):
        return next(t for t in state["teams"] if t["id"] == key)

    def balance(path, july=False):
        copy = json.loads(path.read_bytes())["state"]
        tor = team(copy, "TOR")
        book = tor["finance"]
        assert tor["hardCap"] == "1st", tor["hardCap"]
        if july:
            assert not book.get("followingCap")
            assert any("이월" in text for text in book["hardCapReasons"])
        else:
            carry = book["followingCap"]
            assert (
                carry["year"] == 2027 and carry["level"] == "1st" and carry["reasons"]
            )
            assert not team(copy, "BOS")["finance"].get("followingCap")
            assert copy["offseason"]["draftTradesCount"] == 1
        for name, club, number in (
            ("Neemias Queta", "TOR", 26),
            ("Jamal Shead", "BOS", 30),
        ):
            players = [
                (t["id"], p)
                for t in copy["teams"]
                for p in t["players"]
                if p["name"] == name
            ]
            assert len(players) == 1 and players[0][0] == club
            p = players[0][1]
            event = next(x for x in p["contractHistory"] if x["type"] == "trade")
            assert event["date"] == "2027-06-25" and event["teamAbbr"] == club
            log = p["serviceRecord"]
            assert log["team"] == 0 and log["year"] == 2027, log
            t = team(copy, club)
            assert t["payroll"] == t["deadCap"] + sum(
                v["salary"] for v in t["players"] if not v["isTwoWay"]
            )
            if not july:
                assert copy["offseason"]["draftOrder"][number - 1] == club
                assert copy["offseason"]["pickSlots"][number - 1]["ownerTeamId"] == club
            owners = [
                s["ownerTeamId"]
                for t in copy["teams"]
                for s in t["picks"]["ledger"]["history"]
                if s["year"] == 2027 and s["pickNumber"] == number
            ]
            assert owners == [club], (number, owners)
        record = [
            r
            for r in copy["leagueTrades"]
            if r["id"].startswith("dtr-2027-06-25") and r["teams"] == ["BOS", "TOR"]
        ]
        assert len(record) == 1
        assert set(record[0]["gmAtTrade"]) == {"BOS", "TOR"}

    with TemporaryDirectory() as tmp:
        path = export_game(page, Path(tmp), "trade")
        balance(path)
        page.reload()
        import_game(page, path, 2)
        balance(export_game(page, Path(tmp), "restored"))
        click("#tab-draft")
        click("#btn-sim-rest-draft")
        click("#btn-bulk-confirm")
        click("#btn-start-next-season")
        if loc("#btn-release-expired-rights").count():
            click("#btn-release-expired-rights")
        page.wait_for_selector("#tab-home.active")
        balance(export_game(page, Path(tmp), "camp"), True)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "드래프트 연봉 심사", samples=True)
