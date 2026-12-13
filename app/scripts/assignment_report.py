"""리그 파견 통계. 같은 선수의 이적 전후 기록과 다른 계약 유형을 분리한다."""

from collections import Counter, defaultdict
from datetime import date

REASONS = {
    "소집",
    "결원",
    "일정 종료",
    "이적",
    "방출",
    "정규 전환",
    "복귀전 완료",
    "치료 복귀",
}


def iso_day(value):
    if not isinstance(value, str):
        raise ValueError("파견 일자가 없습니다.")
    out = date.fromisoformat(value)
    if value != out.isoformat():
        raise ValueError(value)
    return out


def season_counts(season):
    year = season["year"]
    teams = set(season["ids"])
    rows = season.get("assignments")
    if not rows:
        raise ValueError(f"{year}년 파견 자료 누락")
    regular = Counter()
    teams_by_player = defaultdict(set)
    two = Counter()
    games = Counter()
    exits = Counter()
    assigned = Counter()
    days = defaultdict(list)
    consent = set()
    blank = 0
    for row in rows:
        if len(row) not in (8, 9):
            raise ValueError(row)
        club, pid, kind, service, start, end, n, why, *proof = row
        a, b = iso_day(start), iso_day(end)
        if (
            not pid
            or club not in teams
            or why not in REASONS
            or type(n) is not int
            or not 0 <= n <= 50
            or not date(year - 1, 6, 30) <= a <= b <= date(year, 3, 29)
            or a == date(year, 3, 29)
        ):
            raise ValueError(row)
        days[pid].append((a, b, n))
        if kind == "standard":
            if (
                type(service) is not int
                or service < 0
                or bool(proof) != (service >= 3)
                or why == "정규 전환"
            ):
                raise ValueError(row)
            regular[pid] += 1
            teams_by_player[pid].add(club)
            assigned[min(service, 3)] += 1
            blank += n == 0
        elif kind == "twoWay" and not proof:
            two[pid] += 1
        else:
            raise ValueError(row)
        if proof:
            cert = proof[0]
            if not isinstance(cert, list) or len(cert) != 4:
                raise ValueError(row)
            d, missed, player, union = cert
            if (
                type(missed) is not int
                or missed < 10
                or not 0 <= (a - iso_day(d)).days <= 10
                or player != start
                or union != start
                or n > 1
                or (why == "복귀전 완료") != (n == 1)
                or (pid, d) in consent
            ):
                raise ValueError(row)
            consent.add((pid, d))
        elif why in {"복귀전 완료", "치료 복귀"}:
            raise ValueError(row)
        games[kind] += n
        exits[(kind, why)] += 1
    for pid, itineraries in days.items():
        end = date.min
        total = 0
        for a, b, n in sorted(itineraries):
            total += n
            if a < end or total > 50:
                raise ValueError(f"{pid} 파견 기간 또는 경기 중복")
            end = b
    return dict(
        people=len(regular),
        visits=sum(regular.values()),
        games=games["standard"],
        clubs=len({row[0] for row in rows if row[2] == "standard"}),
        empty=blank,
        repeat=sum(n > 1 for n in regular.values()),
        multi=sum(len(x) > 1 for x in teams_by_player.values()),
        rookies=assigned[0],
        first=assigned[1],
        second=assigned[2],
        consent=len(consent),
        completed=exits["standard", "복귀전 완료"],
        shortage=exits["standard", "결원"],
        recall=exits["standard", "소집"],
        released=exits["standard", "방출"],
        traded=exits["standard", "이적"],
        ended=exits["standard", "일정 종료"],
        treatment=exits["standard", "치료 복귀"],
        twoPeople=len(two),
        twoVisits=sum(two.values()),
        twoGames=games["twoWay"],
        converted=exits["twoWay", "정규 전환"],
        shared=len(set(two) & set(regular)),
    )


def assignment_table(data):
    return [
        dict(
            group=key,
            seed=r["seed"],
            club=r["club"],
            mode=r["mode"],
            year=s["year"],
            **season_counts(s),
        )
        for key, runs in data.items()
        if key != "before"
        for r in runs
        for s in r["years"]
    ]
