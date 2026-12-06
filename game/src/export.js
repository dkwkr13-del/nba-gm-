// File exports (v0.59, master prompt §17·§18): CSV tables built from the save, for the GM to keep outside the game.
// Pure functions returning text; the UI hands them to the artifact's download capability (or a plain browser download).
(function (G) {
  'use strict';
  // RFC 4180 quoting; a leading = + - @ is prefixed with ' so spreadsheet apps do not run it as a formula
  function cell(v) {
    if (v == null) return '';
    let s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : String(v);
    if (/^[=+\-@]/.test(s) && typeof v !== 'number') s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(head, rows) { return '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'; } // BOM: Excel reads UTF-8 Korean
  const name = (w, t) => t && w.teams[t] ? w.teams[t].name : (t || '');

  // one row per completed season: champion, final, MVP, best record, the user's club
  function seasonsCsv(w) {
    const h = w.history, champ = {}, aw = {};
    for (const c of h.champions || []) champ[c.season] = c;
    for (const a of h.awards || []) aw[a.season] = a.list || [];
    const rows = (h.seasons || []).map(s => {
      const c = champ[s.season] || {}, best = (s.standings || [])[0] || {}, me = (s.standings || []).find(x => x.tid === w.userTid) || {};
      const mvp = (aw[s.season] || []).find(x => x.award === 'MVP'), roy = (aw[s.season] || []).find(x => x.award === '올해의 신인');
      return [G.util.seasonLabel(s.season), name(w, c.champion), name(w, c.runnerUp), c.result || '', c.fmvp || '', mvp ? mvp.name : '', roy ? roy.name : '', name(w, best.tid), best.w != null ? `${best.w}-${best.l}` : '', me.w != null ? `${me.w}-${me.l}` : '', me.w != null ? (s.standings.indexOf(me) + 1) : ''];
    });
    return csv(['시즌', '우승', '준우승', '결승', '파이널 MVP', 'MVP', '신인상', '최고 승률 구단', '최고 승률', `${w.teams[w.userTid].abbr || w.userTid} 성적`, `${w.teams[w.userTid].abbr || w.userTid} 리그 순위`], rows);
  }
  // a club's player lines for one season (regular season or playoffs), per-game
  function teamStatsCsv(w, tid, season, playoffs = false) {
    const rows = [];
    for (const p of Object.values(w.players)) for (const s of p.stats || []) {
      if (s.season !== season || s.tid !== tid || !!s.playoffs !== playoffs || !s.gp) continue;
      const g = s.gp, pct = (m, a) => a ? (m / a * 100).toFixed(1) : '';
      rows.push([p.name, p.pos, p.age, g, s.gs, s.min / g, s.pts / g, (s.orb + s.drb) / g, s.ast / g, s.stl / g, s.blk / g, s.tov / g, pct(s.fgm, s.fga), pct(s.tpm, s.tpa), pct(s.ftm, s.fta), s.pts, s.pm || 0]);
    }
    rows.sort((a, b) => b[6] - a[6]);
    return csv(['선수', '포지션', '나이', '경기', '선발', '분', '득점', '리바운드', '어시스트', '스틸', '블록', '턴오버', 'FG%', '3P%', 'FT%', '총득점', '득실차'], rows);
  }
  // the user's transactions log (all clubs' moves the history keeps)
  function transactionsCsv(w) {
    return csv(['시즌', '날짜', '종류', '구단', '내용'], (w.history.transactions || []).map(t => [G.util.seasonLabel(t.season), t.day, t.kind, (t.teams || []).join(' '), t.summary]));
  }
  G.Export = { csv, cell, seasonsCsv, teamStatsCsv, transactionsCsv };
})(globalThis.NBAGM);
