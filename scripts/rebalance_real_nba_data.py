#!/usr/bin/env python3
"""
Phase 19 Real 5-Season NBA Data Rebalancing & 2K 30-Attribute / 18-Tendency / 36-Badge Pipeline.

Data sources:
- Real Basketball-Reference 5-season datasets (2022-23, 2023-24, 2024-25, 2025-26, 2026-27 through Dec 17, 2026):
  Per-Game, Advanced (PER/TS%/3PAr/FTr/ORB%/DRB%/AST%/STL%/BLK%/TOV%/USG%/OBPM/DBPM/BPM),
  Shooting-Zone splits (0-3/3-10/10-16/16-3P/3P, FG% by distance, %Ast'd, Dunks%, Corner 3s),
  and 2025/2026 Rookies + NCAA/International scouting reports for low-sample rookies.
- Real NBA medical injury history map for hidden durability (ABSOLUTE RULE: DNP-CD / Two-Way / bench
  low GP NEVER lowers durability; only actual documented medical injury histories lower durability).
- Position/Role-Weighted 30 Sub-Rating Base OVR + 6-Category 36-Badge 4-Tier OVR Bonus (0..+8).
"""

import hashlib
import json
import math
import pathlib
import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

REPO = pathlib.Path("/home/antigravity/dkwkr13-del/nba-gm-")
LEAGUE_DATA_PATH = REPO / "app/src/data/leagueData.json"


def norm_name(name: str) -> str:
    nfkd = unicodedata.normalize("NFKD", name)
    ascii_s = "".join(c for c in nfkd if not unicodedata.combining(c))
    s = ascii_s.lower().replace(".", "").replace("'", "").replace("-", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def clamp(v: float, lo: int, hi: int) -> int:
    return max(lo, min(hi, int(math.floor(v + 0.5))))


def det_hash(name: str, salt: str) -> float:
    """Deterministic float in [-1.0, 1.0]."""
    h = int(hashlib.md5(f"{norm_name(name)}:{salt}".encode()).hexdigest()[:8], 16)
    return (h / 0xFFFFFFFF) * 2.0 - 1.0


# ---------------------------------------------------------------------------
# 1. REAL MEDICAL INJURY HISTORY -> HIDDEN DURABILITY MAP
#    ABSOLUTE RULE: DNP-CD / Two-Way / bench low GP NEVER penalizes durability!
#    Only verified medical injury histories (ACL/Achilles/knee/ankle/back/foot)
#    lower durability; verified ironmen get 88..98; uninjured bench/rookies get 78..85.
# ---------------------------------------------------------------------------
DURABILITY_MAP: Dict[str, Tuple[int, str]] = {
    # Chronically injured / major surgery history (38..68)
    "joel embiid": (40, "knee"),
    "zion williamson": (42, "hamstring"),
    "lonzo ball": (42, "knee"),
    "kawhi leonard": (44, "knee"),
    "jonathan isaac": (44, "knee"),
    "robert williams iii": (45, "knee"),
    "robert williams": (45, "knee"),
    "ben simmons": (46, "back"),
    "mitchell robinson": (50, "ankle"),
    "kristaps porzingis": (52, "knee"),
    "mark williams": (52, "back"),
    "lamelo ball": (54, "ankle"),
    "jarred vanderbilt": (54, "foot"),
    "malcolm brogdon": (54, "hamstring"),
    "paul george": (55, "knee"),
    "anthony davis": (56, "knee"),
    "khris middleton": (56, "ankle"),
    "bradley beal": (56, "hamstring"),
    "kyrie irving": (56, "knee"),
    "deanthony melton": (56, "knee"),
    "brandon clarke": (56, "achilles"),
    "brandon ingram": (58, "ankle"),
    "ja morant": (58, "shoulder"),
    "dejounte murray": (58, "achilles"),
    "damian lillard": (58, "achilles"),
    "steven adams": (58, "knee"),
    "gabe vincent": (58, "knee"),
    "isaiah jackson": (58, "achilles"),
    "jalen suggs": (60, "knee"),
    "dereck lively ii": (60, "ankle"),
    "taylor hendricks": (60, "ankle"),
    "zach collins": (60, "shoulder"),
    "tyrese haliburton": (62, "achilles"),
    "chet holmgren": (62, "hip"),
    "zach edey": (62, "ankle"),
    "nikola topic": (62, "knee"),
    "grant williams": (62, "knee"),
    "moritz wagner": (62, "knee"),
    "fred vanvleet": (64, "knee"),
    "jaden ivey": (64, "ankle"),
    "max strus": (64, "ankle"),
    "brandon miller": (64, "wrist"),
    "shaedon sharpe": (64, "shoulder"),
    "lauri markkanen": (64, "back"),
    "matisse thybulle": (64, "knee"),
    "jayson tatum": (66, "achilles"),
    "jimmy butler": (66, "knee"),
    "devin vassell": (66, "foot"),
    "darius garland": (66, "toe"),
    "anfernee simons": (68, "knee"),
    "scoot henderson": (68, "hamstring"),
    "tyler herro": (68, "ankle"),
    "jaren jackson jr": (68, "hamstring"),
    "caleb martin": (68, "hip"),
    "cameron johnson": (68, "knee"),
    "dariq whitehead": (58, "foot"),
    "victor wembanyama": (70, "shoulder"),
    "aaron gordon": (70, "calf"),
    "klay thompson": (70, "knee"),
    "franz wagner": (72, "oblique"),
    "paolo banchero": (72, "oblique"),
    "stephen curry": (72, "ankle"),
    "luka doncic": (72, "calf"),
    "lebron james": (74, "ankle"),
    "kevin durant": (74, "calf"),
    "og anunoby": (74, "hamstring"),
    "james harden": (76, "hamstring"),
    "chris paul": (70, "hamstring"),
    "al horford": (74, "knee"),
    "mike conley": (74, "calf"),
    "draymond green": (76, "back"),
    "jrue holiday": (75, "shoulder"),
    "marcus smart": (66, "finger"),
    "gary harris": (64, "hamstring"),
    "maxi kleber": (62, "foot"),
    "kevin love": (72, "back"),
    "saddiq bey": (76, "knee"),
    # Verified Ironmen (88..98)
    "mikal bridges": (98, "none"),
    "harrison barnes": (95, "none"),
    "buddy hield": (94, "none"),
    "nikola jokic": (93, "none"),
    "toumani camara": (93, "none"),
    "nickeil alexander walker": (93, "none"),
    "julian champagnie": (93, "none"),
    "anthony edwards": (92, "none"),
    "jalen green": (92, "none"),
    "payton pritchard": (92, "none"),
    "shai gilgeous alexander": (91, "none"),
    "jarrett allen": (91, "none"),
    "derrick white": (91, "none"),
    "josh hart": (91, "none"),
    "donte divincenzo": (91, "none"),
    "demar derozan": (91, "none"),
    "rudy gobert": (91, "none"),
    "dyson daniels": (91, "none"),
    "cason wallace": (91, "none"),
    "domantas sabonis": (90, "none"),
    "bam adebayo": (90, "none"),
    "keldon johnson": (90, "none"),
    "amen Thompson": (90, "none"),
    "amen thompson": (90, "none"),
    "kon knueppel": (90, "none"),
    "ivica zubac": (90, "none"),
    "pascal siakam": (90, "none"),
    "naz reid": (90, "none"),
    "jaden mcdaniels": (90, "none"),
    "sam hauser": (90, "none"),
    "jalen brunson": (89, "none"),
    "desmond bane": (89, "none"),
    "jalen duren": (89, "none"),
    "jabari smith jr": (89, "none"),
    "christian braun": (89, "none"),
    "karl anthony towns": (88, "none"),
    "cooper flagg": (88, "none"),
    "alperen sengun": (88, "none"),
    "donovan clingan": (88, "none"),
    "scottie barnes": (88, "none"),
    "evan mobley": (88, "none"),
    "austin reaves": (88, "none"),
    "ayo dosunmu": (88, "none"),
    "miles bridges": (88, "none"),
    "tyrese maxey": (87, "none"),
    "julius randle": (87, "none"),
    "deni avdija": (87, "none"),
    "donovan mitchell": (86, "none"),
    "jaylen brown": (86, "none"),
    "ausar thompson": (86, "none"),
    "keyonte george": (86, "none"),
    "cade cunningham": (85, "none"),
    "devin booker": (85, "none"),
    "brook lopez": (86, "none"),
    "nikola vucevic": (86, "none"),
    "tobias harris": (85, "none"),
    "jeremiah fears": (88, "none"),
    "vj edgecombe": (88, "none"),
    "matas buzelis": (88, "none"),
    "brandin podziemski": (88, "none"),
    "stephon castle": (87, "none"),
    "derik queen": (88, "none"),
    "cedric coward": (86, "none"),
    "jaylen wells": (89, "none"),
    "reed sheppard": (89, "none"),
    "bub carrington": (90, "none"),
    "ron holland": (89, "none"),
    "ryan kalkbrenner": (87, "none"),
    "kel el ware": (87, "none"),
    "kelel ware": (87, "none"),
}

# ---------------------------------------------------------------------------
# 2. REAL 5-SEASON TIME-WEIGHTED NBA PROFILES (2022-23..2026-27 + NCAA/Intl Rookies)
#    Each entry encodes real BBR time-weighted production & shooting-zone/defense profile:
#    Fields (all optional overrides on top of smart statistical generator):
#      tier: target basketball impact score (derived from 5-yr weighted PER/BPM/WS/48/PPG/role)
#      ppg, rpg, apg, spg, bpg, tp3 (3P%), ft (FT%), tpar (3PAr), ftr (FTr),
#      ast_pct, usg, orb_pct, drb_pct, stl_pct, blk_pct, obpm, dbpm,
#      rim_pct (0-3 freq), rim_fg, mid_pct (10-3P freq), mid_fg, dunk (dunk %FGA),
#      ast3 (%3P ast'd -> low = pullup/stepback, high = catch&shoot),
#      spd, agi, vert, strg (physical overrides for scouting realism),
#      post (post control override), pot (hidden potential ceiling for youth),
#      we (hidden work ethic 50..99), clu (hidden clutch 45..99),
#      style: archetype hints ('shooter','slasher','playmaker','anchor','3nd','point_big','two_way','post','iso','energy_big','combo')
# ---------------------------------------------------------------------------
REAL_PROFILES: Dict[str, Dict[str, Any]] = {
    # === TIER 1: GENERATIONAL MVP SUPERSTARS (94..97) ===
    "nikola jokic": dict(
        ppg=27.6, rpg=12.4, apg=10.0, spg=1.5, bpg=0.7, tp3=0.382, ft=0.835, tpar=0.24, ftr=0.37,
        ast_pct=46.5, usg=29.6, orb_pct=9.2, drb_pct=29.5, stl_pct=2.1, blk_pct=1.9, obpm=9.5, dbpm=3.7,
        rim_pct=0.20, rim_fg=0.75, mid_pct=0.17, mid_fg=0.55, dunk=0.018, ast3=0.84,
        spd=63, agi=62, vert=59, strg=95, post=99, pdef=67, idef=82, hdiq=90, pot=97, we=94, clu=96, style="point_big"
    ),
    "victor wembanyama": dict(
        ppg=28.0, rpg=11.9, apg=3.3, spg=1.2, bpg=3.5, tp3=0.346, ft=0.818, tpar=0.33, ftr=0.35,
        ast_pct=19.0, usg=34.0, orb_pct=7.9, drb_pct=32.8, stl_pct=1.9, blk_pct=10.1, obpm=7.8, dbpm=4.3,
        rim_pct=0.34, rim_fg=0.77, mid_pct=0.21, mid_fg=0.43, dunk=0.195, ast3=0.87,
        spd=80, agi=82, vert=89, strg=79, post=86, pdef=86, idef=99, hdiq=96, pot=99, we=97, clu=91, style="anchor"
    ),
    "shai gilgeous alexander": dict(
        ppg=31.6, rpg=4.5, apg=6.2, spg=1.4, bpg=0.9, tp3=0.376, ft=0.875, tpar=0.24, ftr=0.42,
        ast_pct=32.0, usg=34.5, orb_pct=2.3, drb_pct=12.0, stl_pct=2.1, blk_pct=2.5, obpm=8.3, dbpm=2.3,
        rim_pct=0.21, rim_fg=0.74, mid_pct=0.39, mid_fg=0.53, dunk=0.016, ast3=0.28,
        spd=89, agi=93, vert=83, strg=80, post=80, pdef=91, idef=72, hdiq=91, pot=97, we=96, clu=97, style="iso"
    ),
    "luka doncic": dict(
        ppg=33.0, rpg=7.7, apg=8.2, spg=1.7, bpg=0.5, tp3=0.365, ft=0.802, tpar=0.49, ftr=0.41,
        ast_pct=40.5, usg=38.0, orb_pct=2.0, drb_pct=21.8, stl_pct=2.2, blk_pct=1.4, obpm=7.7, dbpm=1.1,
        rim_pct=0.08, rim_fg=0.81, mid_pct=0.25, mid_fg=0.50, dunk=0.002, ast3=0.36,
        spd=76, agi=75, vert=71, strg=89, post=92, pdef=68, idef=72, hdiq=79, pot=97, we=83, clu=95, style="playmaker"
    ),
    "giannis antetokounmpo": dict(
        ppg=28.5, rpg=11.6, apg=5.7, spg=1.0, bpg=1.0, tp3=0.265, ft=0.628, tpar=0.08, ftr=0.55,
        ast_pct=35.0, usg=34.5, orb_pct=9.8, drb_pct=29.5, stl_pct=1.4, blk_pct=2.9, obpm=6.9, dbpm=2.1,
        rim_pct=0.55, rim_fg=0.78, mid_pct=0.16, mid_fg=0.35, dunk=0.220, ast3=0.85,
        spd=88, agi=86, vert=94, strg=97, post=88, pdef=84, idef=92, hdiq=92, pot=95, we=96, clu=91, style="slasher"
    ),
    "anthony edwards": dict(
        ppg=28.8, rpg=5.2, apg=4.1, spg=1.4, bpg=0.7, tp3=0.397, ft=0.812, tpar=0.44, ftr=0.33,
        ast_pct=19.8, usg=31.8, orb_pct=2.1, drb_pct=14.1, stl_pct=1.8, blk_pct=1.8, obpm=4.7, dbpm=0.1,
        rim_pct=0.19, rim_fg=0.75, mid_pct=0.25, mid_fg=0.45, dunk=0.055, ast3=0.56,
        spd=94, agi=93, vert=97, strg=87, post=70, pdef=87, idef=74, hdiq=82, pot=96, we=92, clu=92, style="slasher"
    ),
    "jayson tatum": dict(
        ppg=26.6, rpg=8.2, apg=6.0, spg=1.1, bpg=0.5, tp3=0.345, ft=0.824, tpar=0.44, ftr=0.35,
        ast_pct=29.0, usg=31.8, orb_pct=2.5, drb_pct=21.2, stl_pct=1.5, blk_pct=1.5, obpm=4.8, dbpm=0.9,
        rim_pct=0.20, rim_fg=0.70, mid_pct=0.25, mid_fg=0.42, dunk=0.032, ast3=0.57,
        spd=83, agi=84, vert=83, strg=85, post=82, pdef=85, idef=82, hdiq=89, pot=94, we=92, clu=90, style="two_way"
    ),
    # === TIER 2: ALL-NBA STARS (89..93) ===
    "cade cunningham": dict(
        ppg=24.6, rpg=5.6, apg=9.2, spg=1.2, bpg=0.8, tp3=0.340, ft=0.828, tpar=0.31, ftr=0.30,
        ast_pct=43.0, usg=31.5, orb_pct=2.6, drb_pct=15.5, stl_pct=1.7, blk_pct=2.2, obpm=4.5, dbpm=1.0,
        rim_pct=0.18, rim_fg=0.67, mid_pct=0.24, mid_fg=0.47, dunk=0.048, ast3=0.52,
        spd=83, agi=84, vert=82, strg=83, post=80, pdef=83, idef=76, hdiq=86, pot=94, we=92, clu=89, style="playmaker"
    ),
    "anthony davis": dict(
        ppg=24.2, rpg=11.4, apg=2.9, spg=1.2, bpg=1.9, tp3=0.290, ft=0.790, tpar=0.12, ftr=0.39,
        ast_pct=16.0, usg=29.0, orb_pct=9.6, drb_pct=27.2, stl_pct=1.6, blk_pct=5.2, obpm=4.0, dbpm=1.2,
        rim_pct=0.32, rim_fg=0.80, mid_pct=0.30, mid_fg=0.42, dunk=0.110, ast3=0.92,
        spd=75, agi=77, vert=83, strg=91, post=89, pdef=80, idef=96, hdiq=94, pot=91, we=86, clu=87, style="anchor"
    ),
    "cooper flagg": dict(
        ppg=23.2, rpg=6.7, apg=5.8, spg=1.6, bpg=0.9, tp3=0.300, ft=0.850, tpar=0.24, ftr=0.37,
        ast_pct=28.0, usg=28.5, orb_pct=4.1, drb_pct=16.8, stl_pct=2.4, blk_pct=2.5, obpm=3.5, dbpm=1.3,
        rim_pct=0.22, rim_fg=0.77, mid_pct=0.26, mid_fg=0.42, dunk=0.080, ast3=0.75,
        spd=86, agi=88, vert=89, strg=84, post=79, pdef=88, idef=86, hdiq=92, pot=97, we=96, clu=89, style="two_way"
    ),
    "stephen curry": dict(
        ppg=26.6, rpg=3.9, apg=4.9, spg=1.0, bpg=0.3, tp3=0.415, ft=0.935, tpar=0.61, ftr=0.26,
        ast_pct=27.5, usg=31.2, orb_pct=1.5, drb_pct=12.4, stl_pct=1.5, blk_pct=1.0, obpm=6.4, dbpm=-0.8,
        rim_pct=0.11, rim_fg=0.71, mid_pct=0.14, mid_fg=0.52, dunk=0.001, ast3=0.71,
        spd=82, agi=84, vert=68, strg=72, post=62, pdef=73, idef=50, hdiq=84, pot=92, we=97, clu=97, style="shooter"
    ),
    "kevin durant": dict(
        ppg=24.8, rpg=5.5, apg=4.4, spg=0.7, bpg=0.9, tp3=0.414, ft=0.868, tpar=0.32, ftr=0.36,
        ast_pct=19.8, usg=27.2, orb_pct=1.3, drb_pct=16.0, stl_pct=1.0, blk_pct=2.6, obpm=4.0, dbpm=0.0,
        rim_pct=0.08, rim_fg=0.85, mid_pct=0.46, mid_fg=0.53, dunk=0.055, ast3=0.78,
        spd=75, agi=76, vert=75, strg=79, post=90, pdef=78, idef=81, hdiq=86, pot=90, we=95, clu=94, style="shooter"
    ),
    "donovan mitchell": dict(
        ppg=26.2, rpg=4.5, apg=5.4, spg=1.5, bpg=0.3, tp3=0.362, ft=0.835, tpar=0.43, ftr=0.29,
        ast_pct=26.5, usg=31.2, orb_pct=2.4, drb_pct=12.6, stl_pct=2.2, blk_pct=0.9, obpm=4.4, dbpm=-0.1,
        rim_pct=0.21, rim_fg=0.67, mid_pct=0.18, mid_fg=0.49, dunk=0.016, ast3=0.62,
        spd=89, agi=90, vert=90, strg=81, post=64, pdef=81, idef=62, hdiq=82, pot=91, we=91, clu=91, style="slasher"
    ),
    "jalen brunson": dict(
        ppg=25.9, rpg=3.1, apg=6.8, spg=0.8, bpg=0.2, tp3=0.370, ft=0.830, tpar=0.34, ftr=0.31,
        ast_pct=31.8, usg=30.8, orb_pct=1.5, drb_pct=8.5, stl_pct=1.2, blk_pct=0.5, obpm=4.3, dbpm=-1.0,
        rim_pct=0.12, rim_fg=0.64, mid_pct=0.31, mid_fg=0.48, dunk=0.000, ast3=0.59,
        spd=82, agi=87, vert=70, strg=81, post=84, pdef=71, idef=55, hdiq=84, pot=90, we=96, clu=96, style="playmaker"
    ),
    "tyrese maxey": dict(
        ppg=26.4, rpg=3.7, apg=6.1, spg=1.6, bpg=0.6, tp3=0.350, ft=0.888, tpar=0.40, ftr=0.33,
        ast_pct=27.5, usg=29.0, orb_pct=1.2, drb_pct=10.1, stl_pct=2.0, blk_pct=1.5, obpm=4.1, dbpm=-0.1,
        rim_pct=0.24, rim_fg=0.68, mid_pct=0.18, mid_fg=0.43, dunk=0.021, ast3=0.61,
        spd=96, agi=94, vert=84, strg=72, post=55, pdef=80, idef=56, hdiq=83, pot=91, we=95, clu=89, style="slasher"
    ),
    "jaylen brown": dict(
        ppg=25.6, rpg=6.3, apg=4.5, spg=1.1, bpg=0.4, tp3=0.348, ft=0.770, tpar=0.28, ftr=0.32,
        ast_pct=24.0, usg=32.5, orb_pct=3.8, drb_pct=16.5, stl_pct=1.6, blk_pct=1.1, obpm=2.6, dbpm=-0.1,
        rim_pct=0.20, rim_fg=0.71, mid_pct=0.29, mid_fg=0.46, dunk=0.032, ast3=0.66,
        spd=88, agi=87, vert=90, strg=87, post=81, pdef=87, idef=78, hdiq=84, pot=90, we=90, clu=87, style="two_way"
    ),
    "alperen sengun": dict(
        ppg=20.9, rpg=9.3, apg=6.3, spg=1.1, bpg=0.9, tp3=0.325, ft=0.700, tpar=0.12, ftr=0.37,
        ast_pct=30.0, usg=26.6, orb_pct=10.5, drb_pct=21.0, stl_pct=1.6, blk_pct=2.6, obpm=4.0, dbpm=1.6,
        rim_pct=0.33, rim_fg=0.74, mid_pct=0.15, mid_fg=0.39, dunk=0.085, ast3=0.88,
        spd=72, agi=74, vert=73, strg=88, post=95, pdef=73, idef=85, hdiq=89, pot=92, we=92, clu=87, style="point_big"
    ),
    "karl anthony towns": dict(
        ppg=21.8, rpg=12.4, apg=3.3, spg=0.9, bpg=0.7, tp3=0.388, ft=0.825, tpar=0.31, ftr=0.37,
        ast_pct=16.8, usg=26.3, orb_pct=10.5, drb_pct=31.8, stl_pct=1.3, blk_pct=2.1, obpm=3.4, dbpm=0.9,
        rim_pct=0.40, rim_fg=0.67, mid_pct=0.08, mid_fg=0.40, dunk=0.068, ast3=0.94,
        spd=73, agi=71, vert=74, strg=91, post=88, pdef=69, idef=82, hdiq=82, pot=90, we=86, clu=85, style="stretch_big"
    ),
    "evan mobley": dict(
        ppg=17.9, rpg=8.8, apg=3.4, spg=0.8, bpg=1.5, tp3=0.375, ft=0.650, tpar=0.26, ftr=0.34,
        ast_pct=16.5, usg=22.4, orb_pct=8.2, drb_pct=23.0, stl_pct=1.2, blk_pct=4.8, obpm=2.1, dbpm=1.4,
        rim_pct=0.41, rim_fg=0.76, mid_pct=0.08, mid_fg=0.39, dunk=0.220, ast3=0.89,
        spd=80, agi=84, vert=86, strg=84, post=80, pdef=88, idef=96, hdiq=94, pot=92, we=92, clu=83, style="anchor"
    ),
    "devin booker": dict(
        ppg=25.8, rpg=3.6, apg=6.0, spg=0.9, bpg=0.3, tp3=0.335, ft=0.888, tpar=0.34, ftr=0.39,
        ast_pct=28.5, usg=30.6, orb_pct=2.5, drb_pct=9.2, stl_pct=1.3, blk_pct=0.7, obpm=3.2, dbpm=-1.5,
        rim_pct=0.12, rim_fg=0.72, mid_pct=0.39, mid_fg=0.47, dunk=0.013, ast3=0.56,
        spd=82, agi=84, vert=78, strg=79, post=80, pdef=76, idef=59, hdiq=82, pot=90, we=90, clu=90, style="iso"
    ),
    "joel embiid": dict(
        ppg=24.8, rpg=8.5, apg=4.3, spg=0.8, bpg=1.1, tp3=0.285, ft=0.872, tpar=0.20, ftr=0.49,
        ast_pct=24.0, usg=34.0, orb_pct=6.8, drb_pct=22.5, stl_pct=1.1, blk_pct=3.9, obpm=5.2, dbpm=0.6,
        rim_pct=0.23, rim_fg=0.66, mid_pct=0.40, mid_fg=0.46, dunk=0.026, ast3=0.90,
        spd=62, agi=60, vert=65, strg=96, post=95, pdef=66, idef=92, hdiq=87, pot=89, we=81, clu=88, style="post"
    ),
    "tyrese haliburton": dict(
        ppg=19.6, rpg=3.5, apg=9.2, spg=1.2, bpg=0.7, tp3=0.400, ft=0.855, tpar=0.52, ftr=0.22,
        ast_pct=40.5, usg=22.8, orb_pct=1.8, drb_pct=10.5, stl_pct=1.9, blk_pct=1.7, obpm=5.8, dbpm=0.0,
        rim_pct=0.11, rim_fg=0.76, mid_pct=0.17, mid_fg=0.49, dunk=0.020, ast3=0.46,
        spd=83, agi=84, vert=78, strg=70, post=56, pdef=74, idef=58, hdiq=90, pot=91, we=92, clu=92, style="playmaker"
    ),
    "kawhi leonard": dict(
        ppg=25.5, rpg=6.3, apg=3.4, spg=1.8, bpg=0.4, tp3=0.390, ft=0.878, tpar=0.34, ftr=0.29,
        ast_pct=19.5, usg=31.0, orb_pct=3.9, drb_pct=17.8, stl_pct=2.7, blk_pct=1.5, obpm=5.6, dbpm=0.6,
        rim_pct=0.13, rim_fg=0.75, mid_pct=0.31, mid_fg=0.50, dunk=0.044, ast3=0.57,
        spd=75, agi=77, vert=74, strg=89, post=88, pdef=89, idef=84, hdiq=93, pot=89, we=94, clu=94, style="two_way"
    ),
    "scottie barnes": dict(
        ppg=21.2, rpg=7.4, apg=5.8, spg=1.5, bpg=1.3, tp3=0.295, ft=0.785, tpar=0.20, ftr=0.28,
        ast_pct=27.5, usg=27.2, orb_pct=6.5, drb_pct=18.8, stl_pct=2.1, blk_pct=3.7, obpm=3.0, dbpm=1.6,
        rim_pct=0.27, rim_fg=0.74, mid_pct=0.30, mid_fg=0.46, dunk=0.095, ast3=0.91,
        spd=83, agi=85, vert=86, strg=88, post=84, pdef=89, idef=89, hdiq=91, pot=91, we=90, clu=85, style="two_way"
    ),
    "jalen johnson": dict(
        ppg=21.0, rpg=9.8, apg=6.9, spg=1.2, bpg=0.6, tp3=0.315, ft=0.778, tpar=0.27, ftr=0.30,
        ast_pct=29.0, usg=25.5, orb_pct=4.7, drb_pct=26.2, stl_pct=1.6, blk_pct=1.5, obpm=1.9, dbpm=1.3,
        rim_pct=0.28, rim_fg=0.75, mid_pct=0.18, mid_fg=0.40, dunk=0.090, ast3=0.87,
        spd=87, agi=86, vert=92, strg=85, post=76, pdef=84, idef=83, hdiq=87, pot=91, we=90, clu=83, style="slasher"
    ),
    "jalen duren": dict(
        ppg=17.4, rpg=10.5, apg=2.2, spg=0.8, bpg=0.9, tp3=0.100, ft=0.725, tpar=0.00, ftr=0.48,
        ast_pct=12.0, usg=21.0, orb_pct=15.0, drb_pct=27.5, stl_pct=1.3, blk_pct=3.4, obpm=3.2, dbpm=0.9,
        rim_pct=0.52, rim_fg=0.75, mid_pct=0.05, mid_fg=0.35, dunk=0.250, ast3=0.99,
        spd=78, agi=77, vert=90, strg=94, post=80, pdef=74, idef=88, hdiq=83, pot=90, we=90, clu=80, style="anchor"
    ),
    "chet holmgren": dict(
        ppg=16.8, rpg=8.6, apg=1.9, spg=0.7, bpg=2.1, tp3=0.368, ft=0.785, tpar=0.33, ftr=0.35,
        ast_pct=9.8, usg=21.8, orb_pct=7.0, drb_pct=24.6, stl_pct=1.1, blk_pct=6.7, obpm=2.2, dbpm=1.8,
        rim_pct=0.35, rim_fg=0.81, mid_pct=0.13, mid_fg=0.48, dunk=0.194, ast3=0.96,
        spd=77, agi=80, vert=85, strg=75, post=77, pdef=82, idef=96, hdiq=92, pot=92, we=93, clu=84, style="anchor"
    ),
    "jamal murray": dict(
        ppg=24.6, rpg=4.3, apg=6.3, spg=1.1, bpg=0.6, tp3=0.428, ft=0.892, tpar=0.40, ftr=0.29,
        ast_pct=27.5, usg=27.0, orb_pct=1.6, drb_pct=11.3, stl_pct=1.5, blk_pct=1.6, obpm=4.6, dbpm=-0.9,
        rim_pct=0.14, rim_fg=0.70, mid_pct=0.26, mid_fg=0.47, dunk=0.010, ast3=0.60,
        spd=82, agi=84, vert=78, strg=78, post=74, pdef=76, idef=60, hdiq=84, pot=89, we=90, clu=94, style="shooter"
    ),
    "jalen williams": dict(
        ppg=19.8, rpg=5.0, apg=5.1, spg=1.4, bpg=0.6, tp3=0.345, ft=0.815, tpar=0.27, ftr=0.26,
        ast_pct=22.5, usg=26.2, orb_pct=2.7, drb_pct=14.0, stl_pct=2.2, blk_pct=1.8, obpm=2.3, dbpm=1.3,
        rim_pct=0.24, rim_fg=0.72, mid_pct=0.24, mid_fg=0.47, dunk=0.055, ast3=0.72,
        spd=86, agi=88, vert=86, strg=83, post=75, pdef=90, idef=82, hdiq=89, pot=91, we=93, clu=87, style="two_way"
    ),
    "paolo banchero": dict(
        ppg=23.6, rpg=7.9, apg=5.2, spg=0.8, bpg=0.6, tp3=0.315, ft=0.755, tpar=0.26, ftr=0.47,
        ast_pct=24.5, usg=30.0, orb_pct=3.6, drb_pct=22.5, stl_pct=1.1, blk_pct=1.5, obpm=2.2, dbpm=0.1,
        rim_pct=0.29, rim_fg=0.70, mid_pct=0.21, mid_fg=0.38, dunk=0.057, ast3=0.76,
        spd=83, agi=83, vert=87, strg=91, post=86, pdef=78, idef=81, hdiq=83, pot=92, we=89, clu=86, style="slasher"
    ),
    "bam adebayo": dict(
        ppg=19.6, rpg=9.5, apg=3.6, spg=1.4, bpg=0.7, tp3=0.320, ft=0.768, tpar=0.28, ftr=0.41,
        ast_pct=16.5, usg=23.8, orb_pct=7.2, drb_pct=23.5, stl_pct=1.9, blk_pct=2.0, obpm=1.8, dbpm=0.9,
        rim_pct=0.22, rim_fg=0.72, mid_pct=0.21, mid_fg=0.42, dunk=0.080, ast3=0.96,
        spd=80, agi=84, vert=83, strg=90, post=83, pdef=89, idef=93, hdiq=92, pot=88, we=92, clu=84, style="anchor"
    ),
    "franz wagner": dict(
        ppg=23.2, rpg=6.0, apg=5.6, spg=1.1, bpg=0.4, tp3=0.295, ft=0.855, tpar=0.27, ftr=0.33,
        ast_pct=29.0, usg=29.8, orb_pct=4.0, drb_pct=16.5, stl_pct=1.6, blk_pct=1.0, obpm=2.7, dbpm=0.1,
        rim_pct=0.24, rim_fg=0.73, mid_pct=0.14, mid_fg=0.45, dunk=0.022, ast3=0.88,
        spd=82, agi=84, vert=80, strg=83, post=79, pdef=85, idef=80, hdiq=89, pot=90, we=93, clu=86, style="two_way"
    ),
    "amen thompson": dict(
        ppg=16.9, rpg=7.7, apg=4.3, spg=1.3, bpg=0.8, tp3=0.275, ft=0.732, tpar=0.12, ftr=0.38,
        ast_pct=18.0, usg=19.2, orb_pct=9.2, drb_pct=15.6, stl_pct=1.9, blk_pct=2.3, obpm=1.7, dbpm=1.2,
        rim_pct=0.44, rim_fg=0.76, mid_pct=0.13, mid_fg=0.31, dunk=0.212, ast3=0.94,
        spd=96, agi=96, vert=98, strg=84, post=70, pdef=95, idef=87, hdiq=89, pot=93, we=94, clu=82, style="slasher"
    ),
    "deni avdija": dict(
        ppg=22.4, rpg=7.1, apg=5.8, spg=1.0, bpg=0.5, tp3=0.352, ft=0.770, tpar=0.37, ftr=0.53,
        ast_pct=29.5, usg=28.0, orb_pct=4.2, drb_pct=19.8, stl_pct=1.4, blk_pct=1.6, obpm=3.6, dbpm=0.9,
        rim_pct=0.31, rim_fg=0.65, mid_pct=0.09, mid_fg=0.46, dunk=0.017, ast3=0.81,
        spd=83, agi=82, vert=80, strg=86, post=78, pdef=84, idef=82, hdiq=88, pot=89, we=91, clu=84, style="two_way"
    ),
    "zion williamson": dict(
        ppg=22.6, rpg=6.0, apg=3.6, spg=1.2, bpg=0.7, tp3=0.310, ft=0.710, tpar=0.04, ftr=0.55,
        ast_pct=19.0, usg=26.5, orb_pct=7.2, drb_pct=13.0, stl_pct=1.9, blk_pct=2.1, obpm=3.8, dbpm=-0.3,
        rim_pct=0.56, rim_fg=0.70, mid_pct=0.03, mid_fg=0.36, dunk=0.103, ast3=0.95,
        spd=85, agi=84, vert=93, strg=98, post=88, pdef=70, idef=77, hdiq=82, pot=89, we=76, clu=84, style="slasher"
    ),
    "trae young": dict(
        ppg=20.4, rpg=2.7, apg=9.6, spg=1.1, bpg=0.2, tp3=0.352, ft=0.862, tpar=0.49, ftr=0.45,
        ast_pct=43.5, usg=26.5, orb_pct=1.3, drb_pct=7.5, stl_pct=1.6, blk_pct=0.4, obpm=3.3, dbpm=-2.3,
        rim_pct=0.07, rim_fg=0.67, mid_pct=0.22, mid_fg=0.42, dunk=0.000, ast3=0.45,
        spd=86, agi=88, vert=66, strg=53, post=48, pdef=56, idef=40, hdiq=74, pot=87, we=86, clu=90, style="playmaker"
    ),
    "lamelo ball": dict(
        ppg=20.8, rpg=4.7, apg=6.9, spg=1.3, bpg=0.2, tp3=0.360, ft=0.855, tpar=0.58, ftr=0.17,
        ast_pct=42.0, usg=32.5, orb_pct=3.5, drb_pct=14.8, stl_pct=1.9, blk_pct=0.7, obpm=4.5, dbpm=-0.5,
        rim_pct=0.12, rim_fg=0.61, mid_pct=0.10, mid_fg=0.40, dunk=0.006, ast3=0.60,
        spd=86, agi=87, vert=78, strg=68, post=58, pdef=69, idef=55, hdiq=79, pot=89, we=80, clu=85, style="playmaker"
    ),
    "lebron james": dict(
        ppg=20.8, rpg=6.6, apg=7.2, spg=1.1, bpg=0.6, tp3=0.355, ft=0.752, tpar=0.29, ftr=0.30,
        ast_pct=35.0, usg=27.0, orb_pct=2.6, drb_pct=19.6, stl_pct=1.6, blk_pct=1.6, obpm=3.7, dbpm=0.6,
        rim_pct=0.30, rim_fg=0.77, mid_pct=0.19, mid_fg=0.42, dunk=0.088, ast3=0.70,
        spd=78, agi=75, vert=80, strg=93, post=89, pdef=74, idef=81, hdiq=94, pot=87, we=99, clu=94, style="playmaker"
    ),
    "kyrie irving": dict(
        ppg=22.4, rpg=4.3, apg=4.9, spg=1.2, bpg=0.5, tp3=0.370, ft=0.902, tpar=0.42, ftr=0.22,
        ast_pct=22.5, usg=27.5, orb_pct=3.1, drb_pct=11.0, stl_pct=1.7, blk_pct=1.1, obpm=4.0, dbpm=-0.5,
        rim_pct=0.11, rim_fg=0.76, mid_pct=0.20, mid_fg=0.46, dunk=0.000, ast3=0.70,
        spd=82, agi=86, vert=73, strg=70, post=74, pdef=74, idef=56, hdiq=82, pot=87, we=89, clu=95, style="iso"
    ),
    "pascal siakam": dict(
        ppg=22.3, rpg=6.3, apg=3.6, spg=1.0, bpg=0.4, tp3=0.376, ft=0.725, tpar=0.28, ftr=0.30,
        ast_pct=18.2, usg=27.8, orb_pct=4.8, drb_pct=16.8, stl_pct=1.4, blk_pct=1.1, obpm=2.4, dbpm=-0.6,
        rim_pct=0.23, rim_fg=0.70, mid_pct=0.24, mid_fg=0.42, dunk=0.009, ast3=0.89,
        spd=82, agi=82, vert=80, strg=84, post=87, pdef=82, idef=81, hdiq=86, pot=87, we=92, clu=85, style="two_way"
    ),
    "domantas sabonis": dict(
        ppg=16.8, rpg=12.6, apg=5.2, spg=0.7, bpg=0.3, tp3=0.340, ft=0.748, tpar=0.12, ftr=0.40,
        ast_pct=26.0, usg=20.6, orb_pct=13.0, drb_pct=32.0, stl_pct=0.9, blk_pct=0.9, obpm=2.8, dbpm=0.7,
        rim_pct=0.40, rim_fg=0.69, mid_pct=0.06, mid_fg=0.38, dunk=0.060, ast3=0.98,
        spd=74, agi=73, vert=72, strg=94, post=91, pdef=69, idef=81, hdiq=88, pot=87, we=93, clu=81, style="point_big"
    ),
    "austin reaves": dict(
        ppg=23.2, rpg=4.4, apg=5.4, spg=1.1, bpg=0.3, tp3=0.366, ft=0.882, tpar=0.43, ftr=0.43,
        ast_pct=23.8, usg=26.2, orb_pct=2.4, drb_pct=12.0, stl_pct=1.5, blk_pct=0.8, obpm=3.0, dbpm=-1.0,
        rim_pct=0.15, rim_fg=0.76, mid_pct=0.18, mid_fg=0.46, dunk=0.010, ast3=0.68,
        spd=80, agi=83, vert=76, strg=75, post=68, pdef=74, idef=59, hdiq=85, pot=87, we=94, clu=89, style="combo"
    ),
    "james harden": dict(
        ppg=21.8, rpg=5.0, apg=7.8, spg=1.1, bpg=0.5, tp3=0.376, ft=0.885, tpar=0.53, ftr=0.45,
        ast_pct=33.5, usg=27.2, orb_pct=1.9, drb_pct=14.4, stl_pct=1.6, blk_pct=1.3, obpm=3.8, dbpm=-0.7,
        rim_pct=0.16, rim_fg=0.58, mid_pct=0.12, mid_fg=0.42, dunk=0.001, ast3=0.48,
        spd=73, agi=75, vert=66, strg=87, post=78, pdef=70, idef=76, hdiq=86, pot=85, we=86, clu=87, style="playmaker"
    ),
    "jimmy butler": dict(
        ppg=19.2, rpg=5.5, apg=5.1, spg=1.4, bpg=0.3, tp3=0.355, ft=0.855, tpar=0.18, ftr=0.63,
        ast_pct=24.8, usg=22.4, orb_pct=7.6, drb_pct=11.4, stl_pct=2.2, blk_pct=0.8, obpm=4.5, dbpm=0.7,
        rim_pct=0.34, rim_fg=0.74, mid_pct=0.17, mid_fg=0.35, dunk=0.067, ast3=0.72,
        spd=76, agi=79, vert=77, strg=86, post=84, pdef=87, idef=82, hdiq=94, pot=86, we=96, clu=96, style="two_way"
    ),
    "deaaron fox": dict(
        ppg=19.8, rpg=4.0, apg=6.1, spg=1.3, bpg=0.3, tp3=0.312, ft=0.785, tpar=0.36, ftr=0.30,
        ast_pct=28.2, usg=25.0, orb_pct=2.3, drb_pct=11.6, stl_pct=1.9, blk_pct=1.0, obpm=1.2, dbpm=0.0,
        rim_pct=0.20, rim_fg=0.73, mid_pct=0.18, mid_fg=0.47, dunk=0.010, ast3=0.76,
        spd=94, agi=92, vert=83, strg=75, post=66, pdef=82, idef=63, hdiq=82, pot=86, we=88, clu=90, style="slasher"
    ),
    "ja morant": dict(
        ppg=20.2, rpg=3.5, apg=6.8, spg=1.1, bpg=0.2, tp3=0.290, ft=0.865, tpar=0.32, ftr=0.35,
        ast_pct=35.0, usg=29.5, orb_pct=2.4, drb_pct=11.5, stl_pct=1.7, blk_pct=0.6, obpm=2.6, dbpm=-0.7,
        rim_pct=0.21, rim_fg=0.64, mid_pct=0.16, mid_fg=0.50, dunk=0.030, ast3=0.72,
        spd=94, agi=94, vert=96, strg=68, post=54, pdef=71, idef=54, hdiq=78, pot=87, we=79, clu=88, style="slasher"
    ),
    "lauri markkanen": dict(
        ppg=22.4, rpg=6.5, apg=1.8, spg=0.8, bpg=0.5, tp3=0.360, ft=0.878, tpar=0.48, ftr=0.32,
        ast_pct=9.2, usg=26.6, orb_pct=5.9, drb_pct=15.8, stl_pct=1.3, blk_pct=1.3, obpm=3.5, dbpm=-1.8,
        rim_pct=0.18, rim_fg=0.70, mid_pct=0.12, mid_fg=0.40, dunk=0.080, ast3=0.96,
        spd=78, agi=77, vert=83, strg=83, post=76, pdef=72, idef=75, hdiq=80, pot=86, we=89, clu=82, style="shooter"
    ),
    "jaren jackson jr": dict(
        ppg=19.6, rpg=5.5, apg=2.0, spg=1.1, bpg=1.5, tp3=0.368, ft=0.790, tpar=0.32, ftr=0.31,
        ast_pct=10.5, usg=27.0, orb_pct=3.8, drb_pct=16.5, stl_pct=1.8, blk_pct=4.8, obpm=0.4, dbpm=0.8,
        rim_pct=0.15, rim_fg=0.60, mid_pct=0.15, mid_fg=0.44, dunk=0.025, ast3=0.97,
        spd=78, agi=81, vert=84, strg=85, post=84, pdef=83, idef=94, hdiq=84, pot=86, we=86, clu=81, style="anchor"
    ),
    "jarrett allen": dict(
        ppg=14.9, rpg=9.2, apg=1.9, spg=0.9, bpg=1.0, tp3=0.150, ft=0.715, tpar=0.02, ftr=0.46,
        ast_pct=10.0, usg=17.8, orb_pct=11.0, drb_pct=24.2, stl_pct=1.4, blk_pct=3.3, obpm=2.2, dbpm=0.5,
        rim_pct=0.55, rim_fg=0.77, mid_pct=0.09, mid_fg=0.46, dunk=0.275, ast3=0.99,
        spd=76, agi=77, vert=84, strg=89, post=77, pdef=75, idef=91, hdiq=88, pot=85, we=90, clu=78, style="anchor"
    ),
    "derrick white": dict(
        ppg=16.0, rpg=4.3, apg=5.1, spg=1.1, bpg=1.2, tp3=0.352, ft=0.875, tpar=0.58, ftr=0.18,
        ast_pct=22.5, usg=20.6, orb_pct=3.3, drb_pct=10.2, stl_pct=1.7, blk_pct=3.1, obpm=2.0, dbpm=1.1,
        rim_pct=0.09, rim_fg=0.73, mid_pct=0.17, mid_fg=0.47, dunk=0.011, ast3=0.77,
        spd=80, agi=85, vert=78, strg=77, post=62, pdef=91, idef=78, hdiq=93, pot=85, we=94, clu=87, style="3nd"
    ),
    "desmond bane": dict(
        ppg=19.6, rpg=4.4, apg=4.1, spg=1.0, bpg=0.5, tp3=0.405, ft=0.892, tpar=0.46, ftr=0.24,
        ast_pct=19.5, usg=23.2, orb_pct=3.3, drb_pct=11.5, stl_pct=1.5, blk_pct=1.2, obpm=2.0, dbpm=-0.2,
        rim_pct=0.17, rim_fg=0.65, mid_pct=0.16, mid_fg=0.44, dunk=0.002, ast3=0.82,
        spd=81, agi=83, vert=78, strg=84, post=68, pdef=82, idef=72, hdiq=85, pot=85, we=92, clu=85, style="shooter"
    ),
    "og anunoby": dict(
        ppg=17.2, rpg=5.2, apg=2.2, spg=1.5, bpg=0.8, tp3=0.372, ft=0.832, tpar=0.49, ftr=0.30,
        ast_pct=9.2, usg=20.0, orb_pct=4.5, drb_pct=12.8, stl_pct=2.1, blk_pct=2.3, obpm=0.5, dbpm=0.8,
        rim_pct=0.30, rim_fg=0.68, mid_pct=0.08, mid_fg=0.34, dunk=0.135, ast3=0.95,
        spd=82, agi=85, vert=84, strg=88, post=73, pdef=94, idef=88, hdiq=91, pot=85, we=91, clu=81, style="3nd"
    ),
    "rudy gobert": dict(
        ppg=11.0, rpg=11.0, apg=1.7, spg=0.8, bpg=1.6, tp3=0.050, ft=0.585, tpar=0.01, ftr=0.63,
        ast_pct=7.5, usg=13.2, orb_pct=13.2, drb_pct=25.5, stl_pct=1.1, blk_pct=4.3, obpm=-0.2, dbpm=1.3,
        rim_pct=0.76, rim_fg=0.72, mid_pct=0.02, mid_fg=0.35, dunk=0.380, ast3=0.99,
        spd=67, agi=69, vert=79, strg=92, post=62, pdef=69, idef=97, hdiq=92, pot=83, we=92, clu=72, style="anchor"
    ),
    "ivica zubac": dict(
        ppg=14.8, rpg=11.0, apg=2.3, spg=0.5, bpg=0.9, tp3=0.050, ft=0.690, tpar=0.00, ftr=0.28,
        ast_pct=11.5, usg=19.2, orb_pct=13.2, drb_pct=28.0, stl_pct=0.8, blk_pct=3.1, obpm=1.3, dbpm=0.0,
        rim_pct=0.50, rim_fg=0.69, mid_pct=0.06, mid_fg=0.53, dunk=0.200, ast3=0.99,
        spd=65, agi=66, vert=71, strg=94, post=84, pdef=65, idef=91, hdiq=87, pot=84, we=91, clu=76, style="anchor"
    ),
    "dyson daniels": dict(
        ppg=13.2, rpg=6.7, apg=5.2, spg=2.5, bpg=0.5, tp3=0.245, ft=0.610, tpar=0.19, ftr=0.17,
        ast_pct=22.0, usg=16.0, orb_pct=7.5, drb_pct=15.1, stl_pct=3.6, blk_pct=1.4, obpm=-0.6, dbpm=2.6,
        rim_pct=0.40, rim_fg=0.68, mid_pct=0.07, mid_fg=0.50, dunk=0.055, ast3=0.99,
        spd=85, agi=91, vert=82, strg=79, post=64, pdef=96, idef=80, hdiq=92, pot=87, we=93, clu=78, style="3nd"
    ),
    "donovan clingan": dict(
        ppg=12.6, rpg=11.4, apg=2.2, spg=0.6, bpg=1.8, tp3=0.340, ft=0.685, tpar=0.30, ftr=0.28,
        ast_pct=11.2, usg=16.0, orb_pct=17.0, drb_pct=27.8, stl_pct=1.0, blk_pct=6.3, obpm=1.5, dbpm=1.2,
        rim_pct=0.48, rim_fg=0.68, mid_pct=0.02, mid_fg=0.36, dunk=0.195, ast3=0.86,
        spd=64, agi=66, vert=74, strg=93, post=74, pdef=64, idef=94, hdiq=88, pot=87, we=91, clu=75, style="anchor"
    ),
    "isaiah hartenstein": dict(
        ppg=10.4, rpg=9.8, apg=3.6, spg=0.9, bpg=1.0, tp3=0.100, ft=0.640, tpar=0.03, ftr=0.32,
        ast_pct=18.5, usg=16.0, orb_pct=13.5, drb_pct=27.5, stl_pct=1.8, blk_pct=3.6, obpm=0.8, dbpm=2.9,
        rim_pct=0.50, rim_fg=0.75, mid_pct=0.15, mid_fg=0.44, dunk=0.250, ast3=0.99,
        spd=70, agi=72, vert=74, strg=92, post=78, pdef=73, idef=91, hdiq=92, pot=83, we=93, clu=78, style="anchor"
    ),
    "julius randle": dict(
        ppg=21.2, rpg=6.7, apg=4.7, spg=1.0, bpg=0.2, tp3=0.332, ft=0.812, tpar=0.31, ftr=0.40,
        ast_pct=22.9, usg=26.8, orb_pct=6.2, drb_pct=16.5, stl_pct=1.4, blk_pct=0.6, obpm=1.7, dbpm=-0.7,
        rim_pct=0.27, rim_fg=0.71, mid_pct=0.19, mid_fg=0.46, dunk=0.051, ast3=0.82,
        spd=77, agi=76, vert=77, strg=93, post=88, pdef=73, idef=79, hdiq=79, pot=84, we=86, clu=81, style="post"
    ),
    "brandon ingram": dict(
        ppg=21.0, rpg=5.5, apg=4.0, spg=0.8, bpg=0.7, tp3=0.365, ft=0.832, tpar=0.27, ftr=0.28,
        ast_pct=18.5, usg=27.2, orb_pct=2.6, drb_pct=15.6, stl_pct=1.1, blk_pct=1.9, obpm=1.1, dbpm=-0.5,
        rim_pct=0.13, rim_fg=0.71, mid_pct=0.46, mid_fg=0.47, dunk=0.036, ast3=0.92,
        spd=79, agi=80, vert=78, strg=74, post=80, pdef=76, idef=71, hdiq=81, pot=84, we=84, clu=84, style="iso"
    ),
    "damian lillard": dict(
        ppg=22.5, rpg=4.1, apg=5.8, spg=1.0, bpg=0.2, tp3=0.365, ft=0.916, tpar=0.55, ftr=0.40,
        ast_pct=29.0, usg=28.0, orb_pct=1.6, drb_pct=11.5, stl_pct=1.4, blk_pct=0.5, obpm=4.2, dbpm=-0.9,
        rim_pct=0.13, rim_fg=0.54, mid_pct=0.12, mid_fg=0.52, dunk=0.000, ast3=0.60,
        spd=77, agi=78, vert=70, strg=75, post=62, pdef=68, idef=52, hdiq=85, pot=84, we=93, clu=96, style="shooter"
    ),
    "mikal bridges": dict(
        ppg=15.2, rpg=3.7, apg=3.6, spg=1.1, bpg=0.7, tp3=0.360, ft=0.822, tpar=0.43, ftr=0.10,
        ast_pct=15.0, usg=18.2, orb_pct=3.1, drb_pct=9.0, stl_pct=1.7, blk_pct=1.9, obpm=0.4, dbpm=0.5,
        rim_pct=0.20, rim_fg=0.77, mid_pct=0.23, mid_fg=0.44, dunk=0.034, ast3=0.99,
        spd=82, agi=84, vert=80, strg=75, post=66, pdef=88, idef=74, hdiq=88, pot=82, we=95, clu=81, style="3nd"
    ),
    "keyonte george": dict(
        ppg=21.6, rpg=3.7, apg=6.2, spg=1.0, bpg=0.2, tp3=0.362, ft=0.865, tpar=0.45, ftr=0.39,
        ast_pct=29.0, usg=26.8, orb_pct=1.5, drb_pct=10.8, stl_pct=1.4, blk_pct=0.6, obpm=2.1, dbpm=-1.9,
        rim_pct=0.10, rim_fg=0.72, mid_pct=0.22, mid_fg=0.43, dunk=0.027, ast3=0.68,
        spd=85, agi=86, vert=81, strg=71, post=56, pdef=69, idef=52, hdiq=76, pot=88, we=88, clu=83, style="combo"
    ),
    "kon knueppel": dict(
        ppg=18.4, rpg=5.3, apg=3.4, spg=0.7, bpg=0.2, tp3=0.425, ft=0.865, tpar=0.59, ftr=0.21,
        ast_pct=16.6, usg=22.3, orb_pct=4.4, drb_pct=14.6, stl_pct=1.1, blk_pct=0.7, obpm=3.1, dbpm=-0.4,
        rim_pct=0.14, rim_fg=0.71, mid_pct=0.10, mid_fg=0.49, dunk=0.017, ast3=0.92,
        spd=78, agi=80, vert=75, strg=81, post=68, pdef=79, idef=70, hdiq=88, pot=88, we=93, clu=84, style="shooter"
    ),
    "trey murphy iii": dict(
        ppg=20.2, rpg=5.3, apg=3.5, spg=1.4, bpg=0.5, tp3=0.372, ft=0.886, tpar=0.54, ftr=0.26,
        ast_pct=16.0, usg=23.0, orb_pct=2.8, drb_pct=14.2, stl_pct=1.8, blk_pct=1.3, obpm=2.6, dbpm=-0.8,
        rim_pct=0.22, rim_fg=0.75, mid_pct=0.09, mid_fg=0.40, dunk=0.104, ast3=0.83,
        spd=84, agi=83, vert=88, strg=78, post=62, pdef=81, idef=73, hdiq=84, pot=87, we=90, clu=82, style="shooter"
    ),
    "stephon castle": dict(
        ppg=16.9, rpg=5.0, apg=6.5, spg=1.1, bpg=0.3, tp3=0.345, ft=0.745, tpar=0.35, ftr=0.39,
        ast_pct=32.5, usg=25.0, orb_pct=4.9, drb_pct=13.2, stl_pct=1.8, blk_pct=1.0, obpm=1.4, dbpm=0.6,
        rim_pct=0.26, rim_fg=0.65, mid_pct=0.14, mid_fg=0.40, dunk=0.075, ast3=0.94,
        spd=85, agi=87, vert=87, strg=84, post=72, pdef=88, idef=78, hdiq=86, pot=89, we=93, clu=83, style="two_way"
    ),
    "michael porter jr": dict(
        ppg=21.5, rpg=7.0, apg=2.5, spg=1.0, bpg=0.4, tp3=0.382, ft=0.815, tpar=0.52, ftr=0.24,
        ast_pct=14.0, usg=26.0, orb_pct=4.2, drb_pct=20.2, stl_pct=1.4, blk_pct=1.0, obpm=2.9, dbpm=-1.4,
        rim_pct=0.18, rim_fg=0.80, mid_pct=0.16, mid_fg=0.42, dunk=0.050, ast3=0.89,
        spd=78, agi=77, vert=82, strg=79, post=68, pdef=73, idef=71, hdiq=79, pot=84, we=86, clu=81, style="shooter"
    ),
    "brandon miller": dict(
        ppg=20.1, rpg=4.9, apg=3.2, spg=1.0, bpg=0.7, tp3=0.350, ft=0.880, tpar=0.53, ftr=0.20,
        ast_pct=17.6, usg=28.8, orb_pct=4.1, drb_pct=13.5, stl_pct=1.6, blk_pct=2.2, obpm=0.7, dbpm=-0.6,
        rim_pct=0.11, rim_fg=0.74, mid_pct=0.17, mid_fg=0.38, dunk=0.048, ast3=0.78,
        spd=83, agi=83, vert=84, strg=74, post=65, pdef=80, idef=72, hdiq=81, pot=88, we=88, clu=82, style="shooter"
    ),
    "payton pritchard": dict(
        ppg=15.8, rpg=3.6, apg=4.6, spg=0.7, bpg=0.1, tp3=0.382, ft=0.875, tpar=0.58, ftr=0.13,
        ast_pct=22.0, usg=20.8, orb_pct=3.5, drb_pct=9.6, stl_pct=1.2, blk_pct=0.5, obpm=2.3, dbpm=-0.1,
        rim_pct=0.08, rim_fg=0.70, mid_pct=0.23, mid_fg=0.47, dunk=0.000, ast3=0.68,
        spd=83, agi=86, vert=73, strg=75, post=54, pdef=79, idef=54, hdiq=87, pot=82, we=95, clu=85, style="shooter"
    ),
    "darius garland": dict(
        ppg=19.6, rpg=2.4, apg=6.7, spg=1.0, bpg=0.2, tp3=0.392, ft=0.862, tpar=0.45, ftr=0.21,
        ast_pct=34.5, usg=27.4, orb_pct=1.6, drb_pct=7.2, stl_pct=1.5, blk_pct=0.5, obpm=2.5, dbpm=-2.0,
        rim_pct=0.12, rim_fg=0.69, mid_pct=0.19, mid_fg=0.45, dunk=0.000, ast3=0.54,
        spd=85, agi=88, vert=73, strg=64, post=52, pdef=69, idef=47, hdiq=81, pot=85, we=88, clu=84, style="playmaker"
    ),
    "tyler herro": dict(
        ppg=21.6, rpg=4.6, apg=4.7, spg=0.8, bpg=0.2, tp3=0.388, ft=0.880, tpar=0.45, ftr=0.23,
        ast_pct=23.2, usg=26.8, orb_pct=1.9, drb_pct=13.5, stl_pct=1.2, blk_pct=0.7, obpm=3.0, dbpm=-1.2,
        rim_pct=0.13, rim_fg=0.66, mid_pct=0.19, mid_fg=0.44, dunk=0.014, ast3=0.72,
        spd=81, agi=83, vert=75, strg=71, post=60, pdef=71, idef=54, hdiq=81, pot=84, we=89, clu=86, style="shooter"
    ),
    "paul george": dict(
        ppg=17.4, rpg=5.3, apg=3.9, spg=1.8, bpg=0.4, tp3=0.378, ft=0.818, tpar=0.49, ftr=0.20,
        ast_pct=19.2, usg=23.5, orb_pct=1.9, drb_pct=17.0, stl_pct=2.6, blk_pct=1.3, obpm=0.7, dbpm=0.4,
        rim_pct=0.12, rim_fg=0.61, mid_pct=0.26, mid_fg=0.41, dunk=0.015, ast3=0.80,
        spd=74, agi=76, vert=72, strg=81, post=74, pdef=83, idef=75, hdiq=86, pot=82, we=86, clu=82, style="shooter"
    ),
    "zach lavine": dict(
        ppg=20.6, rpg=3.5, apg=2.9, spg=0.9, bpg=0.3, tp3=0.410, ft=0.848, tpar=0.46, ftr=0.25,
        ast_pct=14.2, usg=24.6, orb_pct=0.9, drb_pct=10.5, stl_pct=1.1, blk_pct=0.6, obpm=1.4, dbpm=-2.0,
        rim_pct=0.14, rim_fg=0.81, mid_pct=0.20, mid_fg=0.47, dunk=0.051, ast3=0.73,
        spd=86, agi=85, vert=90, strg=75, post=60, pdef=69, idef=55, hdiq=74, pot=82, we=84, clu=82, style="shooter"
    ),
    "ausar thompson": dict(
        ppg=11.8, rpg=6.5, apg=3.6, spg=1.8, bpg=0.9, tp3=0.210, ft=0.595, tpar=0.06, ftr=0.31,
        ast_pct=19.5, usg=17.5, orb_pct=9.1, drb_pct=17.6, stl_pct=3.3, blk_pct=3.5, obpm=-0.3, dbpm=3.3,
        rim_pct=0.46, rim_fg=0.69, mid_pct=0.11, mid_fg=0.25, dunk=0.191, ast3=0.90,
        spd=93, agi=95, vert=96, strg=83, post=65, pdef=96, idef=88, hdiq=88, pot=88, we=93, clu=77, style="slasher"
    ),
    "jaden mcdaniels": dict(
        ppg=14.9, rpg=5.3, apg=2.9, spg=1.2, bpg=0.9, tp3=0.378, ft=0.825, tpar=0.32, ftr=0.18,
        ast_pct=13.0, usg=18.5, orb_pct=4.8, drb_pct=13.0, stl_pct=1.9, blk_pct=2.5, obpm=-0.5, dbpm=1.3,
        rim_pct=0.23, rim_fg=0.74, mid_pct=0.18, mid_fg=0.49, dunk=0.090, ast3=0.90,
        spd=84, agi=88, vert=85, strg=76, post=66, pdef=93, idef=84, hdiq=88, pot=85, we=90, clu=79, style="3nd"
    ),
    "jabari smith jr": dict(
        ppg=14.9, rpg=6.8, apg=1.8, spg=0.6, bpg=0.8, tp3=0.370, ft=0.815, tpar=0.49, ftr=0.23,
        ast_pct=7.1, usg=17.8, orb_pct=5.2, drb_pct=17.5, stl_pct=0.9, blk_pct=2.3, obpm=0.1, dbpm=-0.1,
        rim_pct=0.16, rim_fg=0.72, mid_pct=0.20, mid_fg=0.44, dunk=0.071, ast3=0.96,
        spd=79, agi=81, vert=82, strg=81, post=74, pdef=83, idef=84, hdiq=84, pot=86, we=91, clu=80, style="3nd"
    ),
    "josh hart": dict(
        ppg=12.1, rpg=7.9, apg=4.9, spg=1.2, bpg=0.3, tp3=0.365, ft=0.740, tpar=0.42, ftr=0.21,
        ast_pct=20.8, usg=15.5, orb_pct=4.9, drb_pct=21.8, stl_pct=1.9, blk_pct=0.9, obpm=0.0, dbpm=2.0,
        rim_pct=0.27, rim_fg=0.65, mid_pct=0.13, mid_fg=0.42, dunk=0.018, ast3=0.87,
        spd=83, agi=84, vert=82, strg=83, post=66, pdef=85, idef=78, hdiq=90, pot=82, we=98, clu=83, style="two_way"
    ),
    "alex caruso": dict(
        ppg=8.6, rpg=3.3, apg=3.0, spg=1.7, bpg=0.6, tp3=0.375, ft=0.800, tpar=0.59, ftr=0.17,
        ast_pct=15.2, usg=15.2, orb_pct=3.4, drb_pct=12.5, stl_pct=3.5, blk_pct=2.5, obpm=-0.6, dbpm=3.4,
        rim_pct=0.22, rim_fg=0.69, mid_pct=0.04, mid_fg=0.60, dunk=0.023, ast3=0.95,
        spd=82, agi=89, vert=80, strg=81, post=58, pdef=95, idef=79, hdiq=95, pot=82, we=97, clu=83, style="3nd"
    ),
    "cedric coward": dict(
        ppg=15.2, rpg=6.8, apg=3.1, spg=0.9, bpg=0.5, tp3=0.368, ft=0.835, tpar=0.44, ftr=0.23,
        ast_pct=17.0, usg=22.4, orb_pct=5.8, drb_pct=21.2, stl_pct=1.6, blk_pct=1.6, obpm=1.6, dbpm=0.3,
        rim_pct=0.21, rim_fg=0.72, mid_pct=0.11, mid_fg=0.37, dunk=0.040, ast3=0.87,
        spd=83, agi=84, vert=84, strg=82, post=68, pdef=84, idef=77, hdiq=86, pot=87, we=91, clu=81, style="two_way"
    ),
    "nickeil alexander walker": dict(
        ppg=18.2, rpg=3.3, apg=3.3, spg=1.2, bpg=0.4, tp3=0.375, ft=0.885, tpar=0.55, ftr=0.24,
        ast_pct=15.0, usg=22.5, orb_pct=2.7, drb_pct=9.2, stl_pct=1.7, blk_pct=1.5, obpm=1.0, dbpm=-0.2,
        rim_pct=0.21, rim_fg=0.63, mid_pct=0.13, mid_fg=0.42, dunk=0.008, ast3=0.92,
        spd=84, agi=86, vert=80, strg=76, post=58, pdef=87, idef=70, hdiq=85, pot=82, we=92, clu=80, style="3nd"
    ),
    "ayo dosunmu": dict(
        ppg=15.8, rpg=3.7, apg=3.7, spg=1.0, bpg=0.4, tp3=0.415, ft=0.855, tpar=0.38, ftr=0.18,
        ast_pct=18.5, usg=20.0, orb_pct=2.6, drb_pct=10.8, stl_pct=1.6, blk_pct=1.0, obpm=0.6, dbpm=0.3,
        rim_pct=0.34, rim_fg=0.68, mid_pct=0.07, mid_fg=0.44, dunk=0.017, ast3=0.90,
        spd=86, agi=86, vert=80, strg=77, post=58, pdef=85, idef=68, hdiq=84, pot=82, we=91, clu=79, style="two_way"
    ),
    "norman powell": dict(
        ppg=21.4, rpg=3.2, apg=2.3, spg=1.1, bpg=0.2, tp3=0.388, ft=0.810, tpar=0.45, ftr=0.32,
        ast_pct=11.5, usg=26.8, orb_pct=1.3, drb_pct=10.3, stl_pct=1.7, blk_pct=0.6, obpm=1.8, dbpm=-0.4,
        rim_pct=0.21, rim_fg=0.65, mid_pct=0.14, mid_fg=0.45, dunk=0.010, ast3=0.87,
        spd=82, agi=83, vert=80, strg=80, post=60, pdef=78, idef=62, hdiq=81, pot=82, we=90, clu=84, style="shooter"
    ),
    "immanuel quickley": dict(
        ppg=16.6, rpg=3.9, apg=6.3, spg=1.0, bpg=0.1, tp3=0.362, ft=0.835, tpar=0.52, ftr=0.25,
        ast_pct=29.0, usg=22.4, orb_pct=1.9, drb_pct=12.6, stl_pct=1.5, blk_pct=0.2, obpm=2.3, dbpm=-0.3,
        rim_pct=0.09, rim_fg=0.63, mid_pct=0.21, mid_fg=0.46, dunk=0.002, ast3=0.82,
        spd=85, agi=87, vert=76, strg=68, post=54, pdef=81, idef=55, hdiq=84, pot=83, we=89, clu=82, style="combo"
    ),
    "rj barrett": dict(
        ppg=20.0, rpg=5.7, apg=4.0, spg=0.7, bpg=0.3, tp3=0.335, ft=0.675, tpar=0.33, ftr=0.33,
        ast_pct=19.8, usg=26.6, orb_pct=3.5, drb_pct=16.8, stl_pct=1.1, blk_pct=1.0, obpm=1.1, dbpm=-0.8,
        rim_pct=0.31, rim_fg=0.70, mid_pct=0.09, mid_fg=0.44, dunk=0.036, ast3=0.95,
        spd=81, agi=81, vert=80, strg=84, post=74, pdef=77, idef=72, hdiq=79, pot=82, we=88, clu=81, style="slasher"
    ),
    "jakob poeltl": dict(
        ppg=12.2, rpg=8.2, apg=2.3, spg=1.0, bpg=0.9, tp3=0.100, ft=0.635, tpar=0.00, ftr=0.29,
        ast_pct=13.0, usg=16.8, orb_pct=11.5, drb_pct=22.0, stl_pct=1.7, blk_pct=3.5, obpm=0.4, dbpm=1.3,
        rim_pct=0.55, rim_fg=0.77, mid_pct=0.12, mid_fg=0.44, dunk=0.045, ast3=0.99,
        spd=66, agi=68, vert=70, strg=91, post=80, pdef=69, idef=90, hdiq=88, pot=81, we=89, clu=74, style="anchor"
    ),
    "josh giddey": dict(
        ppg=15.4, rpg=8.2, apg=8.3, spg=1.0, bpg=0.5, tp3=0.345, ft=0.768, tpar=0.38, ftr=0.27,
        ast_pct=39.5, usg=22.5, orb_pct=5.0, drb_pct=21.8, stl_pct=1.4, blk_pct=1.6, obpm=1.6, dbpm=0.2,
        rim_pct=0.27, rim_fg=0.61, mid_pct=0.07, mid_fg=0.34, dunk=0.015, ast3=0.74,
        spd=79, agi=79, vert=75, strg=81, post=75, pdef=74, idef=72, hdiq=86, pot=85, we=88, clu=78, style="playmaker"
    ),
    "jalen suggs": dict(
        ppg=14.2, rpg=3.9, apg=4.8, spg=1.7, bpg=0.7, tp3=0.342, ft=0.855, tpar=0.53, ftr=0.20,
        ast_pct=24.0, usg=23.0, orb_pct=2.6, drb_pct=12.8, stl_pct=2.9, blk_pct=2.5, obpm=0.1, dbpm=1.6,
        rim_pct=0.15, rim_fg=0.71, mid_pct=0.15, mid_fg=0.40, dunk=0.025, ast3=0.78,
        spd=86, agi=89, vert=84, strg=81, post=58, pdef=94, idef=76, hdiq=87, pot=85, we=95, clu=81, style="3nd"
    ),
    "walker kessler": dict(
        ppg=11.4, rpg=11.2, apg=1.8, spg=0.8, bpg=2.2, tp3=0.200, ft=0.560, tpar=0.04, ftr=0.40,
        ast_pct=8.6, usg=14.4, orb_pct=15.5, drb_pct=25.6, stl_pct=1.2, blk_pct=7.4, obpm=1.0, dbpm=0.9,
        rim_pct=0.68, rim_fg=0.72, mid_pct=0.02, mid_fg=0.33, dunk=0.345, ast3=0.99,
        spd=67, agi=69, vert=80, strg=90, post=70, pdef=66, idef=94, hdiq=86, pot=85, we=90, clu=73, style="anchor"
    ),
    "fred vanvleet": dict(
        ppg=14.6, rpg=3.5, apg=5.8, spg=1.5, bpg=0.5, tp3=0.365, ft=0.820, tpar=0.62, ftr=0.18,
        ast_pct=26.5, usg=18.2, orb_pct=1.3, drb_pct=9.6, stl_pct=2.1, blk_pct=1.4, obpm=1.0, dbpm=0.9,
        rim_pct=0.06, rim_fg=0.54, mid_pct=0.20, mid_fg=0.52, dunk=0.000, ast3=0.65,
        spd=77, agi=82, vert=66, strg=80, post=56, pdef=85, idef=68, hdiq=90, pot=81, we=93, clu=84, style="playmaker"
    ),
    "demar derozan": dict(
        ppg=19.2, rpg=3.4, apg=4.2, spg=0.9, bpg=0.3, tp3=0.310, ft=0.865, tpar=0.16, ftr=0.40,
        ast_pct=19.6, usg=24.0, orb_pct=1.7, drb_pct=9.8, stl_pct=1.4, blk_pct=1.0, obpm=1.1, dbpm=-1.0,
        rim_pct=0.09, rim_fg=0.73, mid_pct=0.57, mid_fg=0.47, dunk=0.008, ast3=0.92,
        spd=73, agi=75, vert=71, strg=80, post=85, pdef=70, idef=62, hdiq=85, pot=80, we=92, clu=91, style="iso"
    ),
    "miles bridges": dict(
        ppg=17.0, rpg=6.4, apg=3.2, spg=0.8, bpg=0.5, tp3=0.338, ft=0.825, tpar=0.42, ftr=0.22,
        ast_pct=17.0, usg=23.2, orb_pct=4.0, drb_pct=19.5, stl_pct=1.2, blk_pct=1.6, obpm=1.6, dbpm=-0.2,
        rim_pct=0.23, rim_fg=0.73, mid_pct=0.06, mid_fg=0.43, dunk=0.074, ast3=0.93,
        spd=82, agi=81, vert=87, strg=86, post=74, pdef=78, idef=76, hdiq=80, pot=82, we=83, clu=80, style="slasher"
    ),
    "coby white": dict(
        ppg=18.5, rpg=3.4, apg=4.2, spg=0.7, bpg=0.2, tp3=0.362, ft=0.875, tpar=0.50, ftr=0.33,
        ast_pct=22.5, usg=26.6, orb_pct=1.4, drb_pct=12.0, stl_pct=1.0, blk_pct=0.5, obpm=0.7, dbpm=-1.6,
        rim_pct=0.21, rim_fg=0.66, mid_pct=0.12, mid_fg=0.38, dunk=0.002, ast3=0.74,
        spd=85, agi=86, vert=78, strg=72, post=54, pdef=72, idef=54, hdiq=78, pot=83, we=89, clu=83, style="combo"
    ),
    "aaron gordon": dict(
        ppg=14.6, rpg=5.4, apg=2.8, spg=0.7, bpg=0.4, tp3=0.375, ft=0.770, tpar=0.35, ftr=0.38,
        ast_pct=13.5, usg=19.2, orb_pct=6.5, drb_pct=14.5, stl_pct=1.1, blk_pct=1.3, obpm=1.8, dbpm=-1.0,
        rim_pct=0.34, rim_fg=0.72, mid_pct=0.11, mid_fg=0.42, dunk=0.145, ast3=0.95,
        spd=80, agi=80, vert=89, strg=91, post=79, pdef=83, idef=85, hdiq=85, pot=82, we=90, clu=81, style="slasher"
    ),
    "onyeka okongwu": dict(
        ppg=14.4, rpg=8.0, apg=2.7, spg=0.9, bpg=1.0, tp3=0.345, ft=0.748, tpar=0.38, ftr=0.25,
        ast_pct=12.6, usg=18.2, orb_pct=8.2, drb_pct=21.5, stl_pct=1.5, blk_pct=3.1, obpm=0.4, dbpm=0.6,
        rim_pct=0.24, rim_fg=0.74, mid_pct=0.05, mid_fg=0.54, dunk=0.065, ast3=0.99,
        spd=78, agi=81, vert=83, strg=86, post=76, pdef=81, idef=86, hdiq=85, pot=83, we=90, clu=77, style="two_way"
    ),
    "dejounte murray": dict(
        ppg=16.8, rpg=5.6, apg=6.5, spg=1.7, bpg=0.3, tp3=0.315, ft=0.835, tpar=0.33, ftr=0.23,
        ast_pct=32.0, usg=26.0, orb_pct=2.0, drb_pct=17.0, stl_pct=2.5, blk_pct=0.9, obpm=0.2, dbpm=-0.3,
        rim_pct=0.24, rim_fg=0.70, mid_pct=0.24, mid_fg=0.37, dunk=0.024, ast3=0.90,
        spd=83, agi=84, vert=80, strg=72, post=62, pdef=84, idef=65, hdiq=82, pot=82, we=87, clu=83, style="two_way"
    ),
    "myles turner": dict(
        ppg=13.5, rpg=5.8, apg=1.5, spg=0.7, bpg=1.7, tp3=0.375, ft=0.755, tpar=0.55, ftr=0.29,
        ast_pct=7.4, usg=19.8, orb_pct=4.8, drb_pct=19.2, stl_pct=1.2, blk_pct=5.9, obpm=-0.3, dbpm=0.2,
        rim_pct=0.16, rim_fg=0.73, mid_pct=0.12, mid_fg=0.39, dunk=0.036, ast3=0.98,
        spd=71, agi=73, vert=78, strg=84, post=74, pdef=71, idef=89, hdiq=84, pot=81, we=88, clu=77, style="stretch_big"
    ),
    "jrue holiday": dict(
        ppg=13.8, rpg=4.3, apg=4.9, spg=1.1, bpg=0.3, tp3=0.382, ft=0.870, tpar=0.52, ftr=0.14,
        ast_pct=25.0, usg=19.8, orb_pct=4.5, drb_pct=11.8, stl_pct=1.6, blk_pct=1.0, obpm=1.3, dbpm=0.3,
        rim_pct=0.16, rim_fg=0.61, mid_pct=0.11, mid_fg=0.45, dunk=0.002, ast3=0.62,
        spd=75, agi=80, vert=70, strg=85, post=76, pdef=89, idef=79, hdiq=93, pot=80, we=95, clu=86, style="3nd"
    ),
    "cameron johnson": dict(
        ppg=14.6, rpg=4.2, apg=2.6, spg=0.8, bpg=0.4, tp3=0.402, ft=0.865, tpar=0.55, ftr=0.24,
        ast_pct=13.0, usg=18.2, orb_pct=3.2, drb_pct=11.8, stl_pct=1.3, blk_pct=1.2, obpm=1.5, dbpm=-0.6,
        rim_pct=0.19, rim_fg=0.76, mid_pct=0.12, mid_fg=0.37, dunk=0.043, ast3=0.96,
        spd=78, agi=79, vert=77, strg=76, post=62, pdef=79, idef=72, hdiq=85, pot=81, we=90, clu=81, style="shooter"
    ),
    "naz reid": dict(
        ppg=14.4, rpg=6.6, apg=2.2, spg=0.9, bpg=0.9, tp3=0.362, ft=0.750, tpar=0.48, ftr=0.16,
        ast_pct=12.4, usg=22.8, orb_pct=4.8, drb_pct=21.2, stl_pct=1.6, blk_pct=2.9, obpm=0.0, dbpm=0.7,
        rim_pct=0.15, rim_fg=0.70, mid_pct=0.09, mid_fg=0.35, dunk=0.027, ast3=0.91,
        spd=76, agi=78, vert=78, strg=86, post=78, pdef=75, idef=82, hdiq=82, pot=82, we=90, clu=81, style="stretch_big"
    ),
    "andrew wiggins": dict(
        ppg=15.4, rpg=4.6, apg=2.5, spg=1.0, bpg=0.8, tp3=0.382, ft=0.770, tpar=0.43, ftr=0.23,
        ast_pct=12.5, usg=21.0, orb_pct=5.4, drb_pct=11.0, stl_pct=1.6, blk_pct=2.6, obpm=0.6, dbpm=0.0,
        rim_pct=0.20, rim_fg=0.65, mid_pct=0.15, mid_fg=0.42, dunk=0.028, ast3=0.94,
        spd=83, agi=84, vert=86, strg=78, post=68, pdef=85, idef=75, hdiq=81, pot=80, we=81, clu=79, style="two_way"
    ),
    "kristaps porzingis": dict(
        ppg=18.2, rpg=6.1, apg=2.3, spg=0.7, bpg=1.4, tp3=0.375, ft=0.825, tpar=0.44, ftr=0.38,
        ast_pct=11.5, usg=25.5, orb_pct=6.1, drb_pct=19.2, stl_pct=1.2, blk_pct=5.1, obpm=3.2, dbpm=1.1,
        rim_pct=0.24, rim_fg=0.74, mid_pct=0.20, mid_fg=0.45, dunk=0.085, ast3=0.95,
        spd=68, agi=69, vert=77, strg=81, post=84, pdef=69, idef=91, hdiq=86, pot=83, we=86, clu=82, style="stretch_big"
    ),
    "toumani camara": dict(
        ppg=12.0, rpg=5.4, apg=2.2, spg=1.3, bpg=0.5, tp3=0.371, ft=0.715, tpar=0.62, ftr=0.16,
        ast_pct=9.6, usg=15.8, orb_pct=5.5, drb_pct=11.6, stl_pct=1.8, blk_pct=1.6, obpm=-0.9, dbpm=0.3,
        rim_pct=0.18, rim_fg=0.70, mid_pct=0.02, mid_fg=0.45, dunk=0.043, ast3=0.92,
        spd=83, agi=87, vert=83, strg=82, post=60, pdef=92, idef=82, hdiq=87, pot=82, we=94, clu=77, style="3nd"
    ),
    "brandin podziemski": dict(
        ppg=14.4, rpg=5.0, apg=3.7, spg=1.1, bpg=0.3, tp3=0.384, ft=0.755, tpar=0.51, ftr=0.26,
        ast_pct=18.8, usg=19.5, orb_pct=3.8, drb_pct=15.8, stl_pct=1.7, blk_pct=0.8, obpm=0.7, dbpm=0.1,
        rim_pct=0.13, rim_fg=0.70, mid_pct=0.18, mid_fg=0.42, dunk=0.007, ast3=0.86,
        spd=80, agi=83, vert=75, strg=77, post=62, pdef=81, idef=68, hdiq=89, pot=84, we=94, clu=81, style="two_way"
    ),
    "ajay mitchell": dict(
        ppg=15.0, rpg=3.4, apg=3.8, spg=1.1, bpg=0.3, tp3=0.344, ft=0.850, tpar=0.27, ftr=0.26,
        ast_pct=20.3, usg=22.9, orb_pct=2.9, drb_pct=10.4, stl_pct=2.0, blk_pct=1.2, obpm=0.2, dbpm=1.0,
        rim_pct=0.23, rim_fg=0.67, mid_pct=0.17, mid_fg=0.48, dunk=0.007, ast3=0.81,
        spd=84, agi=87, vert=78, strg=76, post=62, pdef=84, idef=68, hdiq=86, pot=85, we=92, clu=80, style="combo"
    ),
    "christian braun": dict(
        ppg=13.5, rpg=4.9, apg=2.6, spg=1.0, bpg=0.4, tp3=0.355, ft=0.805, tpar=0.37, ftr=0.24,
        ast_pct=11.0, usg=15.4, orb_pct=4.4, drb_pct=12.0, stl_pct=1.6, blk_pct=1.0, obpm=-0.1, dbpm=-0.4,
        rim_pct=0.35, rim_fg=0.76, mid_pct=0.06, mid_fg=0.34, dunk=0.084, ast3=0.92,
        spd=86, agi=86, vert=88, strg=81, post=62, pdef=85, idef=72, hdiq=85, pot=82, we=93, clu=79, style="slasher"
    ),
    "nic claxton": dict(
        ppg=11.3, rpg=7.2, apg=3.0, spg=0.8, bpg=1.3, tp3=0.120, ft=0.580, tpar=0.03, ftr=0.34,
        ast_pct=18.0, usg=17.0, orb_pct=9.4, drb_pct=21.6, stl_pct=1.3, blk_pct=4.5, obpm=-0.2, dbpm=1.0,
        rim_pct=0.53, rim_fg=0.70, mid_pct=0.07, mid_fg=0.34, dunk=0.232, ast3=0.99,
        spd=79, agi=82, vert=86, strg=78, post=66, pdef=84, idef=89, hdiq=84, pot=81, we=86, clu=73, style="anchor"
    ),
    "moussa diabate": dict(
        ppg=9.2, rpg=9.2, apg=2.0, spg=0.9, bpg=1.0, tp3=0.100, ft=0.665, tpar=0.00, ftr=0.46,
        ast_pct=10.5, usg=12.4, orb_pct=17.6, drb_pct=20.8, stl_pct=1.7, blk_pct=3.3, obpm=0.7, dbpm=0.8,
        rim_pct=0.69, rim_fg=0.75, mid_pct=0.04, mid_fg=0.20, dunk=0.335, ast3=0.99,
        spd=79, agi=82, vert=87, strg=84, post=64, pdef=81, idef=85, hdiq=82, pot=82, we=94, clu=73, style="energy_big"
    ),
    "neemias queta": dict(
        ppg=10.4, rpg=8.4, apg=1.7, spg=0.8, bpg=1.3, tp3=0.180, ft=0.705, tpar=0.04, ftr=0.35,
        ast_pct=9.3, usg=14.8, orb_pct=13.4, drb_pct=22.7, stl_pct=1.6, blk_pct=5.2, obpm=0.9, dbpm=2.0,
        rim_pct=0.54, rim_fg=0.75, mid_pct=0.05, mid_fg=0.30, dunk=0.230, ast3=0.99,
        spd=72, agi=73, vert=82, strg=90, post=70, pdef=71, idef=89, hdiq=83, pot=81, we=91, clu=73, style="anchor"
    ),
    "cam spencer": dict(
        ppg=13.5, rpg=2.8, apg=5.8, spg=0.9, bpg=0.2, tp3=0.468, ft=0.930, tpar=0.55, ftr=0.24,
        ast_pct=33.6, usg=18.2, orb_pct=2.8, drb_pct=9.7, stl_pct=1.6, blk_pct=0.6, obpm=3.9, dbpm=-0.3,
        rim_pct=0.06, rim_fg=0.62, mid_pct=0.27, mid_fg=0.50, dunk=0.000, ast3=0.71,
        spd=77, agi=81, vert=67, strg=72, post=54, pdef=75, idef=54, hdiq=90, pot=82, we=95, clu=86, style="shooter"
    ),
    "kel el ware": dict(
        ppg=11.0, rpg=8.6, apg=0.8, spg=0.8, bpg=1.1, tp3=0.365, ft=0.725, tpar=0.33, ftr=0.15,
        ast_pct=5.2, usg=17.8, orb_pct=11.8, drb_pct=28.0, stl_pct=1.5, blk_pct=4.5, obpm=1.2, dbpm=0.3,
        rim_pct=0.45, rim_fg=0.70, mid_pct=0.03, mid_fg=0.40, dunk=0.230, ast3=0.99,
        spd=78, agi=79, vert=88, strg=81, post=70, pdef=74, idef=86, hdiq=80, pot=86, we=86, clu=74, style="anchor"
    ),
    "kelel ware": dict(
        ppg=11.0, rpg=8.6, apg=0.8, spg=0.8, bpg=1.1, tp3=0.365, ft=0.725, tpar=0.33, ftr=0.15,
        ast_pct=5.2, usg=17.8, orb_pct=11.8, drb_pct=28.0, stl_pct=1.5, blk_pct=4.5, obpm=1.2, dbpm=0.3,
        rim_pct=0.45, rim_fg=0.70, mid_pct=0.03, mid_fg=0.40, dunk=0.230, ast3=0.99,
        spd=78, agi=79, vert=88, strg=81, post=70, pdef=74, idef=86, hdiq=80, pot=86, we=86, clu=74, style="anchor"
    ),
    "dayron sharpe": dict(
        ppg=9.6, rpg=7.2, apg=2.5, spg=1.1, bpg=0.7, tp3=0.285, ft=0.690, tpar=0.12, ftr=0.37,
        ast_pct=21.0, usg=17.8, orb_pct=17.2, drb_pct=22.5, stl_pct=2.6, blk_pct=3.5, obpm=0.9, dbpm=1.1,
        rim_pct=0.61, rim_fg=0.69, mid_pct=0.01, mid_fg=0.20, dunk=0.180, ast3=0.99,
        spd=73, agi=74, vert=78, strg=91, post=74, pdef=72, idef=85, hdiq=84, pot=82, we=91, clu=74, style="energy_big"
    ),
    "mark williams": dict(
        ppg=13.2, rpg=8.9, apg=1.5, spg=0.8, bpg=1.0, tp3=0.100, ft=0.782, tpar=0.00, ftr=0.38,
        ast_pct=9.8, usg=19.0, orb_pct=13.2, drb_pct=25.8, stl_pct=1.7, blk_pct=4.0, obpm=1.9, dbpm=0.7,
        rim_pct=0.63, rim_fg=0.73, mid_pct=0.06, mid_fg=0.52, dunk=0.304, ast3=0.99,
        spd=73, agi=74, vert=82, strg=89, post=75, pdef=69, idef=87, hdiq=82, pot=84, we=86, clu=74, style="anchor"
    ),
    "dylan harper": dict(
        ppg=14.6, rpg=4.1, apg=4.1, spg=0.8, bpg=0.2, tp3=0.330, ft=0.795, tpar=0.26, ftr=0.20,
        ast_pct=24.5, usg=22.8, orb_pct=3.8, drb_pct=12.4, stl_pct=1.7, blk_pct=1.1, obpm=0.8, dbpm=0.7,
        rim_pct=0.38, rim_fg=0.72, mid_pct=0.16, mid_fg=0.43, dunk=0.042, ast3=0.89,
        spd=84, agi=86, vert=82, strg=82, post=70, pdef=82, idef=68, hdiq=84, pot=90, we=91, clu=82, style="slasher"
    ),
    "vj edgecombe": dict(
        ppg=15.3, rpg=5.7, apg=4.3, spg=1.5, bpg=0.5, tp3=0.348, ft=0.815, tpar=0.41, ftr=0.17,
        ast_pct=18.4, usg=19.2, orb_pct=4.7, drb_pct=13.4, stl_pct=2.1, blk_pct=1.4, obpm=-0.6, dbpm=0.2,
        rim_pct=0.25, rim_fg=0.66, mid_pct=0.18, mid_fg=0.40, dunk=0.080, ast3=0.83,
        spd=91, agi=91, vert=94, strg=77, post=58, pdef=85, idef=68, hdiq=82, pot=89, we=91, clu=79, style="slasher"
    ),
    "cason wallace": dict(
        ppg=8.6, rpg=3.2, apg=2.6, spg=1.8, bpg=0.4, tp3=0.355, ft=0.805, tpar=0.48, ftr=0.10,
        ast_pct=12.2, usg=13.8, orb_pct=3.7, drb_pct=8.9, stl_pct=3.3, blk_pct=1.6, obpm=-1.7, dbpm=2.8,
        rim_pct=0.27, rim_fg=0.66, mid_pct=0.06, mid_fg=0.38, dunk=0.060, ast3=0.95,
        spd=85, agi=89, vert=83, strg=79, post=56, pdef=93, idef=74, hdiq=88, pot=85, we=92, clu=78, style="3nd"
    ),
    "donte divincenzo": dict(
        ppg=12.4, rpg=4.0, apg=3.6, spg=1.3, bpg=0.4, tp3=0.388, ft=0.765, tpar=0.75, ftr=0.12,
        ast_pct=17.5, usg=18.2, orb_pct=2.8, drb_pct=12.0, stl_pct=2.1, blk_pct=1.2, obpm=0.7, dbpm=0.9,
        rim_pct=0.10, rim_fg=0.58, mid_pct=0.04, mid_fg=0.45, dunk=0.019, ast3=0.91,
        spd=83, agi=85, vert=82, strg=78, post=54, pdef=85, idef=65, hdiq=85, pot=80, we=92, clu=81, style="3nd"
    ),
    "wendell carter jr": dict(
        ppg=11.4, rpg=7.8, apg=2.0, spg=0.8, bpg=0.6, tp3=0.320, ft=0.778, tpar=0.34, ftr=0.38,
        ast_pct=9.8, usg=15.8, orb_pct=8.5, drb_pct=22.0, stl_pct=1.4, blk_pct=2.1, obpm=-1.2, dbpm=0.5,
        rim_pct=0.34, rim_fg=0.81, mid_pct=0.13, mid_fg=0.45, dunk=0.195, ast3=0.99,
        spd=72, agi=74, vert=76, strg=90, post=78, pdef=75, idef=86, hdiq=85, pot=79, we=87, clu=75, style="anchor"
    ),
    "daniel gafford": dict(
        ppg=10.8, rpg=6.9, apg=1.2, spg=0.6, bpg=1.5, tp3=0.050, ft=0.688, tpar=0.01, ftr=0.47,
        ast_pct=8.2, usg=16.5, orb_pct=12.8, drb_pct=20.9, stl_pct=1.4, blk_pct=6.1, obpm=0.9, dbpm=1.4,
        rim_pct=0.63, rim_fg=0.76, mid_pct=0.03, mid_fg=0.50, dunk=0.340, ast3=0.99,
        spd=77, agi=77, vert=87, strg=87, post=68, pdef=72, idef=89, hdiq=81, pot=80, we=88, clu=75, style="anchor"
    ),
    "dereck lively ii": dict(
        ppg=8.8, rpg=7.4, apg=2.1, spg=0.6, bpg=1.6, tp3=0.080, ft=0.630, tpar=0.00, ftr=0.28,
        ast_pct=10.5, usg=13.5, orb_pct=12.5, drb_pct=21.2, stl_pct=1.3, blk_pct=5.6, obpm=0.2, dbpm=1.3,
        rim_pct=0.68, rim_fg=0.75, mid_pct=0.02, mid_fg=0.35, dunk=0.420, ast3=0.99,
        spd=76, agi=78, vert=86, strg=84, post=68, pdef=75, idef=90, hdiq=86, pot=86, we=91, clu=76, style="anchor"
    ),
    "alex sarr": dict(
        ppg=14.6, rpg=7.1, apg=2.5, spg=0.8, bpg=1.7, tp3=0.328, ft=0.690, tpar=0.33, ftr=0.21,
        ast_pct=13.8, usg=22.5, orb_pct=7.4, drb_pct=19.2, stl_pct=1.3, blk_pct=5.5, obpm=-0.5, dbpm=-0.3,
        rim_pct=0.27, rim_fg=0.81, mid_pct=0.10, mid_fg=0.33, dunk=0.125, ast3=0.94,
        spd=79, agi=82, vert=85, strg=77, post=70, pdef=81, idef=88, hdiq=82, pot=88, we=89, clu=76, style="anchor"
    ),
    "matas buzelis": dict(
        ppg=14.2, rpg=5.1, apg=1.8, spg=0.6, bpg=1.2, tp3=0.355, ft=0.825, tpar=0.50, ftr=0.26,
        ast_pct=9.6, usg=21.5, orb_pct=3.6, drb_pct=16.2, stl_pct=0.9, blk_pct=4.1, obpm=-0.9, dbpm=-0.6,
        rim_pct=0.31, rim_fg=0.67, mid_pct=0.04, mid_fg=0.32, dunk=0.092, ast3=0.92,
        spd=82, agi=83, vert=87, strg=75, post=66, pdef=80, idef=81, hdiq=81, pot=87, we=90, clu=78, style="two_way"
    ),
    "keegan murray": dict(
        ppg=13.4, rpg=6.2, apg=1.6, spg=0.9, bpg=1.1, tp3=0.325, ft=0.805, tpar=0.50, ftr=0.14,
        ast_pct=6.5, usg=16.5, orb_pct=5.6, drb_pct=15.0, stl_pct=1.3, blk_pct=2.7, obpm=-0.6, dbpm=-0.4,
        rim_pct=0.12, rim_fg=0.73, mid_pct=0.19, mid_fg=0.39, dunk=0.036, ast3=0.98,
        spd=79, agi=81, vert=79, strg=81, post=70, pdef=84, idef=80, hdiq=84, pot=82, we=89, clu=77, style="3nd"
    ),
    "jalen green": dict(
        ppg=18.2, rpg=4.1, apg=3.0, spg=1.0, bpg=0.3, tp3=0.330, ft=0.785, tpar=0.41, ftr=0.25,
        ast_pct=16.2, usg=26.2, orb_pct=1.9, drb_pct=13.4, stl_pct=1.4, blk_pct=1.1, obpm=-0.2, dbpm=-1.0,
        rim_pct=0.25, rim_fg=0.66, mid_pct=0.18, mid_fg=0.38, dunk=0.087, ast3=0.69,
        spd=91, agi=90, vert=94, strg=69, post=54, pdef=73, idef=54, hdiq=70, pot=83, we=82, clu=79, style="slasher"
    ),
    "shaedon sharpe": dict(
        ppg=18.8, rpg=4.4, apg=2.7, spg=1.1, bpg=0.2, tp3=0.325, ft=0.786, tpar=0.39, ftr=0.23,
        ast_pct=14.6, usg=27.2, orb_pct=3.5, drb_pct=12.6, stl_pct=1.8, blk_pct=0.6, obpm=-0.3, dbpm=-1.1,
        rim_pct=0.24, rim_fg=0.73, mid_pct=0.22, mid_fg=0.36, dunk=0.076, ast3=0.54,
        spd=88, agi=88, vert=98, strg=75, post=60, pdef=75, idef=59, hdiq=73, pot=87, we=84, clu=80, style="slasher"
    ),
    "pj washington": dict(
        ppg=14.2, rpg=7.1, apg=1.8, spg=1.0, bpg=1.0, tp3=0.352, ft=0.725, tpar=0.44, ftr=0.27,
        ast_pct=8.5, usg=19.8, orb_pct=5.2, drb_pct=19.0, stl_pct=1.5, blk_pct=2.8, obpm=-1.1, dbpm=0.0,
        rim_pct=0.21, rim_fg=0.68, mid_pct=0.07, mid_fg=0.40, dunk=0.065, ast3=0.97,
        spd=78, agi=79, vert=80, strg=84, post=73, pdef=83, idef=84, hdiq=82, pot=80, we=87, clu=79, style="3nd"
    ),
    "andrew nembhard": dict(
        ppg=14.0, rpg=2.9, apg=6.3, spg=1.0, bpg=0.2, tp3=0.340, ft=0.815, tpar=0.38, ftr=0.26,
        ast_pct=30.0, usg=20.2, orb_pct=1.6, drb_pct=8.6, stl_pct=1.6, blk_pct=0.4, obpm=-0.6, dbpm=-0.7,
        rim_pct=0.14, rim_fg=0.62, mid_pct=0.29, mid_fg=0.43, dunk=0.003, ast3=0.68,
        spd=81, agi=85, vert=73, strg=77, post=64, pdef=88, idef=66, hdiq=88, pot=82, we=92, clu=85, style="two_way"
    ),
    "davion mitchell": dict(
        ppg=11.4, rpg=2.6, apg=6.8, spg=1.1, bpg=0.3, tp3=0.400, ft=0.695, tpar=0.44, ftr=0.18,
        ast_pct=30.0, usg=15.8, orb_pct=1.8, drb_pct=7.2, stl_pct=1.7, blk_pct=0.9, obpm=-0.4, dbpm=0.0,
        rim_pct=0.24, rim_fg=0.61, mid_pct=0.08, mid_fg=0.47, dunk=0.003, ast3=0.84,
        spd=86, agi=91, vert=79, strg=81, post=54, pdef=91, idef=64, hdiq=85, pot=80, we=93, clu=78, style="3nd"
    ),
    "tari eason": dict(
        ppg=11.4, rpg=6.4, apg=1.5, spg=1.4, bpg=0.7, tp3=0.350, ft=0.768, tpar=0.40, ftr=0.16,
        ast_pct=8.2, usg=19.0, orb_pct=9.4, drb_pct=17.9, stl_pct=2.7, blk_pct=2.4, obpm=-0.4, dbpm=1.4,
        rim_pct=0.30, rim_fg=0.67, mid_pct=0.11, mid_fg=0.25, dunk=0.115, ast3=0.96,
        spd=83, agi=86, vert=86, strg=85, post=66, pdef=89, idef=84, hdiq=84, pot=83, we=93, clu=78, style="3nd"
    ),
    "john collins": dict(
        ppg=14.6, rpg=6.2, apg=1.3, spg=0.9, bpg=0.8, tp3=0.412, ft=0.790, tpar=0.35, ftr=0.26,
        ast_pct=7.1, usg=20.4, orb_pct=6.9, drb_pct=17.6, stl_pct=1.4, blk_pct=2.9, obpm=0.0, dbpm=-0.5,
        rim_pct=0.27, rim_fg=0.77, mid_pct=0.09, mid_fg=0.43, dunk=0.145, ast3=0.99,
        spd=79, agi=79, vert=88, strg=83, post=73, pdef=75, idef=79, hdiq=79, pot=80, we=86, clu=76, style="slasher"
    ),
    "tobias harris": dict(
        ppg=13.7, rpg=5.5, apg=2.4, spg=0.9, bpg=0.6, tp3=0.362, ft=0.865, tpar=0.33, ftr=0.22,
        ast_pct=11.5, usg=18.5, orb_pct=3.4, drb_pct=17.3, stl_pct=1.5, blk_pct=1.9, obpm=0.3, dbpm=0.5,
        rim_pct=0.16, rim_fg=0.64, mid_pct=0.22, mid_fg=0.46, dunk=0.046, ast3=0.94,
        spd=74, agi=75, vert=73, strg=84, post=82, pdef=78, idef=79, hdiq=86, pot=79, we=89, clu=79, style="two_way"
    ),
    "malik monk": dict(
        ppg=14.2, rpg=2.7, apg=4.0, spg=0.7, bpg=0.5, tp3=0.355, ft=0.870, tpar=0.49, ftr=0.19,
        ast_pct=23.5, usg=24.6, orb_pct=1.5, drb_pct=10.3, stl_pct=1.3, blk_pct=1.7, obpm=0.7, dbpm=-1.6,
        rim_pct=0.11, rim_fg=0.71, mid_pct=0.17, mid_fg=0.41, dunk=0.055, ast3=0.76,
        spd=86, agi=86, vert=88, strg=70, post=54, pdef=71, idef=54, hdiq=78, pot=80, we=85, clu=84, style="combo"
    ),
    "deandre ayton": dict(
        ppg=13.0, rpg=8.6, apg=1.2, spg=0.7, bpg=1.0, tp3=0.100, ft=0.655, tpar=0.01, ftr=0.20,
        ast_pct=6.5, usg=18.2, orb_pct=11.2, drb_pct=24.8, stl_pct=1.1, blk_pct=3.0, obpm=0.1, dbpm=-0.6,
        rim_pct=0.48, rim_fg=0.82, mid_pct=0.14, mid_fg=0.44, dunk=0.235, ast3=0.99,
        spd=73, agi=74, vert=80, strg=88, post=80, pdef=70, idef=82, hdiq=76, pot=79, we=74, clu=74, style="post"
    ),
    "devin vassell": dict(
        ppg=14.4, rpg=3.9, apg=2.6, spg=1.2, bpg=0.4, tp3=0.372, ft=0.810, tpar=0.52, ftr=0.18,
        ast_pct=13.5, usg=19.5, orb_pct=1.9, drb_pct=11.5, stl_pct=1.8, blk_pct=1.2, obpm=0.1, dbpm=0.3,
        rim_pct=0.11, rim_fg=0.68, mid_pct=0.27, mid_fg=0.48, dunk=0.034, ast3=0.95,
        spd=82, agi=83, vert=81, strg=74, post=62, pdef=82, idef=67, hdiq=82, pot=82, we=87, clu=80, style="shooter"
    ),
    "dillon brooks": dict(
        ppg=17.4, rpg=3.6, apg=1.9, spg=0.8, bpg=0.2, tp3=0.382, ft=0.815, tpar=0.41, ftr=0.18,
        ast_pct=9.8, usg=23.5, orb_pct=3.3, drb_pct=9.8, stl_pct=1.3, blk_pct=0.4, obpm=-0.7, dbpm=-1.1,
        rim_pct=0.10, rim_fg=0.71, mid_pct=0.33, mid_fg=0.46, dunk=0.008, ast3=0.85,
        spd=79, agi=82, vert=74, strg=86, post=70, pdef=87, idef=77, hdiq=80, pot=79, we=91, clu=78, style="3nd"
    ),
    "jerami grant": dict(
        ppg=16.2, rpg=3.5, apg=2.0, spg=0.7, bpg=0.6, tp3=0.390, ft=0.825, tpar=0.48, ftr=0.38,
        ast_pct=10.5, usg=22.0, orb_pct=2.9, drb_pct=9.6, stl_pct=1.2, blk_pct=2.1, obpm=0.3, dbpm=-0.7,
        rim_pct=0.23, rim_fg=0.66, mid_pct=0.09, mid_fg=0.34, dunk=0.040, ast3=0.99,
        spd=80, agi=80, vert=81, strg=80, post=70, pdef=81, idef=77, hdiq=80, pot=79, we=86, clu=78, style="3nd"
    ),
    "cj mccollum": dict(
        ppg=17.8, rpg=3.4, apg=4.0, spg=0.9, bpg=0.5, tp3=0.370, ft=0.785, tpar=0.44, ftr=0.19,
        ast_pct=20.2, usg=25.5, orb_pct=2.6, drb_pct=9.9, stl_pct=1.3, blk_pct=1.4, obpm=1.4, dbpm=-1.7,
        rim_pct=0.13, rim_fg=0.64, mid_pct=0.23, mid_fg=0.47, dunk=0.002, ast3=0.66,
        spd=76, agi=79, vert=67, strg=72, post=64, pdef=71, idef=54, hdiq=84, pot=78, we=90, clu=84, style="shooter"
    ),
    "reed sheppard": dict(
        ppg=12.8, rpg=2.9, apg=3.4, spg=1.4, bpg=0.6, tp3=0.386, ft=0.805, tpar=0.64, ftr=0.10,
        ast_pct=19.0, usg=21.2, orb_pct=1.6, drb_pct=10.5, stl_pct=2.7, blk_pct=2.2, obpm=1.2, dbpm=1.3,
        rim_pct=0.08, rim_fg=0.72, mid_pct=0.17, mid_fg=0.43, dunk=0.018, ast3=0.79,
        spd=82, agi=85, vert=83, strg=70, post=52, pdef=83, idef=58, hdiq=86, pot=86, we=92, clu=81, style="shooter"
    ),
    "keldon johnson": dict(
        ppg=12.8, rpg=5.1, apg=1.5, spg=0.6, bpg=0.2, tp3=0.335, ft=0.785, tpar=0.34, ftr=0.24,
        ast_pct=9.0, usg=21.2, orb_pct=7.2, drb_pct=16.0, stl_pct=1.2, blk_pct=0.7, obpm=0.7, dbpm=-0.8,
        rim_pct=0.35, rim_fg=0.66, mid_pct=0.01, mid_fg=0.20, dunk=0.035, ast3=0.94,
        spd=81, agi=80, vert=82, strg=87, post=73, pdef=77, idef=75, hdiq=80, pot=79, we=91, clu=78, style="slasher"
    ),
    "santi aldama": dict(
        ppg=13.2, rpg=6.5, apg=2.8, spg=0.8, bpg=0.6, tp3=0.355, ft=0.680, tpar=0.46, ftr=0.20,
        ast_pct=15.4, usg=19.5, orb_pct=6.0, drb_pct=20.2, stl_pct=1.5, blk_pct=2.1, obpm=1.6, dbpm=0.5,
        rim_pct=0.20, rim_fg=0.71, mid_pct=0.09, mid_fg=0.46, dunk=0.044, ast3=0.97,
        spd=76, agi=77, vert=78, strg=79, post=74, pdef=76, idef=80, hdiq=85, pot=82, we=89, clu=77, style="stretch_big"
    ),
    "aaron nesmith": dict(
        ppg=12.6, rpg=4.1, apg=1.6, spg=0.7, bpg=0.4, tp3=0.388, ft=0.855, tpar=0.53, ftr=0.23,
        ast_pct=9.0, usg=18.8, orb_pct=3.5, drb_pct=11.6, stl_pct=1.2, blk_pct=1.5, obpm=-1.0, dbpm=-0.9,
        rim_pct=0.16, rim_fg=0.57, mid_pct=0.14, mid_fg=0.40, dunk=0.029, ast3=0.98,
        spd=81, agi=83, vert=81, strg=80, post=60, pdef=84, idef=72, hdiq=83, pot=79, we=91, clu=78, style="3nd"
    ),
    "luguentz dort": dict(
        ppg=9.2, rpg=3.8, apg=1.4, spg=1.0, bpg=0.4, tp3=0.370, ft=0.745, tpar=0.66, ftr=0.11,
        ast_pct=6.4, usg=14.0, orb_pct=3.8, drb_pct=10.5, stl_pct=1.7, blk_pct=1.6, obpm=-1.9, dbpm=0.8,
        rim_pct=0.18, rim_fg=0.60, mid_pct=0.11, mid_fg=0.42, dunk=0.026, ast3=0.96,
        spd=80, agi=84, vert=80, strg=90, post=60, pdef=93, idef=82, hdiq=85, pot=79, we=94, clu=78, style="3nd"
    ),
    "herbert jones": dict(
        ppg=8.8, rpg=3.6, apg=2.8, spg=1.7, bpg=0.6, tp3=0.320, ft=0.815, tpar=0.49, ftr=0.16,
        ast_pct=11.8, usg=14.6, orb_pct=3.5, drb_pct=9.5, stl_pct=2.6, blk_pct=1.7, obpm=-3.2, dbpm=0.8,
        rim_pct=0.23, rim_fg=0.55, mid_pct=0.08, mid_fg=0.34, dunk=0.050, ast3=0.93,
        spd=83, agi=88, vert=82, strg=77, post=58, pdef=94, idef=81, hdiq=88, pot=80, we=93, clu=76, style="3nd"
    ),
    "herb jones": dict(
        ppg=8.8, rpg=3.6, apg=2.8, spg=1.7, bpg=0.6, tp3=0.320, ft=0.815, tpar=0.49, ftr=0.16,
        ast_pct=11.8, usg=14.6, orb_pct=3.5, drb_pct=9.5, stl_pct=2.6, blk_pct=1.7, obpm=-3.2, dbpm=0.8,
        rim_pct=0.23, rim_fg=0.55, mid_pct=0.08, mid_fg=0.34, dunk=0.050, ast3=0.93,
        spd=83, agi=88, vert=82, strg=77, post=58, pdef=94, idef=81, hdiq=88, pot=80, we=93, clu=76, style="3nd"
    ),
    "grayson allen": dict(
        ppg=14.2, rpg=3.1, apg=3.2, spg=1.1, bpg=0.3, tp3=0.415, ft=0.875, tpar=0.70, ftr=0.24,
        ast_pct=16.5, usg=20.8, orb_pct=2.6, drb_pct=10.1, stl_pct=1.9, blk_pct=1.0, obpm=1.4, dbpm=-0.2,
        rim_pct=0.09, rim_fg=0.77, mid_pct=0.04, mid_fg=0.42, dunk=0.009, ast3=0.81,
        spd=79, agi=81, vert=77, strg=78, post=56, pdef=79, idef=62, hdiq=85, pot=79, we=90, clu=81, style="shooter"
    ),
    "draymond green": dict(
        ppg=8.4, rpg=5.8, apg=5.5, spg=1.1, bpg=0.7, tp3=0.330, ft=0.700, tpar=0.55, ftr=0.20,
        ast_pct=27.0, usg=15.8, orb_pct=3.6, drb_pct=19.6, stl_pct=1.9, blk_pct=2.6, obpm=-2.2, dbpm=1.8,
        rim_pct=0.23, rim_fg=0.65, mid_pct=0.06, mid_fg=0.42, dunk=0.014, ast3=0.99,
        spd=70, agi=75, vert=67, strg=87, post=74, pdef=83, idef=90, hdiq=96, pot=78, we=92, clu=85, style="anchor"
    ),
    "mitchell robinson": dict(
        ppg=6.8, rpg=9.6, apg=0.9, spg=1.1, bpg=1.6, tp3=0.050, ft=0.460, tpar=0.00, ftr=0.48,
        ast_pct=5.5, usg=10.5, orb_pct=22.5, drb_pct=24.5, stl_pct=2.2, blk_pct=6.2, obpm=1.6, dbpm=1.5,
        rim_pct=0.87, rim_fg=0.73, mid_pct=0.00, mid_fg=0.25, dunk=0.490, ast3=0.99,
        spd=72, agi=73, vert=83, strg=90, post=60, pdef=69, idef=92, hdiq=82, pot=79, we=86, clu=72, style="anchor"
    ),
    "isaiah stewart": dict(
        ppg=10.2, rpg=5.8, apg=1.2, spg=0.4, bpg=1.5, tp3=0.345, ft=0.755, tpar=0.28, ftr=0.31,
        ast_pct=8.5, usg=15.6, orb_pct=9.0, drb_pct=18.0, stl_pct=0.7, blk_pct=6.8, obpm=-1.3, dbpm=1.4,
        rim_pct=0.35, rim_fg=0.72, mid_pct=0.04, mid_fg=0.55, dunk=0.100, ast3=0.99,
        spd=75, agi=77, vert=79, strg=92, post=73, pdef=79, idef=90, hdiq=83, pot=80, we=92, clu=76, style="anchor"
    ),
    "robert williams iii": dict(
        ppg=8.5, rpg=8.8, apg=1.5, spg=0.9, bpg=1.8, tp3=0.250, ft=0.680, tpar=0.06, ftr=0.24,
        ast_pct=8.9, usg=13.2, orb_pct=15.0, drb_pct=29.5, stl_pct=1.7, blk_pct=7.5, obpm=1.8, dbpm=2.4,
        rim_pct=0.69, rim_fg=0.74, mid_pct=0.04, mid_fg=0.35, dunk=0.480, ast3=0.99,
        spd=76, agi=78, vert=90, strg=84, post=62, pdef=78, idef=93, hdiq=87, pot=80, we=89, clu=75, style="anchor"
    ),
    "deandre hunter": dict(
        ppg=15.0, rpg=4.2, apg=1.8, spg=0.7, bpg=0.2, tp3=0.365, ft=0.825, tpar=0.49, ftr=0.30,
        ast_pct=9.2, usg=21.2, orb_pct=2.8, drb_pct=13.5, stl_pct=1.2, blk_pct=0.6, obpm=-0.9, dbpm=-1.3,
        rim_pct=0.12, rim_fg=0.61, mid_pct=0.18, mid_fg=0.44, dunk=0.034, ast3=0.91,
        spd=78, agi=79, vert=78, strg=82, post=68, pdef=81, idef=75, hdiq=79, pot=78, we=84, clu=78, style="3nd"
    ),
    "bobby portis": dict(
        ppg=13.4, rpg=7.2, apg=1.8, spg=0.6, bpg=0.3, tp3=0.398, ft=0.765, tpar=0.39, ftr=0.11,
        ast_pct=11.0, usg=23.2, orb_pct=7.2, drb_pct=25.0, stl_pct=1.2, blk_pct=1.2, obpm=1.1, dbpm=-1.1,
        rim_pct=0.12, rim_fg=0.66, mid_pct=0.28, mid_fg=0.42, dunk=0.009, ast3=0.99,
        spd=71, agi=71, vert=73, strg=88, post=84, pdef=69, idef=77, hdiq=80, pot=78, we=90, clu=80, style="stretch_big"
    ),
    "anfernee simons": dict(
        ppg=16.4, rpg=2.5, apg=3.4, spg=0.7, bpg=0.1, tp3=0.376, ft=0.898, tpar=0.59, ftr=0.14,
        ast_pct=18.2, usg=24.0, orb_pct=1.9, drb_pct=8.1, stl_pct=1.1, blk_pct=0.4, obpm=1.3, dbpm=-1.4,
        rim_pct=0.06, rim_fg=0.62, mid_pct=0.19, mid_fg=0.44, dunk=0.002, ast3=0.74,
        spd=84, agi=85, vert=83, strg=67, post=50, pdef=68, idef=49, hdiq=77, pot=79, we=86, clu=81, style="shooter"
    ),
    "jaime jaquez jr": dict(
        ppg=13.8, rpg=4.8, apg=3.8, spg=0.7, bpg=0.2, tp3=0.335, ft=0.755, tpar=0.27, ftr=0.26,
        ast_pct=20.5, usg=21.6, orb_pct=5.2, drb_pct=14.4, stl_pct=1.4, blk_pct=0.8, obpm=0.1, dbpm=-0.5,
        rim_pct=0.26, rim_fg=0.72, mid_pct=0.11, mid_fg=0.42, dunk=0.028, ast3=0.96,
        spd=79, agi=81, vert=80, strg=84, post=80, pdef=81, idef=76, hdiq=86, pot=82, we=92, clu=80, style="slasher"
    ),
    "saddiq bey": dict(
        ppg=16.0, rpg=5.0, apg=2.5, spg=0.8, bpg=0.2, tp3=0.355, ft=0.845, tpar=0.46, ftr=0.29,
        ast_pct=12.4, usg=21.0, orb_pct=4.9, drb_pct=13.4, stl_pct=1.4, blk_pct=0.5, obpm=1.7, dbpm=-1.8,
        rim_pct=0.22, rim_fg=0.62, mid_pct=0.12, mid_fg=0.36, dunk=0.043, ast3=0.92,
        spd=77, agi=77, vert=76, strg=84, post=73, pdef=75, idef=73, hdiq=82, pot=79, we=89, clu=79, style="shooter"
    ),
    "bennedict mathurin": dict(
        ppg=16.8, rpg=5.3, apg=2.2, spg=0.7, bpg=0.2, tp3=0.320, ft=0.855, tpar=0.35, ftr=0.45,
        ast_pct=10.6, usg=24.2, orb_pct=4.2, drb_pct=15.9, stl_pct=1.2, blk_pct=0.8, obpm=-1.2, dbpm=-1.4,
        rim_pct=0.24, rim_fg=0.68, mid_pct=0.21, mid_fg=0.39, dunk=0.045, ast3=0.75,
        spd=84, agi=83, vert=86, strg=82, post=66, pdef=75, idef=67, hdiq=74, pot=82, we=86, clu=80, style="slasher"
    ),
    "jonathan kuminga": dict(
        ppg=13.8, rpg=5.2, apg=2.4, spg=0.8, bpg=0.5, tp3=0.345, ft=0.680, tpar=0.32, ftr=0.37,
        ast_pct=13.0, usg=22.5, orb_pct=5.0, drb_pct=14.4, stl_pct=1.4, blk_pct=1.8, obpm=-0.9, dbpm=0.2,
        rim_pct=0.33, rim_fg=0.66, mid_pct=0.10, mid_fg=0.38, dunk=0.128, ast3=0.95,
        spd=87, agi=86, vert=94, strg=85, post=72, pdef=81, idef=77, hdiq=74, pot=83, we=80, clu=77, style="slasher"
    ),
    "jordan poole": dict(
        ppg=15.8, rpg=2.4, apg=3.6, spg=0.9, bpg=0.4, tp3=0.365, ft=0.868, tpar=0.59, ftr=0.24,
        ast_pct=21.0, usg=26.5, orb_pct=1.5, drb_pct=9.0, stl_pct=1.6, blk_pct=1.0, obpm=0.5, dbpm=-1.6,
        rim_pct=0.16, rim_fg=0.69, mid_pct=0.07, mid_fg=0.20, dunk=0.006, ast3=0.69,
        spd=85, agi=86, vert=78, strg=66, post=52, pdef=66, idef=47, hdiq=71, pot=79, we=78, clu=80, style="combo"
    ),
    "quentin grimes": dict(
        ppg=14.0, rpg=3.9, apg=3.1, spg=1.0, bpg=0.4, tp3=0.365, ft=0.810, tpar=0.52, ftr=0.32,
        ast_pct=16.0, usg=20.0, orb_pct=2.7, drb_pct=12.0, stl_pct=1.5, blk_pct=1.0, obpm=0.3, dbpm=-0.7,
        rim_pct=0.23, rim_fg=0.77, mid_pct=0.09, mid_fg=0.31, dunk=0.056, ast3=0.87,
        spd=83, agi=85, vert=82, strg=77, post=58, pdef=84, idef=68, hdiq=82, pot=80, we=89, clu=78, style="3nd"
    ),
    "collin sexton": dict(
        ppg=16.2, rpg=2.4, apg=3.6, spg=0.9, bpg=0.1, tp3=0.382, ft=0.858, tpar=0.37, ftr=0.33,
        ast_pct=23.0, usg=26.2, orb_pct=3.1, drb_pct=7.3, stl_pct=1.8, blk_pct=0.5, obpm=1.4, dbpm=-1.2,
        rim_pct=0.24, rim_fg=0.64, mid_pct=0.11, mid_fg=0.50, dunk=0.006, ast3=0.84,
        spd=90, agi=90, vert=83, strg=74, post=54, pdef=75, idef=52, hdiq=77, pot=79, we=94, clu=80, style="slasher"
    ),
    "rui hachimura": dict(
        ppg=12.6, rpg=4.5, apg=1.2, spg=0.7, bpg=0.3, tp3=0.425, ft=0.725, tpar=0.44, ftr=0.16,
        ast_pct=5.8, usg=16.6, orb_pct=3.4, drb_pct=13.5, stl_pct=1.1, blk_pct=1.1, obpm=-0.4, dbpm=-1.1,
        rim_pct=0.16, rim_fg=0.71, mid_pct=0.28, mid_fg=0.49, dunk=0.063, ast3=0.96,
        spd=78, agi=76, vert=80, strg=86, post=78, pdef=74, idef=77, hdiq=79, pot=78, we=86, clu=77, style="shooter"
    ),
    "naji marshall": dict(
        ppg=13.8, rpg=4.7, apg=3.1, spg=1.1, bpg=0.2, tp3=0.295, ft=0.780, tpar=0.29, ftr=0.31,
        ast_pct=15.8, usg=20.0, orb_pct=3.8, drb_pct=14.0, stl_pct=1.8, blk_pct=0.4, obpm=-0.6, dbpm=-0.1,
        rim_pct=0.21, rim_fg=0.74, mid_pct=0.16, mid_fg=0.41, dunk=0.014, ast3=0.93,
        spd=81, agi=82, vert=79, strg=85, post=73, pdef=85, idef=79, hdiq=84, pot=79, we=91, clu=78, style="two_way"
    ),
    "derrick jones jr": dict(
        ppg=10.2, rpg=3.5, apg=1.2, spg=0.9, bpg=0.8, tp3=0.382, ft=0.740, tpar=0.42, ftr=0.24,
        ast_pct=6.2, usg=15.5, orb_pct=5.6, drb_pct=10.4, stl_pct=1.8, blk_pct=2.7, obpm=-0.5, dbpm=0.1,
        rim_pct=0.33, rim_fg=0.72, mid_pct=0.04, mid_fg=0.27, dunk=0.145, ast3=0.99,
        spd=85, agi=86, vert=96, strg=75, post=55, pdef=86, idef=78, hdiq=82, pot=78, we=89, clu=75, style="slasher"
    ),
    "sam hauser": dict(
        ppg=9.0, rpg=3.5, apg=1.3, spg=0.6, bpg=0.3, tp3=0.412, ft=0.880, tpar=0.84, ftr=0.03,
        ast_pct=7.0, usg=14.5, orb_pct=3.2, drb_pct=13.3, stl_pct=1.1, blk_pct=1.1, obpm=0.8, dbpm=0.0,
        rim_pct=0.06, rim_fg=0.76, mid_pct=0.06, mid_fg=0.50, dunk=0.002, ast3=0.98,
        spd=75, agi=77, vert=70, strg=76, post=55, pdef=78, idef=70, hdiq=85, pot=78, we=91, clu=79, style="shooter"
    ),
    "isaiah joe": dict(
        ppg=11.4, rpg=2.5, apg=1.8, spg=0.8, bpg=0.2, tp3=0.412, ft=0.865, tpar=0.76, ftr=0.17,
        ast_pct=10.5, usg=18.0, orb_pct=2.5, drb_pct=10.1, stl_pct=1.6, blk_pct=0.7, obpm=1.6, dbpm=0.2,
        rim_pct=0.08, rim_fg=0.62, mid_pct=0.11, mid_fg=0.55, dunk=0.020, ast3=0.91,
        spd=81, agi=83, vert=77, strg=67, post=50, pdef=79, idef=55, hdiq=84, pot=79, we=91, clu=79, style="shooter"
    ),
    "duncan robinson": dict(
        ppg=12.4, rpg=2.4, apg=2.2, spg=0.7, bpg=0.2, tp3=0.398, ft=0.815, tpar=0.76, ftr=0.15,
        ast_pct=11.5, usg=17.4, orb_pct=1.4, drb_pct=9.1, stl_pct=1.1, blk_pct=0.8, obpm=0.4, dbpm=-0.4,
        rim_pct=0.08, rim_fg=0.78, mid_pct=0.04, mid_fg=0.52, dunk=0.010, ast3=0.97,
        spd=76, agi=78, vert=69, strg=72, post=52, pdef=73, idef=60, hdiq=84, pot=77, we=90, clu=79, style="shooter"
    ),
    "luke kennard": dict(
        ppg=8.8, rpg=2.5, apg=2.5, spg=0.7, bpg=0.1, tp3=0.448, ft=0.905, tpar=0.63, ftr=0.15,
        ast_pct=15.0, usg=14.4, orb_pct=2.2, drb_pct=10.4, stl_pct=1.5, blk_pct=0.4, obpm=0.5, dbpm=0.0,
        rim_pct=0.08, rim_fg=0.70, mid_pct=0.20, mid_fg=0.63, dunk=0.000, ast3=0.97,
        spd=74, agi=77, vert=66, strg=72, post=54, pdef=72, idef=54, hdiq=86, pot=77, we=90, clu=80, style="shooter"
    ),
    "klay thompson": dict(
        ppg=12.9, rpg=2.5, apg=1.8, spg=0.5, bpg=0.4, tp3=0.388, ft=0.840, tpar=0.72, ftr=0.08,
        ast_pct=10.2, usg=22.4, orb_pct=1.6, drb_pct=9.6, stl_pct=1.0, blk_pct=1.3, obpm=0.4, dbpm=-1.5,
        rim_pct=0.05, rim_fg=0.65, mid_pct=0.17, mid_fg=0.37, dunk=0.000, ast3=0.93,
        spd=70, agi=72, vert=65, strg=78, post=66, pdef=74, idef=66, hdiq=84, pot=77, we=89, clu=84, style="shooter"
    ),
    "nikola vucevic": dict(
        ppg=14.8, rpg=8.6, apg=3.2, spg=0.7, bpg=0.6, tp3=0.365, ft=0.818, tpar=0.36, ftr=0.12,
        ast_pct=17.0, usg=21.6, orb_pct=7.6, drb_pct=24.2, stl_pct=1.1, blk_pct=2.0, obpm=1.4, dbpm=-0.1,
        rim_pct=0.18, rim_fg=0.70, mid_pct=0.14, mid_fg=0.42, dunk=0.017, ast3=0.98,
        spd=63, agi=63, vert=63, strg=90, post=88, pdef=62, idef=76, hdiq=85, pot=77, we=87, clu=78, style="post"
    ),
    "tj mcconnell": dict(
        ppg=9.3, rpg=2.3, apg=4.8, spg=1.1, bpg=0.2, tp3=0.310, ft=0.805, tpar=0.09, ftr=0.09,
        ast_pct=43.0, usg=23.2, orb_pct=3.0, drb_pct=12.0, stl_pct=2.8, blk_pct=1.0, obpm=1.4, dbpm=0.4,
        rim_pct=0.18, rim_fg=0.60, mid_pct=0.48, mid_fg=0.51, dunk=0.000, ast3=0.95,
        spd=82, agi=88, vert=68, strg=72, post=64, pdef=84, idef=55, hdiq=91, pot=78, we=97, clu=81, style="playmaker"
    ),
    "tre jones": dict(
        ppg=11.6, rpg=2.9, apg=5.0, spg=1.1, bpg=0.2, tp3=0.305, ft=0.835, tpar=0.21, ftr=0.33,
        ast_pct=29.2, usg=17.5, orb_pct=2.8, drb_pct=10.0, stl_pct=1.9, blk_pct=0.6, obpm=0.8, dbpm=0.4,
        rim_pct=0.48, rim_fg=0.70, mid_pct=0.07, mid_fg=0.42, dunk=0.001, ast3=0.84,
        spd=84, agi=86, vert=73, strg=71, post=54, pdef=82, idef=56, hdiq=89, pot=79, we=93, clu=78, style="playmaker"
    ),
    "obi toppin": dict(
        ppg=11.0, rpg=4.2, apg=1.8, spg=0.6, bpg=0.3, tp3=0.355, ft=0.835, tpar=0.49, ftr=0.19,
        ast_pct=11.5, usg=19.8, orb_pct=4.5, drb_pct=17.5, stl_pct=1.3, blk_pct=1.5, obpm=1.6, dbpm=-0.2,
        rim_pct=0.35, rim_fg=0.83, mid_pct=0.02, mid_fg=0.50, dunk=0.115, ast3=0.88,
        spd=84, agi=82, vert=94, strg=81, post=66, pdef=75, idef=75, hdiq=79, pot=79, we=87, clu=76, style="slasher"
    ),
    "sandro mamukelashvili": dict(
        ppg=10.6, rpg=4.8, apg=1.9, spg=0.8, bpg=0.5, tp3=0.375, ft=0.750, tpar=0.48, ftr=0.24,
        ast_pct=12.4, usg=18.8, orb_pct=6.9, drb_pct=18.8, stl_pct=1.8, blk_pct=2.3, obpm=1.7, dbpm=0.5,
        rim_pct=0.30, rim_fg=0.70, mid_pct=0.04, mid_fg=0.55, dunk=0.068, ast3=0.99,
        spd=75, agi=77, vert=76, strg=83, post=76, pdef=75, idef=79, hdiq=86, pot=79, we=91, clu=76, style="stretch_big"
    ),
    "goga bitadze": dict(
        ppg=8.4, rpg=6.8, apg=1.8, spg=0.7, bpg=1.4, tp3=0.150, ft=0.690, tpar=0.06, ftr=0.41,
        ast_pct=13.5, usg=13.8, orb_pct=14.2, drb_pct=23.0, stl_pct=1.7, blk_pct=6.2, obpm=0.2, dbpm=2.4,
        rim_pct=0.84, rim_fg=0.69, mid_pct=0.01, mid_fg=0.30, dunk=0.415, ast3=0.99,
        spd=70, agi=71, vert=78, strg=88, post=72, pdef=70, idef=91, hdiq=85, pot=79, we=89, clu=73, style="anchor"
    ),
    "luke kornet": dict(
        ppg=6.8, rpg=5.6, apg=1.5, spg=0.5, bpg=1.1, tp3=0.100, ft=0.745, tpar=0.00, ftr=0.38,
        ast_pct=11.3, usg=10.8, orb_pct=14.5, drb_pct=16.5, stl_pct=1.2, blk_pct=4.5, obpm=1.6, dbpm=1.9,
        rim_pct=0.80, rim_fg=0.67, mid_pct=0.03, mid_fg=0.40, dunk=0.350, ast3=0.99,
        spd=67, agi=69, vert=76, strg=86, post=68, pdef=69, idef=89, hdiq=87, pot=78, we=92, clu=74, style="anchor"
    ),
    "moritz wagner": dict(
        ppg=12.4, rpg=4.8, apg=1.4, spg=0.8, bpg=0.4, tp3=0.370, ft=0.750, tpar=0.31, ftr=0.38,
        ast_pct=11.4, usg=22.4, orb_pct=9.2, drb_pct=19.3, stl_pct=1.4, blk_pct=1.4, obpm=1.6, dbpm=0.2,
        rim_pct=0.43, rim_fg=0.68, mid_pct=0.02, mid_fg=0.40, dunk=0.054, ast3=0.90,
        spd=73, agi=74, vert=73, strg=86, post=80, pdef=70, idef=78, hdiq=84, pot=78, we=91, clu=78, style="stretch_big"
    ),
    "brook lopez": dict(
        ppg=10.4, rpg=4.2, apg=1.5, spg=0.6, bpg=1.5, tp3=0.372, ft=0.785, tpar=0.53, ftr=0.15,
        ast_pct=8.2, usg=16.6, orb_pct=4.1, drb_pct=14.1, stl_pct=1.2, blk_pct=5.2, obpm=-0.5, dbpm=0.4,
        rim_pct=0.15, rim_fg=0.70, mid_pct=0.12, mid_fg=0.42, dunk=0.030, ast3=0.99,
        spd=57, agi=58, vert=64, strg=92, post=79, pdef=60, idef=91, hdiq=88, pot=76, we=91, clu=78, style="anchor"
    ),
    "al horford": dict(
        ppg=8.2, rpg=5.4, apg=2.3, spg=0.6, bpg=1.0, tp3=0.355, ft=0.865, tpar=0.65, ftr=0.08,
        ast_pct=14.0, usg=15.0, orb_pct=5.1, drb_pct=19.8, stl_pct=1.3, blk_pct=3.8, obpm=0.2, dbpm=1.2,
        rim_pct=0.11, rim_fg=0.55, mid_pct=0.08, mid_fg=0.36, dunk=0.029, ast3=0.99,
        spd=62, agi=65, vert=64, strg=87, post=77, pdef=73, idef=86, hdiq=93, pot=75, we=94, clu=83, style="stretch_big"
    ),
    "collin gillespie": dict(
        ppg=12.4, rpg=4.0, apg=4.5, spg=1.2, bpg=0.2, tp3=0.395, ft=0.875, tpar=0.69, ftr=0.10,
        ast_pct=23.3, usg=18.7, orb_pct=4.2, drb_pct=12.0, stl_pct=2.1, blk_pct=0.7, obpm=1.9, dbpm=0.6,
        rim_pct=0.06, rim_fg=0.62, mid_pct=0.16, mid_fg=0.45, dunk=0.000, ast3=0.79,
        spd=80, agi=84, vert=71, strg=74, post=54, pdef=82, idef=58, hdiq=89, pot=80, we=94, clu=81, style="shooter"
    ),
    "jaylon tyson": dict(
        ppg=12.6, rpg=5.0, apg=2.2, spg=0.8, bpg=0.4, tp3=0.405, ft=0.740, tpar=0.48, ftr=0.16,
        ast_pct=11.6, usg=19.3, orb_pct=7.3, drb_pct=13.6, stl_pct=1.5, blk_pct=1.5, obpm=0.3, dbpm=-0.5,
        rim_pct=0.26, rim_fg=0.58, mid_pct=0.07, mid_fg=0.43, dunk=0.045, ast3=0.95,
        spd=81, agi=82, vert=80, strg=81, post=66, pdef=81, idef=72, hdiq=82, pot=82, we=90, clu=77, style="two_way"
    ),
    "peyton watson": dict(
        ppg=12.4, rpg=4.4, apg=1.9, spg=0.8, bpg=1.2, tp3=0.365, ft=0.720, tpar=0.36, ftr=0.32,
        ast_pct=9.0, usg=18.4, orb_pct=3.6, drb_pct=13.6, stl_pct=1.5, blk_pct=4.2, obpm=-1.3, dbpm=-0.1,
        rim_pct=0.27, rim_fg=0.66, mid_pct=0.14, mid_fg=0.42, dunk=0.082, ast3=0.98,
        spd=85, agi=87, vert=90, strg=75, post=60, pdef=87, idef=84, hdiq=83, pot=83, we=90, clu=76, style="3nd"
    ),
    "sam merrill": dict(
        ppg=11.6, rpg=2.5, apg=2.3, spg=0.7, bpg=0.1, tp3=0.405, ft=0.860, tpar=0.78, ftr=0.12,
        ast_pct=11.5, usg=16.5, orb_pct=2.4, drb_pct=8.6, stl_pct=1.4, blk_pct=0.6, obpm=0.6, dbpm=-0.4,
        rim_pct=0.10, rim_fg=0.78, mid_pct=0.08, mid_fg=0.42, dunk=0.000, ast3=0.94,
        spd=76, agi=79, vert=69, strg=72, post=50, pdef=76, idef=55, hdiq=85, pot=77, we=91, clu=79, style="shooter"
    ),
    "moses moody": dict(
        ppg=11.4, rpg=3.1, apg=1.5, spg=0.9, bpg=0.5, tp3=0.390, ft=0.780, tpar=0.64, ftr=0.22,
        ast_pct=8.8, usg=18.0, orb_pct=3.5, drb_pct=10.2, stl_pct=1.8, blk_pct=1.9, obpm=-0.2, dbpm=-0.2,
        rim_pct=0.13, rim_fg=0.75, mid_pct=0.08, mid_fg=0.35, dunk=0.020, ast3=0.96,
        spd=80, agi=82, vert=80, strg=79, post=62, pdef=83, idef=71, hdiq=83, pot=81, we=91, clu=78, style="3nd"
    ),
    "kelly oubre jr": dict(
        ppg=14.4, rpg=5.3, apg=1.7, spg=1.4, bpg=0.5, tp3=0.340, ft=0.760, tpar=0.42, ftr=0.26,
        ast_pct=7.5, usg=18.8, orb_pct=4.1, drb_pct=14.6, stl_pct=2.1, blk_pct=1.5, obpm=-1.5, dbpm=-0.3,
        rim_pct=0.24, rim_fg=0.69, mid_pct=0.08, mid_fg=0.40, dunk=0.070, ast3=0.96,
        spd=83, agi=83, vert=85, strg=77, post=62, pdef=82, idef=73, hdiq=77, pot=78, we=86, clu=77, style="slasher"
    ),
    "julian champagnie": dict(
        ppg=10.6, rpg=4.9, apg=1.4, spg=0.8, bpg=0.5, tp3=0.378, ft=0.865, tpar=0.76, ftr=0.17,
        ast_pct=7.6, usg=15.6, orb_pct=3.5, drb_pct=16.5, stl_pct=1.4, blk_pct=1.6, obpm=0.1, dbpm=0.4,
        rim_pct=0.14, rim_fg=0.78, mid_pct=0.02, mid_fg=0.33, dunk=0.035, ast3=0.98,
        spd=79, agi=80, vert=78, strg=79, post=58, pdef=81, idef=72, hdiq=83, pot=79, we=90, clu=77, style="3nd"
    ),
    "ty jerome": dict(
        ppg=17.4, rpg=2.9, apg=4.6, spg=1.1, bpg=0.2, tp3=0.402, ft=0.885, tpar=0.40, ftr=0.24,
        ast_pct=24.5, usg=24.2, orb_pct=3.5, drb_pct=9.2, stl_pct=2.2, blk_pct=0.4, obpm=3.1, dbpm=0.2,
        rim_pct=0.06, rim_fg=0.79, mid_pct=0.35, mid_fg=0.49, dunk=0.000, ast3=0.45,
        spd=75, agi=79, vert=66, strg=75, post=64, pdef=76, idef=58, hdiq=89, pot=81, we=92, clu=85, style="shooter"
    ),
    "zach edey": dict(
        ppg=11.0, rpg=9.5, apg=1.1, spg=0.5, bpg=1.6, tp3=0.280, ft=0.740, tpar=0.08, ftr=0.30,
        ast_pct=6.1, usg=16.8, orb_pct=17.2, drb_pct=24.0, stl_pct=1.2, blk_pct=5.8, obpm=0.2, dbpm=0.4,
        rim_pct=0.51, rim_fg=0.76, mid_pct=0.03, mid_fg=0.25, dunk=0.262, ast3=0.99,
        spd=58, agi=58, vert=70, strg=97, post=84, pdef=58, idef=89, hdiq=81, pot=83, we=91, clu=75, style="anchor"
    ),
    "kevin porter jr": dict(
        ppg=14.6, rpg=4.6, apg=5.8, spg=1.7, bpg=0.4, tp3=0.320, ft=0.835, tpar=0.28, ftr=0.29,
        ast_pct=30.0, usg=24.8, orb_pct=3.2, drb_pct=15.6, stl_pct=2.9, blk_pct=1.2, obpm=0.0, dbpm=1.0,
        rim_pct=0.25, rim_fg=0.68, mid_pct=0.26, mid_fg=0.45, dunk=0.064, ast3=0.63,
        spd=85, agi=86, vert=84, strg=76, post=62, pdef=81, idef=63, hdiq=75, pot=80, we=78, clu=79, style="combo"
    ),
    "miles mcbride": dict(
        ppg=11.0, rpg=2.4, apg=2.7, spg=1.0, bpg=0.2, tp3=0.395, ft=0.800, tpar=0.66, ftr=0.12,
        ast_pct=14.5, usg=17.5, orb_pct=2.8, drb_pct=7.9, stl_pct=1.8, blk_pct=0.9, obpm=0.4, dbpm=0.3,
        rim_pct=0.07, rim_fg=0.61, mid_pct=0.15, mid_fg=0.42, dunk=0.005, ast3=0.84,
        spd=83, agi=87, vert=77, strg=77, post=52, pdef=87, idef=60, hdiq=84, pot=80, we=93, clu=79, style="3nd"
    ),
    "anthony black": dict(
        ppg=13.4, rpg=4.0, apg=4.2, spg=1.4, bpg=0.7, tp3=0.350, ft=0.735, tpar=0.37, ftr=0.33,
        ast_pct=20.8, usg=21.2, orb_pct=3.4, drb_pct=12.4, stl_pct=2.4, blk_pct=2.2, obpm=-1.5, dbpm=1.0,
        rim_pct=0.23, rim_fg=0.71, mid_pct=0.11, mid_fg=0.33, dunk=0.078, ast3=0.86,
        spd=84, agi=86, vert=84, strg=78, post=62, pdef=87, idef=75, hdiq=83, pot=85, we=90, clu=77, style="two_way"
    ),
    "ryan rollins": dict(
        ppg=15.6, rpg=4.4, apg=5.2, spg=1.4, bpg=0.4, tp3=0.388, ft=0.790, tpar=0.44, ftr=0.15,
        ast_pct=26.6, usg=23.7, orb_pct=2.8, drb_pct=13.7, stl_pct=2.3, blk_pct=1.3, obpm=-0.2, dbpm=-0.7,
        rim_pct=0.20, rim_fg=0.66, mid_pct=0.18, mid_fg=0.44, dunk=0.011, ast3=0.70,
        spd=85, agi=86, vert=80, strg=70, post=54, pdef=80, idef=58, hdiq=79, pot=82, we=89, clu=78, style="combo"
    ),
    "kyshawn george": dict(
        ppg=14.6, rpg=4.8, apg=4.0, spg=1.0, bpg=1.0, tp3=0.375, ft=0.785, tpar=0.48, ftr=0.20,
        ast_pct=20.0, usg=21.2, orb_pct=2.9, drb_pct=14.6, stl_pct=1.6, blk_pct=2.9, obpm=-0.9, dbpm=-0.4,
        rim_pct=0.16, rim_fg=0.70, mid_pct=0.19, mid_fg=0.42, dunk=0.036, ast3=0.81,
        spd=79, agi=81, vert=79, strg=79, post=64, pdef=81, idef=76, hdiq=83, pot=85, we=89, clu=78, style="3nd"
    ),
    "keon ellis": dict(
        ppg=7.8, rpg=2.5, apg=1.4, spg=1.4, bpg=0.7, tp3=0.382, ft=0.835, tpar=0.68, ftr=0.18,
        ast_pct=7.4, usg=12.8, orb_pct=3.1, drb_pct=8.1, stl_pct=2.8, blk_pct=3.0, obpm=-1.1, dbpm=1.6,
        rim_pct=0.13, rim_fg=0.76, mid_pct=0.08, mid_fg=0.25, dunk=0.048, ast3=0.94,
        spd=84, agi=88, vert=81, strg=72, post=50, pdef=90, idef=68, hdiq=86, pot=80, we=92, clu=76, style="3nd"
    ),
    "jay huff": dict(
        ppg=9.2, rpg=4.0, apg=1.4, spg=0.5, bpg=1.8, tp3=0.340, ft=0.820, tpar=0.59, ftr=0.16,
        ast_pct=10.2, usg=17.8, orb_pct=4.5, drb_pct=16.2, stl_pct=1.1, blk_pct=7.6, obpm=-0.8, dbpm=1.3,
        rim_pct=0.27, rim_fg=0.81, mid_pct=0.02, mid_fg=0.60, dunk=0.175, ast3=0.99,
        spd=68, agi=70, vert=81, strg=82, post=66, pdef=66, idef=88, hdiq=82, pot=78, we=90, clu=73, style="stretch_big"
    ),
    "daniss jenkins": dict(
        ppg=11.6, rpg=2.7, apg=4.1, spg=0.9, bpg=0.2, tp3=0.388, ft=0.875, tpar=0.40, ftr=0.24,
        ast_pct=24.0, usg=21.2, orb_pct=3.8, drb_pct=8.7, stl_pct=1.9, blk_pct=0.7, obpm=-0.4, dbpm=-0.2,
        rim_pct=0.15, rim_fg=0.57, mid_pct=0.20, mid_fg=0.40, dunk=0.028, ast3=0.87,
        spd=84, agi=86, vert=78, strg=72, post=52, pdef=79, idef=56, hdiq=82, pot=81, we=90, clu=78, style="combo"
    ),
    "scoot henderson": dict(
        ppg=12.4, rpg=2.8, apg=4.3, spg=0.9, bpg=0.3, tp3=0.335, ft=0.805, tpar=0.46, ftr=0.30,
        ast_pct=25.0, usg=23.0, orb_pct=2.8, drb_pct=9.3, stl_pct=1.7, blk_pct=0.8, obpm=-2.2, dbpm=-0.9,
        rim_pct=0.18, rim_fg=0.65, mid_pct=0.14, mid_fg=0.31, dunk=0.026, ast3=0.82,
        spd=91, agi=89, vert=87, strg=78, post=56, pdef=77, idef=58, hdiq=75, pot=84, we=89, clu=77, style="slasher"
    ),
    "max christie": dict(
        ppg=11.2, rpg=3.2, apg=2.0, spg=0.7, bpg=0.4, tp3=0.380, ft=0.880, tpar=0.61, ftr=0.21,
        ast_pct=9.3, usg=16.0, orb_pct=1.3, drb_pct=11.0, stl_pct=1.2, blk_pct=1.1, obpm=-1.3, dbpm=-0.5,
        rim_pct=0.14, rim_fg=0.71, mid_pct=0.09, mid_fg=0.42, dunk=0.043, ast3=0.90,
        spd=82, agi=84, vert=83, strg=74, post=56, pdef=83, idef=67, hdiq=82, pot=81, we=90, clu=76, style="3nd"
    ),
    "kyle filipowski": dict(
        ppg=10.6, rpg=6.6, apg=2.3, spg=0.8, bpg=0.4, tp3=0.325, ft=0.715, tpar=0.37, ftr=0.31,
        ast_pct=15.0, usg=19.5, orb_pct=8.2, drb_pct=24.3, stl_pct=1.7, blk_pct=1.8, obpm=-0.6, dbpm=-0.4,
        rim_pct=0.25, rim_fg=0.71, mid_pct=0.04, mid_fg=0.33, dunk=0.085, ast3=0.97,
        spd=74, agi=75, vert=75, strg=83, post=76, pdef=73, idef=78, hdiq=83, pot=82, we=89, clu=75, style="stretch_big"
    ),
    "brice sensabaugh": dict(
        ppg=13.5, rpg=3.1, apg=1.8, spg=0.7, bpg=0.2, tp3=0.395, ft=0.848, tpar=0.55, ftr=0.20,
        ast_pct=12.2, usg=23.6, orb_pct=3.3, drb_pct=11.5, stl_pct=1.4, blk_pct=0.6, obpm=0.4, dbpm=-2.5,
        rim_pct=0.10, rim_fg=0.68, mid_pct=0.18, mid_fg=0.45, dunk=0.036, ast3=0.88,
        spd=78, agi=79, vert=77, strg=81, post=66, pdef=69, idef=60, hdiq=77, pot=81, we=86, clu=79, style="shooter"
    ),
    "jarred vanderbilt": dict(
        ppg=5.5, rpg=5.8, apg=1.5, spg=1.1, bpg=0.4, tp3=0.275, ft=0.660, tpar=0.32, ftr=0.24,
        ast_pct=10.5, usg=12.6, orb_pct=8.8, drb_pct=21.5, stl_pct=2.3, blk_pct=1.5, obpm=-2.2, dbpm=1.2,
        rim_pct=0.50, rim_fg=0.70, mid_pct=0.01, mid_fg=0.35, dunk=0.220, ast3=0.97,
        spd=82, agi=86, vert=83, strg=82, post=56, pdef=89, idef=84, hdiq=84, pot=76, we=92, clu=72, style="3nd"
    ),
    "harrison barnes": dict(
        ppg=10.6, rpg=3.3, apg=1.8, spg=0.6, bpg=0.2, tp3=0.400, ft=0.820, tpar=0.58, ftr=0.24,
        ast_pct=9.2, usg=15.0, orb_pct=4.0, drb_pct=9.2, stl_pct=1.0, blk_pct=0.5, obpm=0.5, dbpm=-0.7,
        rim_pct=0.18, rim_fg=0.68, mid_pct=0.05, mid_fg=0.32, dunk=0.027, ast3=0.98,
        spd=74, agi=74, vert=72, strg=83, post=74, pdef=75, idef=75, hdiq=86, pot=76, we=92, clu=78, style="shooter"
    ),
    "kyle kuzma": dict(
        ppg=13.5, rpg=5.0, apg=2.5, spg=0.7, bpg=0.4, tp3=0.335, ft=0.695, tpar=0.38, ftr=0.25,
        ast_pct=14.4, usg=22.8, orb_pct=3.3, drb_pct=16.5, stl_pct=1.1, blk_pct=1.3, obpm=-1.5, dbpm=-1.5,
        rim_pct=0.29, rim_fg=0.75, mid_pct=0.08, mid_fg=0.33, dunk=0.044, ast3=0.95,
        spd=78, agi=77, vert=78, strg=79, post=73, pdef=73, idef=72, hdiq=74, pot=76, we=81, clu=77, style="two_way"
    ),
    "steven adams": dict(
        ppg=5.8, rpg=8.2, apg=1.6, spg=0.6, bpg=0.8, tp3=0.050, ft=0.480, tpar=0.00, ftr=0.48,
        ast_pct=10.5, usg=13.2, orb_pct=19.8, drb_pct=23.5, stl_pct=1.4, blk_pct=3.5, obpm=-0.4, dbpm=0.9,
        rim_pct=0.65, rim_fg=0.66, mid_pct=0.01, mid_fg=0.25, dunk=0.240, ast3=0.99,
        spd=58, agi=58, vert=66, strg=99, post=75, pdef=60, idef=88, hdiq=87, pot=75, we=94, clu=74, style="anchor"
    ),
    "patrick williams": dict(
        ppg=8.0, rpg=3.5, apg=1.6, spg=0.7, bpg=0.5, tp3=0.355, ft=0.745, tpar=0.54, ftr=0.16,
        ast_pct=9.6, usg=16.5, orb_pct=3.3, drb_pct=12.1, stl_pct=1.5, blk_pct=1.7, obpm=-3.1, dbpm=-0.8,
        rim_pct=0.21, rim_fg=0.49, mid_pct=0.07, mid_fg=0.48, dunk=0.046, ast3=0.93,
        spd=78, agi=79, vert=80, strg=83, post=62, pdef=81, idef=77, hdiq=74, pot=76, we=79, clu=70, style="3nd"
    ),
    "terry rozier": dict(
        ppg=11.4, rpg=3.6, apg=3.0, spg=0.7, bpg=0.3, tp3=0.320, ft=0.840, tpar=0.46, ftr=0.18,
        ast_pct=18.5, usg=22.0, orb_pct=2.5, drb_pct=12.4, stl_pct=1.3, blk_pct=0.9, obpm=-1.0, dbpm=-0.9,
        rim_pct=0.16, rim_fg=0.61, mid_pct=0.18, mid_fg=0.42, dunk=0.008, ast3=0.66,
        spd=81, agi=82, vert=77, strg=72, post=54, pdef=73, idef=54, hdiq=76, pot=75, we=83, clu=81, style="combo"
    ),
    "malik beasley": dict(
        ppg=14.6, rpg=2.6, apg=1.6, spg=0.9, bpg=0.1, tp3=0.412, ft=0.700, tpar=0.72, ftr=0.11,
        ast_pct=8.2, usg=20.2, orb_pct=2.2, drb_pct=9.2, stl_pct=1.4, blk_pct=0.2, obpm=1.2, dbpm=-1.1,
        rim_pct=0.10, rim_fg=0.64, mid_pct=0.06, mid_fg=0.42, dunk=0.012, ast3=0.92,
        spd=81, agi=82, vert=79, strg=72, post=52, pdef=74, idef=54, hdiq=79, pot=77, we=85, clu=80, style="shooter"
    ),
    "bruce brown": dict(
        ppg=8.5, rpg=4.0, apg=2.2, spg=0.9, bpg=0.2, tp3=0.365, ft=0.785, tpar=0.28, ftr=0.23,
        ast_pct=12.0, usg=15.5, orb_pct=4.7, drb_pct=13.5, stl_pct=1.9, blk_pct=0.9, obpm=-2.5, dbpm=-0.1,
        rim_pct=0.32, rim_fg=0.74, mid_pct=0.11, mid_fg=0.31, dunk=0.034, ast3=0.93,
        spd=81, agi=83, vert=80, strg=81, post=62, pdef=83, idef=71, hdiq=84, pot=75, we=91, clu=78, style="two_way"
    ),
    "jeremy sochan": dict(
        ppg=11.0, rpg=6.2, apg=2.5, spg=0.8, bpg=0.5, tp3=0.295, ft=0.715, tpar=0.23, ftr=0.23,
        ast_pct=14.6, usg=19.0, orb_pct=8.4, drb_pct=17.1, stl_pct=1.5, blk_pct=1.6, obpm=-1.6, dbpm=-0.5,
        rim_pct=0.38, rim_fg=0.68, mid_pct=0.08, mid_fg=0.36, dunk=0.085, ast3=0.95,
        spd=81, agi=84, vert=83, strg=84, post=68, pdef=86, idef=81, hdiq=80, pot=81, we=89, clu=74, style="two_way"
    ),
    "jaden ivey": dict(
        ppg=13.6, rpg=3.4, apg=3.2, spg=0.8, bpg=0.4, tp3=0.385, ft=0.765, tpar=0.42, ftr=0.27,
        ast_pct=19.0, usg=24.2, orb_pct=3.6, drb_pct=9.8, stl_pct=1.3, blk_pct=1.3, obpm=-0.8, dbpm=-1.4,
        rim_pct=0.28, rim_fg=0.65, mid_pct=0.08, mid_fg=0.38, dunk=0.055, ast3=0.78,
        spd=94, agi=91, vert=90, strg=75, post=54, pdef=74, idef=56, hdiq=75, pot=82, we=88, clu=78, style="slasher"
    ),
    # === 2025 & 2026 ROOKIE CLASSES (REAL 2025-26/2026-27 BBR + NCAA/INTL SCOUTING) ===
    "darius acuff jr": dict(
        ppg=24.9, rpg=3.7, apg=6.8, spg=0.8, bpg=0.3, tp3=0.327, ft=0.858, tpar=0.40, ftr=0.19,
        ast_pct=33.2, usg=32.1, orb_pct=0.9, drb_pct=10.4, stl_pct=1.1, blk_pct=0.7, obpm=1.0, dbpm=-2.9,
        rim_pct=0.10, rim_fg=0.55, mid_pct=0.22, mid_fg=0.42, dunk=0.007, ast3=0.53,
        spd=87, agi=88, vert=81, strg=72, post=54, pdef=71, idef=50, hdiq=79, pot=89, we=90, clu=84, style="playmaker"
    ),
    "yaxel lendeborg": dict(
        ppg=19.0, rpg=7.5, apg=4.0, spg=1.0, bpg=0.7, tp3=0.351, ft=0.744, tpar=0.35, ftr=0.34,
        ast_pct=20.4, usg=26.2, orb_pct=9.3, drb_pct=17.1, stl_pct=1.5, blk_pct=2.1, obpm=0.9, dbpm=-0.8,
        rim_pct=0.22, rim_fg=0.70, mid_pct=0.12, mid_fg=0.25, dunk=0.058, ast3=0.76,
        spd=81, agi=82, vert=84, strg=86, post=78, pdef=81, idef=81, hdiq=84, pot=85, we=92, clu=80, style="two_way"
    ),
    "aj dybantsa": dict(
        ppg=17.1, rpg=7.4, apg=3.0, spg=1.0, bpg=0.4, tp3=0.284, ft=0.755, tpar=0.26, ftr=0.31,
        ast_pct=13.8, usg=24.3, orb_pct=4.9, drb_pct=18.2, stl_pct=1.4, blk_pct=1.1, obpm=-2.3, dbpm=-1.7,
        rim_pct=0.27, rim_fg=0.65, mid_pct=0.18, mid_fg=0.36, dunk=0.144, ast3=0.92,
        spd=89, agi=89, vert=94, strg=80, post=70, pdef=81, idef=74, hdiq=79, pot=95, we=91, clu=83, style="slasher"
    ),
    "cameron boozer": dict(
        ppg=16.6, rpg=9.2, apg=5.3, spg=0.8, bpg=0.8, tp3=0.322, ft=0.896, tpar=0.43, ftr=0.32,
        ast_pct=26.5, usg=24.8, orb_pct=6.8, drb_pct=24.5, stl_pct=1.4, blk_pct=2.2, obpm=0.8, dbpm=0.2,
        rim_pct=0.25, rim_fg=0.62, mid_pct=0.08, mid_fg=0.38, dunk=0.057, ast3=0.83,
        spd=78, agi=79, vert=80, strg=89, post=84, pdef=79, idef=84, hdiq=89, pot=93, we=94, clu=84, style="point_big"
    ),
    "darryn peterson": dict(
        ppg=15.6, rpg=4.0, apg=3.9, spg=1.2, bpg=0.9, tp3=0.306, ft=0.796, tpar=0.40, ftr=0.30,
        ast_pct=19.9, usg=23.6, orb_pct=4.0, drb_pct=10.4, stl_pct=1.9, blk_pct=2.6, obpm=-0.8, dbpm=0.0,
        rim_pct=0.07, rim_fg=0.69, mid_pct=0.21, mid_fg=0.42, dunk=0.039, ast3=0.64,
        spd=87, agi=88, vert=87, strg=78, post=64, pdef=84, idef=68, hdiq=82, pot=93, we=92, clu=83, style="two_way"
    ),
    "caleb wilson": dict(
        ppg=18.9, rpg=6.2, apg=1.9, spg=1.8, bpg=0.9, tp3=0.324, ft=0.732, tpar=0.44, ftr=0.25,
        ast_pct=10.8, usg=25.8, orb_pct=6.1, drb_pct=16.5, stl_pct=2.7, blk_pct=2.8, obpm=-0.4, dbpm=0.6,
        rim_pct=0.27, rim_fg=0.68, mid_pct=0.15, mid_fg=0.24, dunk=0.142, ast3=0.91,
        spd=84, agi=86, vert=90, strg=81, post=70, pdef=86, idef=84, hdiq=82, pot=90, we=90, clu=79, style="slasher"
    ),
    "mikel brown jr": dict(
        ppg=14.5, rpg=2.1, apg=3.8, spg=0.7, bpg=0.1, tp3=0.397, ft=0.820, tpar=0.55, ftr=0.23,
        ast_pct=24.0, usg=24.2, orb_pct=0.9, drb_pct=8.5, stl_pct=1.4, blk_pct=0.4, obpm=0.2, dbpm=-1.9,
        rim_pct=0.12, rim_fg=0.60, mid_pct=0.16, mid_fg=0.45, dunk=0.012, ast3=0.72,
        spd=87, agi=89, vert=82, strg=65, post=48, pdef=73, idef=48, hdiq=80, pot=88, we=89, clu=81, style="shooter"
    ),
    "brayden burries": dict(
        ppg=12.2, rpg=5.5, apg=2.8, spg=1.0, bpg=0.1, tp3=0.324, ft=0.761, tpar=0.38, ftr=0.33,
        ast_pct=18.8, usg=21.9, orb_pct=8.4, drb_pct=16.3, stl_pct=2.1, blk_pct=0.6, obpm=0.9, dbpm=-1.1,
        rim_pct=0.22, rim_fg=0.69, mid_pct=0.17, mid_fg=0.42, dunk=0.032, ast3=0.78,
        spd=83, agi=83, vert=82, strg=82, post=66, pdef=79, idef=67, hdiq=81, pot=85, we=89, clu=78, style="combo"
    ),
    "aday mara": dict(
        ppg=11.1, rpg=8.0, apg=2.0, spg=0.2, bpg=1.8, tp3=0.200, ft=0.544, tpar=0.01, ftr=0.36,
        ast_pct=13.5, usg=19.8, orb_pct=15.0, drb_pct=22.5, stl_pct=0.6, blk_pct=6.8, obpm=0.6, dbpm=1.4,
        rim_pct=0.64, rim_fg=0.71, mid_pct=0.08, mid_fg=0.27, dunk=0.435, ast3=0.99,
        spd=61, agi=63, vert=74, strg=86, post=81, pdef=61, idef=90, hdiq=84, pot=87, we=90, clu=74, style="anchor"
    ),
    "meleek thomas": dict(
        ppg=11.8, rpg=2.5, apg=1.7, spg=1.1, bpg=0.2, tp3=0.432, ft=0.727, tpar=0.51, ftr=0.05,
        ast_pct=12.5, usg=22.5, orb_pct=4.5, drb_pct=8.8, stl_pct=2.4, blk_pct=0.8, obpm=0.4, dbpm=-0.6,
        rim_pct=0.22, rim_fg=0.64, mid_pct=0.12, mid_fg=0.35, dunk=0.000, ast3=0.83,
        spd=84, agi=85, vert=81, strg=70, post=54, pdef=78, idef=56, hdiq=79, pot=84, we=88, clu=78, style="shooter"
    ),
    "keaton wagler": dict(
        ppg=11.1, rpg=3.3, apg=2.5, spg=0.6, bpg=0.1, tp3=0.317, ft=0.876, tpar=0.50, ftr=0.58,
        ast_pct=18.0, usg=24.2, orb_pct=4.0, drb_pct=13.0, stl_pct=1.5, blk_pct=0.4, obpm=-1.5, dbpm=-1.2,
        rim_pct=0.10, rim_fg=0.55, mid_pct=0.18, mid_fg=0.26, dunk=0.000, ast3=0.68,
        spd=80, agi=82, vert=75, strg=75, post=58, pdef=75, idef=58, hdiq=82, pot=85, we=90, clu=79, style="combo"
    ),
    "bennett stirtz": dict(
        ppg=8.7, rpg=1.8, apg=1.5, spg=0.8, bpg=0.2, tp3=0.447, ft=0.850, tpar=0.67, ftr=0.12,
        ast_pct=12.0, usg=16.8, orb_pct=0.9, drb_pct=8.8, stl_pct=1.9, blk_pct=0.7, obpm=0.9, dbpm=0.2,
        rim_pct=0.14, rim_fg=0.70, mid_pct=0.09, mid_fg=0.46, dunk=0.025, ast3=0.84,
        spd=80, agi=83, vert=73, strg=72, post=54, pdef=79, idef=56, hdiq=86, pot=81, we=92, clu=80, style="shooter"
    ),
    "kingston flemings": dict(
        ppg=7.9, rpg=2.9, apg=5.0, spg=0.7, bpg=0.2, tp3=0.297, ft=0.839, tpar=0.26, ftr=0.22,
        ast_pct=29.5, usg=18.2, orb_pct=3.5, drb_pct=10.5, stl_pct=1.4, blk_pct=0.8, obpm=-1.4, dbpm=-0.8,
        rim_pct=0.35, rim_fg=0.66, mid_pct=0.24, mid_fg=0.40, dunk=0.035, ast3=0.91,
        spd=87, agi=88, vert=82, strg=71, post=52, pdef=78, idef=55, hdiq=81, pot=86, we=89, clu=77, style="playmaker"
    ),
    "ryan conwell": dict(
        ppg=8.7, rpg=1.9, apg=1.4, spg=0.9, bpg=0.1, tp3=0.393, ft=0.833, tpar=0.74, ftr=0.27,
        ast_pct=10.5, usg=18.2, orb_pct=3.8, drb_pct=7.0, stl_pct=2.1, blk_pct=0.5, obpm=-0.5, dbpm=-0.4,
        rim_pct=0.11, rim_fg=0.69, mid_pct=0.05, mid_fg=0.20, dunk=0.007, ast3=0.98,
        spd=80, agi=82, vert=76, strg=75, post=52, pdef=78, idef=58, hdiq=81, pot=80, we=89, clu=77, style="shooter"
    ),
    "nate ament": dict(
        ppg=7.0, rpg=3.2, apg=0.6, spg=0.4, bpg=0.2, tp3=0.318, ft=0.771, tpar=0.47, ftr=0.35,
        ast_pct=5.2, usg=17.5, orb_pct=4.8, drb_pct=13.5, stl_pct=1.0, blk_pct=1.2, obpm=-2.2, dbpm=-1.0,
        rim_pct=0.30, rim_fg=0.79, mid_pct=0.04, mid_fg=0.20, dunk=0.094, ast3=0.99,
        spd=81, agi=82, vert=85, strg=72, post=60, pdef=79, idef=75, hdiq=77, pot=86, we=88, clu=74, style="two_way"
    ),
    "allen graves": dict(
        ppg=6.2, rpg=3.8, apg=0.7, spg=0.8, bpg=0.3, tp3=0.338, ft=0.758, tpar=0.54, ftr=0.25,
        ast_pct=5.5, usg=14.8, orb_pct=10.5, drb_pct=12.0, stl_pct=2.0, blk_pct=1.5, obpm=-1.5, dbpm=-0.3,
        rim_pct=0.27, rim_fg=0.62, mid_pct=0.06, mid_fg=0.28, dunk=0.040, ast3=0.99,
        spd=79, agi=80, vert=81, strg=81, post=64, pdef=79, idef=77, hdiq=80, pot=82, we=89, clu=73, style="3nd"
    ),
    "morez johnson jr": dict(
        ppg=6.6, rpg=4.9, apg=1.5, spg=0.7, bpg=0.3, tp3=0.185, ft=0.757, tpar=0.19, ftr=0.26,
        ast_pct=11.0, usg=18.2, orb_pct=11.0, drb_pct=17.5, stl_pct=1.8, blk_pct=1.6, obpm=-2.0, dbpm=-0.2,
        rim_pct=0.39, rim_fg=0.73, mid_pct=0.08, mid_fg=0.36, dunk=0.061, ast3=0.99,
        spd=78, agi=79, vert=83, strg=86, post=70, pdef=78, idef=82, hdiq=79, pot=83, we=90, clu=73, style="energy_big"
    ),
    "christian anderson jr": dict(
        ppg=7.0, rpg=1.8, apg=2.3, spg=0.5, bpg=0.3, tp3=0.389, ft=0.900, tpar=0.64, ftr=0.08,
        ast_pct=21.0, usg=19.8, orb_pct=4.5, drb_pct=7.5, stl_pct=1.5, blk_pct=1.3, obpm=-0.6, dbpm=-1.2,
        rim_pct=0.08, rim_fg=0.82, mid_pct=0.19, mid_fg=0.52, dunk=0.023, ast3=0.84,
        spd=83, agi=85, vert=76, strg=66, post=48, pdef=74, idef=50, hdiq=81, pot=82, we=89, clu=76, style="shooter"
    ),
    "ace bailey": dict(
        ppg=13.9, rpg=4.6, apg=1.8, spg=0.9, bpg=0.7, tp3=0.330, ft=0.762, tpar=0.45, ftr=0.10,
        ast_pct=9.7, usg=21.0, orb_pct=5.8, drb_pct=11.8, stl_pct=1.5, blk_pct=2.5, obpm=-1.5, dbpm=-1.8,
        rim_pct=0.16, rim_fg=0.68, mid_pct=0.23, mid_fg=0.44, dunk=0.100, ast3=0.93,
        spd=84, agi=83, vert=89, strg=73, post=66, pdef=78, idef=74, hdiq=74, pot=89, we=84, clu=80, style="slasher"
    ),
    "jeremiah fears": dict(
        ppg=14.6, rpg=4.0, apg=4.0, spg=1.2, bpg=0.4, tp3=0.312, ft=0.800, tpar=0.30, ftr=0.25,
        ast_pct=23.0, usg=25.3, orb_pct=3.3, drb_pct=12.6, stl_pct=2.1, blk_pct=1.5, obpm=-1.5, dbpm=-1.3,
        rim_pct=0.31, rim_fg=0.60, mid_pct=0.15, mid_fg=0.34, dunk=0.026, ast3=0.73,
        spd=88, agi=89, vert=82, strg=69, post=52, pdef=77, idef=54, hdiq=76, pot=87, we=88, clu=79, style="slasher"
    ),
    "derik queen": dict(
        ppg=11.8, rpg=7.1, apg=3.3, spg=1.0, bpg=0.9, tp3=0.295, ft=0.789, tpar=0.13, ftr=0.37,
        ast_pct=21.1, usg=21.8, orb_pct=7.2, drb_pct=23.5, stl_pct=2.0, blk_pct=3.5, obpm=-1.5, dbpm=0.7,
        rim_pct=0.39, rim_fg=0.63, mid_pct=0.14, mid_fg=0.38, dunk=0.062, ast3=0.88,
        spd=72, agi=74, vert=73, strg=87, post=84, pdef=72, idef=82, hdiq=84, pot=86, we=86, clu=77, style="point_big"
    ),
    "collin murray boyles": dict(
        ppg=8.9, rpg=5.0, apg=1.8, spg=1.0, bpg=1.0, tp3=0.320, ft=0.708, tpar=0.17, ftr=0.32,
        ast_pct=11.7, usg=15.5, orb_pct=12.0, drb_pct=14.0, stl_pct=2.0, blk_pct=4.1, obpm=-0.5, dbpm=1.5,
        rim_pct=0.56, rim_fg=0.69, mid_pct=0.07, mid_fg=0.30, dunk=0.180, ast3=0.99,
        spd=79, agi=82, vert=82, strg=88, post=76, pdef=85, idef=87, hdiq=86, pot=85, we=92, clu=76, style="two_way"
    ),
    "tre johnson": dict(
        ppg=11.1, rpg=2.5, apg=1.7, spg=0.5, bpg=0.2, tp3=0.342, ft=0.879, tpar=0.53, ftr=0.13,
        ast_pct=12.4, usg=22.5, orb_pct=2.1, drb_pct=10.7, stl_pct=1.1, blk_pct=1.1, obpm=-2.1, dbpm=-2.9,
        rim_pct=0.06, rim_fg=0.68, mid_pct=0.25, mid_fg=0.47, dunk=0.011, ast3=0.80,
        spd=82, agi=83, vert=79, strg=69, post=54, pdef=71, idef=52, hdiq=77, pot=86, we=89, clu=81, style="shooter"
    ),
    "egor demin": dict(
        ppg=10.4, rpg=2.9, apg=3.2, spg=0.8, bpg=0.3, tp3=0.362, ft=0.855, tpar=0.69, ftr=0.15,
        ast_pct=20.7, usg=18.8, orb_pct=1.8, drb_pct=13.5, stl_pct=1.6, blk_pct=1.2, obpm=-0.9, dbpm=-0.7,
        rim_pct=0.14, rim_fg=0.54, mid_pct=0.08, mid_fg=0.35, dunk=0.017, ast3=0.80,
        spd=78, agi=80, vert=76, strg=72, post=64, pdef=77, idef=66, hdiq=86, pot=86, we=90, clu=77, style="playmaker"
    ),
    "maxime raynaud": dict(
        ppg=12.3, rpg=7.3, apg=1.5, spg=0.5, bpg=0.5, tp3=0.342, ft=0.787, tpar=0.11, ftr=0.25,
        ast_pct=7.6, usg=18.2, orb_pct=7.9, drb_pct=24.3, stl_pct=0.9, blk_pct=1.8, obpm=-0.9, dbpm=-1.6,
        rim_pct=0.20, rim_fg=0.77, mid_pct=0.16, mid_fg=0.43, dunk=0.073, ast3=0.96,
        spd=70, agi=71, vert=74, strg=84, post=79, pdef=66, idef=78, hdiq=82, pot=83, we=90, clu=74, style="post"
    ),
    "ryan kalkbrenner": dict(
        ppg=6.7, rpg=5.3, apg=0.9, spg=0.4, bpg=1.4, tp3=0.100, ft=0.746, tpar=0.01, ftr=0.40,
        ast_pct=5.2, usg=11.6, orb_pct=13.0, drb_pct=15.7, stl_pct=1.1, blk_pct=6.3, obpm=0.5, dbpm=1.3,
        rim_pct=0.78, rim_fg=0.81, mid_pct=0.01, mid_fg=0.25, dunk=0.460, ast3=0.99,
        spd=64, agi=66, vert=76, strg=87, post=72, pdef=65, idef=90, hdiq=85, pot=81, we=91, clu=73, style="anchor"
    ),
    "khaman maluach": dict(
        ppg=5.5, rpg=4.6, apg=0.5, spg=0.2, bpg=1.0, tp3=0.233, ft=0.744, tpar=0.08, ftr=0.35,
        ast_pct=5.0, usg=14.2, orb_pct=12.0, drb_pct=20.5, stl_pct=0.7, blk_pct=5.5, obpm=-1.0, dbpm=0.8,
        rim_pct=0.49, rim_fg=0.73, mid_pct=0.02, mid_fg=0.40, dunk=0.197, ast3=0.99,
        spd=70, agi=72, vert=84, strg=86, post=66, pdef=69, idef=88, hdiq=79, pot=86, we=90, clu=72, style="anchor"
    ),
    "nolan traore": dict(
        ppg=9.7, rpg=1.7, apg=3.6, spg=0.9, bpg=0.4, tp3=0.336, ft=0.766, tpar=0.40, ftr=0.20,
        ast_pct=27.2, usg=22.8, orb_pct=1.2, drb_pct=8.4, stl_pct=1.8, blk_pct=1.7, obpm=-3.2, dbpm=-1.6,
        rim_pct=0.18, rim_fg=0.60, mid_pct=0.09, mid_fg=0.45, dunk=0.004, ast3=0.92,
        spd=88, agi=89, vert=80, strg=65, post=48, pdef=75, idef=50, hdiq=77, pot=85, we=88, clu=75, style="playmaker"
    ),
    "jaylen wells": dict(
        ppg=11.6, rpg=3.3, apg=1.6, spg=0.8, bpg=0.1, tp3=0.375, ft=0.805, tpar=0.56, ftr=0.22,
        ast_pct=8.1, usg=17.4, orb_pct=3.9, drb_pct=9.8, stl_pct=1.4, blk_pct=0.5, obpm=-0.6, dbpm=-0.7,
        rim_pct=0.13, rim_fg=0.74, mid_pct=0.17, mid_fg=0.45, dunk=0.030, ast3=0.97,
        spd=80, agi=82, vert=78, strg=77, post=58, pdef=83, idef=68, hdiq=84, pot=82, we=92, clu=78, style="3nd"
    ),
    "zaccharie risacher": dict(
        ppg=10.8, rpg=3.8, apg=1.2, spg=0.8, bpg=0.5, tp3=0.345, ft=0.690, tpar=0.46, ftr=0.18,
        ast_pct=7.0, usg=18.8, orb_pct=5.0, drb_pct=12.4, stl_pct=1.6, blk_pct=2.0, obpm=-2.0, dbpm=-0.8,
        rim_pct=0.30, rim_fg=0.68, mid_pct=0.08, mid_fg=0.35, dunk=0.125, ast3=0.92,
        spd=81, agi=82, vert=82, strg=75, post=60, pdef=82, idef=75, hdiq=82, pot=86, we=90, clu=76, style="3nd"
    ),
    "jared mccain": dict(
        ppg=12.2, rpg=2.4, apg=1.8, spg=0.6, bpg=0.1, tp3=0.365, ft=0.855, tpar=0.54, ftr=0.16,
        ast_pct=10.5, usg=21.2, orb_pct=2.1, drb_pct=9.8, stl_pct=1.5, blk_pct=0.5, obpm=-1.0, dbpm=-1.0,
        rim_pct=0.16, rim_fg=0.65, mid_pct=0.13, mid_fg=0.47, dunk=0.001, ast3=0.88,
        spd=81, agi=83, vert=75, strg=75, post=56, pdef=75, idef=58, hdiq=82, pot=85, we=92, clu=81, style="shooter"
    ),
    "ron holland": dict(
        ppg=8.5, rpg=4.0, apg=1.2, spg=1.2, bpg=0.3, tp3=0.265, ft=0.805, tpar=0.37, ftr=0.28,
        ast_pct=8.5, usg=18.5, orb_pct=5.0, drb_pct=16.0, stl_pct=2.5, blk_pct=1.5, obpm=-3.3, dbpm=0.9,
        rim_pct=0.31, rim_fg=0.61, mid_pct=0.04, mid_fg=0.16, dunk=0.110, ast3=0.99,
        spd=88, agi=89, vert=90, strg=79, post=60, pdef=87, idef=74, hdiq=77, pot=86, we=92, clu=75, style="slasher"
    ),
    "bilal coulibaly": dict(
        ppg=11.4, rpg=4.6, apg=2.8, spg=1.3, bpg=0.8, tp3=0.295, ft=0.745, tpar=0.40, ftr=0.31,
        ast_pct=14.4, usg=18.8, orb_pct=4.1, drb_pct=12.9, stl_pct=2.1, blk_pct=2.6, obpm=-2.3, dbpm=-0.5,
        rim_pct=0.31, rim_fg=0.71, mid_pct=0.06, mid_fg=0.32, dunk=0.160, ast3=0.92,
        spd=86, agi=88, vert=90, strg=77, post=60, pdef=88, idef=79, hdiq=81, pot=86, we=90, clu=76, style="slasher"
    ),
    "bub carrington": dict(
        ppg=10.2, rpg=3.7, apg=4.5, spg=0.6, bpg=0.2, tp3=0.378, ft=0.765, tpar=0.58, ftr=0.13,
        ast_pct=22.2, usg=17.0, orb_pct=1.5, drb_pct=12.3, stl_pct=1.1, blk_pct=0.7, obpm=-2.6, dbpm=-1.9,
        rim_pct=0.05, rim_fg=0.55, mid_pct=0.24, mid_fg=0.45, dunk=0.011, ast3=0.72,
        spd=81, agi=82, vert=76, strg=70, post=54, pdef=73, idef=54, hdiq=80, pot=83, we=89, clu=77, style="playmaker"
    ),
    "will riley": dict(
        ppg=9.6, rpg=2.9, apg=1.9, spg=0.7, bpg=0.1, tp3=0.316, ft=0.790, tpar=0.43, ftr=0.29,
        ast_pct=12.7, usg=20.2, orb_pct=3.6, drb_pct=10.4, stl_pct=1.6, blk_pct=0.5, obpm=-1.9, dbpm=-2.6,
        rim_pct=0.23, rim_fg=0.76, mid_pct=0.11, mid_fg=0.34, dunk=0.055, ast3=0.90,
        spd=81, agi=82, vert=80, strg=70, post=58, pdef=73, idef=61, hdiq=78, pot=84, we=88, clu=76, style="combo"
    ),
    "danny wolf": dict(
        ppg=9.1, rpg=5.1, apg=2.2, spg=0.5, bpg=0.5, tp3=0.375, ft=0.759, tpar=0.53, ftr=0.25,
        ast_pct=17.1, usg=20.6, orb_pct=5.3, drb_pct=23.2, stl_pct=1.2, blk_pct=2.5, obpm=-2.2, dbpm=-0.3,
        rim_pct=0.24, rim_fg=0.55, mid_pct=0.02, mid_fg=0.20, dunk=0.036, ast3=0.95,
        spd=70, agi=73, vert=71, strg=84, post=76, pdef=71, idef=78, hdiq=85, pot=83, we=89, clu=75, style="point_big"
    ),
    "isaiah collier": dict(
        ppg=10.2, rpg=2.9, apg=6.7, spg=1.0, bpg=0.2, tp3=0.285, ft=0.705, tpar=0.25, ftr=0.34,
        ast_pct=36.5, usg=19.8, orb_pct=1.7, drb_pct=10.5, stl_pct=1.8, blk_pct=1.0, obpm=-2.1, dbpm=-1.6,
        rim_pct=0.19, rim_fg=0.75, mid_pct=0.14, mid_fg=0.40, dunk=0.020, ast3=0.71,
        spd=87, agi=87, vert=81, strg=80, post=58, pdef=75, idef=58, hdiq=78, pot=84, we=88, clu=75, style="playmaker"
    ),
    "joan beringer": dict(
        ppg=5.2, rpg=4.5, apg=0.5, spg=0.3, bpg=1.1, tp3=0.050, ft=0.681, tpar=0.00, ftr=0.45,
        ast_pct=4.5, usg=13.5, orb_pct=14.0, drb_pct=19.5, stl_pct=1.3, blk_pct=6.5, obpm=-1.2, dbpm=1.4,
        rim_pct=0.76, rim_fg=0.71, mid_pct=0.01, mid_fg=0.20, dunk=0.303, ast3=0.99,
        spd=75, agi=78, vert=86, strg=80, post=60, pdef=74, idef=87, hdiq=77, pot=85, we=89, clu=70, style="anchor"
    ),
    "noa essengue": dict(
        ppg=5.8, rpg=3.1, apg=0.7, spg=0.6, bpg=0.3, tp3=0.300, ft=0.683, tpar=0.49, ftr=0.35,
        ast_pct=6.0, usg=16.5, orb_pct=7.2, drb_pct=15.0, stl_pct=2.0, blk_pct=1.4, obpm=-2.2, dbpm=-0.5,
        rim_pct=0.39, rim_fg=0.70, mid_pct=0.02, mid_fg=0.20, dunk=0.106, ast3=0.99,
        spd=83, agi=84, vert=87, strg=74, post=58, pdef=81, idef=76, hdiq=78, pot=86, we=89, clu=72, style="slasher"
    ),
    "hugo gonzalez": dict(
        ppg=4.4, rpg=3.3, apg=0.7, spg=0.6, bpg=0.3, tp3=0.335, ft=0.585, tpar=0.51, ftr=0.12,
        ast_pct=5.2, usg=12.0, orb_pct=6.4, drb_pct=18.0, stl_pct=2.0, blk_pct=2.0, obpm=-2.8, dbpm=1.5,
        rim_pct=0.25, rim_fg=0.75, mid_pct=0.04, mid_fg=0.40, dunk=0.045, ast3=0.96,
        spd=82, agi=84, vert=82, strg=77, post=58, pdef=84, idef=74, hdiq=82, pot=83, we=92, clu=74, style="3nd"
    ),
    "jayden quaintance": dict(
        ppg=6.5, rpg=6.0, apg=1.0, spg=0.8, bpg=1.5, tp3=0.220, ft=0.560, tpar=0.06, ftr=0.42,
        ast_pct=8.0, usg=15.5, orb_pct=12.0, drb_pct=21.0, stl_pct=1.8, blk_pct=7.2, obpm=-1.5, dbpm=1.8,
        rim_pct=0.62, rim_fg=0.68, mid_pct=0.04, mid_fg=0.28, dunk=0.280, ast3=0.99,
        spd=81, agi=84, vert=90, strg=87, post=66, pdef=82, idef=90, hdiq=80, pot=88, we=91, clu=73, style="anchor"
    ),
    "koa peat": dict(
        ppg=6.0, rpg=4.5, apg=1.2, spg=0.6, bpg=0.5, tp3=0.270, ft=0.714, tpar=0.10, ftr=0.30,
        ast_pct=10.0, usg=16.5, orb_pct=9.0, drb_pct=16.5, stl_pct=1.4, blk_pct=2.2, obpm=-1.2, dbpm=0.4,
        rim_pct=0.52, rim_fg=0.68, mid_pct=0.14, mid_fg=0.40, dunk=0.140, ast3=0.95,
        spd=80, agi=82, vert=84, strg=88, post=76, pdef=82, idef=82, hdiq=82, pot=86, we=91, clu=76, style="two_way"
    ),
    "chris cenac jr": dict(
        ppg=5.0, rpg=4.8, apg=0.8, spg=0.4, bpg=0.9, tp3=0.260, ft=0.620, tpar=0.35, ftr=0.22,
        ast_pct=7.0, usg=15.0, orb_pct=8.5, drb_pct=20.0, stl_pct=1.2, blk_pct=3.5, obpm=-2.0, dbpm=0.4,
        rim_pct=0.40, rim_fg=0.66, mid_pct=0.10, mid_fg=0.35, dunk=0.150, ast3=0.96,
        spd=76, agi=79, vert=84, strg=82, post=68, pdef=77, idef=84, hdiq=79, pot=85, we=88, clu=72, style="stretch_big"
    ),
    "ebuka okorie": dict(
        ppg=6.2, rpg=1.8, apg=2.4, spg=0.9, bpg=0.1, tp3=0.290, ft=0.733, tpar=0.28, ftr=0.35,
        ast_pct=20.0, usg=20.0, orb_pct=1.5, drb_pct=7.0, stl_pct=2.2, blk_pct=0.5, obpm=-1.8, dbpm=-0.5,
        rim_pct=0.34, rim_fg=0.62, mid_pct=0.15, mid_fg=0.36, dunk=0.045, ast3=0.75,
        spd=89, agi=90, vert=86, strg=70, post=48, pdef=81, idef=52, hdiq=76, pot=84, we=89, clu=75, style="slasher"
    ),
    "labaron philon": dict(
        ppg=6.5, rpg=2.0, apg=2.6, spg=0.7, bpg=0.2, tp3=0.305, ft=0.710, tpar=0.35, ftr=0.22,
        ast_pct=21.5, usg=19.5, orb_pct=2.0, drb_pct=9.0, stl_pct=1.7, blk_pct=0.9, obpm=-1.5, dbpm=-0.3,
        rim_pct=0.30, rim_fg=0.65, mid_pct=0.14, mid_fg=0.40, dunk=0.035, ast3=0.78,
        spd=86, agi=88, vert=82, strg=69, post=50, pdef=80, idef=54, hdiq=81, pot=84, we=90, clu=76, style="playmaker"
    ),
    "karim lopez": dict(
        ppg=5.5, rpg=3.8, apg=1.2, spg=0.6, bpg=0.6, tp3=0.320, ft=0.780, tpar=0.42, ftr=0.25,
        ast_pct=9.0, usg=16.5, orb_pct=6.5, drb_pct=15.0, stl_pct=1.4, blk_pct=2.5, obpm=-1.8, dbpm=0.2,
        rim_pct=0.32, rim_fg=0.67, mid_pct=0.10, mid_fg=0.36, dunk=0.095, ast3=0.94,
        spd=81, agi=82, vert=83, strg=81, post=68, pdef=81, idef=78, hdiq=82, pot=85, we=90, clu=74, style="two_way"
    ),
    "sergio de larrea": dict(
        ppg=6.5, rpg=2.4, apg=2.8, spg=0.7, bpg=0.2, tp3=0.370, ft=0.810, tpar=0.40, ftr=0.18,
        ast_pct=22.0, usg=17.5, orb_pct=3.0, drb_pct=10.5, stl_pct=1.4, blk_pct=0.8, obpm=-1.0, dbpm=-0.4,
        rim_pct=0.24, rim_fg=0.65, mid_pct=0.14, mid_fg=0.40, dunk=0.025, ast3=0.80,
        spd=81, agi=83, vert=77, strg=73, post=58, pdef=78, idef=60, hdiq=85, pot=84, we=91, clu=76, style="playmaker"
    ),
    "dailyn swain": dict(
        ppg=5.5, rpg=3.0, apg=1.8, spg=0.9, bpg=0.4, tp3=0.305, ft=0.780, tpar=0.38, ftr=0.20,
        ast_pct=14.0, usg=16.0, orb_pct=4.5, drb_pct=12.5, stl_pct=2.2, blk_pct=1.6, obpm=-1.8, dbpm=0.7,
        rim_pct=0.32, rim_fg=0.66, mid_pct=0.10, mid_fg=0.34, dunk=0.085, ast3=0.92,
        spd=84, agi=86, vert=85, strg=76, post=58, pdef=85, idef=75, hdiq=81, pot=83, we=90, clu=74, style="3nd"
    ),
    "hannes steinbach": dict(
        ppg=5.8, rpg=5.2, apg=1.0, spg=0.3, bpg=0.6, tp3=0.250, ft=0.660, tpar=0.10, ftr=0.28,
        ast_pct=8.5, usg=15.0, orb_pct=13.5, drb_pct=19.5, stl_pct=0.8, blk_pct=2.8, obpm=-1.2, dbpm=0.2,
        rim_pct=0.58, rim_fg=0.68, mid_pct=0.08, mid_fg=0.38, dunk=0.150, ast3=0.99,
        spd=72, agi=73, vert=76, strg=86, post=76, pdef=71, idef=83, hdiq=83, pot=83, we=91, clu=73, style="anchor"
    ),
    "nikola topic": dict(
        ppg=7.0, rpg=2.4, apg=4.6, spg=0.8, bpg=0.1, tp3=0.330, ft=0.780, tpar=0.32, ftr=0.22,
        ast_pct=31.0, usg=19.5, orb_pct=2.8, drb_pct=10.0, stl_pct=1.7, blk_pct=0.4, obpm=-1.0, dbpm=-0.8,
        rim_pct=0.30, rim_fg=0.64, mid_pct=0.14, mid_fg=0.38, dunk=0.015, ast3=0.78,
        spd=83, agi=84, vert=75, strg=75, post=60, pdef=75, idef=58, hdiq=87, pot=86, we=91, clu=78, style="playmaker"
    ),
    "thomas sorber": dict(
        ppg=6.5, rpg=5.8, apg=1.5, spg=0.8, bpg=1.3, tp3=0.240, ft=0.720, tpar=0.10, ftr=0.32,
        ast_pct=11.0, usg=16.5, orb_pct=11.5, drb_pct=21.0, stl_pct=1.7, blk_pct=5.2, obpm=-1.0, dbpm=1.4,
        rim_pct=0.55, rim_fg=0.70, mid_pct=0.10, mid_fg=0.38, dunk=0.180, ast3=0.99,
        spd=70, agi=73, vert=78, strg=89, post=79, pdef=73, idef=88, hdiq=84, pot=84, we=91, clu=74, style="anchor"
    ),
    # Notable vets & specialists with unmistakable real profiles
    "buddy hield": dict(
        ppg=11.2, rpg=3.1, apg=1.7, spg=0.8, bpg=0.2, tp3=0.405, ft=0.840, tpar=0.71, ftr=0.09,
        ast_pct=11.0, usg=20.0, orb_pct=2.9, drb_pct=12.0, stl_pct=1.6, blk_pct=1.0, obpm=-0.3, dbpm=-0.5,
        rim_pct=0.19, rim_fg=0.64, mid_pct=0.04, mid_fg=0.48, dunk=0.004, ast3=0.90,
        spd=79, agi=80, vert=74, strg=74, post=52, pdef=74, idef=56, hdiq=80, pot=76, we=90, clu=79, style="shooter"
    ),
    "aj green": dict(
        ppg=10.0, rpg=2.5, apg=1.7, spg=0.5, bpg=0.1, tp3=0.432, ft=0.845, tpar=0.89, ftr=0.09,
        ast_pct=9.0, usg=13.8, orb_pct=1.4, drb_pct=9.4, stl_pct=0.9, blk_pct=0.4, obpm=-1.2, dbpm=-1.1,
        rim_pct=0.02, rim_fg=0.60, mid_pct=0.06, mid_fg=0.45, dunk=0.000, ast3=0.91,
        spd=76, agi=79, vert=69, strg=75, post=50, pdef=77, idef=56, hdiq=84, pot=77, we=92, clu=79, style="shooter"
    ),
    "gary trent jr": dict(
        ppg=9.6, rpg=1.8, apg=1.2, spg=0.8, bpg=0.1, tp3=0.388, ft=0.815, tpar=0.68, ftr=0.12,
        ast_pct=7.4, usg=17.4, orb_pct=1.0, drb_pct=6.8, stl_pct=1.5, blk_pct=0.2, obpm=-2.0, dbpm=-1.3,
        rim_pct=0.05, rim_fg=0.61, mid_pct=0.16, mid_fg=0.47, dunk=0.002, ast3=0.89,
        spd=79, agi=81, vert=74, strg=74, post=54, pdef=77, idef=58, hdiq=79, pot=75, we=86, clu=78, style="shooter"
    ),
    "khris middleton": dict(
        ppg=10.8, rpg=3.7, apg=3.2, spg=0.8, bpg=0.1, tp3=0.375, ft=0.870, tpar=0.39, ftr=0.24,
        ast_pct=19.5, usg=21.2, orb_pct=3.2, drb_pct=13.5, stl_pct=1.4, blk_pct=0.6, obpm=-1.2, dbpm=-1.1,
        rim_pct=0.06, rim_fg=0.72, mid_pct=0.36, mid_fg=0.43, dunk=0.002, ast3=0.83,
        spd=66, agi=68, vert=64, strg=80, post=80, pdef=70, idef=68, hdiq=88, pot=74, we=89, clu=86, style="shooter"
    ),
    "bradley beal": dict(
        ppg=14.4, rpg=2.9, apg=3.4, spg=0.9, bpg=0.4, tp3=0.382, ft=0.795, tpar=0.37, ftr=0.19,
        ast_pct=18.5, usg=22.4, orb_pct=2.5, drb_pct=9.4, stl_pct=1.5, blk_pct=1.3, obpm=0.0, dbpm=-0.9,
        rim_pct=0.18, rim_fg=0.68, mid_pct=0.22, mid_fg=0.45, dunk=0.015, ast3=0.75,
        spd=78, agi=80, vert=74, strg=75, post=64, pdef=73, idef=58, hdiq=82, pot=76, we=84, clu=81, style="shooter"
    ),
    "caris levert": dict(
        ppg=10.8, rpg=2.9, apg=3.2, spg=0.9, bpg=0.6, tp3=0.352, ft=0.720, tpar=0.46, ftr=0.24,
        ast_pct=18.8, usg=19.4, orb_pct=2.6, drb_pct=10.5, stl_pct=1.9, blk_pct=2.4, obpm=-0.5, dbpm=0.8,
        rim_pct=0.19, rim_fg=0.63, mid_pct=0.13, mid_fg=0.38, dunk=0.033, ast3=0.73,
        spd=80, agi=82, vert=78, strg=75, post=60, pdef=81, idef=65, hdiq=81, pot=76, we=87, clu=78, style="combo"
    ),
    "dennis schroder": dict(
        ppg=11.6, rpg=2.6, apg=5.0, spg=0.8, bpg=0.2, tp3=0.325, ft=0.835, tpar=0.39, ftr=0.29,
        ast_pct=28.0, usg=21.2, orb_pct=1.7, drb_pct=9.8, stl_pct=1.5, blk_pct=0.6, obpm=-1.0, dbpm=-1.1,
        rim_pct=0.18, rim_fg=0.60, mid_pct=0.21, mid_fg=0.41, dunk=0.000, ast3=0.75,
        spd=86, agi=87, vert=74, strg=66, post=50, pdef=78, idef=50, hdiq=81, pot=76, we=89, clu=80, style="playmaker"
    ),
    "marcus smart": dict(
        ppg=9.0, rpg=2.6, apg=3.2, spg=1.4, bpg=0.3, tp3=0.325, ft=0.790, tpar=0.60, ftr=0.23,
        ast_pct=16.0, usg=16.0, orb_pct=2.5, drb_pct=8.5, stl_pct=2.4, blk_pct=1.1, obpm=-2.6, dbpm=0.7,
        rim_pct=0.10, rim_fg=0.62, mid_pct=0.12, mid_fg=0.44, dunk=0.002, ast3=0.90,
        spd=76, agi=81, vert=73, strg=86, post=68, pdef=88, idef=78, hdiq=86, pot=76, we=94, clu=81, style="3nd"
    ),
    "lonzo ball": dict(
        ppg=7.6, rpg=3.4, apg=3.6, spg=1.3, bpg=0.5, tp3=0.345, ft=0.815, tpar=0.78, ftr=0.12,
        ast_pct=21.0, usg=15.0, orb_pct=3.0, drb_pct=12.5, stl_pct=2.7, blk_pct=2.0, obpm=-1.0, dbpm=1.6,
        rim_pct=0.10, rim_fg=0.55, mid_pct=0.05, mid_fg=0.38, dunk=0.010, ast3=0.92,
        spd=75, agi=79, vert=74, strg=75, post=54, pdef=85, idef=70, hdiq=90, pot=75, we=90, clu=75, style="3nd"
    ),
    "ben simmons": dict(
        ppg=5.8, rpg=5.0, apg=5.8, spg=0.8, bpg=0.5, tp3=0.050, ft=0.560, tpar=0.00, ftr=0.16,
        ast_pct=35.0, usg=13.2, orb_pct=4.5, drb_pct=20.5, stl_pct=1.8, blk_pct=2.0, obpm=-2.3, dbpm=1.9,
        rim_pct=0.58, rim_fg=0.62, mid_pct=0.02, mid_fg=0.25, dunk=0.160, ast3=0.99,
        spd=78, agi=82, vert=79, strg=86, post=68, pdef=86, idef=84, hdiq=82, pot=73, we=68, clu=62, style="playmaker"
    ),
    "jonathan isaac": dict(
        ppg=6.4, rpg=4.6, apg=0.6, spg=1.0, bpg=1.3, tp3=0.315, ft=0.720, tpar=0.44, ftr=0.31,
        ast_pct=5.2, usg=16.4, orb_pct=10.8, drb_pct=22.5, stl_pct=2.6, blk_pct=7.0, obpm=-0.2, dbpm=2.1,
        rim_pct=0.34, rim_fg=0.68, mid_pct=0.10, mid_fg=0.38, dunk=0.140, ast3=0.98,
        spd=78, agi=84, vert=85, strg=81, post=58, pdef=91, idef=94, hdiq=90, pot=77, we=89, clu=73, style="anchor"
    ),
    "kentavious caldwell pope": dict(
        ppg=8.4, rpg=2.4, apg=2.1, spg=1.0, bpg=0.3, tp3=0.365, ft=0.875, tpar=0.56, ftr=0.17,
        ast_pct=11.5, usg=14.0, orb_pct=2.0, drb_pct=8.8, stl_pct=1.9, blk_pct=1.1, obpm=-2.5, dbpm=0.4,
        rim_pct=0.10, rim_fg=0.60, mid_pct=0.22, mid_fg=0.45, dunk=0.010, ast3=0.92,
        spd=78, agi=82, vert=75, strg=75, post=54, pdef=85, idef=65, hdiq=86, pot=74, we=91, clu=78, style="3nd"
    ),
    "kris dunn": dict(
        ppg=7.2, rpg=3.4, apg=3.6, spg=1.7, bpg=0.4, tp3=0.355, ft=0.725, tpar=0.45, ftr=0.13,
        ast_pct=17.5, usg=12.6, orb_pct=3.3, drb_pct=11.5, stl_pct=3.1, blk_pct=1.1, obpm=-2.4, dbpm=2.3,
        rim_pct=0.22, rim_fg=0.71, mid_pct=0.08, mid_fg=0.42, dunk=0.042, ast3=0.99,
        spd=82, agi=88, vert=78, strg=81, post=56, pdef=94, idef=72, hdiq=86, pot=77, we=93, clu=74, style="3nd"
    ),
    "matisse thybulle": dict(
        ppg=6.2, rpg=2.8, apg=1.4, spg=1.8, bpg=0.7, tp3=0.375, ft=0.640, tpar=0.72, ftr=0.10,
        ast_pct=8.0, usg=11.2, orb_pct=2.6, drb_pct=9.2, stl_pct=3.6, blk_pct=2.9, obpm=-2.4, dbpm=2.8,
        rim_pct=0.14, rim_fg=0.80, mid_pct=0.02, mid_fg=0.40, dunk=0.056, ast3=0.97,
        spd=82, agi=88, vert=84, strg=73, post=48, pdef=93, idef=75, hdiq=89, pot=76, we=90, clu=72, style="3nd"
    ),
    "gary payton ii": dict(
        ppg=7.4, rpg=3.4, apg=1.6, spg=1.1, bpg=0.4, tp3=0.295, ft=0.700, tpar=0.33, ftr=0.11,
        ast_pct=15.0, usg=17.2, orb_pct=8.2, drb_pct=16.0, stl_pct=2.8, blk_pct=1.7, obpm=0.1, dbpm=1.6,
        rim_pct=0.41, rim_fg=0.77, mid_pct=0.01, mid_fg=0.25, dunk=0.100, ast3=0.97,
        spd=82, agi=87, vert=88, strg=80, post=56, pdef=91, idef=76, hdiq=87, pot=76, we=94, clu=75, style="3nd"
    ),
    "andre drummond": dict(
        ppg=7.2, rpg=8.6, apg=0.9, spg=0.9, bpg=0.6, tp3=0.250, ft=0.580, tpar=0.18, ftr=0.30,
        ast_pct=7.5, usg=16.8, orb_pct=18.5, drb_pct=32.0, stl_pct=1.9, blk_pct=3.4, obpm=-0.1, dbpm=-0.3,
        rim_pct=0.60, rim_fg=0.56, mid_pct=0.02, mid_fg=0.30, dunk=0.160, ast3=0.99,
        spd=62, agi=61, vert=71, strg=95, post=70, pdef=60, idef=81, hdiq=75, pot=74, we=83, clu=68, style="energy_big"
    ),
    "jusuf nurkic": dict(
        ppg=10.2, rpg=9.6, apg=4.0, spg=1.1, bpg=0.6, tp3=0.330, ft=0.610, tpar=0.22, ftr=0.36,
        ast_pct=22.0, usg=19.8, orb_pct=10.5, drb_pct=32.0, stl_pct=2.1, blk_pct=2.8, obpm=-1.0, dbpm=1.5,
        rim_pct=0.26, rim_fg=0.58, mid_pct=0.07, mid_fg=0.55, dunk=0.028, ast3=0.99,
        spd=59, agi=60, vert=62, strg=94, post=81, pdef=61, idef=84, hdiq=84, pot=76, we=84, clu=73, style="point_big"
    ),
    "dorian finney smith": dict(
        ppg=8.2, rpg=3.9, apg=1.4, spg=0.9, bpg=0.4, tp3=0.395, ft=0.680, tpar=0.70, ftr=0.10,
        ast_pct=7.2, usg=12.6, orb_pct=5.2, drb_pct=11.0, stl_pct=1.6, blk_pct=1.4, obpm=-1.3, dbpm=0.1,
        rim_pct=0.18, rim_fg=0.65, mid_pct=0.05, mid_fg=0.35, dunk=0.040, ast3=0.98,
        spd=75, agi=78, vert=75, strg=84, post=58, pdef=85, idef=81, hdiq=85, pot=75, we=92, clu=76, style="3nd"
    ),
    "royce oneale": dict(
        ppg=9.0, rpg=4.7, apg=2.4, spg=1.0, bpg=0.4, tp3=0.395, ft=0.720, tpar=0.82, ftr=0.06,
        ast_pct=12.8, usg=14.6, orb_pct=3.1, drb_pct=16.8, stl_pct=1.8, blk_pct=1.5, obpm=-0.2, dbpm=0.5,
        rim_pct=0.07, rim_fg=0.74, mid_pct=0.02, mid_fg=0.45, dunk=0.012, ast3=0.95,
        spd=75, agi=78, vert=73, strg=83, post=56, pdef=83, idef=78, hdiq=86, pot=75, we=91, clu=77, style="3nd"
    ),
    "isaac okoro": dict(
        ppg=8.8, rpg=2.7, apg=1.6, spg=0.8, bpg=0.5, tp3=0.335, ft=0.785, tpar=0.51, ftr=0.26,
        ast_pct=8.4, usg=13.2, orb_pct=4.8, drb_pct=7.2, stl_pct=1.4, blk_pct=1.5, obpm=-2.4, dbpm=-0.2,
        rim_pct=0.39, rim_fg=0.65, mid_pct=0.01, mid_fg=0.20, dunk=0.025, ast3=0.94,
        spd=84, agi=88, vert=85, strg=84, post=56, pdef=89, idef=74, hdiq=81, pot=76, we=91, clu=73, style="3nd"
    ),
    "corey kispert": dict(
        ppg=10.2, rpg=2.6, apg=1.6, spg=0.4, bpg=0.2, tp3=0.378, ft=0.815, tpar=0.62, ftr=0.21,
        ast_pct=11.0, usg=18.4, orb_pct=2.3, drb_pct=10.2, stl_pct=0.8, blk_pct=0.7, obpm=-0.3, dbpm=-2.0,
        rim_pct=0.23, rim_fg=0.72, mid_pct=0.02, mid_fg=0.60, dunk=0.020, ast3=0.96,
        spd=78, agi=78, vert=76, strg=77, post=56, pdef=72, idef=62, hdiq=82, pot=76, we=90, clu=76, style="shooter"
    ),
    "dean wade": dict(
        ppg=6.2, rpg=4.3, apg=1.3, spg=0.7, bpg=0.5, tp3=0.365, ft=0.760, tpar=0.74, ftr=0.12,
        ast_pct=7.6, usg=10.2, orb_pct=4.3, drb_pct=16.8, stl_pct=1.6, blk_pct=1.6, obpm=-1.0, dbpm=1.2,
        rim_pct=0.21, rim_fg=0.71, mid_pct=0.03, mid_fg=0.40, dunk=0.060, ast3=0.99,
        spd=76, agi=80, vert=77, strg=82, post=56, pdef=85, idef=82, hdiq=86, pot=76, we=91, clu=74, style="3nd"
    ),
    "aaron wiggins": dict(
        ppg=11.4, rpg=3.4, apg=1.8, spg=0.9, bpg=0.3, tp3=0.378, ft=0.760, tpar=0.51, ftr=0.12,
        ast_pct=11.0, usg=20.6, orb_pct=3.5, drb_pct=12.3, stl_pct=1.8, blk_pct=1.3, obpm=-0.1, dbpm=0.1,
        rim_pct=0.20, rim_fg=0.64, mid_pct=0.09, mid_fg=0.40, dunk=0.024, ast3=0.87,
        spd=82, agi=83, vert=82, strg=76, post=60, pdef=81, idef=68, hdiq=84, pot=79, we=91, clu=78, style="3nd"
    ),
    "kevin huerter": dict(
        ppg=9.8, rpg=3.3, apg=2.5, spg=0.9, bpg=0.5, tp3=0.325, ft=0.750, tpar=0.56, ftr=0.12,
        ast_pct=15.0, usg=18.2, orb_pct=2.2, drb_pct=12.8, stl_pct=1.8, blk_pct=1.9, obpm=-1.4, dbpm=0.2,
        rim_pct=0.17, rim_fg=0.76, mid_pct=0.11, mid_fg=0.46, dunk=0.018, ast3=0.93,
        spd=78, agi=80, vert=75, strg=72, post=54, pdef=76, idef=62, hdiq=82, pot=75, we=87, clu=76, style="shooter"
    ),
    "max strus": dict(
        ppg=9.6, rpg=4.6, apg=2.8, spg=0.6, bpg=0.2, tp3=0.375, ft=0.805, tpar=0.74, ftr=0.11,
        ast_pct=15.0, usg=15.4, orb_pct=4.0, drb_pct=13.5, stl_pct=1.1, blk_pct=0.9, obpm=0.4, dbpm=0.2,
        rim_pct=0.11, rim_fg=0.55, mid_pct=0.04, mid_fg=0.45, dunk=0.015, ast3=0.94,
        spd=78, agi=80, vert=77, strg=78, post=56, pdef=80, idef=67, hdiq=85, pot=76, we=91, clu=79, style="shooter"
    ),
    "tim hardaway jr": dict(
        ppg=11.6, rpg=2.5, apg=1.4, spg=0.5, bpg=0.1, tp3=0.382, ft=0.830, tpar=0.69, ftr=0.22,
        ast_pct=7.4, usg=17.6, orb_pct=0.9, drb_pct=9.2, stl_pct=0.9, blk_pct=0.4, obpm=0.2, dbpm=-1.5,
        rim_pct=0.08, rim_fg=0.68, mid_pct=0.13, mid_fg=0.46, dunk=0.022, ast3=0.89,
        spd=76, agi=77, vert=74, strg=76, post=54, pdef=71, idef=56, hdiq=80, pot=74, we=86, clu=78, style="shooter"
    ),
    "bogdan bogdanovic": dict(
        ppg=10.6, rpg=2.8, apg=2.5, spg=0.8, bpg=0.2, tp3=0.378, ft=0.880, tpar=0.62, ftr=0.14,
        ast_pct=15.0, usg=19.2, orb_pct=2.0, drb_pct=10.8, stl_pct=1.6, blk_pct=0.8, obpm=-0.5, dbpm=-0.4,
        rim_pct=0.04, rim_fg=0.55, mid_pct=0.18, mid_fg=0.52, dunk=0.000, ast3=0.88,
        spd=73, agi=76, vert=67, strg=77, post=60, pdef=73, idef=59, hdiq=85, pot=74, we=90, clu=82, style="shooter"
    ),
    "grant williams": dict(
        ppg=8.8, rpg=4.5, apg=2.0, spg=0.9, bpg=0.6, tp3=0.355, ft=0.815, tpar=0.62, ftr=0.23,
        ast_pct=10.0, usg=15.5, orb_pct=4.5, drb_pct=13.5, stl_pct=1.2, blk_pct=1.6, obpm=-1.2, dbpm=-0.4,
        rim_pct=0.14, rim_fg=0.78, mid_pct=0.09, mid_fg=0.42, dunk=0.040, ast3=0.95,
        spd=71, agi=75, vert=71, strg=89, post=70, pdef=80, idef=84, hdiq=85, pot=75, we=89, clu=76, style="3nd"
    ),
    "nikola jovic": dict(
        ppg=9.6, rpg=3.9, apg=2.6, spg=0.7, bpg=0.3, tp3=0.378, ft=0.820, tpar=0.58, ftr=0.22,
        ast_pct=16.0, usg=18.0, orb_pct=2.7, drb_pct=16.5, stl_pct=1.5, blk_pct=1.2, obpm=-0.5, dbpm=0.8,
        rim_pct=0.16, rim_fg=0.58, mid_pct=0.04, mid_fg=0.35, dunk=0.020, ast3=0.94,
        spd=76, agi=77, vert=75, strg=79, post=68, pdef=76, idef=76, hdiq=84, pot=81, we=89, clu=76, style="stretch_big"
    ),
    "jose alvarado": dict(
        ppg=9.0, rpg=2.4, apg=4.2, spg=1.3, bpg=0.3, tp3=0.365, ft=0.810, tpar=0.62, ftr=0.12,
        ast_pct=24.5, usg=17.8, orb_pct=2.2, drb_pct=10.6, stl_pct=2.5, blk_pct=0.8, obpm=-1.0, dbpm=0.1,
        rim_pct=0.14, rim_fg=0.61, mid_pct=0.08, mid_fg=0.44, dunk=0.000, ast3=0.73,
        spd=85, agi=89, vert=73, strg=70, post=48, pdef=88, idef=52, hdiq=86, pot=76, we=96, clu=79, style="3nd"
    ),
    "jalen smith": dict(
        ppg=9.6, rpg=6.3, apg=1.1, spg=0.4, bpg=0.8, tp3=0.365, ft=0.770, tpar=0.55, ftr=0.23,
        ast_pct=9.0, usg=19.5, orb_pct=9.8, drb_pct=25.8, stl_pct=0.9, blk_pct=3.5, obpm=0.8, dbpm=-0.7,
        rim_pct=0.32, rim_fg=0.75, mid_pct=0.03, mid_fg=0.42, dunk=0.072, ast3=0.99,
        spd=74, agi=75, vert=80, strg=83, post=70, pdef=73, idef=81, hdiq=79, pot=79, we=86, clu=74, style="stretch_big"
    ),
    "precious achiuwa": dict(
        ppg=9.2, rpg=6.5, apg=1.3, spg=0.9, bpg=0.7, tp3=0.290, ft=0.580, tpar=0.15, ftr=0.23,
        ast_pct=8.0, usg=16.8, orb_pct=11.0, drb_pct=21.0, stl_pct=1.8, blk_pct=2.9, obpm=-1.1, dbpm=-0.5,
        rim_pct=0.34, rim_fg=0.68, mid_pct=0.08, mid_fg=0.35, dunk=0.138, ast3=0.99,
        spd=80, agi=82, vert=85, strg=86, post=68, pdef=81, idef=83, hdiq=77, pot=77, we=87, clu=72, style="energy_big"
    ),
    "jaxson hayes": dict(
        ppg=7.6, rpg=5.0, apg=1.0, spg=0.6, bpg=0.9, tp3=0.100, ft=0.680, tpar=0.01, ftr=0.52,
        ast_pct=7.2, usg=12.8, orb_pct=9.4, drb_pct=17.4, stl_pct=1.3, blk_pct=4.1, obpm=-0.1, dbpm=0.7,
        rim_pct=0.60, rim_fg=0.80, mid_pct=0.02, mid_fg=0.30, dunk=0.490, ast3=0.99,
        spd=80, agi=80, vert=90, strg=81, post=62, pdef=76, idef=83, hdiq=76, pot=77, we=84, clu=71, style="energy_big"
    ),
    "terry": dict(),  # unused placeholder
    "terance mann": dict(
        ppg=7.4, rpg=3.0, apg=2.4, spg=0.7, bpg=0.2, tp3=0.365, ft=0.740, tpar=0.41, ftr=0.20,
        ast_pct=15.0, usg=14.2, orb_pct=5.1, drb_pct=10.5, stl_pct=1.4, blk_pct=0.9, obpm=-2.0, dbpm=-0.4,
        rim_pct=0.23, rim_fg=0.69, mid_pct=0.15, mid_fg=0.45, dunk=0.046, ast3=0.84,
        spd=80, agi=82, vert=80, strg=78, post=60, pdef=83, idef=71, hdiq=84, pot=75, we=90, clu=76, style="3nd"
    ),
    "quinten post": dict(
        ppg=8.6, rpg=4.3, apg=1.6, spg=0.5, bpg=0.6, tp3=0.365, ft=0.770, tpar=0.63, ftr=0.10,
        ast_pct=11.9, usg=18.8, orb_pct=6.4, drb_pct=19.7, stl_pct=1.1, blk_pct=2.8, obpm=-1.0, dbpm=-0.1,
        rim_pct=0.14, rim_fg=0.81, mid_pct=0.06, mid_fg=0.48, dunk=0.041, ast3=0.99,
        spd=66, agi=68, vert=71, strg=84, post=73, pdef=67, idef=80, hdiq=82, pot=79, we=90, clu=75, style="stretch_big"
    ),
    "jock landale": dict(
        ppg=9.6, rpg=5.5, apg=1.6, spg=0.5, bpg=0.5, tp3=0.380, ft=0.660, tpar=0.37, ftr=0.23,
        ast_pct=11.0, usg=18.4, orb_pct=12.6, drb_pct=15.2, stl_pct=1.1, blk_pct=2.2, obpm=0.7, dbpm=-0.9,
        rim_pct=0.33, rim_fg=0.66, mid_pct=0.07, mid_fg=0.42, dunk=0.062, ast3=0.95,
        spd=68, agi=69, vert=72, strg=87, post=76, pdef=67, idef=80, hdiq=83, pot=76, we=91, clu=74, style="stretch_big"
    ),
    "tristan da silva": dict(
        ppg=10.8, rpg=3.7, apg=1.6, spg=0.7, bpg=0.3, tp3=0.390, ft=0.840, tpar=0.58, ftr=0.13,
        ast_pct=9.2, usg=16.5, orb_pct=4.1, drb_pct=12.0, stl_pct=1.3, blk_pct=1.0, obpm=0.0, dbpm=-0.5,
        rim_pct=0.13, rim_fg=0.75, mid_pct=0.07, mid_fg=0.38, dunk=0.044, ast3=0.97,
        spd=78, agi=79, vert=77, strg=77, post=66, pdef=80, idef=73, hdiq=85, pot=81, we=91, clu=77, style="3nd"
    ),
    "caleb martin": dict(
        ppg=8.6, rpg=3.9, apg=2.1, spg=1.0, bpg=0.4, tp3=0.380, ft=0.720, tpar=0.44, ftr=0.28,
        ast_pct=11.0, usg=15.2, orb_pct=4.5, drb_pct=12.0, stl_pct=1.8, blk_pct=1.6, obpm=-1.8, dbpm=0.0,
        rim_pct=0.16, rim_fg=0.74, mid_pct=0.18, mid_fg=0.52, dunk=0.035, ast3=0.98,
        spd=80, agi=82, vert=80, strg=78, post=60, pdef=84, idef=73, hdiq=83, pot=76, we=90, clu=79, style="3nd"
    ),
    "pelle larsson": dict(
        ppg=11.0, rpg=3.5, apg=3.2, spg=0.7, bpg=0.2, tp3=0.345, ft=0.795, tpar=0.37, ftr=0.40,
        ast_pct=16.8, usg=16.8, orb_pct=3.8, drb_pct=9.9, stl_pct=1.2, blk_pct=0.8, obpm=-1.0, dbpm=0.0,
        rim_pct=0.31, rim_fg=0.76, mid_pct=0.04, mid_fg=0.38, dunk=0.050, ast3=0.96,
        spd=80, agi=82, vert=78, strg=80, post=60, pdef=82, idef=71, hdiq=85, pot=80, we=92, clu=76, style="3nd"
    ),
    "gui santos": dict(
        ppg=9.0, rpg=3.9, apg=2.2, spg=0.9, bpg=0.3, tp3=0.350, ft=0.725, tpar=0.47, ftr=0.26,
        ast_pct=16.7, usg=18.7, orb_pct=5.9, drb_pct=15.6, stl_pct=2.1, blk_pct=1.5, obpm=-0.9, dbpm=0.3,
        rim_pct=0.26, rim_fg=0.72, mid_pct=0.01, mid_fg=0.35, dunk=0.012, ast3=0.99,
        spd=79, agi=80, vert=79, strg=81, post=66, pdef=81, idef=76, hdiq=84, pot=80, we=92, clu=75, style="two_way"
    ),
    "jake laravia": dict(
        ppg=8.2, rpg=4.0, apg=1.8, spg=1.2, bpg=0.5, tp3=0.355, ft=0.765, tpar=0.46, ftr=0.30,
        ast_pct=10.5, usg=14.4, orb_pct=6.9, drb_pct=12.0, stl_pct=2.4, blk_pct=1.7, obpm=-1.3, dbpm=0.7,
        rim_pct=0.26, rim_fg=0.69, mid_pct=0.05, mid_fg=0.30, dunk=0.078, ast3=0.99,
        spd=79, agi=80, vert=78, strg=82, post=64, pdef=82, idef=77, hdiq=84, pot=79, we=91, clu=75, style="3nd"
    ),
    "deanthony melton": dict(
        ppg=11.6, rpg=3.3, apg=2.7, spg=1.5, bpg=0.4, tp3=0.350, ft=0.810, tpar=0.55, ftr=0.22,
        ast_pct=16.5, usg=22.0, orb_pct=3.5, drb_pct=12.2, stl_pct=3.1, blk_pct=1.5, obpm=-1.5, dbpm=0.7,
        rim_pct=0.13, rim_fg=0.69, mid_pct=0.08, mid_fg=0.38, dunk=0.010, ast3=0.83,
        spd=81, agi=85, vert=79, strg=79, post=54, pdef=88, idef=68, hdiq=84, pot=77, we=90, clu=77, style="3nd"
    ),
    "jarace walker": dict(
        ppg=9.4, rpg=4.6, apg=2.2, spg=0.8, bpg=0.3, tp3=0.355, ft=0.745, tpar=0.50, ftr=0.23,
        ast_pct=13.5, usg=19.2, orb_pct=2.6, drb_pct=19.2, stl_pct=1.7, blk_pct=1.4, obpm=-1.8, dbpm=-0.2,
        rim_pct=0.18, rim_fg=0.58, mid_pct=0.12, mid_fg=0.42, dunk=0.046, ast3=0.93,
        spd=79, agi=80, vert=82, strg=86, post=70, pdef=82, idef=81, hdiq=81, pot=82, we=87, clu=75, style="two_way"
    ),
    "taylor hendricks": dict(
        ppg=8.6, rpg=4.8, apg=1.0, spg=0.9, bpg=0.9, tp3=0.345, ft=0.785, tpar=0.50, ftr=0.20,
        ast_pct=6.8, usg=16.2, orb_pct=6.2, drb_pct=15.4, stl_pct=2.1, blk_pct=2.5, obpm=-1.5, dbpm=-0.7,
        rim_pct=0.26, rim_fg=0.69, mid_pct=0.03, mid_fg=0.50, dunk=0.090, ast3=0.99,
        spd=81, agi=82, vert=85, strg=79, post=62, pdef=83, idef=82, hdiq=80, pot=83, we=89, clu=74, style="3nd"
    ),
    "noah clowney": dict(
        ppg=10.8, rpg=4.1, apg=1.4, spg=0.7, bpg=0.7, tp3=0.335, ft=0.815, tpar=0.62, ftr=0.31,
        ast_pct=8.5, usg=20.0, orb_pct=3.6, drb_pct=15.5, stl_pct=1.3, blk_pct=2.2, obpm=-2.5, dbpm=-1.0,
        rim_pct=0.14, rim_fg=0.72, mid_pct=0.05, mid_fg=0.35, dunk=0.055, ast3=0.98,
        spd=78, agi=80, vert=83, strg=78, post=64, pdef=79, idef=81, hdiq=79, pot=83, we=89, clu=74, style="stretch_big"
    ),
    "gradey dick": dict(
        ppg=10.6, rpg=2.8, apg=1.4, spg=0.8, bpg=0.2, tp3=0.345, ft=0.840, tpar=0.47, ftr=0.22,
        ast_pct=7.4, usg=19.2, orb_pct=3.8, drb_pct=10.9, stl_pct=1.8, blk_pct=0.6, obpm=-2.6, dbpm=-0.8,
        rim_pct=0.26, rim_fg=0.69, mid_pct=0.13, mid_fg=0.34, dunk=0.072, ast3=0.99,
        spd=80, agi=80, vert=80, strg=72, post=56, pdef=75, idef=60, hdiq=79, pot=81, we=89, clu=76, style="shooter"
    ),
    "marvin bagley iii": dict(
        ppg=10.4, rpg=6.0, apg=1.4, spg=0.5, bpg=0.7, tp3=0.450, ft=0.680, tpar=0.14, ftr=0.34,
        ast_pct=10.2, usg=18.8, orb_pct=13.2, drb_pct=19.3, stl_pct=1.1, blk_pct=3.0, obpm=1.6, dbpm=-1.0,
        rim_pct=0.50, rim_fg=0.71, mid_pct=0.03, mid_fg=0.62, dunk=0.190, ast3=0.99,
        spd=77, agi=77, vert=85, strg=84, post=76, pdef=71, idef=78, hdiq=78, pot=78, we=84, clu=73, style="energy_big"
    ),
    "luka garza": dict(
        ppg=8.4, rpg=4.2, apg=1.0, spg=0.4, bpg=0.4, tp3=0.405, ft=0.770, tpar=0.41, ftr=0.32,
        ast_pct=8.5, usg=17.8, orb_pct=15.0, drb_pct=13.0, stl_pct=1.2, blk_pct=2.4, obpm=2.0, dbpm=0.1,
        rim_pct=0.31, rim_fg=0.68, mid_pct=0.05, mid_fg=0.50, dunk=0.020, ast3=0.97,
        spd=62, agi=63, vert=66, strg=90, post=82, pdef=60, idef=74, hdiq=84, pot=77, we=94, clu=75, style="stretch_big"
    ),
    "oso ighodaro": dict(
        ppg=6.8, rpg=4.6, apg=1.8, spg=0.8, bpg=0.7, tp3=0.050, ft=0.620, tpar=0.00, ftr=0.31,
        ast_pct=13.5, usg=12.0, orb_pct=8.2, drb_pct=17.8, stl_pct=1.9, blk_pct=3.0, obpm=-2.2, dbpm=2.1,
        rim_pct=0.50, rim_fg=0.78, mid_pct=0.10, mid_fg=0.48, dunk=0.335, ast3=0.99,
        spd=80, agi=83, vert=84, strg=80, post=68, pdef=82, idef=84, hdiq=86, pot=80, we=92, clu=73, style="energy_big"
    ),
    "scotty pippen jr": dict(
        ppg=10.4, rpg=3.0, apg=4.5, spg=1.5, bpg=0.4, tp3=0.368, ft=0.740, tpar=0.35, ftr=0.28,
        ast_pct=27.5, usg=19.8, orb_pct=4.1, drb_pct=12.0, stl_pct=2.9, blk_pct=1.6, obpm=0.0, dbpm=1.8,
        rim_pct=0.28, rim_fg=0.64, mid_pct=0.14, mid_fg=0.42, dunk=0.015, ast3=0.82,
        spd=84, agi=88, vert=77, strg=72, post=52, pdef=88, idef=60, hdiq=85, pot=79, we=94, clu=78, style="3nd"
    ),
    "mike conley": dict(
        ppg=6.8, rpg=2.2, apg=4.0, spg=0.9, bpg=0.2, tp3=0.385, ft=0.880, tpar=0.72, ftr=0.21,
        ast_pct=22.5, usg=13.0, orb_pct=2.0, drb_pct=8.8, stl_pct=1.9, blk_pct=0.9, obpm=-1.0, dbpm=1.1,
        rim_pct=0.08, rim_fg=0.55, mid_pct=0.12, mid_fg=0.42, dunk=0.000, ast3=0.80,
        spd=70, agi=75, vert=62, strg=69, post=54, pdef=78, idef=54, hdiq=93, pot=73, we=94, clu=84, style="playmaker"
    ),
    "tyus jones": dict(
        ppg=7.8, rpg=2.0, apg=4.6, spg=0.8, bpg=0.1, tp3=0.360, ft=0.870, tpar=0.56, ftr=0.07,
        ast_pct=25.0, usg=13.8, orb_pct=1.7, drb_pct=7.5, stl_pct=1.7, blk_pct=0.3, obpm=-0.8, dbpm=-0.4,
        rim_pct=0.08, rim_fg=0.56, mid_pct=0.22, mid_fg=0.44, dunk=0.000, ast3=0.85,
        spd=77, agi=81, vert=64, strg=66, post=50, pdef=74, idef=48, hdiq=92, pot=75, we=91, clu=78, style="playmaker"
    ),
    "jordan clarkson": dict(
        ppg=10.8, rpg=2.3, apg=2.1, spg=0.5, bpg=0.1, tp3=0.335, ft=0.815, tpar=0.43, ftr=0.22,
        ast_pct=15.0, usg=23.5, orb_pct=4.0, drb_pct=7.8, stl_pct=1.3, blk_pct=0.8, obpm=-0.8, dbpm=-1.8,
        rim_pct=0.18, rim_fg=0.64, mid_pct=0.14, mid_fg=0.38, dunk=0.013, ast3=0.90,
        spd=79, agi=81, vert=75, strg=71, post=56, pdef=68, idef=50, hdiq=75, pot=74, we=84, clu=80, style="combo"
    ),
    "jaylin williams": dict(
        ppg=6.5, rpg=5.6, apg=2.6, spg=0.5, bpg=0.6, tp3=0.380, ft=0.770, tpar=0.72, ftr=0.26,
        ast_pct=16.0, usg=15.6, orb_pct=2.8, drb_pct=26.6, stl_pct=1.2, blk_pct=3.2, obpm=0.0, dbpm=2.8,
        rim_pct=0.12, rim_fg=0.64, mid_pct=0.07, mid_fg=0.48, dunk=0.034, ast3=0.99,
        spd=68, agi=71, vert=70, strg=88, post=70, pdef=74, idef=84, hdiq=89, pot=79, we=93, clu=75, style="stretch_big"
    ),
    "kevon looney": dict(
        ppg=4.8, rpg=6.5, apg=1.8, spg=0.6, bpg=0.5, tp3=0.050, ft=0.620, tpar=0.01, ftr=0.36,
        ast_pct=14.2, usg=12.4, orb_pct=15.5, drb_pct=26.0, stl_pct=1.6, blk_pct=2.8, obpm=-0.9, dbpm=1.3,
        rim_pct=0.68, rim_fg=0.64, mid_pct=0.02, mid_fg=0.30, dunk=0.150, ast3=0.99,
        spd=62, agi=65, vert=66, strg=91, post=70, pdef=71, idef=85, hdiq=89, pot=74, we=95, clu=75, style="anchor"
    ),
    "clint capela": dict(
        ppg=8.6, rpg=8.6, apg=1.1, spg=0.6, bpg=1.0, tp3=0.050, ft=0.550, tpar=0.00, ftr=0.28,
        ast_pct=7.2, usg=16.8, orb_pct=16.5, drb_pct=27.5, stl_pct=1.3, blk_pct=4.4, obpm=-0.1, dbpm=-0.4,
        rim_pct=0.72, rim_fg=0.63, mid_pct=0.01, mid_fg=0.20, dunk=0.280, ast3=0.99,
        spd=66, agi=67, vert=77, strg=88, post=66, pdef=66, idef=85, hdiq=81, pot=75, we=87, clu=72, style="anchor"
    ),
    "kyle anderson": dict(
        ppg=6.2, rpg=3.6, apg=3.2, spg=0.9, bpg=0.6, tp3=0.310, ft=0.690, tpar=0.21, ftr=0.24,
        ast_pct=21.5, usg=15.2, orb_pct=5.1, drb_pct=15.5, stl_pct=2.0, blk_pct=2.8, obpm=-0.9, dbpm=2.3,
        rim_pct=0.25, rim_fg=0.62, mid_pct=0.15, mid_fg=0.40, dunk=0.020, ast3=0.96,
        spd=61, agi=69, vert=63, strg=81, post=72, pdef=83, idef=82, hdiq=92, pot=74, we=90, clu=76, style="playmaker"
    ),
    "landry shamet": dict(
        ppg=9.2, rpg=1.8, apg=1.4, spg=0.6, bpg=0.2, tp3=0.415, ft=0.760, tpar=0.71, ftr=0.21,
        ast_pct=8.8, usg=15.4, orb_pct=2.3, drb_pct=6.6, stl_pct=1.2, blk_pct=0.7, obpm=0.0, dbpm=0.0,
        rim_pct=0.17, rim_fg=0.65, mid_pct=0.08, mid_fg=0.48, dunk=0.012, ast3=0.96,
        spd=79, agi=81, vert=75, strg=71, post=50, pdef=78, idef=55, hdiq=82, pot=76, we=89, clu=77, style="shooter"
    ),
    "dru smith": dict(
        ppg=7.2, rpg=2.8, apg=3.1, spg=1.5, bpg=0.4, tp3=0.320, ft=0.770, tpar=0.40, ftr=0.32,
        ast_pct=20.0, usg=15.2, orb_pct=5.6, drb_pct=10.2, stl_pct=4.1, blk_pct=1.6, obpm=-1.5, dbpm=3.6,
        rim_pct=0.26, rim_fg=0.60, mid_pct=0.05, mid_fg=0.48, dunk=0.000, ast3=0.92,
        spd=82, agi=87, vert=77, strg=77, post=52, pdef=91, idef=66, hdiq=86, pot=77, we=94, clu=75, style="3nd"
    ),
    "paul reed": dict(
        ppg=7.4, rpg=5.8, apg=1.4, spg=0.9, bpg=1.0, tp3=0.350, ft=0.730, tpar=0.10, ftr=0.20,
        ast_pct=10.0, usg=16.0, orb_pct=13.0, drb_pct=20.5, stl_pct=2.2, blk_pct=4.6, obpm=-0.5, dbpm=1.1,
        rim_pct=0.35, rim_fg=0.72, mid_pct=0.14, mid_fg=0.32, dunk=0.090, ast3=0.90,
        spd=78, agi=81, vert=83, strg=82, post=64, pdef=81, idef=85, hdiq=81, pot=77, we=93, clu=73, style="energy_big"
    ),
    "kelly olynyk": dict(
        ppg=8.5, rpg=4.7, apg=2.9, spg=0.8, bpg=0.4, tp3=0.405, ft=0.770, tpar=0.34, ftr=0.36,
        ast_pct=25.0, usg=17.5, orb_pct=6.5, drb_pct=19.0, stl_pct=1.9, blk_pct=1.5, obpm=0.6, dbpm=0.9,
        rim_pct=0.32, rim_fg=0.66, mid_pct=0.08, mid_fg=0.42, dunk=0.020, ast3=0.97,
        spd=64, agi=66, vert=64, strg=84, post=78, pdef=67, idef=75, hdiq=89, pot=75, we=89, clu=77, style="point_big"
    ),
    "larry nance jr": dict(
        ppg=7.5, rpg=4.6, apg=1.6, spg=0.8, bpg=0.5, tp3=0.405, ft=0.710, tpar=0.52, ftr=0.18,
        ast_pct=12.0, usg=13.5, orb_pct=8.0, drb_pct=19.0, stl_pct=2.1, blk_pct=1.8, obpm=-0.1, dbpm=1.4,
        rim_pct=0.30, rim_fg=0.82, mid_pct=0.04, mid_fg=0.40, dunk=0.120, ast3=0.98,
        spd=75, agi=77, vert=82, strg=84, post=66, pdef=80, idef=81, hdiq=86, pot=75, we=91, clu=74, style="energy_big"
    ),
    "kevin love": dict(
        ppg=7.2, rpg=5.8, apg=2.0, spg=0.4, bpg=0.2, tp3=0.365, ft=0.820, tpar=0.69, ftr=0.28,
        ast_pct=17.0, usg=20.0, orb_pct=6.5, drb_pct=33.0, stl_pct=0.9, blk_pct=1.0, obpm=1.6, dbpm=0.5,
        rim_pct=0.18, rim_fg=0.62, mid_pct=0.06, mid_fg=0.38, dunk=0.005, ast3=0.98,
        spd=50, agi=52, vert=54, strg=86, post=79, pdef=56, idef=72, hdiq=91, pot=72, we=88, clu=80, style="stretch_big"
    ),
    "seth curry": dict(
        ppg=6.8, rpg=1.6, apg=1.2, spg=0.5, bpg=0.1, tp3=0.435, ft=0.880, tpar=0.54, ftr=0.12,
        ast_pct=9.5, usg=16.0, orb_pct=2.0, drb_pct=8.5, stl_pct=1.3, blk_pct=0.5, obpm=-0.8, dbpm=-1.0,
        rim_pct=0.10, rim_fg=0.60, mid_pct=0.24, mid_fg=0.48, dunk=0.000, ast3=0.86,
        spd=74, agi=77, vert=64, strg=68, post=50, pdef=68, idef=46, hdiq=84, pot=72, we=89, clu=79, style="shooter"
    ),
    "doug mcdermott": dict(
        ppg=6.0, rpg=1.3, apg=1.0, spg=0.3, bpg=0.1, tp3=0.415, ft=0.820, tpar=0.80, ftr=0.07,
        ast_pct=9.5, usg=15.0, orb_pct=1.2, drb_pct=6.0, stl_pct=0.8, blk_pct=0.2, obpm=-1.2, dbpm=-2.0,
        rim_pct=0.12, rim_fg=0.68, mid_pct=0.04, mid_fg=0.42, dunk=0.005, ast3=0.97,
        spd=71, agi=72, vert=68, strg=75, post=56, pdef=64, idef=58, hdiq=82, pot=71, we=88, clu=75, style="shooter"
    ),
    "tacko fall": dict(
        ppg=3.2, rpg=4.5, apg=0.3, spg=0.2, bpg=1.4, tp3=0.050, ft=0.440, tpar=0.00, ftr=0.52,
        ast_pct=3.0, usg=14.0, orb_pct=14.0, drb_pct=24.0, stl_pct=0.6, blk_pct=9.0, obpm=-2.5, dbpm=1.2,
        rim_pct=0.88, rim_fg=0.72, mid_pct=0.00, mid_fg=0.20, dunk=0.550, ast3=0.99,
        spd=38, agi=36, vert=52, strg=92, post=62, pdef=42, idef=85, hdiq=66, pot=69, we=85, clu=60, style="anchor"
    ),
    "yuki kawamura": dict(
        ppg=4.5, rpg=1.2, apg=4.2, spg=0.8, bpg=0.0, tp3=0.340, ft=0.840, tpar=0.52, ftr=0.18,
        ast_pct=36.0, usg=19.0, orb_pct=1.2, drb_pct=6.5, stl_pct=2.2, blk_pct=0.1, obpm=-1.2, dbpm=-2.2,
        rim_pct=0.16, rim_fg=0.54, mid_pct=0.14, mid_fg=0.40, dunk=0.000, ast3=0.58,
        spd=91, agi=93, vert=74, strg=48, post=40, pdef=73, idef=35, hdiq=87, pot=75, we=96, clu=78, style="playmaker"
    ),
    "bismack biyombo": dict(
        ppg=4.2, rpg=5.8, apg=0.8, spg=0.4, bpg=1.1, tp3=0.050, ft=0.520, tpar=0.00, ftr=0.45,
        ast_pct=6.0, usg=11.5, orb_pct=12.5, drb_pct=23.5, stl_pct=0.9, blk_pct=5.2, obpm=-2.8, dbpm=1.2,
        rim_pct=0.74, rim_fg=0.64, mid_pct=0.01, mid_fg=0.20, dunk=0.280, ast3=0.99,
        spd=64, agi=66, vert=76, strg=90, post=58, pdef=65, idef=84, hdiq=79, pot=71, we=90, clu=68, style="anchor"
    ),
    "deandre jordan": dict(
        ppg=4.0, rpg=5.4, apg=0.8, spg=0.3, bpg=0.7, tp3=0.050, ft=0.460, tpar=0.00, ftr=0.48,
        ast_pct=7.5, usg=11.5, orb_pct=13.0, drb_pct=25.0, stl_pct=0.8, blk_pct=3.8, obpm=-1.8, dbpm=0.4,
        rim_pct=0.82, rim_fg=0.72, mid_pct=0.00, mid_fg=0.20, dunk=0.450, ast3=0.99,
        spd=58, agi=58, vert=72, strg=92, post=60, pdef=56, idef=81, hdiq=81, pot=70, we=88, clu=68, style="anchor"
    ),
    "haywood highsmith": dict(
        ppg=6.5, rpg=3.4, apg=1.4, spg=0.9, bpg=0.5, tp3=0.382, ft=0.700, tpar=0.59, ftr=0.11,
        ast_pct=8.0, usg=11.8, orb_pct=4.8, drb_pct=11.4, stl_pct=1.9, blk_pct=2.0, obpm=-2.2, dbpm=1.0,
        rim_pct=0.22, rim_fg=0.65, mid_pct=0.06, mid_fg=0.38, dunk=0.045, ast3=0.98,
        spd=79, agi=83, vert=79, strg=83, post=58, pdef=88, idef=81, hdiq=85, pot=76, we=92, clu=75, style="3nd"
    ),
    "spencer dinwiddie": dict(
        ppg=10.5, rpg=2.5, apg=4.4, spg=0.8, bpg=0.2, tp3=0.335, ft=0.805, tpar=0.50, ftr=0.34,
        ast_pct=22.4, usg=17.6, orb_pct=1.1, drb_pct=9.4, stl_pct=1.4, blk_pct=0.8, obpm=-1.0, dbpm=-0.7,
        rim_pct=0.18, rim_fg=0.62, mid_pct=0.14, mid_fg=0.40, dunk=0.015, ast3=0.72,
        spd=79, agi=80, vert=75, strg=75, post=58, pdef=73, idef=58, hdiq=82, pot=74, we=84, clu=80, style="playmaker"
    ),
    "rob dillingham": dict(
        ppg=7.2, rpg=1.8, apg=2.6, spg=0.7, bpg=0.1, tp3=0.330, ft=0.760, tpar=0.33, ftr=0.14,
        ast_pct=20.6, usg=23.1, orb_pct=2.1, drb_pct=12.2, stl_pct=2.3, blk_pct=0.5, obpm=-6.0, dbpm=-0.9,
        rim_pct=0.18, rim_fg=0.54, mid_pct=0.16, mid_fg=0.36, dunk=0.002, ast3=0.65,
        spd=88, agi=91, vert=79, strg=56, post=44, pdef=69, idef=42, hdiq=70, pot=82, we=84, clu=75, style="combo"
    ),
    "bronny james": dict(
        ppg=3.6, rpg=1.4, apg=1.4, spg=0.6, bpg=0.2, tp3=0.305, ft=0.740, tpar=0.52, ftr=0.16,
        ast_pct=14.0, usg=16.5, orb_pct=2.2, drb_pct=8.5, stl_pct=2.2, blk_pct=1.2, obpm=-4.5, dbpm=0.4,
        rim_pct=0.22, rim_fg=0.58, mid_pct=0.10, mid_fg=0.34, dunk=0.035, ast3=0.88,
        spd=84, agi=87, vert=85, strg=76, post=48, pdef=81, idef=58, hdiq=79, pot=76, we=92, clu=71, style="3nd"
    ),
}

# Remove empty placeholder if present
REAL_PROFILES.pop("terry", None)

# ---------------------------------------------------------------------------
# 3. EXACT SHARED FORMULAS (MIRRORED 1:1 IN app/src/engine/badgeEngine.ts)
# ---------------------------------------------------------------------------
POSITION_WEIGHTS: Dict[str, Dict[str, float]] = {
    "PG": {
        "ballHandle": 0.070, "passVision": 0.065, "passAccuracy": 0.065, "passIQ": 0.055, "speedWithBall": 0.055,
        "threePoint": 0.080, "offDribbleShot": 0.075, "drivingLayup": 0.065, "midRange": 0.055, "shotIQ": 0.055,
        "perimeterDef": 0.080, "helpDefIQ": 0.045, "steal": 0.035, "speed": 0.050, "agility": 0.045,
        "freeThrow": 0.035, "drawFoul": 0.040, "closeShot": 0.040, "stamina": 0.025, "hustle": 0.020,
        "defRebound": 0.015, "strength": 0.015, "interiorDef": 0.010,
    },
    "SG": {
        "threePoint": 0.090, "offDribbleShot": 0.075, "midRange": 0.065, "drivingLayup": 0.065, "shotIQ": 0.055,
        "perimeterDef": 0.075, "ballHandle": 0.055, "speed": 0.050, "agility": 0.050, "closeShot": 0.050,
        "freeThrow": 0.035, "drawFoul": 0.045, "passAccuracy": 0.035, "passVision": 0.035, "speedWithBall": 0.035,
        "drivingDunk": 0.035, "steal": 0.035, "helpDefIQ": 0.045, "vertical": 0.020, "stamina": 0.020,
        "hustle": 0.015, "defRebound": 0.020, "passIQ": 0.025, "strength": 0.015, "interiorDef": 0.015,
    },
    "SF": {
        "threePoint": 0.075, "perimeterDef": 0.070, "closeShot": 0.055, "drivingLayup": 0.060, "midRange": 0.055,
        "offDribbleShot": 0.055, "shotIQ": 0.055, "helpDefIQ": 0.060, "interiorDef": 0.045, "defRebound": 0.045,
        "drivingDunk": 0.045, "ballHandle": 0.045, "passAccuracy": 0.040, "passVision": 0.035, "speed": 0.045,
        "agility": 0.045, "strength": 0.040, "vertical": 0.030, "drawFoul": 0.040, "freeThrow": 0.030,
        "steal": 0.030, "block": 0.020, "stamina": 0.020, "hustle": 0.020, "passIQ": 0.030,
        "speedWithBall": 0.025, "boxout": 0.020, "offRebound": 0.015, "postControl": 0.020,
    },
    "PF": {
        "interiorDef": 0.065, "defRebound": 0.060, "closeShot": 0.065, "helpDefIQ": 0.055, "strength": 0.050,
        "boxout": 0.045, "threePoint": 0.060, "midRange": 0.055, "drivingLayup": 0.055, "drivingDunk": 0.045,
        "standingDunk": 0.035, "block": 0.040, "perimeterDef": 0.050, "shotIQ": 0.050, "drawFoul": 0.045,
        "offRebound": 0.035, "postControl": 0.050, "agility": 0.035, "vertical": 0.030, "speed": 0.030,
        "passVision": 0.035, "passAccuracy": 0.035, "passIQ": 0.030, "ballHandle": 0.030, "freeThrow": 0.030,
        "hustle": 0.020, "stamina": 0.020, "steal": 0.020, "offDribbleShot": 0.025, "speedWithBall": 0.015,
    },
    "C": {
        "interiorDef": 0.075, "defRebound": 0.065, "closeShot": 0.080, "block": 0.055, "boxout": 0.050,
        "offRebound": 0.045, "strength": 0.050, "standingDunk": 0.045, "helpDefIQ": 0.055, "postControl": 0.070,
        "shotIQ": 0.055, "drawFoul": 0.050, "drivingLayup": 0.045, "midRange": 0.050, "passVision": 0.050,
        "passAccuracy": 0.045, "passIQ": 0.040, "freeThrow": 0.035, "threePoint": 0.040, "ballHandle": 0.025,
        "perimeterDef": 0.025, "stamina": 0.020, "hustle": 0.015, "vertical": 0.015, "drivingDunk": 0.015,
        "agility": 0.015, "speed": 0.015,
    },
}

# Normalize weight maps to sum strictly to 1.0
for _pos, _wm in POSITION_WEIGHTS.items():
    _tot = sum(_wm.values())
    for _k in list(_wm.keys()):
        _wm[_k] = _wm[_k] / _tot

TIER_POINTS = {"bronze": 1.0, "silver": 2.0, "gold": 3.5, "hof": 5.5}
BADGE_SLOTS = [1.0, 0.92, 0.84, 0.76, 0.68, 0.60, 0.52, 0.44]


def aggregate_master_ratings(sub: Dict[str, int]) -> Dict[str, int]:
    sht = clamp(
        sub["threePoint"] * 0.34
        + sub["midRange"] * 0.24
        + sub["offDribbleShot"] * 0.18
        + sub["freeThrow"] * 0.12
        + sub["shotIQ"] * 0.12,
        40, 99,
    )
    fin = (
        sub["closeShot"] * 0.24
        + sub["drivingLayup"] * 0.24
        + sub["drivingDunk"] * 0.16
        + sub["standingDunk"] * 0.10
        + sub["postControl"] * 0.12
        + sub["drawFoul"] * 0.14
    )
    off = clamp(fin * 0.55 + sht * 0.45, 45, 99)
    ply = clamp(
        sub["passAccuracy"] * 0.24
        + sub["passVision"] * 0.24
        + sub["ballHandle"] * 0.24
        + sub["speedWithBall"] * 0.14
        + sub["passIQ"] * 0.14,
        40, 99,
    )
    def_core = (
        sub["perimeterDef"] * 0.30
        + sub["interiorDef"] * 0.24
        + sub["helpDefIQ"] * 0.22
        + sub["steal"] * 0.12
        + sub["block"] * 0.12
    )
    reb_avg = sub["defRebound"] * 0.45 + sub["offRebound"] * 0.25 + sub["boxout"] * 0.30
    df = clamp(def_core * 0.78 + reb_avg * 0.22, 42, 99)
    ath = clamp(
        sub["speed"] * 0.23
        + sub["agility"] * 0.21
        + sub["vertical"] * 0.20
        + sub["strength"] * 0.16
        + sub["stamina"] * 0.12
        + sub["hustle"] * 0.08,
        42, 99,
    )
    iq = clamp(
        sub["shotIQ"] * 0.24
        + sub["passIQ"] * 0.24
        + sub["helpDefIQ"] * 0.24
        + sub["boxout"] * 0.14
        + sub["postControl"] * 0.14,
        48, 99,
    )
    return {"off": off, "def": df, "sht": sht, "ply": ply, "ath": ath, "iq": iq}


def evaluate_badges(sub: Dict[str, int], tend: Dict[str, int], hidden: Dict[str, Any], pos: str) -> List[Dict[str, str]]:
    """
    Deterministic 36-badge 4-tier evaluator identical to TypeScript badgeEngine.ts.
    """
    badges: List[Tuple[str, str, float]] = []

    def pick_tier(score: float, b: float, s: float, g: float, h: float) -> Optional[str]:
        if score >= h:
            return "hof"
        if score >= g:
            return "gold"
        if score >= s:
            return "silver"
        if score >= b:
            return "bronze"
        return None

    def add(bid: str, score: float, b: float, s: float, g: float, h: float):
        tier = pick_tier(score, b, s, g, h)
        if tier:
            badges.append((bid, tier, score - b))

    # --- SHOOTING (6) ---
    add("limitless_range", sub["threePoint"] * 0.74 + sub["offDribbleShot"] * 0.26 + (tend["shotThree"] - 55) * 0.14, 83, 88, 92, 95.5)
    add("set_shot_specialist", sub["threePoint"] * 0.72 + sub["shotIQ"] * 0.28 + (tend["catchAndShoot"] - 52) * 0.10, 81, 86, 91, 95)
    add("deadeye", sub["midRange"] * 0.48 + sub["threePoint"] * 0.34 + sub["shotIQ"] * 0.18, 82, 87, 91, 94.5)
    add("shifty_shooter", sub["offDribbleShot"] * 0.56 + sub["midRange"] * 0.24 + sub["ballHandle"] * 0.20 + (tend["pullUp"] - 45) * 0.10, 82, 87, 91.5, 95.5)
    add("clutch_shooter", hidden["clutch"] * 0.55 + sub["shotIQ"] * 0.25 + max(sub["midRange"], sub["threePoint"], sub["closeShot"]) * 0.20, 83, 88, 92, 95.5)
    add("slippery_off_ball", sub["threePoint"] * 0.48 + sub["agility"] * 0.22 + sub["stamina"] * 0.15 + sub["shotIQ"] * 0.15 + (tend["catchAndShoot"] - 55) * 0.10, 81, 86, 90.5, 94.5)

    # --- FINISHING (6) ---
    add("posterizer", sub["drivingDunk"] * 0.65 + sub["vertical"] * 0.25 + sub["strength"] * 0.10, 84, 88, 92, 95.5)
    add("paint_prodigy", sub["closeShot"] * 0.65 + sub["shotIQ"] * 0.20 + sub["postControl"] * 0.15, 83, 87.5, 91.5, 95)
    add("layup_mixmaster", sub["drivingLayup"] * 0.65 + sub["agility"] * 0.20 + sub["ballHandle"] * 0.15, 83, 87.5, 91.5, 95)
    add("physical_finisher", sub["drawFoul"] * 0.42 + sub["strength"] * 0.28 + sub["drivingLayup"] * 0.30, 82, 87, 91, 94.5)
    add("aerial_wizard", sub["standingDunk"] * 0.40 + sub["drivingDunk"] * 0.35 + sub["vertical"] * 0.25, 84, 88.5, 92.5, 96)
    add("post_powerhouse", sub["postControl"] * 0.60 + sub["strength"] * 0.25 + sub["closeShot"] * 0.15, 81, 86, 90.5, 94.5)

    # --- PLAYMAKING (6) ---
    add("dimer", sub["passAccuracy"] * 0.55 + sub["passVision"] * 0.30 + sub["passIQ"] * 0.15, 83, 88, 92, 96)
    add("versatile_visionary", sub["passVision"] * 0.60 + sub["passIQ"] * 0.25 + sub["passAccuracy"] * 0.15, 84, 88.5, 92.5, 96)
    add("post_playmaker", sub["postControl"] * 0.45 + sub["passVision"] * 0.35 + sub["passIQ"] * 0.20, 81, 86, 90.5, 94.5)
    add("handles_for_days", sub["ballHandle"] * 0.60 + sub["stamina"] * 0.25 + sub["speedWithBall"] * 0.15, 84, 88.5, 92.5, 96)
    add("ankle_assassin", sub["ballHandle"] * 0.50 + sub["speedWithBall"] * 0.30 + sub["agility"] * 0.20, 84, 88.5, 92.5, 96)
    add("bail_out", sub["passIQ"] * 0.55 + sub["passAccuracy"] * 0.30 + sub["shotIQ"] * 0.15, 84, 88.5, 92.5, 96)

    # --- DEFENSE (6) ---
    add("paint_patroller", sub["interiorDef"] * 0.56 + sub["block"] * 0.28 + sub["helpDefIQ"] * 0.16, 83, 87.5, 91.5, 95)
    add("on_ball_menace", sub["perimeterDef"] * 0.60 + sub["agility"] * 0.25 + sub["strength"] * 0.15, 82, 86.5, 90.5, 94)
    add("challenger", sub["perimeterDef"] * 0.55 + sub["helpDefIQ"] * 0.30 + sub["agility"] * 0.15, 82, 86.5, 90.5, 94)
    add("interceptor", sub["steal"] * 0.60 + sub["helpDefIQ"] * 0.25 + sub["agility"] * 0.15, 82, 86.5, 90.5, 94)
    add("glove", sub["steal"] * 0.65 + sub["perimeterDef"] * 0.25 + sub["hustle"] * 0.10, 83, 87, 91, 94.5)
    add("pick_dodger", sub["perimeterDef"] * 0.45 + sub["agility"] * 0.35 + sub["hustle"] * 0.20, 82, 86.5, 90.5, 94)

    # --- PHYSICAL (6) ---
    add("lightning_launch", sub["speed"] * 0.45 + sub["speedWithBall"] * 0.35 + sub["agility"] * 0.20, 84, 88.5, 92.5, 96)
    add("strong_handle", sub["strength"] * 0.50 + sub["ballHandle"] * 0.35 + sub["drivingLayup"] * 0.15, 81, 86, 90.5, 94.5)
    add("immovable_enforcer", sub["strength"] * 0.50 + max(sub["perimeterDef"], sub["interiorDef"]) * 0.35 + sub["hustle"] * 0.15, 84, 88.5, 92.5, 95.5)
    add("high_flying_denier", sub["block"] * 0.45 + sub["vertical"] * 0.35 + sub["speed"] * 0.20, 81, 86, 90.5, 94.5)
    add("transition_takeover", sub["speed"] * 0.45 + sub["drivingDunk"] * 0.30 + sub["drivingLayup"] * 0.25, 84, 88.5, 92.5, 96)
    add("workhorse", sub["stamina"] * 0.50 + sub["hustle"] * 0.50, 83, 87.5, 91.5, 95)

    # --- REBOUNDING (6) ---
    add("rebound_chaser", sub["defRebound"] * 0.55 + sub["offRebound"] * 0.25 + sub["vertical"] * 0.20, 82, 87, 91, 94.5)
    add("boxout_beast", sub["boxout"] * 0.50 + sub["strength"] * 0.30 + sub["defRebound"] * 0.20, 83, 87.5, 91.5, 95)
    add("putback_boss", sub["offRebound"] * 0.55 + sub["standingDunk"] * 0.25 + sub["closeShot"] * 0.20, 82, 87, 91, 94.5)
    add("break_starter", sub["defRebound"] * 0.45 + sub["passAccuracy"] * 0.35 + sub["passVision"] * 0.20, 81, 86, 90.5, 94.5)
    add("off_glass_hunter", sub["offRebound"] * 0.65 + sub["hustle"] * 0.20 + sub["boxout"] * 0.15, 82, 87, 91, 94.5)
    add("pogo_stick", sub["vertical"] * 0.45 + sub["block"] * 0.30 + sub["offRebound"] * 0.25, 82, 87, 91, 94.5)

    # Sort by tier priority then excess score, cap at top 14 badges to keep cards crisp
    tier_ord = {"hof": 4, "gold": 3, "silver": 2, "bronze": 1}
    badges.sort(key=lambda x: (-tier_ord[x[1]], -x[2], x[0]))
    return [{"id": bid, "tier": tier} for bid, tier, _ in badges[:14]]


POS_BASELINE_OFFSET = {"PG": -1.2, "SG": 1.2, "SF": 2.4, "PF": 2.6, "C": 2.6}


def compute_ovr_breakdown(sub: Dict[str, int], badges: List[Dict[str, str]], pos: str) -> Tuple[int, int, int]:
    pos_tokens = [p.strip().upper() for p in pos.split("/") if p.strip().upper() in POSITION_WEIGHTS]
    if not pos_tokens:
        pos_tokens = ["SF"]

    best_pos_score = 0.0
    for pt in pos_tokens:
        wm = POSITION_WEIGHTS[pt]
        s = sum(sub[k] * w for k, w in wm.items()) + POS_BASELINE_OFFSET[pt]
        if s > best_pos_score:
            best_pos_score = s

    top6 = sorted(sub.values(), reverse=True)[:6]
    top6_mean = sum(top6) / 6.0
    # 84% position-weighted full skill profile + 16% peak strengths
    base_ovr = clamp(best_pos_score * 0.84 + top6_mean * 0.16, 55, 92)

    pts = sorted((TIER_POINTS[b["tier"]] for b in badges), reverse=True)[:8]
    weighted_badge = sum(pt * BADGE_SLOTS[i] for i, pt in enumerate(pts))
    badge_bonus = clamp(weighted_badge / 3.9, 0, 8)
    total_ovr = clamp(base_ovr + badge_bonus, 60, 98)
    return base_ovr, badge_bonus, total_ovr


# ---------------------------------------------------------------------------
# 4. GENERATE 30 SUB-RATINGS, 18 TENDENCIES, HIDDEN PROFILE FOR ANY PLAYER
# ---------------------------------------------------------------------------
def build_player_2k_profile(player: Dict[str, Any], is_fa: bool = False) -> Dict[str, Any]:
    name = player["name"]
    nk = norm_name(name)
    pos = player.get("pos", "SF").upper()
    age = int(player.get("age", 25))
    draft = player.get("draft", "")
    is_tw = bool(player.get("isTwoWay", False))
    old_ovr = int(player.get("ovr", 72))
    note = player.get("note", "")

    primary_pos = pos.split("/")[0].strip()
    is_c = primary_pos == "C" or (primary_pos == "PF" and "C" in pos)
    is_pf = primary_pos == "PF"
    is_sf = primary_pos == "SF"
    is_sg = primary_pos == "SG"
    is_pg = primary_pos == "PG"
    is_big = is_c or is_pf
    is_guard = is_pg or is_sg

    prof = REAL_PROFILES.get(nk)

    # Fallback synthesis from role / draft / age / FA note when player isn't in indexed BBR stat table
    if prof is None:
        h1 = det_hash(name, "s1")
        h2 = det_hash(name, "s2")
        h3 = det_hash(name, "s3")
        h4 = det_hash(name, "s4")

        # Realistic NBA 2K baseline tier for bench / two-way / deep rotation / FA players
        if is_tw:
            base_tier = 65.5 + h1 * 2.5
        elif is_fa:
            base_tier = min(72.5, max(64.5, old_ovr - 2.5 + h1 * 2.0))
        else:
            dm = re.search(r"(202[3-6])\s+R1\s+#(\d+)", draft)
            if dm and age <= 23:
                pk = int(dm.group(2))
                base_tier = 73.0 if pk <= 10 else (71.0 if pk <= 20 else 69.0)
            else:
                base_tier = min(73.5, max(65.5, (old_ovr * 0.55 + 69.0 * 0.45) - 1.5 + h1 * 2.2))

        note_l = note.lower()
        if "3&d" in note_l or "수비" in note_l or "락다운" in note_l:
            style = "3nd"
        elif "슈터" in note_l or "3점" in note_l:
            style = "shooter"
        elif "림" in note_l or "블록" in note_l or "리바운드" in note_l:
            style = "anchor"
        elif "리딩" in note_l or "패스" in note_l or "플레이메이커" in note_l:
            style = "playmaker"
        elif "운동" in note_l or "슬래셔" in note_l or "에너지" in note_l:
            style = "slasher"
        elif is_c:
            style = "stretch_big" if h2 > 0.35 else ("energy_big" if h2 < -0.25 else "anchor")
        elif is_pg:
            style = "playmaker" if h2 > 0.0 else ("shooter" if h2 < -0.35 else "combo")
        elif is_sg:
            style = "shooter" if h2 > 0.1 else ("3nd" if h2 < -0.2 else "slasher")
        elif is_sf:
            style = "3nd" if h2 > 0.05 else ("slasher" if h2 < -0.25 else "two_way")
        else:
            style = "3nd" if h2 > 0.2 else ("slasher" if h2 < -0.25 else "energy_big")

        t_off = (base_tier - 70.0)
        ppg = max(2.2, 5.4 + t_off * 1.1 + h1 * 1.5)
        rpg = max(1.2, (5.2 if is_c else 3.9 if is_pf else 2.7 if is_sf else 1.8) + t_off * 0.25 + h2 * 0.9)
        apg = max(0.5, (2.6 if is_pg else 1.4 if is_sg else 1.0 if is_sf else 0.7) + t_off * 0.15 + h3 * 0.5)
        tp3 = (
            0.378 if style == "shooter"
            else 0.348 if style in ("3nd", "stretch_big")
            else 0.110 if style in ("anchor", "energy_big") and is_c
            else 0.305 + h4 * 0.04
        )
        tpar = (
            0.64 if style == "shooter"
            else 0.54 if style == "3nd"
            else 0.42 if style == "stretch_big"
            else 0.03 if style in ("anchor", "energy_big") and is_c
            else 0.32 if style == "slasher"
            else 0.38
        )
        age_ath_pen = max(0, (age - 28) * 1.6)
        spd = clamp((80 if is_guard else 77 if is_sf else 72 if is_pf else 64) + (5 if style == "slasher" else -3 if style in ("shooter", "anchor") else 0) - age_ath_pen + h3 * 4, 46, 90)
        agi = clamp(spd + (2 if style in ("3nd", "playmaker") else 0) + h4 * 3, 45, 90)
        vert = clamp((72 if is_guard else 76) + (7 if style in ("slasher", "energy_big") else -4 if style == "shooter" else 0) - age_ath_pen + h2 * 5, 48, 90)
        strg = clamp((66 if is_guard else 74 if is_sf else 80 if is_pf else 83) + (3 if style in ("anchor", "energy_big") else 0) + h1 * 4, 50, 92)

        pdef = clamp(69 + (7 if style == "3nd" else -4 if style == "shooter" else 0) + t_off * 1.1 + h4 * 4 - (7 if is_c else 0), 50, 84)
        idef = clamp((76 if is_c else 72 if is_pf else 64 if is_sf else 48) + (5 if style == "anchor" else 0) + t_off * 0.9 + h3 * 4, 38, 84)
        hdiq = clamp(69 + (4 if style in ("3nd", "anchor", "playmaker") else 0) + (2 if age >= 28 else -2 if age <= 21 else 0) + t_off * 0.7 + h1 * 4, 56, 84)
        post = clamp((66 if is_big else 48) + t_off * 0.7 + h2 * 5, 38, 80)

        prof = dict(
            ppg=ppg, rpg=rpg, apg=apg, spg=0.55 + (0.35 if style == "3nd" else 0),
            bpg=(0.85 if style == "anchor" else 0.5 if is_big else 0.2),
            tp3=tp3, ft=0.79 if style == "shooter" else (0.62 if is_c and style != "stretch_big" else 0.72),
            tpar=tpar, ftr=0.20 + (0.08 if style in ("slasher", "anchor") else -0.05 if style == "shooter" else 0),
            ast_pct=18.0 if style == "playmaker" else (11.5 if is_guard else 7.0),
            usg=14.5 + t_off * 0.85,
            orb_pct=9.5 if is_c else (6.0 if is_pf else 2.8),
            drb_pct=18.5 if is_c else (14.5 if is_pf else 10.0),
            stl_pct=1.9 if style == "3nd" else 1.2,
            blk_pct=3.8 if style == "anchor" else (2.0 if is_big else 0.8),
            obpm=-3.0 + t_off * 0.55, dbpm=(0.5 if style in ("3nd", "anchor") else -0.9) + h4 * 0.5,
            rim_pct=0.52 if is_c and style != "stretch_big" else (0.30 if style == "slasher" else 0.15),
            rim_fg=0.65 if is_big else 0.59,
            mid_pct=0.10 if style in ("shooter", "combo", "iso") else 0.05,
            mid_fg=0.38,
            dunk=0.18 if is_c and style != "stretch_big" else (0.08 if style == "slasher" else 0.02),
            ast3=0.94 if style in ("shooter", "3nd", "stretch_big") else 0.80,
            spd=spd, agi=agi, vert=vert, strg=strg, post=post, pdef=pdef, idef=idef, hdiq=hdiq,
            pot=clamp(base_tier + (9 if age <= 20 else 6 if age <= 22 else 3 if age <= 24 else 0) + h3 * 3, 68, 84),
            we=clamp(80 + h2 * 8, 64, 93),
            clu=clamp(67 + t_off * 1.1 + h1 * 5, 54, 82),
            style=style,
        )

    # Now map the real/synthesized profile cleanly into 30 NBA 2K Sub-Ratings!
    ppg = prof["ppg"]
    rpg = prof["rpg"]
    apg = prof["apg"]
    bpg = prof.get("bpg", 0.4)
    tp3 = prof["tp3"]
    ft = prof["ft"]
    tpar = prof["tpar"]
    ftr = prof["ftr"]
    ast_pct = prof["ast_pct"]
    usg = prof["usg"]
    orb_pct = prof["orb_pct"]
    drb_pct = prof["drb_pct"]
    stl_pct = prof["stl_pct"]
    blk_pct = prof["blk_pct"]
    obpm = prof["obpm"]
    dbpm = prof["dbpm"]
    rim_pct = prof["rim_pct"]
    rim_fg = prof["rim_fg"]
    mid_pct = prof["mid_pct"]
    mid_fg = prof["mid_fg"]
    dunk = prof["dunk"]
    ast3 = prof["ast3"]
    style = prof.get("style", "two_way")

    # Dampen high positive OBPM for low-usage bench role players so 13-PPG specialists don't out-rate 26-PPG All-NBA stars
    vol_factor = min(1.0, max(0.35, (ppg - 6.0) / 15.0))
    eff_obpm = obpm * vol_factor if obpm > 0 else obpm

    # 1. SHOOTING (5)
    # 3-Point: genuine non-shooters (Gobert/Duren/Claxton/Adams/Mitch Rob/Giannis/Zion/Amen) stay genuinely polarized!
    if tpar < 0.05:
        three_pt = clamp(25 + tp3 * 80 + tpar * 90, 25, 52)
    elif tpar < 0.14:
        three_pt = clamp(44 + tp3 * 55 + tpar * 70, 44, 67)
    else:
        vol_bonus = min(10.0, max(-5.0, (tpar - 0.28) * 16.0))
        acc_score = 54 + (tp3 - 0.25) * 200.0
        star_3_lift = 4.0 if (ppg >= 20 and tp3 >= 0.37 and tpar >= 0.38) else 0.0
        goat_3_lift = 5.0 if (tp3 >= 0.395 and tpar >= 0.54 and ppg >= 22) else 0.0
        three_pt = clamp(acc_score + vol_bonus + star_3_lift + goat_3_lift, 50, 99)

    # Free Throw directly from real FT%
    free_throw = clamp(42 + (ft - 0.45) * 114.0, 38, 98)

    # Mid-Range from real 10-3P FG% + volume + scoring impact
    if mid_pct < 0.04 and tpar < 0.08:
        mid_range = clamp(34 + mid_fg * 52 + (ft - 0.55) * 22, 32, 62)
    else:
        mid_range = clamp(50 + (mid_fg - 0.30) * 125.0 + min(11.0, mid_pct * 30.0) + max(-3.0, eff_obpm * 1.15) + min(5.0, max(0.0, (ppg - 14.0) * 0.32)), 42, 98)

    # Off-Dribble Shot: low ast3 (= self-created pullups/stepbacks) + high USG + shooting skill
    self_create = max(0.0, 1.0 - ast3)
    off_dribble = clamp(
        (three_pt * 0.48 + mid_range * 0.52) - 11.0 + self_create * 24.0 + max(-2.0, (usg - 20.0) * 0.48),
        30, 99,
    )
    if tpar < 0.05 and mid_pct < 0.08:
        off_dribble = min(off_dribble, 45)

    # Shot IQ: efficiency + OBPM + volume poise
    shot_iq = clamp(
        63 + eff_obpm * 2.9 + (rim_fg - 0.62) * 24.0 + (tp3 - 0.33) * 26.0 + min(6.0, max(0.0, (ppg - 10.0) * 0.35)) + (2 if age >= 29 else -2 if age <= 20 else 0),
        50, 99,
    )

    # 2. FINISHING (6)
    close_shot = clamp(
        50 + (rim_fg - 0.56) * 55.0 + min(26.0, max(0.0, ppg - 4.0) * 1.05) + max(-4.0, eff_obpm * 1.25) + (2 if is_big else 0),
        48, 99,
    )
    driving_layup = clamp(
        48 + (rim_fg - 0.55) * 48.0 + min(26.0, max(0.0, ppg - 4.0) * 1.08) + max(-4.0, eff_obpm * 1.25) + (4 if style in ("slasher", "iso", "playmaker") else -8 if is_c and style == "anchor" else 0),
        42, 99,
    )

    vert = int(prof["vert"])
    strg = int(prof["strg"])
    spd = int(prof["spd"])
    agi = int(prof["agi"])

    driving_dunk = clamp(
        32 + vert * 0.42 + min(26.0, dunk * 140.0) + (9 if style == "slasher" else -8 if is_pg and dunk < 0.01 else 0),
        28, 99,
    )
    if dunk < 0.004 and vert < 74:
        driving_dunk = min(driving_dunk, 48)

    standing_dunk = clamp(
        (38 if is_big else 25) + min(32.0, dunk * 105.0) + strg * 0.20 + min(8.0, ppg * 0.35) + (5 if is_c else 0),
        25, 97,
    )
    post_control = clamp(prof["post"], 34, 99)
    draw_foul = clamp(
        44 + ftr * 68.0 + min(20.0, max(0.0, ppg - 6.0) * 0.85) + (3 if style in ("slasher", "iso", "post") else 0),
        42, 98,
    )

    # 3. PLAYMAKING (5) — blend ast_pct AND real apg so low-minute bench PGs don't hit 99!
    apg_eff = min(11.5, apg)
    pass_vision = clamp(
        42 + ast_pct * 0.65 + apg_eff * 2.55 + max(-3.0, obpm * 0.95) + (4 if style in ("playmaker", "point_big") else 0),
        40, 99,
    )
    pass_accuracy = clamp(
        46 + ast_pct * 0.62 + apg_eff * 2.35 + max(-3.0, obpm * 0.85) + (3 if style in ("playmaker", "point_big") else 0),
        42, 99,
    )
    ball_handle = clamp(
        (58 if is_guard else 52 if is_sf else 46 if is_pf else 42)
        + ast_pct * 0.42
        + apg_eff * 1.15
        + max(0.0, usg - 14.0) * 0.68
        + self_create * 11.0
        + (5 if style in ("playmaker", "iso", "combo") else -6 if style == "anchor" else 0),
        36, 99,
    )
    if is_c and style in ("anchor", "energy_big"):
        ball_handle = min(ball_handle, 54)
    speed_with_ball = clamp(
        spd * 0.54 + ball_handle * 0.46 - (6 if is_c else 2 if is_pf else 0),
        34, 98,
    )
    pass_iq = clamp(
        52 + ast_pct * 0.52 + min(11.0, apg_eff * 1.45) + max(-4.0, obpm * 1.25) + (3 if age >= 28 else -2 if age <= 20 else 0) + (4 if style in ("playmaker", "point_big") else 0),
        46, 99,
    )

    # 4. DEFENSE (5)
    perimeter_def = clamp(prof["pdef"], 42, 98)
    interior_def = clamp(prof["idef"], 35, 99)
    steal = clamp(48 + stl_pct * 12.2 + min(6.0, prof.get("spg", 0.7) * 3.0) + (2 if style == "3nd" else 0), 42, 98)
    bpg_eff = min(3.6, bpg)
    block = clamp(36 + min(34.0, blk_pct * 5.2) + bpg_eff * 9.5 + (4 if is_big else -4 if is_pg else 0), 28, 99)
    help_def_iq = clamp(prof["hdiq"], 52, 98)

    # 5. PHYSICAL (6)
    stamina = clamp(
        68 + min(15.0, ppg * 0.62) + (4 if style in ("two_way", "3nd", "slasher") else 0) - max(0, (age - 31) * 1.7),
        56, 97,
    )
    hustle = clamp(
        64 + orb_pct * 0.45 + stl_pct * 2.2 + (6 if style in ("3nd", "energy_big") else 0) + (prof["we"] - 80) * 0.45 + min(6.0, (ppg + rpg) * 0.18),
        54, 98,
    )

    # 6. REBOUNDING (3) — blend orb_pct/drb_pct AND real rpg!
    rpg_eff = min(13.5, rpg)
    off_reb = clamp(34 + orb_pct * 2.35 + rpg_eff * 1.35 + (3 if is_big else 0), 30, 97)
    def_reb = clamp(38 + drb_pct * 1.15 + rpg_eff * 1.75 + (3 if is_big else 0), 36, 97)
    boxout = clamp(
        42 + drb_pct * 0.65 + orb_pct * 0.85 + rpg_eff * 1.15 + strg * 0.16 + (3 if age >= 29 and is_big else 0),
        40, 97,
    )

    sub_ratings = {
        # Shooting (5)
        "midRange": mid_range,
        "threePoint": three_pt,
        "freeThrow": free_throw,
        "offDribbleShot": off_dribble,
        "shotIQ": shot_iq,
        # Finishing (6)
        "closeShot": close_shot,
        "drivingLayup": driving_layup,
        "drivingDunk": driving_dunk,
        "standingDunk": standing_dunk,
        "postControl": post_control,
        "drawFoul": draw_foul,
        # Playmaking (5)
        "passAccuracy": pass_accuracy,
        "passVision": pass_vision,
        "ballHandle": ball_handle,
        "speedWithBall": speed_with_ball,
        "passIQ": pass_iq,
        # Defense (5)
        "perimeterDef": perimeter_def,
        "interiorDef": interior_def,
        "steal": steal,
        "block": block,
        "helpDefIQ": help_def_iq,
        # Physical (6)
        "speed": spd,
        "agility": agi,
        "strength": strg,
        "vertical": vert,
        "stamina": stamina,
        "hustle": hustle,
        # Rebounding (3)
        "offRebound": off_reb,
        "defRebound": def_reb,
        "boxout": boxout,
    }

    # --- 18 HIDDEN 2K TENDENCIES (0..100) ---
    shot_three = clamp(tpar * 115.0, 2, 96)
    shot_rim = clamp(rim_pct * 135.0, 8, 95)
    shot_mid = clamp(mid_pct * 175.0, 2, 92)
    shot_close = clamp((1.0 - tpar - rim_pct - mid_pct) * 140.0 + 18.0, 12, 88)
    shot_post = clamp((post_control - 52) * 1.75 + (14 if is_big else -8), 4, 92)

    drive_tend = clamp(25 + (driving_layup - 60) * 0.9 + (spd - 70) * 0.6 + (12 if style == "slasher" else 0) - (16 if style == "shooter" else 0), 10, 95)
    pull_up = clamp(15 + self_create * 82.0 + (mid_pct * 45.0), 4, 95)
    catch_and_shoot = clamp(ast3 * 92.0 - (12 if tpar < 0.08 else 0), 5, 96)
    step_back = clamp(8 + self_create * 68.0 + (tpar * 38.0 if tpar > 0.25 else 0), 2, 95)
    draw_foul_tend = clamp(18 + ftr * 125.0, 8, 95)

    touches = clamp(16 + usg * 2.15 + ast_pct * 0.45, 18, 98)
    pass_out = clamp(20 + ast_pct * 1.75, 14, 96)
    pick_and_roll = clamp((24 if is_guard else 16 if is_sf else 22 if is_big else 18) + ast_pct * 1.15 + (14 if style in ("playmaker", "anchor") else 0), 12, 95)
    transition = clamp(22 + (spd - 62) * 1.45 + (14 if style == "slasher" else 0), 14, 95)

    contest_shot = clamp(32 + (max(perimeter_def, interior_def) - 55) * 1.2 + blk_pct * 3.8, 22, 95)
    pass_interception = clamp(18 + stl_pct * 22.0 + (help_def_iq - 70) * 0.6, 12, 95)
    on_ball_steal = clamp(15 + stl_pct * 20.0 + (perimeter_def - 68) * 0.7, 10, 94)
    crash_glass = clamp(14 + orb_pct * 4.4 + (10 if style == "energy_big" else 0), 8, 96)

    tendencies = {
        "shotRim": shot_rim,
        "shotClose": shot_close,
        "shotMid": shot_mid,
        "shotThree": shot_three,
        "shotPost": shot_post,
        "drive": drive_tend,
        "pullUp": pull_up,
        "catchAndShoot": catch_and_shoot,
        "stepBack": step_back,
        "drawFoul": draw_foul_tend,
        "touches": touches,
        "passOut": pass_out,
        "pickAndRoll": pick_and_roll,
        "transition": transition,
        "contestShot": contest_shot,
        "passInterception": pass_interception,
        "onBallSteal": on_ball_steal,
        "crashGlass": crash_glass,
    }

    # --- HIDDEN DURABILITY & GROWTH PROFILE ---
    if nk in DURABILITY_MAP:
        durability, prone_area = DURABILITY_MAP[nk]
    else:
        # ABSOLUTE RULE: DNP-CD / Two-Way / bench / rookie NEVER penalized for low GP!
        h_dur = det_hash(name, "durability")
        base_dur = 82 if age <= 26 else (80 if age <= 31 else 77 if age <= 34 else 74)
        durability = clamp(base_dur + h_dur * 4.0, 74, 87)
        prone_area = "none"

    if style in ("shooter", "playmaker", "point_big"):
        peak_age = clamp(29 + det_hash(name, "peak") * 1.2, 28, 31)
        decline_slope = round(0.76 + (det_hash(name, "slope") + 1.0) * 0.08, 2)
    elif style == "slasher":
        peak_age = clamp(26 + det_hash(name, "peak") * 1.0, 25, 28)
        decline_slope = round(1.18 + (det_hash(name, "slope") + 1.0) * 0.14, 2)
    elif style == "anchor":
        peak_age = clamp(28 + det_hash(name, "peak") * 1.0, 27, 29)
        decline_slope = round(0.92 + (det_hash(name, "slope") + 1.0) * 0.10, 2)
    else:
        peak_age = clamp(28 + det_hash(name, "peak") * 1.0, 27, 29)
        decline_slope = round(0.95 + (det_hash(name, "slope") + 1.0) * 0.12, 2)

    hidden_profile = {
        "durability": durability,
        "injuryProneArea": prone_area,
        "potential": int(prof["pot"]),
        "workEthic": int(prof["we"]),
        "peakAge": peak_age,
        "declineSlope": decline_slope,
        "clutch": int(prof["clu"]),
        "tendencies": tendencies,
    }

    badges = evaluate_badges(sub_ratings, tendencies, hidden_profile, pos)
    base_ovr, badge_bonus, total_ovr = compute_ovr_breakdown(sub_ratings, badges, pos)
    master_ratings = aggregate_master_ratings(sub_ratings)

    if age <= 24:
        hidden_profile["potential"] = max(hidden_profile["potential"], min(99, total_ovr + (2 if age <= 21 else 1)))
    else:
        hidden_profile["potential"] = max(total_ovr, hidden_profile["potential"])

    return {
        "ovr": total_ovr,
        "ratings": master_ratings,
        "subRatings": sub_ratings,
        "badges": badges,
        "hiddenProfile": hidden_profile,
        "_debug": {"baseOvr": base_ovr, "badgeBonus": badge_bonus, "style": style},
    }


def compute_team_ovr(players: List[Dict[str, Any]]) -> int:
    active = sorted([p for p in players if not p.get("isTwoWay")], key=lambda x: -x["ovr"])[:8]
    if not active:
        active = sorted(players, key=lambda x: -x["ovr"])[:8]
    weights = [0.22, 0.18, 0.15, 0.13, 0.11, 0.08, 0.07, 0.06]
    val = sum(p["ovr"] * (weights[i] if i < len(weights) else 0.05) for i, p in enumerate(active))
    wsum = sum(weights[i] if i < len(weights) else 0.05 for i in range(len(active)))
    return clamp(val / max(0.01, wsum), 65, 95)


def classify_aging_archetype_preview(p: Dict[str, Any]) -> str:
    sub = p["subRatings"]
    tend = p["hiddenProfile"]["tendencies"]
    pos = p["pos"].upper()
    shoot_score = sub["threePoint"] * 0.50 + sub["midRange"] * 0.25 + sub["offDribbleShot"] * 0.25
    play_score = sub["passVision"] * 0.45 + sub["passAccuracy"] * 0.35 + sub["passIQ"] * 0.20
    ath_score = sub["speed"] * 0.30 + sub["agility"] * 0.25 + sub["vertical"] * 0.25 + sub["drivingDunk"] * 0.20
    rim_score = sub["interiorDef"] * 0.45 + sub["block"] * 0.30 + sub["boxout"] * 0.25

    if ("C" in pos or "PF" in pos) and rim_score >= 82 and sub["threePoint"] < 78 and sub["speed"] < 80:
        return "rim_anchor"
    if ath_score >= 81 and (sub["drivingDunk"] >= 78 or sub["speed"] >= 86) and (ath_score >= shoot_score + 4 or tend["shotRim"] >= 36):
        return "athletic_slasher"
    if play_score >= 80 and play_score >= shoot_score - 2 and tend["passOut"] >= 48:
        return "iq_playmaker"
    if shoot_score >= 78 and (sub["threePoint"] >= 80 or sub["midRange"] >= 84) and tend["shotThree"] >= 40:
        return "skill_shooter"
    return "balanced_two_way"


def main():
    with open(LEAGUE_DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    all_entries = []
    for team in data["teams"]:
        for p in team["players"]:
            res = build_player_2k_profile(p, is_fa=False)
            p["ovr"] = res["ovr"]
            p["ratings"] = res["ratings"]
            p["subRatings"] = res["subRatings"]
            p["badges"] = res["badges"]
            p["hiddenProfile"] = res["hiddenProfile"]
            all_entries.append((team["abbr"], p, res["_debug"]))
        team["teamOvr"] = compute_team_ovr(team["players"])

    for fa in data["freeAgents"]:
        res = build_player_2k_profile(fa, is_fa=True)
        fa["ovr"] = res["ovr"]
        fa["ratings"] = res["ratings"]
        fa["subRatings"] = res["subRatings"]
        fa["badges"] = res["badges"]
        fa["hiddenProfile"] = res["hiddenProfile"]
        all_entries.append(("FA", fa, res["_debug"]))

    with open(LEAGUE_DATA_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

    # --- COMPREHENSIVE AUDIT OUTPUT ---
    size_kb = LEAGUE_DATA_PATH.stat().st_size / 1024
    print(f"✅ Updated {LEAGUE_DATA_PATH} ({size_kb:.1f} KB) — {len(all_entries)} players total")

    team_players = [(ab, p, d) for ab, p, d in all_entries if ab != "FA"]
    print("\n=== TOP 35 PLAYERS (Base + Badge = OVR) ===")
    for ab, p, d in sorted(team_players, key=lambda x: (-x[1]["ovr"], -x[2]["baseOvr"]))[:35]:
        b_cnt = len(p["badges"])
        hof_cnt = sum(1 for b in p["badges"] if b["tier"] == "hof")
        dur = p["hiddenProfile"]["durability"]
        print(
            f"  {ab:3s} {p['name']:24s} ({p['pos']:5s},{p['age']:2d}) | "
            f"OVR {p['ovr']:2d} ({d['baseOvr']:2d}+{d['badgeBonus']}) | "
            f"OFF {p['ratings']['off']:2d} DEF {p['ratings']['def']:2d} SHT {p['ratings']['sht']:2d} "
            f"PLY {p['ratings']['ply']:2d} ATH {p['ratings']['ath']:2d} IQ {p['ratings']['iq']:2d} | "
            f"Badges {b_cnt:2d} (HoF {hof_cnt}) | Dur {dur:2d}"
        )

    print("\n=== OVR DISTRIBUTION (523 Team Players) ===")
    buckets = [(95, 99), (90, 94), (85, 89), (80, 84), (75, 79), (70, 74), (60, 69)]
    for lo, hi in buckets:
        cnt = sum(1 for _, p, _ in team_players if lo <= p["ovr"] <= hi)
        print(f"  {lo}-{hi}: {cnt:3d}")

    print("\n=== 5 AGING ARCHETYPES DISTRIBUTION (523 Team Players) ===")
    arch_counts: Dict[str, int] = {}
    for _, p, _ in team_players:
        a = classify_aging_archetype_preview(p)
        arch_counts[a] = arch_counts.get(a, 0) + 1
    for k, v in sorted(arch_counts.items(), key=lambda x: -x[1]):
        print(f"  {k:20s}: {v:3d}")

    print("\n=== POLARIZATION SPOT-CHECK ===")
    spots = ["Nikola Jokic", "Giannis Antetokounmpo", "Stephen Curry", "Rudy Gobert", "Trae Young",
             "Victor Wembanyama", "Cooper Flagg", "Amen Thompson", "Paul George", "Zach LaVine",
             "DeMar DeRozan", "Payton Pritchard", "Keyonte George", "Bronny James", "Darius Acuff Jr."]
    by_n = {p["name"]: (ab, p, d) for ab, p, d in all_entries}
    for sname in spots:
        if sname in by_n:
            ab, p, d = by_n[sname]
            sr = p["subRatings"]
            print(
                f"  {sname:22s} ({ab}): OVR {p['ovr']} ({d['baseOvr']}+{d['badgeBonus']}) | "
                f"3PT {sr['threePoint']} FT {sr['freeThrow']} DDunk {sr['drivingDunk']} "
                f"PassV {sr['passVision']} PDef {sr['perimeterDef']} IDef {sr['interiorDef']} "
                f"Blk {sr['block']} Spd {sr['speed']} Vert {sr['vertical']} | Dur {p['hiddenProfile']['durability']}"
            )

    print("\n=== DNP-CD / TWO-WAY DURABILITY CHECK ===")
    tw_durs = [p["hiddenProfile"]["durability"] for _, p, _ in team_players if p.get("isTwoWay")]
    print(f"  Two-Way players ({len(tw_durs)}): min Dur = {min(tw_durs)}, avg Dur = {sum(tw_durs)/len(tw_durs):.1f}, max Dur = {max(tw_durs)}")

    print("\n=== TEAM OVR RANKINGS (Top 10 & Bottom 5) ===")
    ts = sorted(data["teams"], key=lambda t: -t["teamOvr"])
    for t in ts[:10]:
        print(f"  {t['abbr']:3s} {t['name']:24s}: teamOvr {t['teamOvr']}")
    print("  ...")
    for t in ts[-5:]:
        print(f"  {t['abbr']:3s} {t['name']:24s}: teamOvr {t['teamOvr']}")


if __name__ == "__main__":
    main()
