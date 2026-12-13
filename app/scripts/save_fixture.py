"""브라우저에서 게임의 JSON 내보내기와 가져오기를 사용한다. 테스트용 새 프로필 전용이다."""

from pathlib import Path
import json
from playwright.sync_api import expect


def export_game(page, directory: Path, name: str, team="BOS"):
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / (name + ".json")
    page.click("#btn-open-save")
    with page.expect_download(timeout=90000) as event:
        page.get_by_role("button", name="JSON 내보내기").click()
    event.value.save_as(path)
    info = json.loads(path.read_bytes())["meta"]
    assert info["userTeamId"] == team
    assert event.value.suggested_filename == f"nba-gm-{team}-{info['currentDate']}.json"
    print("백업", name, info["currentDate"], path.stat().st_size, "바이트", flush=True)
    page.click("#btn-close-save-modal")
    return path


def import_game(page, path: Path, slot: int, ready="#tab-home"):
    page.click("#btn-open-load-from-select")
    select = page.get_by_label("가져올 슬롯")
    assert select.locator('option[value="0"]').count() == 0
    select.select_option(str(slot))
    page.locator("input[type=file]").set_input_files(path)
    expect(page.locator(".toast")).to_contain_text(
        f"슬롯 {slot}에 가져왔습니다", timeout=90000
    )
    page.click(f"#btn-load-slot-{slot}")
    page.wait_for_selector(ready, timeout=90000)
