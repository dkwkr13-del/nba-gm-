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
  G.Events = { schedule, seasonStart, addReminder, cancel, runDue, upcoming, HANDLERS };
})(globalThis.NBAGM);
