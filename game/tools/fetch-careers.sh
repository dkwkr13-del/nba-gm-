#!/usr/bin/env bash
# v0.41/v0.42: Basketball-Reference pages for real pre-game careers (through 2025-26) (season totals with award notes, champions/Finals MVP,
# all-time and single-season leaders). Polite delay between requests.
# Usage: tools/fetch-careers.sh <outdir>   then: python3 -I tools/build-careers.py <outdir> src/real-careers.js
set -e
out="${1:?outdir}"; mkdir -p "$out"
get() { [ -s "$out/$2" ] || { curl -s -m 40 -A "Mozilla/5.0" -o "$out/$2" "https://www.basketball-reference.com/$1"; sleep 4; }; }
for y in $(seq 2004 2026); do get "leagues/NBA_${y}_totals.html" "NBA_${y}_totals.html"; get "playoffs/NBA_${y}_totals.html" "PO_${y}_totals.html"; done
get "playoffs/" "playoffs.html"
for s in pts trb ast stl blk fg3 g; do get "leaders/${s}_career.html" "career_${s}.html"; get "leaders/${s}_season.html" "season_${s}.html"; get "leaders/${s}_career_p.html" "career_p_${s}.html"; get "leaders/${s}_season_p.html" "season_p_${s}.html"; done
echo done
