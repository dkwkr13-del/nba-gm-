"""단일 HTML에서 로테이션 지시, 저장, G리그 기록, 실제 경기 출전을 확인한다."""

from ui_check import verify
from playwright.sync_api import expect


def minutes(page, url, folder, errors):
    page.set_default_timeout(20000)
    click, loc = page.click, page.locator
    page.goto(url)
    click("#select-team-bos")
    click("#tab-tactics")

    def snap(name, selector="#minutes"):
        root = loc(selector)
        loc(".toast").wait_for(state="hidden")
        page.mouse.move(2, 2)
        for w in [1500, 320, 390, 768, 980, 1280]:
            page.set_viewport_size({"width": w, "height": 1120})
            dims = root.evaluate(
                "(n)=>[n.clientWidth,n.scrollWidth,n.getBoundingClientRect().right,document.documentElement.scrollWidth]"
            )
            print(name, w, dims, flush=True)
            assert dims[1] <= dims[0] + 1 and dims[2] <= w + 1 and dims[3] <= w + 1, (
                w,
                dims,
            )
            if folder and w in (390, 1500):
                root.screenshot(
                    path=folder / (name + ("-mobile" if w == 390 else "") + ".png"),
                    style=".topbar{visibility:hidden!important}",
                )
        page.set_viewport_size({"width": 1500, "height": 1120})

    expect(loc("#minutes .mp-total b")).to_have_text("240")
    for option in ("motion", "press", "fast"):
        click("#tc-" + option)
        expect(loc("#tc-" + option)).to_have_attribute("aria-pressed", "true")
    snap("78-tactics", "#team-tactics")
    loc(".mp-assign").first.click()
    first = loc(".mp-entry input").first
    first.focus()
    page.keyboard.press("End")
    page.keyboard.press("ArrowLeft")
    expect(first).to_have_value("39")
    loc("#mp-add").select_option(index=loc("#mp-add option").count() - 1)
    expect(loc(".mp-entry")).to_have_count(2)
    expect(loc(".mp-person[data-fixed=true]")).to_have_count(2)
    expect(loc(".mp-entry").last).to_contain_text("TW")
    expect(loc("#minutes .mp-total b")).to_have_text("240")
    click("#mp-apply")
    expect(loc("#mp-apply")).to_have_text("저장 완료")
    click("#btn-open-save")
    click("#btn-save-slot-1")
    expect(loc(".toast")).to_contain_text("슬롯 1에 저장 완료")
    page.reload()
    click("#btn-open-load-from-select")
    click("#btn-load-slot-1")
    click("#tab-tactics")
    expect(loc(".mp-entry")).to_have_count(2)
    for option in ("motion", "press", "fast"):
        expect(loc("#tc-" + option)).to_have_attribute("aria-pressed", "true")
    expect(first).to_have_value("39")
    twname = loc(".mp-entry strong").last.inner_text().split(" · ")[0]
    click("#tab-dev")
    expect(loc(".tw-grid .tw-member")).to_have_count(3)
    for row in loc(".tw-grid .tw-member").all():
        if twname not in row.inner_text():
            row.get_by_text("G리그 배정", exact=True).click()
            expect(row).to_contain_text("G리그 파견 중")
    expect(loc(".tw-grid .tw-member").filter(has_text="G리그 파견 중")).to_have_count(2)
    click("#tab-schedule")
    click("#btn-sim-30d")
    click("#tab-tactics")
    expect(loc(".mp-total b")).to_have_text("240")
    expect(loc(".mp-entry").last).to_contain_text("경기 · 평균")
    snap("76-minutes")
    click("#mp-reset")
    expect(loc(".mp-players h3")).to_contain_text("코치 위임")
    click("#mp-apply")
    expect(loc(".mp-entry")).to_have_count(0)
    for _ in range(14):
        if loc(".mp-person").count() == 11:
            break
        click("#tab-schedule")
        click("#btn-sim-next-game")
        click("#btn-close-boxscore")
        click("#tab-tactics")
    expect(loc(".mp-person")).to_have_count(11)
    expect(loc(".mp-players h3")).to_contain_text("11명")
    expect(loc("#mp-depth")).to_contain_text("11번째")
    expect(loc(".mp-total b")).to_have_text("240")
    snap("142-bench")
    last_available = loc(".mp-person .player-link").last.inner_text()
    loc(".mp-assign").last.click()
    expect(loc(".mp-players h3")).to_contain_text("개인 지시")
    expect(loc(".mp-person")).to_have_count(10)
    expect(loc(".mp-entry")).to_contain_text(last_available)
    expect(loc(".mp-total b")).to_have_text("240")
    loc(".mp-delete").click()
    expect(loc(".mp-person")).to_have_count(11)
    click("#tab-dev")
    expect(loc(".tw-last").first).to_be_visible()
    loc(".tw-last summary").first.click()
    loc(".toast").wait_for(state="hidden")
    if folder:
        loc("#tw-season").screenshot(
            path=folder / "77-affiliate.png",
            style=".topbar{visibility:hidden!important}",
        )
    assert not errors, errors


if __name__ == "__main__":
    verify(minutes, "minutes")
