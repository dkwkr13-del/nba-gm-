"""실제 7월 개장 전후에 사인앤트레이드를 조회하고 두 구단의 명단과 장부를 검산한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect
from save_fixture import import_game, export_game
from ui_check import verify
from verify_world import check_sizes

PLAYER = "Grant Williams"


def run(page, url, folder, errors, samples):
    page.set_default_timeout(75000)
    page.goto(url)
    click = page.click
    loc = page.locator
    proposal = loc("#fa-proposal")
    submit = loc("#btn-submit-snt")

    def open_file(name, slot):
        path = samples / (name + ".json")
        state = json.loads(path.read_bytes())["state"]
        if not any(f["name"] == PLAYER for f in state["freeAgents"]):
            raise AssertionError(
                f"{state['currentDate']} 시장에 {PLAYER} 선수가 없습니다."
            )
        import_game(page, path, slot)
        click("#tab-fa")
        loc("#input-fa-search").fill(PLAYER)
        loc(".fa-workspace table tbody tr").filter(has_text=PLAYER).first.click()
        click("#btn-mode-snt")
        expect(submit).to_be_visible()
        for hidden in (
            "선수 관심도",
            "현재 가치",
            "보상 부족",
            "단장 승인",
            "바로 합의",
        ):
            assert hidden not in proposal.inner_text(), hidden
        return state

    before = open_file("moratorium", 1)
    expect(proposal).to_contain_text(before["freeAgency"]["moratoriumEndDate"])
    expect(submit).to_be_disabled()
    check_sizes(page, proposal, folder, "154-moratorium")
    page.reload()
    after = open_file("11-sign-trade", 2)
    # 저장 이관 시 누락된 선택 속성을 채울 수 있으므로 제출 직전의 재수출본과도 비교한다.
    with TemporaryDirectory() as tmp:
        loaded = json.loads(export_game(page, Path(tmp), "loaded", "ATL").read_bytes())[
            "state"
        ]
    for old, new in zip(after["teams"], loaded["teams"], strict=True):
        for field in ("id", "payroll", "picks", "finance", "hardCap"):
            assert old.get(field) == new.get(field), (field, new["id"])
        roster = lambda t: [(p["id"], p["salary"], p["contract"]) for p in t["players"]]
        assert roster(old) == roster(new)
    origin = next(f for f in after["freeAgents"] if f["name"] == PLAYER)["prevTeamId"]
    assert origin == "CHA"
    expect(proposal).to_contain_text("원소속팀 CHA")
    expect(loc("#snt-option")).to_be_disabled()
    expect(submit).to_be_disabled()
    proposal.get_by_role("checkbox", name="Corey Kispert 송출").check()
    pick = proposal.get_by_role("button", name="2029 2R CLE")
    pick.click()
    expect(pick).to_have_attribute("aria-pressed", "true")
    expect(submit).to_be_enabled()
    expect(proposal).to_contain_text("CBA 검산 통과")
    page.locator(".toast").wait_for(state="hidden")
    submit.click()
    decline = loc(".toast")
    expect(decline).to_be_visible()
    assert not any(
        w in decline.inner_text()
        for w in ("현재 가치", "선수 관심도", "수락선", "필요 점수")
    )
    expect(decline).to_contain_text("연평균 연봉은 희망액을 충족")
    expect(decline).not_to_contain_text("대비 낮습니다")
    reply = loc("#snt-reply")
    apply = loc("#snt-apply-reply")
    expect(reply).to_contain_text("4년 계약")
    expect(reply).to_contain_text("$15,815,141")
    expect(apply).to_be_enabled()
    check_sizes(page, reply, folder, "177-agent")
    print("3년 제안", reply.inner_text(), flush=True)
    expect(submit).to_be_enabled()

    with TemporaryDirectory() as tmp:
        refused_bytes = export_game(page, Path(tmp), "refused", "ATL").read_bytes()
        refused = json.loads(refused_bytes)["state"]
        for k in ("teams", "freeAgents", "freeAgency", "leagueTrades", "currentDate"):
            assert refused[k] == loaded[k], k
        replies = [
            c for c in refused["wire"]["cards"] if c["id"].startswith("snt-reply/")
        ]
        assert len(replies) == 1 and replies[0]["scope"] == "ATL"
        assert replies[0]["counter"] == dict(
            years=4, firstYearSalary=15_815_141, option="PO"
        )
        assert replies[0]["deadline"] == "2027-07-11"
        assert "playerInterest" not in replies[0]
        del refused, loaded

    apply.click()
    expect(apply).to_be_disabled()
    expect(loc("#snt-salary")).to_have_value("15815141")
    expect(proposal).to_contain_text("$2,765,141")
    expect(proposal.get_by_role("checkbox", name="Corey Kispert 송출")).to_be_checked()
    expect(loc("#snt-option")).to_have_attribute("aria-pressed", "true")
    expect(pick).to_have_attribute("aria-pressed", "true")
    expect(submit).to_be_enabled()
    raw = loc("#snt-salary")
    market_player = next(f for f in after["freeAgents"] if f["name"] == PLAYER)
    asking = (market_player.get("shortMarket") or {}).get("ask") or market_player[
        "askingSalary"
    ]
    raw.fill(str(asking))
    expect(raw).to_have_value(str(asking))
    expect(proposal).to_contain_text("$1,070,662")
    print("7월 6일 제시 시작액", asking, flush=True)
    for invalid in ("", "-5000000", "10000000000", "13.6M", "18,35,000"):
        raw.fill(invalid)
        expect(raw).to_have_attribute("aria-invalid", "true")
        expect(submit).to_be_disabled()
    raw.fill("18,350,000")
    page.get_by_role("button", name="S&T 25만 달러 올리기").click()
    expect(raw).to_have_value("18600000")
    page.get_by_role("button", name="S&T 25만 달러 내리기").click()
    expect(raw).to_have_value("18350000")
    expect(proposal).to_contain_text("CHA 송출 인정액 · BYC")
    expect(proposal).to_contain_text("$14,265,750")
    expect(proposal).to_contain_text("$1,215,750")
    expect(submit).to_be_enabled()
    check_sizes(page, proposal, folder, "155-terms")
    submit.click()
    expect(loc(".toast")).to_contain_text("사인앤트레이드 성사")
    expect(loc(".fa-workspace")).to_contain_text("FA 협상이 끝났습니다")

    def balance(copy, salary=18_350_000, credit=1_215_750):
        def team(key):
            return next(t for t in copy["teams"] if t["id"] == key)

        assert not any(f["name"] == PLAYER for f in copy["freeAgents"])
        assert [
            t["id"] for t in copy["teams"] for p in t["players"] if p["name"] == PLAYER
        ] == ["ATL"]
        assert [
            t["id"]
            for t in copy["teams"]
            for p in t["players"]
            if p["name"] == "Corey Kispert"
        ] == [origin]
        assert [
            t["id"]
            for t in copy["teams"]
            for a in t["picks"]["ledger"]["assets"]
            if a["id"] == "CLE:2029:2"
        ] == [origin]
        assert team("ATL")["hardCap"] == "1st"
        assert team(origin)["hardCap"] == "2nd"
        assert (
            sum(
                a["snt"] and a["amount"] == credit
                for a in team(origin)["finance"]["tpe"]
            )
            == 1
        )
        schedule = next(p for p in team("ATL")["players"] if p["name"] == PLAYER)[
            "salarySchedule"
        ]
        assert len(schedule) == 4 and schedule[-1]["option"] == "PO"
        assert schedule[0]["salary"] == schedule[0]["guaranteed"] == salary
        assert len(copy["leagueTrades"]) == min(120, len(after["leagueTrades"]) + 1)
        for t in (team("ATL"), team(origin)):
            assert t["payroll"] == t["deadCap"] + sum(
                p["salary"] for p in t["players"] if not p["isTwoWay"]
            )
        assert (
            sum(
                PLAYER in c["headline"] and "사인앤트레이드" in c["headline"]
                for c in copy["leagueTrades"]
            )
            == 1
        )

    with TemporaryDirectory() as tmp:
        signed = export_game(page, Path(tmp), "signed", "ATL")
        balance(json.loads(signed.read_bytes())["state"])
        page.reload()
        import_game(page, signed, 3)
        restored = export_game(page, Path(tmp), "restored", "ATL")
        balance(json.loads(restored.read_bytes())["state"])
        for slot, salary, credit in [
            (4, 15_815_141, 2_765_141),
            (5, 14_120_662, 1_070_662),
        ]:
            page.reload()
            start = Path(tmp) / "rejected.json"
            start.write_bytes(refused_bytes)
            import_game(page, start, slot)
            click("#tab-fa")
            loc("#input-fa-search").fill(PLAYER)
            loc(".fa-workspace table tbody tr").filter(has_text=PLAYER).first.click()
            click("#btn-mode-snt")
            expect(apply).to_be_disabled()
            expect(reply).to_contain_text("보상")
            kispert = proposal.get_by_role("checkbox", name="Corey Kispert 송출")
            kispert.check()
            pick.click()
            expect(apply).to_be_enabled()
            expect(reply).to_contain_text("$15,815,141")
            apply.click()
            if salary == 14_120_662:
                raw.fill(str(salary))
                expect(apply).to_be_enabled()
            expect(loc("#snt-option")).to_have_attribute("aria-pressed", "true")
            expect(pick).to_have_attribute("aria-pressed", "true")
            expect(kispert).to_be_checked()
            expect(proposal).to_contain_text(f"${credit:,}")
            submit.click()
            expect(loc(".toast")).to_contain_text("사인앤트레이드 성사")
            contract = export_game(page, Path(tmp), str(salary), "ATL")
            balance(json.loads(contract.read_bytes())["state"], salary, credit)
            print(salary, "예외", credit, flush=True)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "사인앤트레이드", samples=True)
