"""2027년 기본 후보와 생성 후보를 짝지어 독립된 프로세스와 시드로 비교한다."""

from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from hashlib import file_digest, sha256
import os
import json
import subprocess
import time

APP = Path(__file__).resolve().parents[1]
CLUBS = [
    t["id"] for t in json.loads((APP / "src/data/leagueData.json").read_text())["teams"]
]


CHECKS = ("GROWTH", "SITES", "ASSIGNMENT", "APRON", "EXPERIENCE", "TRADE_TENURE")


def digest(path):
    with path.open("rb") as f:
        return file_digest(f, "sha256").hexdigest()


def career_build(source, environ):
    """경로와 파일 시간은 달라도 같은 코드와 검사 설정이면 동일한 값이 나온다."""
    assets = source.parent / "assets"
    inputs = {
        "engine": digest(source),
        "chunks": {p.name: digest(p) for p in sorted(assets.glob("*.js"))},
        "runner": {
            name: digest(APP / "scripts" / name)
            for name in (
                "career_sample.mjs",
                "check_assignments.mjs",
                "check_growth.mjs",
            )
        },
        "checks": [key for key in CHECKS if environ.get("CHECK_" + key) == "1"],
    }
    return sha256(json.dumps(inputs, sort_keys=True).encode()).hexdigest()


def check_path(row, task, years):
    actual = tuple(row.get(k) for k in ("seed", "mode", "club"))
    if actual != task or [v.get("year") for v in row.get("years", [])] != list(
        range(2027, 2027 + years)
    ):
        raise ValueError(f"{task}의 시드·후보 유형·구단·연도가 맞지 않습니다.")


def write_receipt(path, capture, build):
    receipt = {
        "build": build,
        "result": digest(path),
        "backup": digest(capture) if capture else None,
    }
    # *.json만 보는 기존 보고서에 보조 정보가 경력으로 들어가지 않게 한다.
    temp = path.with_suffix(".run.tmp")
    temp.write_text(json.dumps(receipt, sort_keys=True) + "\n", encoding="utf-8")
    temp.replace(path.with_suffix(".run"))


def verify_receipt(path, capture, build):
    record = path.with_suffix(".run")
    try:
        saved = json.loads(record.read_text(encoding="utf-8"))
        if not isinstance(saved, dict):
            raise ValueError()
    except (OSError, ValueError) as error:
        raise ValueError(
            f"{path} 검증 기록이 없습니다. 별도 폴더에 새로 실행하세요."
        ) from error
    if saved.get("build") != build:
        raise ValueError(
            f"{path}의 빌드 또는 검증 설정이 달라졌습니다. 별도 폴더에 새로 실행하세요."
        )
    if not path.is_file() or saved.get("result") != digest(path):
        raise ValueError(f"{path} 실험 결과가 달라졌습니다.")
    if capture and (not capture.is_file() or saved.get("backup") != digest(capture)):
        raise ValueError(f"{capture} 백업과 경력의 검증 기록이 다릅니다.")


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


def verify_group(folder, tasks, years, build, backups=None):
    """모든 파일을 읽기 전용으로 검사한다. 일부 경로만 완주한 표본은 허용하지 않는다."""
    results = {f"{mode}-{seed}.json" for seed, mode, _ in tasks}
    records = {f"{mode}-{seed}.run" for seed, mode, _ in tasks}

    def exact(directory, suffix, expected):
        actual = {p.name for p in directory.glob("*." + suffix)}
        if actual != expected:
            names = ", ".join(sorted(actual ^ expected))
            raise ValueError(f"{directory}의 누락·추가 파일 {names}")

    exact(folder, "json", results)
    exact(folder, "run", records)
    if backups:
        exact(backups, "json", results)
    for task in tasks:
        seed, mode, _ = task
        path = folder / f"{mode}-{seed}.json"
        verify_receipt(path, backups / path.name if backups else None, build)
        row = json.loads(path.read_text(encoding="utf-8"))
        check_path(row, task, years)
        if row.get("failures") != []:
            raise ValueError(f"{path} 경고 확인 필요")
    return len(tasks)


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
    reuse = args.add_mutually_exclusive_group()
    reuse.add_argument(
        "--resume",
        action="store_true",
        help="실험 폴더에서 같은 빌드와 점검 설정으로 검증된 자료만 이어서 실행",
    )
    reuse.add_argument(
        "--verify-only",
        action="store_true",
        help="빌드·시드·백업 및 누락·추가 경력을 읽기 전용으로 검증",
    )
    args.add_argument(
        "--endurance", action="store_true", help="Run the 3 independent 50-season paths"
    )
    args.add_argument(
        "--six", action="store_true", help="50시즌을 기본·생성 각 세 구단으로 확대"
    )
    opts = args.parse_args()
    start = time.monotonic()
    folder = opts.folder.resolve()
    if not opts.verify_only:
        folder.mkdir(exist_ok=True, parents=True)
    if opts.backups:
        opts.backups = opts.backups.resolve()
        if opts.backups == folder:
            raise ValueError("결과와 저장 파일은 다른 폴더에 보관하세요")
        if not opts.verify_only:
            opts.backups.mkdir(exist_ok=True, parents=True)
    if not opts.source and not opts.verify_only:
        subprocess.run(["npm", "run", "build:career"], check=True, cwd=APP)
    source = (opts.source or APP / "dist-ssr/gameStore.js").resolve()

    build = career_build(source, os.environ)

    def simulate(task):
        seed, mode, club = task
        path = folder / f"{mode}-{seed}.json"
        capture = opts.backups / f"{mode}-{seed}.json" if opts.backups else None
        cached = opts.resume and path.exists()
        if cached:
            verify_receipt(path, capture, build)
        else:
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
        check_path(row, task, opts.years)
        if not cached:
            if career_build(source, os.environ) != build:
                raise ValueError(f"{path} 실행 도중 빌드가 바뀌었습니다.")
            write_receipt(path, capture, build)
        return row["failures"]

    if opts.endurance or opts.six:
        opts.years = 50
        tasks = matrix(0, 0, "six" if opts.six else "three")
    else:
        tasks = matrix(opts.pairs, opts.offset)
    if not tasks:
        args.error("비어 있는 표본입니다")
    if opts.verify_only:
        count = verify_group(folder, tasks, opts.years, build, opts.backups)
        print(f"{count}개 경력 검증 통과 · {build}")
        return
    with ThreadPoolExecutor(max_workers=opts.workers) as executor:
        failures = [v for warnings in executor.map(simulate, tasks) for v in warnings]
    print(
        f"{len(tasks)} careers, {opts.years * len(tasks)} seasons, {time.monotonic() - start:.1f}s, {len(failures)} warnings"
    )
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
