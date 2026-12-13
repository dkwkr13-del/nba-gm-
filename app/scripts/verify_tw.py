"""개막 명단 정리, G리그 복귀, 투웨이 전환·재충원과 저장을 단일 HTML에서 검증한다."""

from playwright.sync_api import expect
from ui_check import verify


def exercise(page, url, folder, errors):
    page.set_default_timeout(15000)
    loc, click = page.locator, page.click
    page.goto(url)

    def snapshot(selector, name):
        el = loc(selector)
        page.mouse.move(1, 1)
        loc(".toast").wait_for(state="hidden")
        for width in [1500, 320, 390, 768, 980, 1280]:
            page.set_viewport_size({"width": width, "height": 1120})
            dims = el.evaluate(
                "(n)=>[n.clientWidth,n.scrollWidth,n.getBoundingClientRect().right,document.documentElement.scrollWidth]"
            )
            print(name, width, dims, flush=True)
            assert dims[1] <= dims[0] + 1 and dims[2] <= width + 1, (width, dims)
            if width in (390, 1500) and folder:
                el.screenshot(
                    path=folder / (name + ("-mobile" if width == 390 else "") + ".png"),
                    style=".topbar{visibility:hidden!important}",
                )
        page.set_viewport_size({"width": 1500, "height": 1120})

    expect(loc("#start-reviewed")).to_have_attribute("aria-pressed","true")
    click("#start-camp")
    click("#select-team-lac")
    expect(loc("#opener")).to_contain_text("16명")
    loc(".oc-asset").nth(1).click()
    choice = loc(".oc-asset").nth(1).locator("strong").inner_text()
    expect(loc("#opener section")).to_contain_text(choice)
    snapshot("#opener", "75-camp")
    page.keyboard.press("Escape")
    expect(loc("#opener")).to_have_count(0)
    click("#select-team-ind")
    expect(loc("#opener")).to_contain_text("13명")
    loc(".oc-asset").nth(2).click()
    choice = loc(".oc-asset").nth(2).locator("strong").inner_text()
    click("#oc-apply")
    click("#tab-dev")
    expect(loc(".tw-done")).to_contain_text(choice)
    expect(loc("#tw-season")).to_contain_text("정규 14 / 15명")
    page.reload()
    click("#select-team-bos")
    click("#tab-dev")
    row = loc(".tw-grid .tw-member").first
    name = row.locator(".player-link").inner_text()
    row.get_by_text("G리그 배정", exact=True).click()
    expect(row).to_contain_text("G리그 파견 중")
    row.get_by_text("콜업", exact=True).click()
    expect(row).to_contain_text("NBA 동행")
    row.locator(".tw-select").click()
    loc("#tw-review").get_by_text("잔여 + 다음 시즌", exact=True).click()
    expect(loc("#tw-confirm")).to_contain_text("2년")
    snapshot("#tw-season", "74-tw")
    click("#tw-confirm")
    expect(loc("#tw-season")).to_contain_text("정규 15 / 15명")
    expect(loc(".tw-done")).to_contain_text(name)
    expect(loc(".tw-select").first).to_be_disabled()
    loc("#tw-recruit select").select_option(index=1)
    recruit = loc("#tw-recruit option:checked").inner_text().split(" · ")[0]
    click("#tw-fill")
    expect(loc(".tw-grid")).to_contain_text(recruit)
    expect(loc("#tw-recruit")).to_have_count(0)
    click("#btn-open-save")
    click("#btn-save-slot-1")
    expect(loc(".toast")).to_contain_text("슬롯 1에 저장 완료")
    page.reload()
    click("#btn-open-load-from-select")
    click("#btn-load-slot-1")
    click("#tab-dev")
    expect(loc(".tw-done")).to_contain_text(name)
    expect(loc(".tw-grid")).to_contain_text(recruit)
    expect(loc(".tw-grid .tw-member")).to_have_count(3)
    assert not errors, errors


if __name__ == "__main__":
    verify(exercise, "tw")
