"""공 배정과 플레이인 결과, 보호·교환 후의 소유자, 백업 왕복을 확인한다."""

from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
import json
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes, regular_end


def run(page, url, folder, errors, samples):
    page.set_default_timeout(90000)
    click = page.click
    page.goto(url)
    click("#select-team-bos")
    click("#tab-draft")
    click("#dr-tab-lottery")
    panel = page.locator("#lottery-321")
    assert panel.count(), "3-2-1 추첨 규칙과 예상표"
    expect(panel).to_contain_text("37개")
    expect(panel).to_contain_text("7·8위전")
    expect(panel.locator("[data-balls]")).to_have_count(16)
    expect(panel.locator("[data-provisional]")).to_have_count(2)
    expect(panel.locator("a[href*='nba-draft-lottery-explainer']")).to_have_count(1)
    check_sizes(page, panel, folder, "123-lottery")
    regular_end(page)
    for _ in range(8):
        advance = page.locator("#btn-sim-playoff-round")
        if not advance.is_visible():
            break
        advance.click()
    click("#tab-draft")
    click("#dr-tab-lottery")
    expect(panel.locator("[data-provisional]")).to_have_count(0)
    click("#btn-start-lottery")
    click("#dr-tab-lottery")
    expect(panel).to_contain_text("추첨 결과")
    expect(panel.locator("[data-balls]")).to_have_count(16)
    check_sizes(page, panel, folder, "124-order")
    before = panel.inner_text()
    with TemporaryDirectory() as tmp:
        # 동시에 다른 추첨을 검증하더라도 내보낸 파일을 다시 읽기 전에
        # 공유 경로의 다른 결과로 바뀌지 않게 이번 실행의 파일만 쓴다.
        path = export_game(page, Path(tmp), "11-lottery")
        save = json.loads(path.read_bytes())["state"]["offseason"]
        for row in save["lottery"]:
            assert row["finish"] >= row["earliest"]
            assert row["second"] + row["finish"] == 47
            assert save["pickSlots"][row["finish"] - 1]["originalTeamId"] == row["id"]
            assert save["pickSlots"][row["second"] - 1]["originalTeamId"] == row["id"]
        page.reload()
        import_game(page, path, 3)
        click("#tab-draft")
        click("#dr-tab-lottery")
        assert panel.inner_text() == before
        click("#btn-sim-current-round")
        click("#btn-bulk-confirm")
        click("#btn-board-results")
        expect(page.locator(".dr-log tbody tr")).to_have_count(30)
        assert not errors, errors
        if samples:
            samples.mkdir(parents=True, exist_ok=True)
            copyfile(path, samples / path.name)


if __name__ == "__main__":
    verify(run, "lottery", samples=True)
