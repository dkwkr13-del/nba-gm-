"""무작위 7년 정산에서 도달한 구단과 공개 요약표를 재현한다."""

from argparse import ArgumentParser
from pathlib import Path
import json
import subprocess
from pick_check import check_paths, distinctions
from protections import build as protection_evidence

APP = Path(__file__).resolve().parents[1]
OUT = APP / "audit/allocations.json"
PROTECTIONS = APP / "audit/protections.json"
DRAWS = 2048
REPORT = APP.parent / "reports/phase11/source-index.json"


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
    index = subprocess.check_output(
        ["node", "dist-ssr/claims/check_assets.js", "--report"], cwd=APP
    )
    details = json.loads(index)
    if len({entry["key"] for entry in details["contracts"]}) != 526:
        raise ValueError("계약 검토 인원이 다릅니다.")
    by_id = {r["id"]: r["observed"] for r in rows["list"]}
    if set(by_id) != {r["id"] for r in details["picks"]}:
        raise ValueError("원픽과 설명이 연결되지 않았습니다.")
    if len(by_id) != 420 or rows["n"] != DRAWS:
        raise ValueError("7개 연도의 원픽이 필요합니다.")
    same = 0
    for r in rows["list"]:
        lost = r["ref"]["status"] == "lost"
        if bool(r["observed"]) == lost:
            raise ValueError(r["id"])
        same += lost or sorted(r["ref"]["clubs"]) == r["observed"]
    examples = rows["examples"]
    constrained = 0
    for r in rows["list"]:
        lost = r["ref"]["status"] == "lost"
        series = examples[r["id"]]
        if sum(count for count, run in series.values()) != (0 if lost else DRAWS):
            raise ValueError(f"{r['id']} 수령 구단별 합계 불일치")
        constrained += lost or sorted(r["ref"]["clubs"]) == sorted(series)
    proof = check_paths(rows)
    boundaries = protection_evidence(rows, proof)
    compared = len(boundaries["cases"])
    omitted = sum(bool(c["blocked"]) for c in boundaries["cases"])
    print(
        f"보호·교환 경계 {compared}개 · 양옆 순번 {compared * 2}개 · 3-2-1 추첨상 불가능 {omitted}개"
    )
    boundary_text = (
        json.dumps(boundaries, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
    review = distinctions(by_id, examples, details["picks"])
    if len(review["gaps"]) != 420 - constrained:
        raise ValueError("차이 분류 누락")
    for name, record in proof.items():
        print(
            f"{name} · 검산 {record['entries']:,}건 · 지명 {record['assigned']:,}건 · 박탈 {record['forfeited']:,}건"
        )
    data = (
        json.dumps(
            {
                "draws": DRAWS,
                "owners": by_id,
                "examples": examples,
                "review": review,
                "checks": proof,
            },
            ensure_ascii=False,
            separators=(",", ":"),
        )
        + "\n"
    )
    if args.write:
        OUT.write_text(data)
        REPORT.write_bytes(index)
        PROTECTIONS.write_text(boundary_text)
    elif not PROTECTIONS.exists() or PROTECTIONS.read_text() != boundary_text:
        raise SystemExit(f"보호선 양쪽의 검산 경로가 다릅니다. {PROTECTIONS}")
    elif not REPORT.exists() or REPORT.read_bytes() != index:
        raise SystemExit(f"보고서의 계약·지명권 설명과 게임이 다릅니다. {REPORT}")
    elif not OUT.exists() or data != OUT.read_text():
        raise SystemExit(f"지명권 배분이 달라졌습니다. {OUT}")
    print(
        f"{DRAWS}회 × 7년 · 임의 순서와 공개 요약이 일치 {same}/420개 · 차이 {420 - same}개\n"
        f"{DRAWS}회 × 7년 · 3-2-1 추첨과 공개 요약이 일치 {constrained}/420개 · 차이 {420 - constrained}개"
    )


if __name__ == "__main__":
    main()
