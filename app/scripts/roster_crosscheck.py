"""개인 ID가 확인된 지명 결과와 명단을 사용한다. 현재 소속으로 과거 거래를 되돌리지 않는다."""

from pathlib import Path
import json
import contract_snapshot as snapshots

FACTS = Path(__file__).resolve().parents[1] / "audit" / "roster-check.json"
ALIASES = {
    "phi-labaron-philon": "Labaron Philon Jr.",
    "det-ron-holland": "Ronald Holland II",
    "cha-christian-anderson-jr": "Christian Anderson",
    "gsw-jimmy-butler": "Jimmy Butler III",
    "nop-herb-jones": "Herbert Jones",
}


def index():
    facts = json.loads(FACTS.read_text())
    rows = facts.pop("rosters")
    players = {
        (team, snapshots.name(name)): dict(
            team=team, name=name, id=ident, amount=amount
        )
        for team, name, ident, amount in rows
    }
    assert len(players) == len(rows) == len({r[2] for r in rows}) == 529
    assert all(
        f"espn-{team}" in facts["sources"]
        and ident > 0
        and (amount is None or amount > 0)
        for team, _, ident, amount in rows
    )
    assert len(facts["draft"]) == 235
    return facts, players


def identify(facts, players, p, ref, row, drafts):
    label = ALIASES.get(p["id"], p["name"])
    row["espn"] = players.pop((ref[0], snapshots.name(label)))
    history = facts["draft"].get(ref[1])
    if history is not None:
        year, pick = history
        row["selection"] = dict(year=year, pick=pick)
        correct = f"{year} R{1 if pick <= 30 else 2} #{pick}"
        if p["draft"] != correct:
            drafts[p["id"]] = correct


def maximum(facts, observed, row, ref, prior):
    slug = ref[1]
    if slug not in facts["prior"]:
        return
    # 2026년에 시작하는 두 연장 계약에 한정한다. 지정선수·로즈 예외 일반식이 아니다.
    years = prior["years"]
    last = facts["prior"][slug]
    rate = 30 if 7 <= years < 10 else 35
    assert years >= 7 and len(prior["rows"]) == 3
    cap = observed["cba"]["salaryCap"]
    first = (max(rate * cap, 105 * last) + 50) // 100
    amounts = [(first * (100 + 8 * i) + 50) // 100 for i in range(3)]
    assert [r[2] for r in prior["rows"]] == ["none", "none", "PO"]
    assert ref[4][-1][5] == "player"
    row["maximum"] = dict(prior=last, rate=rate)
    if slug == "joel-embiid":
        assert rate == 35 and first * 100 > cap * rate
        # 세 번째 해의 1달러 올림을 추정으로 바꾸지 않는다.
        assert first == prior["rows"][0][0] and [r[0] for r in prior["rows"]] == [
            r[1] for r in ref[4]
        ]
        assert all(
            abs(r[0] - salary) <= 1
            for r, salary in zip(prior["rows"], amounts, strict=True)
        )
        row["profile"] = "p-joel-embiid"
        return
    assert (
        slug == "luka-doncic"
        and years == 8
        and rate == 30
        and first * 100 == cap * rate
    )
    assert amounts == facts["max7to9"]
    assert observed["profiles"][slug]["signed"] == "2025-08-02"
    prior["openingCap"] = first
    for entry, amount in zip(prior["rows"], amounts, strict=True):
        entry[:2] = [amount, amount]
    row.update(action="correction", reason="limit")


def option_at_start(facts, row, ref, prior):
    # 원표에는 이후의 거절·웨이브가 반영돼 있다. 당시에 유효한 팀 옵션만 복원한다.
    if row.get("selection", {}).get("year") != 2024 or row["selection"]["pick"] > 30:
        return
    choice = next(
        (
            r
            for r in ref[4]
            if r[0] == 2027 and len(r) > 7 and r[5:7] == ["team", "Declined"]
        ),
        None,
    )
    if not choice or not choice[7] or choice[7] <= "2026-10-01":
        return
    assert choice[3] == 0 and prior["years"] in (1, 2)
    # 두 곳에서 개별로 보고된 날짜 이후의 결과는 참고 자료로만 연결한다.
    label = next(
        (
            label
            for label in facts["declined"]
            if snapshots.name(label) == snapshots.name(ref[2]).removesuffix("ii")
        ),
        None,
    )
    assert label and facts["declined"][label] == choice[1], ref[2]
    row["subsequentDecline"] = True
    if len(prior["rows"]) == 1:
        prior["rows"].append([choice[1], 0, "TO", None])
        prior["restoreOption"] = True
        row.update(action="option", reason="restored")
    assert len(prior["rows"]) == 2 and prior["rows"][1][2] == "TO"


def refine(prior, row, index, value, source):
    entry = prior["rows"][index]
    before = entry[0]
    if before == value:
        return
    # 금액만 대조한다. 보장 전환일, 부분 보장액, 미행사 옵션을 그대로 둔다.
    assert abs(value - before) <= 5000
    if entry[1] == before:
        entry[1] = value
    assert entry[1] <= value
    entry[0] = value
    if not index:
        prior["openingCap"] = value
    row.setdefault("precision", []).append(
        dict(year=2026 + index, before=before, source=source)
    )


def align(facts, observed, p, row, ref, prior):
    if row["team"] != ref[0] or p["isTwoWay"] or ref[3] or not prior.get("rows"):
        return
    maximum(facts, observed, row, ref, prior)
    option_at_start(facts, row, ref, prior)
    selected = row.get("selection")
    if selected and selected["pick"] <= 30:
        year, pick = selected["year"], selected["pick"]
        amounts = facts["scales"][str(year)][pick - 1][2026 - year :]
        # 새 단기 계약이나 연장 구간에는 신인 스케일을 적용하지 않는다.
        observed_rows = ref[4][: len(amounts)]
        terms = prior["rows"][: len(amounts)]
        scale_contract = (
            "RS" in p["contract"]
            or prior.get("restoreOption")
            or (year == 2023 and len(prior["rows"]) > 1)
        )
        if scale_contract:
            match = amounts == [r[1] for r in observed_rows]
            row["scale"] = dict(match=match, amounts=amounts)
            if match:
                for i, (game, public, value) in enumerate(
                    zip(terms, observed_rows, amounts, strict=True)
                ):
                    assert public[0] == 2026 + i
                    if abs(game[0] - value) > (5000 if not i else 1):
                        assert ref[1] == "vj-edgecombe"
                        row.update(
                            action="correction",
                            reason="scale",
                            profile="p-vj-edgecombe",
                        )
                    refine(prior, row, i, value, "scale")
            return
    first, base = ref[4][0][1:3]
    if (
        row["espn"]["amount"] == first == base
        and 0 < abs(first - p["salary"]) <= 5000
        and prior["rows"][0][0] == p["salary"]
    ):
        refine(prior, row, 0, first, "espn")
