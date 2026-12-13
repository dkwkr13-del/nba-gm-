"""재현용 결과 집계. 독립된 단위는 커리어이며, 후속 관측값은 같은 경로의 반복 관측이다."""

from argparse import ArgumentParser
from collections import Counter, defaultdict
from pathlib import Path
from statistics import fmean, median, stdev, correlation
import csv
import json
import math

BANDS = [(1, 5), (6, 14), (15, 30), (31, 45), (46, 60), (61, 61), (1, 60)]
MODES = {"default": "기본", "generated": "생성"}
METRICS = [
    ("득점", "pts", "points", 115.6, 107.9, 3),
    ("야투 시도", "fga", "fga", 89.1, 85.1, 3.5),
    ("3점 시도", "tpa", "tpa", 37, 34.4, 3.5),
    ("자유투 시도", "fta", "fta", 23.5, 24.8, 3),
    ("야투 %", "fg", "fg", 47.1, 45.2, 1.5),
    ("3점 %", "three", "threePct", 36, 34.8, 1.5),
    ("자유투 %", "ft", "ft", 78.3, 77.1, 3),
    ("스틸", "stl", "stl", 8.4, 8, 1),
    ("블록", "blk", "blk", 4.8, 5.1, 1),
    ("턴오버", "tov", "tov", 14.5, 14.4, 1),
    ("리바운드", "reb", "reb", 43.8, 42.5, 2.5),
    ("어시스트", "ast", "ast", 26.7, 23.3, 2.5),
]
CLUBS = [
    t["id"]
    for t in json.loads((Path(__file__).resolve().parents[1] / "src/data/leagueData.json").read_text())[
        "teams"
    ]
]


def pct(xs):
    return fmean(xs) * 100


def quantile(xs, q):
    """Ordered linear interpolation, including both endpoints (type 7)."""
    if not xs:
        return None
    a = sorted(xs)
    v = q * (len(a) - 1)
    left, right = math.floor(v), math.ceil(v)
    return a[left] + (a[right] - a[left]) * (v - left)


def write_table(p, rows):
    columns = list(dict.fromkeys(k for row in rows for k in row))
    with p.open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns, lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({k: round(v, 5) if isinstance(v, float) else v for k, v in row.items()})


def read_runs(path, label):
    n = 50 if label in ("long", "extended") else 11
    if n == 50:
        expected = {(55001, "default", "BOS"), (55002, "generated", "WAS"), (55003, "default", "IND")}
        if label == "extended":
            expected.update({(55004, "generated", "ATL"), (55005, "default", "DEN"), (55006, "generated", "DAL")})
    else:
        indices = {"holdout": range(30, 35), "fresh": range(50, 55), "confirmation": range(70, 80)}.get(
            label, range(20)
        )
        expected = {(137 + 7919 * i, m, CLUBS[7 * i % 30]) for i in indices for m in MODES}
    data = [json.loads(p.read_text()) for p in sorted(path.glob("*.json"))]
    if len(data) != len(expected) or {(r["seed"], r["mode"], r["club"]) for r in data} != expected:
        raise ValueError(f"{path} 표본 수, 시드 또는 구단 불일치")
    for r in data:
        if [y["year"] for y in r["years"]] != list(range(2027, 2027 + n)):
            raise ValueError(f"{path}/{r['seed']} 시즌 누락")
        if any(("league" in y) != (label != "before") for y in r["years"]):
            raise ValueError(f"{path} 빌드 세대 불일치")
        if (
            len(r["cohort"]) != (101 if r["mode"] == "default" else 140)
            or sorted(p["pick"] for p in r["cohort"] if p["pick"] <= 60) != list(range(1, 61))
            or any(len(p["history"]) != n for p in r["cohort"])
        ):
            raise ValueError(f"{path}/{r['seed']} 2027년 표본 불일치")
    return data


def bands(runs, version):
    for m in MODES:
        rows = [r for r in runs if r["mode"] == m]
        if not rows:
            continue
        for low, high in BANDS:
            group = [[p for p in r["cohort"] if low <= p["pick"] <= high] for r in rows]
            players = [p for bucket in group for p in bucket]
            for k in (0, 1, 3, 5, 10):
                hist = [p["history"][k] for p in players]
                active = [h for h in hist if h["active"]]
                shares = [h["share"] * 100 for h in active]
                salaries = [h["salary"] for h in active if "salary" in h]
                counts = [sum(p["history"][k]["active"] for p in bucket) for bucket in group]
                yield dict(
                    version=version,
                    mode=m,
                    low=low,
                    high=high,
                    after_years=k,
                    careers=len(rows),
                    n=len(hist),
                    entry_ovr=fmean(p["ovr"] for p in players),
                    active=len(active),
                    pct_active=100 * len(active) / len(hist),
                    mean_active=fmean(counts),
                    median_active=median(counts),
                    sd_active=stdev(counts) if len(counts) > 1 else None,
                    min_active=min(counts),
                    max_active=max(counts),
                    tw=sum(h["tw"] for h in hist),
                    pct_played=pct(h["gp"] > 0 for h in hist),
                    pct_rotation=pct(h["starts15"] > 0 for h in hist),
                    pct_allstar=pct(h["stars"] > 0 for h in hist),
                    pct_retired=pct(h["retired"] for h in hist),
                    gp=fmean(h["gp"] for h in hist),
                    minutes=fmean(h["min"] for h in hist),
                    median_minutes=median(h["min"] for h in hist),
                    missed=fmean(h["missed"] for h in hist)
                    if version != "before" or "league" in rows[0]["years"][0]
                    else None,
                    share_p10=quantile(shares, 0.1),
                    share_median=quantile(shares, 0.5),
                    share_p90=quantile(shares, 0.9),
                    median_salary=quantile(salaries, 0.5),
                )


def matched(runs):
    """첫 캠프 계약자만 비교한다. 공통 집단의 양쪽에 같은 가중치를 주며 개별 선수를 뽑지 않는다."""
    for low, high in BANDS:
        signed = [
            (r["mode"], p)
            for r in runs
            for p in r["cohort"]
            if low <= p["pick"] <= high and p["history"][0]["active"]
        ]
        for key, fields in [
            ("signed", ()),
            ("age", ("age",)),
            ("ovr", ("ovr",)),
            ("age_ovr", ("age", "ovr")),
            ("age_ovr_pos", ("age", "ovr", "pos")),
        ]:
            groups = {m: defaultdict(list) for m in MODES}
            for mode, p in signed:
                camp = p["history"][0]
                traits = {"age": camp["age"], "ovr": p["ovr"], "pos": p["pos"].split("/")[0]}
                groups[mode][tuple(traits[k] for k in fields)].append(p)
            overlap = sorted(set.intersection(*(set(g) for g in groups.values())))
            weights = [min(len(g[cell]) for g in groups.values()) for cell in overlap]
            row = dict(low=low, high=high, match=key, cells=len(overlap), weight=sum(weights))
            for mode, g in groups.items():
                row[mode + "_n"] = sum(len(g[cell]) for cell in overlap)
                for k, value in (
                    ("age", lambda p: p["history"][0]["age"]),
                    ("ovr", lambda p: p["ovr"]),
                    ("active", lambda p: 100 * p["history"][10]["active"]),
                    ("rotation", lambda p: 100 * (p["history"][10]["starts15"] > 0)),
                    ("minutes", lambda p: p["history"][10]["min"]),
                    ("allstar", lambda p: 100 * (p["history"][10]["stars"] > 0)),
                ):
                    means = [fmean(map(value, g[cell])) for cell in overlap]
                    row[mode + "_" + k] = fmean(means, weights) if weights else None
            if weights:
                row["difference_pp"] = row["default_active"] - row["generated_active"]
            yield row


def paired(before, after):
    index = {(r["seed"], r["mode"]): r for r in before}
    for r in after:
        old = index[(r["seed"], r["mode"])]
        for k in (1, 3, 5, 10):

            def count(sample):
                return sum(p["history"][k]["active"] for p in sample["cohort"] if p["pick"] <= 60)

            yield dict(
                seed=r["seed"],
                club=r["club"],
                mode=r["mode"],
                after_years=k,
                before=count(old),
                after=count(r),
                delta=count(r) - count(old),
            )


def regular(rows):
    return [r["league"] for r in rows if "league" in r]


def fixture(rows, samples):
    for name, field, long_key, reg, po, tolerance in METRICS:

        def result(key):
            stats = [s["results"][key] for s in samples]
            value = fmean([s[field] for s in stats], [s["n"] for s in stats])
            return 100 * value if field in ("fg", "three", "ft") else value

        a, b = result("regular"), result("playoff")
        first = fmean(r["years"][0]["league"][long_key] for r in rows)
        later = fmean(y["league"][long_key] for r in rows for y in r["years"][1:])
        yield dict(
            metric=name,
            tolerance=tolerance,
            ref_reg=reg,
            reg=a,
            pass_reg=abs(reg - a) <= tolerance,
            ref_po=po,
            po=b,
            pass_po=abs(po - b) <= tolerance,
            first=first,
            later=later,
            pass_first=abs(reg - first) <= tolerance,
            pass_later=abs(reg - later) <= tolerance,
        )


def year_numbers(ys):
    """모든 버전에 있는 항목은 시즌의 같은 기준일과 같은 분모를 유지한다."""
    scores = [v for r in ys for v in r["wins"]]
    payroll = [v for r in ys for v in r["pay"]]
    salaries = [s * 100 for r in ys for s in r["salary"]]
    all_mpg = [v for r in ys for v in r["mpg"]]
    camps = [a for r in ys for a in r["ages"]]
    delta = dict(
        n=len(ys),
        pts=fmean(y["avgPoints"] for y in ys),
        roster=fmean(y["roster"] for y in ys),
        played=fmean(y["played"] for y in ys),
        gp=fmean(v for y in ys for v in y["gp"]),
        mpg_p10=quantile(all_mpg, 0.1),
        mpg_p50=median(all_mpg),
        mpg_p90=quantile(all_mpg, 0.9),
        age=fmean(camps),
        veterans=pct(a >= 35 for a in camps),
        superstars=fmean(sum(v >= 90 for v in y["ovr"]) for y in ys),
        starters=fmean(sum(v >= 80 for v in y["ovr"]) for y in ys),
        salary_p10=quantile(salaries, 0.1),
        salary_p50=median(salaries),
        salary_p90=quantile(salaries, 0.9),
        payroll=pct(payroll),
        wins_sd=stdev(scores),
        corr=correlation(scores, payroll),
        win60=fmean(sum(v >= 60 for v in y["wins"]) for y in ys),
        net_pct=pct(v for y in ys for v in y["net"]),
        loss_pct=pct(v < 0 for y in ys for v in y["net"]),
    )
    for k in ("taxTeams", "aboveApron", "floor", "fa", "topFa", "tw", "retired"):
        delta[k] = fmean(y[k] for y in ys)
    if "league" not in ys[0]:
        return delta
    reports = regular(ys)
    absences = [a for y in ys for a in y["absences"]]
    retired = [a for y in ys for a in y["retireAges"]]
    affiliate = [a for y in ys for a in y["affiliate"]]
    fiscal = [t for y in ys for t in y["fiscal"]]
    for k in (
        "twUsed",
        "twConverted",
        "twAdded",
        "orders",
        "medicalExits",
        "hardship",
        "opening14",
        "freeStars",
        "moved",
    ):
        delta[k] = fmean(y[k] for y in ys)
    for k in (
        "pace",
        "offense",
        "efg",
        "ts",
        "close",
        "blowout",
        "overtime",
        "threePct",
        "tpa",
        "fg",
        "ft",
        "reb",
        "ast",
    ):
        delta[k] = fmean(report[k] for report in reports)
    delta.update(
        injuries=fmean(y["injuries"] / 30 for y in ys),
        major=fmean(report["medical"]["major"] for report in reports),
        recurring=fmean(report["medical"]["recurring"] for report in reports),
        missed=fmean(absences),
        missed_p10=quantile(absences, 0.1),
        missed_p90=quantile(absences, 0.9),
        retire_n=len(retired) / len(ys),
        retire_age=fmean(retired) if retired else None,
        retire_p10=quantile(retired, 0.1),
        retire_p90=quantile(retired, 0.9),
        affiliate_n=len(affiliate) / len(ys),
        affiliate_gp=fmean(a[0] for a in affiliate) if affiliate else None,
        affiliate_mpg=fmean(a[1] for a in affiliate) if affiliate else None,
        starter_age=fmean(a for y in ys for a in y["starterAges"]),
        traded82=sum(len(y["tradedExtra"]) for y in ys),
        trade_n=fmean(len(y["tradingDates"]) for y in ys),
        rookie_share=pct(y["rookieMin"] for y in ys),
        repeaters=pct(t[6] for t in fiscal),
        maxGP=max(max(y["gp"]) for y in ys),
        over40=fmean(y["yearsOver40"] for y in ys),
        regular80=pct(v >= 80 for y in ys for v in y["gp"]),
        signed90=fmean(y["maxStars"] for y in ys),
        retention=fmean(y["returning"] / y["roster"] * 100 for y in ys),
        loss_m=fmean(min(0, t[0]) for t in fiscal) / 1e6,
        revenue_m=fmean(t[1] for t in fiscal) / 1e6,
        tax_m=fmean(t[2] for t in fiscal) / 1e6,
        dead_m=fmean(t[3] for t in fiscal) / 1e6,
        distribution_m=fmean(t[5] for t in fiscal) / 1e6,
    )
    return delta


def years(rows, version):
    for offset in range(len(rows[0]["years"])):
        ys = [r["years"][offset] for r in rows]
        yield dict(version=version, season=offset + 1, year=ys[0]["year"], **year_numbers(ys))


def competitive(runs):
    """구단 동일성 기준으로 하위권에서 3년 내 PO로 진출했는지 관측한다."""
    chances, success, delta = [], [], []
    unique, repeats, stretches, crowns = [], [], [], Counter()
    for r in runs:
        ys = r["years"]
        wins = [y["champion"] for y in ys]
        crowns.update(wins)
        unique.append(len(set(wins)))
        repeats.extend(a == b for a, b in zip(wins, wins[1:]))
        stretches.append(max(Counter(wins).values()))
        for i, y in enumerate(ys[:-3]):
            for club, v in zip(y["ids"], y["wins"]):
                if v > 30:
                    continue
                chances.append(club)
                future = ys[i + 1 : i + 4]
                success.append(any(club in z["playoffClubs"] for z in future))
                delta.append(future[-1]["wins"][future[-1]["ids"].index(club)] - v)
    return dict(
        distinct_champs=fmean(unique),
        back_to_back=pct(repeats),
        max_titles=fmean(stretches),
        opportunities=len(chances),
        rebuild=pct(success) if chances else None,
        change=fmean(delta) if delta else None,
        champions=dict(crowns.most_common()),
    )


def distributions(rows):
    ys = [y for r in rows for y in r["years"][1:]]
    result = []
    for low, high in [(18, 21), (22, 24), (25, 27), (28, 30), (31, 33), (34, 36), (37, 50)]:
        roster = [a for y in ys for a in y["appearances"] if low <= a[0] <= high]
        grow = [d for y in ys for a, d in y["growth"] if low <= a <= high]
        result.append(
            dict(
                low=low,
                high=high,
                n=len(roster),
                gp=fmean(b[2] for b in roster),
                minutes=fmean(b[3] for b in roster),
                salary_pct=pct(b[4] for b in roster),
                ovr=fmean(b[1] for b in roster),
                return_n=len(grow),
                change=fmean(grow) if grow else None,
            )
        )
    return result


def roles(rows):
    ys = [y for r in rows for y in r["years"][1:]]
    samples = [s for y in ys for s in y["positions"]]
    result = []
    for pos in ("PG", "SG", "SF", "PF", "C"):
        subset = [s for s in samples if s["pos"] == pos]

        def fraction(key):
            return 100 * sum(s[key] for s in subset) / sum(s[key] for s in samples)

        result.append(dict(pos=pos, n=fraction("n"), minutes=fraction("min"), salary=fraction("shares")))
    return result


def compensation(runs):
    ys = [y for r in runs for y in r["years"][1:]]
    # 개막 정규 계약자의 같은 시즌 기여를 묶어 본다. 시즌 중 이적 시 합산 기록이다.
    all_rows = [v for y in ys for v in y["service"]]
    groups = [
        ("scale", lambda v: v[6]),
        ("early", lambda v: not v[6] and v[2] is not None and v[2] < 4),
        ("mid", lambda v: not v[6] and v[2] is not None and 4 <= v[2] < 10),
        ("senior", lambda v: not v[6] and v[2] is not None and v[2] >= 10),
        ("unknown", lambda v: not v[6] and v[2] is None),
        ("under5", lambda v: v[3] < 0.05),
        ("5to15", lambda v: 0.05 <= v[3] < 0.15),
        ("15to25", lambda v: 0.15 <= v[3] < 0.25),
        ("25plus", lambda v: v[3] >= 0.25),
    ]
    for key, test in groups:
        sample = [v for v in all_rows if test(v)]
        if not sample:
            continue

        def frac(index):
            return 100 * sum(v[index] for v in sample) / sum(v[index] for v in all_rows)

        yield dict(
            group=key,
            n=len(sample),
            freq=len(sample) / len(ys),
            ovr=fmean(v[1] for v in sample),
            pay_pct=pct(v[3] for v in sample),
            pay_M=fmean(v[7] for v in sample) * 1e-6,
            payroll_share=frac(3),
            minutes_share=frac(4),
            pts_share=frac(5),
            minutes=fmean(v[4] for v in sample),
            inactive=pct(v[4] == 0 for v in sample),
        )


def clubs(runs):
    for club in CLUBS:
        records = []
        for r in runs:
            for y in r["years"]:
                i = y["ids"].index(club)
                records.append(
                    [
                        y["wins"][i],
                        y["pay"][i],
                        y["absences"][i],
                        y["net"][i],
                        club in y["playoffClubs"],
                        y["champion"] == club,
                        y["year"],
                    ]
                )

        def column(idx):
            return [r[idx] for r in records]

        yield dict(
            club=club,
            games=len(records) * 82,
            team_seasons=len(records),
            wins=fmean(column(0)),
            wins_p10=quantile(column(0), 0.1),
            wins_p90=quantile(column(0), 0.9),
            pay_pct=pct(column(1)),
            absent=fmean(column(2)),
            net_pct=pct(column(3)),
            playoffs=pct(column(4)),
            titles=sum(column(5)),
            early_titles=sum(r[5] for r in records if r[6] <= 2031),
            later_titles=sum(r[5] for r in records if r[6] > 2031),
        )


def summarize(data, samples, out):
    out.mkdir(exist_ok=True, parents=True)
    tab = [line for key, v in data.items() for line in years(v, key)]
    groups = [line for key, v in data.items() for line in bands(v, key)]
    pairs = list(paired(data["before"], data["after"]))
    sim = list(fixture(data["after"], samples))
    for name, table in [
        ("seasons", tab),
        ("cohorts", groups),
        ("paired", pairs),
        ("matched", list(matched(data["after"]))),
        ("games", sim),
        ("ages", distributions(data["after"])),
        ("positions", roles(data["after"])),
        ("salary", list(compensation(data["after"]))),
        ("teams", list(clubs(data["after"]))),
    ]:
        write_table(out / (name + ".csv"), table)
    overview = {}
    for name, runs in data.items():
        sections = {
            "opening": [r["years"][0] for r in runs],
            "next10": [y for r in runs for y in r["years"][1:11]],
            "all": [y for r in runs for y in r["years"]],
        }
        if name == "long":
            sections["tail"] = [y for r in runs for y in r["years"][30:]]
        index = [y for y in tab if y["version"] == name]
        info = dict(
            careers=len(runs),
            seasons=len(sections["all"]),
            warnings=sum(len(r["failures"]) for r in runs),
            periods={k: year_numbers(v) for k, v in sections.items()},
            alarms_cap=[s["season"] for s in index if not 100 <= s["payroll"] <= 130],
            alarms_apron=[s["season"] for s in index if s["aboveApron"] > 8],
            alarms_stars=[s["season"] for s in index[10:] if not 9.5 <= s["superstars"] <= 38],
        )
        if name != "before":
            info.update(
                competitive=competitive(runs),
                outside_absence=[s["season"] for s in index if not 250 <= s["missed"] <= 300],
            )
        overview[name] = info
    for m in MODES:
        changes = [p["delta"] for p in pairs if p["mode"] == m and p["after_years"] == 10]
        avg, margin = fmean(changes), 2.093 * stdev(changes) / math.sqrt(len(changes))
        overview["difference_" + m] = dict(
            mean=avg,
            ci_lo=avg - margin,
            ci_hi=avg + margin,
            decreased=sum(v < 0 for v in changes),
            unchanged=changes.count(0),
        )
    overview["fixtures"] = dict(
        games={k: sum(s["results"][k]["n"] for s in samples) for k in ("regular", "playoff", "stress")},
        warnings=sum(len(s["failures"]) for s in samples),
        passed={k: sum(row["pass_" + k] for row in sim) for k in ("reg", "po", "first", "later")},
    )
    (out / "summary.json").write_text(
        json.dumps(overview, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    )
    return overview, tab, groups, sim


def tables(d, timeline, groups, games):
    """분석 결과만 자동 생성한다. 구현 이력과 해석은 별도 마크다운에 기록한다."""
    lines = [
        "# 장기 실험 집계",
        "",
        "[검증 기준](BALANCE_PROTOCOL.md) · [실험 해석과 재실행](BALANCE.md)",
        "",
        "시즌 단위 수치는 소수 둘째 자리에서, 인원 및 비율은 대체로 소수 첫째 자리에서 표시한다. "
        "시드별로 집계한 원본과 소수점 이하 수치는 별도 JSON·CSV에서 확인할 수 있다.",
        "",
        "## 표본과 정합성",
        "",
        "| 버전 | 커리어 | 시즌 | 정규 경기 | 검사 경고 |",
        "|---|---:|---:|---:|---:|",
    ]

    def add(*args):
        lines.extend(args)

    def fmt(v):
        return "—" if v is None else f"{v:.1f}"

    names = dict(before="비교판", after="통합판", holdout="추가 검증", long="50시즌 경로")
    for k, label in names.items():
        a = d[k]
        add(f"| {label} | {a['careers']} | {a['seasons']} | {a['seasons'] * 1230:,} | {a['warnings']} |")
    add(
        "",
        "경고는 스크립트가 검사한 정합성 위반이다. 아래의 밸런스 허용 범위는 별도로 계산했다.",
        "",
        "## 2027년 지명 60명 중 10년 후 계약 보유",
        "",
        "| 후보군 | 버전 | 커리어 | 평균 | 중앙값 | 표준편차 | 범위 | 계약 비율 |",
        "|---|---|---:|---:|---:|---:|---:|---:|",
    )
    for mode, label in MODES.items():
        for k in ("before", "after", "holdout"):
            b = next(
                t
                for t in groups
                if t["version"] == k
                and t["mode"] == mode
                and t["low"] == 1
                and t["high"] == 60
                and t["after_years"] == 10
            )
            add(
                f"| {label} | {names[k]} | {b['careers']} | {b['mean_active']:.2f} | {b['median_active']:.1f} "
                f"| {b['sd_active']:.2f} | {b['min_active']}–{b['max_active']} | {b['pct_active']:.1f}% |"
            )
    add("")
    for m, label in MODES.items():
        z = d["difference_" + m]
        add(
            f"- {label} 후보군의 동일 시드 전후 차이는 평균 {z['mean']:+.2f}명, "
            f"평균 차이의 95% 구간은 {z['ci_lo']:+.2f}~{z['ci_hi']:+.2f}명이다. "
            f"20개 중 감소 {z['decreased']}개, 동일 {z['unchanged']}개다."
        )
    add(
        "",
        "같은 시드·구단을 한 쌍으로 묶어 후보군별 차이 20개에 대한 t 구간으로 계산했다. "
        "이 범위는 게임의 시드 간 편차를 나타낸다. 실제 NBA를 추정하는 구간으로 쓰지 않는다.",
    )
    for m, label in MODES.items():
        selected = [t for t in groups if t["version"] == "after" and t["mode"] == m]

        def band(row):
            return "미지명" if row["low"] == 61 else f"{row['low']}–{row['high']}"

        def active(b, year):
            return next(
                t["pct_active"]
                for t in selected
                if t["low"] == b["low"] and t["high"] == b["high"] and t["after_years"] == year
            )

        final = [t for t in selected if t["after_years"] == 10]
        add(
            "",
            "### " + label + " 후보군",
            "",
            "| 순위 | 표본 | 1년 후 보유 % | 3년 % | 5년 % | 10년 % | 데뷔 % | 로테이션 % | 올스타 % | 은퇴 % |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        )
        for b in final:
            add(
                f"| {band(b)} | {b['n']:,} | {active(b, 1):.1f} | {active(b, 3):.1f} | {active(b, 5):.1f} "
                f"| {active(b, 10):.1f} | {b['pct_played']:.1f} | {b['pct_rotation']:.1f} "
                f"| {b['pct_allstar']:.1f} | {b['pct_retired']:.1f} |"
            )
        add(
            "",
            "| 순위 | 평균 누적 경기 | 평균 누적 분 | 중앙 누적 분 | 평균 결장 | 10년 후 계약자 | 연봉 중앙값 | 캡 대비 P10 · P50 · P90 |",
            "|---|---:|---:|---:|---:|---:|---:|---:|",
        )
        for b in final:
            salary = f"${b['median_salary'] / 1e6:.1f}M" if b["median_salary"] is not None else "—"
            percentiles = " · ".join(fmt(b["share_" + s]) for s in ["p10", "median", "p90"])
            add(
                f"| {band(b)} | {b['gp']:.1f} | {b['minutes']:,.0f} | {b['median_minutes']:,.0f} "
                f"| {b['missed']:.1f} | {b['active']} | {salary} | {percentiles} |"
            )
        add(
            "",
            "| 지명 구간 | 평균 시작 OVR | 첫 캠프 평균 계약 수 | 10년 후 평균 계약 수 |",
            "|---|---:|---:|---:|",
        )
        for b in final:
            first = next(
                z
                for z in selected
                if z["after_years"] == 0 and z["low"] == b["low"] and z["high"] == b["high"]
            )
            add(f"| {band(b)} | {b['entry_ovr']:.1f} | {first['mean_active']:.2f} | {b['mean_active']:.2f} |")
    add(
        "",
        "데뷔·로테이션·올스타는 10년간 한 번이라도 달성한 비율이다. 로테이션은 한 시즌에 정규 30경기 이상, 경기당 15분 이상을 모두 충족하는 경우다. "
        "누적 경기·분·결장에는 한 번도 뛰지 못한 선수도 포함한다. 신체 상태에 따른 결장은 계약하고 있던 기간의 NBA 정규 경기만 집계한다. "
        "연봉은 2037년 캠프 계약자 기준이며 캡 대비 값의 단위는 %다. 시장 이탈과 은퇴는 구분한다.",
        "",
        "## 팀 경기당 12개 지표",
        "",
        "독립 경기 표본은 3개 시드에서 정규 3,690경기와 플레이오프 조건 3,690경기로 구성했다. "
        "부상·휴식 등 특수 조건 720경기는 정합성 검사에만 사용했다. 커리어 첫해는 40시즌, 이후는 400시즌에 대한 정규 평균이다. "
        "허용 범위를 벗어난 값은 굵게 표시했다.",
        "",
        "| 지표 | 허용 폭 | 정규 기준 | 독립 정규 | 커리어 첫해 | 이후 10년 | PO 기준 | 독립 PO |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    )
    for row in games:

        def code(field):
            label = f"{row[field]:.2f}"
            return label if row["pass_" + field] else "**" + label + "**"

        add(
            f"| {row['metric']} | ±{row['tolerance']} | {row['ref_reg']} | {code('reg')} "
            f"| {code('first')} | {code('later')} | {row['ref_po']} | {code('po')} |"
        )
    g = d["fixtures"]
    add(
        "",
        f"허용 범위 내 항목은 독립 정규 {g['passed']['reg']}/12, 독립 PO {g['passed']['po']}/12, "
        f"첫 시즌 {g['passed']['first']}/12, 이후 10년 {g['passed']['later']}/12다. 경기 검사 경고는 {g['warnings']}건이다.",
        "",
        "## 리그 및 50시즌 경로",
        "",
        "열의 연도는 시즌 종료 연도다. 50시즌 행은 같은 세 경로의 해당 시즌 평균이다. 장기 추이 해석 시 표본 수에 유의한다.",
        "",
        "| 표본 | 연도 | 득점 | 페이스 | 캡 대비 급여 % | 사치세 팀 | 2차 초과 | 하한 미만 | 90+ | 평균 나이 | 팀 결장 | 은퇴 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    )
    for y in timeline:
        k = y["version"]
        if y["season"] not in ([1, 5, 10, 20, 30, 40, 50] if k == "long" else [1, 6, 11]):
            continue
        fields = [
            "pts",
            "pace",
            "payroll",
            "taxTeams",
            "aboveApron",
            "floor",
            "superstars",
            "age",
            "missed",
            "retire_n",
        ]
        add(f"| {names[k]} | {y['year']} | " + " | ".join(fmt(y.get(v)) for v in fields) + " |")
    add(
        "",
        "급여는 정규시즌 종료 시점 데드캡 포함, 90+는 개막 명단 내 OVR 90 이상, 결장은 부상·질병에 의한 한 팀당 선수 경기, 은퇴는 그해 리그 전체 건수다. "
        "비교판에서 측정하지 않은 항목은 —로 표시했다. 경기당 페이스는 기록한 공격권을 48분 기준으로 환산했다.",
        "",
        "| 측정 구간 | 팀 결장 P10 · 평균 · P90 | 투웨이 출전 | 정규 전환 | 보충 | G리그 선수 | G리그 경기 | 단기 대체 출전 | 은퇴 나이 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    )
    for label, k, interval in [
        ("첫 시즌", "after", "opening"),
        ("이후 10년", "after", "next10"),
        ("추가 검증", "holdout", "all"),
        ("31~50시즌", "long", "tail"),
    ]:
        a = d[k]["periods"][interval]
        add(
            f"| {label} | {a['missed_p10']:.0f} · {a['missed']:.1f} · {a['missed_p90']:.0f} | "
            + " | ".join(
                fmt(a.get(z))
                for z in [
                    "twUsed",
                    "twConverted",
                    "twAdded",
                    "affiliate_n",
                    "affiliate_gp",
                    "hardship",
                    "retire_age",
                ]
            )
            + " |"
        )
    add(
        "",
        "투웨이 출전은 캠프 투웨이 선수 중 NBA 출전자를 센다. 전환과 보충은 시즌 중의 건수다. "
        "G리그는 기록이 있는 선수의 인원과 평균 경기 수다. 단기 대체는 시즌 중 리그 전체 선수 경기다.",
        "",
        "## 경쟁과 재정",
        "",
        "| 표본 | 경로당 우승 구단 | 연속 우승 % | 30승 이하 사례 | 3년 내 PO % | 3년 뒤 승수 변화 | 급여·승수 상관 | 적자 비율 % |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    )
    for k in ("after", "holdout", "long"):
        c = d[k]["competitive"]
        a = d[k]["periods"]["all"]
        add(
            f"| {names[k]} | {c['distinct_champs']:.1f} | {c['back_to_back']:.1f} | {c['opportunities']:,} "
            f"| {c['rebuild']:.1f} | {c['change']:+.1f} | {a['corr']:.2f} | {a['loss_pct']:.1f} |"
        )
    add(
        "",
        "30승 이하로 마치고 이후 3시즌을 관측할 수 있는 구단·시즌을 센다. PO는 플레이인을 통과한 16팀이다. "
        "이 지표에는 같은 구단의 중복 관찰과 평균 회귀가 포함된다. 상관계수는 모든 구단·시즌의 캡 대비 급여와 승수 간 피어슨 상관이다.",
        "",
        "## 연도별 경보 조건",
        "",
    )
    add(
        "표본별 평균이 경보 기준 밖에 있었던 시즌의 번호다. 첫 시즌은 2026–27시즌이다.",
        "",
        "| 표본 | 팀 결장 | 캡 대비 급여 | 2차 에이프런 | OVR 90 이상 |",
        "|---|---|---|---|---|",
    )
    for k in ("after", "holdout", "long"):
        flags = ("outside_absence", "alarms_cap", "alarms_apron", "alarms_stars")
        values = [", ".join(map(str, d[k][name])) or "없음" for name in flags]
        add(f"| {names[k]} | " + " | ".join(values) + " |")
    return "\n".join(lines) + "\n"


def main():
    parser = ArgumentParser(description=__doc__)
    for name in ["before", "after", "holdout", "long", "games", "out"]:
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    data = {name: read_runs(getattr(args, name), name) for name in ["before", "after", "holdout", "long"]}
    samples = [json.loads(p.read_text()) for p in sorted(args.games.glob("*.json"))]
    if (
        len(samples) != 3
        or {s["seed"] for s in samples} != {7001, 9993, 12919}
        or not all(
            s["N"] == 1230
            and [s["results"][k]["n"] for k in ("regular", "playoff", "stress")] == [1230, 1230, 240]
            for s in samples
        )
    ):
        raise ValueError("독립 경기 검사의 시드와 경기 수를 확인하세요")
    result = summarize(data, samples, args.out)
    (args.out / "BALANCE_TABLES.md").write_text(tables(*result))
    print(
        "커리어",
        sum(len(v) for v in data.values()),
        "시즌",
        sum(len(r["years"]) for v in data.values() for r in v),
    )
    print("경기 검사", result[0]["fixtures"])
    if any(r["failures"] for runs in data.values() for r in runs) or any(s["failures"] for s in samples):
        raise SystemExit("검사 경고가 있습니다. 원본 JSON의 failures를 확인하세요.")


if __name__ == "__main__":
    main()
