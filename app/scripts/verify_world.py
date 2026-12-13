"""기존 달력으로 유망주 두 시즌을 진행하고 스카우트, 경기와 이력을 확인한다."""

from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify


def regular_end(page):
    page.click("#tab-schedule")
    page.click("#btn-sim-reg-end")
    page.click("#tab-standings")
    page.wait_for_selector("#btn-sim-playoff-round")


def delegate_to_camp(page):
    for _ in range(8):
        advance = page.locator("#btn-sim-playoff-round")
        if not advance.is_visible():
            break
        advance.click()
    page.click("#tab-draft")
    page.click("#btn-start-lottery")
    page.click("#btn-sim-rest-draft")
    page.click("#btn-bulk-confirm")
    page.click("#btn-start-next-season")
    if page.locator("#btn-release-expired-rights").count():
        page.click("#btn-release-expired-rights")
    page.wait_for_selector("#tab-home.active")


def check_sizes(page, node, capture, shot):
    page.locator(".toast").wait_for(state="hidden")
    for width in (320, 390, 768, 1024, 1500):
        page.set_viewport_size({"width": width, "height": 1110})
        node.scroll_into_view_if_needed()
        assert page.locator("body").evaluate("(e)=>e.scrollWidth<=innerWidth+2"), (
            width,
            shot,
            "전체",
        )
        assert node.evaluate("(e)=>e.scrollWidth<=e.clientWidth+2"), (
            width,
            shot,
            "카드",
        )
        if capture and width in (390, 1500):
            # 고정 메뉴가 화면 제목을 가리지 않게 캡처할 때만 세로 여백을 확보한다.
            height = int(node.bounding_box()["height"]) + 300
            if height > 1110:
                page.set_viewport_size({"width": width, "height": min(9000, height)})
            node.evaluate(
                "(e) => e.scrollIntoView({block:'center',behavior:'instant'})"
            )
            node.screenshot(
                path=capture / (shot + ("-mobile" if width == 390 else "") + ".png")
            )
    page.set_viewport_size({"width": 1500, "height": 1110})


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    click = page.click
    page.goto(url)
    click("#select-team-bos")
    click("#tab-schedule")
    click("#btn-sim-30d")

    def world():
        click("#tab-draft")
        page.locator("#dr-tab-board").wait_for()
        assert page.locator("#dr-tab-world").count() == 1, "독립 리그 메뉴가 필요합니다"
        click("#dr-tab-world")

    world()
    node = page.locator("#prospect-world")
    expect(node).to_contain_text("가상")
    page.select_option("#pw-year", "2028")
    people = page.locator(".pw-person")
    expect(people).to_have_count(140)
    first = people.first
    ident = first.get_attribute("data-id")
    first.click()
    file = page.locator("#pw-detail")
    expect(file).to_contain_text("관찰 전")
    assert all(
        key not in file.inner_text() for key in ["OVR", "실제 잠재력", "종합 능력"]
    )
    click("#pw-watch")
    click("#pw-assign")
    click("#btn-next-scout-event")
    expect(file).to_contain_text("현장 ")
    with TemporaryDirectory() as tmp:
        path = export_game(page, Path(tmp), "watch")
        page.reload()
        import_game(page, path, 2)
        world()
        click("#pw-watched")
        expect(people).to_have_count(1)
        assert people.first.get_attribute("data-id") == ident
        expect(file).to_contain_text("현장 ")
    regular_end(page)
    world()
    click("#pw-leagues")
    page.select_option("#pw-region", "ncaa")
    expect(page.locator(".pw-standing")).to_have_count(16)
    expect(node).to_contain_text("우승")
    expect(page.locator("#pw-box")).to_contain_text("야투")
    check_sizes(page, node, folder, "83-college")
    click("#tab-standings")
    delegate_to_camp(page)
    click("#tab-schedule")
    click("#btn-sim-30d")
    world()
    click("#pw-watched")
    expect(file).to_contain_text("2027")
    expect(file).to_contain_text("출전")
    click("#pw-assign")
    click("#btn-next-scout-event")
    expect(file.locator(".pw-observed")).to_have_count(2)
    regular_end(page)
    world()
    click("#pw-watched")
    expect(file.locator(".pw-observed")).to_have_count(2)
    assert people.first.get_attribute("data-id") == ident
    expect(file).to_contain_text("참가 선언")
    click("#pw-board")
    expect(page.locator("#dr-tab-board")).to_have_attribute("aria-pressed", "true")
    click("#dr-tab-world")
    click("#pw-watched")
    click("#pw-watched")
    check_sizes(page, node, folder, "84-tracking")
    click("#pw-events")
    expect(node).to_contain_text("편입")
    check_sizes(page, node, folder, "85-transfers")
    if samples:
        export_game(page, samples, "08-world")
    click("#pw-leagues")
    page.select_option("#pw-season", "2027")
    expect(node).to_contain_text("우승")
    click("#pw-people")
    page.select_option("#pw-year", "archive")
    page.select_option("#pw-pro-filter", "standard")
    page.select_option("select[aria-label='선수 정렬']", "nba")
    people.first.click()
    pro = page.locator("#pw-pro")
    expect(pro).to_contain_text("NBA 통산")
    expect(pro).to_contain_text("2027–28")
    expect(pro).to_contain_text("평균 시간")
    expect(pro).to_contain_text("정규 계약")
    expect(pro).not_to_contain_text("실제 잠재력")
    check_sizes(page, node, folder, "86-alumni")
    click("#pw-profile")
    click("#btn-close-player-profile")
    page.select_option("#pw-pro-filter", "free")
    if people.count():
        people.first.click()
        expect(pro).to_contain_text("FA")
        expect(page.locator("#pw-profile")).to_have_count(0)
    expect(page.locator("#pw-year option[value='rights']")).to_have_count(1)
    page.select_option("#pw-year", "rights")
    expect(people.first).to_be_visible()
    people.first.click()
    held = people.first.get_attribute("data-id")
    expect(pro).to_contain_text("해외 보유권")
    expect(file).to_contain_text("보유 기한")
    expect(file).not_to_contain_text("0년 해외 보유권")
    expect(page.locator("#pw-board")).to_have_count(0)
    expect(page.locator(".pw-action")).to_have_count(0)
    expect(page.locator(".pw-timeline > div")).to_have_count(2)
    expect(page.locator(".pw-timeline > div").last).not_to_contain_text("· 0경기")
    check_sizes(page, node, folder, "87-rights")
    page.select_option("#pw-year", "archive")
    page.select_option("#pw-pro-filter", "rights")
    page.locator(f'.pw-person[data-id="{held}"]').click()
    expect(pro).to_contain_text("해외 보유권")
    expect(file).to_contain_text("2027년")
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "world", samples=True)
