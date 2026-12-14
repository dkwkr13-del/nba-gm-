"""단일 검증 보고서의 그림, 그래프, 검색, 산식과 좁은 화면 표시를 확인한다."""

from argparse import ArgumentParser
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


def exercise_ranges(page, shots):
    loc = page.locator
    block = loc("#career-ranges")
    rows = loc("#range-data .range-row[data-count]")
    expect(block).to_be_visible()
    expect(rows).to_have_count(7)
    expect(rows.nth(5)).to_contain_text("미지명")
    expect(rows.nth(6)).to_contain_text("지명 전체")
    page.select_option("#range-mode", "generated")
    page.select_option("#range-year", "0")
    expect(loc("#roster-mode")).to_have_value("generated")
    expect(loc("#year-at")).to_have_value("0")
    expect(loc("#range-data")).to_contain_text("2027년 캠프")
    expect(rows.nth(5)).to_contain_text("1,600 / 1,600명")
    page.select_option("#range-metric", "mpg")
    expect(loc("#range-data .range-empty")).to_have_count(7)
    expect(loc("#range-data dd")).to_have_count(0)
    page.select_option("#roster-mode", "default")
    page.select_option("#year-at", "10")
    expect(loc("#range-mode")).to_have_value("default")
    expect(loc("#range-year")).to_have_value("10")
    reference = page.locator("#snapshot").evaluate(
        "e=>JSON.parse(e.textContent).ranges.filter(x=>x.mode==='default' && x.after_years===10)"
    )
    for group in ("before", "after", "holdout", "fresh", "long"):
        page.select_option("#range-version", group)
        sample = [r for r in reference if r["version"] == group]
        assert len(sample) == 7
        for key, base in (
            ("min", "n"),
            ("gp", "n"),
            ("missed", "n"),
            ("mpg", "played"),
            ("share", "active"),
            ("pay", "active"),
        ):
            page.select_option("#range-metric", key)
            drawn = rows.evaluate_all(
                """list=>list.map(e=>[+e.dataset.count,Array.from(e.querySelectorAll('dd'),d=>+d.innerText.replace(/[^0-9.]/g,''))])"""
            )
            expect(block.locator(".small-n")).to_have_count(
                sum(0 < r[base] < 10 for r in sample)
            )
            for row, (n, figures) in zip(sample, drawn, strict=True):
                assert n == row[base]
                assert len(figures) == (3 if n else 0)
                for p, val in zip([10, 50, 90], figures):
                    real = row[f"{key}_p{p}"]
                    tolerance = (
                        0.00501
                        if key == "share"
                        else 0.05001
                        if key in ("gp", "missed", "mpg")
                        else 0.50001
                    )
                    assert abs(val - real) <= tolerance, (group, key, p, val, real)
            assert not block.evaluate("el=>/NaN|undefined|Infinity/.test(el.innerText)")
    page.select_option("#range-version", "after")
    for width in [320, 375, 390, 440, 768, 881, 960, 1024, 1500]:
        page.set_viewport_size({"width": width, "height": 1040})
        for key in ("pay", "min", "share"):
            page.select_option("#range-metric", key)
            assert not block.evaluate(
                """e=>[e,...e.querySelectorAll('.range-row,dd,.range-label,select')].some(c=>c.clientWidth+1<c.scrollWidth)"""
            ), (key, width)
            if shots and width in (390, 1500) and key in ("min", "pay"):
                block.screenshot(path=shots / f"ranges-{key}-{width}.png")
    page.select_option("#range-metric", "min")


def exercise_pending(page, shots):
    """조건을 보류한 정규 계약의 캡 차액과 보장액 차이를 연도별로 따로 읽는다."""
    loc = page.locator
    rows = loc("#contracts tbody tr")
    page.select_option("#contract-filter", "unresolved")
    assert loc("#pending-year").count(), "판단 보류 계약 연도 비교"
    expect(loc("#pending-year")).to_have_value("2026")
    expect(rows).to_have_count(10)
    expect(loc("#pending-overview")).to_contain_text("캡 차이 0명")
    expect(loc("#pending-overview")).to_contain_text("보장액 차이 4명")
    expect(rows.filter(has_text="Georges Niang")).to_contain_text("−$611,412")
    for year, n in [(2031, 1), (2030, 2), (2029, 5), (2028, 6), (2027, 6)]:
        page.select_option("#pending-year", str(year))
        expect(rows).to_have_count(n)
    expect(loc("#pending-overview")).to_contain_text("캡 차이 5명")
    expect(rows.filter(has_text="Brandon Miller")).to_contain_text("+$7,965,517")
    expect(rows.filter(has_text="Tari Eason")).to_contain_text("−$60,000")
    page.select_option("#contract-team", "GSW")
    expect(rows).to_have_count(0)
    expect(loc("#contracts")).to_contain_text("계약이 없습니다")
    page.select_option("#contract-team", "")
    page.fill("#contract-search", "tari eason")
    expect(rows).to_have_count(1)
    page.click('[data-player="hou-tari-eason"]')
    expect(loc("#origin")).to_contain_text("$15,177,624")
    page.keyboard.press("Escape")
    page.fill("#contract-search", "")
    for width in (320, 360, 390, 600, 768, 920, 1024, 1280, 1500):
        page.set_viewport_size({"width": width, "height": 1040})
        expect(rows).to_have_count(6)
        verify_stacked_titles(page, width)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        if shots and width in (390, 1500):
            loc("#pending-summary").screenshot(path=shots / f"pending{width}.png")
    page.select_option("#contract-filter", "all")
    expect(loc("#pending-year")).to_be_hidden()
    expect(rows).to_have_count(526)


def exercise_protections(page, shots):
    loc = page.locator
    lab = loc("#protection-lab")
    expect(lab).to_be_visible()
    expect(loc("#protect-rule option")).to_have_count(29)
    expect(loc("#protect-rule")).to_have_value("0")
    sides = loc("#protect-cases article")
    expect(sides).to_have_count(2)
    for i, (rank, number, now, later) in enumerate(
        [(14, 13, "MIA", "CHA"), (15, 14, "CHA", "MIA")]
    ):
        card = sides.nth(i)
        expect(card).to_contain_text(f"{rank}순위")
        expect(card).to_contain_text(f"추첨 #{number}")
        expect(card.locator("[data-protect-pick='MIA:2027:1'] b")).to_have_text(now)
        expect(card.locator("[data-protect-pick='MIA:2028:1'] b")).to_have_text(later)
    sides.nth(0).locator("[data-protect-pick='MIA:2028:1']").click()
    expect(loc("#origin-title")).to_contain_text("MIA · 2028년 1라운드")
    expect(loc("#origin a").first).to_be_visible()
    page.click("#origin-back")
    for mode, total in [("mixed", 58), ("lottery", 56)]:
        page.select_option("#protect-mode", mode)
        count = 0
        for i in range(29):
            page.select_option("#protect-rule", str(i))
            shown = loc("#protect-cases article [data-protect-rank]")
            count += shown.count()
            assert not lab.evaluate(
                "e=>/NaN|undefined|\\[object Object\\]/.test(e.innerText)"
            ), (mode, i)
            if i in (5, 16):
                if mode == "lottery":
                    expect(sides.nth(0)).to_contain_text("추첨 제한")
                    expect(sides.nth(0).locator("[data-protect-pick]")).to_have_count(0)
                    page.click("#protect-mixed")
                    expect(loc("#protect-mode")).to_have_value("mixed")
                    expect(sides.nth(0)).to_contain_text("임의 순서")
                    expect(sides.nth(0)).to_contain_text("5순위")
                    page.select_option("#protect-mode", "lottery")
                else:
                    expect(sides.nth(0)).to_contain_text("임의 순서")
                    expect(sides.nth(0)).to_contain_text("5순위")
        assert count == total, (mode, count)
    for width in [320, 390, 768, 1024, 1500]:
        page.set_viewport_size({"width": width, "height": 1100})
        for i in (0, 5, 11, 16, 17, 24, 27):
            page.select_option("#protect-rule", str(i))
            assert lab.evaluate(
                """e=>[e,...e.querySelectorAll('article,button,.filters, label')].every(x=>x.scrollWidth<=x.clientWidth+2) && e.getBoundingClientRect().right<=innerWidth"""
            ), (i, width)
            if shots and i in (0, 16) and width in (390, 1500):
                lab.locator("h2").click()
                lab.screenshot(path=shots / f"protection-{i}-{width}.png")
    page.select_option("#protect-rule", "0")


def exercise_tactics(page):
    loc = page.locator
    for tactic in ["adjusted", "fresh"]:
        page.select_option("#tactic-run", tactic)
        expect(loc("#tactical tbody tr")).to_have_count(14)
        rows = loc("#rotation-check tbody tr")
        expect(rows).to_have_count(3)
        expect(rows.nth(0)).to_contain_text("기준")
        expect(rows.nth(1)).to_contain_text("22분 / 26분")
        expect(rows.nth(2)).to_contain_text("10위 선발")
        measured = {
            "adjusted": ["23.16분", "25.76분", "-0.24"],
            "fresh": ["22.99분", "25.97분", "-2.10"],
        }
        for result in measured[tactic]:
            expect(rows.nth(1)).to_contain_text(result)
        pressure = loc("#tactical tbody tr").filter(has_text="압박 수비")
        expect(pressure.locator("td").last).to_have_text("16.7")


def verify_stacked_titles(page, width):
    if width > 920:
        return
    missing = page.locator(".stack-records:visible td").evaluate_all(
        """cells => cells.filter(td =>
          !td.dataset.label ||
          getComputedStyle(td, '::before').content !== JSON.stringify(td.dataset.label)
        ).map(td => td.dataset.label)"""
    )
    assert not missing, (width, "모바일 항목명 누락", missing[:5])


def exercise_defenses(page, shots):
    loc = page.locator
    select = page.select_option
    expect(loc("#duel-plot")).to_contain_text("3,480경기")
    expect(loc("#duel-calibration")).to_contain_text("41,760경기")
    expect(loc("#duel-calibration")).to_contain_text("167,040경기")
    expect(loc("#duel-table tbody tr")).to_have_count(4)
    expect(loc("#duel .duel-zone")).to_have_count(4)
    expect(loc("#duel .duel-number")).to_be_visible()
    page.click("#duel .duel-method summary")
    expect(loc("#duel-clubs")).to_contain_text("BOS")
    expect(loc("#duel .duel-method")).to_contain_text("55,680경기")
    for attack, label in [
        ("balanced", "균형 공격"),
        ("motion", "모션 공격"),
        ("paint_attack", "페인트 공략"),
        ("pace_space", "페이스 & 스페이스"),
    ]:
        select("#duel-offense", attack)
        expect(loc("#duel-plot .kicker")).to_contain_text(label)
        for group in range(4):
            select("#duel-home", str(group))
            select("#duel-away", str(3 - group))
            home, away = loc("#duel-clubs p").all_text_contents()
            assert len(home.split(" · ")) == (10 if group else 30)
            assert len(away.split(" · ")) == (10 if group != 3 else 30)
            if group in (0, 3):
                expect(loc("#duel-plot")).to_contain_text("1,160경기")
            for strategy, display in [
                ("press", "전면 압박"),
                ("switch_all", "스위치"),
                ("drop", "드롭"),
            ]:
                select("#duel-defense", strategy)
                selected = loc("#duel-table tbody tr").filter(has_text="· 선택")
                expect(selected).to_have_count(1)
                expect(selected).to_contain_text(display)
                number = selected.locator("td").nth(1).inner_text()
                expect(loc("#duel-plot .duel-number")).to_contain_text(number)
                if strategy == "drop":
                    expect(loc("#duel-calibration tbody tr")).to_have_count(3)
                    expect(
                        loc("#duel-calibration tbody tr").last.locator("td").first
                    ).to_have_text(number)
                else:
                    expect(loc("#duel-calibration")).to_be_empty()
                assert not loc("#duel").evaluate(
                    "e=>/NaN|undefined|\\[object Object\\]/.test(e.innerText)"
                )
    select("#duel-home", "0")
    select("#duel-away", "0")
    select("#duel-offense", "paint_attack")
    page.click("#duel .duel-method summary")
    for width in (320, 390, 768, 1024, 1500):
        page.set_viewport_size({"width": width, "height": 1000})
        assert loc("#duel").evaluate("e=>e.scrollWidth<=e.clientWidth+2"), width
        assert loc("#duel-plot").evaluate("e=>e.scrollWidth<=e.clientWidth+2"), width
        if width <= 390:
            expect(loc(".duel-help")).to_be_visible()
            assert loc("#duel-table .table-box").evaluate(
                """e=>{
                    const first=e.querySelector('tbody th').getBoundingClientRect().x;
                    e.scrollLeft=e.scrollWidth;
                    const moved=e.scrollLeft>0 && Math.abs(first-e.querySelector('tbody th').getBoundingClientRect().x)<1;
                    e.scrollLeft=0;
                    return moved;
                }"""
            )
        if shots and width in (390, 1500):
            loc("#duel").screenshot(path=shots / f"duel{width}.png")


def exercise(page, url, shots):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    external = []
    page.on(
        "request",
        lambda req: (
            external.append(req.url[:120])
            if req.url != url and not req.url.startswith("data:")
            else None
        ),
    )
    page.goto(url)
    click = page.click
    loc = page.locator
    expect(loc("#intro .stage")).to_have_count(4)
    expect(loc("#cover-game img")).to_be_visible()
    click("#cover-game")
    expect(loc("#viewer")).to_be_visible()
    page.keyboard.press("Escape")
    expect(loc("#viewer")).not_to_be_visible()
    click('[data-stage="10"]')
    expect(loc("#photo-name")).to_contain_text("감독 교체")
    click('[data-group=""]')
    frames = 80
    expect(loc("#film button")).to_have_count(frames)
    for view in ("wide", "mobile"):
        click(f'[data-view="{view}"]')
        for i in range(frames):
            expect(loc("#photo-count")).to_contain_text(f"{i + 1} / {frames}")
            assert loc("#still img").evaluate(
                "async e=>{await e.decode();return e.naturalWidth>100 && e.naturalHeight>50}"
            ), (view, i)
            click("#next")
    click("#back")
    click("#still")
    expect(loc("#picture-title")).to_contain_text("파울과 재개")
    click("#dismiss")
    click('[data-group="11"]')
    click('[data-view="wide"]')
    click('[data-frame="7"]')
    expect(loc("#photo-name")).to_contain_text("다자 스왑")

    def go(link):
        click('header nav a[href="#' + link + '"]')
        expect(loc("#" + link)).to_be_visible()

    loc("#still").focus()
    page.keyboard.press("ArrowRight")
    expect(loc("#photo-name")).to_contain_text("3-2-1", timeout=2000)
    page.keyboard.press("ArrowLeft")
    expect(loc("#photo-name")).to_contain_text("다자 스왑", timeout=2000)

    go("rookies")
    loc(".skip").focus()
    page.keyboard.press("Enter")
    expect(loc("#main")).to_be_focused()
    assert page.url.endswith("#rookies")
    expect(loc("#cohort-details tbody tr")).to_have_count(7)
    expect(loc("#past-kpi")).to_contain_text("18.6명")
    click("#peak-record summary")
    expect(loc("#peak-table tbody tr")).to_have_count(12)
    expect(loc("#peak-table h3")).to_contain_text("기본")
    expect(loc("#peak-table tbody tr").first).to_contain_text("/ 60")
    click("#peak-record summary")
    expect(loc("#career-visual button")).to_have_count(10)
    expect(loc("#past-effects")).to_contain_text("95%")
    expect(loc("#past-sources a")).to_have_count(48)
    expect(loc("#past-classes tbody tr")).to_have_count(10)
    click("#scout-test summary")

    def check_scout_view():
        expect(loc("#scout-output .barline")).to_have_count(6)
        expect(loc("#scout-current tbody tr")).to_have_count(6)
        expect(loc("#scout-future tbody tr")).to_have_count(6)

    check_scout_view()
    for k, pairs in (("after", 20), ("all", 30), ("fresh", 10)):
        page.select_option("#scout-group", k)
        for mode, size in (("default", 101), ("generated", 140), ("both", 241)):
            page.select_option("#scout-mode", mode)
            expect(loc("#scout-info")).to_contain_text(f"{size * pairs:,}명")
            expect(loc("#scout-info")).to_contain_text(
                f"{pairs * (120 if mode == 'both' else 60):,}명"
            )
            check_scout_view()
    for width in (320, 390, 768, 1024, 1500):
        page.set_viewport_size({"width": width, "height": 980})
        assert loc("#scout-test").evaluate("e=>e.scrollWidth<=e.clientWidth+1"), width
        assert loc("#scout-test .table-box").evaluate_all(
            "boxes=>boxes.every(e=>e.scrollWidth<=e.clientWidth+1)"
        ), width
        if width <= 920:
            assert loc(
                "#scout-test td"
            ).evaluate_all("""rows=>rows.every(td=>
                  getComputedStyle(td,'::before').content.includes(td.dataset.label))"""), (
                width
            )
        if shots and width in (390, 1500):
            loc("#scout-output").screenshot(
                path=shots / f"scouts{width}.png",
                style="header{visibility:hidden!important}",
            )
    click("#scout-test summary")
    click("#entry-age summary")
    expect(loc("#entry-age tbody tr")).to_have_count(6)
    expect(loc("#entry-age tbody tr").first).to_contain_text("20.88세")
    expect(loc("#entry-age tbody tr").first).to_contain_text("20.38세")
    expect(loc("#entry-age tbody tr").last).to_contain_text("21.36세")
    for width in [320, 390, 768, 1024, 1500]:
        page.set_viewport_size({"width": width, "height": 980})
        assert loc("#entry-age").evaluate("e=>e.scrollWidth<=e.clientWidth+1"), width
        assert loc("#entry-age .table-box").evaluate(
            "e=>e.scrollWidth<=e.clientWidth+1"
        ), width
        if shots and width in [390, 1500]:
            loc("#entry-age").screenshot(
                path=shots / f"age{width}.png",
                style="header{visibility:hidden!important}",
            )
    click("#entry-age summary")
    expect(loc("#rotation-diff tbody tr")).to_have_count(6)
    expected = page.evaluate(
        "JSON.parse(document.querySelector('#snapshot').textContent).history.longChecks.length"
    )
    assert expected in (3, 6)
    expect(loc("#future-classes")).to_contain_text(str(39 * expected) + "개")
    page.select_option("#past-mode", "generated")
    expect(loc("#roster-mode")).to_have_value("generated")
    expect(loc("#peak-table h3")).to_contain_text("생성")
    page.select_option("#past-metric", "regular")
    expect(loc("#past-kpi")).to_contain_text("14.1명")
    page.select_option("#past-band", "3")
    expect(loc("#past-kpi")).to_contain_text("5.0명")
    page.select_option("#past-metric", "minutes_in_year")
    expect(loc("#past-kpi")).to_contain_text("570")
    loc("#career-visual button").last.press("ArrowLeft")
    expect(loc("#past-kpi")).to_contain_text("9년 차")
    loc("#career-visual button").nth(8).press("Home")
    expect(loc("#past-kpi")).to_contain_text("1년 차")
    page.select_option("#past-mode", "default")
    page.select_option("#past-band", "0")
    page.select_option("#past-metric", "played")
    loc("#career-visual button").last.click()
    expect(loc("#past-kpi")).to_contain_text("18.6명")
    if shots:
        for width in [390, 1500]:
            page.set_viewport_size({"width": width, "height": 980})
            loc("#past-panel").screenshot(
                path=shots / f"history{width}.png",
                style="header{visibility:hidden!important}",
            )
    click("#active-snapshot summary")
    expect(loc("#active-snapshot")).to_contain_text("773명")
    page.select_option("#active-class", "2016")
    expect(loc("#snapshot-names button")).to_have_count(14)
    loc("#snapshot-names button").first.click()
    expect(loc("#origin")).to_be_visible()
    page.keyboard.press("Escape")
    expect(loc("#origin")).not_to_be_visible()
    page.select_option("#active-class", "2026")
    expect(loc("#snapshot-names button")).to_have_count(53)
    click("#active-snapshot summary")
    for mode in ["generated", "default"]:
        page.select_option("#roster-mode", mode)
        for date in ["0", "1", "3", "5", "10"]:
            page.select_option("#year-at", date)
            expect(loc("#cohort-chart .barline")).to_have_count(7)
            expect(loc("#trace-cohort")).to_contain_text("재참가")
            expect(loc("#trace-cohort")).to_contain_text(str(2027 + int(date)) + "년")
    exercise_ranges(page, shots)
    expect(loc("#stash-compare tbody tr")).to_have_count(2)
    expect(loc("#stash-usage tbody tr")).to_have_count(8)
    expect(loc("#stash-people tbody tr")).to_have_count(3)
    expect(loc("#aligned-camps tbody tr")).to_have_count(5)
    expect(loc("#stash-usage tbody tr").nth(1)).to_contain_text("변경 후")
    for key in ["pct_rotation", "pct_retired", "pct_allstar", "pct_active"]:
        page.select_option("#split-metric", key)
    go("career")
    expect(loc("#deal-makers tbody tr")).to_have_count(4)
    expect(loc("#loans-annual tbody tr")).to_have_count(5)
    expect(loc("#loans-cba tbody tr")).to_have_count(4)
    expect(loc("#loans-annual")).to_contain_text("481")
    for period in ("opening", "after", "all"):
        page.select_option("#loans-period", period)
        expect(loc("#loans-annual tbody tr")).to_have_count(5)
    expect(loc("#loans-cba")).to_contain_text("복귀전")
    expect(loc("#growth-table tbody tr")).to_have_count(12)
    expect(loc("#growth-roles tbody tr")).to_have_count(5)
    expect(loc("#growth-health")).to_contain_text("무릎")
    expect(loc("#growth-health tbody tr").last).to_contain_text("100.0%")
    for group, count in [("after", 40), ("long", 6), ("holdout", 10), ("fresh", 20)]:
        page.select_option("#growth-group", group)
        for period, seasons in [
            ("opening", 1),
            ("early", 4),
            ("later", 45 if group == "long" else 6),
            ("all", 50 if group == "long" else 11),
        ]:
            page.select_option("#growth-period", period)
            expect(loc("#growth-summary")).to_contain_text(f"{count * seasons}시즌")
        page.select_option("#growth-mode", "default")
        expect(loc("#growth-summary")).to_contain_text(f"{count // 2 * seasons}시즌")
        page.select_option("#growth-mode", "generated")
        page.select_option("#growth-mode", "both")
        for age in ("16", "19", "23", "36"):
            page.select_option("#growth-age", age)
            assert not any(
                s in loc("#growth-roles").inner_text() for s in ["NaN", "undefined"]
            )
    expect(loc("#youth-credit tbody tr")).to_have_count(4)
    expect(loc("#leap-records tbody tr")).to_have_count(4)
    expect(loc("#leap-articles tbody tr")).to_have_count(4)
    expect(loc("#credit-policy tbody tr")).to_have_count(8)
    options = loc("#career-key option")
    for name in [v.get_attribute("value") for v in options.all()]:
        page.select_option("#career-key", name)
        for k in [
            "heldCount",
            "reentry",
            "selectedAgain",
            "pts",
            "over40",
            "missed",
            "transfers",
            "coach_fired",
            "po_pts",
            "payroll",
        ]:
            page.select_option("#trend", k)
            expect(loc("#reading")).to_contain_text(
                "2076" if name == "long" else "2037"
            )
        loc("#scrubber").focus()
        page.keyboard.press("Home")
        expect(loc("#reading")).to_contain_text("2027")
        page.keyboard.press("End")
    page.select_option("#rank-order", "wins")
    expect(loc("#champions tbody tr")).to_have_count(30)
    go("claims")
    assert loc("#contract-filter").count(), "선수 계약 비교"
    expect(loc("#apron-shifts tbody tr")).to_have_count(7)
    expect(loc("#apron-shifts tbody tr").first).to_contain_text("$43,429,384")
    expect(loc("#club-caps tbody tr")).to_have_count(30)
    expect(loc("#club-caps tbody tr").first).to_contain_text("$225,078,012")
    page.select_option("#cap-order", "space")
    expect(loc("#club-caps tbody tr").first).to_contain_text("$347,569")
    click('[data-club-caps="GSW"]')
    expect(loc("#contract-team")).to_have_value("GSW")
    click('[data-player="gsw-moses-moody"]')
    expect(loc("#origin")).to_contain_text("$13,000,000")
    expect(loc("#origin")).to_contain_text("$500,000")
    page.keyboard.press("Escape")
    page.select_option("#contract-team", "")
    page.select_option("#contract-filter", "paid")
    click('[data-player="mil-kyle-kuzma"]')
    expect(loc("#origin")).to_contain_text("$633,333")
    page.keyboard.press("Escape")
    for status, count in [
        ("all", 526),
        ("tw", 90),
        ("moved", 4),
        ("unresolved", 10),
        ("correction", 53),
        ("deal", 78),
        ("mutual", 6),
        ("projection", 4),
        ("bonus", 30),
        ("paid", 6),
        ("second", 9),
        ("minimum", 28),
        ("precision", 98),
        ("espn", 322),
        ("ranked", 426),
        ("rankChange", 15),
        ("ambiguous", 12),
        ("draftChange", 68),
        ("restored", 4),
        ("included", 3),
        ("excluded", 1),
    ]:
        page.select_option("#contract-filter", status)
        expect(loc("#contracts tbody tr")).to_have_count(count)
    exercise_pending(page, shots)
    page.select_option("#contract-filter", "precision")
    click('[data-player="phi-vj-edgecombe"]')
    expect(loc("#origin")).to_contain_text("$12,219,720")
    expect(loc("#origin")).to_contain_text("$12,219,840")
    page.keyboard.press("Escape")
    page.select_option("#contract-filter", "correction")
    click('[data-player="lal-luka-doncic"]')
    expect(loc("#origin")).to_contain_text("$48,299,643")
    expect(loc("#origin")).to_contain_text("ESPN")
    expect(loc("#origin")).to_contain_text("$49,500,000")
    expect(loc('#origin a[href$=".pdf"]')).to_have_count(1)
    page.keyboard.press("Escape")
    click("#ranking-summary summary")
    expect(loc("#ranking-summary tbody tr")).to_have_count(15)
    click('[data-ranked="cha-coby-white"]')
    for amount in ["$26,811,593", "$351,894 여유", "$3,620,193 초과", "$168,581,193"]:
        expect(loc("#origin")).to_contain_text(amount)
    expect(
        loc('#origin a[href="https://www.espn.com/nba/salaries/_/page/3"]')
    ).to_have_count(1)
    page.keyboard.press("Escape")
    page.select_option("#contract-filter", "ambiguous")
    click('[data-player="bkn-julius-randle"]')
    expect(loc("#origin")).to_contain_text("판단 제외")
    expect(loc("#origin")).to_contain_text("$33,333,333")
    expect(loc("#origin")).to_contain_text("$33,333,334")
    page.keyboard.press("Escape")
    page.select_option("#contract-filter", "rankChange")
    page.fill("#contract-search", "Ellis")
    click('[data-player="bkn-keon-ellis"]')
    expect(loc("#origin")).to_contain_text("총액은 같습니다")
    expect(loc("#origin")).to_contain_text("$9,000,000")
    expect(loc("#origin tbody tr")).to_have_count(2)
    page.keyboard.press("Escape")
    page.fill("#contract-search", "")
    page.select_option("#contract-filter", "all")
    page.fill("#contract-search", "lameLo ball")
    expect(loc("#contracts tbody tr")).to_have_count(1)
    click('[data-player="min-lamelo-ball"]')
    expect(loc("#origin")).to_contain_text("40,770,520")
    expect(loc("#origin")).to_contain_text("41,240,000")
    click("#origin-back")
    page.fill("#contract-search", "")
    for mode, player, term in [
        ("mutual", "bos-payton-pritchard", "양측 옵션"),
        ("minimum", "den-demar-derozan", "1,427,108"),
        ("projection", "sas-victor-wembanyama", "25%"),
    ]:
        page.select_option("#contract-filter", mode)
        click('[data-player="' + player + '"]')
        expect(loc("#origin")).to_contain_text(term)
        page.keyboard.press("Escape")
    page.select_option("#contract-filter", "second")
    page.select_option("#contract-team", "DEN")
    click('[data-player="den-trevon-brazile"]')
    expect(loc("#origin tbody tr")).to_have_count(4)
    expect(loc("#origin")).to_contain_text("4시즌")
    expect(loc("#origin")).to_contain_text("9,264,648")
    click("#origin-back")
    exercise_protections(page, shots)
    for filter_id, count in [
        ("all", 420),
        ("diff", 77),
        ("lost", 5),
        ("gap-interpret", 4),
        ("gap-transfer", 5),
        ("gap-more", 49),
        ("gap-less", 8),
        ("gap-both", 5),
        ("later", 4),
        ("changed", 2),
    ]:
        page.select_option("#asset-filter", filter_id)
        expect(loc("#assets tbody tr")).to_have_count(count)
    page.select_option("#asset-year", "2029")
    expect(loc("#assets tbody tr")).to_have_count(1)
    expect(loc("#assets")).to_contain_text("DEN")
    page.select_option("#asset-year", "")
    page.select_option("#asset-filter", "diff")
    page.fill("#asset-search", "phi:2028:1")
    expect(loc("#assets tbody tr")).to_have_count(1)
    expect(loc("#assets")).to_contain_text("MIL")
    click('[data-claim="PHI:2028:1"]')
    expect(loc("#origin")).to_contain_text("SAS")
    expect(loc("#origin tbody tr")).to_have_count(6)
    expect(loc("#origin [data-related]")).to_have_count(11)
    click('[data-related="LAC:2028:1"]')
    expect(loc("#origin-title")).to_contain_text("LAC")
    click("#origin-back")
    for width in [320, 390, 768, 1024, 1500]:
        page.set_viewport_size({"width": width, "height": 890})
        for selector, name in [
            ('[data-claim="PHI:2028:1"]', "claim"),
            ('[data-player="den-trevon-brazile"]', "contract"),
        ]:
            click(selector)
            assert loc("#origin").evaluate(
                "e=>e.scrollWidth<=e.clientWidth+2 && e.getBoundingClientRect().width<=innerWidth"
            ), (name, width)
            if name == "contract" and width <= 768:
                assert loc("#origin .table-box").evaluate(
                    "e=>e.scrollWidth<=e.clientWidth+1"
                ), "모바일에서 공개 옵션과 보장액까지 표 너비에 맞게 표시"
                expect(
                    loc("#origin tbody [data-label='공개 보장액']").first
                ).to_be_visible()
            if shots and width in [390, 1500]:
                page.screenshot(path=shots / (name + str(width) + ".png"))
            click("#origin-back")
    page.fill("#asset-search", "")
    page.select_option("#lottery-scope", "lottery")
    click("#sources summary")
    expect(loc("#sources a")).to_have_count(266)
    go("court")
    for phase in ["po", "first", "later", "career_po", "reg"]:
        page.select_option("#game-interval", phase)
        expect(loc("#comparison tbody tr")).to_have_count(12)
    exercise_tactics(page)
    exercise_defenses(page, shots)
    for key in ["intro", "screens", "rookies", "career", "claims", "court"]:
        go(key)
        for width in [320, 390, 768, 1024, 1500]:
            page.set_viewport_size({"width": width, "height": 980})
            assert loc("body").evaluate("e=>e.scrollWidth<=innerWidth+2"), (
                key,
                width,
                "본문 넘침",
            )
            assert not loc("#" + key).evaluate(
                "e=>/NaN|undefined|\\[object Object\\]/.test(e.innerText)"
            ), (key, width, "값 누락")
            verify_stacked_titles(page, width)
            if shots and width in [390, 1500]:
                page.screenshot(path=shots / (key + str(width) + ".png"))
    assert not errors, errors
    assert not external, external
    print(
        f"화면 {frames}개, 모바일 전환, 6개 섹션 × 5종 너비, 경로·연도·보호 조건·경기·수비 비교 통과",
        flush=True,
    )


def main():
    parser = ArgumentParser()
    parser.add_argument("html", type=Path)
    parser.add_argument("--chromium")
    parser.add_argument("--capture", type=Path)
    args = parser.parse_args()
    if args.capture:
        args.capture.mkdir(exist_ok=True, parents=True)
    content = args.html.read_bytes()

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
        browser = pw.chromium.launch(executable_path=args.chromium)
        try:
            page = browser.new_page(viewport={"width": 1500, "height": 980})
            page.set_default_timeout(12000)
            page.on("pageerror", lambda e: print(e, flush=True))
            exercise(page, f"http://127.0.0.1:{srv.server_port}/", args.capture)
        finally:
            browser.close()
            srv.shutdown()


if __name__ == "__main__":
    main()
