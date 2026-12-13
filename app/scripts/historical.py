"""과거 10개 기수의 지명 뒤 10시즌 기록과 같은 시점의 게임 기수를 대조한다."""

from hashlib import sha256
from pathlib import Path
from statistics import fmean, median
import json

APP = Path(__file__).resolve().parents[1]
DATA = APP / "audit" / "historical.json"
BANDS = [(1, 60), (1, 5), (6, 14), (15, 30), (31, 45), (46, 60)]


def validate_paths(cohorts):
    used = set()
    if set(cohorts) != {str(v) for v in range(2007, 2017)}:
        raise ValueError("실제 지명 기수 누락")
    for year, picks in cohorts.items():
        if len(picks) != 60:
            raise ValueError(year + " 지명자 수")
        for line in picks:
            key = line[0]
            if len(line) != 11 or type(key) is not int or key in used:
                raise ValueError(f"{year} 선수 ID 중복 또는 시즌 누락")
            used.add(key)
            for games, mins in line[1:]:
                if (
                    type(games) is not int
                    or type(mins) is not int
                    or not 0 <= games <= 90
                    or not 0 <= mins <= games * 700
                ):
                    raise ValueError(f"{year} {key} 출전 기록 오류")


def validate_ages(ages):
    if set(ages) != {str(y) for y in range(2007, 2027)}:
        raise ValueError("지명 당시 나이 누락")
    for key, group in ages.items():
        expected = {2022: 58, 2023: 58, 2024: 58, 2025: 59}.get(int(key), 60)
        if len(group) != expected or any(
            type(v) is not int or not 18 <= v <= 30 for v in group
        ):
            raise ValueError(f"{key}년 지명자 수 또는 나이 오류")


def snapshot(raw):
    """2026년 한 시점의 계약. 지명자 전원과 지명 순번만 사용한다."""
    records = json.loads((APP / "audit/roster-check.json").read_text())
    slugs = {
        key: (int(y), i)
        for y, picks in raw["classes"].items()
        for i, key in enumerate(picks, 1)
    }
    if len(slugs) != 538 or set(slugs) & set(records["draft"]):
        raise ValueError("기수별 선수 ID 중복")
    slugs.update({k: tuple(v) for k, v in records["draft"].items()})
    size = {
        y: {2022: 58, 2023: 58, 2024: 58, 2025: 59}.get(y, 60)
        for y in range(2014, 2027)
    }
    pairs = {(yr, pick) for yr, n in size.items() for pick in range(1, n + 1)}
    if len(slugs) != len(pairs) or pairs != set(slugs.values()):
        raise ValueError("실제 지명 순번 누락")
    people = json.loads((APP / "src/data/sourceBook.json").read_text())["contracts"]
    obs = json.loads((APP / "audit/observations.json").read_text())["players"]
    present = {s: t for _, s, _, t, *_ in obs}
    active = {v["slug"]: k for k, v in people.items() if v.get("slug")}
    if len(active) != 525 or set(active) != set(present):
        raise ValueError("개막 명단과 공개 신원 자료 불일치")
    result = {}
    for y, n in size.items():
        signed = [(i, s) for s, (yr, i) in slugs.items() if yr == y and s in active]
        result[y] = dict(
            n=n,
            signed=len(signed),
            tw=sum(present[s] for _, s in signed),
            bands=[sum(a <= i <= b for i, _ in signed) for a, b in BANDS[1:]],
            keys=[active[s] for i, s in sorted(signed)],
        )
    return result


def season_series(history, years=10):
    """게임은 캠프별 누적치라 인접한 두 캠프 간 차이를 구한다. 시간 단위는 양쪽 모두 0.1분이다."""
    if len(history) < 1 + years or history[0]["gp"] != 0 or history[0]["min"] != 0:
        raise ValueError("지명 직후부터 10개 시즌이 필요합니다.")
    stats = []
    for a, b in zip(history[:years], history[1 : years + 1], strict=True):
        games = b["gp"] - a["gp"]
        mins = round(10 * (b["min"] - a["min"]))
        if type(games) is not int or games < 0 or mins < 0 or (not games and mins > 0):
            raise ValueError("연간 출전 합계 불일치")
        stats.append([games, mins])
    return stats


def band_metrics(group, at):
    """단축 시즌도 같은 절대 기준을 적용하고 미출전은 0으로 포함한다."""
    latest = [p[at - 1] for p in group]

    def role(v):
        return v[0] >= 30 and v[1] >= 150 * v[0]

    total = [sum(v[1] for v in p[:at]) for p in group]
    prev = lambda p: at > 1 and p[at - 2][0] > 0
    return dict(
        n=len(group),
        played=sum(g > 0 for g, m in latest),
        regular=sum(role(v) for v in latest),
        in_past_year=sum(prev(p) for p in group),
        returning=sum(prev(p) and p[at - 1][0] > 0 for p in group),
        ever=sum(any(v[0] for v in p[:at]) for p in group),
        ever_regular=sum(any(role(v) for v in p[:at]) for p in group),
        total_gp=sum(sum(v[0] for v in p[:at]) for p in group),
        gp_in_year=sum(v[0] for v in latest) / len(group),
        minutes=fmean(total) / 10,
        median=median(total) / 10,
        minutes_in_year=sum(v[1] for v in latest) / (10 * len(group)),
    )


def measure(paths, key):
    """한 경로 안의 분모와 전체 표본의 분모를 함께 기록한다."""
    if not paths or any(len(v) != 60 for v in paths):
        raise ValueError("실제·게임 모두 60명인 지명 기록이 필요합니다.")
    for a, b in BANDS:
        per_class = [v[a - 1 : b] for v in paths]
        rows = [r for p in per_class for r in p]
        for at in range(1, 11):
            stats = band_metrics(rows, at)
            counts = [sum(r[at - 1][0] > 0 for r in p) for p in per_class]
            yield dict(
                version=key,
                low=a,
                high=b,
                year=at,
                careers=len(paths),
                lo=min(counts),
                hi=max(counts),
                mid=median(counts),
                **stats,
            )


def game_paths(runs, mode):
    for run in runs:
        if run["mode"] != mode:
            continue
        picked = sorted(
            (p for p in run["cohort"] if 0 < p["pick"] <= 60), key=lambda p: p["pick"]
        )
        if [p["pick"] for p in picked] != list(range(1, 61)):
            raise ValueError("게임 지명 순번 누락")
        yield [season_series(p["history"]) for p in picked]


def history_input():
    raw = json.loads(DATA.read_bytes())
    validate_paths(raw["cohorts"])
    validate_ages(raw["entryAges"])
    expected = (
        {f"picks{v}" for v in range(2007, 2027)}
        | {f"real{v}" for v in range(2008, 2027)}
        | {str(v) for v in range(2014, 2023)}
    )
    if (
        set(raw["samples"]) != {str(y) for y in range(2008, 2027)}
        or set(raw["sources"]) != expected
        or len({v["url"] for v in raw["sources"].values()}) != len(expected)
        or any(len(v["sha256"]) != 64 for v in raw["sources"].values())
    ):
        raise ValueError("정규시즌 기록의 출처 누락")
    return raw


def export_game(write=False):
    """게임에는 개인별 기록 없이 순번대별 시즌 합계만 저장한다."""
    raw = history_input()
    groups = []
    for low, high in BANDS:
        picks = [r[1:] for cls in raw["cohorts"].values() for r in cls[low - 1 : high]]
        series = []
        for rows in zip(*picks, strict=True):
            series.append(
                dict(
                    n=len(rows),
                    played=sum(g > 0 for g, _ in rows),
                    regular=sum(g >= 30 and m >= g * 150 for g, m in rows),
                    minutes10=sum(m for _, m in rows),
                )
            )
        groups.append(dict(low=low, high=high, series=series))
    path = APP / "src/data/historicalDraft.json"
    encoded = json.dumps(groups, separators=(",", ":")) + "\n"
    if write:
        path.write_text(encoded)
    elif not path.exists() or encoded != path.read_text():
        raise ValueError(
            "실제 기수 집계가 게임과 다릅니다. audit_sources.py --write로 갱신하세요."
        )
    return groups


def compare_records(data):
    src = history_input()
    meta = dict(
        sources=src["sources"],
        years=src["samples"],
        entryAges=src["entryAges"],
        contracts=snapshot(src),
        digest=sha256(DATA.read_bytes()).hexdigest(),
        classes={},
    )
    real = []
    for y, group in src["cohorts"].items():
        path = [s[1:] for s in group]
        real.append(path)
        meta["classes"][y] = [band_metrics(path, t) for t in range(1, 11)]
    result = list(measure(real, "actual"))
    for label, runs in data.items():
        for mode in ("default", "generated"):
            paths = list(game_paths(runs, mode))
            if paths:
                result.extend(measure(paths, label + "-" + mode))
    return result, meta


def paired_development(before, after, modes=("default", "generated")):
    """같은 시드·구단·명단으로 시작한 기수 전체의 차이. 순번별로 같은 선수를 가정하지 않는다."""
    from statistics import stdev
    from math import sqrt

    def pair(runs):
        result = {}
        for r in runs:
            key = (r["mode"], r["seed"], r["club"])
            roster = {p["key"] for p in r["cohort"]}
            if key in result or len(roster) != len(r["cohort"]):
                raise ValueError("성장 비교 표본이나 선수 ID 중복")
            [series] = list(game_paths([r], r["mode"]))
            result[key] = (roster, series)
        return result

    a, b = pair(before), pair(after)
    if a.keys() != b.keys() or any(a[k][0] != b[k][0] for k in a):
        raise ValueError("성장 비교의 최초 유망주 구성이 다릅니다.")

    def effect(old, new):
        delta = [y - x for x, y in zip(old, new, strict=True)]
        d = fmean(delta)
        margin = 2.093 * stdev(delta) / sqrt(20)
        return dict(
            before=fmean(old), after=fmean(new), change=d, lo=d - margin, hi=d + margin
        )

    out = {}
    for mode in modes:
        keys = sorted(k for k in a if k[0] == mode)
        if len(keys) != 20 or len({k[1] for k in keys}) != 20:
            raise ValueError("같은 방식의 20개 시드가 필요합니다.")
        out[mode] = []
        for low, high in BANDS:
            x, y = (
                [band_metrics(r[k][1][low - 1 : high], 10) for k in keys]
                for r in (a, b)
            )
            out[mode].append(
                dict(
                    low=low,
                    high=high,
                    **{
                        name: effect([row[name] for row in x], [row[name] for row in y])
                        for name in (
                            "played",
                            "regular",
                            "minutes",
                            "minutes_in_year",
                            "ever_regular",
                        )
                    },
                )
            )
    return out
