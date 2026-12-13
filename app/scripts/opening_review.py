"""시작 명단 예외와 잔여 보장액을 선수 계약과 별도로 만든다."""

from collections import Counter
from decimal import Decimal
import re
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CUTOFF = "2026-12-05"
ADD = {
    "quenton-jackson": ("IND", "PG/SG", "2022 미지명"),
    "dylan-cardwell": ("SAC", "C/PF", "2025 미지명"),
    "tristan-vukcevic": ("WAS", "C/PF", "2023 R2 #42"),
}


def original_amounts(note):
    # 통합 텍스트에는 M, K, 달러 단위가 섞여 있다.
    pairs = re.findall(r"([^,]+?)\s*\(\$([\d.,]+)([MK]?)\)", note)
    assert len(pairs) == note.count("$")
    return {
        name.strip(): int(
            Decimal(value.replace(",", "")) * {"M": 1000000, "K": 1000, "": 1}[unit]
        )
        for name, value, unit in pairs
    }


def build(data, observed):
    seed = runpy.run_path(str(ROOT / "scripts" / "build_game_data.py"))
    teams = {team["id"]: team for team in data["teams"]}
    profiles = observed["profiles"]
    original = {club: original_amounts(t["deadCapNote"]) for club, t in teams.items()}
    removed = []
    batum = profiles["nicolas-batum"]
    if batum["declined"] <= CUTOFF and batum["retired"]:
        removed.append("lac-nicolas-batum")
    extra = {}
    for slug, (club, position, draft) in ADD.items():
        who = profiles[slug]
        assert who["signed"] <= CUTOFF and who["team"] == club
        group, _, name, tw, years = next(r for r in observed["players"] if r[1] == slug)
        assert group == club and not tw
        age = who["age"]
        salary = years[0][1]
        ovr = seed["estimate_ovr"](name, salary, age, draft)
        ratings = seed["make_ratings"](name, position, ovr, age)
        p = dict(
            id=club.lower() + "-" + slug,
            name=name,
            pos=position,
            age=age,
            draft=draft,
            salary=salary,
            contract=f"2026-{26 + len(years)}",
            isTwoWay=False,
            isExpiring=False,
            ovr=ovr,
            ratings=ratings,
            injury=None,
        )
        extra[club] = p
        # 읽은 통합 원본은 디스크에 쓰지 않는다.
        teams[club]["players"].append(p)
    charges = {}
    for item in observed["charges"]:
        team = item["team"]
        values = item["amounts"]
        held = item["date"] > CUTOFF
        if held:
            # 12월 7일 자료만으로 5일 시점의 선수 명단이나 비용을 복원할 수 없다.
            assert (item["name"], team) == ("Mason Plumlee", "SAC")
            values = [original[team][item["name"]]]
        assert values and all(v > 0 for v in values)
        uid = "/".join(["prior", team, item["source"], item["date"]])
        row = dict(
            id=uid,
            playerId=uid,
            name=item["name"],
            start=2026,
            amounts=values,
            reason="통합 명단 추정"
            if held
            else "기존 바이아웃"
            if item["reason"] == "BUYOUT"
            else "기존 방출",
            stretched=item["duration"] > 1,
        )
        charges.setdefault(team, []).append(row)
    counts = Counter(
        len([p for p in t["players"] if p["id"] not in removed and not p["isTwoWay"]])
        for t in teams.values()
    )
    assert set(counts) <= {14, 15}, counts
    assert sum(len(rows) for rows in charges.values()) == 37
    return dict(add=extra, remove=removed, charges=charges), original


def confirmed_cap(p, ref, old, observed):
    slug = ref[1]
    portions = {"bam-adebayo": 30, "paolo-banchero": 25}
    if slug not in portions and slug != "jonathan-isaac":
        return
    profile = observed["profiles"][slug]
    assert profile["signed"] <= CUTOFF and profile["team"] == ref[0]
    rows = ref[4]
    first = rows[0][1]
    if slug in portions:
        # 확정 캡 비율, 개인 계약표, 구단 계약표 및 연도별 정액 인상이 모두 맞을 때만 수정한다.
        assert first * 100 == observed["cba"]["salaryCap"] * portions[slug]
        assert len(rows) == len(old["rows"])
        for i, r in enumerate(rows):
            assert r[1] == r[2] == r[3] and r[1] * 100 == first * (100 + 8 * i)
        note = "max"
    else:
        [charge] = [
            q
            for q in observed["charges"]
            if q["source"] == profile["source"] and q["team"] == ref[0]
        ]
        assert len(rows) == 1 and charge["date"] < profile["signed"]
        assert p["salary"] == first + charge["amounts"][0]
        old.update(signed=2026, years=profile["years"])
        note = "separate"
    old.update(
        openingCap=first,
        rows=[
            [
                r[1],
                min(r[1], r[3]),
                "PO" if len(r) > 5 and r[5] == "player" else "none",
                None,
            ]
            for r in rows
        ],
    )
    return note
