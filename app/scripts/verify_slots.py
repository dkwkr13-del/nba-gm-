"""같은 주소의 두 임시 탭에서 저장 목록과 잘못된 백업 거부를 검사한다."""

from json import dumps
from time import perf_counter
from playwright.sync_api import expect
from ui_check import verify


def run(page, url, folder, errors):
    page.set_default_timeout(60000)
    # 저장소의 내용과 반환값은 건드리지 않고 각 읽기·쓰기 요청만 센다.
    page.add_init_script("""
      window.slotCalls={};
      for(const op of ['put','add','delete','getAll','get','openCursor']){
        const proto=IDBObjectStore.prototype;
        const fn=proto[op];
        proto[op]=function(...args){
          if(this.name==='saves') window.slotCalls[op]=(window.slotCalls[op]||0)+1;
          return fn.apply(this,args);
        }
      }
    """)
    page.goto(url)
    page.click("#select-team-bos")
    page.click("#btn-open-save")
    page.locator("#btn-load-slot-0").wait_for()
    page.evaluate("window.slotCalls={}")
    start = perf_counter()
    for slot in (1, 2, 3, 4, 5):
        page.click(f"#btn-save-slot-{slot}")
        expect(page.locator(".toast")).to_contain_text(
            f"슬롯 {slot}에 저장 완료", timeout=60000
        )
    first = page.evaluate("window.slotCalls")
    print(
        "수동 슬롯 다섯 개", first, round(perf_counter() - start, 2), "초", flush=True
    )
    assert first == {"put": 5}, first
    page.reload()
    page.click("#btn-open-load-from-select")
    expect(page.locator('[id^="btn-load-slot-"]')).to_have_count(6, timeout=60000)
    opened = page.evaluate("window.slotCalls")
    assert opened.get("openCursor") and not opened.get("getAll"), opened

    other = page.context.new_page()
    other.set_default_timeout(60000)
    other.on("pageerror", lambda e: errors.append(str(e)))
    other.goto(url)
    other.click("#btn-open-load-from-select")
    expect(other.locator('[id^="btn-load-slot-"]')).to_have_count(6, timeout=60000)
    page.evaluate("window.slotCalls={}")
    page.on("dialog", lambda dialog: dialog.accept())
    # 파일 교체를 승인해도 손상본이면 기존 진행을 보존한다.
    page.get_by_label("가져올 슬롯").select_option("3")
    broken = {"meta": {}, "state": {"userTeamId": "BOS", "teams": []}}
    page.locator("input[type=file]").set_input_files(
        {
            "name": "broken.json",
            "mimeType": "application/json",
            "buffer": dumps(broken).encode(),
        }
    )
    expect(page.locator(".toast")).to_contain_text("기존 슬롯은 유지", timeout=30000)
    assert page.evaluate("window.slotCalls") == {}
    expect(page.locator("#btn-load-slot-3").locator("xpath=../..")).to_contain_text(
        "BOSTON CELTICS"
    )
    page.click("#btn-del-slot-4")
    expect(page.locator("#btn-load-slot-4")).to_have_count(0, timeout=30000)
    expect(other.locator("#btn-load-slot-4")).to_have_count(0, timeout=30000)
    assert page.evaluate("window.slotCalls") == {"delete": 1}
    page.click("#btn-load-slot-3")
    page.click("#btn-open-save")
    page.click("#btn-save-slot-4")
    expect(other.locator("#btn-load-slot-4")).to_be_visible(timeout=30000)
    expect(other.locator("#btn-load-slot-4").locator("xpath=../..")).to_contain_text(
        "BOSTON CELTICS"
    )
    other.close()
    assert not errors, errors
    print(
        "두 탭의 슬롯 4 삭제·다시 저장과 슬롯 3 보존",
        page.evaluate("window.slotCalls"),
        flush=True,
    )


if __name__ == "__main__":
    verify(run, "장기 저장 목록")
