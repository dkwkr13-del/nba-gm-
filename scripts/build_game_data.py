#!/usr/bin/env python3
"""
Parse 2026-27 NBA GM text data files under ㅇㅇ/ into structured JSON
for the web game at app/src/data/leagueData.json.
"""
import json
import pathlib
import re
import hashlib

REPO = pathlib.Path(__file__).resolve().parents[1]
OUT_PATH = REPO / "app/src/data/leagueData.json"

TEAM_META = {
    "BOSTON CELTICS": ("BOS", "#007A33", "#BA9653"),
    "BROOKLYN NETS": ("BKN", "#374151", "#9CA3AF"),
    "NEW YORK KNICKS": ("NYK", "#006BB6", "#F58426"),
    "PHILADELPHIA 76ERS": ("PHI", "#006BB6", "#ED174C"),
    "TORONTO RAPTORS": ("TOR", "#CE1141", "#A1A1AA"),
    "CHICAGO BULLS": ("CHI", "#CE1141", "#111827"),
    "CLEVELAND CAVALIERS": ("CLE", "#860038", "#FDBB30"),
    "DETROIT PISTONS": ("DET", "#C8102E", "#1D42BA"),
    "INDIANA PACERS": ("IND", "#002D62", "#FDBB30"),
    "MILWAUKEE BUCKS": ("MIL", "#00471B", "#EEE1C6"),
    "ATLANTA HAWKS": ("ATL", "#E03A3E", "#C1D32F"),
    "CHARLOTTE HORNETS": ("CHA", "#00788C", "#A1A1AA"),
    "MIAMI HEAT": ("MIA", "#98002E", "#F9A01B"),
    "ORLANDO MAGIC": ("ORL", "#0077C0", "#C4CED4"),
    "WASHINGTON WIZARDS": ("WAS", "#002B5C", "#E31837"),
    "DENVER NUGGETS": ("DEN", "#0E2240", "#FEC524"),
    "MINNESOTA TIMBERWOLVES": ("MIN", "#0C2340", "#78BE20"),
    "OKLAHOMA CITY THUNDER": ("OKC", "#007AC1", "#EF3B24"),
    "PORTLAND TRAIL BLAZERS": ("POR", "#E03A3E", "#9CA3AF"),
    "UTAH JAZZ": ("UTA", "#002B5C", "#F9A01B"),
    "GOLDEN STATE WARRIORS": ("GSW", "#1D428A", "#FFC72C"),
    "LA CLIPPERS": ("LAC", "#C8102E", "#1D428A"),
    "LOS ANGELES LAKERS": ("LAL", "#FDB927", "#552583"),
    "PHOENIX SUNS": ("PHX", "#E56020", "#1D1160"),
    "SACRAMENTO KINGS": ("SAC", "#5A2D81", "#63727A"),
    "DALLAS MAVERICKS": ("DAL", "#00538C", "#B8C4CA"),
    "HOUSTON ROCKETS": ("HOU", "#CE1141", "#C4CED4"),
    "MEMPHIS GRIZZLIES": ("MEM", "#5D76A9", "#12173F"),
    "NEW ORLEANS PELICANS": ("NOP", "#0C2340", "#C8102E"),
    "SAN ANTONIO SPURS": ("SAS", "#64748B", "#E2E8F0"),
}

STAR_OVR_OVERRIDES = {
    "Nikola Jokic": 97, "Nikola Jokić": 97,
    "Shai Gilgeous-Alexander": 97,
    "Luka Doncic": 96, "Luka Dončić": 96,
    "Victor Wembanyama": 96,
    "Giannis Antetokounmpo": 95,
    "Jayson Tatum": 94,
    "Anthony Edwards": 94,
    "Stephen Curry": 92,
    "Kevin Durant": 91,
    "Anthony Davis": 92,
    "Joel Embiid": 91,
    "Cade Cunningham": 91,
    "Jalen Brunson": 91,
    "Donovan Mitchell": 91,
    "Jaylen Brown": 90,
    "Evan Mobley": 90,
    "Paolo Banchero": 90,
    "Tyrese Haliburton": 90,
    "Cooper Flagg": 89,
    "Devin Booker": 90,
    "Alperen Sengun": 89, "Alperen Şengün": 89,
    "Amen Thompson": 88,
    "Chet Holmgren": 89,
    "Jalen Williams": 89,
    "Karl-Anthony Towns": 89,
    "Kawhi Leonard": 88,
    "LeBron James": 87,
    "Kyrie Irving": 88,
    "Trae Young": 88,
    "Ja Morant": 88,
    "LaMelo Ball": 88,
    "Bam Adebayo": 88,
    "Franz Wagner": 88,
    "Scottie Barnes": 88,
    "Pascal Siakam": 87,
    "Tyrese Maxey": 89,
    "Jalen Johnson": 87,
    "Domantas Sabonis": 87,
    "Lauri Markkanen": 87,
    "De'Aaron Fox": 88,
    "Jimmy Butler": 86,
    "Damian Lillard": 85,
    "James Harden": 85,
    "Zion Williamson": 87,
    "Austin Reaves": 86,
    "Jaren Jackson Jr.": 87,
    "Deni Avdija": 86,
    "AJ Dybantsa": 82,
    "Darryn Peterson": 81,
    "Cameron Boozer": 81,
    "Caleb Wilson": 79,
    "Keaton Wagler": 78,
    "Mikel Brown Jr.": 78,
    "Darius Acuff Jr.": 79,
}

def det_jitter(name: str, salt: str, span: int) -> int:
    h = int(hashlib.md5(f"{name}:{salt}".encode()).hexdigest()[:6], 16)
    return (h % (2 * span + 1)) - span

def parse_salary(sal_str: str) -> int:
    nums = re.sub(r"[^0-9]", "", sal_str)
    return int(nums) if nums else 0

def estimate_ovr(name: str, salary: int, age: int, draft: str, is_tw: bool = False) -> int:
    if name in STAR_OVR_OVERRIDES:
        return STAR_OVR_OVERRIDES[name]
    if is_tw:
        return max(66, min(72, 69 + det_jitter(name, "tw", 2)))
    if salary >= 45_000_000:
        base = 88
    elif salary >= 35_000_000:
        base = 85
    elif salary >= 25_000_000:
        base = 83
    elif salary >= 18_000_000:
        base = 80
    elif salary >= 12_000_000:
        base = 78
    elif salary >= 8_000_000:
        base = 76
    elif salary >= 4_500_000:
        base = 74
    elif salary >= 2_500_000:
        base = 72
    else:
        base = 70

    # Young top-10 draft pick boost (rookie scale players are underpaid vs talent)
    m = re.search(r"202[3-6] R1 #(\d+)", draft)
    if m:
        pick = int(m.group(1))
        if pick <= 5:
            base = max(base, 79)
        elif pick <= 14:
            base = max(base, 76)
        else:
            base = max(base, 73)

    if age >= 35:
        base -= 1
    return max(67, min(92, base + det_jitter(name, "ovr", 2)))

def make_ratings(name: str, pos: str, ovr: int, age: int) -> dict:
    p = pos.upper()
    is_guard = "PG" in p or "SG" in p
    is_big = "C" in p or "PF" in p
    off = max(50, min(99, ovr + det_jitter(name, "off", 4)))
    df = max(50, min(99, ovr + (2 if is_big else 0) + det_jitter(name, "def", 5)))
    sht = max(45, min(99, ovr + (3 if is_guard else -2 if "C" == p else 0) + det_jitter(name, "sht", 6)))
    ply = max(45, min(99, ovr + (6 if "PG" in p else -4 if "C" == p else 0) + det_jitter(name, "ply", 5)))
    ath = max(50, min(99, ovr + (3 if age <= 24 else -4 if age >= 33 else 0) + det_jitter(name, "ath", 5)))
    iq = max(55, min(99, ovr + (3 if age >= 29 else -2 if age <= 21 else 0) + det_jitter(name, "iq", 4)))
    return {"off": off, "def": df, "sht": sht, "ply": ply, "ath": ath, "iq": iq}

def parse_coaches_and_gms():
    txt = (REPO / "ㅇㅇ/룰/룰_팀운영.txt").read_text(encoding="utf-8")
    gms = {}
    coaches = {}
    for line in txt.splitlines():
        if line.startswith("| East |") or line.startswith("| West |"):
            cols = [c.strip() for c in line.strip("|").split("|")]
            if len(cols) == 6:
                _, abbr, gm, direction, finance, stance = cols
                gms[abbr] = {
                    "name": gm,
                    "direction": direction,
                    "financeStyle": finance,
                    "tradeStance": stance,
                }
            elif len(cols) == 5:
                _, abbr, coach, archetype, note = cols
                coaches[abbr] = {
                    "name": coach,
                    "archetype": archetype,
                    "note": note,
                    "hotSeat": 55 if "핫시트" in note else 15,
                }
    return gms, coaches

def parse_injuries():
    txt = (REPO / "ㅇㅇ/룰/룰_선수시스템.txt").read_text(encoding="utf-8")
    injuries = {}
    in_sec = False
    for line in txt.splitlines():
        if "2026-27 프리시즌 시작(2026.10.01) 기준 초기 부상" in line:
            in_sec = True
            continue
        if in_sec and line.startswith("---"):
            break
        if in_sec and line.startswith("|") and not line.startswith("| 팀") and not line.startswith("|---"):
            cols = [c.strip() for c in line.strip("|").split("|")]
            if len(cols) >= 5:
                team_abbr, pname, _, injury, status = cols[:5]
                clean_name = re.sub(r"\s*\(TW\)", "", pname).strip()
                out_for_season = "시즌 아웃" in status
                injuries[clean_name.lower()] = {
                    "team": team_abbr,
                    "injury": injury,
                    "status": re.sub(r"\*\*", "", status),
                    "severity": "season" if out_for_season else ("long" if "재활" in status or "결장" in status else "managed"),
                    "gamesOut": 82 if out_for_season else (45 if "2~3월" in status else 30 if "1~2월" in status else 22 if "12월" in status else 15 if "미정" in status else 6 if "막바지" in status else 0),
                }
    return injuries

def parse_roster_file(rel_path: str, gms: dict, coaches: dict, injuries: dict):
    text = (REPO / rel_path).read_text(encoding="utf-8").replace("\r\n", "\n")
    parts = re.split(r"^={70}\n(\[[^\]]+\].*)\n={70}\n", text, flags=re.MULTILINE)
    teams = []
    for i in range(1, len(parts), 2):
        header = parts[i]
        body = parts[i + 1]
        m = re.match(r"\[([^\]]+)\]\s*\|\s*([^|]+)\|\s*(\w+)", header)
        tname = m.group(1).strip()
        division = m.group(2).strip()
        conf = m.group(3).strip()
        abbr, primary, secondary = TEAM_META[tname]

        payroll_line = ""
        dead_cap_line = "없음"
        note_line = ""
        tw_line = ""
        players = []
        picks_1r = {}
        picks_2r = {}
        pick_round = None

        for line in body.splitlines():
            if line.startswith("Payroll:"):
                payroll_line = line
            elif line.startswith("Dead Cap:"):
                dead_cap_line = line.split("Dead Cap:", 1)[1].strip()
            elif line.startswith("Note:"):
                note_line = line.split("Note:", 1)[1].strip()
            elif line.startswith("Two-Way:"):
                tw_line = line.split("Two-Way:", 1)[1].strip()
            elif line.strip() == "[1st Round]":
                pick_round = "1R"
            elif line.strip() == "[2nd Round]":
                pick_round = "2R"
            elif pick_round and line.strip().startswith("- 20"):
                pm = re.match(r"-\s*(\d{4}):\s*(.*)", line.strip())
                if pm:
                    yr, desc = int(pm.group(1)), pm.group(2).strip()
                    if pick_round == "1R":
                        picks_1r[str(yr)] = desc
                    else:
                        picks_2r[str(yr)] = desc
            elif "|" in line and len(line.split("|")) == 6 and not line.startswith(("Name", "---")):
                cols = [c.strip() for c in line.split("|")]
                pname, pos, age_s, sal_s, contract, draft = cols
                age = int(age_s) if age_s.isdigit() else 24
                sal = parse_salary(sal_s)
                ovr = estimate_ovr(pname, sal, age, draft, is_tw=False)
                inj = injuries.get(pname.lower())
                players.append({
                    "id": f"{abbr.lower()}-{re.sub(r'[^a-z0-9]+', '-', pname.lower()).strip('-')}",
                    "name": pname,
                    "pos": pos,
                    "age": age,
                    "salary": sal,
                    "contract": contract,
                    "draft": draft,
                    "isTwoWay": False,
                    "isExpiring": "exp" in contract.lower(),
                    "ovr": ovr,
                    "ratings": make_ratings(pname, pos, ovr, age),
                    "injury": inj,
                })

        # Parse Two-Way players
        if tw_line and tw_line != "없음":
            for mtw in re.finditer(r"([A-Za-zÀ-ÿ0-9.'\- ]+?)\s*\(([^,]+),\s*(\d+),\s*TW\)", tw_line):
                pname = mtw.group(1).strip().lstrip(",").strip()
                pos = mtw.group(2).strip()
                age = int(mtw.group(3))
                ovr = estimate_ovr(pname, 678882, age, "Two-Way", is_tw=True)
                inj = injuries.get(pname.lower())
                players.append({
                    "id": f"{abbr.lower()}-tw-{re.sub(r'[^a-z0-9]+', '-', pname.lower()).strip('-')}",
                    "name": pname,
                    "pos": pos,
                    "age": age,
                    "salary": 678882,
                    "contract": "Two-Way (2026-27)",
                    "draft": "Two-Way",
                    "isTwoWay": True,
                    "isExpiring": True,
                    "ovr": ovr,
                    "ratings": make_ratings(pname, pos, ovr, age),
                    "injury": inj,
                })

        # Extract status & dead cap numeric
        status_m = re.search(r"Status:\s*(.*)", payroll_line)
        status_str = status_m.group(1).strip() if status_m else ""
        # The payroll tier before the separator can differ from the hard cap.
        hard_cap = re.search(r"(?:^|\|)\s*Hard Capped:\s*(1st|2nd)\s+Apron", status_str, re.I)
        dead_cap_val = 0
        for dm in re.finditer(r"\$(\d+(?:\.\d+)?)M", dead_cap_line):
            dead_cap_val += int(float(dm.group(1)) * 1_000_000)

        std_payroll = sum(p["salary"] for p in players if not p["isTwoWay"])
        total_payroll = std_payroll + dead_cap_val

        # Team OVR (weighted top 8 standard players)
        std_sorted = sorted([p for p in players if not p["isTwoWay"]], key=lambda x: x["ovr"], reverse=True)
        top8 = std_sorted[:8]
        team_ovr = round(sum(p["ovr"] for p in top8) / max(1, len(top8)))

        teams.append({
            "id": abbr,
            "name": tname,
            "abbr": abbr,
            "conference": conf,
            "division": division,
            "colors": {"primary": primary, "secondary": secondary},
            "payroll": total_payroll,
            "deadCap": dead_cap_val,
            "deadCapNote": dead_cap_line,
            "statusNote": status_str,
            "hardCap": hard_cap[1].lower() if hard_cap else None,
            "note": note_line,
            "teamOvr": team_ovr,
            "gm": gms.get(abbr, {"name": "TBD", "direction": "Balanced", "financeStyle": "Balanced", "tradeStance": "유동적"}),
            "coach": coaches.get(abbr, {"name": "TBD", "archetype": "System Coach", "note": "", "hotSeat": 15}),
            "players": players,
            "picks": {"firstRound": picks_1r, "secondRound": picks_2r},
        })
    return teams

def parse_free_agents():
    text = (REPO / "ㅇㅇ/로스터/로스터_FA풀.txt").read_text(encoding="utf-8")
    fas = []
    for line in text.splitlines():
        if "|" in line and len(line.split("|")) == 6 and not line.startswith(("Name", "---", "#")):
            cols = [c.strip() for c in line.split("|")]
            name, pos, age_s, deal, draft, note = cols
            age = int(age_s) if age_s.isdigit() else 26
            sal_est = 6_064_000 if "MLE" in deal else (5_477_000 if "BAE" in deal else 2_449_421)
            ovr = estimate_ovr(name, sal_est, age, draft, is_tw=False)
            # Keep unsigned FAs realistic (70~78)
            ovr = max(69, min(78, ovr))
            fas.append({
                "id": f"fa-{re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')}",
                "name": name,
                "pos": pos,
                "age": age,
                "expectedDeal": deal,
                "askingSalary": 5_477_000 if "BAE" in deal else (6_064_000 if "MLE" in deal else 2_449_421),
                "draft": draft,
                "note": note,
                "ovr": ovr,
                "ratings": make_ratings(name, pos, ovr, age),
            })
    return fas

def parse_draft_2027():
    text = (REPO / "ㅇㅇ/드래프트/드래프트_2027.txt").read_text(encoding="utf-8").replace("\r\n", "\n")
    prospects = []
    # Pattern: #P1 TYRAN STOKES | SF/PF | 201cm / 111kg / ...
    blocks = re.split(r"(?=^#P\d+\s+)", text, flags=re.MULTILINE)
    for b in blocks:
        m = re.match(r"^#P(\d+)\s+([^|\n]+)\|([^|\n]+)\|([^\n]*)", b.strip())
        if not m:
            continue
        rank = int(m.group(1))
        name = m.group(2).strip().title()
        # Preserve Roman numerals / Jr.
        name = re.sub(r"\bIii\b", "III", name)
        name = re.sub(r"\bIi\b", "II", name)
        name = re.sub(r"\bJr\.?(?!\w)", "Jr.", name)
        pos = m.group(3).strip()
        meas = m.group(4).strip()

        origin_m = re.search(r"출신:\s*([^|\n]+)", b)
        age_m = re.search(r"나이:\s*(\d+)", b)
        arch_m = re.search(r"아키타입:\s*([^\n]+)", b)
        pot_m = re.search(r"잠재력:\s*([^\n]+)", b)
        summary_m = re.search(r"(?:총평|특성):\s*([^\n]+)", b)

        age = int(age_m.group(1)) if age_m else 19
        # 기존 2027년 데이터는 Jr. 표기 정리 전의 문자열을 시드로 썼다.
        # 표시 이름을 고쳐도 기존 후보의 능력치와 잠재력은 유지한다.
        rating_seed = name + "." if name.endswith(" Jr.") else name
        ovr = max(71, min(83, round(83 - (rank - 1) * 0.42 + det_jitter(rating_seed, "d27", 1))))
        pot = max(ovr + 3, min(96, round(95 - (rank - 1) * 0.45 + det_jitter(rating_seed, "p27", 2))))
        prospects.append({
            "id": f"d27-{rank}-{re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')}",
            "rank": rank,
            "name": name,
            "pos": pos,
            "age": age,
            "measurements": meas,
            "origin": origin_m.group(1).strip() if origin_m else "NCAA / Overseas",
            "archetype": arch_m.group(1).strip() if arch_m else "All-Around Prospect",
            "potentialLabel": pot_m.group(1).strip() if pot_m else "Ceiling A / Floor C+",
            "summary": summary_m.group(1).strip() if summary_m else "2027 NBA 드래프트 유망주",
            "ovr": ovr,
            "potential": pot,
            "ratings": make_ratings(rating_seed, pos, ovr, age),
        })
    prospects.sort(key=lambda x: x["rank"])
    for idx, p in enumerate(prospects, start=1):
        p["rank"] = idx
    return prospects

def main():
    gms, coaches = parse_coaches_and_gms()
    injuries = parse_injuries()
    east = parse_roster_file("ㅇㅇ/로스터/로스터_동부.txt", gms, coaches, injuries)
    west = parse_roster_file("ㅇㅇ/로스터/로스터_서부.txt", gms, coaches, injuries)
    all_teams = east + west
    fas = parse_free_agents()
    draft2027 = parse_draft_2027()

    data = {
        "meta": {
            "season": "2026-27",
            "startDate": "2026-10-01",
            "startPhase": "프리시즌",
            "generatedFrom": "ㅇㅇ/로스터 & ㅇㅇ/룰 (2026-27 Official)",
        },
        "cba": {
            "salaryFloor": 148_465_000,
            "salaryCap": 164_961_000,
            "luxuryTax": 200_428_000,
            "firstApron": 209_015_000,
            "secondApron": 221_686_000,
            "nonTaxMle": 15_044_000,
            "taxMle": 6_064_000,
            "roomMle": 9_366_000,
            "bae": 5_477_000,
            "twoWaySalary": 678_882,
            "vetMinCapHit": 2_449_421,
            "tradeCashLimit": 8_495_000,
        },
        "teams": all_teams,
        "freeAgents": fas,
        "draft2027": draft2027,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    total_players = sum(len(t["players"]) for t in all_teams)
    injured_cnt = sum(1 for t in all_teams for p in t["players"] if p["injury"])
    print(f"Generated {OUT_PATH}: {len(all_teams)} teams, {total_players} players ({injured_cnt} injured), {len(fas)} FAs, {len(draft2027)} 2027 prospects")

if __name__ == "__main__":
    main()
