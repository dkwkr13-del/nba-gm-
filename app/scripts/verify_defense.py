"""두 차전의 실제 공격권에서 수동과 자동 집중 수비를 번갈아 적용한다."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import regular_end


def run(page, url, folder, errors, samples):
    page.set_default_timeout(65000)
    page.add_init_script(
        """let state=137; Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}"""
    )
    page.goto(url)
    click = page.click
    click("#select-team-okc")
    regular_end(page)
    for _ in range(2):
        click("#btn-sim-playoff-round")
    play = page.locator(".po-series.po-mine .po-live")
    expect(play).to_have_count(1)
    play.click()
    expect(page.locator("#po-matchups")).to_have_count(1)
    select = page.locator("#po-deny")
    expect(select).to_have_value("auto")
    expect(page.locator("#po-matchups")).to_contain_text("표본 없음")
    select.select_option(index=2)
    who = select.input_value()
    auto = page.locator("#live-auto-foul")
    expect(auto).to_be_checked()
    auto.uncheck()
    expect(auto).not_to_be_checked()
    expect(page.locator("#live-fouls")).to_contain_text("일반 반칙 4회")
    click("#btn-live-foul-intentional_foul")
    for _ in range(8):
        click("#btn-live-step")
        if page.locator("#btn-live-foul-normal.btn-primary").count():
            break
    expect(page.locator("#btn-live-foul-normal")).to_have_class(
        re.compile(r"btn-primary")
    )
    expect(page.locator("#live-resume-clock")).to_contain_text("사이드라인")
    expect(page.locator("#live-fouls")).to_contain_text("우리 팀 파울 1")
    expect(page.locator(".live-pbp-item").first).to_contain_text("고의 파울")
    auto.check()
    node = page.locator(".live-modal-card")
    for width in (320, 390, 768, 1024, 1500):
        page.set_viewport_size(
            {"width": width, "height": 1130 if width >= 1000 else 820}
        )
        page.locator("#live-fouls").scroll_into_view_if_needed()
        for locator in (node, page.locator("#live-fouls")):
            assert locator.evaluate("(e)=>e.scrollWidth<=e.clientWidth+2"), (
                width,
                locator,
                "팀 파울 표시 넘침",
            )
        expect(page.locator("#live-fouls")).to_be_in_viewport()
        if folder and width == 1500:
            node.screenshot(path=folder / "120-foul.png")
        if folder and width == 390:
            page.screenshot(path=folder / "120-foul-mobile.png")
    click("#btn-live-quarter")
    click("#btn-live-finish")
    click("#btn-live-commit")
    click("#btn-close-boxscore")
    expect(page.locator(".po-mine")).to_contain_text("집중 수비")
    with TemporaryDirectory() as tmp:
        save = export_game(page, samples or Path(tmp), "11-defense", "OKC")
        value = json.loads(save.read_bytes())["state"]
        series = next(
            s
            for s in value["playoffs"]["series"]
            if s["round"] == 1 and "OKC" in [s["highSeedId"], s["lowSeedId"]]
        )
        plan = series["games"][0]["seriesPlan"]["clubs"]["OKC"]
        assert plan["override"] == who and plan["pressures"] > 0
        page.reload()
        import_game(page, save, 3)
        click("#tab-standings")
        play.click()
        expect(page.locator("#po-matchups")).to_contain_text("1경기")
        expect(select).to_have_value("auto")
        select.select_option(index=2)
        click("#btn-live-quarter")
        node = page.locator(".live-modal-card")
        for width in (320, 390, 768, 1024, 1500):
            page.set_viewport_size(
                {"width": width, "height": 1000 if width >= 1000 else 820}
            )
            select.scroll_into_view_if_needed()
            for locator in (node, page.locator("#po-matchups")):
                assert locator.evaluate("(e)=>e.scrollWidth<=e.clientWidth+2"), (
                    width,
                    locator,
                    "요소 넘침",
                )
            assert select.bounding_box()["width"] > 135
            if folder and width == 1500:
                node.screenshot(path=folder / "117-defense.png")
            if folder and width == 390:
                page.screenshot(path=folder / "117-defense-mobile.png")
        select.select_option("off")
        expect(select).to_have_value("off")
        select.select_option("auto")
        click("#btn-live-finish")
        click("#btn-live-commit")
        expect(play).to_contain_text("3차전")
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "defense", samples=True)
