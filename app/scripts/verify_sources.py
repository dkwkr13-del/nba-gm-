"""실제 브라우저에서 출처, 계산에 쓰는 금액과 커리어 원장을 대조한다."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(45000)
    page.goto(url)
    click = page.click
    click("#select-team-bos")
    click("#tab-finance")
    page.locator("#fn-business").wait_for()
    assert page.locator("#fn-audit").count() == 1, "계약 자료 대조 화면이 필요합니다"
    click("#fn-audit")
    node = page.locator("#audit-desk")
    page.fill("#au-search", "Derrick White")
    expect(node).to_contain_text("30,348,000")
    expect(node).to_contain_text("28,458,000")
    expect(node).to_contain_text("1,890,000")
    page.fill("#au-search", "")
    click('[data-asset="bos-derrick-white"]')
    check_sizes(page, node, folder, "111-contracts")
    page.select_option("#au-team", "")
    page.select_option("#au-filter", "moved")
    expect(node.locator("[data-asset]")).to_have_count(4)
    click('[data-asset="bkn-michael-porter-jr"]')
    expect(node).to_contain_text("2026-12-11")
    expect(node).to_contain_text("NOP")
    expect(node).to_contain_text("BKN")
    page.select_option("#au-filter", "correction")
    click('[data-asset="uta-keyonte-george"]')
    expect(node).to_contain_text("155,000,000")
    check_sizes(page, node, folder, "112-extension")
    click("#au-cap")
    expect(node).to_contain_text("164,961,000")
    expect(node).to_contain_text("221,686,000")
    expect(node.locator('a[href*="pr.nba.com/2026-27-salary-cap"]')).to_have_count(1)
    check_sizes(page, node, folder, "113-cap")
    click("#tab-picks")
    click("#pk-audit")
    page.select_option("#au-team", "")
    page.select_option("#au-filter", "lost")
    expect(node.locator("[data-asset]")).to_have_count(5)
    click('[data-asset="IND:2029:1"]')
    expect(node).to_contain_text("박탈")
    expect(node).to_contain_text("2026-09-02")
    check_sizes(page, node, folder, "114-forfeit")
    page.select_option("#au-filter", "")
    page.select_option("#au-year", "2028")
    click('[data-asset="LAC:2028:1"]')
    expect(node).to_contain_text("17~30")
    expect(node.locator('a[href*="nba.com/celtics"]')).to_have_count(1)
    check_sizes(page, node, folder, "115-swap")
    page.select_option("#au-year", "2032")
    click('[data-asset="NOP:2032:2"]')
    expect(node).to_contain_text("MEM")
    expect(node).to_contain_text("PHX")
    with TemporaryDirectory() as tmp:
        backup = export_game(page, samples or Path(tmp), "11-audit")
        original = json.loads(backup.read_bytes())
        clubs = original["state"]["teams"]
        assert (
            sum(
                bool(p.get("forfeit"))
                for t in clubs
                for p in t["picks"]["ledger"]["assets"]
            )
            == 5
        )
        minny = next(t for t in clubs if t["id"] == "MIN")
        assert (
            sum(p["salary"] for p in minny["players"] if not p["isTwoWay"])
            + minny["deadCap"]
            == minny["payroll"]
        )
        assert (
            next(p["salary"] for p in minny["players"] if p["id"] == "min-lamelo-ball")
            == 40770520
        )
        page.reload()
        import_game(page, backup, 3)
        click("#tab-picks")
        click("#pk-audit")
        expect(node).to_contain_text("420")
        actual = json.loads(export_game(page, Path(tmp), "roundtrip").read_bytes())
        assert [t["picks"] for t in actual["state"]["teams"]] == [
            t["picks"] for t in clubs
        ]
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "sources", samples=True)
