"""영입 매칭의 차이, 구단별 거래 제한일과 실제 제안 버튼을 대조한다."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes

FA = "Mitchell Robinson"
EXT = "Payton Pritchard"


def run(page, url, folder, errors):
    page.set_default_timeout(60000)
    page.goto(url)
    click, loc = page.click, page.locator
    click("#select-team-bos")

    def lock(name):
        return loc('button[title^="' + name + ' 영입 오퍼를"]')

    def desk():
        click("#tab-trade")
        click("#subtab-trade-block")
        expect(lock(EXT)).to_be_disabled()
        expect(lock(EXT).locator("..")).to_contain_text(
            "2027-04-16 해제 (거래 마감 이후)"
        )
        expect(lock("Derrick White")).to_be_enabled()

    def machine(restricted):
        click("#subtab-trade-machine")
        click("#btn-trade-mode-2")
        pick = page.get_by_role("checkbox", name=FA + " 선택", exact=True)
        expect(pick).to_be_enabled(enabled=not restricted)
        expect(
            page.get_by_role("checkbox", name=EXT + " 선택", exact=True)
        ).to_be_disabled()
        click("#btn-trade-mode-4")
        options = loc('button[title^="' + FA + ' 선수를 "][title$="로 송출"]')
        expect(options).to_have_count(3)
        for btn in options.all():
            expect(btn).to_be_enabled(enabled=not restricted)

    desk()
    expect(lock(FA)).to_be_disabled()
    expect(lock(FA).locator("..")).to_contain_text("2026-12-15")
    panel = lock(FA).locator("../..")
    flag = page.get_by_role("button", name=FA + " 트레이드 블록 등록")
    flag.click()
    expect(flag).to_have_attribute("aria-pressed", "true")
    expect(lock(FA)).to_be_disabled()
    check_sizes(page, panel, folder, "159-list")
    flag.click()
    expect(flag).to_have_attribute("aria-pressed", "false")
    machine(True)
    click("#tab-finance")
    click("#fn-audit")
    page.select_option("#au-team", "SAS")
    click('[data-asset="sas-victor-wembanyama"]')
    note = loc("#au-trade-terms")
    expect(note).to_contain_text("104.5%")
    expect(note).to_contain_text("6년 평균")
    expect(note).to_contain_text("영입 매칭 $44,470,900")
    check_sizes(page, loc("#audit-desk .au-info"), folder, "158-window")
    page.select_option("#au-team", "CHA")
    click('[data-asset="cha-brandon-miller"]')
    expect(note).to_contain_text("6년 평균")
    expect(note).not_to_contain_text("104.5%")
    expect(note).to_contain_text("게임 시작일보다 늦은 서명")
    check_sizes(page, note, None, "연장 계약과 시작일")

    with TemporaryDirectory() as tmp:
        click("#tab-schedule")
        for days in [30, 30, 7, 7]:
            click("#btn-sim-" + str(days) + "d")
            loc("#season-stop").wait_for(state="hidden")
        desk()
        expect(lock(FA)).to_be_disabled()
        path = export_game(page, Path(tmp), "restricted")
        assert json.loads(path.read_bytes())["meta"]["currentDate"] == "2026-12-14"
        page.reload()
        import_game(page, path, 1)
        click("#tab-schedule")
        click("#btn-sim-7d")
        loc("#season-stop").wait_for(state="hidden")
        desk()
        expect(lock(FA)).to_be_enabled()
        expect(lock(FA)).to_contain_text("오퍼 탐색")
        machine(False)
        path = export_game(page, Path(tmp), "available")
        assert json.loads(path.read_bytes())["meta"]["currentDate"] == "2026-12-21"
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "거래 제한일")
