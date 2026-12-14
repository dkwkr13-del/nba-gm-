"""단일 HTML로 연속 시즌을 플레이하고 드래프트 중간 저장과 회고를 확인한다."""

from argparse import ArgumentParser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import Page, expect, sync_playwright
from save_fixture import export_game, import_game


def verify_seasons(
    page: Page, url: str, seasons: int, capture: Path | None, generated: bool, samples: Path | None = None
) -> None:
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(45000)
    page.goto(url)
    click = page.click
    if generated:
        click("#draft-class-generated")
    click("#select-team-bos")

    def board() -> None:
        click("#tab-draft")
        click("#dr-tab-board")
        page.wait_for_selector(".dr-list .dr-player")

    def restore() -> None:
        click("#btn-open-save")
        click("#btn-save-slot-1")
        expect(page.locator(".toast")).to_contain_text("슬롯 1에 저장 완료", timeout=60000)
        page.reload()
        click("#btn-open-load-from-select")
        click("#btn-load-slot-1")
        board()

    for offset in range(seasons):
        year = 2027 + offset
        forfeits = int(2029 <= year <= 2033)
        board()
        candidates = page.locator(".dr-list .dr-player")
        if offset < 2:
            expect(candidates).to_have_count(140 if offset or generated else 101)
        else:
            # 조기 참가, 전년도 철회 후 재도전, 해외 보유권 만료 후 재진입으로 인원이 달라진다.
            click("#dr-tab-world")
            page.select_option("#pw-year", str(year))
            expected = page.locator(".pw-person").count()
            assert expected >= 100
            click("#dr-tab-board")
            expect(candidates).to_have_count(expected)
        first = candidates.first.inner_text()
        if offset in (0, 1, 2, 3, 5, 10):
            restore()
            assert first == candidates.first.inner_text(), "저장 후 후보 또는 순위 변동"
        click("#tab-schedule")
        click("#btn-sim-reg-end")
        click("#tab-standings", timeout=120000)
        next_round = page.locator("#btn-sim-playoff-round")
        next_round.wait_for(timeout=120000)
        for _ in range(8):
            if not next_round.is_visible():
                break
            next_round.click()
        board()
        click("#btn-start-lottery")
        if offset in (0, 1, 2, 3, 5, 10):
            click("#btn-sim-current-round")
            click("#btn-bulk-confirm")
            restore()
            click("#btn-board-results")
            expect(page.locator(".dr-log tbody tr")).to_have_count(30 - forfeits)
        click("#btn-sim-rest-draft")
        click("#btn-bulk-confirm")
        click("#btn-board-results")
        expect(page.locator(".dr-log tbody tr")).to_have_count(60 - forfeits)
        click("#btn-start-next-season")
        if page.locator("#btn-release-expired-rights").count():
            click("#btn-release-expired-rights")
        # 전체 위임은 서머리그와 7월 시장을 각각 자동 저장한 다음 캠프로 이동한다.
        page.wait_for_selector("#tab-home.active", timeout=60000)
        board()
        if offset in (1, 3, 5, 10, 19, 29, 39, 49):
            restore()
        if samples and (offset in (0, 4, 10, 19, 29, 39, 49) or offset == seasons - 1):
            path = export_game(page, samples, f"camp-{year}")
            if offset == seasons - 1 or offset == 10:
                page.reload()
                import_game(page, path, 3 if offset == 10 else 4)
                board()
        click("#btn-board-results")
        year_menu = page.locator('.dr-review select[aria-label="드래프트 연도"]')
        if offset:
            year_menu.select_option("2027")
        expect(year_menu).to_have_value("2027")
        review = page.locator(".dr-review").filter(has=page.locator('[aria-label="드래프트 연도"]'))
        if offset:
            # 같은 회고 안에서 비교 순위를 바꿔도 드래프트 기수는 유지되어야 한다.
            review.locator("#dh-band").select_option("1")
            expect(year_menu).to_have_value("2027")
            review.locator("#dh-band").select_option("0")
        expect(page.locator(".dr-log tbody tr")).to_have_count(60)
        for years in (1, 3, 5, 10):
            if offset >= years:
                expect(review).to_contain_text(f"{years}년 후 재평가")
        print(
            year,
            "기록된 재평가 건수",
            sum("재평가" in line for line in review.inner_text().splitlines()),
            flush=True,
        )
        assert not errors, errors
    page.locator(".toast").wait_for(state="hidden")
    suffix = "-generated" if generated else ""

    def sizes(locator, shot):
        for width in (320, 390, 768, 1024, 1500):
            page.set_viewport_size({"width": width, "height": 1100})
            locator.scroll_into_view_if_needed()
            if capture and width == 390:
                locator.screenshot(path=str(capture.with_name(shot + suffix + "-mobile.png")))
            if shot == "72-league":
                assert locator.locator(".lc-gridline span, .lc-point span").evaluate_all(
                    "nodes => nodes.every(n=>n.clientHeight<=19)"
                ), (shot, width, "축 글자 겹침")
            # 표 안의 가로 스크롤은 허용하지만 전체 화면이나 카드가 넘치면 실패한다.
            assert locator.evaluate("e => e.scrollWidth <= e.clientWidth + 2"), (shot, width, "카드 넘침")
            assert page.locator("body").evaluate("e => e.scrollWidth <= innerWidth + 2"), (
                shot,
                width,
                "화면 넘침",
            )

    if seasons > 1:
        cohort = page.locator("#cohort-review")
        expect(cohort.locator("tbody tr")).to_have_count(6)
        for y in (1, 3, 5, 10):
            if y < seasons:
                cohort.get_by_role("button", name=f"{y}년 후", exact=True).click()
                expect(cohort.locator("h3")).to_contain_text(f"{y}년 후 지명 성과")
        for mode in ("NBA 데뷔", "로테이션 진입", "올스타", "계약 유지"):
            cohort.get_by_role("button", name=mode, exact=True).click()
            expect(cohort.locator(".lc-bar")).to_have_count(6)
        if capture:
            cohort.screenshot(path=str(capture))
        sizes(cohort, "71-review")
    elif capture:
        review.screenshot(path=str(capture))
    click("#tab-archive")
    click("#subtab-archive-league")
    page.set_viewport_size({"width": 1500, "height": 1680})
    trends = page.locator("#league-trends")
    expect(trends.locator("tbody tr")).to_have_count(30)
    expect(trends.locator("select option")).to_have_count(seasons)
    for mode in ("페이스", "3점", "급여", "부상", "스타", "접전", "득점"):
        trends.locator(".lc-timeline").get_by_role("button", name=mode, exact=True).click()
        expect(trends.locator(".lc-value")).not_to_have_text("—")
    if seasons > 12:
        expect(trends.locator(".lc-point")).to_have_count(12)
        trends.locator("select").select_option("2026")
    trends.locator(".lc-point").first.click()
    expect(trends.locator(".lc-now")).to_contain_text("2027년 종료")
    trends.locator("select").select_option(str(2025 + seasons))
    expect(trends.locator(".lc-now")).to_contain_text(f"{2026 + seasons}년 종료")
    trends.get_by_role("button", name="급여 / 캡", exact=True).click()
    expect(trends.locator("th[aria-sort=descending]")).to_contain_text("급여 / 캡")
    trends.get_by_role("button", name="승", exact=True).click()
    if capture:
        trends.screenshot(path=str(capture.with_name("72-league" + suffix + ".png")))
    sizes(trends, "72-league")
    trends.get_by_role("button", name="부상", exact=True).click()
    team_stat = trends.locator('[aria-label="구단별 성적 및 급여"]')
    team_stat.get_by_role("button", name="결장", exact=True).click()
    expect(team_stat.locator("th[aria-sort=ascending]")).to_contain_text("결장")
    team_stat.get_by_role("button", name="결장", exact=True).click()
    expect(team_stat.locator("th[aria-sort=descending]")).to_contain_text("결장")
    trends.locator(".lc-detail summary").click()
    if capture:
        page.set_viewport_size({"width": 1500, "height": 1800})
        trends.screenshot(path=str(capture.with_name("73-health" + suffix + ".png")))
    assert not errors, errors
    print("단일 HTML 저장 및 회고 · 리그 추이 5종 화면 폭 통과")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    default = Path(__file__).resolve().parents[1] / "dist-single" / "index.html"
    parser.add_argument("--html", type=Path, default=default)
    parser.add_argument("--seasons", type=int, choices=range(1, 51), default=2)
    parser.add_argument("--generated", action="store_true", help="2027년부터 자동 생성한 140명으로 시작")
    parser.add_argument("--chromium", help="설치된 Chromium 실행 파일 경로")
    parser.add_argument("--samples", type=Path, help="캠프별 JSON 백업 폴더")
    parser.add_argument("--capture", type=Path, help="마지막 회고 화면을 저장할 PNG 경로")
    args = parser.parse_args()
    content = args.html.read_bytes()

    # 로컬 브라우저에 테스트할 HTML 한 파일만 제공한다.
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)

        def log_message(self, *args):
            pass

    with HTTPServer(("127.0.0.1", 0), Handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"

        browser = playwright.chromium.launch(executable_path=args.chromium)
        try:
            # 일회용 프로필을 사용하므로 사용자의 실제 저장 슬롯에 접근하지 않는다.
            tab = browser.new_page(viewport={"width": 1500, "height": 1050})
            verify_seasons(tab, url, args.seasons, args.capture, args.generated, args.samples)
        finally:
            browser.close()
            server.shutdown()
