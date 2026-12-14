"""오프라인 실행 묶음의 시작 화면과 실제 게임·체험·보고서 간 이동을 검사한다."""

from argparse import ArgumentParser
from contextlib import nullcontext
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

from pack_play import START, GAME, TOUR, REPORT
from pack_tour import CHECKPOINTS


def check(page, url, capture, standalone):
    loc = page.locator
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda req: (
            errors.append(req.url[:128])
            if not req.url.startswith((url, "data:", "blob:"))
            else None
        ),
    )
    page.goto(url)
    expect(loc("h1")).to_contain_text("만드시겠어요")
    expect(loc(".grid a")).to_have_count(3)
    expect(loc("a[data-scene]")).to_have_count(4)
    expect(loc("nav a")).to_have_count(5)
    page.click("summary")
    expect(loc("details")).to_contain_text("26순위")
    for width in (320, 360, 390, 680, 768, 850, 1024, 1500):
        page.set_viewport_size({"width": width, "height": 1030})
        assert loc("body").evaluate("e=>e.scrollWidth<=innerWidth+1"), (
            width,
            "내용 넘침",
        )
        assert loc("a").evaluate_all(
            "ls=>ls.every(a=>a.scrollWidth<=a.clientWidth+2)"
        ), (width, "링크 넘침")
        assert loc("a.card .link").evaluate_all("""ls=>ls.every(a=>{
            const r=a.getBoundingClientRect(), h=a.parentElement.querySelector('h2').getBoundingClientRect();
            return r.left>=h.right || r.top>=h.bottom || r.bottom<=h.top
        })"""), (width, "링크 겹침")
        if width in (390, 1500) and capture:
            page.click("summary")
            page.screenshot(
                path=capture / ("start" + str(width) + ".png"), full_page=True
            )
            page.click("summary")
    print("시작 화면 · 8개 너비 확인", flush=True)
    if not standalone:
        page.locator("a.card").first.click()
        expect(loc("#select-team-was")).to_be_visible(timeout=90000)
        assert page.url == url + GAME
        page.goto(url)
        for scene in ("08-arrivals", "09-question", "10-return", "11-sign-trade"):
            page.click(f'a[href$="#{scene}"]')
            expected = next(s.title for s in CHECKPOINTS if s.key == scene)
            expect(loc("#tour-detail h2")).to_have_text(expected, timeout=90000)
            expect(loc(".tour-load b")).to_have_text("0")
            assert page.url == url + TOUR + "#" + scene
            print("장면", scene, flush=True)
            page.goto(url)
        page.click('a[href$="#court"]')
        expect(loc("#duel-plot")).to_be_visible(timeout=90000)
        assert page.url == url + REPORT + "#court"
        print("게임과 보고서 바로가기 확인", flush=True)
    assert not errors, errors


def main():
    parser = ArgumentParser()
    parser.add_argument("archive", type=Path, nargs="?")
    parser.add_argument("--capture", type=Path)
    parser.add_argument("--chromium")
    args = parser.parse_args()
    if args.capture:
        args.capture.mkdir(parents=True, exist_ok=True)
    with ZipFile(args.archive) if args.archive else nullcontext() as archive:

        class Server(BaseHTTPRequestHandler):
            def do_GET(self):
                name = "index.html" if self.path == "/" else self.path.removeprefix("/")
                if name not in ("index.html", GAME, TOUR, REPORT) or (
                    not archive and name != "index.html"
                ):
                    self.send_error(404)
                    return
                body = archive.read(name) if archive else START.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *a):
                pass

        with (
            ThreadingHTTPServer(("127.0.0.1", 0), Server) as server,
            sync_playwright() as p,
        ):
            Thread(target=server.serve_forever, daemon=True).start()
            browser = p.chromium.launch(executable_path=args.chromium)
            try:
                page = browser.new_page()
                page.set_default_timeout(90000)
                check(
                    page,
                    f"http://127.0.0.1:{server.server_port}/",
                    args.capture,
                    not archive,
                )
            finally:
                browser.close()
                server.shutdown()


if __name__ == "__main__":
    main()
