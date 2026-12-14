"""같은 호스트에 둔 별도 체험판의 20개 저장, 장면 전환, 자동 저장 공간과 백업을 검사한다."""

from argparse import ArgumentParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from pack_tour import APP, CHECKPOINTS
from save_fixture import export_game, import_game
from verify_package import save


def check_links(page, location):
    # 장면 주소는 설명만 선택한다. 존재하지 않는 장면은 첫 항목으로 돌아간다.
    page.goto(location + "#10-return")
    expect(page.locator("#tour-play")).to_be_visible()
    for key in ("10-return", "08-arrivals", "09-question", "11-sign-trade", "invalid"):
        if key != "10-return":
            page.goto(location + "#" + key)
        scene = next((s for s in CHECKPOINTS if s.key == key), CHECKPOINTS[0])
        expect(page.locator("#tour-detail h2")).to_have_text(scene.title)
        expect(page.locator(".tour-menu select")).to_have_value(scene.key)
        expect(page.locator(".tour-load b")).to_have_text("0")
    page.click('[data-stage="10"]')
    page.click('[data-scene="10-return"]')
    expect(page).to_have_url(location + "#10-return")
    page.reload()
    expect(page.locator('[data-scene="10-return"]')).to_have_attribute(
        "aria-pressed", "true"
    )
    expect(page.locator("#tour-play")).to_be_visible()
    expect(page.locator(".tour-load b")).to_have_text("0")


def run(page, url, shots):
    errors = []
    page.set_default_timeout(90000)
    expect.set_options(timeout=25000)
    loc = page.locator
    click = page.click
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda req: (
            errors.append(req.url[:150])
            if not req.url.startswith((url, "data:", "blob:"))
            else None
        ),
    )
    page.goto(url + "normal")
    expect(loc(".font-notice details")).to_have_count(4)
    expect(loc(".font-notice")).to_contain_text("SIL OPEN FONT LICENSE")
    assert page.evaluate("""async () => {
      const names=['Noto Sans KR Variable','Inter Variable','JetBrains Mono Variable','Barlow Condensed'];
      const lists=await Promise.all(names.map((f,i)=>document.fonts.load('600 16px "' + f + '"',i?'NBA':'한글')));
      return lists.every(faces=>faces.length&&faces.every(f=>f.status==='loaded'));
    }""")
    assert not errors, errors[:2]
    click("#select-team-was")
    save(page, 5)
    check_links(page, url + "tour")
    page.goto(url + "tour")
    expect(loc("#tour-play")).to_be_visible()
    expect(loc(".tour-list button")).to_have_count(len(CHECKPOINTS))
    expect(loc(".tour-load b")).to_have_text("0")
    for width in [320, 390, 768, 1024, 1500]:
        page.set_viewport_size({"width": width, "height": 965})
        for key in (8, 9, 10, 11, 0):
            scenes = [s.key for s in CHECKPOINTS if not key or int(s.key[:2]) == key]
            count = len(scenes)
            click(f'[data-stage="{key}"]')
            expect(loc(".tour-list button")).to_have_count(count)
            expect(loc(".tour-menu option")).to_have_count(count)
            assert loc(".tour-list button").evaluate_all(
                "rows=>rows.map(b=>b.dataset.scene)"
            ) == scenes
            assert loc(".tour-menu option").evaluate_all(
                "rows=>rows.map(o=>o.value)"
            ) == scenes
            assert loc("body").evaluate("b=>b.scrollWidth<=innerWidth+1"), (width, key)
        if width < 700:
            page.select_option(".tour-menu select", "09-question")
            expect(loc("#tour-detail h2")).to_contain_text("감독")
        else:
            click('[data-scene="08-arrivals"]')
        click(".tour-photo")
        expect(loc("#tour dialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(loc("#tour dialog")).not_to_be_visible()
        click('[data-stage="0"]')
        assert loc(".tour-photo img").evaluate(
            "async img=>{await img.decode();return img.naturalWidth>180}"
        )
        if shots and width in (390, 1500):
            tag = "-mobile" if width == 390 else ""
            page.screenshot(path=shots / f"132-tour{tag}.png", full_page=True)
    print("첫 화면과 모바일 · 5개 너비 통과", flush=True)
    screens = {
        "08-world": "#prospect-world",
        "08-arrivals": "#sl-arrivals",
        "09-question": "#nw-brief-own",
        "09-briefs": "#nw-brief-list",
        "09-wire": "#nw-detail",
        "09-pause": "#btn-sim-reg-end",
        "09-development": "#nw-kind",
        "09-counter": "#btn-counter-incoming-offer",
        "10-career": "#career-waiting",
        "10-return": "#career-waiting",
        "11-affiliate": "#affiliate-desk",
        "11-market": "#input-fa-search",
        "11-match": ".rfa-urgent-banner",
        "11-sign-trade": "#input-fa-search",
        "11-rehab": "#affiliate-consent",
        "11-audit": "#au-limit",
        "11-lottery": "#lottery-321",
        "11-defense": ".po-mine .po-live",
        "11-finals": "#po-calendar",
        "08-archive": "#pw-cohort",
    }
    assert set(screens) == {s.key for s in CHECKPOINTS}
    with TemporaryDirectory() as folder:
        transfer = None
        for scene in CHECKPOINTS:
            key = scene.key
            print("체험", key, flush=True)
            click('[data-scene="' + key + '"]')
            expect(loc("#tour-detail h2")).to_have_text(scene.title)
            if key == "09-development":
                description = loc("#tour-detail [aria-live] p").inner_text()
                name, workload = description.removesuffix(". " + scene.summary).split(
                    " · ", 1
                )
                assert name and "경기" in workload and scene.summary in description
            click("#tour-play")
            loc(screens[key]).first.wait_for(timeout=120000)
            if key == "08-world":
                click("#pw-watched")
                expect(loc(".pw-person").first).to_be_visible()
                click("#pw-events")
                expect(loc("#prospect-world")).to_contain_text("편입")
            if key == "08-arrivals":
                expect(loc(".sl-call")).to_have_count(3)
                loc("[data-right] button").first.click()
                expect(loc("#sl-arrivals")).to_contain_text("1순위")
            if key == "09-question":
                click("#nw-brief-own")
                expect(loc("#news-desk")).to_contain_text("서면 답변 완료")
            if key == "09-briefs":
                expect(loc("#nw-brief-list button")).to_have_count(2)
                click('[data-issue="trade"]')
                click("#nw-brief-explain")
                expect(loc("#nw-questions")).to_contain_text("1건")
                click("#nw-questions")
                expect(loc("#nw-detail")).to_contain_text("감독 해임")
                click("#nw-brief-own")
                expect(loc("#nw-questions")).to_have_count(0)
            if key == "09-wire":
                expect(loc("#nw-detail")).to_contain_text("교차 취재")
                click("#nw-market")
                expect(loc("#fa-proposal")).to_contain_text("현재 희망 연봉")
                click("#fa-return-news")
                expect(loc("#nw-detail")).to_contain_text("교차 취재")
                click("#nw-contacts")
                expect(loc("#news-desk")).to_contain_text("고객")
            if key == "09-development":
                page.select_option("#nw-kind", "internal")
                page.select_option("#nw-topic", "prospect")
                card = loc("#nw-detail")
                expect(card).to_contain_text("내부 전용")
                expect(card).to_contain_text("육성 코치")
                expect(card).to_contain_text(name)
                expect(card).to_contain_text(workload)
                card.get_by_role("button", name="선수 정보").click()
                loc(".pd").get_by_role("button", name="성장 기록").click()
                expect(loc(".pd .pd-leap").first).to_be_visible()
                click("#btn-close-player-profile")
            if key == "09-pause":
                click("#btn-sim-reg-end")
                click("#season-pause")
                click("#season-stop")
                loc("#season-pause").wait_for(state="hidden")
            if key == "09-counter":
                click("#btn-counter-incoming-offer")
                click('button[title="HOU 원픽 · 2030 1R"]')
                click("#btn-propose-trade")
                click("#gm-counter")
                click("#btn-propose-trade")
                expect(loc("#gm-sign")).to_be_enabled()
                click("#gm-sign")
                click("#tab-news")
                page.select_option("#nw-topic", "trade")
                expect(
                    loc('.nw-card[data-kind="official"]').filter(
                        has_text="Derrick White"
                    )
                ).to_have_count(1)
            if key == "10-career":
                click("#cr-jobs")
                loc(".cr-gm-deal .cr-accept").first.click()
                if loc("#cr-confirm").is_visible():
                    click("#cr-confirm")
                expect(loc("#tab-roster")).to_have_count(1)
            if key == "10-return":
                click("#cr-jobs")
                card = loc('.cr-gm-deal[data-club="BOS"]')
                card.locator(".cr-examine").click()
                expect(loc("#cr-compare")).to_contain_text("최근 성적")
                expect(loc("#cr-compare .cr-job-record time")).to_have_count(6)
                card.locator(".cr-accept").click()
                if loc("#cr-confirm").is_visible():
                    click("#cr-confirm")
                expect(loc("#tab-roster")).to_have_count(1)
                click("#tab-office")
                click("#tab-fo-career")
                expect(loc(".cr-term")).to_have_count(3)
            if key == "11-audit":
                expect(loc("#au-limit")).to_contain_text("49,488,300")
                save(page, 5)
                if loc("#btn-close-save-modal").is_visible():
                    click("#btn-close-save-modal")
                transfer = export_game(page, Path(folder), "tour")
            if key == "11-lottery":
                expect(loc("#lottery-321 [data-balls]")).to_have_count(16)
                expect(loc("#lottery-321")).to_contain_text("추첨 결과")
                click("#btn-trade-up-clock")
                dialog = loc(".draft-trade-modal")
                dialog.get_by_label("협상 상대 구단 선택").select_option("TOR")
                for name in ("Neemias Queta", "Jamal Shead"):
                    dialog.get_by_role("checkbox", name=name + " 송출").check()
                dialog.get_by_text("1R #30", exact=True).locator("..").locator(
                    "input"
                ).check()
                expect(dialog.locator(".draft-next")).to_contain_text("잔여 $1,725,539")
                click("#btn-check-draft-trade")
                expect(loc("#btn-confirm-draft-trade")).to_be_enabled()
                page.keyboard.press("Escape")
                expect(dialog).to_be_hidden()
            if key == "11-affiliate":
                expect(loc("#affiliate-desk .ad-visit")).to_have_count(3)
                expect(loc("#affiliate-desk")).to_contain_text("2명")
            if key == "11-market":
                loc("#input-fa-search").fill("Noah Clowney")
                loc(".fa-workspace table tbody tr").filter(
                    has_text="Noah Clowney"
                ).first.click()
                expect(loc("#direct-salary")).to_have_value("13082793")
                expect(loc("#btn-submit-fa-offer")).to_be_enabled()
                loc("#input-fa-search").fill("Grant Williams")
                loc(".fa-workspace table tbody tr").filter(
                    has_text="Grant Williams"
                ).first.click()
                click("#btn-mode-snt")
                expect(loc("#btn-submit-snt")).to_be_disabled()
                click("#btn-fa-moratorium-lift")
                expect(loc(".fa-workspace")).to_contain_text(
                    "선택한 선수의 FA 협상이 끝났습니다.", timeout=75000
                )
                expect(loc("#btn-submit-snt")).to_have_count(0)
            if key == "11-match":
                banner = loc(".rfa-urgent-banner")
                expect(banner).to_contain_text("Scoot Henderson")
                expect(banner).to_contain_text("2027-07-07 23:59 ET")
                expect(loc('[id^="btn-match-rfa-"]')).to_be_enabled()
                click("#btn-fa-day-5")
                expect(banner).to_contain_text("오늘이 마지막 날")
                loc('[id^="btn-match-rfa-"]').click()
                expect(banner).to_have_count(0)
                click("#btn-fa-tab-signings")
                deal = loc("tr.row-selected").filter(has_text="Scoot Henderson")
                expect(deal).to_contain_text("RFA 매칭")
                expect(deal).to_contain_text("2027-07-07")
            if key == "11-sign-trade":
                loc("#input-fa-search").fill("Grant Williams")
                loc(".fa-workspace table tbody tr").filter(
                    has_text="Grant Williams"
                ).first.click()
                click("#btn-mode-snt")
                expect(loc("#fa-proposal")).to_contain_text("원소속팀 CHA")
                loc("#fa-proposal").get_by_role(
                    "checkbox", name="Corey Kispert 송출"
                ).check()
                loc(".snt-picks").get_by_role("button", name="2029 2R CLE").click()
                expect(loc("#btn-submit-snt")).to_be_enabled()
                expect(loc("#snt-option")).to_be_disabled()
                click("#btn-submit-snt")
                expect(loc("#snt-reply")).to_contain_text("$15,815,141")
                click("#snt-apply-reply")
                expect(loc("#snt-salary")).to_have_value("15815141")
                expect(loc("#snt-option")).to_have_attribute("aria-pressed", "true")
                expect(loc("#fa-proposal")).to_contain_text("$2,765,141")
                loc("#snt-salary").fill("18,350,000")
                expect(loc("#fa-proposal")).to_contain_text("$1,215,750")
                expect(loc("#btn-submit-snt")).to_be_enabled()
            if key == "11-rehab":
                expect(loc("#affiliate-consent")).to_contain_text("서면 동의")
                loc("#affiliate-consent article button").first.click()
                expect(loc("#affiliate-desk")).to_contain_text("파견 중")
            if key == "11-defense":
                click(".po-mine .po-live")
                expect(loc("#po-matchups")).to_contain_text("1경기")
                click("#btn-live-finish")
                click("#btn-live-commit")
                click("#btn-close-boxscore")
            if key == "11-finals":
                expect(loc("#po-calendar")).to_contain_text("파이널 MVP")
                loc("#po-calendar .po-game").first.click()
                click("#btn-close-boxscore")
            if key == "08-archive":
                expect(loc("#pw-year")).to_have_value("archive")
                expect(loc("#pw-cohort")).to_have_value("2027")
                expect(loc("#pw-count")).to_have_text("101명")
            click("#btn-change-team")
            expect(loc("#tour-play")).to_be_visible()
            assert not errors, errors
        page.reload()
        click("#btn-open-load-from-select")
        click("#btn-load-slot-5")
        click("#tab-finance")
        expect(loc("#fn-desk .fn-head")).to_contain_text("BOS")
        page.goto(url + "normal")
        click("#btn-open-load-from-select")
        click("#btn-load-slot-5")
        click("#tab-finance")
        expect(loc("#fn-desk .fn-head")).to_contain_text("WAS")
        page.reload()
        assert transfer is not None
        import_game(page, transfer, 1)
        click("#tab-finance")
        expect(loc("#fn-desk .fn-head")).to_contain_text("BOS")
    assert not errors, errors
    print(
        "20개 장면, 같은 주소의 일반판과 체험판 5번 슬롯 분리, JSON 이관 통과",
        flush=True,
    )


def main():
    args = ArgumentParser(description=__doc__)
    args.add_argument("tour", type=Path)
    args.add_argument("--normal", type=Path, default=APP / "dist-single/index.html")
    args.add_argument("--chromium", required=True)
    args.add_argument("--capture", type=Path)
    opts = args.parse_args()
    if opts.capture:
        opts.capture.mkdir(exist_ok=True, parents=True)
    files = {"/normal": opts.normal.read_bytes(), "/tour": opts.tour.read_bytes()}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path not in files:
                self.send_error(404)
                return
            body = files[self.path]
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=UTF-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    with (
        ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server,
        sync_playwright() as manager,
    ):
        Thread(target=server.serve_forever, daemon=True).start()
        browser = manager.chromium.launch(executable_path=opts.chromium)
        try:
            page = browser.new_page(viewport={"width": 1500, "height": 965})
            try:
                run(page, f"http://127.0.0.1:{server.server_port}/", opts.capture)
            except Exception:
                if opts.capture:
                    page.screenshot(path=opts.capture / "tour-failure.png")
                raise
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
