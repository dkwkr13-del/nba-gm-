"""한 차례 떠난 구단의 재영입 제안과 첫 고용주·이전 임기를 비교한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(90000)
    loc = page.locator
    click = page.click
    path = samples / "10-return.json"
    s = json.loads(path.read_bytes())["state"]
    j = s["jobs"]
    me = j["people"][j["user"]]
    past = [t["club"] for t in me["terms"]]
    assert len(past) >= 2 and len(set(past)) == len(past) and past[0] == "BOS"
    offers = {d["team"]: d for d in j["offers"]}
    assert len(offers) >= 2 and "BOS" in offers and not me["club"]
    other = next(k for k in offers if k not in past)
    page.goto(url)
    import_game(page, path, 2, "#career-waiting")
    click("#cr-jobs")
    expect(loc(".cr-gm-deal")).to_have_count(len(offers))
    compare = loc("#cr-compare")
    offer = loc('.cr-gm-deal[data-club="BOS"]')
    offer.locator(".cr-examine").click()
    loc("#cr-reference").select_option(other)
    expect(compare.locator("thead th").first).to_have_attribute("data-club", "BOS")
    expect(compare.locator("thead th").last).to_have_attribute("data-club", other)
    expect(compare).to_contain_text("최근 성적")
    expect(compare).to_contain_text(me["terms"][0]["reason"])
    expect(compare).to_contain_text(me["terms"][0]["end"])
    for i, team in enumerate(("BOS", other)):
        col = compare.locator(".cr-job-record").nth(i)
        for year in s["seasonHistory"]:
            record = next(t for t in year["league"]["teams"] if t["id"] == team)
            expect(col).to_contain_text(f"{record['wins']}승")
            if year["championId"] == team:
                expect(col).to_contain_text("우승")
        expect(col.locator("time")).to_have_count(3)
    check_sizes(page, compare, folder, "144-return")
    with TemporaryDirectory() as tmp:
        for i, team in enumerate(("BOS", other)):
            if i:
                page.reload()
                import_game(page, path, 3, "#career-waiting")
                click("#cr-jobs")
            loc('.cr-gm-deal[data-club="' + team + '"] .cr-accept').click()
            if loc("#cr-confirm").is_visible():
                click("#cr-confirm")
            expect(loc("#tab-roster")).to_be_visible()
            click("#tab-office")
            click("#tab-fo-career")
            node = loc("#career-desk")
            expect(node).to_contain_text(me["name"])
            expect(node.locator(".cr-term")).to_have_count(3)
            data = export_game(page, Path(tmp), "return-" + team, team)
            saved = json.loads(data.read_bytes())["state"]
            jobs = saved["jobs"]
            person = jobs["people"][j["user"]]
            assert person["club"] == team and not jobs["offers"]
            assert person["terms"][:-1] == me["terms"]
            last = person["terms"][-1]
            assert (last["wins"], last["losses"], last["titles"]) == (0, 0, 0)
            assert (
                last["salary"] == offers[team]["salary"]
                and last["years"] == offers[team]["years"]
            )
            assert (
                len(
                    [
                        v
                        for v in jobs["people"].values()
                        if v["club"] == team and v["role"] == "gm"
                    ]
                )
                == 1
            )
            assert all(
                not c.get("scope") or c["scope"] == team for c in saved["wire"]["cards"]
            )
            assert (
                jobs["history"]["owner/BOS"]["notes"][-1]
                == j["history"]["owner/BOS"]["notes"][-1]
            )
            print(
                team,
                person["name"],
                "이전 재임 기록 유지, 연봉",
                last["salary"],
                "기간",
                last["years"],
            )
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "return", samples=True)
