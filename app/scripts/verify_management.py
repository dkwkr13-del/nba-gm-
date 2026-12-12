"""새 커리어에서 거래, 재정, 관계 화면을 직접 조작한다."""
from ui_check import verify
from playwright.sync_api import expect

def management(page, url, folder, errors):
    page.set_default_timeout(9500)
    click=page.click
    page.goto(url)
    click('#select-team-bos')
    def shot(selector,name):
        el=page.locator(selector).first
        el.wait_for()
        page.mouse.move(5,5)
        page.locator('.toast').wait_for(state='hidden')
        if folder:el.screenshot(path=folder/(name+'.png'))
        for w in [320,390,768,980,1280]:
            page.set_viewport_size({'width':w,'height':930})
            dims=el.evaluate('(x)=>[x.clientWidth,x.scrollWidth,x.getBoundingClientRect().right,document.documentElement.scrollWidth]')
            print(name,w,dims,flush=True)
            assert dims[1]<=dims[0]+1 and dims[2]<=w+1,(w,dims)
            if w==390 and folder:el.screenshot(path=folder/(name+'-mobile.png'))
        page.set_viewport_size({'width':1500,'height':1130})
    click('#tab-trade')
    click('#subtab-trade-machine')
    click('#btn-trade-mode-4')
    for k,t in [('b','CHI'),('c','DET'),('d','IND')]:
        page.locator('#select-trade-partner-'+k).select_option(t)
    page.locator('.pick-route-chip[title="BOS 원픽 · 2030 1R"] .dest-pill').first.click()
    page.locator('select[aria-label="2030년 보호"]').select_option('10')
    click('.pk-roll')
    page.locator('select[aria-label="2031년 보호"]').select_option('5')
    click('#pk-create')
    page.locator('#pk-year').select_option('2027')
    order=page.locator('.pk-recipient')
    expect(order).to_have_count(4)
    for i,t in enumerate(['CHI','DET','IND','BOS']):order.nth(i).select_option(t)
    page.locator('.pk-split select').first.select_option('5')
    expect(page.locator('.pk-split')).to_contain_text('BOS 보호')
    shot('.pk-design','59-swap')
    click('#tab-picks')
    shot('.pk-ledger','59-ledger')
    assert not errors,errors

if __name__=='__main__':
    verify(management,'management')
