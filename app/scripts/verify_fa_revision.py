"""같은 7월 1일 시장에서 MLE로 역제안을 정확히 옮기고 구두 합의부터 정식 계약까지 확인한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import import_game, export_game
from ui_check import verify
from verify_world import check_sizes

PLAYER = "Noah Clowney"
FIRST = 13_082_793
REVISED = 14_652_728


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    page.goto(url)
    click, loc = page.click, page.locator
    src = samples / "11-market.json"
    import_game(page, src, 1)

    def choose():
        click("#tab-fa")
        loc("#input-fa-search").fill(PLAYER)
        loc(".fa-workspace table tbody tr").filter(has_text=PLAYER).first.click()

    choose()
    panel = loc("#fa-proposal")
    submit = loc("#btn-submit-fa-offer")
    counter = loc("#fa-counter")
    apply = loc("#btn-apply-agent")
    raw = loc("#direct-salary")
    years = panel.get_by_role("slider", name="계약 기간")
    po = panel.get_by_role("button", name="플레이어 옵션 (PO)", exact=True)
    mle = panel.locator('[data-exception="non_tax_mle"]')
    mle.click()
    expect(years).to_have_value("3")
    expect(raw).to_have_value(str(FIRST))
    # 이전 저장을 다시 읽어 화면의 조건 변경과 실제 서명을 구분한다.
    with TemporaryDirectory() as folder_tmp:
        tmp = Path(folder_tmp)
        submit.click()
        expect(counter).to_contain_text("$14,652,728")
        expect(apply).to_be_enabled()
        path = export_game(page, tmp, "first", "ATL")
        opened = json.loads(path.read_bytes())["state"]
        who = next(f["id"] for f in opened["freeAgents"] if f["name"] == PLAYER)

        def bid(state):
            offers = [
                o
                for o in state["freeAgency"]["offers"]
                if o["faId"] == who and o["teamId"] == "ATL"
            ]
            assert len(offers) == 1
            return offers[0]

        assert (
            bid(opened)["status"] == "pending"
            and bid(opened)["firstYearSalary"] == FIRST
        )
        page.reload()
        import_game(page, path, 2)
        choose()
        panel.locator('[data-exception="vet_min"]').click()
        expect(apply).to_be_disabled()
        expect(counter).to_contain_text("최대 계약 기간은 2년")
        expect(counter).to_contain_text("선택하면")
        mle.click()
        expect(apply).to_be_enabled()
        raw.fill("")
        expect(submit).to_be_disabled()
        apply.click()
        expect(raw).to_have_value(str(REVISED))
        expect(years).to_have_value("4")
        expect(po).to_have_attribute("aria-pressed", "true")
        expect(submit).to_be_enabled()
        expect(apply).to_be_disabled()
        expect(apply).to_contain_text("조건 반영 완료")
        expect(counter).to_contain_text("제안서에 요청 조건을 반영")
        check_sizes(page, panel, folder, "174-revision")
        drawn = json.loads(export_game(page, tmp, "drawn", "ATL").read_bytes())["state"]
        assert bid(drawn) == bid(opened)
        del drawn, opened
        submit.click()
        expect(loc(".toast")).to_contain_text("구두 합의 완료")
        expect(counter).to_have_count(0)
        expect(submit).to_be_disabled()
        expect(panel).to_contain_text("구두 합의 또는 오퍼시트 매칭이 진행 중")
        agreed = export_game(page, tmp, "agreed", "ATL")
        current = json.loads(agreed.read_bytes())["state"]
        offer = bid(current)
        assert offer["status"] == "verbal_agreed" and not offer.get("awaitingRevision")
        assert (
            offer["firstYearSalary"] == REVISED
            and offer["years"] == 4
            and offer["option"] == "PO"
            and not offer["hasNtc"]
        )
        assert current["freeAgency"]["teamExceptions"]["ATL"]["nonTaxMleUsed"] == 0
        page.reload()
        import_game(page, agreed, 3)
        choose()
        expect(submit).to_be_disabled()
        expect(counter).to_have_count(0)
        click("#btn-fa-moratorium-lift")
        expect(loc("#btn-fa-moratorium-lift")).to_have_count(0, timeout=75000)
        result = json.loads(export_game(page, tmp, "final", "ATL").read_bytes())[
            "state"
        ]
        assert result["currentDate"] == "2027-07-06"
        signed = [
            (t["id"], p["salary"], p["contract"])
            for t in result["teams"]
            for p in t["players"]
            if p["name"] == PLAYER
        ]
        assert (
            len(signed) == 1
            and signed[0][:2] == ("ATL", REVISED)
            and "PO" in signed[0][2]
        ), signed
        assert result["freeAgency"]["teamExceptions"]["ATL"]["nonTaxMleUsed"] == REVISED
        assert not any(o["faId"] == who for o in result["freeAgency"]["offers"])
        print("7월 1일", FIRST, "→ 7월 6일", signed, flush=True)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "FA 역제안", samples=True)
