"""지명 직전에 남긴 평가와 10시즌 뒤의 성적을 후보 번호로 대조한다."""

from __future__ import annotations
from argparse import ArgumentParser
from collections import Counter
import csv
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from statistics import mean
from careers import matrix, APP

METHODS = ("public", "hill", "park", "novak", "pair", "late")


def need(value, reason):
    if not value:
        raise ValueError(reason)


def experiments():
    return matrix(20) + matrix(10, 70)


def identity(row):
    return (row["seed"], row["mode"], row["club"])


def align(a, b):
    need(
        identity(a) == identity(b) and a["date"] == "2027-06-25", "구단·시드·초안 확인"
    )
    need(
        not b["failures"]
        and [r["year"] for r in b["years"]] == list(range(2027, 2038)),
        "경력 기간 또는 경고 확인",
    )
    n = {"default": 101, "generated": 140}[a["mode"]]
    index = {p["key"]: p for p in b["cohort"]}
    need(
        len(index)
        == len(b["cohort"])
        == len(a["rows"])
        == len({p["key"] for p in a["rows"]})
        == n,
        "후보 수와 중복 확인",
    )
    need(
        Counter(r["pick"] for r in a["rows"])
        == Counter(list(range(1, 61)) + [61] * (n - 60)),
        "60개 지명 순번 확인",
    )
    outcomes = {}
    for r in a["rows"]:
        p = index.get(r["key"])
        need(
            p and (r["ovr"], r["pick"]) == (p["ovr"], p["pick"]),
            "후보 ID·지명 직전 OVR·순번 불일치",
        )
        readings = r["readings"]
        need(set(readings) == set(METHODS), "누락된 평가")
        ranks = {m["rank"] for m in readings.values()}
        need(
            len(ranks) == 1 and next(iter(ranks)) >= 1,
            "비교에 사용한 공개 순위가 다릅니다.",
        )
        for name, m in readings.items():
            for key in ("current", "ceiling"):
                low, high = m[key]
                need(0 <= low <= high <= 99, "예측 범위 역전")
            need(
                m["sources"] == {"public": 0, "pair": 2}.get(name, 1), "관찰 인원 오류"
            )
            need(
                m["stale"] == (name not in ("public", "late")),
                "과거 보고서와 현재 보고서가 섞였습니다.",
            )
            need(
                m["games"] >= 0 and (name != "public" or not m["games"]),
                "경기 표본 오류",
            )
        h = p["history"]
        need(
            len(h) == 11 and h[0]["min"] == h[0]["gp"] == h[0]["starts15"] == 0,
            "지명 직후부터 10시즌까지 필요합니다.",
        )
        for prev, today in zip(h, h[1:]):
            games = today["gp"] - prev["gp"]
            minutes = today["min"] - prev["min"]
            qualifies = games >= 30 and minutes >= games * 15
            need(
                games >= 0
                and minutes >= 0
                and today["starts15"] - prev["starts15"] == int(qualifies),
                "경기·시간 또는 로테이션 시즌 집계 오류",
            )
        outcomes[r["key"]] = (h[-1]["starts15"] >= 3, h[-1]["min"], h[-1]["gp"])
    return dict(identity=identity(a), rows=a["rows"], results=outcomes)


def evaluate(rows, results, method):
    # 정렬에는 지명 순번, 내부 잠재력, 이후 출전 시간을 사용하지 않는다.
    drafted = [r for r in rows if r["pick"] <= 60]

    def reading(r):
        return r["readings"][method]

    pool = sorted(
        drafted,
        key=lambda r: (-sum(reading(r)["ceiling"]), reading(r)["rank"], r["key"]),
    )

    def actual(r):
        return results[r["key"]]

    def matched(group, tag):
        return {
            tag + "N": len(group),
            tag + "Hit": sum(actual(r)[0] for r in group),
            tag + "Minutes": sum(actual(r)[1] for r in group),
            tag + "Dnp": sum(actual(r)[2] == 0 for r in group),
        }

    errors = []
    for r in rows:
        low, high = reading(r)["current"]
        errors.append(
            (abs((low + high) / 2 - r["ovr"]), high - low, low <= r["ovr"] <= high)
        )
    return dict(
        absolute=sum(e[0] for e in errors),
        width=sum(e[1] for e in errors),
        covered=sum(e[2] for e in errors),
        games=sum(reading(r)["games"] for r in rows),
        zero=sum(not reading(r)["games"] for r in rows),
        split=sum(reading(r)["split"] for r in rows),
        **matched(pool[:15], "top"),
        **matched(pool[30:], "lower"),
    )


def combine(inputs):
    need(
        inputs and len({a["identity"] for a in inputs}) == len(inputs),
        "비어 있거나 경력이 중복됩니다.",
    )
    methods = {}
    n = sum(len(a["rows"]) for a in inputs)
    drafted = 60 * len(inputs)
    people = [
        a["results"][r["key"]] for a in inputs for r in a["rows"] if r["pick"] <= 60
    ]
    per = {}
    for method in METHODS:
        values = per[method] = [
            evaluate(a["rows"], a["results"], method) for a in inputs
        ]
        s = {k: sum(v[k] for v in values) for k in values[0]}
        gap = [a["absolute"] - b["absolute"] for a, b in zip(values, per["public"])]
        paired = [sum(d < 0 for d in gap), gap.count(0), sum(d > 0 for d in gap)]
        for tag in ["top", "lower"]:
            s[tag + "MeanMinutes"] = round(s.pop(tag + "Minutes") / s[tag + "N"], 1)
        methods[method] = dict(
            mae=round(s.pop("absolute") / n, 3),
            cover=round(s.pop("covered") * 100 / n, 2),
            width=round(s.pop("width") / n, 3),
            paired=paired,
            **s,
        )
    return dict(
        boards=len(inputs),
        candidates=n,
        drafted=drafted,
        rotation=sum(p[0] for p in people),
        minutes=round(mean(p[1] for p in people), 1),
        never=sum(p[2] == 0 for p in people),
        methods=methods,
    )


def read_json(path):
    return json.loads(path.read_bytes())


def replay(root, source):
    root.mkdir(exist_ok=True, parents=True)
    for seed, mode, club in experiments():
        path = root / f"{mode}-{seed}.json"
        if not path.exists():
            tmp = path.with_suffix(".tmp")
            subprocess.run(
                [
                    "node",
                    "scripts/replay_scouts.mjs",
                    str(seed),
                    mode,
                    club,
                    tmp.resolve(),
                    source.resolve(),
                ],
                cwd=APP,
                check=True,
            )
            need(
                identity(read_json(tmp)) == (seed, mode, club),
                "다른 경력의 재현 파일입니다.",
            )
            tmp.replace(path)
        print(club, path.name, flush=True)


def export_paths(dest, root, groups):
    with dest.open("w", newline="", encoding="utf-8") as f:
        writer = None
        for key in ("after", "fresh"):
            for v in groups[key]:
                seed, mode, club = v["identity"]
                digest = sha256((root / f"{mode}-{seed}.json").read_bytes()).hexdigest()
                for method, b in combine([v])["methods"].items():
                    win, tie, loss = b.pop("paired")
                    row = dict(
                        group=key,
                        seed=seed,
                        club=club,
                        mode=mode,
                        sha256=digest,
                        method=method,
                        candidates=len(v["rows"]),
                        better=win,
                        same=tie,
                        worse=loss,
                        **b,
                    )
                    if not writer:
                        writer = csv.DictWriter(f, fieldnames=list(row))
                        writer.writeheader()
                    writer.writerow(row)


def generate(root, after, fresh, out):
    groups = {"after": [], "fresh": []}
    for i, (seed, mode, club) in enumerate(experiments()):
        name = f"{mode}-{seed}.json"
        pre = read_json(root / name)
        need(identity(pre) == (seed, mode, club), "잘못된 경력 선택")
        key = "after" if i < 40 else "fresh"
        row = align(pre, read_json((after if key == "after" else fresh) / name))
        groups[key].append(row)
    groups["all"] = groups["after"] + groups["fresh"]
    data = {}
    for group, runs in groups.items():
        data[group] = {}
        for mode in ("both", "default", "generated"):
            data[group][mode] = combine(
                [r for r in runs if mode == "both" or r["identity"][1] == mode]
            )
    out.mkdir(parents=True, exist_ok=True)
    export_paths(out / "scout-paths.csv", root, groups)
    (out / "scout-check.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    )
    return data


def main():
    cli = ArgumentParser(
        description="2027년 60개 경력의 지명 전 전망과 실제 10시즌을 대조한다."
    )
    cli.add_argument("boards", type=Path)
    cli.add_argument(
        "--source",
        type=Path,
        help="재실행할 gameStore.js 경로. 생략하면 기존 보고서를 사용한다.",
    )
    cli.add_argument("--after", type=Path)
    cli.add_argument("--fresh", type=Path)
    cli.add_argument("--out", type=Path)
    args = cli.parse_args()
    if args.source:
        replay(args.boards, args.source)
    if args.after or args.fresh or args.out or not args.source:
        if not all((args.after, args.fresh, args.out)):
            cli.error("집계 시 --after, --fresh, --out 모두 필요합니다.")
        result = generate(args.boards, args.after, args.fresh, args.out)
        print(result["all"]["both"]["drafted"], "건의 2027년 지명과 10시즌 연결")


if __name__ == "__main__":
    main()
