"""내부 보고에서 결산 선수의 공개 실전 기록까지 이동하고 재저장한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import import_game, export_game
from ui_check import verify
from verify_world import check_sizes
from pack_tour import development_report


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    path = samples / "09-development.json"
    state = json.loads(path.read_text())["state"]
    card, line = development_report(state)
    assert card["id"] not in state["wire"]["read"]
    state_team = state["userTeamId"]
    del state
    loc = page.locator
    page.goto(url)
    import_game(page, path, 1)
    page.click("#tab-news")
    loc(".nw-query input").fill(card["person"])
    loc(".nw-card").filter(has_text=card["headline"]).first.click()
    story = loc("#nw-detail")
    expect(story).to_contain_text("내부 전용")
    expect(story).to_contain_text(card["body"])
    for hidden in ("성실", "잠재력", "OVR", "피로", "부상"):
        assert hidden not in story.inner_text()
    check_sizes(page, story, folder, "151-development")
    story.locator("button").filter(has_text="선수 정보").click()
    body = loc(".modal-card-wide .pd")
    body.get_by_role("button", name="성장 기록").click()
    row = (
        body.locator(".pd-event")
        .filter(has_text=card["date"])
        .filter(has=loc(".pd-leap"))
        .first
    )
    expect(row).to_contain_text(
        "도약" if line["leap"]["kind"] == "third" else "브레이크아웃"
    )
    expect(row).to_contain_text("OVR " + str(line["from"]) + " → " + str(line["to"]))
    label = row.locator(".pd-leap").inner_text()
    assert label in card["body"]
    check_sizes(page, body, folder, "152-progress")
    page.click("#btn-close-player-profile")
    with TemporaryDirectory() as tmp:
        copy = json.loads(
            export_game(page, Path(tmp), "progress", state_team).read_text()
        )["state"]
        assert (card, line) == development_report(copy)
        assert copy["wire"]["read"].count(card["id"]) == 1
        assert sum(c["id"] == card["id"] for c in copy["wire"]["cards"]) == 1
    assert not errors, errors
    print(card["headline"], label)


if __name__ == "__main__":
    verify(run, "유망주 도약", samples=True)
