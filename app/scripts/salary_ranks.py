"""2026–27 ESPN 급여 순위 13쪽을 별도로 보존한다. ESPN 명단의 누락액을 원문에 덮어쓰지 않는다."""

from argparse import ArgumentParser
from collections import defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import json
import re

FACTS = Path(__file__).resolve().parents[1] / "audit" / "salary-ranks.json"
ROOT = "https://www.espn.com/nba/salaries"
ALIAS = {
    "GS": "GSW",
    "NO": "NOP",
    "NY": "NYK",
    "WSH": "WAS",
    "SA": "SAS",
    "UTAH": "UTA",
    "PHO": "PHX",
}
CLUBS = set(
    "ATL BKN BOS CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS".split()
)


def address(page):
    return ROOT if page == 1 else f"{ROOT}/_/page/{page}"


def extract(base):
    from lxml import html

    sources = {}
    rows = []
    for page in range(1, 14):
        path = base / f"espn-{page}.html"
        raw = path.read_bytes()
        doc = html.fromstring(raw)
        if doc.xpath("//option[@selected]/text()") != ["2026-2027"]:
            raise ValueError(f"{page}쪽 시즌 불일치")
        sources[f"salary-espn-{page}"] = dict(
            url=address(page),
            date=datetime.fromtimestamp(path.stat().st_mtime, timezone.utc)
            .date()
            .isoformat(),
            sha256=sha256(raw).hexdigest(),
        )
        for record in doc.xpath("//table//tr[td/a]"):
            rank, name, team, amt = record.xpath("./td")
            pid = int(name.xpath(".//a/@href")[0].split("/id/")[1].split("/")[0])
            club = team.xpath(".//a/@href")[0].split("/name/")[1].split("/")[0].upper()
            value = amt.text_content().strip()
            if not re.fullmatch(r"\$[\d,]+", value):
                raise ValueError(f"{page}쪽 급여 형식 불일치")
            rows.append(
                [
                    page,
                    int(rank.text_content()),
                    pid,
                    ALIAS.get(club, club),
                    int(value[1:].replace(",", "")),
                    name.xpath(".//a")[0].text_content(),
                ]
            )
    return dict(season=2026, sources=sources, rows=rows)


def validate(facts):
    rows = facts["rows"]
    sources = facts["sources"]
    if facts["season"] != 2026 or len(rows) != 513 or len(sources) != 13:
        raise ValueError("급여 자료의 시즌 또는 행 수를 확인하세요.")
    for page in range(1, 14):
        meta = sources.get(f"salary-espn-{page}", {})
        if (
            meta.get("url") != address(page)
            or not re.fullmatch("[0-9a-f]{64}", meta.get("sha256", ""))
            or meta.get("date") != "2026-12-13"
        ):
            raise ValueError(f"{page}쪽 출처 기록 불일치")
    ids = defaultdict(list)
    for order, row in enumerate(rows, 1):
        page, rank, pid, team, amount, name = row
        if not (
            rank == order
            and page == (order - 1) // 40 + 1
            and team in CLUBS
            and isinstance(pid, int)
            and pid > 0
            and isinstance(amount, int)
            and amount > 0
            and name.strip()
        ):
            raise ValueError(f"급여 순위 자료 {order}행 오류")
        ids[pid].append(row)
    if len(ids) != 458 or any(
        len({entry[-1] for entry in items}) != 1 for items in ids.values()
    ):
        raise ValueError("급여 순위표 선수 ID 불일치")
    return ids


def load():
    facts = json.loads(FACTS.read_text())
    return facts, validate(facts)


def match(index, row):
    """같은 ID·이름·개막 구단만 대조한다. 서로 다른 금액은 모두 남기고 선택하지 않는다."""
    player = row.get("espn")
    if not player:
        return None
    entries = [
        dict(rank=rank, page=page, amount=amount, team=team)
        for page, rank, _, team, amount, name in index.get(player["id"], [])
        if name == player["name"] and team == row["team"]
    ]
    if not entries:
        return None
    row["ranking"] = entries
    values = {e["amount"] for e in entries}
    return values.pop() if len(values) == 1 else None


def refine_first(row, ref, prior, terms, ranked):
    from roster_crosscheck import refine

    if (
        not ranked
        or ref[3]
        or row.get("deal")
        or row.get("scale")
        or not prior.get("rows")
    ):
        return
    key = ref[1]
    base, cap = ref[4][0][2], ref[4][0][1]
    before = prior["rows"][0][0]
    if not 0 < abs(ranked - before) <= 5000 or base != cap:
        return
    # 12월 11일 트레이드 후에도 두 표가 연봉은 똑같이 표시한다. 급여만 반영한다.
    if row["team"] != ref[0] and not (
        key == "jordan-poole"
        and row["move"] > "2026-12-05"
        and row["espn"]["amount"] == ranked
    ):
        return
    if ranked == cap:
        refine(prior, row, 0, ranked, "ranking")
    elif (
        key == "lebron-james"
        and ranked == cap + 1
        and [ranked, prior["rows"][1][0]] == terms["minimum"][10][:2]
    ):
        # 2년 최저액을 공개 경력표와 순위 양쪽에서 검산한다.
        refine(prior, row, 0, ranked, "minimum")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument(
        "--archive",
        type=Path,
        required=True,
        help="espn-1.html ~ espn-13.html이 있는 폴더",
    )
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    facts = extract(args.archive)
    index = validate(facts)
    if args.write:
        FACTS.write_text(
            json.dumps(facts, ensure_ascii=False, separators=(",", ":")) + "\n"
        )
    elif load()[0] != facts:
        raise ValueError("급여 순위 재현 실패")
    print(f"급여 {len(facts['rows'])}행 · 고유 선수 {len(index)}명")
