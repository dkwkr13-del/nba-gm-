#!/usr/bin/env bash
# v0.42: Basketball-Reference pages for the 2026-27 start (rosters, contracts, 2026 draft, cap history,
# 2025-26 season totals for careers). Polite delay between requests.
# Usage: tools/fetch-season.sh <outdir>   then: python3 -I tools/build-seed.py <outdir> src/seed-data.js
set -e
out="${1:?outdir}"; mkdir -p "$out"
get() { local f="$out/$(echo "$1" | tr / _)"; [ -s "$f" ] || { curl -s -m 30 -A "Mozilla/5.0" -o "$f" "https://www.basketball-reference.com/$1"; sleep 4; }; }
for t in ATL BOS BRK CHO CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHO POR SAC SAS TOR UTA WAS; do
  get "teams/$t/2027.html"; get "contracts/$t.html"
done
get contracts/players.html; get contracts/salary-cap-history.html; get draft/NBA_2026.html
get leagues/NBA_2026_totals.html; get playoffs/
# player profiles: draft year/round/pick for everyone drafted since 2005
for y in $(seq 2005 2025); do get "draft/NBA_$y.html"; done
# rating inputs: 2026-27 to date (re-fetched) for tools/build-ratings.py
for t in per_game advanced shooting per_poss; do rm -f "$out/leagues_NBA_2027_$t.html"; get "leagues/NBA_2027_$t.html"; done
# v0.43: current injury report (BBR) and 2027 draft-pick ownership/protections (Tankathon team pages + full order)
get friv/injuries.fcgi
tk() { local f="$out/tk_$1.html"; [ -s "$f" ] || { curl -sL -m 30 -A "Mozilla/5.0" -o "$f" "https://www.tankathon.com/$1"; sleep 3; }; }
tk full-draft
for t in hawks celtics nets hornets bulls cavaliers mavericks nuggets pistons warriors rockets pacers clippers lakers grizzlies heat bucks timberwolves pelicans knicks thunder magic sixers suns blazers kings spurs raptors jazz wizards; do tk "$t"; done
