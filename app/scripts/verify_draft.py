"""단일 HTML로 연속 시즌을 플레이하고 드래프트 중간 저장과 회고를 확인한다."""

from argparse import ArgumentParser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import Page, expect, sync_playwright


def verify_seasons(page: Page, url: str, seasons: int, capture: Path | None, generated: bool) -> None:
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(20000)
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
        expect(page.locator(".toast")).to_contain_text("슬롯 1에 저장 완료")
        page.reload()
        click("#btn-open-load-from-select")
        click("#btn-load-slot-1")
        board()

    for offset in range(seasons):
        year = 2027 + offset
        forfeits = int(2030 <= year <= 2033)
        board()
        candidates = page.locator(".dr-list .dr-player")
        if offset < 4:
            expect(candidates).to_have_count(140 if offset or generated else 101)
        else:
            # 3년 보유 기간이 끝난 해외 지명권의 재진입 선수가 140명에 더해진다.
            assert candidates.count() >= 140
        first = candidates.first.inner_text()
        if offset in (0, 1, 3, 5, 10):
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
        if offset in (0, 1, 3, 5, 10):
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
        if offset in (1, 3, 5, 10):
            restore()
        click("#btn-board-results")
        if offset:
            page.locator(".dr-review select").select_option("2027")
        review = page.locator(".dr-review").first
        expect(page.locator(".dr-log tbody tr")).to_have_count(60)
        for years in (1, 3, 5, 10):
            if offset >= years:
                expect(review).to_contain_text(f"{years}년 후 재평가")
        print(year, [line for line in review.inner_text().splitlines() if "재평가" in line])
        assert not errors, errors
    if capture:
        page.locator(".toast").wait_for(state="hidden")
        review.screenshot(path=str(capture))


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    default = Path(__file__).resolve().parents[1] / "dist-single" / "index.html"
    parser.add_argument("--html", type=Path, default=default)
    parser.add_argument("--seasons", type=int, choices=range(1, 12), default=2)
    parser.add_argument("--generated", action="store_true", help="2027년부터 자동 생성한 140명으로 시작")
    parser.add_argument("--chromium", help="설치된 Chromium 실행 파일 경로")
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
            verify_seasons(tab, url, args.seasons, args.capture, args.generated)
        finally:
            browser.close()
            server.shutdown()
