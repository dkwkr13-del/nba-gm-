// Scenario mode: goal-driven starts on top of the normal game. A scenario picks the club and some owner settings,
// then is judged at the end of each season; success or failure is reported by letter and recorded on the GM career
// (success adds reputation). The game always continues afterwards.
(function (G) {
  'use strict';
  const { news, ledger, seasonLabel, clamp } = G.util;
  const rating = (w, tid) => G.Value.teamRating(w, tid, tid, 60);
  const SCEN = {
    rebuild: {
      title: '재건 프로젝트', blurb: '리그 최약체 구단을 맡아 3시즌 안에 플레이오프에 올려라.', seasons: 3,
      pick: w => Object.keys(w.teams).sort((a, b) => rating(w, a) - rating(w, b))[0],
      setup: (w, t) => { t.owner.patience = Math.max(t.owner.patience, 0.7); },
      goalText: '3시즌 안에 플레이오프 진출(플레이인 승리 포함)',
      judge: (w, s) => ({ ok: madePlayoffs(w), final: false }),
    },
    capHell: {
      title: '샐러리캡 지옥', blurb: '2차 에이프런을 넘긴 고연봉 구단. 2시즌 안에 사치세선 아래로 내리되, 매 시즌 5할 이상을 지켜라.', seasons: 2,
      pick: w => Object.keys(w.teams).sort((a, b) => G.CBA.payroll(w, b) - G.CBA.payroll(w, a))[0],
      setup: (w, t) => { t.owner.taxTolerance = Math.min(t.owner.taxTolerance, 0.3); },
      goalText: '2시즌 안에 페이롤을 사치세선 아래로(시즌 종료 기준) + 매 시즌 5할 이상',
      judge: (w, s) => { const st = rec(w); const half = st.w >= st.l; if (!half) return { ok: false, final: true, why: `${st.w}승 ${st.l}패 — 5할 미달` }; return { ok: G.CBA.payroll(w, w.userTid) <= G.CBA.rules(w).tax, final: false }; },
    },
    titleOrBust: {
      title: '우승 아니면 경질', blurb: '최강 전력을 물려받았다. 인내심 없는 구단주는 2시즌 안에 우승만을 원한다.', seasons: 2,
      pick: w => Object.keys(w.teams).sort((a, b) => rating(w, b) - rating(w, a))[0],
      setup: (w, t) => { t.owner.patience = Math.min(t.owner.patience, 0.25); t.owner.winDesire = Math.max(t.owner.winDesire, 0.85); w.settings.tuning = Object.assign({}, G.util.tuning(w), { owner: 'strict' }); },
      goalText: '2시즌 안에 우승',
      judge: (w, s) => ({ ok: !!(w.playoffs && w.playoffs.champion === w.userTid), final: false }),
    },
    expansionMyth: {
      title: '확장팀 신화', blurb: '신생 확장팀으로 시작한다. 5시즌 안에 플레이오프에 올라 도시를 열광시켜라.', seasons: 5, expansion: true,
      goalText: '5시즌 안에 플레이오프 진출',
      judge: (w, s) => ({ ok: madePlayoffs(w), final: false }),
    },
  };
  function rec(w) { return (w.standingsCache || {})[w.userTid] || { w: 0, l: 0 }; }
  function madePlayoffs(w) { const po = w.playoffs; return !!(po && po.rounds && po.rounds[0] && po.rounds[0].some(x => x.hi === w.userTid || x.lo === w.userTid)); }

  // opts → { userTid?, expansionCity? } for newGame; the scenario itself is attached after the world exists
  function prepare(id, mode) {
    const sc = SCEN[id]; if (!sc) throw new Error('unknown scenario ' + id);
    return sc.expansion ? { expansionCity: 'SEA' } : {};
  }
  function attach(world, id) {
    const sc = SCEN[id];
    if (!sc.expansion) {
      const tid = sc.pick(world);
      if (tid !== world.userTid) {
        const prev = world.userTid;
        world.userTid = tid; world.gm.tid = tid; if (world.gm.jobs && world.gm.jobs[0]) world.gm.jobs[0].tid = tid;
        world.news = world.news.filter(n => !(n.text || '').includes(`${world.teams[prev].name}의 새 GM으로 부임`));
        if (world.mail) world.mail.items = world.mail.items.filter(m => !/부임을 환영합니다|시즌 목표/.test(m.subject || ''));
        if (world.mail && world.mail.flags) delete world.mail.flags.goals;
        if (G.Mail) G.Mail.send(world, { cat: 'owner', from: { name: world.teams[tid].owner.name, role: '구단주' }, subject: '부임을 환영합니다', important: true, body: [`${world.teams[tid].name}의 새 GM이 된 것을 환영하오.`, '구단 운영에 관한 보고와 요청은 이 수신함으로 오갈 것이오.'], action: { a: 'nav', v: 'owner', label: '구단주·목표' } });
      }
      if (sc.setup) sc.setup(world, world.teams[world.userTid]);
      G.Owner.setGoals(world);
    }
    world.scenario = { id, title: sc.title, goal: sc.goalText, start: world.season, deadline: world.season + sc.seasons - 1, status: 'active', log: [] };
    ledger(world, 'scenario-start', { id, tid: world.userTid });
    news(world, `[시나리오] ${sc.title} — ${world.teams[world.userTid].name}: ${sc.goalText} (${seasonLabel(world.season)}~${seasonLabel(world.season + sc.seasons - 1)})`, { teams: [world.userTid], tag: 'gm', important: true });
    if (G.Mail) G.Mail.send(world, { cat: 'owner', from: { name: world.teams[world.userTid].owner.name, role: '구단주' }, subject: `시나리오: ${sc.title}`, important: true, body: [sc.blurb, `목표: ${sc.goalText}.`, `기한: ${seasonLabel(world.scenario.deadline)} 시즌 종료까지. 성공하면 GM 평판이 크게 오르고, 실패해도 게임은 계속됩니다.`], action: { a: 'nav', v: 'owner', label: '구단주·목표' } });
    return world.scenario;
  }
  // called at the end of each season (before the draft)
  function judge(world) {
    const s = world.scenario; if (!s || s.status !== 'active') return null;
    if (world.gm.fired) { s.status = 'lost'; s.why = '경질'; s.ended = world.season; return finish(world, false); }
    const sc = SCEN[s.id], r = sc.judge(world, s), st = rec(world);
    s.log.push({ season: world.season, w: st.w, l: st.l, ok: r.ok, why: r.why || null });
    if (r.ok) { s.status = 'won'; s.ended = world.season; return finish(world, true); }
    if (r.final || world.season >= s.deadline) { s.status = 'lost'; s.ended = world.season; s.why = r.why || '기한 내 목표 미달성'; return finish(world, false); }
    return null;
  }
  function finish(world, won) {
    const s = world.scenario, t = world.teams[world.userTid];
    (world.gm.scenarios = world.gm.scenarios || []).push({ id: s.id, title: s.title, tid: world.userTid, start: s.start, ended: s.ended, won });
    if (won) world.gm.scenarioBonus = (world.gm.scenarioBonus || 0) + 8;
    ledger(world, 'scenario-end', { id: s.id, won });
    news(world, `[시나리오] ${s.title} ${won ? '성공' : '실패'} — ${t ? t.name : ''} (${seasonLabel(s.start)}~${seasonLabel(s.ended)})`, { teams: [world.userTid], tag: 'gm', important: true });
    if (G.Mail) G.Mail.send(world, { cat: 'owner', from: { name: t ? t.owner.name : '구단주', role: '구단주' }, subject: won ? `해냈소 — ${s.title}` : `${s.title}: 목표 미달`, important: true, body: won ? [`목표("${s.goal}")를 ${seasonLabel(s.ended)} 시즌에 달성했소. 이 도시는 당신을 기억할 것이오.`, 'GM 평판 +8. 게임은 이대로 계속됩니다.'] : [`목표("${s.goal}")를 이루지 못했소${s.why ? ` (${s.why})` : ''}.`, '시나리오는 끝났지만 구단 운영은 계속됩니다. 다음 시즌 목표는 평소대로 정해집니다.'] });
    return { won };
  }
  G.Scenario = { SCEN, prepare, attach, judge };
})(globalThis.NBAGM = globalThis.NBAGM || {});
