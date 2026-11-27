#!/usr/bin/env bash
# Downloads Basketball-Reference league tables used by tools/build-ratings.py (polite delay between requests).
# Usage: tools/fetch-bbr.sh <outdir>   then: python3 -I tools/parse-bbr.py <outdir> <outdir>/stats.json && python3 -I tools/build-ratings.py <outdir>/stats.json src/real-ratings.js
set -e
out="${1:?outdir}"; mkdir -p "$out"
for y in 2025 2026 2027; do for t in per_game advanced shooting per_poss; do
  curl -s -m 30 -A "Mozilla/5.0" -o "$out/NBA_${y}_${t}.html" "https://www.basketball-reference.com/leagues/NBA_${y}_${t}.html"; sleep 4
done; done
