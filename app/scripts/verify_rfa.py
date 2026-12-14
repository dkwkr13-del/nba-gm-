"""실제 7월 시장에서 오퍼시트를 보내고 받는다. 접수·마감·보관·이적과 잔류를 점검한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect

from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    click, loc = page.click, page.locator
    banner = loc(".rfa-urgent-banner")
    match = loc('[id^="btn-match-rfa-"]')
    decline = loc('[id^="btn-decline-rfa-"]')
    panel = loc("#fa-proposal")
    clock = loc("#rfa-clock")
    deadline = loc("#rfa-deadline")
    send = loc("#btn-submit-fa-offer")

    # verify()가 생성한 격리 프로필의 첫 슬롯만 장면 전환에 재사용한다.
    def replace(dialog):
        if (
            dialog.type == "confirm"
            and dialog.message.startswith("슬롯 1의 ")
            and dialog.message.endswith(" 파일로 교체할까요?")
        ):
            dialog.accept()
        else:
            errors.append(dialog.message)
            dialog.dismiss()

    page.on("dialog", replace)

    def open_market(path):
        page.goto(url)
        import_game(page, path, 1)
        click("#tab-fa")

    def choose(name):
        loc("#input-fa-search").fill(name)
        loc(".fa-workspace table tbody tr").filter(has_text=name).first.click()
        expect(panel).to_contain_text(name)

    def sign(name, salary):
        choose(name)
        panel.locator('[data-exception="non_tax_mle"]').click()
        expect(panel.locator('[data-exception="two_way"]')).to_be_disabled()
        years = panel.get_by_role("slider", name="계약 기간")
        years.press("End")
        expect(years).to_have_value("4")
        loc("#direct-salary").fill(str(salary))
        panel.get_by_role("button", name="플레이어 옵션 (PO)", exact=True).click()
        expect(send).to_be_enabled()
        send.click()
        expect(loc(".toast")).to_contain_text("오퍼시트 서명 완료")
        expect(send).to_be_disabled()
        expect(clock).to_contain_text("매칭 대기")

    def verify_result(file, name, team, date, bidder=None):
        current = json.loads(file.read_bytes())["state"]
        market = current["freeAgency"]
        done = [r for r in market["completedSignings"] if r["faName"] == name]
        assert len(done) == 1, done
        result = done[0]
        assert (result["teamId"], result["date"]) == (team, date), result
        assert bool(result.get("wasRfaMatch")) == bool(bidder)
        assert all(f["name"] != name for f in current["freeAgents"])
        assert all(o["faId"] != result["faId"] for o in market["offers"])
        roster = [
            (t["id"], p)
            for t in current["teams"]
            for p in t["players"]
            if p["name"] == name
        ]
        assert len(roster) == 1 and roster[0][0] == team
        hist = roster[0][1]["contractHistory"][-1]
        assert hist["offerSheet"] and hist.get("matchedBidder") == bidder
        print(name, team, date, bidder, flush=True)

    start = samples / "11-match.json"
    name = "Scoot Henderson"
    with TemporaryDirectory() as folder_tmp:
        tmp = Path(folder_tmp)
        open_market(start)
        expect(banner).to_contain_text(name)
        expect(banner).to_contain_text("2027-07-07 23:59 ET")
        expect(banner).to_contain_text("$44,127,068")
        expect(banner).to_contain_text("1년간 MEM 이적 금지")
        expect(match).to_be_enabled()
        expect(decline).to_be_enabled()
        check_sizes(page, banner, folder, "176-match")
        click("#btn-fa-finish")
        expect(loc(".toast")).to_contain_text("매칭")
        match.click()
        expect(banner).to_have_count(0)
        expect(loc(".toast")).to_contain_text("7월 6일 발효 예정")
        pending = export_game(page, tmp, "por", "POR")
        signed = json.loads(pending.read_bytes())["state"]
        assert signed["currentDate"] == "2027-07-03"
        who = next(f["id"] for f in signed["freeAgents"] if f["name"] == name)
        bids = [o for o in signed["freeAgency"]["offers"] if o["faId"] == who]
        assert len(bids) == 1 and bids[0]["status"] == "verbal_agreed"
        assert bids[0]["teamId"] == "POR" and bids[0]["matchedBidder"] == "MEM"
        del signed
        open_market(pending)
        expect(banner).to_have_count(0)
        click("#btn-fa-moratorium-lift")
        verify_result(
            export_game(page, tmp, "matched", "POR"), name, "POR", "2027-07-06", "MEM"
        )

        open_market(start)
        decline.click()
        expect(banner).to_have_count(0)
        click("#btn-fa-moratorium-lift")
        verify_result(
            export_game(page, tmp, "declined", "POR"), name, "MEM", "2027-07-06"
        )

        open_market(start)
        click("#btn-fa-day-5")
        expect(banner).to_contain_text("오늘이 마지막 날")
        expect(match).to_be_enabled()
        expect(banner).to_contain_text("선택 즉시 발효")
        click("#btn-fa-day-1")
        expect(banner).to_have_count(0)
        verify_result(
            export_game(page, tmp, "passed", "POR"), name, "MEM", "2027-07-08"
        )

        start = samples / "11-market.json"
        name = "Dereck Lively II"
        open_market(start)
        sign(name, 15_391_521)
        expect(deadline).to_contain_text("2027-07-07 23:59 ET")
        expect(clock).to_contain_text("모라토리엄")
        click("#btn-fa-day-5")
        expect(deadline).to_contain_text("2027-07-07 23:59 ET")
        click("#btn-fa-day-1")
        verify_result(
            export_game(page, tmp, "dallas", "ATL"), name, "DAL", "2027-07-07", "ATL"
        )

        open_market(start)
        click("#btn-fa-moratorium-lift")
        name = "Ernest Udeh Jr."
        choose(name)
        expect(deadline).to_contain_text("2027-07-08 23:59 ET")
        expect(loc("#rfa-am")).to_have_count(0)
        click("#btn-fa-day-1")
        expect(deadline).to_contain_text("2027-07-09 23:59 ET")
        expect(clock).to_contain_text("경력 1~2년 첫해 상한")
        click("#rfa-am")
        expect(deadline).to_contain_text("2027-07-08 23:59 ET")
        click("#rfa-pm")
        expect(deadline).to_contain_text("2027-07-09 23:59 ET")
        check_sizes(page, panel, folder, "175-sheet")
        # 선수를 다시 골랐을 때는 기본 접수인 오후로 되돌아간다.
        choose(name)
        click("#rfa-am")
        panel.locator('[data-exception="non_tax_mle"]').click()
        panel.get_by_role("slider", name="계약 기간").press("End")
        loc("#direct-salary").fill("5822884")
        panel.get_by_role("button", name="플레이어 옵션 (PO)", exact=True).click()
        send.click()
        expect(clock).to_contain_text("정오 전 접수")
        expect(loc("#rfa-pm")).to_have_count(0)
        pending = export_game(page, tmp, "morning", "ATL")
        open_market(pending)
        choose(name)
        expect(deadline).to_contain_text("2027-07-08 23:59 ET")
        expect(clock).to_contain_text("정오 전 접수")
        click("#btn-fa-day-1")
        verify_result(
            export_game(page, tmp, "atlanta", "ATL"), name, "ATL", "2027-07-08"
        )
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "RFA", samples=True)
