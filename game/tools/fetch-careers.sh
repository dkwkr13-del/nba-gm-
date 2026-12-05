#!/usr/bin/env bash
# v0.41: Basketball-Reference pages for real pre-2026 careers (season totals with award notes, champions/Finals MVP,
# all-time and single-season leaders). Polite delay between requests.
# Usage: tools/fetch-careers.sh <outdir>   then: python3 -I tools/build-careers.py <outdir> src/real-careers.js
set -e
out="${1:?outdir}"; mkdir -p "$out"
get() { [ -s "$out/$2" ] || { curl -s -m 40 -A "Mozilla/5.0" -o "$out/$2" "https://www.basketball-reference.com/$1"; sleep 4; }; }
for y in $(seq 2004 2025); do get "leagues/NBA_${y}_totals.html" "NBA_${y}_totals.html"; done
get "playoffs/" "playoffs.html"
for s in pts trb ast stl blk fg3 g; do get "leaders/${s}_career.html" "career_${s}.html"; get "leaders/${s}_season.html" "season_${s}.html"; done
echo done
