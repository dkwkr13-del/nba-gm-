"""7단계와 동일한 경로로 8~11단계의 시즌·선수·인사·결산·플레이오프를 집계한다."""

from argparse import ArgumentParser
from collections import Counter
from hashlib import sha256
from pathlib import Path
from statistics import fmean, median, stdev
from math import sqrt
import json
import balance_report as base
from historical import compare_records, paired_development
from assignment_report import assignment_table
from career_ranges import career_ranges
from experience import development_tables
from opportunity import summarize_later, summarize_minutes, summarize_peaks

ROOT = Path(__file__).resolve().parents[2]
SERIES = ("upsets", "sweeps", "game7", "finals", "championWins", "mvp")
TYPES = ("gm", "coach")
PROPS = ("fired", "hires", "reemployed", "returning", "retired")
FRESH = (
    "transfers",
    "withdrawn",
    "early",
    "replay",
    "heldCount",
    "heldPlayed",
    "heldGames",
    "heldMinutes",
    "heldPoints",
    "heldMissed",
    "reentry",
    "selectedAgain",
)


def assert_reportable(label, runs):
    if not runs:
        raise ValueError(label + " 경로 누락")
    for sample in runs:
        if sample["failures"]:
            raise ValueError(f"{label} {sample['seed']} 경고 {sample['failures'][:4]}")


def concentration(rows):
    """전체 최다승 동률 k팀 중 한 팀이 우승하면 최다승 대표 1팀의 우승 확률을 1/k로 센다."""
    champions = Counter(y["champion"] for y in rows)
    ties = 0
    first = []
    for y in rows:
        high = max(y["wins"])
        top = [club for club, n in zip(y["ids"], y["wins"], strict=True) if n == high]
        ties += int(len(top) > 1)
        first.append(int(y["champion"] in top) / len(top))
    return dict(
        n=len(rows),
        different=len(champions),
        max_count=max(champions.values()),
        first_share=base.pct(first),
        ties=ties,
        leaders=dict(champions.most_common()),
    )


def paired_effect(before, after, metric):
    """같은 시드의 두 후보군을 먼저 평균한다. 이전판과 신판의 차이로 95% t 구간을 계산한다."""

    def collect(paths):
        values = {(r["seed"], r["club"], r["mode"]): metric(r) for r in paths}
        seeds = {(seed, club) for seed, club, _ in values}
        if (
            len(seeds) != 20
            or len({s for s, _ in seeds}) != 20
            or len(paths) != 40
            or set(values) != {(s, c, m) for s, c in seeds for m in base.MODES}
        ):
            raise ValueError("시드당 기본과 생성 한 쌍씩 20쌍이 필요합니다")
        return {k: fmean(values[(*k, m)] for m in base.MODES) for k in seeds}

    a, b = collect(before), collect(after)
    if a.keys() != b.keys():
        raise ValueError("동일한 시드와 구단에서 비교하세요")
    change = [b[k] - a[k] for k in sorted(a)]
    mean = fmean(change)
    margin = 2.093 * stdev(change) / sqrt(len(a))
    return dict(
        n=len(a),
        before=fmean(a.values()),
        after=fmean(b.values()),
        change=mean,
        lo=mean - margin,
        hi=mean + margin,
    )


def compare_paths(before, after):
    metrics = {
        "okc_early": lambda r: base.pct(y["champion"] == "OKC" for y in r["years"][:5]),
        "okc_later": lambda r: base.pct(y["champion"] == "OKC" for y in r["years"][5:]),
        "league_leader": lambda r: concentration(r["years"])["first_share"],
        "champions": lambda r: len(set(y["champion"] for y in r["years"])),
        "missed": lambda r: fmean(m for y in r["years"][1:] for m in y["absences"]),
        "salaries": lambda r: base.pct(p for y in r["years"][1:] for p in y["pay"]),
        "veteran": lambda r: fmean(y["yearsOver40"] for y in r["years"][1:]),
        "pts": lambda r: fmean(y["avgPoints"] for y in r["years"][1:]),
        "new_minutes": lambda r: base.pct(y["rookieMin"] for y in r["years"][1:]),
        "starters": lambda r: fmean(
            sum(ovr >= 80 for ovr in y["ovr"]) for y in r["years"][1:]
        ),
    }
    return {k: paired_effect(before, after, fn) for k, fn in metrics.items()}


def postseason(rows):
    """모든 경기의 양 팀 합계를 사용한다. 시리즈 개수는 플레이인을 제외한 15개다."""
    series = [r["playoff"] for r in rows]
    n = sum(v["n"] for v in series)
    sums = Counter()
    plans = Counter()
    for po in series:
        sums.update(po["totals"])
        plans.update(po["adjustments"])
    rates = {
        k: sums[k] / (2 * n)
        for k in (
            "pts",
            "fga",
            "tpa",
            "fta",
            "ast",
            "stl",
            "blk",
            "reb",
            "tov",
            "fouls",
        )
    }
    for prefix, k in [("fg", "fg"), ("tp", "three"), ("ft", "ft")]:
        rates[k] = (
            100 * sums[prefix + "m"] / sums[prefix + "a"]
            if sums[prefix + "a"]
            else None
        )
    return dict(
        n=n,
        **rates,
        **{k: fmean(v[k] for v in series) for k in SERIES},
        **plans,
        locks_pct=100 * plans["locks"] / plans["plans"] if plans["plans"] else None,
    )


def lottery_summary(rows):
    """원픽 추첨, 박탈, 최종 소유를 나눈다. 비율의 분모는 해당 집단의 모든 참가 원픽 수다."""
    sizes = {"floor": 3, "outside": 7, "playin910": 4, "playin78": 2}
    groups = {group: [] for group in sizes}
    changed = lost = moved = 0
    for year in rows:
        lottery = year.get("lottery") or {}
        field = lottery.get("field", [])
        if (
            len(field) != 16
            or len({p[0] for p in field}) != 16
            or any(len(p) != 6 for p in field)
            or Counter(p[1] for p in field) != sizes
            or abs(sum(p[4] for p in field) - 1000) > 1e-5
            or len({p[3] for p in field}) != 16
            or sum(bool(p[5]) for p in field) != lottery.get("demoted")
        ):
            raise ValueError(f"{year['year']} 추첨 대상 또는 공 배분 오류")
        for _, group, earliest, finish, prob, demoted in field:
            if (
                finish < earliest
                or (group == "floor" and not demoted and finish > 12)
                or (demoted and prob)
            ):
                raise ValueError(f"{year['year']} 원픽 순위 제한 오류")
            groups[group].append((earliest, finish, prob, demoted))
        original = next((item[0] for item in field if item[3] == 1), None)
        if original != field[0][0]:
            raise ValueError(f"{year['year']} 최초 1순위 원픽 이동")
        changed += bool(lottery["owner"] and lottery["owner"] != original)
        lost += lottery["owner"] is None
        moved += lottery["demoted"]
    return dict(
        draws=len(rows),
        changed=changed,
        forfeited=lost,
        demoted=moved,
        groups={
            code: dict(
                n=len(seats),
                first=base.pct(rank == 1 for _, rank, _, _ in seats),
                expected=fmean(prob / 10 for _, _, prob, _ in seats),
                top5=base.pct(rank <= 5 for _, rank, _, _ in seats),
                top12=base.pct(rank <= 12 for _, rank, _, _ in seats),
                demoted=sum(frozen for *_, frozen in seats),
                blocked=sum(limit > 1 for limit, *_ in seats),
            )
            for code, seats in groups.items()
        },
    )


def fields(rows):
    result = dict(
        seasons=len(rows),
        games=sum(y["league"]["count"] for y in rows),
        amateur_games=sum(y["amateur"]["games"] for y in rows),
        choices=sum(y["picks"] for y in rows),
        members=fmean(y["amateur"]["members"] for y in rows),
    )
    for r in TYPES:
        for k in PROPS:
            result[r + "_" + k] = fmean(v["jobs"][r][k] for v in rows)
    for k in FRESH:
        result[k] = fmean(v["amateur"][k] for v in rows)
    picks = [v for y in rows for v in y["amateur"]["drafted"]]
    result.update(
        age=fmean(a for a, _ in picks),
        ovr=fmean(a for _, a in picks),
        draft80=sum(v >= 80 for _, v in picks) / len(rows),
        tied=fmean(y["freezes"]["total"] for y in rows),
        last=fmean(y["freezes"]["last"] for y in rows),
    )
    post = postseason(rows)
    return result | {"po_" + k: v for k, v in post.items()}


def breakdown(runs):
    rows = [y for r in runs for y in r["years"]]
    index = {y: [] for y in sorted(set(y["year"] for y in rows))}
    for y in rows:
        index[y["year"]].append(y)
    periods = {
        "opening": index[2027],
        "early": [y for y in rows if y["year"] <= 2031],
        "next10": [y for y in rows if 2027 < y["year"] <= 2037],
        "steady": [y for y in rows if y["year"] >= 2029],
        "later": [y for y in rows if y["year"] > 2031],
        "last": index[max(index)],
        "all": rows,
    }
    if max(index) >= 2076:
        periods["tail"] = [y for y in rows if y["year"] >= 2057]
    return periods, index


def stash_cohort(paths):
    """2027년 원지명 뒤 합류한 시점과 4년째 재진입을 별도로 검증한다."""
    by_year = [0, 0, 0]
    expired = again = n = 0
    for r in paths:
        for p in r["cohort"]:
            if p["contract"] != "stash":
                continue
            n += 1
            start = next((i for i in (1, 2, 3) if p["history"][i]["active"]), None)
            returned = p.get("reentryYear") == 2031
            if bool(start) == returned:
                raise ValueError(f"보유권 종료 확인 실패 {r['seed']} {p['key']}")
            if start:
                by_year[start - 1] += 1
            if returned:
                expired += 1
                again += int(bool(p.get("reentryPick")))
    signed = sum(by_year)
    return dict(
        n=n,
        signed=signed,
        expired=expired,
        again=again,
        by_year=by_year,
        rate=100 * signed / n if n else None,
    )


def stash_performance(paths):
    """2027년 지명 기준 출전 성과와 재지명 포함 2037년 계약 상태를 구분한다."""
    people = [p for r in paths for p in r["cohort"] if p["contract"] == "stash"]

    def totals(group):
        played = []
        active = by_id = 0
        for p in group:
            last = p["history"][10]
            joined = any(p["history"][i]["active"] for i in (1, 2, 3))
            if last["active"] and not last["activeById"]:
                raise ValueError("기수와 인물의 계약 상태 불일치")
            if not joined and (
                last["active"] or last["gp"] or last["min"] or last["starts15"]
            ):
                raise ValueError("합류하지 않은 지명자에게 출전 또는 계약이 귀속됨")
            active += int(last["active"])
            by_id += int(last["activeById"])
            if joined:
                played.append(last)
        return dict(
            n=len(group),
            signed=len(played),
            appeared=sum(y["gp"] > 0 for y in played),
            steady=sum(y["starts15"] > 0 for y in played),
            active=active,
            by_id=by_id,
            gp=median(y["gp"] for y in played) if played else None,
            minutes=median(y["min"] for y in played) if played else None,
            total_gp=sum(y["gp"] for y in played),
            total_min=sum(y["min"] for y in played),
        )

    if any(not 1 <= p["pick"] <= 60 for p in people):
        raise ValueError("해외 지명자의 순번 누락")
    bands = [
        dict(low=a, high=b, **totals([p for p in people if a <= p["pick"] <= b]))
        for a, b in ((1, 30), (31, 45), (46, 60))
    ]
    return dict(all=totals(people), bands=bands)


def relative_camps(before, after):
    """첫 계약을 관찰한 캠프가 달라도 양쪽에 5시즌의 추적 구간이 남는 사람만 맞춘다."""
    if before.keys() != after.keys():
        raise ValueError("최초 지명자가 다릅니다")

    def find(pool):
        cohort = {}
        late = 0
        for key, history in pool.items():
            if len(history) != 10 or any(type(v) is not bool for v in history):
                raise ValueError("인물별 캠프 기록이 불완전합니다")
            if not any(history):
                continue
            start = history.index(True)
            if start + 5 >= len(history):
                late += 1
                continue
            cohort[key] = start
        return dict(
            eligible=len(cohort), late=late, absent=len(pool) - late - len(cohort)
        ), cohort

    b, x = find(before)
    a, y = find(after)
    both = x.keys() & y.keys()
    delay = [x[key] - y[key] for key in both]
    years = []
    for k in range(1, 6):
        pairs = Counter((before[id][x[id] + k], after[id][y[id] + k]) for id in both)
        years.append(
            dict(
                year=k,
                before=pairs[True, True] + pairs[True, False],
                after=pairs[True, True] + pairs[False, True],
                both=pairs[True, True],
                beforeOnly=pairs[True, False],
                afterOnly=pairs[False, True],
                neither=pairs[False, False],
            )
        )
    return dict(
        before=b,
        after=a,
        n=len(both),
        earlier=sum(d > 0 for d in delay),
        gain=fmean(delay) if delay else None,
        years=years,
    )


def compare_stash(before, after):
    def appearances(path):
        result = {}
        for a in path["cohort"]:
            if a["contract"] != "stash":
                continue
            key = (path["seed"], path["mode"], path["club"], a["key"], a["pick"])
            if key in result or len(a["history"]) < 11:
                raise ValueError("해외 선수 중복 또는 추적 기간 부족")
            result[key] = [v["activeById"] for v in a["history"][1:11]]
        return result

    def pool(paths):
        return {
            key: record for path in paths for key, record in appearances(path).items()
        }

    x, y = pool(before), pool(after)
    if x.keys() != y.keys():
        raise ValueError("해외에 남은 최초 지명자와 순번이 일치하지 않습니다.")
    status = {"both": 0, "before": 0, "after": 0, "neither": 0}
    for key in x:
        old, new = x[key][-1], y[key][-1]
        code = (
            "both"
            if old and new
            else "before"
            if old
            else "after"
            if new
            else "neither"
        )
        status[code] += 1

    def change(metric):
        return paired_effect(
            before, after, lambda r: sum(metric(rec) for rec in appearances(r).values())
        )

    return dict(
        people=dict(
            ever=change(any),
            camps=change(sum),
            active10=change(lambda rec: rec[-1]),
            cross=status,
            matched=relative_camps(x, y),
        ),
        before=stash_cohort(before),
        after=stash_cohort(after),
        outcomes=dict(before=stash_performance(before), after=stash_performance(after)),
        signed_per_career=paired_effect(
            before, after, lambda r: stash_cohort([r])["signed"]
        ),
    )


def trace_people(paths):
    """2027년 계약 성과와 같은 인물의 재지명 이후까지 포함한 계약 성과를 함께 센다."""
    result = {}
    for i in (0, 1, 3, 5, 10):
        enrolled = [a for r in paths for a in r["cohort"] if a["pick"] <= 60]
        lines = [a["history"][i] for a in enrolled]
        if any(
            "activeById" not in line or (line["active"] and not line["activeById"])
            for line in lines
        ):
            raise ValueError("선수 ID별 계약 확인 누락")
        active = sum(row["active"] for row in lines)
        by_id = sum(row["activeById"] for row in lines)
        returned = [
            a for a in enrolled if a.get("reentryYear") and a["reentryYear"] <= 2027 + i
        ]
        result[str(i)] = dict(
            by_original=active / len(paths),
            by_id=by_id / len(paths),
            returned=len(returned),
            reselected=sum(bool(a.get("reentryPick")) for a in returned),
            later_contracts=by_id - active,
            appearances=len(enrolled),
        )
    return result


def signing_totals(rows):
    totals = dict(trades=0, parties=0, signed=0, vacancy=0, former=0)
    for y in rows:
        v = y.get("trading")
        if (
            not isinstance(v, dict)
            or v.keys() != totals.keys()
            or not all(type(x) is int and x >= 0 for x in v.values())
            or v["parties"] != v["signed"] + v["vacancy"]
            or v["former"] > v["signed"]
            or not 2 * v["trades"] <= v["parties"] <= 4 * v["trades"]
        ):
            raise ValueError("거래와 담당자 수가 맞지 않습니다")
        for key in totals:
            totals[key] += v[key]
    return totals


def apron_totals(rows):
    """한 구단이 한 해에 1·2차 선을 모두 넘어도 구단·시즌 하나로 센다."""
    changes = Counter()
    opening = closing = affected = 0
    for row in rows:
        a = row.get("apron", {})
        shifts = a.get("different")
        if (
            any(
                type(a.get(k)) is not int or a[k] < 0
                for k in ("opening", "closing", "affected")
            )
            or not isinstance(shifts, list)
            or len(set(shifts)) != len(shifts)
            or not set(shifts) <= set(row["ids"])
            or not len(shifts) <= a["affected"] <= 30
            or bool(a["affected"]) != bool(a["closing"])
            or a["opening"] < a["closing"]
            or (row["year"] == 2027 and a["opening"] != 43429384)
            or (row["year"] >= 2033 and a["opening"])
        ):
            raise ValueError("성과 보너스와 에이프런 구간 불일치")
        opening += a["opening"]
        closing += a["closing"]
        changes.update(shifts)
        affected += a["affected"]
    return dict(
        seasons=len(rows),
        opening=opening,
        closing=closing,
        affected=affected,
        shifts=sum(changes.values()),
        different=dict(changes.most_common()),
    )


def growth_totals(rows):
    totals = dict(checked=0, free=0, signed=0, vacancy=0)
    changes, grades = [], []
    # 평판 보정에 쓰인 앞선 빌드는 기록하지 않았으므로 그 표에는 0을 넣지 않는다.
    leaps = (
        dict(third=0, breakout=0, summer=0)
        if any("leaps" in row.get("developed", {}) for row in rows)
        else {}
    )
    coverage = (
        dict(coach=0, roster=0, report=0, unpublished=0)
        if any("coverage" in row.get("developed", {}) for row in rows)
        else {}
    )
    if coverage and not leaps:
        raise ValueError("기사가 있으나 도약 장부가 없습니다.")
    for row in rows:
        rec = row.get("developed", {})
        teams = rec.get("byClub", [])
        ratings = rec.get("grades", [])
        if (
            any(type(rec.get(k)) is not int or rec[k] < 0 for k in totals)
            or rec["signed"] + rec["vacancy"] != rec["checked"]
            or rec["free"] > rec["checked"]
            or not 0 < len(ratings) <= 30
            or any(type(n) is not int or not 0 <= n <= 100 for n in ratings)
            or len(teams) != 30
            or any(
                type(n) is not int
                or type(change) is not int
                or not 0 <= change <= min(n, 2)
                for n, change in teams
            )
            or sum(n for n, _ in teams) != rec["signed"]
        ):
            raise ValueError("성장 결산과 재임 기록 불일치")
        if leaps:
            found = rec.get("leaps", {})
            if (
                not isinstance(found, dict)
                or found.keys() != leaps.keys()
                or any(type(n) is not int or n < 0 for n in found.values())
                or not found["summer"]
                <= found["third"] + found["breakout"]
                <= rec["checked"]
            ):
                raise ValueError("성장 이벤트와 성과표가 맞지 않습니다.")
            for k in leaps:
                leaps[k] += found[k]
            if coverage:
                counts = rec.get("coverage", {})
                if (
                    not isinstance(counts, dict)
                    or counts.keys() != coverage.keys()
                    or any(type(n) is not int or n < 0 for n in counts.values())
                    or counts["roster"] > counts["coach"]
                    or counts["report"] + counts["coach"] + counts["unpublished"]
                    != found["third"] + found["breakout"]
                ):
                    raise ValueError("시즌의 성장 보도와 도약 건수가 다릅니다.")
                for k in coverage:
                    coverage[k] += counts[k]
        for key in totals:
            totals[key] += rec[key]
        changes.extend(change for _, change in teams)
        grades.extend(ratings)
    return dict(
        **totals,
        **(dict(leaps=leaps) if leaps else {}),
        **(dict(coverage=coverage) if coverage else {}),
        points=fmean(changes),
        rated=fmean(grades),
        elite=fmean(n >= 95 for n in grades) * 100,
        incumbents=len(grades),
        high=sum(n >= 95 for n in grades),
        rewarded=sum(n > 0 for n in changes),
    )


def compare_credit(before, after):
    def pairs(paths):
        return {(r["seed"], r["club"], r["mode"]): r["years"] for r in paths}

    old, new = pairs(before), pairs(after)
    if old.keys() != new.keys() or len(before) != len(after) or len(old) != len(before):
        raise ValueError("평판 비교 시작 조건 불일치")
    for key, years in old.items():
        for a, b in zip(years, new[key], strict=True):
            if a["year"] != b["year"]:
                raise ValueError("평판 비교 연도 불일치")
            aa, bb = a["developed"], b["developed"]
            if a["year"] == 2027 and [n for n, _ in aa["byClub"]] != [
                n for n, _ in bb["byClub"]
            ]:
                raise ValueError("첫 결산의 성장 실적 불일치")
            for d, offset in ((aa, 0), (bb, bb["checked"] // 30)):
                if any(
                    change > max(0, min(2, n - offset)) for n, change in d["byClub"]
                ):
                    raise ValueError("구단별 평판 상한 초과")
    result = {}
    for label, paths in (("before", before), ("after", after)):
        sections, _ = breakdown(paths)
        for key in ("opening", "last", "tail", "all"):
            if key in sections:
                result.setdefault(key, {})[label] = growth_totals(sections[key])
    return result


def summarize_periods(runs):
    periods, index = breakdown(runs)
    rows = {k: fields(s) for k, s in periods.items()}
    info = dict(
        periods=rows,
        trading=signing_totals(periods["all"]),
        apron={
            "all": apron_totals(periods["all"]),
            "byYear": {
                year: apron_totals(items)
                for year, items in index.items()
                if year <= 2033
            },
        },
        development={k: growth_totals(s) for k, s in periods.items()},
        stash=stash_cohort(runs),
        titles={k: concentration(v) for k, v in periods.items()},
        total_routes=sum(r["years"][-1]["journey"]["seasons"] for r in runs),
        total_stints=sum(r["years"][-1]["journey"]["moved"] for r in runs),
        lottery=lottery_summary(periods["all"]),
        approved=lottery_summary([y for y in periods["all"] if y["year"] <= 2029]),
        outcomes={},
    )
    for mode in base.MODES:
        paths = [r for r in runs if r["mode"] == mode]
        p = [
            sum(a["history"][10]["active"] for a in r["cohort"] if a["pick"] <= 60)
            for r in paths
        ]
        draft = [y["amateur"]["drafted"] for r in paths for y in r["years"][:1]]
        if p:
            info["outcomes"][mode] = dict(
                n=len(p),
                trace=trace_people(paths),
                mean=fmean(p),
                median=median(p),
                lo=min(p),
                hi=max(p),
                ovr=fmean(v[1] for batch in draft for v in batch),
                age=fmean(v[0] for batch in draft for v in batch),
            )
    return info, [{"year": year, **fields(yy)} for year, yy in index.items()]


def careers_by_period(runs):
    dates, _ = breakdown(runs)
    return {k: concentration(v) for k, v in dates.items()}


def slug(path):
    return json.loads(path.read_text())


def output_data(path, values):
    path.write_text(
        json.dumps(values, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    )


def integrity(label, runs):
    for path in sorted(runs.glob("*.json")):
        raw = path.read_bytes()
        r = json.loads(raw)
        yield dict(
            group=label,
            seed=r["seed"],
            mode=r["mode"],
            club=r["club"],
            years=len(r["years"]),
            n=sum(y["league"]["count"] for y in r["years"]),
            warnings=len(r["failures"]),
            sha256=sha256(raw).hexdigest(),
        )


def fixtures(folder):
    result = []
    for seed in (7001, 9993, 12919):
        sample = slug(folder / f"{seed}.json")
        if sample["seed"] != seed or [
            sample["results"][k]["n"] for k in ("regular", "playoff", "stress")
        ] != [1230, 1230, 240]:
            raise ValueError(seed)
        result.append(sample)
    assert_reportable("독립 경기", result)
    return result


def discipline(samples):
    out = {}
    for kind in ["regular", "playoff", "stress"]:
        rows = [s["results"][kind] for s in samples]
        n = sum(r["n"] for r in rows)
        calls = Counter()
        for r in rows:
            calls.update(r.get("calls", {}))
        out[kind] = dict(
            n=n,
            fouls=fmean([r["fouls"] for r in rows], [r["n"] for r in rows]),
            fouled=sum(r["fouled"] for r in rows) / (2 * n),
            calls=dict(calls),
            ots=sum(r["ot"] for r in rows),
            **{
                k: fmean([r[k] for r in rows], [r["n"] for r in rows])
                for k in ("pts", "fta", "tov")
            },
        )
    return out


def generate(opts):
    data = {
        name: base.read_runs(
            path,
            {"before": "after", "fresh": "confirmation", "long": "extended"}.get(
                name, name
            ),
        )
        for name, path in opts.paths.items()
    }
    for label, runs in data.items():
        assert_reportable(label, runs)
    samples = fixtures(opts.games)
    target = opts.out
    overview, _, _, sim = base.summarize(data, samples, target)
    base.write_table(target / 'ranges.csv', career_ranges(data))
    verification = {
        "versions": {
            "before": "7단계",
            "after": "11단계",
            "holdout": "11단계 별도 시드",
            "long": "11단계 50시즌",
            "fresh": "11단계 최종 추가 시드",
        }
    }
    calibration = base.read_runs(opts.tuning, "after")
    assert_reportable("성장 조정 전", calibration)
    base.write_table(target / "tuning.csv", list(integrity("tuning", opts.tuning)))
    paths, details = compare_records({**data, "tuning": calibration})
    details["effects"] = paired_development(calibration, data["after"])
    grouped = summarize_later(slug(opts.camps), data["long"])
    base.write_table(target / "later.csv", grouped)
    base.write_table(
        target / "minutes.csv", summarize_minutes({**data, "tuning": calibration})
    )
    base.write_table(
        target / "peaks.csv", summarize_peaks({**data, "tuning": calibration})
    )
    details["longChecks"] = [
        {k: r[k] for k in ("seed", "club", "mode", "matched", "complete")}
        for r in slug(opts.camps)
    ]
    base.write_table(target / "appearances.csv", paths)
    output_data(target / "history.json", details)

    eligibility = base.read_runs(opts.eligibility, "after")
    assert_reportable("권리 비교", eligibility)
    verification["slots"] = compare_stash(eligibility, data["after"])
    base.write_table(
        target / "eligibility.csv", list(integrity("eligibility", opts.eligibility))
    )
    earlier = base.read_runs(opts.credit, "long")
    assert_reportable("평판 비교", earlier)
    credit_final = base.read_runs(opts.credit_final, "long")
    assert_reportable("평판 비교 후", credit_final)
    verification["credit"] = compare_credit(earlier, credit_final)
    base.write_table(
        target / "credit-final.csv", list(integrity("credit-final", opts.credit_final))
    )
    base.write_table(target / "credit.csv", list(integrity("credit", opts.credit)))
    verification["prior_titles"] = careers_by_period(data["before"])
    verification["paired"] = compare_paths(data["before"], data["after"])
    jobs = []
    for name in ("after", "holdout", "long", "fresh"):
        info, tab = summarize_periods(data[name])
        verification[name] = info
        jobs.extend({"version": name, **row} for row in tab)
    base.write_table(target / "world.csv", jobs)
    base.write_table(target / "assignments.csv", assignment_table(data))
    growth, sites = development_tables(data)
    base.write_table(target / "usage.csv", growth)
    base.write_table(target / "sites.csv", sites)
    base.write_table(
        target / "paths.csv",
        [v for k, path in opts.paths.items() for v in integrity(k, path)],
    )
    rates = {field: label for label, field, *_ in base.METRICS}
    post = verification["after"]["periods"]["all"]
    for r in sim:
        key = next(k for k, v in rates.items() if v == r["metric"])
        value = post["po_" + key]
        r["career_po"] = value
        r["pass_career_po"] = abs(r["ref_po"] - value) <= r["tolerance"]
    base.write_table(target / "games.csv", sim)
    verification["discipline"] = dict(
        reference=discipline(fixtures(opts.previous)), final=discipline(samples)
    )
    verification["series"] = slug(opts.games / "series.json")
    verification["personal"] = slug(opts.personal)
    if (
        verification["series"]["n"] != 1800
        or len(verification["personal"]["records"]) < 15
    ):
        raise ValueError("비교 경기 또는 개인 커리어 누락")
    for k in ("tactic-adjusted", "tactic-fresh"):
        tactics = slug(opts.games / (k + ".json"))
        if len(tactics["all"]) != 14:
            raise ValueError(k)
        output_data(target / (k + ".json"), tactics)
    output_data(target / "verification.json", verification)
    print("기준 경로와 최종 점검")
    for k in opts.paths:
        v = overview[k]
        print(k, v["careers"], v["seasons"], "경고", v["warnings"])
    print("정규 및 독립 PO", overview["fixtures"]["passed"])
    print("커리어 PO", sum(r["pass_career_po"] for r in sim), "/", len(sim))


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    for key in (
        "before",
        "after",
        "holdout",
        "fresh",
        "long",
        "games",
        "previous",
        "personal",
        "eligibility",
        "tuning",
        "camps",
        "credit",
        "credit-final",
    ):
        p.add_argument("--" + key, type=Path, required=True)
    p.add_argument("--out", type=Path, default=ROOT / "reports/phase11")
    opts = p.parse_args()
    opts.paths = {
        k: getattr(opts, k) for k in ("before", "after", "holdout", "fresh", "long")
    }
    generate(opts)
