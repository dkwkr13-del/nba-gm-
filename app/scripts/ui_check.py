"""배포용 HTML을 임시 Chromium에서 열어 오프시즌 주요 경로를 조작하고 캡처한다."""

from argparse import ArgumentParser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright


def verify(run, name, samples=False):
    args = ArgumentParser()
    args.add_argument("--chromium")
    args.add_argument("--capture", type=Path)
    if samples:
        args.add_argument("--samples", type=Path, help="테스트용 저장을 내보낼 폴더")
    opts = args.parse_args()
    if opts.capture:
        opts.capture.mkdir(parents=True, exist_ok=True)
    content = (Path(__file__).resolve().parents[1] / "dist-single/index.html").read_bytes()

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

    with HTTPServer(("127.0.0.1", 0), Handler) as srv, sync_playwright() as pw:
        Thread(target=srv.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=opts.chromium)
        context = browser.new_context(viewport={"width": 1500, "height": 1130})
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            run(
                page,
                "http://127.0.0.1:" + str(srv.server_port) + "/",
                opts.capture,
                errors,
                *([opts.samples] if samples else []),
            )
            print(name, "검증 통과")
        except Exception:
            if opts.capture:
                page.screenshot(path=opts.capture / (name + "-failure.png"))
            print(page.locator("body").inner_text()[:500], errors, flush=True)
            raise
        finally:
            context.close()
            browser.close()
            srv.shutdown()
