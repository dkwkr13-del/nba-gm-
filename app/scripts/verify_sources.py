"""실제 브라우저에서 출처, 계산에 쓰는 금액과 커리어 원장을 대조한다."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(45000)
    page.goto(url)
    click = page.click
    click("#select-team-bos")
    click("#tab-finance")
    page.locator("#fn-business").wait_for()
    assert page.locator("#fn-audit").count() == 1, "계약 자료 대조 화면이 필요합니다"
    click("#fn-business")
    taxes = page.locator("#fn-taxes")
    expect(taxes).to_contain_text("반복 납부")
    expect(taxes.locator(".fn-stats>div")).to_have_count(4)
    expect(taxes).to_contain_text("2022–23")
    expect(taxes).to_contain_text("공개 기록")
    check_sizes(page, taxes, folder, "121-tax")
    click("#fn-apron")
    ap = page.locator("#ap-desk")
    page.select_option("#ap-club", "GSW")
    expect(ap.locator("#ap-room2")).to_have_text("$347,569 여유")
    page.select_option("#ap-exit", "gsw-moses-moody")
    page.fill("#ap-receive", "12,500,000")
    expect(ap.locator("#ap-outgoing")).to_have_text("$13,000,000")
    expect(ap.locator("#ap-room2")).to_have_text("$847,569 여유")
    check_sizes(page, ap, folder, "138-scenario")
    click("#ap-year-1")
    expect(ap.locator("#ap-extra")).to_have_text("$574,075")
    expect(ap.locator("#ap-receive")).to_have_value("")
    expect(ap.locator("#ap-exit")).to_have_value("")
    click("#ap-year-0")
    page.select_option("#ap-club", "DEN")
    expect(ap.locator("#ap-total")).to_have_text("$225,078,012")
    expect(ap.locator("#ap-extra")).to_have_text("$5,617,500")
    expect(ap.locator('[data-player="den-aaron-gordon"]')).to_contain_text(
        "$31,978,037"
    )
    check_sizes(page, ap, folder, "137-apron")
    page.fill("#ap-receive", "-42")
    expect(ap.locator("[role=alert]")).to_be_visible()
    click("#ap-reset")
    expect(ap.locator("#ap-receive")).to_have_value("")
    click("#fn-audit")
    node = page.locator("#audit-desk")
    page.fill("#au-search", "Derrick White")
    expect(node).to_contain_text("30,348,000")
    expect(node).to_contain_text("28,458,000")
    expect(node).to_contain_text("1,890,000")
    page.fill("#au-search", "")
    click('[data-asset="bos-derrick-white"]')
    check_sizes(page, node, folder, "111-contracts")
    page.select_option("#au-team", "")
    page.fill("#au-search", "Cam Thomas")
    click('[data-asset="uta-cam-thomas"]')
    terms = node.locator("#au-trade-terms")
    expect(terms).to_contain_text("2026-11-30")
    expect(terms).to_contain_text("2027-02-28")
    expect(terms).to_contain_text("게임 시작일보다 늦은 서명")
    page.fill("#au-search", "")
    assert page.locator('#au-filter option[value="unresolved"]').count(), (
        "계약표 판단 보류 필터"
    )
    page.select_option("#au-filter", "ranked")
    expect(node.locator("[data-asset]")).to_have_count(426)
    page.select_option("#au-filter", "ambiguous")
    expect(node.locator("[data-asset]")).to_have_count(12)
    click('[data-asset="bkn-julius-randle"]')
    ranks = node.locator("#au-ranking")
    expect(ranks).to_contain_text("$33,333,334")
    expect(ranks).to_contain_text("$33,333,333")
    expect(ranks).to_contain_text("판단 제외")
    expect(node.locator("#au-impact")).to_have_count(0)
    page.select_option("#au-filter", "rankChange")
    expect(node.locator("[data-asset]")).to_have_count(15)
    click('[data-asset="bkn-keon-ellis"]')
    expect(node).to_contain_text("총액은 같습니다")
    expect(ranks).to_contain_text("$9,000,000")
    expect(node.locator("#au-espn")).to_contain_text("미표기")
    click('[data-asset="cha-coby-white"]')
    expect(ranks).to_contain_text("81위")
    expect(ranks).to_contain_text("$26,811,593")
    expect(
        node.locator('a[href="https://www.espn.com/nba/salaries/_/page/3"]')
    ).to_have_count(1)
    impact = node.locator("#au-impact")
    for number in ["$164,609,106", "$168,581,193", "$351,894 여유", "$3,620,193 초과"]:
        expect(impact).to_contain_text(number)
    check_sizes(page, node, folder, "167-ranking")
    click('[data-asset="hou-tari-eason"]')
    expect(node.locator("#au-unresolved")).to_contain_text("추정")
    expect(node.locator("#au-unresolved")).to_contain_text("$60,000")
    page.select_option("#au-filter", "unresolved")
    expect(node.locator("[data-asset]")).to_have_count(10)
    click('[data-asset="tor-kawhi-leonard"]')
    expect(node).to_contain_text("총액은 같습니다")
    click('[data-asset="dal-pj-washington"]')
    expect(node.locator("#au-unresolved")).to_contain_text("$88,762,437")
    expect(node.locator("#au-unresolved")).to_contain_text("$88,762,440")
    check_sizes(page, node, folder, "127-conflict")
    click('[data-asset="hou-isaiah-crawford"]')
    expect(node.locator("#au-unresolved")).to_contain_text("$90")
    expect(node.locator("#au-deal")).to_contain_text("$11,274,781")
    for value, count in [
        ("deal", 78),
        ("bonus", 30),
        ("minimum", 28),
        ("projection", 4),
        ("mutual", 6),
        ("second", 9),
    ]:
        page.select_option("#au-filter", value)
        expect(node.locator("[data-asset]")).to_have_count(count)
    click('[data-asset="den-trevon-brazile"]')
    expect(node.locator("#au-deal")).to_contain_text("4년")
    expect(node.locator("#au-deal")).to_contain_text("$9,264,648")
    expect(node.locator("#au-deal")).to_contain_text("팀 옵션")
    check_sizes(page, node, folder, "133-contract")
    page.select_option("#au-filter", "minimum")
    click('[data-asset="den-demar-derozan"]')
    expect(node.locator("#au-deal")).to_contain_text("$3,876,529")
    expect(node.locator("#au-deal")).to_contain_text("$1,427,108")
    page.select_option("#au-filter", "mutual")
    click('[data-asset="bos-payton-pritchard"]')
    expect(node.locator("#au-deal")).to_contain_text("양측 옵션")
    expect(node).to_contain_text("한쪽만 행사")
    check_sizes(page, node, folder, "134-mutual")
    page.select_option("#au-filter", "projection")
    click('[data-asset="sas-victor-wembanyama"]')
    expect(terms).to_contain_text("2026-07-10")
    expect(terms).to_contain_text("신인 연장")
    expect(terms).to_contain_text("송출 인정 $16,868,246")
    expect(terms).to_contain_text("영입 매칭 $44,470,900")
    check_sizes(page, node.locator(".au-info"), folder, "158-window")
    expect(node.locator("#au-deal")).to_contain_text("25%")
    expect(node.locator("#au-deal")).to_contain_text("$255,200,000")
    expect(node).to_contain_text("로즈")
    check_sizes(page, node, folder, "135-extension")
    click('[data-asset="phx-devin-booker"]')
    expect(node.locator("#au-projected-total")).to_have_text("$137,492,882")
    page.locator("#au-slider").press("Home")
    expect(node.locator("#au-projection .applied")).to_contain_text("105%")
    expect(node.locator("#au-projected-total")).to_have_text("$133,257,180")
    page.locator("#au-slider").press("End")
    expect(node.locator("#au-projection .applied")).to_contain_text("35%")
    expect(node.locator("#au-projected-total")).to_have_text("$145,310,847")
    click("#au-projection button")
    expect(node.locator("#au-projected-total")).to_have_text("$137,492,882")
    check_sizes(page, node, folder, "139-max")
    page.select_option("#au-filter", "bonus")
    click('[data-asset="mil-kyle-kuzma"]')
    expect(node.locator("#au-deal")).to_contain_text("$633,333")
    expect(node.locator("#au-deal")).to_contain_text("$425,000")
    expect(node.locator("#au-deal")).to_contain_text("$2,575,000")
    check_sizes(page, node, folder, "140-kicker")
    page.select_option("#au-filter", "deal")
    click('[data-asset="phx-dillon-brooks"]')
    expect(node.locator("#au-deal")).to_contain_text("$1,000,000")
    expect(node.locator("#au-unresolved")).to_have_count(0)
    expect(node.locator("#au-espn")).to_contain_text("공개 기본급과 일치")
    page.select_option("#au-filter", "moved")
    expect(node.locator("[data-asset]")).to_have_count(4)
    click('[data-asset="bkn-michael-porter-jr"]')
    expect(node).to_contain_text("2026-12-11")
    expect(node).to_contain_text("NOP")
    expect(node).to_contain_text("BKN")
    page.select_option("#au-filter", "correction")
    expect(node.locator("[data-asset]")).to_have_count(53)
    click('[data-asset="lal-luka-doncic"]')
    expect(node.locator("#au-limit")).to_contain_text("$49,488,300")
    expect(node.locator("#au-limit")).to_contain_text("$48,299,643")
    expect(node.locator("#au-espn")).to_contain_text("$49,500,000")
    expect(node.locator('.au-refs a[href$=".pdf"]')).to_have_count(1)
    check_sizes(page, node, folder, "130-limit")
    page.select_option("#au-filter", "precision")
    expect(node.locator("[data-asset]")).to_have_count(98)
    click('[data-asset="phi-vj-edgecombe"]')
    expect(node.locator("#au-precision")).to_contain_text("$15,445,878")
    expect(node.locator("#au-precision")).to_contain_text("$15,445,727")
    page.select_option("#au-filter", "restored")
    expect(node.locator("[data-asset]")).to_have_count(4)
    click('[data-asset="nop-aj-johnson"]')
    expect(node.locator("#au-selection")).to_contain_text("2024 R1 #23")
    expect(node).to_contain_text("거절")
    expect(node).to_contain_text("$5,493,393")
    check_sizes(page, node, folder, "131-options")
    page.select_option("#au-filter", "espn")
    expect(node.locator("[data-asset]")).to_have_count(322)
    page.fill("#au-search", "Ronald Holland")
    expect(node.locator("#au-espn")).to_contain_text("Ronald Holland II")
    page.fill("#au-search", "")
    page.select_option("#au-filter", "correction")
    click('[data-asset="uta-keyonte-george"]')
    expect(node).to_contain_text("155,000,000")
    check_sizes(page, node, folder, "112-extension")
    page.select_option("#au-filter", "added")
    expect(node.locator("[data-asset]")).to_have_count(3)
    click('[data-asset="ind-quenton-jackson"]')
    expect(node).to_contain_text("275,000")
    page.select_option("#au-filter", "declined")
    expect(node).to_contain_text("2026-06-29")
    expect(node).to_contain_text("검증 명단 제외")
    click("#au-charges")
    page.select_option("#au-charge-club", "MIL")
    expect(node).to_contain_text("21,311,053")
    expect(node).to_contain_text("2029–30")
    check_sizes(page, node, folder, "118-stretch")
    page.select_option("#au-charge-club", "ORL")
    expect(node).to_contain_text("8,000,000")
    expect(node).to_contain_text("2,449,421")
    check_sizes(page, node, folder, "119-dead")
    page.select_option("#au-charge-club", "SAC")
    expect(node).to_contain_text("646,088")
    expect(node).to_contain_text("2,139,724")
    page.select_option("#au-charge-club", "BOS")
    expect(node).to_contain_text("기존 방출 비용 없음")
    click("#au-cap")
    expect(node).to_contain_text("164,961,000")
    expect(node).to_contain_text("221,686,000")
    expect(node.locator('a[href*="pr.nba.com/2026-27-salary-cap"]')).to_have_count(1)
    check_sizes(page, node, folder, "113-cap")
    expect(node).to_contain_text("반복 납부 대상 · 7구단")
    click("#tab-picks")
    box = page.locator("#pk-freeze")
    expect(box).to_contain_text("2032년 1라운드")
    expect(box).to_contain_text("기준 이하 1/3회")
    check_sizes(page, page.locator(".pk-ledger"), folder, "122-frozen")
    click("#pk-audit")
    page.select_option("#au-team", "")
    expect(node.locator(".au-metrics")).to_contain_text("343장")
    expect(node.locator(".au-metrics")).to_contain_text("77장")
    click("#au-review summary")
    expect(node.locator("#au-review")).to_contain_text("1,720,320")
    for category, count in [
        ("more", 49),
        ("less", 8),
        ("interpret", 4),
        ("transfer", 5),
        ("constrained", 2),
        ("date", 4),
        ("both", 5),
    ]:
        click('[data-group="' + category + '"]')
        expect(node.locator("[data-asset]")).to_have_count(count)
    click('[data-asset="PHI:2027:2"]')
    expect(node.locator("#au-gap")).to_contain_text("양쪽에 다른 후보")
    expect(node.locator("#au-gap")).to_contain_text("PHI")
    expect(node.locator("#au-gap")).to_contain_text("LAC")
    check_sizes(page, node, folder, "136-gaps")
    click("#au-review summary")
    page.select_option("#au-filter", "restricted321")
    expect(node.locator("[data-asset]")).to_have_count(2)
    click('[data-asset="BOS:2028:2"]')
    expect(node).to_contain_text("46순위로 고정")
    click("#au-open-path")
    expect(node.locator("[data-example]")).to_have_count(2)
    click('[data-example="NYK"]')
    expect(node.locator("[data-recipient]")).to_contain_text("NYK 수령")
    click('[data-asset="DEN:2029:2"]')
    expect(node).to_contain_text("3년 연속")
    click("#au-open-path")
    expect(node.locator("[data-example]")).to_have_count(1)
    expect(node.locator("[data-recipient]")).to_contain_text("CHA 수령")
    page.select_option("#au-filter", "lost")
    expect(node.locator("[data-asset]")).to_have_count(5)
    click('[data-asset="IND:2029:1"]')
    expect(node).to_contain_text("박탈")
    expect(node.locator("#au-open-path")).to_have_count(0)
    expect(node).to_contain_text("2026-09-02")
    check_sizes(page, node, folder, "114-forfeit")
    page.select_option("#au-filter", "")
    page.select_option("#au-year", "2028")
    click('[data-asset="LAC:2028:1"]')
    expect(node).to_contain_text("17~30")
    expect(node.locator('a[href*="nba.com/celtics"]')).to_have_count(1)
    check_sizes(page, node, folder, "115-swap")
    click('[data-asset="BKN:2028:1"]')
    expect(node).to_contain_text("PHI를 제외")
    expect(node.locator('a[href*="realgm.com"]')).to_have_count(1)
    click('[data-asset="BKN:2028:2"]')
    expect(node).to_contain_text("기준일 뒤에 변경")
    click('[data-asset="PHI:2028:1"]')
    click("#au-open-path")
    expect(node.locator("[data-example]")).to_have_count(6)
    for team in ("WAS", "BOS", "MIL", "BKN", "PHI", "PHX"):
        click(f'[data-example="{team}"]')
        expect(node.locator("[data-recipient]")).to_contain_text(team + " 수령")
        selected = node.locator(".au-replay tr[aria-current]")
        expect(selected).to_have_count(1)
        expect(selected.locator("td").nth(2)).to_have_text("PHI")
        expect(selected.locator("td").nth(3)).to_have_text(team)
    expect(node.locator(".au-replay tbody tr")).to_have_count(12)
    check_sizes(page, node.locator(".au-info"), folder, "126-example")
    click("#au-open-path")
    expect(node.locator("#au-path")).to_be_hidden()
    page.select_option("#au-year", "2031")
    click('[data-asset="TOR:2031:2"]')
    expect(node).to_contain_text("후속 거래 별도 반영")
    check_sizes(page, node, folder, "125-memphis")
    page.select_option("#au-year", "2032")
    click('[data-asset="NOP:2032:2"]')
    expect(node).to_contain_text("MEM")
    expect(node).to_contain_text("PHX")
    with TemporaryDirectory() as tmp:
        backup = export_game(page, samples or Path(tmp), "11-audit")
        original = json.loads(backup.read_bytes())
        clubs = original["state"]["teams"]
        assert (
            sum(
                bool(p.get("forfeit"))
                for t in clubs
                for p in t["picks"]["ledger"]["assets"]
            )
            == 5
        )
        assert sum(len(t["players"]) for t in clubs) == 525
        assert all(
            14 <= sum(not p["isTwoWay"] for p in t["players"]) <= 15 for t in clubs
        )

        def bonus(t):
            return sum(
                row.get("unlikely", 0)
                for p in t["players"]
                if not p["isTwoWay"]
                for row in p.get("salarySchedule", [])
                if row["year"] == 2026
            )

        assert sum(bonus(t) for t in clubs) == 43429384
        for t in clubs:
            amounts = [c["amounts"][0] for c in t["finance"]["charges"]]
            assert sum(amounts) == t["deadCap"]
            assert (
                sum(amounts)
                + sum(p["salary"] for p in t["players"] if not p["isTwoWay"])
                == t["payroll"]
            )
            if t["hardCap"]:
                assert t["payroll"] + bonus(t) <= (
                    209015000 if t["hardCap"] == "1st" else 221686000
                ), t["id"]
        minny = next(t for t in clubs if t["id"] == "MIN")
        assert (
            sum(p["salary"] for p in minny["players"] if not p["isTwoWay"])
            + minny["deadCap"]
            == minny["payroll"]
        )
        assert (
            next(p["salary"] for p in minny["players"] if p["id"] == "min-lamelo-ball")
            == 40770520
        )
        page.reload()
        import_game(page, backup, 3)
        click("#tab-picks")
        click("#pk-audit")
        expect(node).to_contain_text("420")
        actual = json.loads(export_game(page, Path(tmp), "roundtrip").read_bytes())
        assert [bonus(t) for t in actual["state"]["teams"]] == [bonus(t) for t in clubs]
        assert [t["picks"] for t in actual["state"]["teams"]] == [
            t["picks"] for t in clubs
        ]
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "sources", samples=True)
