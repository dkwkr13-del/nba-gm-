"""첫해 기수 외의 장기 지명 결과와 리그 전체의 출전 시간 분포."""

from historical import BANDS, history_input


def rounded(games, minutes10):
    """양수인 0.1분 단위 수치를 게임의 Math.round(총 시간/경기)와 같이 변환한다."""
    return (2 * minutes10 + 10 * games) // (20 * games)


def league_role(lines):
    pairs = list(lines)
    if not pairs or any(
        type(g) is not int or type(m) is not int or g <= 0 or m < 0 for g, m in pairs
    ):
        raise ValueError("출전한 선수의 경기 수 또는 시간에 오류가 있습니다.")
    return dict(
        people=len(pairs),
        totalGP=sum(g for g, m in pairs),
        short=sum(g <= 8 for g, m in pairs),
        bench=sum(g >= 30 and m < 15 for g, m in pairs),
        regular=sum(g >= 30 and m >= 15 for g, m in pairs),
        core=sum(g >= 60 and m >= 28 for g, m in pairs),
        heavy=sum(g >= 30 and m >= 32 for g, m in pairs),
        extended=sum(g >= 30 and m >= 36 for g, m in pairs),
    )


def summarize_minutes(series):
    """첫 기수의 정밀한 분 단위 표와 별개로, 전체 출전자에 대해 보관된 양쪽 공통 정밀도를 쓴다."""
    rows = []
    for year, v in history_input()["samples"].items():
        if v["rotation"]["people"] != v["people"]:
            raise ValueError("원문 출전자 수 불일치")
        rows.append(
            dict(
                version="actual",
                year=int(year),
                careers=1,
                court=v["rotation"]["totalGP"] / (2 * v["games"]),
                **v["rotation"],
            )
        )
    for key, paths in series.items():
        for i, seasons in enumerate(zip(*(p["years"] for p in paths), strict=True), 1):
            counts = []
            for season in seasons:
                dist = league_role(zip(season["gp"], season["mpg"], strict=True))
                if dist["people"] != season["played"]:
                    raise ValueError("게임 출전자 수 불일치")
                counts.append(dist)
            means = {k: sum(v[k] for v in counts) / len(counts) for k in counts[0]}
            rows.append(
                dict(
                    version=key,
                    year=i,
                    careers=len(counts),
                    court=means["totalGP"] / 2460,
                    **means,
                )
            )
    return rows


def summarize_later(traces, runs):
    """경로마다 39개 연속 기수, 6구간, 10개 시즌이 모두 있어야 한다."""

    def identity(path):
        return path["seed"], path["mode"], path["club"]

    unique = {identity(path) for path in traces}
    if (
        not traces
        or len(unique) != len(traces)
        or len(unique) != len(runs)
        or unique != {identity(path) for path in runs}
    ):
        raise ValueError("50년 저장과 집계 표본이 다릅니다.")
    rows = []
    for path in traces:
        if (
            path["matched"] != 600
            or path["complete"] != 445
            or [v["year"] for v in path["classes"]] != list(range(2028, 2067))
        ):
            raise ValueError("후속 드래프트 기수 누락")
        for cls in path["classes"]:
            groups = cls["series"]
            ages = cls["ages"]
            if (
                len(ages) != 60
                or ages.count(None) != int(2029 <= cls["year"] <= 2033)
                or any(
                    type(v) is not int or not 18 <= v <= 30
                    for v in ages
                    if v is not None
                )
            ):
                raise ValueError("지명 당시 나이나 지명자 수 오류")
            if [(b["low"], b["high"]) for b in groups] != BANDS:
                raise ValueError("순번대 누락")
            for b in groups:
                if len(b["series"]) != 10:
                    raise ValueError("열 시즌 기록 누락")
                for year, row in enumerate(b["series"], 1):
                    selected = [
                        v for v in ages[b["low"] - 1 : b["high"]] if v is not None
                    ]
                    if (
                        not row
                        or row["n"] != len(selected)
                        or not 0 <= row["regular"] <= row["played"] <= row["n"]
                        or row["minutes10"] < 0
                    ):
                        raise ValueError("후속 기수 집계 오류")
                    if b is groups[0]:
                        if row["n"] != 60 - int(2029 <= cls["year"] <= 2033):
                            raise ValueError("박탈된 슬롯의 분모 오류")
                        for key in ("n", "regular", "played", "minutes10"):
                            if row[key] != sum(
                                v["series"][year - 1][key] for v in groups[1:]
                            ):
                                raise ValueError("순번대 합계 오류")
                    rows.append(
                        dict(
                            seed=path["seed"],
                            mode=path["mode"],
                            club=path["club"],
                            draft=cls["year"],
                            age_sum=sum(selected),
                            low=b["low"],
                            high=b["high"],
                            year=year,
                            **row,
                        )
                    )
    return rows


PEAK_BANDS = ((1, 3), (4, 14), (15, 30), (31, 60))
PEAK_LEVELS = (71, 73, 78, 84, 90)


def summarize_peaks(series):
    """설계 문서와 같은 네 순위대. 계약한 캠프의 관측치만 고르고 분모는 전체 지명자로 고정한다."""
    from statistics import fmean

    out = []
    for version, runs in series.items():
        for mode in ("default", "generated"):
            people = []
            for r in runs:
                if r["mode"] != mode:
                    continue
                group = [p for p in r["cohort"] if 1 <= p["pick"] <= 60]
                if sorted(p["pick"] for p in group) != list(range(1, 61)):
                    raise ValueError("최고 종합 능력 표의 지명 순번 오류")
                for p in group:
                    if len(p["history"]) < 11:
                        raise ValueError("처음 열한 캠프의 기록이 부족합니다.")
                    seen = []
                    for t in p["history"][:11]:
                        value = t["ovr"]
                        if t["active"] != (value is not None) or (
                            value is not None
                            and (type(value) is not int or not 0 < value <= 99)
                        ):
                            raise ValueError("캠프별 계약과 종합 능력 불일치")
                        if t["active"]:
                            seen.append(value)
                    people.append((p["pick"], p["ovr"], max(seen, default=None)))
            if not people:
                continue
            for lo, hi in PEAK_BANDS:
                group = [p for p in people if lo <= p[0] <= hi]
                peaks = [q for _, _, q in group if q is not None]
                out.append(
                    dict(
                        version=version,
                        mode=mode,
                        low=lo,
                        high=hi,
                        n=len(group),
                        seen=len(peaks),
                        entry=fmean(p[1] for p in group),
                        peak=fmean(peaks) if peaks else None,
                        **{f"ovr{x}": sum(v >= x for v in peaks) for x in PEAK_LEVELS},
                    )
                )
    return out
