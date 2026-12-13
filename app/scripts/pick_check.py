"""공개 양도·보호·순번 조건을 구단이 받는 입장에서 독립 검산한다.

게임의 정산 코드와 원장, 후보 목록을 호출하지 않는다. 추첨으로 이미 확정된
순번만 입력으로 쓰고 조건별 최종 수령 구단과 박탈을 대조한다.
"""

from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path

facts = json.loads(
    (Path(__file__).resolve().parents[1] / "audit/observations.json").read_text()
)
teams = frozenset(facts["teams"].values())
direct = defaultdict(dict)
for key, dest in facts["details"]["single"].items():
    orig, year, rd = key.split(":")
    direct[int(year), int(rd)][orig] = dest
# 12월 11일 거래는 제외. TOR 2031 2R은 9월 8일의 후속 거래 반영.
direct[2028, 2].pop("BKN")
direct[2031, 2]["TOR"] = "MEM"
direct[2027, 1]["NYK"] = "BKN"


def penalty(year):
    if year == 2029:
        return "IND"
    if year >= 2030:
        return "LAC"


def distribute(year, first, second, history):
    p = {v: i for i, v in enumerate(first, 1)}
    q = {v: i for i, v in enumerate(second, 31)}
    # 새 권리 부여 순서를 따라 갱신하지 않고 각 구단이 받아야 할 원픽을 먼저 계산한다.
    award = [dict(direct[year, r]) for r in (1, 2)]

    def give(club, *origins, rd=1):
        for origin in origins:
            dest = award[rd - 1]
            if origin in dest:
                raise ValueError(f"{year} {origin} {rd}R 중복 배분")
            dest[origin] = club

    def one(*ids):
        return sorted(ids, key=p.get)

    def two(*ids):
        return sorted(ids, key=q.get)

    def split(ids, winners, rd=2):
        ordered = (one if rd == 1 else two)(*ids.split())
        for club, origin in zip(winners.split(), ordered, strict=True):
            give(club, origin, rd=rd)

    def small(club, *origins):
        give(club, *origins, rd=2)

    if year == 2027:
        split("BKN HOU", "HOU BKN", 1)
        for origin, limit, dest in (
            ("DAL", 2, "CHA"),
            ("LAL", 4, "MEM"),
            ("MIA", 14, "CHA"),
        ):
            if p[origin] > limit:
                give(dest, origin)
        give("SAC" if p["SAS"] <= 16 else "OKC", "SAS")
        n, a = one("MIL", "NOP")
        give("NOP", n)
        give("NOP" if p[a] <= 4 else "ATL", a)
        if p["UTA"] <= 5:
            split("MIN CLE", "MEM PHX", 1)
        else:
            split("MIN CLE UTA", "MEM UTA PHX", 1)
        picks = one("OKC", "LAC", *(["DEN"] if p["DEN"] >= 6 else []))
        give("OKC", *picks[:-1])
        tor = one("TOR", picks[-1])
        give("LAC", tor[0])
        give("TOR", tor[1])
        if q["ATL"] > 55:
            small("DAL", "ATL")
        small("BKN" if p["LAL"] >= 5 else "MEM", "LAL")
        small("OKC" if p["SAS"] <= 16 else "SAC", "SAC", "CHA")
        split("BOS ORL", "UTA PHX")
        split("BKN DAL", "WAS MIL")
        early, late = two("POR", "NOP")
        small("CHA", early)
        small("HOU" if q[late] > 55 else "POR", late)
        first4, nop, nyk, last4 = two("OKC", "IND", "HOU", "MIA")
        small("NOP", nop)
        small("NYK", nyk)
        split("SAS " + last4, "SAS MIA")
        good, bad = two("GSW", "PHX")
        small("WAS", bad)
        split(f"{first4} {good} PHI", "PHI WAS PHI")
    elif year == 2028:
        if history[2027]["MIA"] <= 14:
            give("CHA", "MIA")
        split("DAL OKC", "OKC DAL", 1)
        split("MIN CHA", "CHA MIN", 1)
        # BOS의 SAS 선행 교환과 PHI의 두 권리.
        sas, bos = ("SAS", "BOS") if p["BOS"] == 1 else one("SAS", "BOS")
        give("SAS", sas)
        if p["LAC"] > 16:
            give("BOS", "LAC", bos)
        else:
            candidates = one("LAC", *(["PHI"] if p["PHI"] <= 8 else []))
            claimed, *rest = one(bos, *candidates)
            give("BOS", claimed)
            give("PHI", *rest)
        early, late = one("UTA", "CLE")
        split(early + " LAL", "UTA LAL", 1)
        split(late + " ATL", "ATL CLE", 1)
        # PHI가 양도되면 PHX 몫으로 남는 최하위 한 장을 먼저 정한다.
        # BKN이 PHI 원픽을 얻어도 NYK에 그 원픽을 보낼 수 없다.
        pool = one("BKN", "PHX", *(["PHI"] if p["PHI"] > 8 else []))
        net, phoenix = pool[:-1], pool[-1]
        eligible = [x for x in net if x != "PHI"]
        knick = max([*eligible, "NYK"], key=p.get)
        give("NYK", knick)
        give("BKN", *(x for x in net + ["NYK"] if x != knick))
        portland, mil = one("POR", "MIL")
        give("POR", portland)
        washington, phx = one("WAS", phoenix)
        give("PHX", phx)
        split(washington + " " + mil, "WAS MIL", 1)
        if q["BOS"] >= 46:
            small("NYK", "BOS")
        elif p["BOS"] == 1:
            small("SAS", "BOS")
        if q["DEN"] > 33:
            small("WAS", "DEN")
        if p["PHI"] <= 8:
            small("BKN", "PHI")
        split("GSW OKC MIL", "BOS PHI PHI")
        split("WAS LAL", "ORL WAS")
        early, late = two("IND", "PHX")
        small("NYK", late)
        split(early + " CHI", "CHI IND")
        cha, det = two("CHA", "LAC")
        small("CHA", cha)
        det_pool = [det, "NYK"]
        if history[2027]["DAL"] <= 2:
            small("CHA", "MIA")
        else:
            det_pool.append("MIA")
        if q["DET"] > 55:
            small("PHI", "DET")
        else:
            det_pool.append("DET")
        det_order = two(*det_pool)
        small("UTA", det_order[-1])
        small("DET", *det_order[:-1])

    elif year == 2029:
        split("HOU DAL PHX", "HOU HOU BKN", 1)
        split("POR BOS MIL", "POR WAS POR", 1)
        if p["LAC"] > 3:
            split("LAC PHI", "PHI LAC", 1)
        if p["ORL"] > 2:
            split("MEM ORL", "MEM ORL", 1)
        else:
            small("MEM", "ORL")
        if p["MIN"] <= 5:
            better, left = one("CLE", "UTA")
            give("UTA", better)
            own, last = one("CHA", left)
            # 보호된 MIN이 더 빠른 경우에만 CHA가 보유분 중 뒤쪽을 넘긴다.
            if p["MIN"] < p[last]:
                give("MIN", last)
                last = "MIN"
            split(own + " " + last, "CHA PHX", 1)
            small("UTA", "MIN")
        else:
            early, middle, late = one("MIN", "CLE", "UTA")
            give("UTA", early, middle)
            split("CHA " + late, "CHA PHX", 1)
            small("CHA", "MIN")
        split("DET NYK MIL", "DET DET CHI")
        split("IND WAS", "IND POR")
        split("ATL MIA", "CHA OKC")
        small(
            "OKC"
            if all(r["DEN"] <= 5 for r in [history[2027], history[2028], p])
            else "CHA",
            "DEN",
        )
    elif year == 2030:
        por, mil = one("MIL", "POR")
        give("POR", por)
        split(mil + " MIA", "MIL MIA", 1)
        lead, dal = one("DAL", "SAS")
        give("DAL", dal)
        if p["MIN"] == 1:
            give("SAS", lead)
        else:
            sas, rest = one(lead, "MIN")
            give("SAS", sas)
            if p["MIN"] <= 3:
                give("MIN", rest)
            else:
                split(rest + " CHA", "CHA MIN", 1)
        if p["GSW"] >= 21:
            give("MEM", "GSW")
        else:
            small("MEM", "GSW")
        was, remaining = one("WAS", "PHX")
        give("WAS", was)
        split(remaining + " MEM", "MEM PHX", 1)
        split("LAL UTA", "UTA LAL", 1)
        split("NOP ORL", "ORL NOP")
        split("CHI IND", "CHI IND")
        split("MIA HOU DEN", "MEM OKC OKC")
        split("LAC UTA", "CHA UTA")
        early, late = two("POR", "PHX")
        small("WAS", late)
        split(early + " WAS", "BOS PHI")
        if q["MEM"] > 50:
            small("MIN", "MEM")
        if q["CHA"] > 55:
            small("BOS", "CHA")
    elif year == 2031:
        split("SAS SAC", "SAS SAC", 1)
        split("BOS CLE", "UTA BOS")
        split("ORL NOP", "ORL OKC")
        split("MIN GSW", "CHI DET")
        if q["HOU"] >= 56:
            small("BOS", "HOU")
            small("OKC", "ATL")
        else:
            split("HOU ATL", "OKC HOU")
        was, rest = two("IND", "MIA")
        small("WAS", was)
        split(rest + " MEM", "MEM IND")
    elif year == 2032:
        if q["GSW"] >= 51:
            small("MEM", "GSW")
        chicago, suns = two("PHX", "HOU")
        small("CHI", chicago)
        best, philly = two("MEM", "PHI")
        lead, dc = two(best, "UTA")
        mem, no = two(lead, "NOP")
        small("MEM", mem)
        small("PHI", philly)
        small("WAS", dc)
        split(suns + " " + no, "PHX NOP")
    if 2028 <= year <= 2030 and p["DEN"] > 5:
        delivered = []
        for y, ranks in sorted(history.items()):
            if ranks["DEN"] <= 5 or (delivered and y - delivered[0] < 2):
                continue
            delivered.append(y)
        if (not delivered and year <= 2029) or (
            len(delivered) == 1 and year >= delivered[0] + 2
        ):
            give("OKC", "DEN")
    return [
        {k: alloc.get(k, k) for k in teams if rd != 1 or k != penalty(year)}
        for rd, alloc in enumerate(award, 1)
    ]


def validate_year(year, text, past):
    if len(text) != 360:
        raise ValueError("길이 오류")
    orders = [[], []]
    results = [{}, {}]
    for i in range(60):
        rd = i // 30
        orig, dest = text[6 * i : 6 * i + 3], text[6 * i + 3 : 6 * i + 6]
        if orig + dest == "------":
            if not penalty(year) or rd:
                raise ValueError("박탈 시점 오류")
            orders[rd].append(penalty(year))
        else:
            if dest not in teams:
                raise ValueError("수령 구단 오류")
            orders[rd].append(orig)
            results[rd][orig] = dest
    if any(set(order) != teams for order in orders):
        raise ValueError("원픽 중복 또는 누락")
    expected = distribute(year, *orders, past)
    for rd, (e, actual) in enumerate(zip(expected, results, strict=True), 1):
        if actual != e:
            diff = [
                (k, e.get(k), actual.get(k))
                for k in sorted(teams)
                if e.get(k) != actual.get(k)
            ]
            raise ValueError(f"{year} {rd}R 원픽, 검산, 실제 값 {diff}")
    past[year] = {k: i for i, k in enumerate(orders[0], 1)}
    return expected, orders


def check_paths(rows):
    n = rows["n"]
    summary = {}
    by_id = {r["id"]: sorted(r["observed"]) for r in rows["list"]}
    if set(rows["paths"]) != {"mixed", "lottery"}:
        raise ValueError("검산 경로 누락")
    for mode, traces in rows["paths"].items():
        if len(traces) != 7 * n:
            raise ValueError("경로 길이 오류")
        previous = facts["lottery"]["previous"]
        counts = defaultdict(Counter)
        digest = hashlib.sha256()
        first_seen = {}
        for index, record in enumerate(traces):
            digest.update(record.encode("ascii"))
            y = 2027 + index % 7
            seq = 1 + index // 7
            if y == 2027:
                history = {}
                two_back, one_back = previous["2025"], previous["2026"]
            try:
                result, (first, second) = validate_year(y, record, history)
            except ValueError as ex:
                raise ValueError(f"{mode} 경로 {seq}, {ex}") from ex
            if mode == "lottery":
                if second != first[:16][::-1] + first[16:]:
                    raise ValueError("3-2-1 추첨의 2라운드 순서 오류")
                actual = [club if club != penalty(y) else None for club in first[:5]]
                if (actual[0] and actual[0] == one_back[0]) or (
                    set(actual) & set(one_back) & set(two_back) & teams
                ):
                    raise ValueError(f"연속 추첨 제한 위반 {seq}, {y}")
                one_back, two_back = actual, one_back
            for rd, outcomes in enumerate(result, 1):
                for orig, dest in outcomes.items():
                    key = f"{orig}:{y}:{rd}"
                    counts[key][dest] += 1
                    first_seen.setdefault((key, dest), seq)
        if len(counts) != 415:
            raise ValueError("박탈 수량 오류")
        for key in facts["picks"]:
            observed = sorted(counts[key])
            if mode == "mixed":
                if by_id[key] != observed:
                    raise ValueError(f"{key} 공개한 후보 불일치")
            else:
                expected = {
                    owner: [counts[key][owner], first_seen[key, owner]]
                    for owner in observed
                }
                if rows["examples"][key] != expected:
                    raise ValueError(f"{key} 재생 예시 오류")
        valid = sum(sum(c.values()) for c in counts.values())
        moved = sum(
            sum(n for dest, n in cs.items() if dest != key[:3])
            for key, cs in counts.items()
        )
        if valid != 415 * n:
            raise ValueError("검산 표본의 지명 횟수 오류")
        summary[mode] = dict(
            runs=n,
            seasons=7 * n,
            entries=420 * n,
            assigned=valid,
            forfeited=5 * n,
            changed=moved,
            sha256=digest.hexdigest(),
        )
    return summary


def distinctions(owners, examples, picks):
    """아예 박탈된 픽은 수령 후보 차이로 세지 않는다. 사유는 중복 없이 대표 한 가지다."""
    labels = {
        "date": "기준일 이후 거래",
        "interpret": "교환 순서 해석",
        "constrained": "추첨 제약",
        "transfer": "단일 양도 내역 대조",
        "more": "게임에서 후보 추가",
        "less": "공개 표에만 후보 추가",
        "both": "양쪽에 다른 후보",
    }
    groups = {k: dict(title=title, n=0) for k, title in labels.items()}
    gaps = {}
    for p in picks:
        key = p["id"]
        original, state, latest = facts["picks"][key]
        ours = set(examples[key])
        if state == "lost":
            if ours:
                raise ValueError("박탈된 권리에 후보가 있음")
            continue
        extra = sorted(ours - set(original))
        missed = sorted(set(original) - ours)
        if not extra and not missed:
            continue
        if latest and latest > "2026-12-05":
            kind = "date"
        elif p.get("interpreted"):
            kind = "interpret"
        elif ours != set(owners[key]):
            kind = "constrained"
        elif key in facts["details"]["single"]:
            kind = "transfer"
        elif not missed:
            kind = "more"
        elif not extra:
            kind = "less"
        else:
            kind = "both"
        gaps[key] = dict(kind=kind, game=extra, listed=missed)
        groups[kind]["n"] += 1
    return dict(groups=groups, gaps=gaps)
