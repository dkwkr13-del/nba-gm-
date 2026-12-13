"""시즌 일괄 진행의 제어, 부분 저장과 뉴스·달력의 경계 검증."""

import json
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import expect
from ui_check import verify
from save_fixture import import_game, export_game


def run(page, url, folder, errors, samples):
    page.set_default_timeout(90000)
    click = page.click
    page.goto(url)
    click("#select-team-bos")
    click("#tab-schedule")
    click("#btn-sim-reg-end")
    progress = page.locator("#season-progress")
    expect(progress).to_be_visible(timeout=9000)
    click("#season-pause")
    expect(progress).to_contain_text("일시정지")
    day = page.locator("#season-date").inner_text()
    assert "2026-10-01" < day < "2027-04-11", day
    assert page.locator(".season-line").count() >= 1
    for width in [320, 390, 768, 1024, 1500]:
        page.set_viewport_size({"width": width, "height": 820})
        assert progress.evaluate(
            "(d)=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().width<=innerWidth"
        ), width
        if folder and width in [390, 1500]:
            progress.screenshot(
                path=folder
                / ("95-pause" + ("-mobile" if width == 390 else "") + ".png")
            )
    expect(page.locator("#season-date")).to_have_text(day)
    click("#season-pause")
    expect(page.locator("#season-date")).not_to_have_text(day)
    page.keyboard.press("Escape")
    expect(progress).to_contain_text("일시정지")
    next_day = page.locator("#season-date").inner_text()
    assert day < next_day < "2027-04-11"
    click("#season-stop")
    expect(progress).not_to_be_visible()
    expect(page.locator(".toast")).to_contain_text(next_day)
    with TemporaryDirectory() as root:
        snap = export_game(page, samples or Path(root), "09-pause")
        data = json.loads(snap.read_bytes())
        s = data["state"]
        assert s["jobs"]["through"] == data["meta"]["currentDate"] == next_day
        assert not s.get("playoffs") and not s.get("currentAwards")
        assert all(g["played"] == (g["date"] <= next_day) for g in s["schedule"])
        assert all(c["date"] <= next_day for c in s["wire"]["cards"])
        assert all(
            not f.get("result") or f["date"] <= next_day
            for f in s["scouting"]["world"]["fixtures"]
        )
        page.reload()
        import_game(page, snap, 3)
        click("#tab-schedule")
        click("#btn-sim-reg-end")
        expect(progress).to_be_visible(timeout=9000)
        progress.wait_for(state="hidden", timeout=120000)
        expect(page.locator("#btn-sim-playoff-round")).to_be_visible()
        season = json.loads(export_game(page, Path(root), "finished").read_bytes())[
            "state"
        ]
        assert sum(t["wins"] for t in season["teams"]) == 1230
        assert all(t["wins"] + t["losses"] == 82 for t in season["teams"])
        assert season["playoffs"]["stage"] == "playin_1"
        headlines = [c["id"] for c in season["wire"]["cards"]]
        assert len(headlines) == len(set(headlines))
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "progress", samples=True)
