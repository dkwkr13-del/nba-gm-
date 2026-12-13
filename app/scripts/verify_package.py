"""단일 파일, 일반 정적 빌드, 이전 통합판 저장의 이관을 새 브라우저 프로필로 확인한다."""

import json
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from save_fixture import export_game, import_game
from threading import Thread
from playwright.sync_api import sync_playwright, expect

APP = Path(__file__).resolve().parents[1]


def save(page, slot):
    page.click("#btn-open-save")
    page.click(f"#btn-save-slot-{slot}")
    expect(page.locator(".toast")).to_contain_text(f"슬롯 {slot}에 저장 완료")


def restore(page, slot):
    page.click("#btn-open-load-from-select")
    page.click(f"#btn-load-slot-{slot}")
    page.wait_for_selector("#tab-home")


def test_club(page, team, advance=False):
    page.click("#tab-finance")
    expect(page.locator("#fn-desk .fn-head")).to_contain_text(team)
    page.click("#fn-rules")
    if team in ["MIN", "PHX"]:
        expect(page.locator("#fn-desk")).to_contain_text("2nd Apron 하드캡 적용")
    page.click("#tab-picks")
    expect(page.locator(".pk-ledger")).to_be_visible()
    page.click("#tab-dev")
    expect(page.locator("#tw-season")).to_be_visible()
    page.click("#tab-locker")
    page.click("#btn-lr-sub-people")
    expect(page.locator("#cr-room")).to_be_visible()
    page.click("#tab-tactics")
    expect(page.locator("#minutes .mp-total b")).to_have_text("240")
    if advance:
        page.click("#tab-schedule")
        page.click("#btn-sim-30d")
        page.click("#tab-home")


def check(browser, url, team, previous=None):
    page = browser.new_page(viewport={"width": 1400, "height": 980})
    page.set_default_timeout(30000)
    before = previous or url
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "response",
        lambda r: errors.append(r.url) if r.status >= 400 and not r.url.endswith("/favicon.ico") else None,
    )
    page.goto(before)
    if errors:
        raise AssertionError((team,"첫 화면 로드",errors))
    page.click("#select-team-" + team.lower())
    if previous:
        page.click("#tab-finance")
        expect(page.locator("body")).to_contain_text("1st Apron 하드캡 적용")
    save(page, 1)
    page.goto(url)
    restore(page, 1)
    test_club(page, team, True)
    save(page, 2)
    page.reload()
    restore(page, 2)
    test_club(page, team)
    assert not errors, errors
    page.close()
    print(
        team,
        "4단계 저장 이관" if previous else "신규",
        "저장 1 → 불러오기 → 30일 진행 → 저장 2 → 재접속 통과",
        url.split(":", 1)[0],
        flush=True,
    )


def check_backups(browser, base):
    page = browser.new_page()
    page.set_default_timeout(40000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    with TemporaryDirectory() as root:
        page.goto(base + "single.html")
        page.click("#select-team-phx")
        save(page, 5)
        page.reload()
        page.click("#select-team-min")
        path = export_game(page, Path(root), "test", "MIN")
        page.reload()
        page.click("#btn-open-load-from-select")
        choose = page.get_by_label("가져올 슬롯")
        expect(choose).to_have_value("4")
        choose.select_option("5")
        seen = []

        def cancel(dialog):
            seen.append(dialog.message)
            dialog.dismiss()

        page.once("dialog", cancel)
        page.locator("input[type=file]").set_input_files(path)
        page.click("#btn-load-slot-5")
        assert len(seen) == 1 and "슬롯 5" in seen[0], seen
        test_club(page, "PHX")
        page.reload()
        import_game(page, path, 4)
        test_club(page, "MIN")
        page.reload()
        restore(page, 5)
        test_club(page, "PHX")
    assert not errors, errors
    print("수동 슬롯 선택·덮어쓰기 취소·다른 슬롯 이관·기존 저장 보존 통과", flush=True)
    page.close()


def check_samples(browser, base, samples):
    page = browser.new_page(viewport={"width": 1450, "height": 1150})
    page.set_default_timeout(60000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "single.html")
    for slot, name in enumerate(["01-invitation", "02-before-tipoff", "03-priority", "camp-2037"], 1):
        import_game(page, samples / (name + ".json"), slot)
        page.click("#tab-draft")
        if slot == 1:
            page.click("#sl-next-6")
            expect(page.locator(".sl-candidate").first).to_be_visible()
        elif slot == 2:
            page.click("#sl-sim-game")
            expect(page.locator("#sl-center")).to_contain_text("2 / 5차전")
        elif slot == 3:
            expect(page.locator("#sl-center")).to_contain_text("48시간 남음")
            expect(page.locator("#sl-offer-twoWay")).to_be_visible()
            page.click("#sl-next-12")
            expect(page.locator("#sl-center")).to_contain_text("36시간 남음")
        else:
            page.click("#dr-tab-board")
            page.click("#btn-board-results")
            page.locator('.dr-review select[aria-label="드래프트 연도"]').select_option("2027")
            expect(page.locator("#cohort-review")).to_contain_text("10년 후 지명 성과")
            page.click("#tab-archive")
            page.click("#subtab-archive-league")
            expect(page.locator("#league-trends select option")).to_have_count(11)
        print("체험 파일 재개", name, flush=True)
        page.reload()
    assert not errors, errors
    page.close()


def check_endurance(browser, base, camp):
    """50시즌 캠프를 복구해 과거 기록과 한 달 뒤 자동 저장을 함께 확인한다."""
    page = browser.new_page(viewport={"width": 1450, "height": 1100})
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "single.html")
    import_game(page, camp, 4)

    def history():
        page.click("#tab-draft")
        page.click("#dr-tab-board")
        page.click("#btn-board-results")
        page.locator('.dr-review select[aria-label="드래프트 연도"]').select_option("2027")
        expect(page.locator(".dr-log tbody tr")).to_have_count(60)
        expect(page.locator("#cohort-review")).to_contain_text("10년 후 지명 성과")
        record = page.locator("#cohort-review").inner_text()
        page.click("#tab-archive")
        page.click("#subtab-archive-league")
        trends = page.locator("#league-trends")
        expect(trends.locator("select option")).to_have_count(50)
        for start in (2026, 2075):
            trends.locator("select").select_option(str(start))
            expect(trends.locator(".lc-now")).to_contain_text(f"{start + 1}년 종료")
            expect(trends.locator("tbody tr")).to_have_count(30)
            record += trends.locator(".lc-now").inner_text() + trends.locator("tbody").inner_text()
        return record

    before = history()
    page.click("#tab-schedule")
    page.click("#btn-sim-30d")
    expect(page.locator(".toast")).to_contain_text("2076-10-31", timeout=90000)
    page.click("#btn-open-save")
    expect(page.locator("#btn-load-slot-0").locator("xpath=../..")).to_contain_text(
        "2076-10-31", timeout=90000
    )
    page.reload()
    restore(page, 0)
    with TemporaryDirectory() as out:
        snapshot = export_game(page, Path(out), "recovered-2076")
        assert json.loads(snapshot.read_bytes())["meta"]["currentDate"] == "2076-10-31"
    assert history() == before, "재접속 후 2027년 지명 기록 또는 리그 결산이 바뀌었습니다"
    page.reload()
    restore(page, 4)
    page.click("#btn-open-save")
    expect(page.locator("#btn-load-slot-4").locator("xpath=../..")).to_contain_text("2076-10-01")
    assert not errors, errors
    print("2076년 저장 → 30일 진행 → 자동 저장 재접속 및 원본 슬롯·50시즌 기록 보존 통과", flush=True)
    page.close()


def main():
    parser = ArgumentParser()
    parser.add_argument("--chromium")
    parser.add_argument(
        "--endurance", type=Path, help="verify_draft.py --seasons 50으로 내보낸 camp-2076.json"
    )
    parser.add_argument("--samples", type=Path, help="전달할 체험용 커리어 폴더")
    parser.add_argument(
        "--file", action="store_true", help="로컬 파일 열기를 허용하는 환경에서 file://도 검사"
    )
    parser.add_argument("--legacy", type=Path, help="이전 4단계 통합판 index.html")
    parser.add_argument("--single", type=Path, default=APP / "dist-single/index.html")
    args = parser.parse_args()
    # 재접속 도중 재빌드가 시작되더라도 각 경로는 검사 시작 때의 파일 한 개를 계속 제공한다.
    single = args.single.read_bytes()
    legacy = args.legacy.read_bytes() if args.legacy else None

    class Handler(SimpleHTTPRequestHandler):
        def do_GET(self):
            if self.path == "/legacy.html" and legacy:
                self.html(legacy)
            elif self.path == "/single.html":
                self.html(single)
            else:
                super().do_GET()

        def html(self, payload):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def log_message(self, *args):
            pass

    with (
        ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(APP / "dist"))) as srv,
        sync_playwright() as pw,
    ):
        Thread(target=srv.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=args.chromium)
        try:
            base = f"http://127.0.0.1:{srv.server_port}/"
            if args.file:
                check(browser, args.single.resolve().as_uri(), "WAS")
            check(browser, base + "single.html", "WAS")
            check(browser, base, "MIN")
            check_backups(browser, base)
            if args.samples:
                check_samples(browser, base, args.samples)
            if args.endurance:
                check_endurance(browser, base, args.endurance)
            if args.legacy:
                for team in ("MIN", "PHX"):
                    check(browser, base + "single.html", team, base + "legacy.html")
        finally:
            browser.close()
            srv.shutdown()


if __name__ == "__main__":
    main()
