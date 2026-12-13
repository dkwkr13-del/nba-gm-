"""Run paired 2027 / generated draft careers, one process and PRNG per sample."""

from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import subprocess
import time

APP = Path(__file__).resolve().parents[1]
CLUBS = [
    t["id"] for t in json.loads((APP / "src/data/leagueData.json").read_text())["teams"]
]


def matrix(pairs, offset=0, endurance=None):
    """시드당 두 종류의 후보군을 시작하고 장기 표본은 구단과 시드를 따로 배정한다."""
    if pairs < 0 or offset < 0 or endurance not in (None, "three", "six"):
        raise ValueError("시드 범위 지정 오류")
    if endurance:
        long = [
            (55001, "default", "BOS"),
            (55002, "generated", "WAS"),
            (55003, "default", "IND"),
            (55004, "generated", "ATL"),
            (55005, "default", "DEN"),
            (55006, "generated", "DAL"),
        ]
        return long if endurance == "six" else long[:3]
    return [
        (137 + 7919 * i, mode, CLUBS[i * 7 % len(CLUBS)])
        for i in range(offset, offset + pairs)
        for mode in ("default", "generated")
    ]


def main():
    args = ArgumentParser(description=__doc__)
    args.add_argument("folder", type=Path)
    args.add_argument(
        "--source",
        type=Path,
        help="Use a separate built SSR entry instead of building the current tree",
    )
    args.add_argument("--backups", type=Path, help="마지막 캠프의 실제 JSON 백업 폴더")
    args.add_argument("--years", type=int, default=11)
    args.add_argument("--pairs", type=int, default=20)
    args.add_argument("--workers", type=int, default=3)
    args.add_argument("--offset", type=int, default=0)
    args.add_argument("--resume", action="store_true")
    args.add_argument(
        "--endurance", action="store_true", help="Run the 3 independent 50-season paths"
    )
    args.add_argument(
        "--six", action="store_true", help="50시즌을 기본·생성 각 세 구단으로 확대"
    )
    opts = args.parse_args()
    start = time.monotonic()
    folder = opts.folder.resolve()
    folder.mkdir(exist_ok=True, parents=True)
    if opts.backups:
        opts.backups = opts.backups.resolve()
        if opts.backups == folder:
            raise ValueError("결과와 저장 파일은 다른 폴더에 보관하세요")
        opts.backups.mkdir(exist_ok=True, parents=True)
    if not opts.source:
        subprocess.run(["npm", "run", "build:career"], check=True, cwd=APP)
    source = (opts.source or APP / "dist-ssr/gameStore.js").resolve()

    def simulate(task):
        seed, mode, club = task
        path = folder / f"{mode}-{seed}.json"
        capture = opts.backups / f"{mode}-{seed}.json" if opts.backups else None
        if not (opts.resume and path.exists() and (not capture or capture.exists())):
            subprocess.run(
                [
                    "node",
                    "scripts/career_sample.mjs",
                    str(seed),
                    str(opts.years),
                    mode,
                    club,
                    str(path),
                    str(source),
                    *([str(capture)] if capture else []),
                ],
                cwd=APP,
                check=True,
            )
        row = json.loads(path.read_text())
        if len(row["years"]) != opts.years or row["club"] != club:
            raise ValueError(f"{path} is from a different run")
        return row["failures"]

    if opts.endurance or opts.six:
        opts.years = 50
        tasks = matrix(0, 0, "six" if opts.six else "three")
    else:
        tasks = matrix(opts.pairs, opts.offset)
    if not tasks:
        args.error("비어 있는 표본입니다")
    with ThreadPoolExecutor(max_workers=opts.workers) as executor:
        failures = [v for warnings in executor.map(simulate, tasks) for v in warnings]
    print(
        f"{len(tasks)} careers, {opts.years * len(tasks)} seasons, {time.monotonic() - start:.1f}s, {len(failures)} warnings"
    )
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
