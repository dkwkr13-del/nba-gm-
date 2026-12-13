"""무작위 7년 정산에서 도달한 구단과 공개 요약표를 재현한다."""

from argparse import ArgumentParser
from pathlib import Path
import json
import subprocess

APP = Path(__file__).resolve().parents[1]
OUT = APP / "audit/allocations.json"
DRAWS = 2048


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    subprocess.run(["npm", "run", "build:assets"], cwd=APP, check=True)
    rows = json.loads(
        subprocess.check_output(
            ["node", "dist-ssr/claims/check_assets.js", str(DRAWS)], cwd=APP
        )
    )
    by_id = {r["id"]: r["observed"] for r in rows["list"]}
    if len(by_id) != 420 or rows["n"] != DRAWS:
        raise ValueError("7개 연도의 원픽이 필요합니다.")
    same = 0
    for r in rows["list"]:
        lost = r["ref"]["status"] == "lost"
        if bool(r["observed"]) == lost:
            raise ValueError(r["id"])
        same += lost or sorted(r["ref"]["clubs"]) == r["observed"]
    data = json.dumps({"draws": DRAWS, "owners": by_id}, separators=(",", ":")) + "\n"
    if args.write:
        OUT.write_text(data)
    elif not OUT.exists() or data != OUT.read_text():
        raise SystemExit(f"지명권 배분이 달라졌습니다. {OUT}")
    print(
        f"{DRAWS}회 × 7년 · 공개 요약과 수령 후보 동일 {same}/420개 · 차이 {420 - same}개"
    )


if __name__ == "__main__":
    main()
