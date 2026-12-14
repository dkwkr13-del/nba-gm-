"""산하팀 파견·콜업·이력·시즌 종료를 검증하고 개별 저장을 왕복한다."""

from pathlib import Path
import json
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes, regular_end


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    loc = page.locator
    click = page.click
    # 일반 소집 시나리오는 같은 경기 수열로 반복한다. 장기 부상으로
    # 3월 29일까지 채우지 못하는 경로는 verify_injured_assignment에서 별도 검사한다.
    page.add_init_script("""{
        let seed = 5521;
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    }""")
    page.goto(url)
    click("#select-team-bos")
    click("#tab-dev")
    desk = loc("#affiliate-desk")
    expect(desk).to_contain_text("파견 이력")
    expect(desk).to_contain_text("481회")
    veteran = (
        loc(".dev-gleague-row[data-contract=standard]")
        .filter(has_text="선수협회")
        .first
    )
    expect(veteran.locator("button[id^=btn-send-gl-]")).to_be_disabled()
    send = loc(
        ".dev-gleague-row[data-contract=standard] [id^=btn-send-gl-]:enabled"
    ).first
    pid = send.get_attribute("id").removeprefix("btn-send-gl-")
    send.click()
    expect(desk.locator(".ad-visit")).to_have_count(1)
    expect(desk.locator(".ad-visit")).to_contain_text("파견 중")
    page.locator(".tw-grid .tw-member").first.get_by_text(
        "G리그 배정", exact=True
    ).click()
    for _ in range(2):
        click("#tab-schedule")
        click("#btn-sim-30d")
        click("#tab-dev")
        expect(loc("#btn-recall-" + pid)).to_be_visible(timeout=60000)
    click("#btn-recall-" + pid)
    expect(desk).to_contain_text("소집")
    click("#btn-send-gl-" + pid)
    expect(desk.locator(".ad-visit")).to_have_count(3)
    expect(desk).to_contain_text("2명")
    click("#tab-schedule")
    click("#btn-sim-30d")
    click("#tab-dev")
    plan = desk.locator(f'.ad-plan[data-player="{pid}"]')
    plan.locator('[data-wait="5"]').click()
    expect(plan).to_contain_text("앞으로 5경기")
    plan.locator('[data-wait="0"]').click()
    expect(plan.locator('[data-wait="0"]')).to_have_count(0)
    plan.locator('[data-wait="2"]').click()
    expect(plan).to_contain_text("앞으로 2경기")
    with TemporaryDirectory() as scratch:
        path = export_game(page, samples or Path(scratch), "11-affiliate")
        raw = json.loads(path.read_text())["state"]
        t = next(t for t in raw["teams"] if t["id"] == "BOS")
        log = t["affiliateLog"]["entries"]
        person = next(p for p in t["players"] if p["id"] == pid)
        assert (
            len(log) == 3
            and sum(v["games"] for v in log if v["playerId"] == pid)
            == person["gLeagueStats"]["gp"]
            > 0
        )
        spelling = next(v for v in log if v["playerId"] == pid and not v.get("closed"))
        assert spelling["returnAt"] == spelling["games"] + 2
        if person.get("injury"):
            expect(plan).to_contain_text("부상 결장")
            expect(plan).to_contain_text(person["injury"]["injury"])
        page.reload()
        import_game(page, path, 2)
        click("#tab-dev")
        expect(desk.locator(".ad-visit")).to_have_count(3)
        expect(plan.locator('[data-wait="2"]')).to_have_attribute(
            "aria-pressed", "true"
        )
        desk.locator(".ad-visit details").first.locator("summary").click()
        check_sizes(page, desk, folder, "145-affiliate")
        page.select_option("#ad-club", "all")
        page.select_option("#ad-kind", "standard")
        expect(desk.locator(".ad-visit").first).to_be_visible()
        assert desk.locator(".ad-visit").count() > 2
        page.select_option("#ad-exit", "소집")
        assert all("소집" in t for t in desk.locator(".ad-visit").all_inner_texts())
        desk.locator(".ad-sources summary").click()
        check_sizes(page, desk, folder, "146-league")
        page.select_option("#ad-club", "BOS")
        page.select_option("#ad-kind", "twoWay")
        expect(desk.locator(".ad-visit")).to_have_count(0)
        page.select_option("#ad-exit", "active")
        expect(desk.locator(".ad-visit")).to_have_count(1)
        # 부상·휴식일에는 출전 수가 늘지 않는다. 한 주 경과와 두 경기 출전을 구분한다.
        for _ in range(12):
            click("#tab-schedule")
            click("#btn-sim-7d")
            click("#tab-dev")
            expect(desk).to_be_visible(timeout=60000)
            if loc("#btn-recall-" + pid).count() == 0:
                break
            expect(plan).to_contain_text("출전 후 소집")
        expect(loc("#btn-recall-" + pid)).to_have_count(0)
        after = json.loads(export_game(page, Path(scratch), "scheduled").read_text())[
            "state"
        ]
        team = next(t for t in after["teams"] if t["id"] == "BOS")
        entries = [v for v in team["affiliateLog"]["entries"] if v["playerId"] == pid]
        assert len(entries) == 2
        assert not entries[0].get("scheduled")
        assert (
            entries[1]["scheduled"]
            and entries[1]["reason"] == "소집"
            and entries[1]["games"] == spelling["returnAt"]
        )
        receipts = [
            e
            for e in after["inbox"]
            if e["id"].startswith("planned-return-") and e.get("targetPlayerId") == pid
        ]
        assert len(receipts) == 1 and receipts[0]["date"] == entries[1]["closed"]
        click("#tab-inbox")
        click("#inbox-item-" + receipts[0]["id"])
        expect(loc("body")).to_contain_text(receipts[0]["body"])
        click("#tab-dev")
    regular_end(page)
    click("#tab-dev")
    expect(desk).to_contain_text("일정 종료")
    expect(loc(".dev-gleague-row.assigned")).to_have_count(0)
    expect(loc("[id^=btn-send-gl-]:enabled")).to_have_count(0)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "G리그", samples=True)
