"""새 커리어에서 거래, 재정, 관계 화면을 직접 조작한다."""

from ui_check import verify
from playwright.sync_api import expect


def management(page, url, folder, errors):
    page.set_default_timeout(9500)
    click = page.click
    page.goto(url)
    click("#select-team-bos")

    def shot(selector, name):
        el = page.locator(selector).first
        el.wait_for()
        page.mouse.move(5, 5)
        page.locator(".toast").wait_for(state="hidden")
        if folder:
            el.screenshot(path=folder / (name + ".png"), style=".topbar{visibility:hidden!important}")
        for w in [320, 390, 768, 980, 1280]:
            page.set_viewport_size({"width": w, "height": 930})
            dims = el.evaluate(
                "(x)=>[x.clientWidth,x.scrollWidth,x.getBoundingClientRect().right,document.documentElement.scrollWidth]"
            )
            print(name, w, dims, flush=True)
            assert dims[1] <= dims[0] + 1 and dims[2] <= w + 1, (w, dims)
            if w == 390 and folder:
                el.screenshot(path=folder / (name + "-mobile.png"))
        page.set_viewport_size({"width": 1500, "height": 1130})

    click("#tab-trade")
    click("#subtab-trade-machine")
    click("#btn-trade-mode-4")
    for k, t in [("b", "CHI"), ("c", "DET"), ("d", "IND")]:
        page.locator("#select-trade-partner-" + k).select_option(t)
    page.locator('.pick-route-chip[title="BOS 원픽 · 2030 1R"] .dest-pill').first.click()
    page.locator('select[aria-label="2030년 보호"]').select_option("10")
    click(".pk-roll")
    page.locator('select[aria-label="2031년 보호"]').select_option("5")
    click("#pk-create")
    page.locator("#pk-year").select_option("2027")
    order = page.locator(".pk-recipient")
    expect(order).to_have_count(4)
    for i, t in enumerate(["CHI", "DET", "IND", "BOS"]):
        order.nth(i).select_option(t)
    page.locator(".pk-split select").first.select_option("5")
    expect(page.locator(".pk-split")).to_contain_text("BOS 보호")
    shot(".pk-design", "59-swap")
    click("#tab-picks")
    shot(".pk-ledger", "59-ledger")
    page.goto(url)
    click("#select-team-bkn")
    click("#tab-finance")
    click(".fn-chart button:nth-child(2)")
    click("#fn-options")
    expect(page.locator("#fn-options")).not_to_be_checked()
    click("#fn-options")
    shot("#fn-desk", "5b-salary")
    click("#fn-business")
    page.select_option("#fn-focus", "academy")
    page.select_option("#fn-tickets", "value")
    click("#fn-save-budget")
    shot("#fn-desk", "5b-budget")
    click("#fn-deal")
    page.locator("#fn-salary").fill("3000000")
    click("#fn-propose")
    expect(page.locator("#fn-counter")).to_be_visible()
    click("#fn-counter")
    shot("#fn-desk", "5b-talk")
    click("#fn-propose")
    click("#fn-sign")
    expect(page.locator("#fn-negotiation")).to_contain_text("서명 완료")
    click("#fn-cut summary")
    click("#fn-stretch")
    shot("#fn-desk", "5b-signed")
    click("#btn-open-save")
    click("#btn-save-slot-1")
    expect(page.locator(".toast")).to_contain_text("슬롯 1에 저장 완료")
    page.reload()
    click("#btn-open-load-from-select")
    click("#btn-load-slot-1")
    click("#tab-finance")
    click("#fn-business")
    expect(page.locator("#fn-focus")).to_have_value("academy")
    expect(page.locator("#fn-tickets")).to_have_value("value")
    click("#fn-rules")
    shot("#fn-desk", "5b-rules")
    assert not errors, errors


if __name__ == "__main__":
    verify(management, "management")
