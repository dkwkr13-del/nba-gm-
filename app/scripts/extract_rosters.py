"""로컬에 보관한 명단·지명 결과·신인 급여표에서 대조할 사실만 추출한다."""

import argparse
import hashlib
import json
import re
from pathlib import Path

from lxml import html
from extract_audit import text, dollars
from contract_snapshot import name as normalized

BASE = Path(__file__).resolve().parents[1] / "audit"
ABBR = dict(GS="GSW", WSH="WAS", SA="SAS", UTAH="UTA", NO="NOP", NY="NYK")


def salary(doc, period):
    # 통계 테이블과 미행사 옵션을 합산하지 않는다.
    [line] = [
        text(r)
        for r in doc.xpath("//table//tr")
        if text(r).startswith(period + " Max$")
    ]
    cap, base = re.findall(r"\$[\d,]+", line)[:2]
    assert cap == base
    return dollars(base)


def roster(doc, team):
    for row in doc.xpath("//table//tr[td]"):
        fields = row.xpath("td")
        assert len(fields) == 8
        [anchor] = fields[1].xpath(".//a")
        ident = int(anchor.get("href").split("/id/")[1].split("/")[0])
        value = text(fields[-1])
        yield [team, text(anchor), ident, None if value == "--" else dollars(value)]


def draft_results(doc, year):
    found = {}
    for row in doc.xpath('//tr[td[4]/a[starts-with(@href,"/players/")]]'):
        cells = row.xpath("td")
        pick = int(text(cells[0]))
        [link] = cells[3].xpath("a/@href")
        key = link.removeprefix("/players/")
        assert key not in found and pick == 1 + len(found)
        found[key] = [year, pick]
    assert len(found) == {2023: 58, 2024: 58, 2025: 59, 2026: 60}[year]
    return found


def rookie_scale(doc, year, batch):
    by_pick = {pos: slug for slug, (_, pos) in batch.items()}
    first, *rest = doc.xpath("//table//tr")
    assert str(year) in text(first)
    rows = []
    for tr in rest:
        row = tr.xpath("td")
        if not row:
            continue
        pick = len(rows) + 1
        if year == 2023:
            who = normalized(text(row[0]))
            assert normalized(by_pick[pick]) in (who, who + "ii", who + "jr")
        else:
            assert int(text(row[0])) == pick
        amounts = [dollars(text(cell)) for cell in row[1:5]]
        # 반올림 단위에 따라 표기 총액과 1달러 차이가 날 수 있다.
        assert len(amounts) == 4 and abs(sum(amounts) - dollars(text(row[5]))) <= 1
        rows.append(amounts)
    assert len(rows) == 30
    return rows


def extract(folder, archive, output):
    earlier = json.loads((BASE / "observations.json").read_text())["sources"]
    index = json.loads((folder / "index.json").read_text())
    sources = {}

    def read(key, original=None):
        if key in earlier:
            source = earlier[key]
            path = archive / (key + ".html")
        else:
            entry = index[original or key]
            source = {k: entry[k] for k in ("url", "date", "sha256")}
            path = folder / entry["file"]
            sources[key] = source
        assert hashlib.sha256(path.read_bytes()).hexdigest() == source["sha256"]
        if path.suffix == ".pdf":
            assert path.read_bytes().startswith(b"%PDF-")
            return
        doc = html.parse(str(path))
        if "hoopsrumors.com/" in source["url"]:
            source["published"] = doc.xpath("//time/@datetime")[0][:10]
        return doc

    catalog = read("nbpa", "nbaFAQ")
    read("cba2023", "CBA2023")
    assert sources["cba2023"]["url"] in catalog.xpath("//a/@href")
    maximum = read("hoopsMax", "hoopsH")
    assert any(
        "Luka Doncic" in text(r) and "Joel Embiid" in text(r)
        for r in maximum.xpath("//p")
    )
    grid = maximum.xpath("//table//tr")
    assert [text(e) for e in grid[0].xpath("td|th")][2] == "7-9 years"
    first_three = [dollars(text(r.xpath("td")[2])) for r in grid[1:4]]
    assert [text(r.xpath("td")[0]) for r in grid[1:4]] == [
        "2026/27",
        "2027/28",
        "2028/29",
    ]
    prior = {
        "luka-doncic": salary(read("p-luka-doncic"), "2025-26"),
        "joel-embiid": salary(read("p-joel-embiid", "embiid"), "2025-26"),
    }
    squads = []
    for name in sorted(index):
        if re.fullmatch("espn[A-Z]{2,4}", name):
            code = name[4:]
            club = ABBR.get(code, code)
            assert "/roster/_/name/" + code.lower() + "/" in index[name]["url"]
            squads.extend(roster(read("espn-" + club, name), club))
    assert len({r[0] for r in squads}) == 30
    assert len({r[2] for r in squads}) == len(squads)
    draft = {}
    scales = {}
    for year in range(2023, 2027):
        batch = draft_results(read(f"draft{year}", f"sw{year}"), year)
        assert not set(batch) & set(draft)
        draft.update(batch)
        scales[year] = rookie_scale(
            read(f"scale{year}", f"scale{year % 100}H"), year, batch
        )
    vj = read("p-vj-edgecombe", "vje")
    actual = [
        dollars(re.search(r"\$[\d,]+", text(r))[0])
        for r in vj.xpath("//table//tr")
        if re.match(r"202[5-8]-\d\d(Team)?\$", text(r))
    ]
    assert actual == scales[2025][2] and draft["vj-edgecombe"] == [2025, 3]
    decisions = read("recap2027", "toH")
    lines = decisions.xpath(
        '//*[starts-with(text(),"Declined options")]/following-sibling::ul[1]/li'
    )
    # 이미 웨이브되어 효력이 없는 결정은 다른 소속의 투웨이 계약에 복원하지 않는다.
    declined = {
        text(li).split(",")[0]: dollars(re.search(r"\$[\d,]+", text(li))[0])
        for li in lines
        if not text(li).endswith("*") and "fourth year" in text(li)
    }
    assert len(declined) == 7
    payload = dict(
        sources=sources,
        rosters=squads,
        draft=draft,
        scales=scales,
        prior=prior,
        max7to9=first_three,
        declined=declined,
    )
    output.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
    print(
        len(sources),
        "추가 출처,",
        len(squads),
        "명,",
        len(draft),
        "지명 순번,",
        len(declined),
        "미행사 옵션",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rosters", type=Path, required=True)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=BASE / "roster-check.json")
    args = parser.parse_args()
    extract(args.rosters, args.archive, args.output)
