"""같은 달력에 기록한 포스트시즌 결과와 파이널 박스스코어를 저장 전후로 대조한다."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes, regular_end


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    page.goto(url)
    page.click("#select-team-bos")
    regular_end(page)
    root = page.locator("#po-calendar")
    assert root.count() == 1, "포스트시즌 경기 원장 필요"
    for _ in range(6):
        page.click("#btn-sim-playoff-round")
    expect(page.locator("#btn-sim-playoff-round")).to_have_count(0)
    expect(root).to_contain_text("파이널 MVP")
    expect(root.locator(".po-game").first).to_be_visible()
    check_sizes(page, root, folder, "116-finals")
    first = root.locator(".po-game").first

    def records():
        return [
            (
                row.get_attribute("data-game"),
                row.locator("small,span,b strong").all_text_contents(),
            )
            for row in root.locator(".po-game").all()
        ]

    lines = records()
    first.click()
    page.click("#btn-close-boxscore")
    page.click("#po-round-1")
    expect(root.locator(".po-series")).to_have_count(8)
    assert root.locator(".po-game").count() >= 32
    with TemporaryDirectory() as tmp:
        save = export_game(page, samples or Path(tmp), "11-finals")
        state = json.loads(save.read_bytes())["state"]
        po = state["playoffs"]
        games = [g for s in po["series"] for g in s["games"]]
        assert len(games) == len(set(g["gameId"] for g in games))
        assert all(g["date"] <= state["currentDate"] for g in games)
        finals = next(s for s in po["series"] if s["round"] == 4)
        assert po["finalsMvp"]["games"] <= len(finals["games"])
        assert sum(c["id"].startswith("play/") for c in state["wire"]["cards"]) >= len(
            games
        )
        page.reload()
        import_game(page, save, 4)
        page.click("#tab-standings")
        expect(root.locator(".po-game").first).to_be_visible()
        assert records() == lines
        for (_, parts), game in zip(lines, finals["games"], strict=True):
            assert parts[0].startswith(game["date"][5:].replace("-", "."))
            assert parts[1:] == [
                game["awayTeamId"],
                str(game["awayScore"]),
                str(game["homeScore"]),
                game["homeTeamId"],
            ]
        assert root.locator(".po-game").count() == len(finals["games"])
        page.click("#tab-news")
        page.select_option("#nw-topic", "game")
        assert page.locator(".nw-card").count() > 0
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "postseason", samples=True)
