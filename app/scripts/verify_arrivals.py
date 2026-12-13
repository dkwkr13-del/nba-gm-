"""공석만큼 해외 잔류 선수의 예약 순서를 반영하고, 선택 내용이 재접속 후에도 남는지 검증한다."""

from tempfile import TemporaryDirectory
from pathlib import Path
import json
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(90000)
    loc = page.locator
    click = page.click
    page.goto(url)
    original = samples / "08-arrivals.json"
    import_game(page, original, 2)
    click("#tab-draft")
    panel = loc("#sl-arrivals")
    expect(panel).to_be_visible(timeout=12000)
    expect(loc(".sl-call")).to_have_count(3)
    expect(panel).to_contain_text("베오그라드 BC")
    expect(panel).to_contain_text("25경기")
    ids = loc(".sl-call").evaluate_all("elements=>elements.map(e=>e.dataset.right)")

    def pick(i):
        click('[data-right="' + ids[i] + '"] button')

    for i in [0, 1, 0, 2, 0]:
        pick(i)
    order = [ids[1], ids[2], ids[0]]
    for i, key in enumerate(order, 1):
        expect(loc('[data-right="' + key + '"] button')).to_contain_text(
            str(i) + "순위"
        )
    with TemporaryDirectory() as tmp:
        booked = export_game(page, Path(tmp), "choice", "OKC")
        page.reload()
        import_game(page, booked, 3)
        click("#tab-draft")
        expect(panel).to_contain_text("예약 3명")
        due = loc(".sl-options .sl-section:has(button)")
        assert due.count() >= 1
        for button in due.all():
            button.locator("button").first.click()
        first = loc(".sl-arrival-budget strong").inner_text()
        due.first.locator("button").last.click()
        second = loc(".sl-arrival-budget strong").inner_text()
        assert first != second, (first, second)
        due.first.locator("button").first.click()
        check_sizes(page, loc("#sl-center"), folder, "88-arrivals")
        click("#sl-confirm-options")
        receipts = loc("#sl-arrival-results")
        expect(receipts).to_contain_text("정규 계약 체결")
        expect(loc("#sl-coach")).to_be_visible()
        expect(panel).to_have_count(0)
        expect(loc(".dr-bring")).to_have_count(0)
        steps = receipts.locator("[data-arrived]").evaluate_all(
            "elements=>elements.map(e=>[e.dataset.arrived,e.dataset.status])"
        )
        assert [v[0] for v in steps] == order
        n = sum(1 for _, k in steps if k == "signed")
        assert n >= 2 and [v[1] for v in steps] == ["signed"] * n + ["full"] * (3 - n)
        path = export_game(page, Path(tmp), "confirmed", "OKC")
        data = json.loads(path.read_bytes())["state"]
        mine = next(t for t in data["teams"] if t["id"] == "OKC")
        players = [p for p in mine["players"] if not p["isTwoWay"]]
        assert (
            len(players) <= 15
            and sum(p["salary"] for p in players) + mine["deadCap"] == mine["payroll"]
        )
        for k in order[:n]:
            lines = [
                p for p in players if p.get("rookieMeta", {}).get("prospectId") == k
            ]
            assert len(lines) == 1 and lines[0]["rookieMeta"]["entryYear"] == 2028
            assert lines[0]["rookieMeta"]["draftYear"] == 2027
            assert lines[0]["contractEndYear"] == 2032
            assert not any(v["prospect"]["id"] == k for v in mine["draftRights"])
        stats = data["seasonHistory"][0]["growth"]
        assert stats and all(
            p["age"] <= 25 and p["after"] - p["before"] >= 2 for p in stats
        )
        assert len(stats) == len({p["id"] for p in stats})
        my_id = data["jobs"]["user"]
        approved = [p for p in stats if p["gm"] == my_id]
        assert sum(
            t["developed"] for t in data["jobs"]["people"][my_id]["terms"]
        ) == sum(
            p["gm"] == my_id for y in data["seasonHistory"] for p in y.get("growth", [])
        )
        page.reload()
        import_game(page, path, 4)
        click("#tab-office")
        click("#tab-fo-career")
        growth = loc("#cr-youth")
        expect(growth).to_contain_text("선수별 성장 기록")
        expect(growth).to_contain_text(f"{len(stats)//30 + 1}명부터")
        growth.locator("summary").click()
        expect(loc(".cr-youth-row")).to_have_count(len(approved))
        page.select_option("#cr-youth-who", "league")
        expect(loc(".cr-youth-row")).to_have_count(len(stats))
        first_row = loc(".cr-youth-row").first
        assert first_row.get_attribute("data-player") in {p["id"] for p in stats}
        check_sizes(page, growth, folder, "105-growth")
        print("성장 실적", len(approved), "건, 리그", len(stats), "건")
        print("예약", first, second, "처리", steps, "합계", len(players), "명")
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "arrivals", samples=True)
