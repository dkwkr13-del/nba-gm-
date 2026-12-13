"""한 구단에서 성사시킨 거래를 다른 구단으로 옮겨서 조회한다. 구형 저장의 서명 추론도 점검한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from ui_check import verify
from save_fixture import export_game, import_game
from verify_world import check_sizes


def run(page, url, folder, errors):
    page.set_default_timeout(60000)
    loc = page.locator
    click = page.click
    page.goto(url)
    click("#gm-mode-career")
    page.fill("#gm-name", "이서준")
    page.select_option("#gm-style", "육성")
    click("#select-team-bos")
    click("#tab-trade")
    click("#subtab-trade-block")
    offers = loc('button[title$="영입 오퍼를 AI 구단들에게 즉시 요청"]')
    expect(offers.first).to_be_visible()
    for name in [
        "Derrick White",
        "Sam Hauser",
        "Payton Pritchard",
        "Hugo Gonzalez",
        "Baylor Scheierman",
        "Jayson Tatum",
    ]:
        loc(".toast").wait_for(state="hidden")
        action = loc('button[title^="' + name + ' 영입 오퍼를"]')
        if action.is_disabled():
            continue
        action.click()
        expect(loc(".toast")).to_be_visible()
        if loc("#btn-accept-incoming-offer").count():
            expect(loc("#btn-accept-incoming-offer")).to_be_enabled()
            click("#btn-accept-incoming-offer")
            expect(loc(".toast")).to_contain_text("수락 완료")
            break
    else:
        raise AssertionError("CBA를 충족하는 오퍼 없음")

    def ledger():
        click("#tab-trade")
        click("#subtab-trade-history")
        click("#trade-scope-mine")
        expect(loc(".trade-history-card")).to_have_count(1)
        expect(loc('[data-trade-gm="BOS"]')).to_contain_text("이서준")

    with TemporaryDirectory() as root:
        first = json.loads(export_game(page, Path(root), "signed").read_bytes())
        state = first["state"]
        row = state["leagueTrades"][0]
        owner = state["jobs"]["user"]
        assert row["gmAtTrade"]["BOS"] == owner
        official = next(
            c for c in state["wire"]["cards"] if c["id"] == "trade/" + row["id"]
        )
        assert "당시 단장 · 이서준" in official["body"]
        ledger()
        click("#tab-office")
        click("#tab-fo-career")
        click("#cr-profile")
        click("#cr-resign")
        click("#cr-confirm")
        click("#cr-next7")
        click("#cr-jobs")
        offer = loc(".cr-gm-deal").first
        if not offer.is_visible():
            click("#cr-apply")
        expect(offer).to_be_visible()
        target = offer.get_attribute("data-club")
        assert target and target != "BOS"
        offer.locator(".cr-accept").click()
        if loc("#cr-confirm").is_visible():
            click("#cr-confirm")
        ledger()
        expect(loc("#trade-ledger")).to_contain_text("현재 소속은 " + target)
        check_sizes(page, loc("#trade-ledger"), folder, "104-signers")
        click("#trade-scope-user")
        expect(loc(".trade-history-card")).to_have_count(int(target in row["teams"]))
        after = json.loads(export_game(page, Path(root), "moved", target).read_bytes())
        terms = after["state"]["jobs"]["people"][owner]["terms"]
        assert [t["deals"] for t in terms] == [1, 0]
        print(
            "거래",
            row["headline"],
            "취임",
            target,
            "전임지 1건, 현 임기 0건",
            flush=True,
        )
        # 새 필드가 없던 백업에서 유일하게 확인할 수 있는 담당자를 불러온다.
        del after["state"]["leagueTrades"][0]["gmAtTrade"]
        terms[0]["deals"] = 0
        old = Path(root) / "legacy.json"
        old.write_text(json.dumps(after))
        page.reload()
        import_game(page, old, 3)
        ledger()
        recovered = json.loads(
            export_game(page, Path(root), "restored", target).read_bytes()
        )["state"]
        assert recovered["leagueTrades"][0]["gmAtTrade"]["BOS"] == owner
        assert recovered["jobs"]["people"][owner]["terms"][0]["deals"] == 1
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "trade-tenure")
