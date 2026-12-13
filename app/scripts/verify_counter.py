"""소식함부터 두 차례 협상, 재접속, 최종 서명, 경쟁 제안 만료와 공시까지 검산한다."""

import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from save_fixture import export_game, import_game
from ui_check import verify
from verify_world import check_sizes


def run(page, url, folder, errors, samples):
    page.set_default_timeout(60000)
    page.goto(url)
    click, loc = page.click, page.locator
    path = samples / "09-counter.json"
    before = json.loads(path.read_bytes())["state"]
    source, other = [m for m in before["inbox"] if m.get("tradeOffer")]
    assert source["tradeOffer"]["proposingTeamId"] == "HOU"
    assert other["tradeOffer"]["proposingTeamId"] == "SAS"
    click_offer = "#btn-counter-incoming-offer"
    import_game(page, path, 1)
    click("#tab-inbox")
    click("#inbox-item-" + source["id"])
    expect(loc("#btn-accept-incoming-offer")).to_be_enabled()
    click(click_offer)
    for name in ["Derrick White", "Jabari Smith Jr."]:
        expect(page.get_by_label(name + " 선택", exact=True)).to_be_checked()
    pick = loc('button[title="HOU 원픽 · 2030 1R"]')
    pick.click()
    submit = loc("#btn-propose-trade")
    expect(submit).to_be_enabled()
    submit.click()
    desk = loc(".gm-talk")
    expect(desk).to_contain_text("1차 답변")
    expect(desk).not_to_contain_text(re.compile(r"(?:신뢰\s*[+-]?\d|최대 \d회)"))
    expect(desk).to_contain_text("BOS → HOU · 2030 1R 추가")
    expect(loc("#gm-sign")).to_have_count(0)
    check_sizes(page, desk, folder, "160-counter")

    def state(file):
        return json.loads(file.read_bytes())["state"]

    def session(s):
        return next(t for t in s["teams"] if t["id"] == "BOS")["tradeTalks"]["BOS/HOU"]

    def reopen(file, slot):
        page.reload()
        import_game(page, file, slot)
        click("#tab-trade")
        click("#subtab-trade-relations")
        loc(".gm-list button").filter(has_text="HOU").click()
        loc(".gm-file button").filter(has_text="협상 이어가기").click()

    def confirm(s):
        assert len(s["leagueTrades"]) == 1
        record = s["leagueTrades"][0]
        assert set(record["gmAtTrade"]) == {"BOS", "HOU"}
        owners = [
            (t["id"], p["name"])
            for t in s["teams"]
            for p in t["players"]
            if p["name"] in ("Derrick White", "Jabari Smith Jr.")
        ]
        assert sorted(owners) == [
            ("BOS", "Jabari Smith Jr."),
            ("HOU", "Derrick White"),
        ], owners
        moves = [
            (t["id"], p["id"])
            for t in s["teams"]
            for p in t["picks"]["ledger"]["assets"]
            if p["id"] in ("HOU:2030:1", "BOS:2030:1")
        ]
        assert sorted(moves) == [("BOS", "HOU:2030:1"), ("HOU", "BOS:2030:1")], moves
        a, b = [
            next(m for m in s["inbox"] if m["id"] == base["id"])
            for base in (source, other)
        ]
        assert not a["requiresAction"] and a["tradeOffer"]["status"] == "countered"
        assert not b["requiresAction"] and b["tradeOffer"]["status"] == "expired"
        assert "소유" in b["resolvedChoiceLabel"]
        articles = [c for c in s["wire"]["cards"] if c["id"] == "trade/" + record["id"]]
        assert len(articles) == 1 and articles[0]["kind"] == "official"
        original = [
            c for c in s["wire"]["cards"] if c["id"] == "message/" + source["id"]
        ]
        assert (
            len(original) == 1
            and original[0]["kind"] == "internal"
            and original[0]["scope"] == "BOS"
        )
        assert original[0]["body"] == source["body"]
        print(
            "공식 거래",
            record["headline"],
            "두 원픽",
            moves,
            "경쟁 제안",
            b["resolvedChoiceLabel"],
            flush=True,
        )

    with TemporaryDirectory() as tmp:
        first = export_game(page, Path(tmp), "proposed")
        opening = state(first)
        assert not opening["leagueTrades"]
        assert (
            session(opening)["sourceMessage"] == source["id"]
            and session(opening)["round"] == 1
        )
        counter = session(opening)["counter"]["proposal"]
        assert len(counter["pickTransfers"]) == 2
        reopen(first, 2)
        click("#gm-counter")
        expect(desk).to_contain_text("선택에 반영됨")
        submit.click()
        expect(desk).to_contain_text("2차 합의")
        expect(loc("#gm-sign")).to_be_enabled()
        agreement = export_game(page, Path(tmp), "agreed")
        agreed = state(agreement)
        assert not agreed["leagueTrades"]
        assert session(agreed)["sourceMessage"] == source["id"]

        # 머신은 내 팀부터, 상대의 역제안은 추가된 순으로 두 원픽을 기록한다.
        def by_pick(proposal):
            return {
                **proposal,
                "pickTransfers": sorted(
                    proposal["pickTransfers"], key=lambda leg: leg["assetId"]
                ),
            }

        assert by_pick(session(agreed)["offer"]) == by_pick(counter)
        reopen(agreement, 3)
        expect(desk).to_contain_text("2차 합의")
        click("#gm-sign")
        expect(loc("#gm-sign")).to_have_count(0)
        click("#tab-inbox")
        click("#inbox-item-" + other["id"])
        expect(loc(".inbox-split")).to_contain_text(
            "선수나 지명권의 소유 구단이 달라져 제안 종료"
        )
        expect(loc(click_offer)).to_have_count(0)
        click("#inbox-item-" + source["id"])
        expect(loc(".inbox-split")).to_contain_text("역제안 수정 후 최종 성사")
        click("#btn-inbox-news")
        page.select_option("#nw-topic", "trade")
        article = loc('.nw-card[data-kind="official"]').filter(has_text="Derrick White")
        expect(article).to_have_count(1)
        article.click()
        detail = loc("#nw-detail")
        expect(detail).to_contain_text("Jabari Smith Jr.")
        expect(detail).to_contain_text("당시 단장")
        check_sizes(page, detail, folder, "161-trade")
        final = export_game(page, Path(tmp), "signed")
        confirm(state(final))
        page.reload()
        import_game(page, final, 4)
        confirm(state(export_game(page, Path(tmp), "restored")))
        click("#tab-trade")
        click("#subtab-trade-relations")
        loc(".gm-list button").filter(has_text="HOU").click()
        expect(loc(".gm-file")).to_contain_text("2차 동의")
        expect(loc(".gm-file")).not_to_contain_text(re.compile(r"신뢰\s*[+-]?\d"))
        expect(loc(".gm-file")).to_contain_text("1차 역제안")
        expect(loc(".gm-file")).not_to_contain_text("협상 이어가기")
    assert not errors, errors


if __name__ == "__main__":
    verify(run, "소식함 역제안", samples=True)
