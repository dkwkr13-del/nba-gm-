"""같은 시드로 시작한 두 평판 정책의 첫해 선수별 결산과 장기 저장 누계를 대조한다."""

from argparse import ArgumentParser
from collections import Counter
import hashlib
import json
from pathlib import Path

KEYS = ("default-55001", "generated-55002", "default-55003")


def season_rows(data, annual):
    first = None
    entries = Counter()
    for season in data["seasonHistory"]:
        rows = season["growth"]
        year = season["seasonStartYear"] + 1
        if len(rows) != annual[year]["checked"] or len(rows) != len(
            {p["id"] for p in rows}
        ):
            raise ValueError(f"{year} 선수별 성장 내역과 연간 집계가 다릅니다")
        if any(p["age"] > 25 or p["after"] - p["before"] < 2 for p in rows):
            raise ValueError(f"{year} 성장 대상이 아닙니다")
        entries.update((p["gm"], p["club"]) for p in rows if p["gm"])
        if year == 2027:
            first = sorted(rows, key=lambda p: p["id"])
    staff = Counter()
    for person, gm in data["jobs"]["people"].items():
        if gm["role"] == "gm":
            for t in gm["terms"]:
                staff[(person, t["club"])] += t["developed"]
    if staff != entries or not first:
        raise ValueError("단장별·구단별 누적 실적이 다르거나 첫해가 없습니다")
    return first


def inspect(directory, file):
    sample = json.loads((directory / "runs" / file).read_bytes())
    years = {y["year"]: y["developed"] for y in sample["years"]}
    data = json.loads((directory / "saves" / file).read_bytes())["state"]
    if set(years) != set(range(2027, 2077)) or len(data["seasonHistory"]) != 50:
        raise ValueError(file + " 기간 누락")
    return season_rows(data, years)


def compare(before, after):
    output = {}
    for key in KEYS:
        entry = key + ".json"
        earlier = inspect(before, entry)
        final = inspect(after, entry)
        if earlier != final:
            raise ValueError(key + " 첫 시즌의 선수별 실적이 달라졌습니다")
        digest = hashlib.sha256(
            json.dumps(final, sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest()
        output[key] = dict(n=len(final), sha256=digest)
    return output


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    args = parser.parse_args()
    print(json.dumps(compare(args.before, args.after), indent=2))
