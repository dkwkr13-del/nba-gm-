"""편입한 대학 선수의 참가 철회, 뉴스, 전년 평가, 재도전을 한 저장에서 이어 본다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect

from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes, regular_end


def run(page, url, folder, errors, samples):
    page.set_default_timeout(90000)
    loc = page.locator
    click = page.click
    if not samples:
        raise ValueError(
            "체험 저장 또는 verify_world.py의 08-world.json 폴더가 필요합니다."
        )
    path = samples / "08-world.json"
    original = path.read_bytes()
    source = json.loads(original)["state"]
    world = source["scouting"]["world"]
    assert source["currentDate"] == "2028-04-11"
    assert source["userTeamId"] == "BOS"
    page.add_init_script("""{
        let seed = 3711;
        Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    }""")
    page.goto(url)

    def playoffs():
        click("#tab-standings")
        loc("#btn-sim-playoff-round").wait_for()
        for _ in range(10):
            if not loc("#btn-sim-playoff-round").is_visible():
                break
            click("#btn-sim-playoff-round")
        click("#tab-draft")
        expect(loc("#btn-start-lottery")).to_be_visible()

    def find():
        click("#tab-draft")
        click("#dr-tab-world")
        page.get_by_label("선수 소속 포지션 검색").fill(name)
        person = loc(f'.pw-person[data-id="{pid}"]')
        expect(person).to_have_count(1)
        person.click()
        expect(detail.locator("h3").first).to_have_text(name)
        expect(detail).not_to_contain_text("실제 잠재력")

    detail = loc("#pw-detail")
    with TemporaryDirectory() as tmp:
        d = Path(tmp)
        # 임시 슬롯에서 실제로 철회한 선수를 고른다. 그 뒤 원본을 불러와 철회 전에 관찰한다.
        # 다른 저장에서는 후보 ID와 편입자 수가 달라진다.
        import_game(page, path, 1)
        playoffs()
        observed = json.loads(export_game(page, d, "observed").read_text())["state"]
        moves = observed["scouting"]["world"]["events"]
        candidates = {e["id"] for e in moves if e["kind"] == "철회"}
        assert candidates
        transfers = {e["id"] for e in moves if e["kind"] == "편입"}
        pid = min(
            candidates,
            key=lambda key: (
                key not in transfers,
                key in world["watch"],
                observed["scouting"]["reports"][key]["marketRank"],
                key,
            ),
        )
        a = world["members"][pid]
        name = a["player"]["name"]
        assert a["stage"] == "declared"
        print(
            name,
            pid,
            "철회",
            len(candidates),
            "그중 편입",
            len(candidates & transfers),
            flush=True,
        )

        page.reload()
        import_game(page, path, 2)
        find()
        if pid in transfers:
            expect(detail).to_contain_text("편입")
        expect(detail).to_contain_text("참가 선언")
        if pid not in world["watch"]:
            click("#pw-watch")
        expect(loc("#pw-watch")).to_have_attribute("aria-pressed", "true")
        click("#pw-assign")
        expect(detail).to_contain_text("파견 중")
        click("#pw-board")
        if pid not in source["scouting"]["bigBoardIds"]:
            click("#btn-dossier-star")
        expect(loc("#btn-dossier-star")).to_have_attribute("aria-pressed", "true")
        playoffs()
        find()
        expect(detail).to_contain_text("철회")
        expect(loc("#pw-board")).to_have_count(0)
        expect(loc("#pw-watch")).to_have_attribute("aria-pressed", "true")
        expect(detail.locator(".pw-observed")).to_have_count(1)
        archived = detail.locator(".pw-observed").inner_text()
        check_sizes(page, detail, folder, "178-withdrawal")
        click("#tab-news")
        page.get_by_label("기사 검색").fill(name)
        cards = loc(".nw-card").filter(has_text="철회").filter(has_text=name)
        expect(cards).to_have_count(1)
        cards.first.click()
        click("#tab-draft")
        click("#btn-start-lottery")
        draft = export_game(page, d, "withdrawn")
        withdrawn = json.loads(draft.read_text())["state"]
        scout = withdrawn["scouting"]
        assert pid in scout["world"]["watch"] and pid not in scout["bigBoardIds"]
        assert not any(
            p["id"] == pid for p in withdrawn["offseason"]["availableProspects"]
        )
        [note] = [
            c for c in withdrawn["wire"]["cards"] if c["id"] == f"move/2028/철회/{pid}"
        ]
        assert note["subject"] == pid and note["date"] == "2028-05-27"
        page.reload()
        import_game(page, draft, 3)
        click("#tab-draft")
        click("#btn-sim-rest-draft")
        click("#btn-bulk-confirm")
        click("#btn-start-next-season")
        if loc("#btn-release-expired-rights").count():
            click("#btn-release-expired-rights")
        page.wait_for_selector("#tab-home.active")
        click("#tab-schedule")
        click("#btn-sim-30d")
        find()
        expect(detail).to_contain_text("재도전")
        expect(detail).to_contain_text("철회")
        expect(loc("#pw-watch")).to_have_attribute("aria-pressed", "true")
        click("#pw-assign")
        click("#btn-next-scout-event")
        expect(detail.locator(".pw-observed")).to_have_count(2)
        regular_end(page)
        playoffs()
        find()
        expect(detail).to_contain_text("참가 확정")
        expect(loc("#pw-board")).to_be_visible()
        expect(detail.locator(".pw-observed")).to_have_count(2)
        assert detail.locator(".pw-observed").first.inner_text() == archived
        check_sizes(page, detail, folder, "179-return-prospect")
        click("#btn-start-lottery")
        returned = json.loads(export_game(page, d, "returned").read_text())["state"]
        sc = returned["scouting"]
        w = sc["world"]
        assert pid in w["watch"] and w["members"][pid]["returned"]
        assert w["members"][pid]["stage"] == "confirmed"
        assert [r["year"] for r in w["history"][pid]["years"]] == [2027, 2028]
        assert (
            sum(p["id"] == pid for p in returned["offseason"]["availableProspects"])
            == 1
        )
        print(
            note["headline"],
            note["date"],
            "다음 참가",
            returned["currentDate"],
            "명단 1명",
            flush=True,
        )
    assert not errors and path.read_bytes() == original


if __name__ == "__main__":
    verify(run, "철회와 재도전", samples=True)
