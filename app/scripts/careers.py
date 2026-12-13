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

    if opts.endurance:
        opts.years = 50
        tasks = [
            (55001, "default", "BOS"),
            (55002, "generated", "WAS"),
            (55003, "default", "IND"),
        ]
    else:
        tasks = [
            (137 + 7919 * i, m, CLUBS[(i * 7) % len(CLUBS)])
            for i in range(opts.offset, opts.offset + opts.pairs)
            for m in ("default", "generated")
        ]
    with ThreadPoolExecutor(max_workers=opts.workers) as executor:
        failures = [v for warnings in executor.map(simulate, tasks) for v in warnings]
    print(
        f"{len(tasks)} careers, {opts.years * len(tasks)} seasons, {time.monotonic() - start:.1f}s, {len(failures)} warnings"
    )
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
