"""신규 개인 커리어와 구형 저장을 실제 브라우저에서 왕복한다."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(25000)
    click = page.click
    page.goto(url)
    page.locator("#select-team-bos").wait_for()
    assert page.locator("#gm-mode-career").count() == 1, (
        "개인 단장 시작 선택이 필요합니다"
    )
    click("#gm-mode-career")
    page.fill("#gm-name", "서이준")
    page.fill("#gm-age", "39")
    page.select_option("#gm-style", "육성")
    click("#select-team-bos")

    def desk():
        click("#tab-office")
        click("#tab-fo-career")

    desk()
    node = page.locator("#career-desk")
    expect(node).to_contain_text("서이준")
    click("#cr-coach")
    click("#cr-talk")
    expect(node).to_contain_text("현재 역할")
    click("#cr-dismiss")
    expect(node).to_contain_text("50%")
    click("#cr-confirm")
    expect(node).to_contain_text("2026-10-08")
    page.locator("#cr-candidate").select_option(index=0)
    page.fill("#cr-coach-salary", "1")
    click("#cr-offer-coach")
    expect(node).to_contain_text("역제안")
    check_sizes(page, node, folder, "101-coach")
    click("#cr-appoint")
    expect(node.locator("#cr-appoint")).to_have_count(0)
    click("#cr-history")
    expect(node).to_contain_text("해임")
    click("#cr-profile")
    click("#cr-resign")
    click("#cr-confirm")
    wait = page.locator("#career-waiting")
    expect(wait).to_contain_text("자유 신분")
    assert page.locator("#tab-roster").count() == 0
    click("#cr-break")
    expect(node).to_contain_text("2026-10-31")
    click("#cr-resume")
    click("#cr-next7")
    expect(wait).to_contain_text("2026-10-08")
    click("#cr-jobs")
    offer = node.locator(".cr-gm-deal").first
    if not offer.is_visible():
        click("#cr-apply")
    expect(offer).to_be_visible()
    target = offer.get_attribute("data-club")
    assert target and target != "BOS"
    offer.locator(".cr-examine").click()
    comparison = node.locator("#cr-compare")
    first = comparison.locator("thead th").first
    second = comparison.locator("thead th").last
    expect(first).to_have_attribute("data-club", target)
    expect(node.locator("#cr-reference option")).to_have_count(29)
    assert node.locator('#cr-reference option[value="' + target + '"]').count() == 0
    comparison.locator("#cr-reference").select_option("BOS")
    expect(second).to_have_attribute("data-club", "BOS")
    expect(comparison).to_contain_text("사임")
    expect(comparison).to_contain_text("2026-10-01")
    expect(comparison).to_contain_text("23세 이하")
    assert comparison.locator("thead th").count() == 2
    # 구단을 다시 고르면 현재 지원 대상만 바뀌고 기존 제안은 보존된다.
    others = [
        v
        for v in page.locator("#cr-opening option").evaluate_all(
            "(els)=>els.map(e=>e.value)"
        )
        if v != target
    ]
    assert others
    page.select_option("#cr-opening", others[0])
    expect(first).to_have_attribute("data-club", others[0])
    expect(second).to_have_attribute("data-club", "BOS")
    offer.locator(".cr-examine").click()
    expect(first).to_have_attribute("data-club", target)
    check_sizes(page, node.locator("#cr-interviews"), folder, "102-job")
    check_sizes(page, comparison, folder, "143-compare")
    with TemporaryDirectory() as tmp:
        idle = export_game(page, samples or Path(tmp), "10-career")
        loaded = json.loads(idle.read_bytes())
        s = loaded["state"]
        assert s["jobs"]["mode"] == "career"
        assert s["frontOffice"] is None and not s["inbox"]
        card = next(d for d in s["jobs"]["offers"] if d["team"] == target)
        expect(comparison).to_contain_text(card["until"])
        assert not any(
            key in comparison.inner_text()
            for key in ("undefined", "NaN", "[object Object]")
        )
        assert not any(v.get("scope") for v in s["wire"]["cards"])
        page.reload()
        import_game(page, idle, 2, "#career-waiting")
        click("#cr-jobs")
        offer.locator(".cr-accept").click()
        if page.locator("#cr-confirm").is_visible():
            click("#cr-confirm")
        expect(page.locator("#tab-roster")).to_have_count(1)
        desk()
        expect(node).to_contain_text(target)
        check_sizes(page, node, folder, "103-rehired")
        second = export_game(page, Path(tmp), "career-next", target)
        after = json.loads(second.read_bytes())
        jobs = after["state"]["jobs"]
        assert [v["club"] for v in jobs["people"][jobs["user"]]["terms"]] == [
            "BOS",
            target,
        ]
        assert len(jobs["debts"]) == 1
        assert jobs["posts"][target]["gm"] == jobs["user"]
        assert not any(v.get("scope") == "BOS" for v in after["state"]["wire"]["cards"])
        del after["state"]["jobs"]
        after["meta"]["version"] = "2.1.0"
        second.write_text(json.dumps(after, ensure_ascii=False))
        page.reload()
        import_game(page, second, 3)
        desk()
        expect(node).to_contain_text("고정 구단")
        expect(node.locator("#cr-resign")).to_have_count(0)
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "career", samples=True)
