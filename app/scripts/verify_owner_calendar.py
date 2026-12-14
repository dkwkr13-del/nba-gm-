"""개인 단장의 재임 성적과 장기 진행 중 경질 시점, 직후 자동 저장의 접근 권한을 검사한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect

from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def boston(state):
    return next(t for t in state["teams"] if t["id"] == "BOS")


def standing_bos(g):
    return (
        not g.get("isPreseason")
        and g.get("countsForStandings", True)
        and "BOS" in (g["homeTeamId"], g["awayTeamId"])
    )


def run(page, url, folder, errors):
    page.set_default_timeout(90000)
    click, loc = page.click, page.locator
    page.goto(url)
    click("#gm-mode-career")
    page.fill("#gm-name", "한윤재")
    click("#select-team-bos")
    click("#tab-schedule")
    click("#btn-sim-30d")
    click("#tab-office")
    click("#tab-fo-career")
    click("#cr-coach")
    click("#cr-dismiss")
    click("#cr-confirm")
    expect(loc("#career-desk")).to_contain_text("후임")
    click("#tab-fo-owner")
    panel = loc(".fo-two-col > .panel").first
    expect(panel).to_contain_text("감독 대행 중")
    click("#tab-schedule")
    click("#btn-sim-30d")
    click("#btn-sim-30d")
    click("#tab-office")
    click("#tab-fo-owner")

    with TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        snap = json.loads(export_game(page, tmp, "original").read_bytes())
        s = snap["state"]
        t, j = boston(s), s["jobs"]
        p = j["posts"]["BOS"]
        w0, l0 = p["coachStart"]
        w, l = t["wins"], t["losses"]
        count = w + l
        assert 0 < w0 + l0 < count, (w0, l0, w, l)
        assert count == sum(standing_bos(g) and g["played"] for g in s["schedule"])
        next_check = min((count // 5 + 1) * 5, 82)
        expect(panel).to_contain_text(f"다음 성적 평가 · 정규시즌 {next_check}경기째")
        expect(panel).to_contain_text(f"단장 {w}승 {l}패 · 감독 {w - w0}승 {l - l0}패")
        check_sizes(page, panel, folder, "169-review")
        print(
            "실제 재임 성적", w, l, w - w0, l - l0, "다음 평가", next_check, flush=True
        )

        # 이후에는 임시 백업의 성적과 신임만 바꾼 경계 사례를 사용한다. 화면집과 체험용 저장에 넣지 않는다.
        assert 30 <= count < 60, count
        future = sorted(
            g["date"] for g in s["schedule"] if standing_bos(g) and not g["played"]
        )
        stop = future[next_check - count - 1]
        me = j["people"][j["user"]]
        t.update(wins=3, losses=count - 3, streak=-3)
        p.update(seenWins=3, seenLosses=count - 3, trust=32, streak=-3)
        me["terms"][-1].update(wins=3, losses=count - 3)
        s["frontOffice"]["gmTrust"] = 32
        snap["meta"]["teamRecord"] = f"3승 {count - 3}패"
        altered = tmp / "slump.json"
        altered.write_text(json.dumps(snap, ensure_ascii=False))
        page.reload()
        import_game(page, altered, 2)
        click("#tab-schedule")
        click("#btn-sim-reg-end")
        wait = loc("#career-waiting")
        expect(wait).to_be_visible(timeout=90000)
        expect(loc(".toast")).to_contain_text("단장직에서 해임", timeout=12000)
        expect(wait).to_contain_text(stop)
        expect(wait.locator(".cr-terms").first).to_contain_text("해임")
        expect(loc("#tab-roster")).to_have_count(0)
        expect(loc("#cr-coach")).to_have_count(0)
        # 자동 저장이 끝나는 것을 실제 슬롯에서 확인하고 다시 시작한다.
        click("#btn-open-save")
        expect(loc("#btn-load-slot-0")).to_be_enabled(timeout=90000)
        click("#btn-close-save-modal")
        page.reload()
        click("#btn-open-load-from-select")
        click("#btn-load-slot-0")
        expect(wait).to_contain_text(stop, timeout=90000)
        out = json.loads(export_game(page, tmp, "dismissed").read_bytes())["state"]
        ledger = out["jobs"]
        term = ledger["people"][ledger["user"]]["terms"][-1]
        assert stop == term["end"] == out["currentDate"] == ledger["through"]
        assert term["wins"] + term["losses"] == next_check
        assert all(g["played"] == (g["date"] <= stop) for g in out["schedule"])
        assert out["frontOffice"] is None and not out["inbox"]
        assert all(not c.get("scope") for c in out["wire"]["cards"])
        assert not out["playoffs"] and not out["currentAwards"]
        click("#cr-next7")
        expect(wait).not_to_contain_text("리그 진행 · " + stop)
        print(
            "임시 경질 시험",
            stop,
            term["wins"],
            term["losses"],
            "무직 진행",
            flush=True,
        )
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "구단주 일정")
