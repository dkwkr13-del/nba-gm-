"""4개 상대 공격과 4개 수비를 같은 대진·경기 시드로 짝지어 검산한다."""

import json
from argparse import ArgumentParser
from collections import defaultdict
from hashlib import sha256
from math import sqrt
from pathlib import Path
from statistics import fmean, stdev

OFFENSES = ["balanced", "motion", "paint_attack", "pace_space"]
DEFENSES = ["man", "press", "drop", "switch_all"]


def require(ok, label):
    if not ok:
        raise ValueError(label)


def summarize(records, idx):
    # 각 홈·원정 조합을 한 묶음으로 두고 시드별 차이의 평균을 먼저 계산한다.
    pairs = defaultdict(list)
    for h, a, variants in records:
        pairs[h, a].append(variants[idx][1] - variants[0][1])
    differences = [fmean(v) for v in pairs.values()]
    mean = fmean(differences)
    span = 1.96 * stdev(differences) / sqrt(len(differences))
    totals = [sum(v) for v in zip(*(r[idx] for _, _, r in records), strict=True)]
    n = len(records)
    home, points, losses, ra, rm, ma, mm, ta, tm, fa, fm = totals
    return dict(
        defense=DEFENSES[idx],
        change=round(mean, 3),
        interval=[round(mean - span, 3), round(mean + span, 3)],
        pts=round(points / n, 3),
        margin=round((home - points) / n, 3),
        tov=round(losses / n, 3),
        rim=round(2 * rm / n, 3),
        mid=round(2 * mm / n, 3),
        three=round(3 * tm / n, 3),
        ft=round(fm / n, 3),
        attempts=[round(v / n, 3) for v in (ra, ma, ta, fa)],
    )


def collect(source):
    clubs = source["clubs"]
    seed, repeats = source["seed"], source["cycles"]
    require(
        type(seed) is int
        and 0 <= seed < 2**32
        and type(repeats) is int
        and repeats >= 1,
        "경기 시드",
    )
    require(
        source["offenses"] == OFFENSES and source["defenses"] == DEFENSES, "전술 순서"
    )
    require(len(clubs) == len({r[0] for r in clubs}) == 30, "구단 수")
    require(
        all(
            len(r) == 3 and isinstance(r[0], str) and all(0 <= v <= 100 for v in r[1:])
            for r in clubs
        ),
        "구단별 개막 평가",
    )
    require(len(source["pairs"]) == 870 * repeats, "전체 대진 수")

    def split(key):
        # 경기 결과를 읽기 전에 개막 능력치만으로 정렬하고 동률이면 팀 ID로 판정한다.
        order = sorted(range(30), key=lambda i: (-clubs[i][key], clubs[i][0]))
        return {idx: rank // 10 + 1 for rank, idx in enumerate(order)}

    big, shoot = split(1), split(2)
    group = defaultdict(list)
    keys = set()
    for i, (h, a, match, variants) in enumerate(source["pairs"]):
        require(
            type(h) is type(a) is int and 0 <= h < 30 and 0 <= a < 30 and h != a,
            "자기 구단 또는 누락 대진",
        )
        require((i // 870, h, a) not in keys, "같은 조합·회차 중복")
        keys.add((i // 870, h, a))
        require(
            match == (seed + 104729 * i) % 2**32 and len(variants) == 4,
            "시드·공격 조건",
        )
        for off, options in zip(OFFENSES, variants, strict=True):
            require(len(options) == 4, "수비 조건")
            for line in options:
                require(
                    len(line) == 11 and all(type(x) is int and x >= 0 for x in line),
                    "경기 집계 형식",
                )
                home, pts, _, ra, rm, ma, mm, ta, tm, fa, fm = line
                require(
                    pts != home
                    and min(ra - rm, ma - mm, ta - tm, fa - fm) >= 0
                    and pts == 2 * (rm + mm) + 3 * tm + fm,
                    "야투·자유투 득점",
                )
            for defense_group in (0, big[h]):
                for offense_group in (0, shoot[a]):
                    group[off, defense_group, offense_group].append((h, a, options))
    cells = []
    for off in OFFENSES:
        for home in range(4):
            for away in range(4):
                records = group[off, home, away]
                count = sum(
                    (not home or big[h] == home)
                    and (not away or shoot[a] == away)
                    and h != a
                    for h in big
                    for a in shoot
                )
                require(len(records) == count * repeats, "구간별 대진 수")
                cells.append(
                    dict(
                        offense=off,
                        home=home,
                        away=away,
                        n=len(records),
                        pairs=count,
                        rows=[summarize(records, j) for j in range(4)],
                    )
                )
    return dict(
        games=16 * len(keys),
        cycles=repeats,
        seed=seed,
        cells=cells,
        clubs=[
            dict(
                id=t,
                moving=round(speed, 3),
                spacing=round(accuracy, 3),
                home=big[i],
                away=shoot[i],
            )
            for i, (t, speed, accuracy) in enumerate(clubs)
        ],
    )


def with_calibration(before, adjusted, separate):
    """같은 대진의 전후 차이와 보지 않은 경기의 대인 대비 실점을 구별한다."""
    require(before["clubs"] == adjusted["clubs"] == separate["clubs"], "구단 능력 변경")
    require(
        before["seed"] == adjusted["seed"]
        and before["cycles"] == adjusted["cycles"] == separate["cycles"],
        "조정 전후 시드 또는 회차 불일치",
    )
    require(
        {r[2] for r in adjusted["pairs"]}.isdisjoint(r[2] for r in separate["pairs"]),
        "별도 시드 중복",
    )
    old, new, result = [collect(s) for s in (before, adjusted, separate)]
    changes = defaultdict(list)
    drop = DEFENSES.index("drop")
    unchanged = 0
    for x, y, z in zip(
        before["pairs"], adjusted["pairs"], separate["pairs"], strict=True
    ):
        h, a = x[:2]
        require(x[:3] == y[:3] and z[:2] == [h, a], "조정 전후 대진과 시드 확인")
        for offense, group, control in zip(OFFENSES, y[3], x[3], strict=True):
            for index in range(len(DEFENSES)):
                if index == drop:
                    continue
                require(group[index] == control[index], "다른 수비의 기록 변경")
                unchanged += 1
            for home in (0, result["clubs"][h]["home"]):
                for away in (0, result["clubs"][a]["away"]):
                    changes[offense, home, away].append(
                        (h, a, (control[drop], group[drop]))
                    )
    for original, active, cell in zip(
        old["cells"], new["cells"], result["cells"], strict=True
    ):
        rows = changes[cell["offense"], cell["home"], cell["away"]]
        require(len(rows) == cell["n"], "전후 표본 일치 확인")
        paired = summarize(rows, 1)
        cell["drop"] = dict(
            before=original["rows"][drop],
            adjusted=active["rows"][drop],
            effect=paired["change"],
            interval=paired["interval"],
        )
    result["calibration"] = dict(
        seed=old["seed"], unchanged=unchanged, games=old["games"] + new["games"]
    )
    return result


def generate(src, folder, before=None, adjusted=None):
    raw = src.read_bytes()
    require((before is None) == (adjusted is None), "조정 전후 두 자료 필요")
    if before is not None:
        old, new = before.read_bytes(), adjusted.read_bytes()
        info = with_calibration(json.loads(old), json.loads(new), json.loads(raw))
        info["calibration"].update(
            before=sha256(old).hexdigest(), adjusted=sha256(new).hexdigest()
        )
    else:
        info = collect(json.loads(raw))
    info["sha256"] = sha256(raw).hexdigest()
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "matchups.json").write_text(
        json.dumps(info, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    )
    return info


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("input", type=Path)
    p.add_argument("--before", type=Path)
    p.add_argument("--adjusted", type=Path)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    data = generate(args.input, args.out, args.before, args.adjusted)
    print(len(data["cells"]), "개 조건 조합,", data["games"], "경기 검산 완료")
