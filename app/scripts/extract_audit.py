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
        if not title.startswith(("Standard Roster", "Inactive (", "Two-Way (")):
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


def named_club(label):
    # 개인 계약표에는 도시명 표기가 달라 마지막 단어를 사용한다.
    if label.endswith("Trail Blazers"):
        return "POR"
    if label.endswith("76ers"):
        return "PHI"
    return SLUGS[label.split()[-1].lower()]


def confirmed_charges(slug, doc):
    detail = text(doc.xpath("//body")[0])
    events = re.findall(
        r"TYPE: (WAIVERS|BUYOUT)TEAM: (.{1,42}?)LENGTH: (\d+) YEARS?VALUE: .{1,34}?DATE: (.{1,22}?)SEASONBASE",
        detail,
    )
    tables = doc.xpath('//table[starts-with(., "SEASONBASE")]')
    assert len(events) == len(tables), slug
    for (reason, label, length, date_label), table in zip(events, tables):
        day = datetime.strptime(date_label, "%B %d, %Y").date().isoformat()
        values = {
            int(text(row[0])[:4]): dollars(text(row[-1]))
            for row in table.xpath(".//tr[position()>1]")
        }
        amounts = [values[y] for y in range(2026, max(values) + 1)]
        if amounts:
            yield named_club(label), reason, day, amounts, int(length)


def past_costs(read, teams):
    # Waivers와 Buyout의 합계를 팀별로 재현하고 개인 기록에서 발생일을 확인한다.
    results = []
    for slug, table in teams.items():
        team = SLUGS[slug]
        for group in table.xpath('//table[contains(@class,"teamProfileRoster")]'):
            title = text(group)
            if not title.startswith(("Waivers (", "Buyout (")):
                continue
            amount = dollars(re.search(r"\$[\d,]+", title)[0])
            reason = title.split()[0].upper()
            calculated = 0
            for tr in group.xpath(".//tr[./td[1]/a]"):
                cells = tr.xpath("./td")
                player = cells[0].xpath("./a/@href")[0].removeprefix("/players/")
                name = " ".join(reversed(text(cells[0]).split(", ", 1)))
                amounts = [
                    dollars(text(v))
                    for v in tr.xpath('.//span[contains(@class,"cap_hit")]')
                ]
                calculated += amounts[0]
                source = "p-" + player
                candidates = [
                    (day, length)
                    for club, kind, day, current, length in confirmed_charges(
                        player, read(source)
                    )
                    if (club, kind, current) == (team, reason, amounts)
                ]
                assert len(candidates) == 1, (source, team, reason, amounts, candidates)
                ((when, length),) = candidates
                results.append(
                    dict(
                        team=team,
                        source=source,
                        name=name,
                        date=when,
                        amounts=amounts,
                        reason=reason,
                        duration=length,
                    )
                )
            assert calculated == amount, (team, calculated, amount)
    return results


def checked_profiles(read, players):
    checks = {}
    for slug in (
        "jonathan-isaac",
        "bam-adebayo",
        "paolo-banchero",
        "luka-doncic",
        "dylan-cardwell",
        "quenton-jackson",
        "tristan-vukcevic",
    ):
        source = "p-" + slug
        doc = read(source)
        body = text(doc.xpath("//body")[0])
        signed = re.search(r"Signing Date: (\w+ \d+, \d{4})", body)[1]
        team, _, _, _, rows = next(p for p in players if p[1] == slug)
        table = doc.xpath('//table[starts-with(., "SeasonOption")]')[0]
        entries = [
            row
            for row in table.xpath(".//tr[td]")
            if re.match(r"^20\d\d-", text(row[0])) and int(text(row[0])[:4]) >= 2026
        ]
        assert len(entries) == len(rows) and "Signing Team: " + team in body, slug
        for tr, row in zip(entries, rows):
            assert [
                int(text(tr[0])[:4]),
                dollars(text(tr[3])),
                dollars(text(tr[4]).split()[0]),
                dollars(text(tr[5])),
            ] == row[:4], (slug, text(tr), row)
        years = int(re.search(r"Years of Service : (\d+?)2026-27", body)[1])
        age = int(re.search(r"He is a (\d+) year old", body)[1])
        checks[slug] = dict(
            team=team,
            signed=datetime.strptime(signed, "%B %d, %Y").date().isoformat(),
            age=age,
            years=years,
            source=source,
        )
    batum = read("p-nicolas-batum")
    assert "Retired" in text(batum.xpath("//body")[0])
    assert any(
        text(row).startswith("2026-27TeamNo (Jun 29, 2026)$5,881,680")
        for row in batum.xpath("//tr")
    )
    checks["nicolas-batum"] = dict(
        team="LAC", source="p-nicolas-batum", declined="2026-06-29", retired=True
    )
    for slug, club in [
        ("pat-connaughton", "CHA"),
        ("ryan-nembhard", "CHA"),
        ("taj-gibson", "NOP"),
    ]:
        source = "p-" + slug
        doc = read(source)
        match = re.search(
            r"This contract was waived \(" + club + r" - (\w+ \d+, 2026)\)",
            text(doc.xpath("//body")[0]),
        )
        assert match and any(
            text(tr[0]).startswith("2026-27 W") and text(tr[5]).startswith("$0")
            for tr in doc.xpath("//tr[td[6]]")
        )
        assert not list(confirmed_charges(slug, doc))
        checks[slug] = dict(
            team=club, source=source, waived=date(match[1]), guaranteed=0
        )
    return checks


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


def pick_details(page):
    """단일 양도는 거래 본문으로 재검사한다. 한 팀의 수령·양도 행을 해당 원픽의 소유 목록으로 간주하지 않는다."""
    city = "Atlanta|Boston|Brooklyn|Charlotte|Chicago|Cleveland|Dallas|Denver|Detroit|Golden State|Houston|Indiana|L.A. Clippers|L.A. Lakers|Memphis|Miami|Milwaukee|Minnesota|New Orleans|New York|Oklahoma City|Orlando|Philadelphia|Phoenix|Portland|Sacramento|San Antonio|Toronto|Utah|Washington"
    codes = "ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS"
    names = dict(zip(city.split("|"), codes.split(), strict=True))
    pattern = re.compile("|".join(re.escape(v) for v in names))
    teams = set()
    entries = {}
    totals = [0, 0]
    singles = {}
    for table in page.xpath("//table[.//td[@data-th='Outgoing']]"):
        rel = table.xpath(".//td[2]/@rel")[0].replace("Los Angeles", "L.A.")
        club = names[pattern.match(rel)[0]]
        assert club not in teams
        teams.add(club)
        for row in table.xpath("./tbody/tr"):
            year = int(text(row[0]))
            assert 2027 <= year <= 2033
            for idx, cell in enumerate(row[1:3]):
                for item in cell.xpath("./p[strong]"):
                    head = text(item.find("strong"))
                    rd = (
                        1
                        if "first round" in head
                        else 2
                        if "second round" in head
                        else 0
                    )
                    assert rd and str(year) in head, head
                    body = text(item)[len(head) :].strip()
                    totals[idx] += 1
                    if not idx:
                        continue
                    key = f"{club}:{year}:{rd}"
                    clean = pattern.sub(lambda match: names[match[0]], body)
                    claim = clean.split("(via ")[0].split("[")[0].strip()
                    entries.setdefault(key, []).append(claim)
    assert teams == set(SLUGS.values())
    for key, rows in entries.items():
        club, year, r = key.split(":")
        ordinal = "1st" if r == "1" else "2nd"
        if len(rows) == 1:
            m = re.fullmatch(
                rf"{club}(?:'s|') {year} {ordinal} round pick to ([A-Z]{{3}})", rows[0]
            )
            if m:
                singles[key] = m[1]
    assert "third most favorable" in entries["NYK:2028:1"][0]
    assert (
        "its 2027 2nd round pick and CHA's 2027 2nd round pick"
        in entries["SAS:2027:1"][0]
    )
    assert "6-30" in entries["MIN:2029:1"][1]
    return dict(source="realgm", incoming=totals[0], outgoing=totals[1], single=singles)


def lottery_rules(read):
    notice = text(read("nba321").xpath("//article")[0])
    assert "top-12 through top-15" in notice
    assert (
        "first pick in two consecutive" in notice
        and "top-five pick in three consecutive" in notice
    )
    assert "2027, 2028 and 2029" in notice
    page = read("nbaOdds")
    assert "by reversing the order of the first 16 picks" in text(
        page.xpath("//article")[0]
    )
    balls = [
        [int(text(cell).rstrip("*")) for cell in row[1:]]
        for row in page.xpath("//article//table//tr")[1:5]
    ]
    assert balls == [[3, 2], [7, 3], [4, 2], [2, 1]]
    previous = {}
    for year in (2025, 2026):
        previous[year] = []
        rows = read("draft" + str(year)).xpath('//tr[contains(@class,"draft_tr")]')
        for pos, row in enumerate(rows[:5], 1):
            assert int(text(row[0])) == pos
            original = row[2].xpath('.//a[starts-with(@href,"/teams/")]/@href') or row[
                1
            ].xpath('.//a[starts-with(@href,"/teams/")]/@href')
            previous[year].append(SLUGS[original[0].split("/")[-1]])
    return dict(
        previous=previous,
        balls=balls,
        sources=["nba321", "nbaOdds", "draft2025", "draft2026"],
    )


def tax_history(read, caps):
    """이전 시즌 납부액과 2026–27 적용 대상을 분리한다."""
    ledger = {}
    for year in range(2022, 2027):
        key = f"tax{(year + 1) % 100}"
        season = f"{year}-{(year + 1) % 100}"
        doc = read(key)
        assert text(doc.xpath("//h1")[0]).startswith(season)
        row = caps.xpath(f'//tr[td[1][contains(.,"{season}")]]')[0]
        teams = {}
        repeaters = []
        for r in doc.xpath("//tr[td]"):
            team = text(r[0])
            if team not in SLUGS.values():
                continue
            if text(r[2]) == "✓":
                repeaters.append(team)
            teams[team] = [dollars(text(r[1])), dollars(text(r[3]))]
        assert len(teams) == 30
        if year < 2026:
            ledger[year] = dict(
                source=key,
                line=dollars(text(row[5])),
                second=dollars(text(row[7])) if year >= 2024 else None,
                teams=teams,
            )
        else:
            bands = [
                [float(text(v).removesuffix("x")) for v in tr.xpath("./td")[4:]]
                for tr in doc.xpath("//tr[td]")[1:3]
            ]
            assert all(len(a) == 10 for a in bands)
            return dict(
                prior=ledger, source=key, rates=bands, repeaters=sorted(repeaters)
            )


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
        if key in ("official", "transactions", "nba321", "nbaOdds"):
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

    team_pages = {slug: read(slug) for slug in SLUGS}
    players = [
        p for slug, team in SLUGS.items() for p in roster(team_pages[slug], team)
    ]
    charges = past_costs(read, team_pages)
    profiles = checked_profiles(read, players)
    picks = {}
    for year in range(2027, 2034):
        picks.update(claims(read(f"draft{year}"), year))
    details = pick_details(read("realgm"))
    lottery = lottery_rules(read)
    caps = read("capHistory")
    taxes = tax_history(read, caps)
    table = caps.xpath('//tr[td[1][contains(.,"2026-27")]]')[0]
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
    assert len(players) == 525 and len(set(row[1] for row in players)) == len(players)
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
        taxes=taxes,
        players=players,
        charges=charges,
        profiles=profiles,
        picks=picks,
        details=details,
        lottery=lottery,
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
