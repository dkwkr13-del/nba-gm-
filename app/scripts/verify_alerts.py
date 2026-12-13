"""일괄 진행 중 취재·답변 예약일 도착, 저장·재개와 마감 알림 중복 방지."""

from datetime import date, timedelta
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from ui_check import verify
from save_fixture import export_game, import_game
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(45000)
    loc = page.locator
    click = page.click
    page.goto(url)
    click("#select-team-bos")
    click("#tab-news")
    expect(loc("#nw-alert")).to_have_attribute("aria-pressed", "false")
    page.select_option("#nw-kind", "agent")
    loc(".nw-card").first.click()
    click("#nw-cross")
    click("#nw-alert")
    expect(loc("#nw-alert")).to_have_attribute("aria-pressed", "true")
    with TemporaryDirectory() as root:
        tmp = Path(root)
        pending = export_game(page, tmp, "asked")
        wire = json.loads(pending.read_bytes())["state"]["wire"]
        assert wire["stopOnNews"] and len(wire["pending"]) == 1
        task = wire["pending"][0]
        expect(loc("#nw-alert-date")).to_contain_text(task["due"])
        check_sizes(page, loc("#news-desk"), folder, "96-alert")
        click("#nw-contacts")
        click("#btn-top-advance-7d")
        expect(loc("#nw-detail h2")).to_have_text(task["article"]["headline"])
        expect(loc("#nw-feed")).to_have_attribute("aria-pressed", "true")
        expect(loc("#nw-alert-date")).to_have_count(0)
        expect(loc("#nw-pending")).to_have_count(0)
        click("#btn-open-save")
        expect(loc("#btn-load-slot-0").locator("xpath=../..")).to_contain_text(
            task["due"]
        )
        click("#btn-close-save-modal")
        page.reload()
        click("#btn-open-load-from-select")
        click("#btn-load-slot-0")
        click("#tab-news")
        expect(loc("#nw-alert")).to_have_attribute("aria-pressed", "true")
        refreshed = export_game(page, tmp, "delivered")
        saved = json.loads(refreshed.read_bytes())["state"]
        assert saved["currentDate"] == task["due"]
        assert sum(v["id"] == task["id"] for v in saved["wire"]["cards"]) == 1
        print("회신일 자동 저장", task["due"], flush=True)
        for slot, button in ((1, "#btn-sim-next-game"), (3, "#btn-live-match")):
            page.reload()
            import_game(page, pending, slot)
            click("#tab-schedule")
            click(button)
            expect(loc("#nw-detail h2")).to_have_text(task["article"]["headline"])
            expect(loc("#nw-alert-info")).to_contain_text("플레이오프")
            expect(loc("#nw-pending")).to_have_count(0)
            after = json.loads(
                export_game(page, tmp, "before-game-" + str(slot)).read_bytes()
            )["state"]
            assert after["currentDate"] == task["due"] and not after.get("liveMatch")
            assert sum(c["id"] == task["id"] for c in after["wire"]["cards"]) == 1
            assert all(
                not g["played"] for g in after["schedule"] if g["date"] > task["due"]
            )
            assert any(
                "BOS" in (g["homeTeamId"], g["awayTeamId"]) and not g["played"]
                for g in after["schedule"]
            )
        if samples:
            page.reload()
            scene = samples / "09-question.json"
            await_reply = next(
                v
                for v in json.loads(scene.read_bytes())["state"]["wire"]["cards"]
                if v.get("question")
            )
            day = (
                date.fromisoformat(await_reply["deadline"]) - timedelta(days=1)
            ).isoformat()
            import_game(page, scene, 2)
            click("#tab-news")
            if loc("#nw-alert").get_attribute("aria-pressed") == "false":
                click("#nw-alert")
            expect(loc("#nw-alert-date")).to_contain_text(day)
            click("#tab-schedule")
            click("#btn-sim-reg-end")
            expect(loc("#nw-detail h2")).to_have_text(await_reply["headline"])
            expect(loc("#nw-brief-own")).to_be_visible()
            expect(loc("#nw-alert-date")).to_have_count(0)
            arrived = json.loads(export_game(page, tmp, "tomorrow").read_bytes())[
                "state"
            ]
            assert arrived["currentDate"] == day and not arrived.get("playoffs")
            assert all(not g["played"] or g["date"] <= day for g in arrived["schedule"])
            click("#nw-brief-own")
            expect(loc("#nw-questions")).to_have_count(0)
            click("#btn-top-advance-7d")
            continued = json.loads(export_game(page, tmp, "after").read_bytes())[
                "state"
            ]
            assert (
                continued["currentDate"]
                == (date.fromisoformat(day) + timedelta(days=7)).isoformat()
            )
            assert await_reply["id"] in continued["wire"]["handled"]
            print("서면 답변 마감", await_reply["deadline"], "전날 정지 후 계속 진행")
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "news-alert", samples=True)
