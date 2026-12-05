#!/usr/bin/env bash
# v0.46: Basketball-Reference G League player pages (season totals: Tip-Off Tournament + regular season), to tell
# G League assignments apart from injury absences in NBA game logs. usage: tools/fetch-gleague.sh <ids file> <out dir>
set -u
list="$1"; out="$2"; mkdir -p "$out"
while read -r id; do
  f="$out/${id}.html"
  [ -e "$f" ] && continue
  code=$(curl -s -m 30 -A "Mozilla/5.0" -o "$f" -w "%{http_code}" "https://www.basketball-reference.com/gleague/players/${id:0:1}/${id}d.html")
  if [ "$code" = "404" ]; then : > "$f"; fi          # no G League career under this id: empty marker
  if [ "$code" = "429" ]; then rm -f "$f"; sleep 60; fi
  sleep 3.3
done < "$list"
