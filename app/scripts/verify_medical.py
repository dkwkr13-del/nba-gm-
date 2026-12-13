"""개막 복귀 선수의 출전 관리와 첫 시즌 팀별 부위 집계를 실제 저장에 대조한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect
from ui_check import verify
from save_fixture import import_game, export_game
from verify_world import check_sizes, regular_end, delegate_to_camp


def check_report(page, folder, report):
    loc = page.locator
    page.click("#tab-archive")
    page.click("#subtab-archive-league")
    loc("#league-trends .lc-switch").get_by_role(
        "button", name="부상", exact=True
    ).click()
    card = loc("#league-injuries")
    expect(card).to_be_visible()
    for k in ("missed", "incidents", "recurrence", "major"):
        values = [
            int(v.replace(",", ""))
            for v in card.locator(f'tbody [data-amount="{k}"]').all_text_contents()
        ]
        assert sum(values) == sum(v[k] for v in report["sites"].values()), [values, k]
        if k == "missed":
            assert values == sorted(values, reverse=True)
        card.get_by_role(
            "button",
            name={
                "missed": "결장",
                "incidents": "발생",
                "recurrence": "재발",
                "major": "시즌 아웃",
            }[k],
            exact=True,
        ).click()
        ordered = [
            int(v.replace(",", ""))
            for v in card.locator(f'tbody [data-amount="{k}"]').all_text_contents()
        ]
        assert ordered == sorted(values, reverse=True)
    card.get_by_role("button", name="결장", exact=True).click()
    expect(card).to_contain_text("급성 질환")
    expect(card).to_contain_text("무릎")
    check_sizes(page, card, folder, "150-diagnoses")


def run(page, url, folder, errors):
    page.set_default_timeout(90000)
    loc = page.locator
    page.goto(url)
    page.click("#select-team-hou")
    page.click("#tab-roster")

    def select(name):
        row = loc(".roster-layout tbody tr").filter(has_text=name)
        row.locator("td").nth(1).click()

    select("Fred VanVleet")
    care = loc("#roster-care")
    expect(care).to_contain_text("부상 위험 지수")
    expect(care).to_contain_text("무릎")
    expect(care).to_contain_text("3경기")
    expect(care).to_contain_text("20경기")
    expect(care).to_contain_text("의료진의 24분 제한")
    expect(care).not_to_contain_text("제한 없음")
    expect(care).not_to_contain_text("정상 로테이션")
    expect(care.locator("#btn-rehab-standard")).to_have_count(0)
    check_sizes(page, care, folder, "149-care")
    select("Steven Adams")
    expect(care).to_contain_text("백투백 휴식")
    with TemporaryDirectory() as root:
        path = export_game(page, Path(root), "관리", "HOU")
        page.reload()
        import_game(page, path, 2)
        page.click("#tab-roster")
        select("Steven Adams")
        expect(care).to_contain_text("백투백 휴식")
        regular_end(page)
        delegate_to_camp(page)
        path = export_game(page, Path(root), "결산", "HOU")
        s = json.loads(path.read_bytes())["state"]
        report = s["seasonHistory"][0]["league"]["medical"]
        sites = report["sites"]
        assert sum(v["incidents"] for v in sites.values()) == report["injuries"]
        assert sum(v["recurrence"] for v in sites.values()) == report["recurring"]
        assert sum(v["major"] for v in sites.values()) == report["major"]
        assert sum(v["missed"] for v in sites.values()) == round(report["absent"] * 30)
        print(
            "출전 관리와 부위별 진단·결장",
            report["injuries"],
            report["absent"],
            len(sites),
            flush=True,
        )
        check_report(page, folder, report)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "개막 메디컬")
