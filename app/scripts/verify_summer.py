from ui_check import verify
from save_fixture import export_game, import_game
from playwright.sync_api import expect


def check_amounts(page, expected):
    """금액과 단위가 함께 읽히고 카드 밖으로 넘치지 않는지 확인한다."""
    amounts = page.locator("#sl-center .sl-metrics b").filter(has_text="$")
    expect(amounts).to_have_count(expected)
    height = page.viewport_size["height"]
    width = page.viewport_size["width"]
    for size in (320, 390, 520, 610, 768):
        page.set_viewport_size({"width": size, "height": height})
        split = amounts.evaluate_all(
            """items => items.filter(el => {
              const r = document.createRange();
              r.selectNodeContents(el);
              return r.getClientRects().length !== 1 || el.scrollWidth > el.clientWidth + 1
            }).map(el => el.textContent)"""
        )
        assert not split, (size, "금액 줄바꿈 또는 넘침", split)
    page.set_viewport_size({"width": width, "height": height})


def summer(page, url, folder, errors, samples=None):
    page.set_default_timeout(15000)
    click = page.click
    page.goto(url)
    click("#select-team-bos")
    click("#tab-schedule")
    click("#btn-sim-reg-end")
    click("#tab-standings", timeout=120000)
    btn = page.locator("#btn-sim-playoff-round")
    btn.wait_for(timeout=120000)
    for _ in range(8):
        if not btn.is_visible():
            break
        btn.click()
    click("#tab-draft")
    click("#btn-start-lottery")
    click("#btn-sim-rest-draft")
    click("#btn-bulk-confirm")
    center = page.locator("#sl-center")
    center.wait_for()

    def snap(name):
        if folder:
            page.mouse.move(5, 5)
            page.locator(".toast").wait_for(state="hidden")
            center.screenshot(path=folder / (name + ".png"))

    def mobile(name):
        for w in [320, 360, 390, 768, 980, 1120, 1280]:
            page.set_viewport_size({"width": w, "height": 900})
            sizes = center.evaluate(
                "(el)=>[el.clientWidth, el.scrollWidth, el.getBoundingClientRect().right, document.documentElement.scrollWidth]"
            )
            print(name, w, sizes, flush=True)
            assert sizes[1] <= sizes[0] + 1 and sizes[2] <= w + 1, (w, sizes)
            if w == 390:
                snap(name + "-mobile")
        page.set_viewport_size({"width": 1500, "height": 1130})

    def stage(name, slot):
        if not samples:
            return
        path = export_game(page, samples, name)
        page.reload()
        import_game(page, path, slot)
        click("#tab-draft")
        center.wait_for()

    stage("01-invitation", 2)
    for i in [1, 7, 12, 16]:
        page.locator(".sl-candidate").nth(i).click()
        if i < 9:
            page.locator(".sl-roles button").first.click()
        click("#sl-invite")
    click("#sl-next-6")
    snap("51-invite")
    mobile("51")
    click("#sl-auto-invites")
    check_amounts(page, 4)
    snap("52-options")
    for button in page.locator(".sl-options .sl-section:has(button)").all():
        button.locator("button").first.click()
    click("#sl-confirm-options")
    stage("02-before-tipoff", 3)
    snap("53-roster")
    click("#sl-coach")
    click("#btn-live-quarter")
    click("#sl-save-live")
    page.wait_for_timeout(500)
    page.reload()
    click("#btn-open-load-from-select")
    click("#btn-load-slot-0")
    page.wait_for_selector("#btn-live-finish")
    if folder:
        page.screenshot(path=folder / "54-live.png")
    click("#btn-live-finish")
    click("#btn-live-commit")
    for _ in range(2):
        click("#sl-sim-game")
    expect(center).to_contain_text("4 / 5차전")
    click("#btn-open-save")
    click("#btn-save-slot-1")
    expect(page.locator(".toast")).to_contain_text("슬롯 1에 저장 완료", timeout=60000)
    page.reload()
    click("#btn-open-load-from-select")
    click("#btn-load-slot-1")
    click("#tab-draft")
    expect(center).to_contain_text("4 / 5차전")
    snap("55-three")
    click("#sl-auto-all")
    expect(center).to_contain_text("48시간 남음")
    check_amounts(page, 1)
    stage("03-priority", 4)
    expect(center).to_contain_text("48시간 남음")
    snap("56-review")
    mobile("56")
    if page.locator("#sl-offer-twoWay").count() and page.locator("#sl-offer-twoWay").is_enabled():
        click("#sl-offer-twoWay")
    click("#sl-next-12")
    snap("57-deal")
    for _ in range(3):
        click("#sl-next-12")
    expect(center).to_contain_text("75경기 종료")
    click("#sl-open-market")
    page.wait_for_selector("#btn-fa-day-5")
    click("#fa-delegate-fill")
    click("#tab-draft")
    page.locator(".sl-record summary").first.click()
    expect(page.locator("#sl-archive")).to_contain_text("75경기 종료")
    snap_archive = page.locator("#sl-archive")
    if folder:
        snap_archive.screenshot(path=folder / "58-archive.png")
    assert not errors, errors


if __name__ == "__main__":
    verify(summer, "summer", samples=True)
