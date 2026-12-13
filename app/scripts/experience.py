"""두 캠프에 연속 등록된 선수의 실전·성장, 정규시즌 전체 진단과 결장.

성장 표본은 출전 또는 정규 계약을 요구하지 않는다. 무소속·은퇴한 선수는
다음 캠프와 비교할 수 없다. 진단 표본은 별개로, 모든 구단의 정규시즌이다.
"""

from collections import Counter, defaultdict

SITES = {
    "knee",
    "ankle",
    "thigh",
    "calf",
    "foot",
    "back",
    "hand",
    "shoulder",
    "head",
    "other",
    "illness",
    "unknown",
}
AGES = (16, 19, 23, 26, 27, 29, 30, 32, 33, 34, 35, 36)
ROLES = {"rotation", "bench", "injury", "affiliate", "limited"}
BOX = ("incidents", "recurrence", "major", "missed")
GROWTH = (
    "players",
    "change",
    "squared",
    "loss",
    "up",
    "flat",
    "nba",
    "minutes",
    "games",
    "missed",
    "two",
    "new",
    "headroom",
    "gap",
)


def role_of(gp, minutes, games, missed):
    if missed >= 30:
        return "injury"
    if gp >= 30:
        return "rotation" if minutes >= gp * 15 else "bench"
    if games >= 10:
        return "affiliate"
    return "limited"


def season_totals(s):
    rows = s["experience"]
    if (
        not rows
        or len(rows) != s["returning"]
        or [row[:2] for row in rows] != s["growth"]
    ):
        raise ValueError("성장 표본과 캠프 비교 인원이 다릅니다.")
    growth = defaultdict(Counter)
    for row in rows:
        a, d, gp, m, g, miss, y, ovr, peak, two = row
        if (
            any(type(v) is not int for v in row)
            or not 16 <= a < 60
            or not 25 <= ovr <= 99
            or d > 8
            or not 25 <= ovr + d <= 99
            or min(gp, m, g, miss, y) < 0
            or g > 50
            or (not gp and m)
            or (peak and (peak > 99 or ovr > peak or ovr + d > peak))
            or (y and not peak)
            or two not in (0, 1)
        ):
            raise ValueError(f"{s['year']}년 실전·성장 범위 오류 {row}")
        key = max(i for i in AGES if a >= i), role_of(gp, m, g, miss)
        growth[key].update(
            players=1,
            change=d,
            squared=d * d,
            loss=int(d < 0),
            up=int(d >= 2),
            flat=int(d == 0),
            nba=gp,
            minutes=m,
            games=g,
            missed=miss,
            two=two,
            new=int(0 < y <= 3),
            headroom=int(bool(peak)),
            gap=(peak - ovr) if peak else 0,
        )
    medical = s["league"]["medical"]
    sites = medical["sites"]
    totals = Counter()
    for name, values in sites.items():
        if (
            name not in SITES
            or set(values) != set(BOX)
            or any(type(v) is not int or v < 0 for v in values.values())
            or max(values["major"], values["recurrence"]) > values["incidents"]
            or (name == "illness" and values["major"] + values["recurrence"])
        ):
            raise ValueError(f"{name} 진단 오류")
        totals.update(values)
    if (
        not sites
        or totals["missed"] != s["missed"]
        or not totals["incidents"] == s["injuries"] == medical["injuries"]
        or totals["recurrence"] != medical["recurring"]
        or totals["major"] != medical["major"]
        or round(totals["missed"] / 30, 3) != medical["absent"]
    ):
        raise ValueError("의료 장부 검산 오류")
    return growth, sites


def periods(year):
    return ("all", "opening" if year == 2027 else "early" if year <= 2031 else "later")


def development_tables(data):
    states = Counter()
    usage = defaultdict(Counter)
    health = defaultdict(Counter)
    for group, runs in data.items():
        if group == "before":
            continue
        for run in runs:
            for s in run["years"]:
                growth, sites = season_totals(s)
                for period in periods(s["year"]):
                    key = (group, run["mode"], period)
                    states[key] += 1
                    for (age, role), r in growth.items():
                        usage[key, age, role].update(r)
                    for site, r in sites.items():
                        health[key, site].update(r)

    def index(k):
        return dict(group=k[0], mode=k[1], period=k[2], seasons=states[k])

    return (
        [
            dict(**index(k), age=a, role=r, **{col: x[col] for col in GROWTH})
            for (k, a, r), x in sorted(usage.items())
        ],
        [
            dict(**index(k), site=name, **{col: x[col] for col in BOX})
            for (k, name), x in sorted(health.items())
        ],
    )


def validate_periods(paths, growth, sites):
    expected = Counter(
        (p["group"], p["mode"], period)
        for p in paths
        if p["group"] != "before"
        for year in range(2027, 2027 + p["years"])
        for period in periods(year)
    )
    for table, fields, keys in [
        (growth, GROWTH, ("age", "role")),
        (sites, BOX, ("site",)),
    ]:
        found = set()
        combinations = set()
        balance = defaultdict(Counter)
        for r in table:
            k = (r["group"], r["mode"], r["period"])
            sub = tuple(r[x] for x in keys)
            if (
                k not in expected
                or r["seasons"] != expected[k]
                or (k, sub) in combinations
                or any(
                    type(r[x]) is not int or (r[x] < 0 and x != "change")
                    for x in fields
                )
            ):
                raise ValueError("기간 또는 표본 오류")
            if table is growth:
                n = r["players"]
                if (
                    not n
                    or r["age"] not in AGES
                    or r["role"] not in ROLES
                    or max(
                        r["headroom"],
                        r["new"],
                        r["two"],
                        r["loss"] + r["flat"] + r["up"],
                    )
                    > n
                    or r["change"] ** 2 > r["squared"] * n
                    or r["change"] > 8 * n
                    or r["games"] > 50 * n
                ):
                    raise ValueError("출전과 성장 집계 오류")
            elif (
                r["site"] not in SITES
                or max(r["major"], r["recurrence"]) > r["incidents"]
                or (r["site"] == "illness" and (r["major"] or r["recurrence"]))
            ):
                raise ValueError("부위별 집계 오류")
            found.add(k)
            combinations.add((k, sub))
            values = {x: r[x] for x in fields}
            diff = balance[k[:2], sub]
            if k[-1] == "all":
                diff.update(values)
            else:
                diff.subtract(values)
        if found != set(expected) or any(any(c.values()) for c in balance.values()):
            raise ValueError("구간별 합계와 전체 표본이 다릅니다.")
