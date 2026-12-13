"""G리그가 발표한 인원·건수 통계를 원문과 대조한다. 기본 검사는 저장된 수치만 읽는다."""

from argparse import ArgumentParser
from pathlib import Path
import hashlib
import json
import re

APP = Path(__file__).resolve().parents[1]
REPORT = APP / "audit/assignments.json"
PAGES = {
    "gleague-all": "https://gleague.nba.com/all-time-nba-assignments/",
    "gleague-assignments": "https://gleague.nba.com/assignments/",
    "g-league-faq": "https://gleague.nba.com/faq",
}


def parse(folder, date):
    from lxml import html

    sources = {}
    pages = {}
    for k, url in PAGES.items():
        data = (folder / (k + ".html")).read_bytes()
        sources[k] = {
            "url": url,
            "date": date,
            "sha256": hashlib.sha256(data).hexdigest(),
        }
        doc = html.fromstring(data, parser=html.HTMLParser(encoding="utf-8"))
        pages[k] = " ".join(" ".join(doc.xpath("//p//text()")).split())
    assert all(
        "less than three years of service" in pages[k]
        and "unlimited number of times" in pages[k]
        for k in ("gleague-assignments", "gleague-all")
    )
    assert "three years of service or less" in pages["g-league-faq"]
    rows = []
    for start, end, n, count in re.findall(
        r"(\d{4})-(\d{2}) season - (\d+) players, (\d+) assignments",
        pages["gleague-all"],
    ):
        assert (int(start) + 1) % 100 == int(end)
        rows.append(dict(year=int(start), people=int(n), visits=int(count)))
    faq = re.search(
        r"In (\d{4})-\d{2}, (\d+) different players were assigned a total of (\d+) times",
        pages["g-league-faq"],
    )
    assert faq and tuple(int(v) for v in faq.groups()) == tuple(rows[0].values())
    return {"sources": sources, "seasons": rows}


def validate(data):
    sources = data["sources"]
    assert set(sources) == set(PAGES) and all(
        sources[k]["url"] == url and re.fullmatch(r"[0-9a-f]{64}", sources[k]["sha256"])
        for k, url in PAGES.items()
    )
    rows = data["seasons"]
    assert [r["year"] for r in rows] == list(range(2024, 2004, -1))
    assert all(r["visits"] >= r["people"] > 0 for r in rows)
    assert [(r["people"], r["visits"]) for r in rows[:4]] == [
        (109, 481),
        (113, 585),
        (92, 551),
        (131, 588),
    ]
    return rows


def seasons():
    return validate(json.loads(REPORT.read_text()))


if __name__ == "__main__":
    args = ArgumentParser(description=__doc__)
    args.add_argument("folder", nargs="?", type=Path)
    args.add_argument("--date")
    args.add_argument("--write", action="store_true")
    opts = args.parse_args()
    if opts.folder:
        if not opts.date:
            args.error("원문 확인일 --date를 지정하세요")
        data = parse(opts.folder, opts.date)
        validate(data)
        if opts.write:
            REPORT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        assert data == json.loads(REPORT.read_text())
    elif opts.write:
        args.error("원문 폴더를 지정하세요")
    print("G리그 파견 인원과 건수", len(seasons()), "시즌 대조 완료")
