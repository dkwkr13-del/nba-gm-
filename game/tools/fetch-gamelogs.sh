#!/usr/bin/env bash
# v0.45: Basketball-Reference player game logs (regular season) for the availability check.
# usage: tools/fetch-gamelogs.sh <list file: "bbrid season" per line> <out dir>
# A missed game is labelled on BBR as "Did Not Play" (dressed, coach's decision), "Did Not Dress", "Inactive" or "Not With Team".
set -u
list="$1"; out="$2"; mkdir -p "$out"
while read -r id yr; do
  f="$out/${id}_${yr}.html"
  [ -s "$f" ] && continue
  curl -s -m 30 -A "Mozilla/5.0" -o "$f" "https://www.basketball-reference.com/players/${id:0:1}/${id}/gamelog/${yr}"
  if grep -q "Too Many Requests\|429" "$f" 2>/dev/null && ! grep -q player_game_log "$f"; then rm -f "$f"; sleep 60; fi
  sleep 3.3
done < "$list"
