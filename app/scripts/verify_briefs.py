"""같은 원문에서 나온 두 질문의 답변, 기한과 구단주의 반응을 따로 검증한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect

from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(60000)
    page.goto(url)
    click, loc = page.click, page.locator
    origin = samples / "09-briefs.json"
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        import_game(page, origin, 1)
        click("#tab-news")
        bar = loc("#nw-brief-list")
        expect(bar.locator("button")).to_have_count(2)
        expect(bar.locator("button").first).to_have_attribute("data-issue", "trade")
        expect(bar.locator("button").first).to_contain_text("10-04")
        expect(bar.locator("button").last).to_contain_text("10-05")
        click("#nw-alert")
        expect(loc("#nw-alert-date")).to_contain_text("2026-10-03")
        click('[data-issue="dismiss"]')
        expect(loc("#nw-detail")).to_contain_text("2026-10-05 마감")
        click('[data-issue="trade"]')
        detail = loc("#nw-detail")
        expect(detail).to_contain_text("2026-10-04 마감")
        expect(detail).to_contain_text("2026-10-01 거래 등록")
        check_sizes(page, bar, None, "질문 두 건")
        check_sizes(page, loc("#news-desk"), folder, "170-briefs")
        click("#nw-brief-explain")
        expect(loc("#nw-questions")).to_contain_text("1건")
        expect(loc("#nw-questions")).to_contain_text("2026-10-05")
        expect(loc("#nw-alert-date")).to_contain_text("2026-10-04")
        expect(detail.locator(".nw-brief")).to_contain_text("역할 배분")
        click("#nw-questions")
        expect(loc("#nw-brief-own")).to_be_visible()
        expect(detail.locator(".nw-brief")).not_to_contain_text("답변 완료")
        expect(detail).to_contain_text("2026-10-02 감독 해임")
        first = export_game(page, root, "one-answer")
        page.reload()
        import_game(page, first, 2)
        click("#btn-top-advance-7d")
        expect(detail.locator("#nw-brief-own")).to_be_visible(timeout=60000)
        expect(detail).to_contain_text("감독 해임")
        click("#nw-brief-own")
        expect(detail.locator(".nw-brief")).to_contain_text("판단을 바꿨습니다")
        expect(loc("#nw-questions")).to_have_count(0)
        for label, answer in (
            ("이적", "역할 배분"),
            ("감독 해임", "판단을 바꿨습니다"),
        ):
            detail.locator(".nw-thread button").filter(has_text="추가 질문").filter(
                has_text=label
            ).click()
            expect(detail.locator(".nw-brief")).to_contain_text(answer)
            expect(detail.locator(".nw-brief button")).to_have_count(0)
        check_sizes(page, detail, folder, "171-answers")
        state = json.loads(export_game(page, root, "both-answers").read_bytes())[
            "state"
        ]
        assert state["currentDate"] == "2026-10-04"
        wire = state["wire"]
        questions = [q for q in wire["cards"] if q.get("question")]
        answers = [q for q in wire["cards"] if q.get("verdict") == "답변"]
        assert len(answers) == len(questions) == len({q["id"] for q in answers}) == 2
        assert len({q["parent"] for q in answers + questions}) == 1
        assert {q["id"] for q in questions} <= set(wire["handled"])
        assert all(not q.get("scope") for q in answers)
        assert all(q.get("scope") == "BOS" for q in questions)
        assert all(
            q["subject"]
            == next(
                a["subject"]
                for a in answers
                if a["id"] == q["id"].replace("question/", "answer/", 1)
            )
            for q in questions
        )
        assert len(state["leagueTrades"]) == 1
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "서면 질문 두 건", samples=True)
