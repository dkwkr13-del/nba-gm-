"""Exercise the conversation, 8-game agreements, persistence, and results through the built UI."""

from playwright.sync_api import expect
from ui_check import verify


def relations(page, url, folder, errors):
    page.set_default_timeout(15000)
    click = page.click
    loc = page.locator
    page.goto(url)
    click("#select-team-bos")

    def room():
        click("#tab-locker", timeout=90000)
        click("#btn-lr-sub-people")
        expect(loc("#cr-room")).to_be_visible()

    def snap(name, selector="#cr-room"):
        el = loc(selector)
        page.mouse.move(3, 3)
        loc(".toast").wait_for(state="hidden")
        for w in [1500, 320, 390, 768, 980, 1280]:
            page.set_viewport_size({"width": w, "height": 1050})
            dims = el.evaluate(
                "(x)=>[x.clientWidth,x.scrollWidth,x.getBoundingClientRect().right,document.documentElement.scrollWidth]"
            )
            print(name, w, dims, flush=True)
            assert dims[1] <= dims[0] + 1 and dims[2] <= w + 1, (w, dims)
            if folder and w in (1500, 390):
                el.screenshot(
                    path=folder / (name + ("-mobile" if w == 390 else "") + ".png"),
                    style=".topbar{visibility:hidden!important}",
                )
        page.set_viewport_size({"width": 1500, "height": 1130})

    room()
    click("#cr-topic-0")
    expect(loc(".cr-chat blockquote")).to_contain_text("급여")
    loc("#cr-text").fill("왜요?")
    click("#cr-send")
    expect(loc(".cr-chat summary")).to_contain_text("이전 대화")
    click("#cr-listen")
    expect(loc("#cr-defend")).to_be_disabled()
    click("#cr-mediate")
    expect(loc("#cr-mediate")).to_be_disabled()
    click("#cr-kind-wins")
    click("#cr-commit")
    expect(loc("#cr-pact")).to_contain_text("진행 중")
    page.select_option("#cr-role", "player")
    loc("button[data-mentor=true]").first.click()
    click("#cr-kind-mentor")
    page.select_option("#cr-focus", "defense")
    click("#cr-topic-0")
    snap("61-room")
    click("#cr-commit")
    expect(loc("#cr-pact")).to_contain_text("수비")
    page.select_option("#cr-role", "staff")
    loc("[data-role=staff]").filter(has_text="의료").first.click()
    click("#cr-commit")
    click("#cr-tab-promise")
    expect(loc("[data-status=open]")).to_have_count(3)
    click("#btn-open-save")
    click("#btn-save-slot-1")
    expect(loc(".toast")).to_contain_text("슬롯 1에 저장 완료")
    page.reload()
    click("#btn-open-load-from-select")
    click("#btn-load-slot-1")
    room()
    expect(loc("#cr-mediate")).to_be_disabled()
    click("#cr-tab-promise")
    expect(loc("[data-status=open]")).to_have_count(3)
    snap("62-promises")
    click("#tab-schedule")
    click("#btn-sim-reg-end")
    loc("#btn-sim-playoff-round").wait_for(timeout=90000)
    room()
    click("#cr-tab-promise")
    expect(loc("[data-status=open]")).to_have_count(0)
    expect(loc("#cr-ledger article")).to_have_count(3)
    expect(loc("#cr-ledger")).to_contain_text("8 / 8경기")
    snap("63-results")
    click("#cr-tab-links")
    expect(loc("#cr-log")).to_contain_text("공동 훈련")
    snap("64-history")
    assert not errors, errors


if __name__ == "__main__":
    verify(relations, "relations")
