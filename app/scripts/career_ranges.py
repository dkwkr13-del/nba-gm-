"""2027년 원지명 순번을 유지하여 개인별 누적 기록과 해당 캠프의 급여 분포를 나눈다."""

from math import isfinite

from balance_report import BANDS, MODES, quantile


def distribution(histories):
    if not histories:
        raise ValueError("분포를 계산할 지명 사례가 없습니다.")
    for h in histories:
        if (
            any(
                not isfinite(h[k]) or h[k] < 0
                for k in ("gp", "min", "missed", "salary", "share")
            )
            or (not h["gp"] and h["min"] > 0)
            or h["active"] != (h["salary"] > 0)
            or h["active"] != (h["share"] > 0)
            or (h["tw"] and not h["active"])
        ):
            raise ValueError("계약 상태·급여 또는 출장 기록이 일치하지 않습니다.")
    active = [h for h in histories if h["active"]]
    played = [h for h in histories if h["gp"] > 0]
    result = dict(
        n=len(histories),
        active=len(active),
        played=len(played),
        tw=sum(h["tw"] for h in active),
        rotation=sum(h["starts15"] > 0 for h in histories),
        retired=sum(h["retired"] for h in histories),
        injured=sum(h["missed"] > 0 for h in histories),
    )
    values = {
        "min": [h["min"] for h in histories],
        "gp": [h["gp"] for h in histories],
        "missed": [h["missed"] for h in histories],
        "mpg": [h["min"] / h["gp"] for h in played],
        "pay": [h["salary"] for h in active],
        "share": [h["share"] * 100 for h in active],
    }
    for key, series in values.items():
        for p in (10, 50, 90):
            result[f"{key}_p{p}"] = quantile(series, p / 100)
    return result


def career_ranges(data):
    result = []
    for version, runs in data.items():
        for mode in MODES:
            rows = [r for r in runs if r["mode"] == mode]
            if not rows:
                continue
            for low, high in BANDS:
                players = [
                    p for r in rows for p in r["cohort"] if low <= p["pick"] <= high
                ]
                for k in (0, 1, 3, 5, 10):
                    result.append(
                        dict(
                            version=version,
                            mode=mode,
                            careers=len(rows),
                            low=low,
                            high=high,
                            after_years=k,
                            **distribution([p["history"][k] for p in players]),
                        )
                    )
    return result
