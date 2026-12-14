"""보관된 구단별 계약 보도·연장 보도·개인 계약표에서 공개된 수치와 선택권만 추출한다."""

import argparse
from datetime import datetime
from decimal import Decimal
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re

from lxml import html

from extract_audit import HERE, SLUGS, text
from contract_snapshot import name

DEST = HERE / "audit" / "terms-check.json"
CLUBS = {
    abbr: "off-" + {"sixers": "76ers", "trailblazers": "blazers"}.get(k, k)
    for k, abbr in SLUGS.items()
}
# 한 시즌의 공개 페이지를 기준 날짜에 동결한다. 팀 표의 'P'만으로는 양측 옵션을 판별할 수 없다.
STORIES = {
    "payton-pritchard": ("pritchard-celtics", "either Pritchard or the Celtics"),
    "victor-wembanyama": ("wembanyama-spurs", "not to add Rose rule language"),
    "donovan-mitchell": (
        "donovan-mitchell-agree",
        "35% of the ’27/28 cap, with 8% annual raises",
    ),
    "cason-wallace": ("wallace-thunder", "$800K per year"),
    "keyonte-george": ("keyonte-george-agree", "$500K in annual incentives"),
    "brandon-miller": ("brandon-miller-hornets", "descends in the first two years"),
    "brandin-podziemski": (
        "podziemski-agree",
        "fully guaranteed deal includes a mutual option",
    ),
    "pelle-larsson": ("larsson-to", "both a player option and a team option"),
    "jaden-bradley": ("convert-jaden-bradley", "$9,264,648"),
    "tari-eason": ("tari-eason-agree", "$81.5MM"),
}
SPOT = set(
    """moritz-wagner keon-ellis coby-white collin-sexton tari-eason quinten-post kevin-huerter
jamal-shead kawhi-leonard isaiah-crawford kobe-sanders trevon-brazile demar-derozan aaron-gordon
dillon-brooks kyle-kuzma luguentz-dort dorian-finneysmith aaron-wiggins shai-gilgeousalexander
devin-booker brandon-miller cason-wallace jaden-bradley payton-pritchard brandin-podziemski
pelle-larsson keyonte-george victor-wembanyama donovan-mitchell pj-washington""".split()
)
# 에이프런 계산에 가산되는 인센티브가 하나라도 있는 선수다.
BONUS = set(
    """jordan-poole immanuel-quickley rj-barrett jakob-poeltl nicolas-claxton isaac-okoro
obi-toppin tyler-herro kyle-kuzma luguentz-dort aaron-wiggins royce-oneale desmond-bane
moses-moody dejounte-murray domantas-sabonis deandre-hunter caleb-martin isaiah-stewart
quinten-post saddiq-bey devin-vassell keldon-johnson aaron-gordon cameron-johnson
jaden-mcdaniels donte-divincenzo cason-wallace kenrich-williams keyonte-george""".split()
)
TRADE_PAYMENT = {
    "jaylen-brown",
    "jalen-green",
    "kyle-kuzma",
    "dorian-finneysmith",
    "dejounte-murray",
    "caleb-martin",
}
SPOT.update(BONUS | TRADE_PAYMENT | {"derrick-white"})


def apron_totals(folder, observed):
    manifest = json.loads((folder / "index.json").read_text())
    values = {}
    for k, club in SLUGS.items():
        src = manifest[k]
        raw = (folder / src["file"]).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == observed["sources"][k]["sha256"]
        [table] = [
            text(tr)
            for tr in html.fromstring(raw).xpath("//tr[td]")
            if text(tr).startswith("UNLIKELY INCENTIVE")
        ]
        cells = re.findall(r"\$[\d,]+|-", table)
        assert len(cells) == 6
        values[club] = [amounts(c)[0] if c != "-" else 0 for c in cells]
    return values


def earlier_reports(lines, body, reports):
    [den] = [t for t in lines("hrPrev24") if t.startswith("Aaron Gordon (")]
    assert (
        "Third-year player option" in den
        and "Includes 3% trade kicker" in den
        and "Starts in 2026/27" in den
    )
    assert "three" in den.lower() and "in incentives" in den
    guaranteed, bonus = amounts(den)[:2]
    assert (guaranteed, bonus) == (103608840, 5443200)
    assert "$31.98MM" in body("hrGordon") and "$103.61MM" in body("hrGordon")
    reports["aaron-gordon"] = dict(
        source="hrPrev24",
        story="hrGordon",
        start=2026,
        years=3,
        option="PO",
        total=guaranteed,
        extra=bonus,
        kicker=3,
    )

    [booker] = [t for t in lines("hrPrevExt") if t.startswith("Devin Booker (")]
    assert (
        "Two years, maximum salary" in booker
        and "second-year player option" in booker
        and "Starts in 2028/29" in booker
    )
    assert "35% of the salary cap in 2028/29, with an 8% raise" in body("hrBooker")
    assert amounts(booker) == [145345200]
    reports["devin-booker"] = dict(
        source="hrPrevExt",
        story="hrBooker",
        start=2028,
        years=2,
        option="PO",
        total=amounts(booker)[0],
    )
    [washington] = [t for t in lines("hrPrevExt") if t.startswith("P.J. Washington (")]
    assert "Four years" in washington and "Starts in 2026/27" in washington
    assert amounts(washington) == [88762440]
    assert all(
        v in body("hrWashington")
        for v in ("$88,762,437", "$19,813,044", "8% annual raises")
    )
    reports["pj-washington"] = dict(
        source="hrPrevExt",
        story="hrWashington",
        start=2026,
        years=4,
        total=amounts(washington)[0],
    )
    assert "35% of that season’s cap, with 8% annual increases" in body("hrShai")
    assert "$73MM" in body("hrBrooks")
    reports["dillon-brooks"]["story"] = "hrBrooks"


OFF = set(
    """moritz-wagner keon-ellis landry-shamet jose-alvarado mohamed-diawara kevin-huerter
coby-white tim-hardawayjr kobe-sanders isaiah-hartenstein austin-reaves walker-kessler collin-sexton
tari-eason isaiah-crawford quinten-post""".split()
)
MONEY = re.compile(r"\$([\d,]+(?:\.\d+)?)(MM|K)?")


def amounts(s):
    return [
        int(Decimal(a.replace(",", "")) * {"": 1, "K": 1000, "MM": 1_000_000}[unit])
        for a, unit in MONEY.findall(s)
    ]


def reported(line):
    lower = line.lower()
    m = re.search(r"\b(one|two|three|four|five)[ -]years?\b", lower)
    length = 1 + "one two three four five".split().index(m[1])
    values = amounts(line)
    y = re.search(r"Starts in (20\d\d)/", line)
    fact = dict(start=int(y[1]) if y else 2026, years=length)
    if "one year, minimum salary." not in lower:
        fact["total"] = values[0]
    if "mutual option" in lower or "player and team options" in lower:
        fact["option"] = "MO"
    elif "team option" in lower:
        fact["option"] = "TO"
    elif "player option" in lower:
        fact["option"] = "PO"
    if "incentives" in lower:
        fact["extra"] = values[1]
    if k := re.search(r"trade kicker \((\d+)%\)", lower):
        fact["kicker"] = int(k[1])
    if length == 1:
        if "fully guaranteed" in lower:
            fact["protected"] = "full"
        elif "non-guaranteed" in lower:
            fact["protected"] = 0
        elif "partially guaranteed" in lower:
            fact["protected"] = values[-1]
    else:
        pattern = r"(first|second|third|fourth)(?: year partially guaranteed \(|-year player option \()(\$[\d,]+)"
        for n, a in re.findall(pattern, lower):
            fact.setdefault("partial", {})[
                str(1 + "first second third fourth".split().index(n))
            ] = amounts(a)[0]
        if "first two years guaranteed" in lower:
            fact["full"] = 2
        if "first three years guaranteed" in lower:
            fact["full"] = 3
        if "first year guaranteed" in lower:
            fact["full"] = 1
        if ". non-guaranteed." in lower:
            fact["full"] = 0
        if "second year non-guaranteed" in lower:
            fact["full"] = 1
        if "third year non-guaranteed" in lower:
            fact["full"] = 2
    return fact


def profile(doc, ref):
    body = text(doc.xpath("//body")[0])
    assert (
        doc.xpath('//link[@rel="canonical"]/@href')[0]
        .rstrip("/")
        .endswith("/" + ref[1])
    )
    dates = [
        datetime.strptime(d, "%B %d, %Y").date().isoformat()
        for d in re.findall(r"Signing Date: (\w+ \d+, \d{4})", body)
    ]
    assert dates and max(dates) <= "2026-12-05"
    rows = []
    # 같은 해의 해지 계약·투웨이·경기 기록은 제외한다.
    for r in ref[4]:
        cells = [
            [text(c) for c in tr.xpath("td")]
            for tr in doc.xpath('//table[starts-with(.,"SeasonOption")]//tr[td]')
            if text(tr[0]).startswith(str(r[0]) + "-")
        ]
        [match] = [
            c
            for c in cells
            if len(c) >= 8 and [amounts(c[i])[0] for i in (3, 4, 5, 6)] == r[1:5]
        ]
        rows.append([r[0], match[1], amounts(match[7])[0]])
    result = dict(
        signed=max(dates), options=[r[1] for r in rows], unlikely=[r[2] for r in rows]
    )
    if ref[1] in TRADE_PAYMENT:
        [payment] = [
            p
            for p in re.findall(r"TRADE KICKER PAYMENT: ([\d\-:|, $]+)", body)
            if "2026-27:" in p
        ]
        charges = {
            int(y): amounts(v)[0]
            for y, v in re.findall(r"(20\d{2})-\d{2}: (\$[\d,]+)", payment)
        }
        result["paid"] = [charges.get(row[0], 0) for row in rows]
        assert result["paid"][0] > 0
    if ref[1] == "dorian-finneysmith":
        dates = re.findall(
            r"Increase from \$0 to \$13,335,000 .*? if player is not waived before (Jun 29, 202[78])",
            body,
        )
        assert len(dates) == 2
        result["vest"] = [
            datetime.strptime(d, "%b %d, %Y").date().isoformat() for d in dates
        ]
    return result


def generate(folder, teams, output=DEST):
    manifest = json.loads((folder / "index.json").read_text())
    source = {}

    @lru_cache(None)
    def doc(key):
        src = manifest[key]
        raw = (folder / src["file"]).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == src["sha256"]
        info = {k: src[k] for k in ("url", "date", "sha256")}
        if "hoopsrumors.com/" in src["url"]:
            info["published"] = re.search(rb'"datePublished":"([^T]+)T', raw)[
                1
            ].decode()
            assert info["published"] <= "2026-12-05"
        source[key] = info
        return html.fromstring(raw)

    @lru_cache(None)
    def lines(key):
        return [text(n) for n in doc(key).xpath('//div[@class="entry-content"]//li')]

    def body(key):
        return text(doc(key).xpath('//div[@class="entry-content"]')[0])

    rows = [amounts(text(n)) for n in doc("hrMin").xpath("//tr") if "$" in text(n)]
    minimum = rows[11:]
    assert (
        len(minimum) == 11
        and [r[:1] for r in minimum] == rows[:11]
        and all(len(r) == 4 for r in minimum)
    )
    assert "only applies to one-year contracts" in body("hrMin")
    maximum = [amounts(text(n)) for n in doc("hrProj").xpath("//tr") if "$" in text(n)][
        :5
    ]
    assert maximum[0] == [44_000_000, 52_800_000, 61_600_000]
    assert all(
        n in body("hrProj") for n in ("Donovan Mitchell", "Shai Gilgeous-Alexander")
    )
    obs = json.loads((HERE / "audit/observations.json").read_text())
    history = json.loads((HERE / "audit/roster-check.json").read_text())["draft"]
    checks = {}
    reports = {}
    # 원자료의 동일 구단명과 실명으로만 매칭한다. 계약 기간으로 선수를 추측하지 않는다.
    for ref in obs["players"]:
        club, slug, who, tw, years = ref
        if tw:
            continue
        if slug in SPOT:
            checks[slug] = profile(doc(slug), ref)
        label = name(who)
        club_key = CLUBS[club]
        results = []
        if slug in OFF:
            results = [
                (club_key, t)
                for t in lines(club_key)
                if len(t) < 390 and name(t.split(":")[0]) == label and "$" in t
            ]
            assert len(results) == 1, (slug, results)
        elif slug == "jaden-bradley":
            results = [
                (club_key, t)
                for t in lines(club_key)
                if t.startswith("2-50: Jaden Bradley Signed")
            ]
        elif history.get(slug, [0])[0] == 2026 and history[slug][1] > 30:
            results = [
                ("hrDraft", t)
                for t in lines("hrDraft")
                if len(t) < 350
                and ": " in t
                and name(t.split(": ")[1].split(",")[0]) == label
                and "$" in t
            ]
            assert len(results) == 1, (slug, results)
        elif len(years) == 1 and years[0][2] > minimum[2][0]:
            results = [
                (club_key, t)
                for t in lines(club_key)
                if len(t) < 270
                and name(t.split(":")[0]) == label
                and "One year, minimum salary." in t
            ]
        else:
            results = [
                ("hrExtensions", t)
                for t in lines("hrExtensions")
                if len(t) < 350
                and name(t.split(" (")[0]) == label
                and "Starts in " in t
            ]
        if not results:
            continue
        [(key, line)] = results
        facts = reported(line)
        facts["source"] = key
        if key == "hrDraft":
            [club_report] = [
                t
                for t in lines(club_key)
                if t.startswith(f"2-{history[slug][1]}: ") and "Signed to" in t
            ]
            assert amounts(club_report)[0] == facts["total"]
            facts["coverage"] = club_key
            if "using second-round pick exception" in club_report:
                facts["method"] = "2R-Exc"
        if slug == "jaden-bradley":
            assert "mid-level" in line and "Signing Method: MLE" in text(
                doc(slug).xpath("//body")[0]
            )
            facts["method"] = "MLE"
        if key == "hrExtensions":
            [story_url] = [
                n
                for n in doc(key).xpath('//div[@class="entry-content"]//li')
                if text(n) == line
            ]
            [link] = [u for u in story_url.xpath(".//a/@href") if u.endswith(".html")]
            assert re.match(
                r"https://www.hoopsrumors.com/2026/(0[1-9]|10|11)/", link
            ), link
        if slug in STORIES:
            tag, proof = STORIES[slug]
            facts["story"] = "story-" + tag
            assert proof in body("story-" + tag), slug
        reports[slug] = facts
    assert (
        SPOT == set(checks) and OFF <= set(reports) and set(STORIES) <= set(reports)
    ), (SPOT - set(checks), OFF - set(reports), set(STORIES) - set(reports))
    earlier_reports(lines, body, reports)
    totals = apron_totals(teams, obs)
    assert BONUS == {k for k, v in checks.items() if any(v["unlikely"])}
    used = {"hrMin", "hrProj", "hrShai", *checks} | {
        v[k]
        for v in reports.values()
        for k in ("story", "source", "coverage")
        if k in v
    }
    facts = dict(
        sources={k: source[k] for k in sorted(used)},
        minimum=minimum,
        maximum=maximum,
        reports=reports,
        profiles=checks,
        bonuses=totals,
    )
    output.write_text(
        json.dumps(facts, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        + "\n"
    )
    print(len(used), "자료", len(reports), "보도 대조", len(checks), "개인 표 대조")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument(
        "--teams", type=Path, help="구단 계약표와 원문 해시가 있는 폴더"
    )
    parser.add_argument(
        "--output", type=Path, default=DEST, help="계약 조항 재추출 결과를 쓸 경로"
    )
    args = parser.parse_args()
    generate(args.folder, args.teams or args.folder, args.output)
