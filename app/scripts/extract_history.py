"""보관한 시즌 기록에서 10개 기수의 공개 출전 수치와 원문 지문을 뽑는다."""

from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from decimal import Decimal
import json
import re

from lxml import html
from extract_audit import text
from opportunity import rounded, league_role

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "audit" / "historical.json"


def extract(folder, checked):
    sources = {}

    def page(file, url):
        data = (folder / (file + ".html")).read_bytes()
        sources[file] = dict(url=url, date=checked, sha256=sha256(data).hexdigest())
        return html.fromstring(data, parser=html.HTMLParser(encoding="utf-8"))

    def who(row):
        [link] = row.xpath("td[2]/a/@href")
        m = re.fullmatch(r"/player/[^/]+/Summary/(\d+)", link)
        if not m:
            raise ValueError(link)
        return int(m[1]), text(row.xpath("td[2]")[0])

    names = {}
    picks = {}
    for year in range(2007, 2017):
        doc = page(
            f"picks{year}",
            f"https://basketball.realgm.com/nba/draft/past-drafts/{year}",
        )
        assert text(doc.xpath("//h1")[0]) == f"{year} NBA Draft Recap"
        selected = []
        for t in doc.xpath("//table")[:2]:
            assert [text(h) for h in t.xpath(".//tr")[0].xpath("th|td")][:2] == [
                "Pick",
                "Player",
            ]
            for row in t.xpath(".//tr[td]"):
                num, title = who(row)
                assert num not in names and int(text(row.xpath("td[1]")[0])) == 1 + len(
                    selected
                )
                names[num] = title
                selected.append(num)
        assert len(selected) == 60
        picks[year] = selected

    seasons = {}
    samples = {}
    for year in range(2008, 2027):
        doc = page(
            f"real{year}",
            f"https://basketball.realgm.com/nba/stats/{year}/Totals/All/points/All/desc/1/Regular_Season",
        )
        assert text(doc.xpath("//h1")[0]) == f"{year - 1}-{year} NBA Stats"
        [t] = doc.xpath("//table")
        assert [text(h) for h in t.xpath(".//tr")[0].xpath("th|td")][:5] == [
            "#",
            "Player",
            "Team",
            "GP",
            "MIN",
        ]
        rows = {}
        for line in t.xpath(".//tr[td]"):
            key, title = who(line)
            cells = line.xpath("td")
            assert key not in rows
            if key in names:
                assert names[key] == title, (year, key, names[key], title)
            gp = int(text(cells[3]))
            mins = Decimal(text(cells[4]).replace(",", "")) * 10
            assert 0 < gp <= 90 and mins == int(mins) and 0 <= mins <= gp * 700
            rows[key] = [gp, int(mins)]
        # 시즌 전체 출전 시간이 경기 수와 맞지 않으면 페이지가 잘린 경우를 의심한다.
        games = {2012: 990, 2013: 1229, 2020: 1059, 2021: 1080}.get(year, 1230)
        total = sum(r[1] for r in rows.values())
        assert games * 4800 <= total < games * 4950 and len(rows) > 400
        samples[year] = dict(
            people=len(rows),
            minutes10=total,
            rotation=league_role((g, rounded(g, m)) for g, m in rows.values()),
        )
        seasons[year] = rows
    cohorts = {
        draft: [
            [key, *[seasons[draft + i].get(key, [0, 0]) for i in range(1, 11)]]
            for key in ids
        ]
        for draft, ids in picks.items()
    }

    slugs = {}
    for year in range(2014, 2023):
        d = page(str(year), f"https://www.salaryswish.com/draft/{year}")
        assert text(d.xpath("//title")[0]) == f"{year} NBA Draft Results | SalarySwish"
        selected = []
        for tr in d.xpath('//tr[td[4]/a[starts-with(@href,"/players/")]]'):
            [link] = tr.xpath("td[4]/a/@href")
            assert int(text(tr.xpath("td[1]")[0])) == 1 + len(selected)
            selected.append(link.removeprefix("/players/"))
        assert len(selected) == (58 if year == 2022 else 60)
        slugs[year] = selected
    return dict(sources=sources, samples=samples, cohorts=cohorts, classes=slugs)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--date", required=True)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    d = extract(args.folder, args.date)
    raw = json.dumps(d, separators=(",", ":"), ensure_ascii=False) + "\n"
    if args.write:
        DATA.write_text(raw)
    if raw != DATA.read_text():
        raise SystemExit("미반영 변경")
    print(
        "지명 기수",
        len(d["cohorts"]),
        "시즌",
        len(d["samples"]),
        "출처",
        len(d["sources"]),
    )
