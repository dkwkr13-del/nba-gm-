"""배포한 실험 폴더에서 모든 결과표를 다시 만들고 저장소의 표와 대조한다."""

from argparse import ArgumentParser
import csv
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from audit_report import generate, ROOT
from scout_report import generate as scout_report
from matchups import generate as matchup_report


def tables(folder):
    return {
        path.name
        for path in folder.iterdir()
        if path.suffix in {".json", ".csv"}
        and path.name not in {"source-index.json", "credit-check.json"}
    }


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        if path.suffix == ".json":
            return json.load(stream)
        return list(csv.reader(stream))


def compare_tables(expected, actual):
    published, reproduced = tables(expected), tables(actual)
    if published != reproduced:
        raise ValueError(
            "누락되거나 추가된 표 " + ", ".join(sorted(published ^ reproduced))
        )
    if not published:
        raise ValueError("비교할 표가 없습니다.")
    for name in sorted(published):
        if read(expected / name) != read(actual / name):
            raise ValueError("다시 집계한 결과가 다릅니다. " + name)
    return len(published)


def replay(raw, expected):
    with TemporaryDirectory() as tmp:
        output = Path(tmp)
        data = {k: raw / k for k in ("before", "after", "holdout", "fresh", "long")}
        generate(
            SimpleNamespace(
                paths=data,
                out=output,
                tuning=raw / "tuning",
                games=raw / "games",
                previous=raw / "previous",
                eligibility=raw / "eligibility",
                credit=raw / "credit",
                credit_final=raw / "credit-final",
                camps=raw / "classes.json",
                personal=raw / "personal.json",
            )
        )
        scout_report(raw / "scouts", raw / "after", raw / "fresh", output)
        matchup_report(
            raw / "matchups.json",
            output,
            raw / "before-matchups.json",
            raw / "adjusted-matchups.json",
        )
        return compare_tables(expected, output)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument(
        "raw", type=Path, help="실험 ZIP을 풀어 after 폴더가 보이는 경로"
    )
    parser.add_argument("--expected", type=Path, default=ROOT / "reports/phase11")
    args = parser.parse_args()
    print("결과 일치", replay(args.raw, args.expected), "개 표")
