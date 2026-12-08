// Scheduled-event queue (v0.56, master prompt §18): one ordered list of dated events in the save.
// Season milestones (trade deadline, All-Star break, last regular-season day, playoff start) are queued when the regular
// season starts and fired by Game.advance; the GM can add dated reminders that stop simulation. Handlers are pure
// functions of (world, event) so a reloaded save replays the same way.
(function (G) {
  'use strict';
  const { news, nextId } = G.util;

  function list(world) { return world.events || (world.events = []); }
  function schedule(world, ev) {
    const e = { id: nextId(world, 'E'), season: world.season, phase: 'regular', stop: false, done: false, ...ev };
    list(world).push(e); list(world).sort((a, b) => a.season - b.season || a.day - b.day);
    return e;
  }
  // milestones of a new regular season (idempotent per season)
  function seasonStart(world) {
    const c = world.calendar, s = world.season;
    world.events = list(world).filter(e => !(e.done && e.season < s - 1)); // keep last season's history, drop older
    if (list(world).some(e => e.season === s && e.kind === 'deadline')) return;
    const past = d => d < (world.day || 0); // a save loaded mid-season (pre-v0.56): milestones already behind are not replayed
    schedule(world, { kind: 'deadline', day: c.tradeDeadline, text: '트레이드 마감', stop: true, done: past(c.tradeDeadline + 1) });
    schedule(world, { kind: 'allstar', day: c.allStar, text: '올스타 휴식기', done: past(c.allStar + 1) });
    schedule(world, { kind: 'reg-end', day: Math.max(0, (c.regDays || 1) - 1), text: '정규시즌 최종일' });
  }
  function addReminder(world, day, text) {
    if (world.phase !== 'regular') return { ok: false, error: '정규시즌 중에만 날짜 알림을 예약할 수 있습니다.' };
    if (!(day > world.day) || day >= (world.calendar.regDays || 0)) return { ok: false, error: '남은 정규시즌 날짜를 골라야 합니다.' };
    const e = schedule(world, { kind: 'reminder', day, text: String(text || '알림').slice(0, 80), stop: true, user: true });
    return { ok: true, event: e };
  }
  function cancel(world, id) { const e = list(world).find(x => x.id === id && !x.done && x.user); if (!e) return false; world.events = list(world).filter(x => x !== e); return true; }
  const HANDLERS = {
    deadline: (w) => news(w, '트레이드 마감 — 이후 시즌 종료까지 트레이드 불가', { tag: 'league', important: true }),
    allstar: (w) => news(w, '올스타 휴식기 — 5일간 경기 없음', { tag: 'league' }),
    'reg-end': () => {},
    reminder: (w, e) => w.inbox.push({ id: nextId(w, 'I'), kind: 'reminder', text: `예약 알림: ${e.text}`, stop: true, day: w.day, season: w.season }),
  };
  // fire every event of this phase due on or before `day`; returns the fired events
  function runDue(world, day, phase = 'regular') {
    const fired = [];
    if (phase === 'regular' && world.calendar && !list(world).some(e => e.season === world.season && e.kind === 'deadline')) seasonStart(world);
    for (const e of list(world)) {
      if (e.done || e.season !== world.season || e.phase !== phase || e.day > day) continue;
      e.done = true; e.firedDay = world.day;
      (HANDLERS[e.kind] || (() => {}))(world, e);
      fired.push(e);
    }
    return fired;
  }
  function upcoming(world, n = 12) { return list(world).filter(e => !e.done && e.season === world.season).slice(0, n); }
  // v0.91 one deadline ledger (§18): every open, dated item that waits on us — trade offers and talks, our FA offers,
  // letters awaiting a reply, open sit-downs. Expiry itself stays with each system (same timing as before, so the same seed
  // plays the same); this is the single place that lists them in date order, and `overdue` checks none was left behind.
  // `due` is the last day the item can still be answered (regular-season day; FA items use the FA day).
  function deadlines(world) {
    const u = world.userTid, out = [], S = world.season;
    for (const t of Object.values(world.trades || {})) if (['awaiting-user', 'countered', 'agreed'].includes(t.status) && t.teams && t.teams.includes(u) && t.expires) {
      const other = t.teams.filter(x => x !== u).map(x => (world.teams[x] || {}).abbr || x).join('·');
      out.push({ kind: 'trade', ref: t.id, nav: 'inbox', season: t.expires.season, due: t.expires.day, label: `트레이드 ${t.status === 'agreed' ? '합의 확정' : t.status === 'countered' ? '역제안' : '제안'} — ${other}` });
    }
    if (world.phase === 'freeagency') for (const o of Object.values(world.offers || {})) if (o.tid === u && o.status === 'pending') {
      const p = world.players[o.pid]; out.push({ kind: 'fa', ref: o.id, nav: 'fa', season: S, faDue: (o.faDay || 0) + 6, label: `FA 제안 응답 대기 — ${p ? p.name : o.pid}` });
    }
    if (G.Mail) for (const m of G.Mail.box(world).items) if (m.replies && !m.replied && m.expires) {
      out.push({ kind: 'mail', ref: m.id, nav: 'mail', season: m.expires.season, due: m.expires.phase ? null : m.expires.day, phase: m.expires.phase || null, label: `답장 — ${m.subject}` });
    }
    for (const s of (world.talks || [])) if (s.status === 'open') out.push({ kind: 'talk', ref: s.id, nav: 'mail', season: s.season, due: s.day + 1, label: `면담 — ${s.title || s.who || ''}` });
    const key = d => d.season * 1000 + (d.due != null ? d.due : d.faDue != null ? d.faDue : 999);
    return out.sort((a, b) => key(a) - key(b));
  }
  // items whose answer window has passed but are still open (should always be empty after a simulated day)
  function overdue(world) {
    return deadlines(world).filter(d => d.season < world.season || (d.season === world.season && (
      (d.kind === 'fa' && world.phase === 'freeagency' && (world.faDay || 0) > d.faDue + 1) ||
      (d.phase && world.phase !== d.phase && d.kind === 'mail') ||
      (d.due != null && d.kind !== 'fa' && world.phase === 'regular' && world.day > d.due + 1))));
  }
  G.Events = { deadlines, overdue, schedule, seasonStart, addReminder, cancel, runDue, upcoming, HANDLERS };
})(globalThis.NBAGM);
