"""두 로스터의 소속·이름·개막 급여를 대조해 확정 가능한 연도별 계약만 추출한다."""

from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import unicodedata

APP = Path(__file__).resolve().parents[1]
SOURCE = APP.parent / "NBA_GM" / "data" / "source" / "seed_bbr_2026-12-05.json"
OPENING = APP / "src" / "data" / "leagueData.json"
TARGET = OPENING.with_name("openingContracts.json")


def name(s):
    return re.sub("[^a-z0-9]", "", unicodedata.normalize("NFD", s).lower())


def contract(player, original):
    record = original["contract"]
    amounts = record["salaries"]
    if not amounts or any(not isinstance(v, int) or v <= 0 for v in amounts):
        return
    # 원본에서 만 달러 단위로 반올림해 둔 구단은 반 단위 오차를 허용한다.
    if abs(amounts[0] - player["salary"]) > 5000:
        return
    # 만료 시점이 다르면 통합 로스터의 계약을 그대로 사용한다.
    span = re.search(r"\b\d{4}-(\d{2,4})\b", player["contract"])
    end = 2027 if player["isExpiring"] else 2000 + int(span[1][-2:]) if span else None
    if end is not None and end != 2026 + len(amounts):
        return
    options = {
        r["season"] - 1: r["kind"] for r in record["options"] if r["season"] > 2027
    }
    partial = {int(k) - 1: v for k, v in record["partialAmounts"].items()}
    nonguaranteed = [y - 1 for y in record["notGuaranteed"]]
    rows = []
    for offset, amount in enumerate(amounts):
        y = 2026 + offset
        option = options.get(y, "none")
        salary = amount if offset else player["salary"]
        guaranteed = salary
        vest = None
        if option == "TO":
            guaranteed = 0
        elif y in partial or y in nonguaranteed:
            part = partial.get(y, {})
            if part.get("amount") is None and y in partial:
                # 미공개 부분 보장액을 임의로 0으로 놓지 않는다.
                vest = "undisclosed"
            else:
                guaranteed = min(salary, int(part.get("amount", 0)))
                vest = (
                    f"{y}-10-20"
                    if part.get("fullAt") == "opening"
                    else f"{y + 1}-01-10"
                )
        rows.append([salary, guaranteed, option, vest])
    return rows


def baseline():
    pool = defaultdict(list)
    for t in json.loads(SOURCE.read_text())["teams"]:
        for p in t["players"]:
            pool[(t["abbr"], name(p["name"]))].append(p)
    result, audit = {}, Counter()
    for t in json.loads(OPENING.read_text())["teams"]:
        for p in t["players"]:
            options = pool[t["abbr"], name(p["name"])]
            if len(options) != 1:
                audit["이름·구단 불일치"] += 1
                continue
            q = options[0]
            # 개막 당시 경력은 2026-27 정규시즌 전 기준. 원표에 있는 이적일은 보유 구단 경력 계산에 쓴다.
            row = {"years": q["yos"]}
            signed = re.findall(
                r"Signed [^.]*?\b(20\d{2})\b", q["contract"]["raw"], re.I
            )
            if signed:
                row["signed"] = min(2026, min(map(int, signed)))
            if q.get("acquired"):
                year = re.search(r"\d{4}", str(q["acquired"].get("date", "")))
                if year:
                    row["acquired"] = int(year.group())
            if not p["isTwoWay"]:
                rows = contract(p, q)
                if rows:
                    row["rows"] = rows
                    audit["연봉표 연결"] += 1
                else:
                    audit["개막 급여 또는 기간 차이"] += 1
            else:
                audit["투웨이"] += 1
            result[p["id"]] = row
    return result, audit


def extract():
    # 공개 수치까지 대조한 결과가 단일 생성 경로가 되도록 한다.
    from audit_sources import generate

    generate(write=True)


if __name__ == "__main__":
    extract()
