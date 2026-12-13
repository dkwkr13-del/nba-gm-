"""50시즌 캠프에서 선수를 다시 찾고 첫 기수, 재참가, 과거 대회와 현재를 비교한다."""

from time import perf_counter
from playwright.sync_api import expect
from ui_check import verify
from save_fixture import import_game
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    if not samples:
        raise ValueError(
            "--samples에 careers.py --endurance --backups의 폴더를 지정하세요."
        )
    page.set_default_timeout(120000)
    click = page.click
    loc = page.locator
    page.goto(url)
    import_game(page, samples / "default-55001.json", 2)
    click("#tab-draft")
    click("#dr-tab-world")
    start = perf_counter()
    page.select_option("#pw-year", "archive")
    count = loc(".pw-person").count()
    print(f"과거 후보 전환 {perf_counter() - start:.2f}초 · 표시 {count}행", flush=True)
    assert count == 60, "한 번에 60명씩"
    size = loc("#pw-count")
    assert int(size.inner_text().strip("명")) > 6000
    expect(loc("#pw-cohort option")).to_have_count(51)
    click("#pw-next")
    expect(loc("#pw-page")).to_contain_text("61–120")
    click("#pw-prev")
    expect(loc("#pw-page")).to_contain_text("1–60")
    page.select_option("#pw-cohort", "2027")
    expect(size).to_have_text("101명")
    for value, n in [("first", 30), ("second", 30), ("undrafted", 41)]:
        page.select_option("#pw-outcome", value)
        expect(size).to_have_text(f"{n}명")
        expect(loc(".pw-person")).to_have_count(n)
    page.select_option("#pw-outcome", "return")
    expect(loc(".pw-person").first).to_be_visible()
    loc(".pw-person").first.click()
    person = loc(".pw-person[aria-pressed=true]").get_attribute("data-id")
    years = loc("#pw-entries [data-year]")
    assert years.count() >= 2
    assert years.first.get_attribute("data-year") == "2027"
    other = years.last.get_attribute("data-year")
    name = loc("#pw-detail h3").inner_text()
    page.select_option("#pw-cohort", other)
    page.fill('input[aria-label="선수 소속 포지션 검색"]', name)
    row = loc('.pw-person[data-id="' + person + '"]')
    row.click()
    expect(loc("#pw-entries")).to_contain_text("2027년")
    expect(loc("#pw-entries")).to_contain_text(other + "년")
    assert years.last.get_attribute("aria-current") == "true"
    page.fill('input[aria-label="선수 소속 포지션 검색"]', "")
    page.select_option("#pw-cohort", "2027")
    expect(size).not_to_have_text("0명")
    timeline = loc(".pw-timeline > div")
    ages = [
        int(value.split(" · ")[1].rstrip("세"))
        for value in loc(".pw-timeline > div > small:first-child").all_text_contents()
    ]
    assert ages == list(range(ages[0], ages[0] + 5)), ages
    expect(timeline).to_have_count(5)
    for i in [1, 2, 3]:
        expect(timeline.nth(i)).to_contain_text("해외 보유권")
    expect(timeline.last).to_contain_text("보유권 만료")
    page.select_option("select[aria-label='비교할 과거 시즌']", "2029")
    expect(loc(".pw-legend")).to_contain_text("2028–29")
    page.select_option("select[aria-label='비교할 과거 시즌']", "2027")
    check_sizes(page, loc("#prospect-world"), folder, "128-history")
    page.select_option("#pw-outcome", "")
    page.select_option("#pw-cohort", "0")
    page.select_option("#pw-pro-filter", "retired")
    page.select_option('select[aria-label="선수 정렬"]', "nba")
    loc(".pw-person").first.click()
    expect(loc("#pw-pro")).to_contain_text("은퇴")
    expect(loc("#pw-pro")).to_contain_text("NBA 통산")
    expect(loc("#pw-group")).to_contain_text("올스타")
    check_sizes(page, loc("#prospect-world"), folder, "129-retired")
    click("#pw-leagues")
    expect(loc("#pw-season option")).to_have_count(51)
    page.select_option("#pw-season", "2027")
    expect(loc("#prospect-world")).to_contain_text("우승")
    click("#tab-archive")
    click("#subtab-archive-league")
    expect(loc("#league-trends select option")).to_have_count(50)
    assert not errors, errors
    print(
        "과거 후보",
        name,
        "2027년과",
        other,
        "년 재참가 · 은퇴와 50개 시즌 확인",
        flush=True,
    )


if __name__ == "__main__":
    verify(run, "archive", samples=True)
