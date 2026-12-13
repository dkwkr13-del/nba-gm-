"""연 단위 근거와 계약 총액을 분리한다. 공개되지 않은 연도별 배분은 역산하지 않는다."""

from pathlib import Path
from copy import deepcopy
import json

FACTS = Path(__file__).resolve().parents[1] / "audit" / "terms-check.json"
MAXIMUM = {
    "shai-gilgeousalexander": 35,
    "devin-booker": 35,
    "donovan-mitchell": 35,
    "victor-wembanyama": 25,
}
# 첫해, 기간, 보도 총액을 모두 대조한다. 미래에 시작하는 연장은 이번 시즌 급여로 판단하지 않는다.
SPLIT = {
    "keon-ellis",
    "jamal-shead",
    "kawhi-leonard",
    "kevin-huerter",
    "coby-white",
    "quinten-post",
}
# 다른 연도별 표와 계약 총액이 일치하거나 구체적인 첫해 금액이 별도 보도됐다.
SWITCH = {
    "moritz-wagner",
    "jordan-walsh",
    "landry-shamet",
    "jose-alvarado",
    "andrew-wiggins",
    "tim-hardawayjr",
    "austin-reaves",
    "walker-kessler",
    "naji-marshall",
    "cason-wallace",
    "pelle-larsson",
}


def index():
    facts = json.loads(FACTS.read_text())
    assert len(facts["reports"]) == 77 and len(facts["profiles"]) == 57
    for source in facts["sources"].values():
        assert source["url"].startswith("https://") and len(source["sha256"]) == 64
        assert (
            source.get("published", "") <= "2026-12-05"
            and source["date"] >= "2026-12-05"
        )
    assert len(facts["minimum"]) == 11 and len(facts["maximum"]) == 5
    return facts


def money(n):
    return "$" + format(n, ",")


def line(value, guaranteed, opt="none", date=None):
    if guaranteed < value and opt != "TO" and not date:
        date = "undisclosed"
    return [value, guaranteed, opt, date]


def previous_date(old, i):
    if i < len(old) and old[i][1] < old[i][0] and old[i][2] == "none":
        return old[i][3]


def set_option(rows, kind):
    if not kind:
        return
    r = rows[-1]
    assert r[2] in ("none", kind) or (kind == "MO" and r[2] == "PO")
    r[2] = kind
    if kind == "TO":
        r[1], r[3] = 0, None


def veteran_minimum(data, slug, report, deal, terms, seen, prior):
    assert len(terms) == len(seen) == 1 and prior["years"] >= 3
    cap = data["minimum"][2][0]
    # 급여가 일치하는 구간이 하나일 때만 표기한다.
    amount = seen[0][2]
    [band] = [i for i, v in enumerate(data["minimum"]) if abs(amount - v[0]) <= 1]
    assert band >= 3 and terms[0][0] == cap and seen[0][1] in (cap, amount)
    total = data["minimum"][band][0]
    deal.update(kind="minimum", total=total, serviceBand=band)
    deal["sources"].extend(["hrMin", "cba2023"])
    note = "CBA 제4조 §6(h)·제7조 §3(f)에 따라 1년 최저 연봉의 경력 2년 기준 초과액은 리그가 보전합니다."
    if slug == "demar-derozan":
        note += " 개인 연봉표와 경력별 표의 기본급 차이는 $1입니다. 공개 캡 열에도 선수 수령액이 기재돼 있어 게임의 구단 부담은 유지했습니다."
    if min(prior["years"], 10) != band:
        deal.update(pending=True)
        return note + " 공개 급여 구간과 원본 경력의 차이가 있어 보장액은 보류했습니다."
    guarantee = report.get("protected")
    if guarantee == "full":
        if seen[0][3] != amount:
            deal.update(pending=True)
            return (
                note
                + " 완전 보장 보도와 개인 보장 열의 차이가 있어 기존 보장을 유지했습니다."
            )
        return note
    assert guarantee == seen[0][3] and 0 <= guarantee <= cap
    terms[0] = line(cap, guarantee)
    return note + " 두 표에서 일치한 보장액만 방출 비용에 반영했습니다."


def second_round(data, slug, report, deal, rows, seen, prior, selection):
    assert (
        selection["year"] == 2026
        and selection["pick"] > 30
        and report["option"] == "TO"
    )
    assert report["years"] == len(seen) and sum(v[1] for v in seen) == report["total"]
    assert [v[1] for v in seen[1:]] == data["minimum"][0][1 : len(seen)]
    assert seen[-1][5] == "team"
    deal.update(kind="second", pick=selection["pick"])
    deal["sources"].extend(["hrMin", "cba2023"])
    result = []
    for i, item in enumerate(seen):
        expected = (
            item[1]
            if i < report["full"]
            else report.get("partial", {}).get(str(i + 1), 0)
        )
        assert expected == item[3] and item[1] == item[2], (slug, i, expected, item[3])
        result.append(
            line(
                item[1],
                expected,
                "TO" if i == len(seen) - 1 else "none",
                previous_date(rows, i),
            )
        )
    rows[:] = result
    method = report.get("method")
    label = (" " + method) if method else ""
    prior["verifiedContract"] = f"{len(rows)}yr{label} (2026-{26 + len(rows)}) TO"
    if slug == "jaden-bradley":
        return "9월 21일 투웨이에서 MLE를 사용한 정규 계약으로 전환했습니다. 첫 해만 보장되고 마지막 해는 팀 옵션입니다."
    if slug == "ryan-conwell":
        return "두 번째 시즌 보장액 $1,147,185와 세 번째 시즌 팀 옵션이 지명자 계약 보도·구단별 보도·연봉표에 일치합니다."
    prefix = "기존 1년 표기를 4년으로 늘렸습니다. " if slug == "trevon-brazile" else ""
    return (
        prefix
        + f"지명자 보도와 계약표에서 첫 {report['full']}시즌 보장, 마지막 시즌 팀 옵션을 확인했습니다."
    )


def projected(data, slug, deal, terms, observed, prior):
    rate = MAXIMUM[slug]
    start = deal.get("start", 2027)
    assert start == (2028 if slug == "devin-booker" else 2027)
    news = (
        deal["total"]
        if start == 2028
        else sum(r[0 if rate == 25 else 2] for r in data["maximum"][: len(terms)])
    )
    assert deal.get("total", news) == news
    deal.update(
        kind="projection",
        rate=rate,
        total=news,
        start=start,
        years=len(terms),
        option="PO",
    )
    deal["sources"].extend(["nbaCap", "cba2023"])
    if start == 2027:
        deal["sources"].append("hrProj")
    if slug == "shai-gilgeousalexander":
        deal["sources"].append("hrShai")
    # projectedCba와 동일하게 시즌마다 반올림한다.
    cap = observed["cba"]["salaryCap"]
    for _ in range(start - 2026):
        cap = (cap * 107 + 50) // 100
    first = max((cap * rate + 50) // 100, (prior * 105 + 50) // 100)
    assert terms[-1][2] == "PO"
    for i, t in enumerate(terms):
        t[0] = t[1] = (first * (100 + 8 * i) + 50) // 100
    if start == 2028:
        return (
            f"2028년부터 적용되는 최대 연장입니다. 보도 당시 예상 합계는 {money(news)}입니다. "
            f"게임은 캡이 매년 7% 오른다고 보고 {money(cap)}의 35%와 전년 연봉의 105% 중 큰 {money(first)}로 시작합니다. "
            "둘째 해에는 8% 인상과 선수 옵션이 있습니다. 미래 확정액은 아닙니다."
        )
    suffix = (
        " 로즈 조항을 넣지 않아 수상하더라도 30%로 올리지 않습니다."
        if rate == 25
        else ""
    )
    return (
        f"2027년 캡을 $176M으로 본 보도와 게임의 7% 성장 가정을 구분합니다. 게임은 {money(cap)}의 {rate}%로 시작해 매년 첫 급여의 8%씩 인상합니다. 미래 확정액은 아닙니다."
        + suffix
    )


def align_total(data, slug, report, deal, terms, seen, ranked):
    total = report["total"]
    actual = sum(t[0] for t in terms)
    published = sum(v[1] for v in seen)
    choice = report.get("option")
    if choice:
        assert seen[-1][5] == ("team" if choice == "TO" else "player")
    if slug == "aaron-gordon":
        amounts = data["profiles"][slug]["unlikely"]
        assert actual == published + sum(amounts) and published == total
        assert all(
            t[0] == t[1] == v[1] + extra and v[1] == v[2] == v[3]
            for v, t, extra in zip(seen, terms, amounts)
        )
        for t, v in zip(terms, seen):
            t[0] = t[1] = v[1]
        set_option(terms, choice)
        return "3년 기본급 합계 $103,608,840과 별도 성과 보너스 $5,443,200을 분리했습니다. 3% 이적 보너스는 계약 조항으로 표시합니다."
    if slug == "pj-washington":
        assert (
            actual == total == 88762440
            and published == 88762436
            and terms[0][0] == seen[0][1] == 19813044
        )
        deal["pending"] = True
        return "첫해 $19,813,044와 8% 인상은 일치합니다. 구단 연봉표 합계 $88,762,436과 개별 보도 $88,762,437, 연장 목록 $88,762,440 사이에 차이가 있어 연장 목록과 같은 기존 배분을 유지했습니다."
    if slug in SPLIT:
        assert actual == total == published and [t[0] for t in terms] != [
            v[1] for v in seen
        ]
        set_option(terms, choice)
        if (
            deal["start"] == 2026
            and ranked == seen[0][1] == seen[0][2]
            and ranked != terms[0][0]
        ):
            assert len(terms) == len(seen)
            assert all(v[1] == v[2] and not v[4] for v in seen)
            for t, v in zip(terms, seen, strict=True):
                # 양측 옵션은 선수가 원하면 단독으로 행사할 수 있다.
                assert v[3] == (0 if t[1] == 0 or t[2] == "MO" else v[1])
                if t[1] == t[0]:
                    t[1] = v[1]
                t[0] = v[1]
            return f"ESPN 급여 순위와 구단 연봉표에서 첫해 {money(ranked)}를 확인했습니다. 후속 연도는 구단 연봉표 배분을 적용했습니다. 보도와 연봉표의 총액은 같습니다."
        deal.update(pending=True)
        return "보도와 두 계약표의 총액은 같습니다. 연도별 배분은 차이가 있어 기존 금액을 유지하고 확인한 보장·옵션만 반영했습니다."
    if slug in SWITCH:
        assert published == total and (actual != total or slug == "pelle-larsson")
        assert len(seen) == len(terms)
        for i, v in enumerate(seen):
            opt = choice if choice and i == len(seen) - 1 else "none"
            expected = report.get("partial", {}).get(
                str(i + 1), 0 if opt == "TO" else v[1]
            )
            assert v[1] == v[2] and (v[3] == expected or (opt == "MO" and v[3] == 0)), (
                slug,
                i,
                v,
            )
            terms[i] = line(v[1], expected, opt)
        if slug == "pelle-larsson":
            return "총액과 별도로 첫해 약 $13.5M으로 시작하는 상승형 계약 보도가 있어 해당 연봉표와 마지막 해 양측 옵션을 적용했습니다."
        if slug == "cason-wallace":
            return "연장 기본급 $135M과 별도 인센티브 $800,000씩 5년을 분리했습니다. 보너스의 세부 달성 조건은 미확정이라 기본급에 포함하지 않습니다."
        if report.get("partial"):
            return "계약 총액·연도별 합계와 부분 보장액을 확인했습니다. 부분 보장은 전액 보장으로 바꾸지 않습니다."
        return "보도된 계약 기간과 총액에 일치하는 공개 연봉표를 반영했습니다. 연장 전 급여는 변경하지 않았습니다."
    if slug in ("kobe-sanders", "mohamed-diawara"):
        first = (data["minimum"][1][0] * 120 + 50) // 100
        values = [(first * (100 + i * 5) + 50) // 100 for i in range(3)] + [
            data["minimum"][1][3]
        ]
        assert (
            sum(values) == total
            and [v[1] for v in seen[:-1]] == values[:-1]
            and total - published == 474
        )
        assert seen[2][3] == seen[3][3] == 0 and report["full"] == 2
        terms[:] = [
            line(
                n,
                n if i < 2 else 0,
                "TO" if i == 3 else "none",
                previous_date(terms, i),
            )
            for i, n in enumerate(values)
        ]
        deal["sources"].append("hrMin")
        return "마지막 시즌 공개 표의 $3,019,000을 경력별 최저액 $3,019,474와 대조했습니다. 보도 총액과 일치하는 최저액을 적용했습니다."
    if slug == "isaiah-crawford":
        assert [v[1] for v in seen] == data["minimum"][2] and published + 90 == total
        assert (
            report["full"] == 0
            and not any(v[3] for v in seen)
            and seen[-1][5] == "team"
        )
        terms[:] = [
            line(v[1], 0, "TO" if i == 3 else "none") for i, v in enumerate(seen)
        ]
        deal.update(pending=True, option="TO")
        deal["sources"].append("hrMin")
        return "기존 2년을 4년 비보장 계약으로 조정했습니다. 구단·개인 연봉표와 경력별 최저액의 합계는 일치하고 계약 보도 총액과 $90 차이가 남습니다."
    if slug == "payton-pritchard":
        assert (
            actual == total == published - 90 and terms[0][0] * 108 == terms[1][0] * 100
        )
        set_option(terms, choice)
        return "두 번째 연장 급여는 첫해의 108%입니다. $90 높은 공개 표와 대조해 보도 총액에 맞는 기존 배분을 유지하고 양측 옵션을 적용했습니다."
    if slug == "collin-sexton":
        assert (
            actual == total == published + 300
            and terms[0][0] * 105 == terms[1][0] * 100
        )
        set_option(terms, choice)
        return "룸 예외와 5% 인상, 계약 보도 총액이 일치합니다. 공개 연봉표보다 $300 높은 기존 마지막 급여에 선수 옵션을 추가했습니다."
    if slug == "brandon-miller":
        deal.update(pending=True)
        return "초기 하락 후 상승하는 연장 보도와 연봉표가 다릅니다. 첫 급여가 향후 캡에 연동되고 연도별 합계에도 차이가 있어 기존 예측을 유지했습니다."
    if slug == "tari-eason":
        deal.update(pending=True)
        if ranked == seen[0][1] == seen[0][2]:
            # 둘째 해만 불일치한다. 전액을 둘째 해에 더하는 대신 첫 급여와 인상률로 각 행을 계산한다.
            rise = (ranked * 8 + 50) // 100
            values = [ranked + i * rise for i in range(5)]
            assert sum(values) == total and [
                n - v[1] for n, v in zip(values, seen, strict=True)
            ] == [0, 60000, 0, 0, 0]
            assert all(v[1] == v[2] == v[3] and not v[4] for v in seen)
            for t, value in zip(terms, values, strict=True):
                t[0] = t[1] = value
            set_option(terms, choice)
            return f"ESPN 급여 순위와 구단 연봉표가 첫해 {money(ranked)}로 일치합니다. 매년 첫해의 8%인 {money(rise)}씩 올리면 보도 총액과 맞습니다. 2027–28년은 두 번째 급여 {money(values[1])}를 추정해 적용했습니다. 공개 표 {money(seen[1][1])}와 $60,000 차이가 남습니다."
        return "총액 보도와 공개 표의 합계에 $60,000 차이가 있습니다. 5년과 선수 옵션은 일치하므로 금액은 기존 표를 유지했습니다."
    assert actual == total == published, (slug, actual, total, published)
    set_option(terms, choice)
    if slug == "brandin-podziemski":
        terms[-1][1] = terms[-1][0]
    if slug == "dillon-brooks":
        return "연장 구간의 합계는 일치합니다. 첫 시즌은 일반 캡에 포함하는 인센티브 $1,000,000과 기본급 $19,992,727을 구분했습니다."
    return "보도된 기간·합계와 게임 반영액이 일치합니다."


def align(data, observed, p, row, ref, prior, ranked=None):
    slug = ref[1]
    report = data["reports"].get(slug)
    profile = data["profiles"].get(slug)
    if not report and not profile:
        return
    assert not p["isTwoWay"] and prior.get("rows")
    if row["team"] != ref[0]:
        assert slug == "jordan-poole" and row["move"] > "2026-12-05" and not report
        return
    current = prior["rows"]
    if not report and slug not in MAXIMUM:
        row["profile"] = slug
        row["unlikely"] = profile["unlikely"]
        return
    start = report["start"] if report else 2027
    i = start - 2026
    terms = deepcopy(current[i:])
    seen = ref[4][i:]
    assert len(seen) == (report["years"] if report else 4)
    assert all(v[0] == start + j for j, v in enumerate(seen))
    report = report or {}
    deal = {
        k: report[k]
        for k in ("start", "years", "option", "total", "extra", "kicker", "method")
        if k in report
    }
    sources = [report[k] for k in ("source", "coverage", "story") if k in report]
    deal.update(kind="extension" if i else "salary", sources=sources)
    if profile:
        sources.append(slug)
        deal["signed"] = profile["signed"]
        if deal.get("option") == "MO":
            assert profile["options"][-1] == "TeamPlayer"
        if deal.get("extra") and any(profile["unlikely"]):
            assert sum(profile["unlikely"][i:]) == deal["extra"]
    if slug in MAXIMUM:
        note = projected(data, slug, deal, terms, observed, current[i - 1][0])
    elif "total" not in report:
        note = veteran_minimum(data, slug, report, deal, terms, seen, prior)
    elif report["source"] == "hrDraft" or slug == "jaden-bradley":
        note = second_round(
            data, slug, report, deal, terms, seen, prior, row["selection"]
        )
    else:
        note = align_total(data, slug, report, deal, terms, seen, ranked)
    if deal.get("option") == "MO":
        sources.append("story-pritchard-celtics")
        note += " 선수나 구단 중 한쪽만 행사해도 잔류하며, 양측이 모두 거절하면 FA가 됩니다."
    if deal.get("option"):
        assert terms[-1][2] == deal["option"]
    if deal.get("extra") and slug != "cason-wallace":
        note += " 별도 인센티브는 확정 급여에서 제외했습니다."
    assert len(terms) == deal["years"]
    deal.update(
        note=note,
        sources=list(dict.fromkeys(sources)),
        applied=sum(r[0] for r in terms),
    )
    assert (
        deal["applied"] == deal["total"]
        or deal.get("pending")
        or deal["kind"] in ("minimum", "projection")
    )
    row["deal"] = deal
    # option은 금액과 보장만 동일하고 마지막 행사권이 달라진 경우다.
    if current[i:] == terms:
        return
    before = [r[0] for r in current[i:]]
    changed = before != [r[0] for r in terms] or (
        not deal.get("option")
        or any(r[1] != t[1] for r, t in zip(current[i:-1], terms[:-1]))
    )
    if row["action"] != "correction":
        row["action"] = "correction" if changed else "option"
    current[i:] = terms
    if not i and current[0][0] != p["salary"]:
        prior["openingCap"] = current[0][0]
    if deal["kind"] in ("minimum", "second"):
        return
    if slug == "tim-hardawayjr":
        return
    option = deal.get("option", "")
    contract = f"2026-{26 + len(current)}"
    if not i:
        contract = f"{len(current)}yr ({contract})"
        if slug == "collin-sexton":
            contract += " Room MLE"
    else:
        contract += f" ({len(terms)}yr ext)"
    if option:
        contract += " " + option
    if deal.get("kicker"):
        contract += f" TK {deal['kicker']}%"
    prior["verifiedContract"] = contract


def validate(data, links):
    checked = {r["slug"] for r in links.values() if "deal" in r}
    assert checked == (set(data["reports"]) | set(MAXIMUM))
    assert all(r["deal"]["sources"] for r in links.values() if "deal" in r)
    assert sum(r.get("deal", {}).get("option") == "MO" for r in links.values()) == 6
