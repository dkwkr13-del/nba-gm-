"""보관해 둔 공개 페이지에서 대조에 쓰는 금액, 날짜, 원픽 ID만 읽는다.

실시간 사이트에 의존하지 않는 재검사는 audit_sources.py로 수행한다.
새로 수집한 원자료로 교체할 때만 이 스크립트와 lxml이 필요하다.
"""

from datetime import datetime
from decimal import Decimal
from pathlib import Path
import argparse
import hashlib
import json
import re

from lxml import html

HERE = Path(__file__).resolve().parents[1]
DEST = HERE / "audit" / "observations.json"
# 원자료의 팀 식별자는 팀명의 약칭과 일치하지 않으므로 표 순서로 추측하지 않는다.
SLUGS = dict(
    zip(
        "celtics nets knicks sixers raptors bulls cavaliers pistons pacers bucks hawks hornets heat magic wizards warriors clippers lakers suns kings mavericks rockets grizzlies pelicans spurs nuggets timberwolves thunder trailblazers jazz".split(),
        "BOS BKN NYK PHI TOR CHI CLE DET IND MIL ATL CHA MIA ORL WAS GSW LAC LAL PHX SAC DAL HOU MEM NOP SAS DEN MIN OKC POR UTA".split(),
        strict=True,
    )
)
CAP_FIELDS = "salaryFloor salaryCap luxuryTax firstApron secondApron bae roomMle nonTaxMle taxMle".split()


def text(element):
    return " ".join(element.text_content().split())


def dollars(value):
    if re.fullmatch(r"\$[\d,]+", value.strip()):
        return int(value.replace("$", "").replace(",", ""))
    raise ValueError(value)


def date(when):
    return datetime.strptime(when, "%b %d, %Y").date().isoformat()


def roster(document, team):
    records = []
    for table in document.xpath("//table"):
        title = text(table)
        if not title.startswith(("Standard Roster", "Two-Way (")):
            continue
        headers = [text(c) for c in table.xpath(".//tr[1]")[0]][6:]
        assert headers[0] == "2026-27", headers
        for tr in table.xpath(".//tr[./td[1]/a]"):
            cols = tr.xpath("./td")
            slug = cols[0].xpath("./a/@href")[0].removeprefix("/players/")
            assert re.fullmatch(r"[-a-z0-9]+", slug), slug
            parts = text(cols[0]).split(", ", 1)
            name = " ".join(reversed(parts))
            rows = []
            for n, cell in enumerate(cols[6:]):
                spans = {
                    e.get("class").split()[0]: text(e)
                    for e in cell.xpath('.//span[contains(@class,"team_salary_data")]')
                }
                if "cap_hit" not in spans:
                    continue
                titles = cell.xpath(".//@title")
                tags = " ".join(titles)
                option = re.search(
                    r"(Player|Team) Option(?: (Accepted|Declined) \(([A-Za-z]{3} \d+, 20\d+)\))?",
                    tags,
                )
                money = [
                    dollars(spans[k])
                    for k in ("cap_hit", "base_salary", "guaranteed", "incentive")
                ]
                item = [2026 + n, *money]
                if option or "contract extension" in tags:
                    item.extend(
                        [
                            option[1].lower() if option else None,
                            option[2] if option else None,
                            date(option[3]) if option and option[3] else None,
                            "contract extension" in tags,
                        ]
                    )
                rows.append(item)
            assert rows and rows[0][0] == 2026, (team, name, rows)
            records.append([team, slug, name, title.startswith("Two-Way"), rows])
    return records


def claims(document, year):
    result = {}

    def clubs(cell):
        return list(
            dict.fromkeys(
                SLUGS[link.removeprefix("/teams/")]
                for link in cell.xpath(".//a/@href")
                if link.startswith("/teams/")
            )
        )

    for row in document.xpath('//tr[contains(@class,"draft_tr")]'):
        cells = row.xpath("./td")
        rd = int(re.search(r"\br_([12])_\d+\b", row.get("class"))[1])
        candidates = clubs(cells[1])
        origin = clubs(cells[2]) or candidates
        assert len(origin) == 1 and candidates, (year, rd, origin, candidates)
        key = f"{origin[0]}:{year}:{rd}"
        note = " ".join(text(node) for node in cells[7].xpath("./div"))
        if "revoked" in note:
            state = "lost"
        elif "TBD" in text(cells[1]) or len(candidates) > 1:
            state = "conditional"
        elif "untradeable" in note:
            state = "restricted"
        else:
            state = "listed"
        dates = [date(text(el)) for el in cells[7].xpath("./table/thead/tr/th/h6")]
        assert key not in result, key
        result[key] = [candidates, state, max(dates, default=None)]
    assert len(result) == 60
    return result


def extract(folder, output):
    index = json.loads((folder / "index.json").read_text())
    index.update(json.loads((folder / "additions.json").read_text()))
    sources = {}

    def read(key):
        entry = index[key]
        data = (folder / entry["file"]).read_bytes()
        assert hashlib.sha256(data).hexdigest() == entry["sha256"], key
        page = html.fromstring(data, parser=html.HTMLParser(encoding="utf-8"))
        ref = {k: entry[k] for k in ("url", "date", "sha256")}
        if key in ("nbaCap", "nbaLac"):
            ref["url"] = (
                "https://pr.nba.com" + page.xpath('//link[@rel="canonical"]/@href')[0]
            )
            ref["published"] = page.xpath("//time/@datetime")[0][:10]
        if key in ("official", "transactions"):
            timestamp = page.xpath("//time/@datetime|//time/@dateTime")
            if timestamp:
                ref["published"] = timestamp[0][:10]
            elif page.xpath("//time"):
                day = re.search(r"(\w+ \d+, 2026)", text(page.xpath("//time")[0]))
                ref["published"] = (
                    datetime.strptime(day[1], "%B %d, %Y").date().isoformat()
                )
        sources[key] = ref
        return page

    players = [p for slug, team in SLUGS.items() for p in roster(read(slug), team)]
    picks = {}
    for year in range(2027, 2034):
        picks.update(claims(read(f"draft{year}"), year))
    table = read("capHistory").xpath('//tr[td[1][contains(.,"2026-27")]]')[0]
    cba = dict(
        zip(CAP_FIELDS, [dollars(text(cell)) for cell in table[3:12]], strict=True)
    )
    news = " ".join(text(el) for el in read("nbaCap").xpath("//p"))
    amounts = [
        int(Decimal(v) * 1_000_000) for v in re.findall(r"\$(\d+\.\d+)\s+million", news)
    ]
    assert sorted(amounts) == sorted(v for k, v in cba.items() if k != "bae"), amounts
    penalty = " ".join(text(el) for el in read("nbaLac").xpath("//p"))
    assert (
        "five first-round draft picks" in penalty
        and "2029, 2030, 2031, 2032, and 2033" in penalty
    )
    assert len([v for v in picks.values() if v[1] == "lost"]) == 5
    events = []
    for key in ("official", "transactions"):
        page = read(key)
        for h3 in page.xpath("//h3"):
            if key == "official":
                when = re.search(r"\((\w+)\.? (\d+)\)$", text(h3))
                if not when:
                    continue
                day = date(when[1][:3] + " " + when[2] + ", 2026")
            else:
                when = re.match(r"(\w+) (\d+):", text(h3))
                if not when:
                    continue
                day = date(when[1][:3] + " " + when[2] + ", 2026")
            team = None
            for el in h3.itersiblings():
                if el.tag in ("h3", "hr", "h2"):
                    break
                if el.tag == "p":
                    receives = re.match(r"(.*?) receive(?:s)?:", text(el))
                    if receives:
                        label = receives[1].lower().replace(" ", "").split(".")[-1]
                        team = SLUGS.get(
                            "sixers" if label in ("76ers", "sixers") else label
                        )
                if team and el.tag == "ul":
                    for li in el.xpath("./li"):
                        v = text(li).strip()
                        # 리그가 발표한 이적 선수 이름과 날짜만 보관한다.
                        if (
                            re.search(
                                r"pick|cash|trade exception|swap|rights|consideration|draft|^\d",
                                v,
                                re.I,
                            )
                            or not 4 <= len(v) < 53
                        ):
                            continue
                        events.append([day, team, v, key])
    assert ["2026-12-11", "NOP", "Michael Porter Jr.", "official"] in events
    assert len(players) == 523 and len(set(row[1] for row in players)) == len(players)
    extension = read("keyonte")
    tables = extension.xpath('//table[.//tr[td[1][contains(.,"2027-28")]]]')
    years = [
        row
        for row in tables[0].xpath(".//tr[td]")
        if re.match(r"^20\d\d-", text(row[0]))
    ]
    amounts = [dollars(text(row[3])) for row in years]
    incentives = [dollars(text(row[-1])) for row in years]
    assert amounts == [
        v[1] for r in players if r[1] == "keyonte-george" for v in r[4][1:]
    ]
    assert (
        len(amounts) == 5 and sum(amounts) == 155000000 and sum(incentives) == 2500000
    )
    checked = {
        "uta-keyonte-george": dict(
            source="keyonte",
            years=len(amounts),
            guaranteed=sum(amounts),
            incentives=sum(incentives),
        )
    }
    releases = {
        "sixersTrade": ("2026-07-28", "second most favorable"),
        "wizardsTrade": ("2026-08-20", "2027 second-round pick"),
        "bosGeorge": ("2026-07-06", "top 16"),
        "phiCeltics": ("2026-07-06", "top 16"),
        "chaTrade": ("2026-07-13", "2029 first-round pick"),
        "phxTrade": ("2026-07-13", "2029 first-round pick"),
        "chaWolves": ("2026-07-10", "three first-round pick swaps"),
        "minTrade": ("2026-07-10", "three future first-round pick swaps"),
        "grizzliesTrade": ("2026-09-08", "second round draft assets"),
        "pelicansTrade": ("2026-09-08", "future second-round pick swap"),
        "okcClifford": ("2026-11-08", "2028 second-round draft pick"),
        "sacTrade": ("2026-11-08", "unprotected 2030 second-round draft pick"),
    }
    for key, (when, required) in releases.items():
        article = read(key)
        body = " ".join(text(el) for el in article.xpath("//p|//li"))
        assert required.lower() in body.lower(), key
        sources[key]["transaction"] = when
    portland = read("draft2026").xpath(
        '//tr[td[2]/a[@href="/teams/bulls"] and td[3]/a[@href="/teams/trailblazers"]]'
    )
    assert any(text(r[0]) == "15" and "Swain" in text(r[3]) for r in portland)
    payload = dict(
        sources=sources,
        teams=SLUGS,
        cba=cba,
        players=players,
        picks=picks,
        events=events,
        checked=checked,
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
    print(
        len(sources),
        "개 페이지",
        len(players),
        "명",
        len(picks),
        "원픽",
        len(events),
        "이적",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=DEST)
    args = parser.parse_args()
    extract(args.folder, args.output)
