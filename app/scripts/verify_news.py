"""저장 재개 후 비공개 취재와 제보 후속 갱신, 공식 경기와 FA 접근 범위를 검증한다."""

import json
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(45000)
    page.goto(url)
    click = page.click
    click("#select-team-bos")
    click("#tab-locker")
    click("#btn-press-choice-1")
    click("#tab-home")
    page.locator("#btn-top-inbox").wait_for()
    assert page.locator("#tab-news").count() == 1, "뉴스·정보망 메뉴가 필요합니다"
    click("#nw-shortcut")
    node = page.locator("#news-desk")
    page.select_option("#nw-kind", "agent")
    page.locator(".nw-card").first.click()
    click("#nw-pin")
    click("#nw-track-person")
    page.select_option("#nw-kind", "")
    click("#nw-cross")
    expect(node).to_contain_text("회신 예정")
    expect(node).to_contain_text("1 / 3")
    if folder:
        check_sizes(page, node, folder, "91-press")
    with TemporaryDirectory() as tmp:
        backup = export_game(page, Path(tmp), "news-open")
        pending = json.load(backup.open())["state"]["wire"]
        assert len(pending["pending"]) == 1
        root = pending["pending"][0]["root"]
        page.reload()
        import_game(page, backup, 1)
        click("#tab-inbox")
        click("#btn-inbox-news")
        click("#nw-pending")
        click("#nw-reply-guard")
        expect(node).to_contain_text("비공개 회신")
        click("#btn-top-advance-7d")
        click("#tab-news")
        page.select_option("#nw-kind", "correction")
        expect(page.locator(".nw-card")).to_have_count(1)
        page.locator(".nw-card").first.click()
        expect(node).to_contain_text("교차 취재")
        expect(node).to_contain_text("원문")
        page.select_option("#nw-kind", "")
        check_sizes(page, node, folder, "92-correction")
        final = export_game(page, samples or Path(tmp), "09-wire")
        state = json.load(final.open())["state"]
        wire = state["wire"]
        assert not wire["pending"]
        assert root in wire["pinned"] and root in wire["read"]
        assert (
            sum(
                c.get("parent") == root and c["kind"] == "correction"
                for c in wire["cards"]
            )
            == 1
        )
        assert not state["leagueTrades"]
        report = next(
            c
            for c in wire["cards"]
            if c.get("parent") == root and c["kind"] == "correction"
        )
        target = next(f for f in state["freeAgents"] if f["id"] == report["subject"])
        assert page.locator("#nw-market").count() == 1, (
            "기사가 지목한 FA로 이동할 수 있어야 합니다"
        )
        page.set_viewport_size({"width": 390, "height": 870})
        click("#nw-market")
        bid = page.locator("#fa-proposal")
        expect(bid.locator("h3").first).to_have_text(target["name"])
        expect(bid).to_contain_text("정정 도착")
        expect(bid).to_contain_text(
            "$" + format(target["askingSalary"] / 1e6, ".2f") + "M"
        )
        expect(bid).to_be_in_viewport()
        check_sizes(page, bid, folder, "153-negotiation")
        click("#fa-return-news")
        expect(page.locator("#nw-detail")).to_contain_text(report["body"])
        unchanged = json.loads(export_game(page, Path(tmp), "info").read_text())[
            "state"
        ]
        for key in ("freeAgents", "freeAgency", "teams", "currentDate"):
            assert state.get(key) == unchanged.get(key), key
        assert unchanged["wire"]["calls"] == wire["calls"]
        click("#nw-contacts")
        expect(node).to_contain_text("고객")
        expect(node).to_contain_text("이직 전")
        check_sizes(page, node, folder, "93-contacts")
        click("#tab-fa")
        page.locator("#nw-contact-fa").wait_for()
        assert page.locator("#fa-return-news").count() == 0
        first = sorted(
            state["freeAgents"], key=lambda f: (-f["ovr"], -f["askingSalary"])
        )[0]
        expect(bid.locator("h3").first).to_have_text(first["name"])
        assert all(
            s not in page.locator("body").inner_text()
            for s in ("Interest Meter", "최고 경쟁 오퍼", "관심도 100%")
        )
        click("#nw-contact-fa")
        expect(node).to_contain_text("대리인 주장")
        click("#tab-schedule")
        click("#btn-sim-30d")
        click("#tab-news")
        page.select_option("#nw-topic", "game")
        assert page.locator(".nw-card").count() > 0
        click("#tab-office")
        click("#tab-fo-career")
        click("#cr-coach")
        click("#cr-dismiss")
        click("#cr-confirm")
        click("#tab-news")
        expect(page.locator("#nw-questions")).to_have_count(1)
        click("#nw-questions")
        expect(node).to_contain_text("전폭 신뢰")
        expect(node).to_contain_text("담당 기자에게 서면 답변")
        check_sizes(page, node, folder, "94-followup")
        snapshot = export_game(page, samples or Path(tmp), "09-question")
        page.reload()
        import_game(page, snapshot, 2)
        click("#tab-news")
        click("#nw-questions")
        click("#nw-brief-own")
        expect(node).to_contain_text("서면 답변 완료")
        expect(page.locator("#nw-questions")).to_have_count(0)
        assert page.locator("#nw-brief-own").count() == 0
        published = export_game(page, Path(tmp), "response")
        reply = json.load(published.open())["state"]["wire"]
        q = next(c for c in reply["cards"] if c.get("question"))
        assert q["id"] in reply["handled"]
        assert (
            sum(
                c.get("parent") == q["parent"] and c.get("verdict") == "답변"
                for c in reply["cards"]
            )
            == 1
        )
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "wire", samples=True)
