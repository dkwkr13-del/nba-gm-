"""배포용 HTML을 임시 Chromium에서 열어 오프시즌 주요 경로를 조작하고 캡처한다."""
from argparse import ArgumentParser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect,sync_playwright

def summer(page, url, folder, errors):
    page.set_default_timeout(15000)
    click=page.click
    page.goto(url)
    click('#select-team-bos')
    click('#tab-schedule')
    click('#btn-sim-reg-end')
    click('#tab-standings',timeout=120000)
    btn=page.locator('#btn-sim-playoff-round')
    btn.wait_for(timeout=120000)
    for _ in range(8):
        if not btn.is_visible():break
        btn.click()
    click('#tab-draft')
    click('#btn-start-lottery')
    click('#btn-sim-rest-draft')
    click('#btn-bulk-confirm')
    center=page.locator('#sl-center')
    center.wait_for()
    def snap(name):
        if folder:
            page.mouse.move(5,5)
            page.locator('.toast').wait_for(state='hidden')
            center.screenshot(path=folder/(name+'.png'))
    def mobile(name):
        for w in [320,360,390,768,980,1120,1280]:
            page.set_viewport_size({'width':w,'height':900})
            sizes=center.evaluate('(el)=>[el.clientWidth, el.scrollWidth, el.getBoundingClientRect().right, document.documentElement.scrollWidth]')
            print(name,w,sizes,flush=True)
            assert sizes[1]<=sizes[0]+1 and sizes[2]<=w+1,(w,sizes)
            if w==390:snap(name+'-mobile')
        page.set_viewport_size({'width':1500,'height':1130})
    for i in [1,7,12,16]:
        page.locator('.sl-candidate').nth(i).click()
        if i<9:page.locator('.sl-roles button').first.click()
        click('#sl-invite')
    click('#sl-next-6')
    snap('51-invite')
    mobile('51')
    click('#sl-auto-invites')
    snap('52-options')
    for button in page.locator('.sl-options .sl-section').all():
        button.locator('button').first.click()
    click('#sl-confirm-options')
    snap('53-roster')
    click('#sl-coach')
    click('#btn-live-quarter')
    click('#sl-save-live')
    page.wait_for_timeout(500)
    page.reload()
    click('#btn-open-load-from-select')
    click('#btn-load-slot-0')
    page.wait_for_selector('#btn-live-finish')
    if folder:page.screenshot(path=folder/'54-live.png')
    click('#btn-live-finish')
    click('#btn-live-commit')
    for _ in range(2):click('#sl-sim-game')
    expect(center).to_contain_text('4 / 5차전')
    click('#btn-open-save')
    click('#btn-save-slot-1')
    expect(page.locator('.toast')).to_contain_text('슬롯 1에 저장 완료')
    page.reload()
    click('#btn-open-load-from-select')
    click('#btn-load-slot-1')
    click('#tab-draft')
    expect(center).to_contain_text('4 / 5차전')
    snap('55-three')
    click('#sl-auto-all')
    expect(center).to_contain_text('48시간 남음')
    snap('56-review')
    mobile('56')
    if page.locator('#sl-offer-twoWay').count() and page.locator('#sl-offer-twoWay').is_enabled():
        click('#sl-offer-twoWay')
    click('#sl-next-12')
    snap('57-deal')
    for _ in range(3):click('#sl-next-12')
    expect(center).to_contain_text('75경기 종료')
    click('#sl-open-market')
    page.wait_for_selector('#btn-fa-day-5')
    click('#fa-delegate-fill')
    click('#tab-draft')
    page.locator('.sl-record summary').first.click()
    expect(page.locator('#sl-archive')).to_contain_text('75경기 종료')
    snap_archive=page.locator('#sl-archive')
    if folder:snap_archive.screenshot(path=folder/'58-archive.png')
    assert not errors,errors

if __name__=='__main__':
    args=ArgumentParser()
    args.add_argument('--chromium')
    args.add_argument('--capture',type=Path)
    opts=args.parse_args()
    content=(Path(__file__).resolve().parents[1]/'dist-single/index.html').read_bytes()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path!='/':
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length',str(len(content)))
            self.end_headers()
            self.wfile.write(content)
        def log_message(self,*args):pass
    with HTTPServer(('127.0.0.1',0),Handler) as srv, sync_playwright() as pw:
        Thread(target=srv.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=opts.chromium)
        page=browser.new_page(viewport={'width':1500,'height':1130})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        try:
            summer(page,'http://127.0.0.1:'+str(srv.server_port)+'/',opts.capture,errors)
            print('서머리그 및 저장 검증 통과')
        except Exception:
            if opts.capture:page.screenshot(path=opts.capture/'summer-failure.png')
            print(page.locator('body').inner_text()[:500],errors,flush=True)
            raise
        finally:
            browser.close()
            srv.shutdown()
