"""저장된 공개 수치로 계약 및 지명권 대조표를 재구성한다. 네트워크가 필요하지 않다."""

from collections import Counter, defaultdict
from copy import deepcopy
import argparse
import hashlib
import json
from pathlib import Path
import re

import contract_snapshot as snapshots
import opening_review as review
import roster_crosscheck as cross
import review_terms as deals
import review_incentives as incentives
import salary_ranks as rankings

APP = Path(__file__).resolve().parents[1]
FACTS = APP / "audit" / "observations.json"
DATA = APP / "src" / "data"
OPENING = DATA / "leagueData.json"
TARGET = DATA / "sourceBook.json"
# 표기 차이는 개별 선수 ID로 제한한다. 같은 성 또는 급여만으로 선수를 연결하지 않는다.
ALIASES = {
    "cha-christian-anderson-jr": "christian-anderson",
    "por-yang-hansen": "hansen-yang",
    "mem-gg-jackson": "gg-jackson-ii",
    "det-tolu-smith": "tolu-smith-iii",
    "sas-tw-david-jones-garcia": "david-jones",
    "uta-svi-mykhailiuk": "sviatoslav-mykhailiuk",
    "was-bub-carrington": "carlton-carrington",
    "dal-morez-johnson-jr": "morez-johnson",
    "nop-herb-jones": "herbert-jones",
    "cle-tw-zack-austin": "zach-austin",
    "chi-nic-claxton": "nicolas-claxton",
    "det-ron-holland": "ron-holland-ii",
    "lac-tw-cam-christie": "cameron-christie",
    "sac-darius-acuff-jr": "darius-acuff",
    "den-daron-holmes-ii": "daron-holmes",
    "lac-yanic-konan-niederhauser": "yanic-niederhauser",
    "nop-tw-jaron-pierre-jr": "jaron-pierre",
    "was-alex-sarr": "alexandre-sarr",
    "min-bones-hyland": "nahshon-bones-hyland",
}


def match(p, team, observations):
    slug = ALIASES.get(p["id"])
    key = snapshots.name(p["name"])
    possible = [
        r
        for r in observations
        if (r[1] == slug if slug else snapshots.name(r[2]) == key)
    ]
    if len(possible) != 1:
        return
    r = possible[0]
    if slug:
        assert r[0] == team and p["isTwoWay"] == r[3], slug
        # 투웨이 급여는 중도 계약의 일할액일 수 있어 신원 대조에 쓰지 않는다.
        if not r[3]:
            assert abs(p["salary"] - r[4][0][1]) <= 5000, (slug, p["salary"])
    return r


def nominal_end(p):
    span = re.search(r"\b\d{4}-(\d{2,4})\b", p["contract"])
    return 2027 if p["isExpiring"] else 2000 + int(span[1][-2:]) if span else None


CAREER_ALIASES = {
    "phi-labaron-philon": ("PHI", "Labaron Philon Jr."),
    "por-robert-williams-iii": ("POR", "Robert Williams"),
    "phx-dejounte-murray": ("NOP", "Dejounte Murray"),
    "nop-jalen-green": ("PHX", "Jalen Green"),
}


def bbr_entry(pool, team, player, observation):
    primary = pool[team, snapshots.name(player["name"])]
    secondary = pool[team, snapshots.name(observation[2])]
    candidates = primary or secondary
    if len(candidates) == 1:
        return candidates[0]


def decision(row):
    # 10월 1일 전 이미 행사된 당해 연도 옵션은 확정 급여다.
    if len(row) < 6 or row[0] <= 2026 or (row[7] and row[7] <= "2026-10-01"):
        return "none"
    return {"team": "TO", "player": "PO"}.get(row[5], "none")


def supplemental(p, reference, old, previous, detail=None):
    initial = reference[4][0][1]
    rows = reference[4]
    nominal = nominal_end(p)
    # 중간 경과가 다른 연도보다 구단·팀·선수와 기간·금액이 맞는 자료를 우선한다.
    if nominal:
        rows = [r for r in rows if len(r) < 7 or r[6] != "Declined" or nominal > r[0]]
    amounts = previous["contract"]["salaries"] if previous else []
    cap_match = abs(p["salary"] - initial) <= 5000
    agreement = len(amounts) == len(rows) and all(
        isinstance(a, int) and abs(a - r[1]) <= (5000 if not i else 1)
        for i, (a, r) in enumerate(zip(amounts, rows))
    )
    extension = bool(
        detail
        and detail["years"] == len(rows) - 1 == len(amounts) - 1
        and detail["guaranteed"] == sum(r[1] for r in rows[1:])
    )
    term_match = nominal is None or nominal == 2026 + len(rows)
    if reference[3] != p["isTwoWay"]:
        return "kind", "original"
    if p["isTwoWay"]:
        return ("tw" if p["salary"] == rows[0][2] else "tw-diff"), "original"
    if not (rows and all(v[0] == 2026 + i and v[1] > 0 for i, v in enumerate(rows))):
        return "gap", "original"
    if not cap_match and not agreement:
        return "cap", "baseline" if "rows" in old else "estimate"
    if not term_match and not (agreement or extension):
        return "term", "baseline" if "rows" in old else "estimate"
    if "rows" in old:
        existing = old["rows"]
        if len(rows) != len(existing) or any(
            abs(r[1] - v[0]) > (5000 if i == 0 else 1)
            for i, (r, v) in enumerate(zip(rows, existing))
        ):
            return "future", "baseline"
        updated = False
        for i, (r, entry) in enumerate(zip(rows, existing)):
            opt = decision(r)
            if opt != "none" and entry[2] != opt and entry[2] == "none":
                entry[2] = opt
                if opt == "TO":
                    entry[1] = 0
                    entry[3] = None
                updated = True
        return ("equal" if p["salary"] == initial else "round"), (
            "option" if updated else "baseline"
        )
    if previous and "years" not in old:
        old["years"] = previous["yos"]
    if not cap_match:
        old["openingCap"] = initial
    if not term_match:
        old["correctEnd"] = 2026 + len(rows)
    terms = []
    for i, r in enumerate(rows):
        _, cap, base, amount, incentive = r[:5]
        value = cap if i else old.get("openingCap", p["salary"])
        opt = decision(r)
        guaranteed = 0 if opt == "TO" else min(value, amount)
        vest = None
        if opt == "none" and guaranteed < value:
            if guaranteed == base and base == cap and not incentive:
                guaranteed = value
            else:
                # 보장 전환일을 발표하지 않은 경우 임의의 날짜를 생성하지 않는다.
                vest = "undisclosed"
        terms.append([value, guaranteed, opt, vest])
    old["rows"] = terms
    return (
        "term"
        if not term_match
        else "cap"
        if not cap_match
        else "equal"
        if initial == p["salary"]
        else "round"
    ), ("correction" if not term_match or not cap_match else "linked")


def identity(source, p, team):
    found = match(p, team, source["players"])
    if not found:
        return {}
    moves = [
        e
        for e in source["events"]
        if snapshots.name(e[2]) in (snapshots.name(found[2]), snapshots.name(p["name"]))
        and e[1] == found[0]
    ]
    return dict(
        slug=found[1],
        alias=p["id"] in ALIASES,
        **(dict(move=moves[0][0], tracker=moves[0][3]) if moves else {}),
    )


def encode(payload):
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"


def opening_taxes(data, facts):
    """구단별 납부 이력을 만들고 원본 동결 연도와 2차 기준 초과 추정치가 맞는지 대조한다."""
    rows = facts["prior"]
    assert list(rows) == ["2022", "2023", "2024", "2025"]
    assert facts["rates"][0] == [1, 1.25, 3.5, 4.75, 5.25, 5.75, 6.25, 6.75, 7.25, 7.75]
    assert facts["rates"][1] == [n + 2 for n in facts["rates"][0]]
    prior = {}
    repeaters = []
    for t in data["teams"]:
        club = t["id"]
        prior[club] = [
            {"year": int(y), "tax": r["teams"][club][0]} for y, r in rows.items()
        ]
        if sum(v["tax"] > 0 for v in prior[club]) >= 3:
            repeaters.append(club)
        for y, r in rows.items():
            if not r["second"]:
                continue
            flagged = "Frozen through" in t["picks"]["firstRound"][str(int(y) + 8)]
            assert (r["line"] + r["teams"][club][1] > r["second"]) == flagged, (club, y)
    assert sorted(repeaters) == facts["repeaters"]
    return prior


def generate(write=False):
    from trade_terms import identify as trade_window

    data = json.loads(OPENING.read_text())
    original = json.loads(snapshots.SOURCE.read_text())
    observed = json.loads(FACTS.read_text())
    terms, stats = snapshots.baseline()
    before = stats["연봉표 연결"]
    changes, original_charges = review.build(data, observed)
    extra, rosters = cross.index()
    contracts = deals.index()
    assert not set(extra["sources"]) & set(contracts["sources"])
    extra["sources"].update(contracts["sources"])
    rank_facts, rank_index = rankings.load()
    assert not set(extra["sources"]) & set(rank_facts["sources"])
    extra["sources"].update(rank_facts["sources"])
    changes["drafts"] = {}
    assert not set(extra["sources"]) & set(observed["sources"])
    changes["priorTax"] = opening_taxes(data, observed["taxes"])
    assert len(observed["players"]) == 525
    assert len(observed["picks"]) == 420
    assert all(data["cba"][key] == value for key, value in observed["cba"].items())
    assert len(set(r[1] for r in observed["players"])) == 525
    by_slug = {r[1]: r for r in observed["players"]}
    pool = defaultdict(list)
    for t in original["teams"]:
        for p in t["players"]:
            pool[t["abbr"], snapshots.name(p["name"])].append(p)
    used = set()
    links = {}
    for t in data["teams"]:
        team = t["id"]
        for p in t["players"]:
            key = p["id"]
            assert key not in links, key
            row = dict(team=team, **identity(observed, p, team))
            ref = by_slug.get(row.get("slug"))
            prior = terms.get(key, {})
            action = "baseline" if "rows" in prior else "original"
            if key in changes["remove"]:
                assert not ref
                row.update(profile="p-nicolas-batum")
                status, action = "declined", "excluded"
            elif not ref:
                status = "missing"
            else:
                assert ref[1] not in used, ref[1]
                used.add(ref[1])
                cross.identify(extra, rosters, p, ref, row, changes["drafts"])
                profile = observed["profiles"].get(ref[1])
                if profile:
                    row["profile"] = profile["source"]
                if ref[0] != team:
                    status = "moved"
                else:
                    previous = bbr_entry(pool, team, p, ref)
                    note = review.confirmed_cap(p, ref, prior, observed)
                    if note:
                        row["reason"] = note
                        status, action = "cap", "correction"
                    else:
                        status, action = supplemental(
                            p, ref, prior, previous, observed["checked"].get(key)
                        )
                    if ref[1] in review.ADD:
                        prior.update(years=profile["years"], signed=2025)
                        status, action = "added", "included"
                    if "years" not in prior and key in CAREER_ALIASES:
                        # 이적 전 구단이 보유했던 선수의 누적 경력만 사용한다.
                        former, fullname = CAREER_ALIASES[key]
                        [history] = pool[former, snapshots.name(fullname)]
                        if former != team:
                            assert row.get("tracker") == "official"
                        prior["years"] = history["yos"]
                        if former != team:
                            prior["acquired"] = 2026
                    if prior:
                        terms[key] = prior
                    if previous:
                        row["bbr"] = True
                        stamp = trade_window(previous, p["isTwoWay"])
                        if stamp and prior:
                            prior["tradeSigned"] = stamp
            if prior.get("rows"):
                assert "years" in prior, key
            row.update(status=status, action=action)
            if ref:
                cross.align(extra, observed, p, row, ref, prior)
                ranked = rankings.match(rank_index, row)
                # 같은 입력을 순위표 없이도 계산해 이번 교차 검증만의 효과를 보존한다.
                without = deepcopy(prior) if ranked and not ref[3] else None
                if without is not None:
                    deals.align(contracts, observed, p, deepcopy(row), ref, without)
                deals.align(contracts, observed, p, row, ref, prior, ranked)
                rankings.refine_first(row, ref, prior, contracts, ranked)
                if without is not None:
                    old = [v[0] for v in without["rows"]]
                    if old != [v[0] for v in prior["rows"]]:
                        assert prior["rows"][0][0] == ranked
                        row["beforeRanking"] = old
                incentives.adjust(contracts, observed, p, row, ref, prior)
            if prior.get("rows"):
                for n, (salary, guaranteed, opt, _) in enumerate(prior["rows"]):
                    assert 0 <= guaranteed <= salary and opt in (
                        "none",
                        "PO",
                        "TO",
                        "MO",
                    ), (
                        key,
                        n,
                        opt,
                    )
            links[key] = row
    all_ids = {
        f"{t['id']}:{y}:{r}"
        for t in data["teams"]
        for y in range(2027, 2034)
        for r in [1, 2]
    }
    assert set(observed["picks"]) == all_ids
    assert all(slug in links for slug in ALIASES)
    assert len(links) == 526
    assert all(
        k in observed["teams"].values()
        for v in observed["picks"].values()
        for k in v[0]
    )
    assert len(rosters) == 4 and len(links) == len(used) + 1
    assert sum(v.get("subsequentDecline", False) for v in links.values()) == 7
    deals.validate(contracts, links)
    incentives.validate(contracts, observed, links, terms)
    payload = dict(
        additionalSources=extra["sources"],
        unmatchedEspn=list(rosters.values()),
        contracts=links,
        unmatched=sorted(set(by_slug) - used),
        baseline=before,
        originalCharges=original_charges,
        digests={
            f.name: hashlib.sha256(f.read_bytes()).hexdigest()
            for f in [OPENING, FACTS, cross.FACTS, deals.FACTS, rankings.FACTS, snapshots.SOURCE]
        },
    )
    for path, values in [
        (snapshots.TARGET, terms),
        (DATA / "openingReview.json", changes),
        (TARGET, payload),
    ]:
        if write:
            path.write_text(encode(values))
        elif not path.exists() or path.read_text() != encode(values):
            raise SystemExit(f"생성 결과가 다릅니다. {path}")
    print(
        f"선수 {len(links)}명, 연도별 계약표 {before} → {sum('rows' in t for t in terms.values())}, 원픽 {len(all_ids)}개"
    )
    dates = [v["tradeSigned"] for v in terms.values() if "tradeSigned" in v]
    print("2026 서명일",dict(Counter(r["kind"] for r in dates)), "10월 1일 이후",sum(r["date"]>"2026-10-01" for r in dates))
    print(dict(Counter(row["status"] for row in links.values())))
    print(dict(Counter(row["action"] for row in links.values())))
    print("외부 명단에만 있는 선수", payload["unmatched"])
    print(
        "검증 명단",
        len(used),
        "명, 일반 계약",
        sum("rows" in v and k not in changes["remove"] for k, v in terms.items()),
        "건, 데드캡",
        sum(len(rows) for rows in changes["charges"].values()),
        "건",
    )
    return payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write", action="store_true", help="새 게임용 대조표와 계약표 생성"
    )
    from historical import export_game

    write = parser.parse_args().write
    generate(write)
    groups = export_game(write)
    print("과거 10개 지명 기수", groups[0]["series"][-1]["n"], "명, 10시즌 검증")
