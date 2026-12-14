"""관계 점수와 선택별 변화량이 화면과 검색에서 보이지 않는지 확인한다."""

import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect

from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors):
    page.set_default_timeout(60000)
    page.goto(url)
    click, loc = page.click, page.locator
    click("#select-team-bos")

    def check_private(root):
        # textContent는 버튼 마지막의 '평판'과 다음 답변의 '2.'를 이어 붙인다.
        value = root.inner_text()
        score = re.search(
            r"(?:신뢰|신임|신뢰도|신임도|압박도|핫시트|평판|실패|보상|사기|언론|문화|협상|케미)[ \t]*[:(]?[ \t]*[+-]?\d+(?:[ \t]*/[ \t]*100|\b)",
            value,
        )
        assert not score, score and value[max(0, score.start() - 42) : score.end() + 42]

    click("#tab-inbox")
    click('[id^="inbox-item-msg-owner-welcome"]')
    expect(loc("#btn-inbox-choice-owner-future")).to_contain_text("선수 육성")
    check_private(loc(".inbox-split"))
    click("#tab-office")
    click("#tab-fo-owner")
    expect(loc(".kpi-grid").first).to_contain_text("구단주 평가")
    expect(loc(".kpi-grid .kpi-card").first.locator(".rating-bar-fill")).to_have_count(
        0
    )
    expect(loc(".fo-two-col")).to_contain_text("감독 거취")
    expect(loc(".fo-two-col")).to_contain_text("다음 성적 평가 · 정규시즌 5경기째")
    expect(loc(".fo-two-col")).to_contain_text(
        "이번 시즌 재임 성적 · 단장 0승 0패 · 감독 0승 0패"
    )
    check_private(loc(".fo-two-col"))
    page.evaluate("() => document.fonts.ready")
    check_sizes(page, loc(".kpi-grid").first, folder, "162-owner")
    check_sizes(page, loc(".fo-two-col"), None, "구단주 목표")

    click("#tab-locker")
    expect(loc(".lr-rep-mini-grid")).to_be_visible()
    check_private(loc(".lr-rep-mini-grid"))
    panel = loc(".panel").filter(has=loc("#btn-press-choice-1")).last
    check_private(panel)
    expect(panel).not_to_contain_text("§")
    expect(panel.locator(".lr-topics").first).to_be_visible()
    check_sizes(page, panel, folder, "163-press")
    click("#btn-press-choice-1")
    click("#btn-lr-sub-media")
    social = loc(".panel-body").filter(has=loc(".lr-media-card")).last
    expect(social).to_be_visible()
    check_sizes(page, social, None, "미디어 피드")
    click("#btn-lr-sub-history")
    check_private(loc(".panel").last)

    # 임시 사본 한 개에 구형 경고문을 넣는다. 캡처는 위의 새 게임에서만 찍는다.
    with TemporaryDirectory() as directory:
        path = export_game(page, Path(directory), "legacy")
        snap = json.loads(path.read_bytes())
        state = snap["state"]
        title = "🚨 [구단주 신뢰도 위기] 단장 신임도 34/100 — 즉각 반등 필요"
        body = "개막일 2026-10-01\n• 현재 GM 신뢰도: 34 / 100 · 감독 핫시트: 81 / 100\n• 예산 $45,123,456"
        date = state["currentDate"]
        message = dict(
            id="msg-owner-warn-" + date,
            category="owner",
            senderName="구단주",
            senderRole="긴급 경고",
            date=date,
            subject=title,
            body=body,
            read=False,
            requiresAction=False,
        )
        state["inbox"].insert(0, message)
        card = dict(
            id="message/" + message["id"],
            headline=title,
            date=date,
            body=body,
            kind="internal",
            scope="BOS",
            topic="trade",
            teams=["BOS"],
            source="구단주",
            basis="구단 소식함",
        )
        state["wire"]["cards"].insert(0, card)
        state["logs"].insert(
            0,
            dict(
                id="log-owner-warn-" + date,
                date=date,
                type="system",
                message="구단주가 단장 신뢰도 하락(34/100)에 대해 반등을 요구했습니다.",
            ),
        )
        path.write_text(json.dumps(snap, ensure_ascii=False))
        page.reload()
        import_game(page, path, 1)
        check_private(loc("body"))
        expect(loc(".nw-top-story")).to_contain_text("단장 거취 재검토")
        click("#tab-inbox")
        click("#inbox-item-" + message["id"])
        detail = loc(".inbox-split")
        expect(detail).to_contain_text("경질 압박")
        expect(detail).to_contain_text("$45,123,456")
        check_private(detail)
        click("#btn-inbox-news")
        search = page.get_by_label("기사 검색")
        search.fill("34/100")
        expect(loc(".nw-card")).to_have_count(0)
        search.fill("단장 거취 재검토")
        expect(loc(".nw-card")).to_have_count(1)
        expect(loc("#nw-detail")).to_contain_text("$45,123,456")
        check_private(loc("#nw-detail"))
        updated = json.loads(export_game(page, Path(directory), "kept").read_bytes())[
            "state"
        ]
        # 원장의 최초 문구를 수정하면 과거 기록 대조가 불가능해진다.
        for records in (updated["inbox"], updated["wire"]["cards"]):
            assert any(v.get("body") == body for v in records)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "평가 공개 범위")
