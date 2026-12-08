// Free agency, offers, player/agent decisions, RFA matching, extensions, waivers.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId, fmtM } = G.util;
  const CBA = G.CBA;

  // ---- FA process (v0.27): agencies, interest, meetings, moratorium verbal agreements.
  // Real NBA: negotiations open on the first day of free agency, but contracts can only be signed after the moratorium
  // (about six days). Deals agreed in that window are verbal and are sometimes broken by the player or withdrawn by the team.
  const MORATORIUM = 6;
  const AGENCIES = ['클러치 스포츠', 'CAA 바스켓볼', '와서먼', '엑셀 스포츠', '프라이오리티', '빈티지 스포츠', 'ASM', '에브리싱 스포츠', '레지던트', '디비전 원', '베이스라인', '타워 매니지먼트'];
  function agencyOf(p) { return Math.floor(G.hash01('agency', p.id) * AGENCIES.length); }
  function agencyName(p) { return AGENCIES[agencyOf(p)]; }
  function agencyRel(world, p, tid) { const a = world.agencies && world.agencies[agencyOf(p)]; return clamp(((a && a[tid]) || 0) + (G.Profile ? G.Profile.agencyBase(world, tid) : 0), -5, 5); }
  function bumpAgency(world, p, tid, d) { world.agencies = world.agencies || {}; const k = agencyOf(p); const a = world.agencies[k] = world.agencies[k] || {}; a[tid] = clamp(Math.round(((a[tid] || 0) + d) * 10) / 10, -5, 5); }
  // Lockout (v0.28): while owners lock players out, no club may talk to or sign players and no trades are made.
  // When the lockout ends the moratorium follows (real 2011: freeze until Dec 8, then a compressed market).
  const FREEZE = 12;
  function freezeDays(world) { const lo = world.league && world.league.lockout; return lo && lo.season === world.season && world.phase === 'freeagency' ? FREEZE : 0; }
  function frozen(world) { const f = freezeDays(world); return f > 0 && (world.faDay || 0) < f; }
  function moratoriumEnd(world) { return MORATORIUM + freezeDays(world); }
  function inMoratorium(world) { return world.phase === 'freeagency' && (world.faDay || 0) < moratoriumEnd(world); }
  // What a player cares about, ranked from the same weights the utility uses.
  function priorities(world, p) {
    const pers = p.personality;
    const w = { money: 0.55 + pers.money / 160, win: pers.winning / 110 * (p.age >= 29 ? 1.3 : 0.8) * 0.35 * 2.2, role: (0.15 + pers.ego / 250) * 0.4 * 2.2, market: (0.04 + pers.family / 900) * 4, home: p.lastTid ? (pers.loyalty / 100) * 0.9 : 0 };
    return Object.keys(w).map(k => ({ k, w: w[k] })).sort((a, b) => b.w - a.w);
  }
  const PITCH = { win: '우승 도전', role: '주전 역할 보장', money: '최고 대우', market: '도시·시장·가족', home: '익숙한 집으로' };
  // credibility of a pitch for this team (agents check it)
  function pitchCredible(world, tid, p, pitch) {
    if (pitch === 'win') return G.Value.teamRating(world, tid) >= 74;
    if (pitch === 'role') { const mine = G.Scouting.obsOvr(world, tid, p); return world.teamRoster[tid].filter(id => G.Scouting.obsOvr(world, tid, world.players[id]) > mine).length <= 4; }
    if (pitch === 'market') return world.teams[tid].market >= 3;
    if (pitch === 'home') return p.lastTid === tid;
    return true; // money: proven by the offer itself
  }
  function meetingBonus(world, tid, p, pitch) {
    const pr = priorities(world, p), idx = pr.findIndex(x => x.k === pitch);
    if (!pitchCredible(world, tid, p, pitch)) return -0.01;
    return idx === 0 ? 0.035 : idx === 1 ? 0.015 : -0.005;
  }
  function expressInterest(world, tid, pid) {
    const p = world.players[pid];
    if (!p || p.status !== 'fa') return { ok: false, error: 'FA 선수가 아닙니다.' };
    p.faInterest = p.faInterest && p.faInterest.season === world.season ? p.faInterest : { season: world.season, tids: [] };
    if (p.faInterest.tids.includes(tid)) return { ok: false, error: '이미 관심을 전달했습니다.' };
    p.faInterest.tids.push(tid);
    const ask = asking(world, p, signingSeason(world));
    const lo = Math.round(ask * (0.9 + G.hashNormal('askband', p.id, world.season) * 0.03) / 1e5) * 1e5, hi = Math.round(ask * 1.12 / 1e5) * 1e5;
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'fa-interest', text: `${p.name} 측(${agencyName(p)})에 관심 전달` });
    return { ok: true, text: `${agencyName(p)}: "관심 감사합니다. 첫해 ${fmtM(lo)}~${fmtM(hi)} 선이면 이야기가 됩니다."`, lo, hi };
  }
  function holdMeeting(world, tid, pid, pitch) {
    const p = world.players[pid];
    if (!p || p.status !== 'fa') return { ok: false, error: 'FA 선수가 아닙니다.' };
    if (!PITCH[pitch]) return { ok: false, error: '알 수 없는 설득 방향입니다.' };
    if (!(p.faInterest && p.faInterest.season === world.season && p.faInterest.tids.includes(tid))) return { ok: false, error: '먼저 관심을 전달해야 미팅이 잡힙니다.' };
    p.faMeet = p.faMeet || {};
    if (p.faMeet[tid] && p.faMeet[tid].season === world.season) return { ok: false, error: '이번 FA 기간에 이미 미팅했습니다.' };
    if (tid === world.userTid) {
      const k = `${world.season}:${world.phase}:${world.faDay || 0}:${world.day}`;
      world.gm.meetings = world.gm.meetings && world.gm.meetings.k === k ? world.gm.meetings : { k, n: 0 };
      if (world.gm.meetings.n >= 3) return { ok: false, error: '하루 미팅은 3건까지입니다.' };
      world.gm.meetings.n++;
    }
    const bonus = meetingBonus(world, tid, p, pitch), pr = priorities(world, p);
    p.faMeet[tid] = { season: world.season, pitch, bonus, revealed: pr.slice(0, 2).map(x => x.k) };
    bumpAgency(world, p, tid, 0.2);
    const verdict = bonus >= 0.03 ? '선수가 크게 공감했습니다' : bonus > 0 ? '좋은 인상을 남겼습니다' : bonus > -0.008 ? '반응이 미지근했습니다' : '설득력이 없다는 반응입니다(근거 부족)';
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'fa-meeting', text: `${p.name} 미팅 — ${PITCH[pitch]}: ${verdict}` });
    return { ok: true, bonus, verdict, revealed: p.faMeet[tid].revealed.map(k => PITCH[k]), text: `${p.name} 미팅 (${PITCH[pitch]}) — ${verdict}. 선수가 중시하는 것: ${p.faMeet[tid].revealed.map(k => PITCH[k]).join(', ')}` };
  }
  // AI clubs meet the free agents they court (competition for the user's meetings)
  function aiMeet(world, tid, p) {
    if (p.faMeet && p.faMeet[tid] && p.faMeet[tid].season === world.season) return;
    const t = world.teams[tid];
    const order = t.strategy === 'contend' ? ['win', 'role', 'money'] : ['role', 'money', 'market'];
    const pitch = order.find(k => pitchCredible(world, tid, p, k)) || 'money';
    p.faMeet = p.faMeet || {};
    p.faMeet[tid] = { season: world.season, pitch, bonus: meetingBonus(world, tid, p, pitch), ai: true };
  }
  // Committed (verbally agreed, unsigned) salary and roster spots for a team.
  function agreedFor(world, tid, exceptId, season) {
    let sal = 0, n = 0; const pids = [];
    for (const o of Object.values(world.offers)) if (o.status === 'agreed' && o.tid === tid && o.id !== exceptId && (season == null || o.startSeason === season)) { sal += o.salaries[0]; n++; pids.push(o.pid); }
    return { sal, n, pids };
  }
  function agree(world, p, o, u) {
    o.status = 'agreed'; o.agreedDay = world.faDay || 0; o.agreedU = u; o.agreedSeq = world.faAgreeSeq = (world.faAgreeSeq || 0) + 1;
    p.verbal = { offerId: o.id, tid: o.tid, faDay: world.faDay || 0, season: world.season };
    for (const x of Object.values(world.offers)) if (x.pid === p.id && x.status === 'pending' && x.id !== o.id && x.faDay < o.faDay) x.status = 'rejected';
    const t = world.teams[o.tid];
    ledger(world, 'fa-verbal', { pid: p.id, tid: o.tid, offer: o.id, salaries: o.salaries });
    const big = o.salaries[0] >= CBA.rules(world, o.startSeason).cap * 0.08;
    if (big || o.tid === world.userTid) news(world, `[구두 합의] ${t.abbr}, ${p.name}와 ${o.years}년 ${fmtM(o.salaries.reduce((a, b) => a + b, 0))} 합의 — 모라토리엄 종료 후 서명 예정`, { teams: [o.tid], tag: 'fa', important: o.tid === world.userTid });
    if (o.tid === world.userTid) world.inbox.push({ id: nextId(world, 'I'), kind: 'fa-verbal', pid: p.id, text: `${p.name} 구두 합의 — ${MORATORIUM}일차 모라토리엄 종료 때 서명됩니다. 그 전에 다른 구단이 끼어들 수 있습니다.`, stop: false, day: world.day, season: world.season });
  }
  // The player breaks a verbal agreement for a clearly better offer (loyalty and agency standing slow it down).
  function renegeCheck(world, p, offers) {
    const ag = world.offers[p.verbal.offerId];
    if (!ag || ag.status !== 'agreed') { p.verbal = null; return false; }
    const rivals = offers.filter(o => o.id !== ag.id && o.tid !== ag.tid);
    if (!rivals.length) return true;
    const base = utility(world, p, ag);
    const best = rivals.map(o => ({ o, u: utility(world, p, o) })).sort((a, b) => b.u - a.u)[0];
    const margin = 0.07 + (p.personality.loyalty - 50) / 500 + Math.max(0, agencyRel(world, p, ag.tid)) * 0.01;
    if (best.u - base > margin && G.hash01('renege', p.id, best.o.id) < 0.55) {
      ag.status = 'reneged';
      const t = world.teams[ag.tid], nt = world.teams[best.o.tid];
      ledger(world, 'fa-renege', { pid: p.id, from: ag.tid, to: best.o.tid });
      news(world, `[번복] ${p.name}, ${t.abbr}와의 구두 합의를 깨고 ${nt.abbr}로 — ${nt.abbr}의 막판 개입`, { teams: [ag.tid, best.o.tid], tag: 'fa', important: true });
      if (ag.tid === world.userTid) { bumpAgency(world, p, ag.tid, 0.5); world.inbox.push({ id: nextId(world, 'I'), kind: 'fa-renege', pid: p.id, text: `${p.name}가 구두 합의를 번복했습니다(${nt.abbr} 개입). 에이전시가 미안함을 표했습니다(관계 +0.5).`, stop: true, day: world.day, season: world.season }); }
      p.verbal = null;
      agree(world, p, best.o, best.u);
      return true;
    }
    return true;
  }
  // The team walks away from a verbal agreement: legal, but agencies remember.
  function withdrawAgreement(world, tid, offerId) {
    const o = world.offers[offerId];
    if (!o || o.status !== 'agreed' || o.tid !== tid) return { ok: false, error: '철회할 구두 합의가 없습니다.' };
    const p = world.players[o.pid];
    o.status = 'withdrawn-agreed'; p.verbal = null;
    p.spurnedBy = { tid, season: world.season };
    bumpAgency(world, p, tid, -2);
    const t = world.teams[tid]; t.relations = t.relations || {}; t.relations['agent:' + p.id] = (t.relations['agent:' + p.id] || 0) - 1;
    ledger(world, 'fa-withdraw', { pid: p.id, tid, offer: o.id });
    news(world, `[철회] ${t.abbr}, ${p.name}와의 구두 합의 철회 — ${agencyName(p)} 강하게 반발`, { teams: [tid], tag: 'fa', important: true });
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'fa-withdraw', text: `${p.name} 구두 합의 철회 (${agencyName(p)} 관계 −2)` });
    return { ok: true, text: `${agencyName(p)} 관계 −2 — 이 에이전시 선수들은 당분간 우리 제안을 덜 신뢰합니다.` };
  }
  // Moratorium ends: agreements become contracts, re-validated now in the order they were agreed — each was checked
  // against the earlier ones, so signing in that order reproduces the books the club agreed on.
  function finalizeAgreements(world) {
    const ags = Object.values(world.offers).filter(o => o.status === 'agreed').sort((a, b) => (a.agreedSeq || 0) - (b.agreedSeq || 0));
    let signed = 0, collapsed = 0;
    for (const o of ags) {
      const p = world.players[o.pid];
      p.verbal = null; o.status = 'pending'; o.final = true; // later agreements were not on the books when this one was made
      if (p.status !== 'fa') { o.status = 'void'; continue; }
      const ok = conclude(world, p, o);
      if (ok === false) {
        o.status = 'collapsed'; collapsed++;
        news(world, `[무산] ${world.teams[o.tid].abbr}–${p.name} 구두 합의가 서명 단계에서 무산 (${(o.errors || ['규정']).join(' ')})`, { teams: [o.tid], tag: 'fa', important: o.tid === world.userTid });
      } else signed++;
      delete o.final;
    }
    if (ags.length) ledger(world, 'fa-moratorium-end', { signed, collapsed });
    return { signed, collapsed };
  }

  function consensusOvr(world, p) { return clamp(G.Scouting.trueOvr(p) + G.hashNormal('league', p.id, world.season) * 2.5, 25, 99); }

  function asking(world, p, season = world.season) {
    const o = consensusOvr(world, p);
    let a = G.Value.marketSalary(world, o, p.age, season) * (0.92 + p.personality.ego / 400);
    if (p.rings && p.rings.includes(season - 1)) a *= 1.07; // champions' market leverage
    const days = world.phase === 'freeagency' ? world.faDay || 0 : 30;
    a *= clamp(1 - Math.max(0, days - 3) * 0.012, 0.65, 1);
    // v0.54: a free agent still unsigned once the season is under way keeps lowering his price, down to a minimum deal in
    // about two months for most players (how unsigned veterans end up on in-season minimum contracts)
    // v0.55: a player worth more than the mid-level exception stops at that level (real unsigned quality players sign
    // MLE-sized deals); before this an 84 OVR 22-year-old could fall to a minimum and join an over-the-apron contender
    if (world.phase === 'regular' && season === world.season) { const full = a; a *= clamp(1 - (world.day || 0) / 60, 0, 1); a = Math.max(a, Math.min(full, CBA.rules(world, season).ntmle)); }
    const yos = p.yos || 0;
    return Math.round(clamp(a, CBA.minSalary(world, yos, season), CBA.maxSalary(world, yos, season)));
  }
  function desiredYears(p) { return p.age >= 33 ? 1 : p.age >= 30 ? 2 : p.age >= 27 ? 3 : 4; }

  // v0.71: the most this team can offer a player in the first year right now, and through which mechanism (cap room, Bird,
  // MLE, BAE, minimum), found by asking the signing validator itself. Valid amounts run from the minimum up to one limit
  // (cap room, then each exception above it), so a binary search on the first-year salary finds it. null: no way to sign.
  function reach(world, tid, p, season = signingSeason(world)) {
    const CBA = G.CBA, mn = CBA.minSalary(world, p.yos || 0, season), mx = CBA.maxSalaryFor(world, p, tid, season).max;
    const test = first => CBA.validateSigning(world, tid, p.id, { id: '_reach', pid: p.id, tid, salaries: [Math.round(first)], years: 1, startSeason: season, type: 'vet' });
    const at = test(mn);
    if (!at.ok) return { ok: false, max: 0, via: null, errors: at.errors };
    let lo = mn, hi = mx, via = at.exception;
    const top = test(mx); if (top.ok) return { ok: true, max: mx, via: top.exception, min: mn };
    for (let i = 0; i < 22 && hi - lo > 25000; i++) { const mid = (lo + hi) / 2, v = test(mid); if (v.ok) { lo = mid; via = v.exception; } else hi = mid; }
    return { ok: true, max: Math.floor(lo / 10000) * 10000, via, min: mn };
  }
  // What the team can still use this signing season (for the FA screen): cap room after holds, and each exception with what
  // is left of it and why it is closed.
  function means(world, tid, season = signingSeason(world)) {
    const CBA = G.CBA, r = CBA.rules(world, season), st = CBA.capStatus(world, tid, season), t = world.teams[tid];
    const used = ((t.exceptionsUsed || {})[season]) || {}, holds = CBA.faHolds(world, tid), pay = st.payroll;
    const room = r.cap - pay - holds;
    const hard = t.hardCap && t.hardCap.season === season ? t.hardCap.level : null;
    const out = [];
    out.push({ key: 'cap-room', label: '캡 여유', amount: Math.max(0, room), open: room > 0, why: room > 0 ? (holds ? `캡홀드 ${Math.round(holds / 1e5) / 10}M 반영` : '') : (r.cap - pay > 0 ? `캡홀드 때문에 막힘 — 권리 포기로 최대 ${Math.round((r.cap - pay) / 1e5) / 10}M까지 열 수 있음` : '페이롤이 캡을 넘음') });
    const nt = Math.max(0, r.ntmle - (used.mle || 0));
    out.push({ key: 'NT-MLE', label: '비납세자 MLE', amount: pay <= r.apron1 ? Math.min(nt, r.apron1 - pay) : 0, open: pay <= r.apron1 && nt > 0, why: pay > r.apron1 ? '1차 에이프런 초과' : nt <= 0 ? '이미 사용' : '사용 시 1차 에이프런 하드캡' });
    const tp = Math.max(0, r.tpmle - (used.mle || 0));
    const tpOpen = pay > r.apron1 && pay <= r.apron2 && tp > 0 && hard !== 'apron1';
    out.push({ key: 'TP-MLE', label: '납세자 MLE', amount: tpOpen ? Math.min(tp, r.apron2 - pay) : 0, open: tpOpen, why: pay > r.apron2 ? '2차 에이프런 초과' : pay <= r.apron1 ? '1차 에이프런 아래면 비납세자 MLE 사용' : hard === 'apron1' ? '1차 에이프런 하드캡 중' : tp <= 0 ? '이미 사용' : '사용 시 2차 에이프런 하드캡' });
    out.push({ key: 'BAE', label: 'BAE', amount: pay <= r.apron1 && !used.bae ? Math.min(r.bae, r.apron1 - pay) : 0, open: pay <= r.apron1 && !used.bae, why: used.bae ? '이미 사용' : pay > r.apron1 ? '1차 에이프런 초과' : '시즌당 1번(이 게임 규칙 — 실제는 2년에 1번) · 사용 시 1차 에이프런 하드캡' });
    out.push({ key: 'minimum', label: '최저연봉', amount: CBA.minSalary(world, 0, season), open: true, why: '언제나 가능(로스터 자리만 있으면)' });
    return { list: out, pay, holds, hard, level: st.level, rules: r };
  }
  function signingSeason(world) { return world.phase === 'draft' ? world.season + 1 : world.season; }

  function makeOffer(world, tid, pid, terms) {
    const p = world.players[pid];
    const startSeason = terms.startSeason || signingSeason(world);
    const years = clamp(terms.years || 1, 1, 5);
    const raise = terms.raise != null ? terms.raise : 0.05;
    const salaries = terms.salaries || CBA.buildSalaries(Math.round(terms.first), years, raise);
    if (frozen(world)) return { ok: false, errors: ['직장폐쇄 중 — 선수와의 접촉·계약이 금지되어 있습니다.'] };
    if (p.spurnedBy && p.spurnedBy.tid === tid && p.spurnedBy.season === world.season) return { ok: false, errors: ['구두 합의를 철회한 선수입니다 — 이번 FA 기간에는 협상이 불가능합니다.'] };
    if (p.verbal && p.verbal.tid === tid) return { ok: false, errors: ['이미 구두 합의한 선수입니다.'] };
    const offer = { id: nextId(world, 'O'), pid, tid, salaries, years: salaries.length, startSeason, type: terms.type || 'vet', status: 'pending', day: world.day, faDay: world.faDay || 0, season: world.season, role: terms.role || null, playerOption: !!terms.playerOption, nonGuaranteed: !!terms.nonGuaranteed, partial: terms.partial || 0, kicker: terms.type === 'twoway' || terms.type === 'min' ? 0 : clamp(Number(terms.kicker) || 0, 0, 0.15) };
    const v = CBA.validateSigning(world, tid, pid, offer);
    if (!v.ok) return { ok: false, errors: v.errors };
    offer.exception = v.exception; offer.hardCap = v.hardCap;
    // one pending offer per team per player
    for (const o of Object.values(world.offers)) if (o.pid === pid && o.tid === tid && o.status === 'pending') o.status = 'withdrawn';
    world.offers[offer.id] = offer;
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'fa-offer', text: `${p.name}에게 ${offer.years}년 ${fmtM(salaries.reduce((a, b) => a + b, 0))} 제안 (${v.exception})` });
    return { ok: true, offer };
  }

  // Player (agent) utility of an offer — independent preferences, not just money.
  function utility(world, p, o) {
    const ask = asking(world, p, o.startSeason);
    const team = world.teams[o.tid];
    const money = o.salaries[0] / Math.max(1, ask);
    const total = o.salaries.reduce((a, b) => a + b, 0) / Math.max(1, ask * desiredYears(p));
    const yearsFit = 1 - Math.abs(o.years - desiredYears(p)) * 0.06;
    const strength = clamp((G.Value.teamRating(world, o.tid) - 72) / 12, 0, 1);
    // expected role: where he'd rank on the roster by the team's view
    const roster = world.teamRoster[o.tid].map(id => G.Scouting.obsOvr(world, o.tid, world.players[id])).sort((a, b) => b - a);
    const mine = G.Scouting.obsOvr(world, o.tid, p);
    const rank = roster.filter(x => x > mine).length;
    const role = rank <= 1 ? 1 : rank <= 4 ? 0.75 : rank <= 7 ? 0.45 : 0.15;
    const pers = p.personality;
    const wMoney = 0.55 + pers.money / 160, wWin = pers.winning / 110 * (p.age >= 29 ? 1.3 : 0.8), wRole = 0.15 + pers.ego / 250, wMarket = 0.04 + pers.family / 900;
    let u = wMoney * (0.65 * money + 0.35 * total) + wWin * strength * 0.35 + wRole * role * 0.4 + wMarket * (team.market - 3) * 0.5 + 0.06 * yearsFit;
    if (p.lastTid === o.tid) u += (pers.loyalty - 40) / 500 + ((p.morale == null ? 60 : p.morale) - 55) / 400; // happy players re-sign more easily
    if (o.role === 'starter' && rank <= 5) u += 0.05;
    if (o.playerOption) u += 0.03;
    if (o.kicker) u += o.kicker * 0.35; // trade kicker is a protection players value
    const coach = world.coaches[team.coachId];
    if (coach) u += (coach.quality - 55) / 1500;
    const trust = (team.relations && team.relations['agent:' + p.id]) || 0;
    const repB = team.tid === world.userTid && G.Owner && G.Owner.reputation ? (G.Owner.reputation(world).value - 50) / 2500 : 0; // agents read the GM's reputation
    const mt = p.faMeet && p.faMeet[o.tid]; if (mt && mt.season === world.season) u += mt.bonus;
    if (p.faInterest && p.faInterest.season === world.season && p.faInterest.tids.includes(o.tid)) u += 0.005;
    u += agencyRel(world, p, o.tid) * 0.008;
    const press = o.tid === world.userTid && G.Press ? G.Press.faFactor(world, p, o.tid).v : 0; // v0.34: what the papers say about the GM
    const talk = o.tid === world.userTid && G.Talk ? G.Talk.talkAdj(world, p, o.tid) : 0; // v0.77: the sit-down with his agent
    return u + trust * 0.02 + repB + press + talk;
  }

  function reservation(world, p) {
    const days = world.phase === 'freeagency' ? world.faDay || 0 : 25;
    const o = consensusOvr(world, p);
    return (o >= 80 ? 0.9 : o >= 70 ? 0.82 : 0.7) - days * 0.012;
  }

  function sign(world, o, viaMatch = false) {
    const p = world.players[o.pid];
    const v = CBA.validateSigning(world, o.tid, o.pid, o);
    if (!v.ok) { o.status = 'invalid'; o.errors = v.errors; return false; }
    world.freeAgents = world.freeAgents.filter(id => id !== p.id);
    const sameTeam = p.birdTid === o.tid;
    p.contract = { start: o.startSeason, end: o.startSeason + o.salaries.length - 1, salaries: o.salaries.slice(), type: o.type === 'min' ? 'min' : o.type === 'twoway' ? 'twoway' : 'vet', options: o.playerOption ? [{ season: o.startSeason + o.salaries.length - 1, kind: 'PO' }] : [], guaranteed: true, signed: world.season, exception: v.exception, kicker: o.kicker || 0 };
    if (o.nonGuaranteed && o.type !== 'twoway' && G.Contracts) G.Contracts.makeNonGuaranteed(world, p.contract, o.partial || 0);
    p.tid = o.tid; p.status = 'active'; p.signedDay = world.day; p.signedSeason = world.season; p.rfa = false; p.faSeasons = 0;
    if (!sameTeam) { p.birdTid = o.tid; p.birdYears = 1; }
    world.teamRoster[o.tid].push(p.id);
    const t = world.teams[o.tid];
    if (v.exception === 'NT-MLE' || v.exception === 'TP-MLE') { t.exceptionsUsed[o.startSeason] = t.exceptionsUsed[o.startSeason] || {}; t.exceptionsUsed[o.startSeason].mle = (t.exceptionsUsed[o.startSeason].mle || 0) + o.salaries[0]; }
    if (v.exception === 'EXP') { t.exceptionsUsed[o.startSeason] = t.exceptionsUsed[o.startSeason] || {}; t.exceptionsUsed[o.startSeason].exp = (t.exceptionsUsed[o.startSeason].exp || 0) + o.salaries[0]; }
    if (v.exception === 'BAE') { t.exceptionsUsed[o.startSeason] = t.exceptionsUsed[o.startSeason] || {}; t.exceptionsUsed[o.startSeason].bae = true; }
    if (v.hardCap && !(t.hardCap && t.hardCap.season === o.startSeason)) t.hardCap = { season: o.startSeason, ...v.hardCap };
    o.status = 'accepted'; o.exception = v.exception;
    for (const x of Object.values(world.offers)) if (x.pid === p.id && x.status === 'pending' && x.id !== o.id) x.status = 'rejected';
    ledger(world, 'signing', { pid: p.id, tid: o.tid, salaries: o.salaries, exception: v.exception, start: o.startSeason, viaMatch });
    p.transactions.push({ season: world.season, day: world.day, kind: 'sign', tid: o.tid });
    const big = o.salaries[0] >= CBA.rules(world, o.startSeason).cap * 0.08;
    if (big || o.tid === world.userTid) news(world, `${t.abbr}, ${p.name}와 ${o.salaries.length}년 ${fmtM(o.salaries.reduce((a, b) => a + b, 0))} 계약${viaMatch ? ' (오퍼시트 매칭)' : ''} [${v.exception}]`, { teams: [o.tid], tag: 'fa', important: o.tid === world.userTid });
    if (o.tid === world.userTid) world.gm.signings++;
    return true;
  }

  // Player decisions for one day.
  function decide(world) {
    const rng = G.rngOf(world);
    const byPlayer = {};
    for (const o of Object.values(world.offers)) if (o.status === 'pending') (byPlayer[o.pid] = byPlayer[o.pid] || []).push(o);
    for (const pid of Object.keys(byPlayer)) {
      const p = world.players[pid];
      if (p.status !== 'fa') { byPlayer[pid].forEach(o => o.status = 'void'); continue; }
      if (p.pendingMatch) continue;
      if (p.verbal && p.verbal.season === world.season) { renegeCheck(world, p, byPlayer[pid].filter(o => (world.faDay - o.faDay) >= 1)); continue; }
      if (p.buyoutMkt && p.buyoutMkt.season === world.season && world.day < p.buyoutMkt.until) continue; // buyout bidding stays open
      const cons = consensusOvr(world, p);
      const waitDays = cons >= 82 ? 3 : cons >= 72 ? 2 : 1;
      const offers = byPlayer[pid].filter(o => (world.phase !== 'freeagency') || (world.faDay - o.faDay) >= 1);
      if (!offers.length) continue;
      if (world.phase === 'freeagency' && world.faDay < waitDays && offers.length < 3) continue;
      const scored = offers.map(o => ({ o, u: utility(world, p, o) + rng.normal(0, 0.03) })).sort((a, b) => b.u - a.u);
      const best = scored[0];
      if (best.u < reservation(world, p)) {
        // reject lowball offers; a counter hint is stored for the user
        for (const s of scored) if (s.u < reservation(world, p) - 0.1 || world.faDay - s.o.faDay > 4) { s.o.status = 'rejected'; s.o.reason = '제안 조건이 기대치에 못 미침'; s.o.hint = Math.round(asking(world, p, s.o.startSeason)); }
        continue;
      }
      if (inMoratorium(world)) {
        // the club must still be able to make this deal today (other agreements since the offer count)
        const ok = scored.find(x => x.u >= reservation(world, p) && CBA.validateSigning(world, x.o.tid, x.o.pid, x.o).ok);
        for (const x of scored) if (x !== ok && x.u >= reservation(world, p) && x.u > (ok ? ok.u : -1)) { x.o.status = 'invalid'; x.o.reason = '구단 캡·로스터 사정으로 제안 무효'; }
        if (ok) agree(world, p, ok.o, ok.u);
        continue;
      }
      conclude(world, p, best.o);
    }
  }
  // Turn an accepted offer into a contract (RFA right of first refusal first). Returns false if the signing is invalid.
  function conclude(world, p, best0) {
    const best = { o: best0 }, pid = p.id;
    {
      // RFA: original team gets right of first refusal
      if (p.rfa && p.lastTid && best.o.tid !== p.lastTid) {
        const orig = p.lastTid;
        if (orig === world.userTid) {
          p.pendingMatch = { offerId: best.o.id, deadline: (world.faDay || 0) + 2 };
          world.inbox.push({ id: nextId(world, 'I'), kind: 'rfa-match', pid, offerId: best.o.id, text: `RFA ${p.name}: ${world.teams[best.o.tid].abbr}가 ${best.o.years}년 ${fmtM(best.o.salaries.reduce((a, b) => a + b, 0))} 오퍼시트 — 매칭 여부 결정 필요`, stop: true, day: world.day, season: world.season });
          return true;
        }
        const val = G.Value.playerValue(world, orig, { ...p, contract: { start: best.o.startSeason, end: best.o.startSeason + best.o.years - 1, salaries: best.o.salaries, type: 'vet' } });
        if (val > 0.02) {
          const mo = { ...best.o, id: nextId(world, 'O'), tid: orig, status: 'pending' };
          const ok = CBA.validateSigning(world, orig, pid, mo).ok;
          if (ok) { world.offers[mo.id] = mo; best.o.status = 'matched'; sign(world, mo, true); return true; }
        }
      }
      return sign(world, best.o);
    }
  }

  function userMatch(world, pid, match) {
    const p = world.players[pid];
    if (!p.pendingMatch) return false;
    const o = world.offers[p.pendingMatch.offerId];
    p.pendingMatch = null;
    world.inbox = world.inbox.filter(i => !(i.kind === 'rfa-match' && i.pid === pid));
    if (match) {
      const mo = { ...o, id: nextId(world, 'O'), tid: world.userTid, status: 'pending' };
      world.offers[mo.id] = mo; o.status = 'matched';
      const ok = sign(world, mo, true);
      world.decisions.push({ season: world.season, day: world.day, kind: 'rfa', text: `${p.name} 오퍼시트 ${ok ? '매칭' : '매칭 실패(규정)'}` });
      if (!ok) sign(world, o);
      return ok;
    }
    world.decisions.push({ season: world.season, day: world.day, kind: 'rfa', text: `${p.name} 오퍼시트 매칭 포기` });
    sign(world, o);
    return true;
  }

  // AI teams' FA behaviour for one day.
  function aiOffers(world) {
    const rng = G.rngOf(world);
    const season = signingSeason(world);
    // Precompute once per day (perf): FA shortlist by consensus rating, asking prices, existing offer pairs, pending counts.
    const fas = world.freeAgents.map(id => world.players[id]).filter(p => p.status === 'fa').map(p => ({ p, c: consensusOvr(world, p) })).filter(x => x.c >= 50).sort((a, b) => b.c - a.c).slice(0, 90).map(x => x.p);
    if (!fas.length) return;
    const askOf = new Map(fas.map(p => [p.id, asking(world, p, season)]));
    const offered = new Set(), pendingBy = {};
    const agreedSal = {};
    for (const o of Object.values(world.offers)) { if (o.status !== 'withdrawn') offered.add(o.pid + '|' + o.tid); if (o.status === 'pending' || o.status === 'agreed') pendingBy[o.tid] = (pendingBy[o.tid] || 0) + 1; if (o.status === 'agreed') agreedSal[o.tid] = (agreedSal[o.tid] || 0) + o.salaries[0]; }
    const tids = rng.shuffle(Object.keys(world.teams).filter(t => t !== world.userTid));
    for (const tid of tids) {
      const t = world.teams[tid];
      const rc = CBA.rosterCounts(world, tid);
      const pending = pendingBy[tid] || 0;
      const maxStd = world.phase === 'regular' ? 15 : 15;
      if (rc.standard + pending >= maxStd) continue;
      if (pending - Object.values(world.offers).filter(o => o.tid === tid && o.status === 'agreed').length >= 2) continue;
      const pay = CBA.payroll(world, tid, season) + (agreedSal[tid] || 0);
      const r = CBA.rules(world, season);
      const ownerLimit = r.tax + CBA.ownerTol(world, tid) * (r.apron2 - r.tax) * 1.2 + (t.strategy === 'contend' ? 12e6 * t.owner.winDesire : -6e6);
      // Salary floor (real CBA: 90% of the cap; a shortfall is paid to the players anyway). Money under the floor is "free",
      // so clubs below it spend — the stagnation analysis (v0.21) found stuck rebuilders sitting far under the cap with idle cash.
      const floorGap = Math.max(0, (r.floor || r.cap * 0.9) - pay);
      // candidates by value to this team at roughly the asking price
      const cands = [];
      for (const p of fas) {
        if (offered.has(p.id + '|' + tid)) continue;
        if (p.spurnedBy && p.spurnedBy.tid === tid && p.spurnedBy.season === world.season) continue;
        const ask = askOf.get(p.id);
        const yrs = desiredYears(p);
        const obs = G.Scouting.obsOvr(world, tid, p);
        if (obs < 52) continue;
        const fair = G.Value.marketSalary(world, obs, p.age, season);
        const surplus = (fair - ask) / r.cap + (t.strategy === 'contend' ? (obs - 70) * 0.004 : 0) + (t.strategy === 'rebuild' ? (p.age <= 25 ? 0.02 : floorGap > 0 && p.age <= 30 ? 0 : -0.02) : 0) + (floorGap > 0 ? Math.min(ask, floorGap) / r.cap * 0.8 : 0);
        // keeping your own core (Bird rights) is how real teams end up in the tax: contenders/retoolers pay market price for them
        const core = p.birdTid === tid && p.lastTid === tid && obs >= 70 && (t.strategy !== 'rebuild' || obs >= 84) && (p.age <= 32 || (obs >= 84 && p.age <= 35)); // v0.54: a star is still core past 32 (real clubs re-sign them over the cap)
        cands.push({ p, ask, yrs, obs, fair, core, score: surplus + obs / 1000 + (core ? 0.08 : 0) });
      }
      cands.sort((a, b) => b.score - a.score);
      for (const c of cands.slice(0, 6)) {
        let first = c.core ? c.ask * rng.range(0.97, 1.03) : Math.min(c.ask * rng.range(0.92, 1.06), c.fair * 1.05 + Math.min(floorGap, c.ask * 0.15)); // under the floor, overpaying a little costs nothing
        if (c.score < -0.02) continue;
        // a player with a verbal agreement elsewhere: only strongly interested clubs try to pry him loose
        if (c.p.verbal && c.p.verbal.season === world.season && (c.score < 0.04 || G.hash01('pry', c.p.id, tid, world.faDay || 0) > 0.3)) continue;
        const overBudget = pay + first > ownerLimit + (c.core ? CBA.ownerTol(world, tid) * 25e6 : 0) && c.ask > CBA.minSalary(world, c.p.yos, season) * 1.05; // owner budget, separate from legality
        // Try mechanisms in order: room/bird/MLE/min
        const terms = { first, years: c.yrs, startSeason: season, raise: c.p.birdTid === tid ? 0.08 : 0.05, kicker: c.obs >= 76 && rng.chance(0.35) ? (c.obs >= 82 ? 0.15 : 0.1) : 0 };
        let res = overBudget ? { ok: false } : makeOffer(world, tid, c.p.id, terms);
        if (!res.ok) {
          const mn = CBA.minSalary(world, c.p.yos || 0, season);
          // v0.54: no room for the asking price — offer what the mid-level exception still holds (how real clubs over the cap
          // add a starter-level free agent); the player weighs it against his ask in decide()
          const usedMle = ((t.exceptionsUsed || {})[season] || {}).mle || 0;
          const mle = (pay <= r.apron1 ? r.ntmle : pay <= r.apron2 ? r.tpmle : 0) - usedMle;
          if (mle > mn * 1.3 && mle >= c.ask * 0.5 && pay + mle <= ownerLimit + 10e6) res = makeOffer(world, tid, c.p.id, { first: Math.min(mle, c.ask), years: Math.min(c.yrs, 3), startSeason: season });
          if (!res.ok && (c.obs <= 70 || c.ask <= mn * 1.3)) res = makeOffer(world, tid, c.p.id, { first: mn, years: 1, startSeason: season, type: 'min' });
        }
        if (res.ok) { if (c.obs >= 70) aiMeet(world, tid, c.p); break; }
      }
    }
  }

  function faDay(world) {
    if (frozen(world)) {
      world.faDay = (world.faDay || 0) + 1;
      if (world.faDay === freezeDays(world)) { ledger(world, 'lockout-ends', { season: world.season }); news(world, `[노사] 직장폐쇄 종료 — 선수 접촉 재개, 모라토리엄 ${MORATORIUM}일 후 서명·트레이드 가능`, { tag: 'league', important: true }); }
      return;
    }
    aiOffers(world);
    decide(world);
    // expire stale offers
    for (const o of Object.values(world.offers)) if (o.status === 'pending' && (world.faDay - o.faDay) > 6 && world.phase === 'freeagency') o.status = 'expired';
    world.faDay = (world.faDay || 0) + 1;
    if (world.phase === 'freeagency' && world.faDay >= moratoriumEnd(world)) finalizeAgreements(world);
  }

  // Release a player: remaining guaranteed money becomes dead money on the cap.
  // Stretch provision: remaining guaranteed money spread over 2N+1 seasons (in-season: future years only; off-season: incl. current).
  function stretchPlan(world, tid, p) {
    const c = p.contract; if (!c || c.guaranteed === false) return null;
    const inSeason = ['regular', 'playin', 'playoffs'].includes(world.phase);
    const from = inSeason ? world.season + 1 : world.season;
    const years = []; for (let s = Math.max(from, c.start); s <= c.end; s++) { const ng = ngShare(world, c, s); const a = ng === null ? CBA.salaryIn(c, s) : ng; if (a > 0) years.push(a); }
    const N = years.length; if (!N) return null;
    const total = years.reduce((a, b) => a + b, 0), span = 2 * N + 1, per = Math.round(total / span);
    const plan = []; if (inSeason) { const ng = ngShare(world, c, world.season); const a = ng === null ? CBA.salaryIn(c, world.season) : ng; if (a > 0) plan.push({ season: world.season, amount: a, note: `${p.name} 웨이브` }); }
    for (let i = 0; i < span; i++) plan.push({ season: from + i, amount: per, note: `${p.name} 스트레치 (${i + 1}/${span})`, stretched: true });
    // game rule from the 2023 CBA's stretch limit: stretched dead money ≤ 15% of the cap in any season
    const t = world.teams[tid]; let error = null;
    for (const d of plan.filter(x => x.stretched)) { const existing = (t.deadMoney || []).filter(x => x.stretched && x.season === d.season).reduce((a, b) => a + b.amount, 0); if (existing + d.amount > CBA.rules(world, d.season).cap * 0.15) { error = `${d.season - 1}-${String(d.season).slice(2)} 시즌 스트레치 데드캡이 캡의 15%를 넘습니다.`; break; } }
    return { plan, total, span, per, error };
  }
  // v0.42–0.44: non-guaranteed and partially guaranteed seasons from the real contract data (BBR payroll notes).
  // A future non-guaranteed season costs nothing when waived, a partially guaranteed one its guaranteed part; this
  // season's becomes fully guaranteed on Jan 10 (game day 81 of 172) — before that the days already paid count (at least
  // the guaranteed part). Returns null for a fully guaranteed season, else the amount still owed.
  const GUARANTEE_DAY = 81; // same league-wide date as G.Contracts.GUARANTEE_DAY (≈ Jan 10)
  function ngShare(world, c, s) {
    const pg = c && c.partialGtd && c.partialGtd[s] && c.partialGtd[s].amount ? c.partialGtd[s] : null; // amount unknown → fully guaranteed
    if (!c || (!(c.notGuaranteed || []).includes(s) && !pg)) return null;
    const started = s === world.season && ['regular', 'playin', 'playoffs'].includes(world.phase);
    if (pg && pg.fullAt === 'opening' && (started || s < world.season)) return null;   // fully guaranteed from opening night
    const g = pg ? (started && pg.step ? pg.step : pg.amount) : 0;
    if (s > world.season) return g;
    if (s === world.season && world.phase !== 'regular' && started) return null;
    if (s === world.season && world.phase === 'regular' && world.day >= ((G.Contracts && G.Contracts.GUARANTEE_DAY) || GUARANTEE_DAY)) return null;
    return world.phase === 'regular' && s === world.season ? Math.max(g, Math.round(CBA.salaryIn(c, s) * clamp(world.day / 172, 0, 1))) : g;
  }
  function waive(world, tid, pid, opts = {}) {
    const p = world.players[pid];
    if (!p || p.tid !== tid) return { ok: false, error: '해당 구단 소속이 아닙니다.' };
    let dead = [];
    if (opts.stretch) { const sp = stretchPlan(world, tid, p); if (!sp) return { ok: false, error: '스트레치할 보장 잔액이 없습니다.' }; if (sp.error) return { ok: false, error: sp.error }; dead = sp.plan; }
    else if (p.contract && p.contract.guaranteed !== false) for (let s = Math.max(world.season, p.contract.start); s <= p.contract.end; s++) { const ng = ngShare(world, p.contract, s); const a = ng === null ? CBA.salaryIn(p.contract, s) : ng; if (a > 0) dead.push({ season: s, amount: a, note: `${p.name} 웨이브${ng !== null ? (p.contract.partialGtd && p.contract.partialGtd[s] ? ' (부분 보장분)' : ' (비보장 연도, 일할 계산)') : ''}` }); }
    else if (p.contract && p.contract.type !== 'ten-day') { const accrued = world.phase === 'regular' && p.contract.start === world.season ? Math.round(CBA.salaryIn(p.contract, world.season) * clamp(world.day / 172, 0, 1)) : 0; const a = accrued + (p.contract.partial || 0); if (a > 0) dead.push({ season: world.season, amount: a, note: `${p.name} 웨이브 (비보장${p.contract.partial ? `, 부분보장 ${fmtM(p.contract.partial)}` : ''}${accrued ? ', 일할 계산' : ''})` }); }
    const t = world.teams[tid];
    t.deadMoney = (t.deadMoney || []).concat(dead);
    world.teamRoster[tid] = world.teamRoster[tid].filter(id => id !== pid);
    p.tid = null; p.status = 'fa'; p.lastTid = tid; p.birdTid = null; p.birdYears = 0; p.contract = { ...p.contract, expired: true, waived: true };
    world.freeAgents.push(pid);
    p.waivedSeason = world.season; p.waivedSalary = CBA.salaryIn({ ...p.contract, expired: false }, world.season);
    ledger(world, 'waive', { pid, tid, dead });
    news(world, `${t.abbr}, ${p.name} 방출${dead.length ? ` (데드캡 ${fmtM(dead.reduce((a, b) => a + b.amount, 0))})` : ''}`, { teams: [tid], tag: 'transaction' });
    const wireOk = !opts.noClaim && p.contract && p.contract.type !== 'ten-day' && p.contract.type !== 'twoway' && CBA.salaryIn({ ...p.contract, expired: false }, world.season) > 0;
    if (wireOk && world.phase === 'regular' && G.Waivers) { const e = G.Waivers.place(world, p, tid, dead, { buyout: !!opts.buyout }); return { ok: true, dead, claimedBy: null, onWire: e.until }; }
    const claim = wireOk ? waiverClaim(world, p, tid, dead) : null;
    return { ok: true, dead, claimedBy: claim };
  }
  // Waivers (CBA): during the season a waived player under contract can be claimed, worst record first. The claiming
  // club takes over the contract (it needs a roster spot and room under the cap, or a minimum-level salary); the
  // waiving club's dead money for him disappears. AI clubs claim only players they value.
  function waiverClaim(world, p, fromTid, dead) {
    if (!['regular', 'preseason'].includes(world.phase) || !p.contract || p.contract.type === 'ten-day' || p.contract.type === 'twoway') return null;
    const season = world.season, sal = CBA.salaryIn({ ...p.contract, expired: false }, season);
    if (sal <= 0 || !G.Waivers) return null;
    const wid = nextId(world, 'WV'); for (const d of dead) { d.wpid = p.id; d.wid = wid; }
    const stand = (world.standingsCache && Object.keys(world.standingsCache).length) ? G.Season.standings(world).slice().reverse().map(x => x.tid) : Object.keys(world.teams);
    for (const tid of stand) {
      if (tid === fromTid || tid === world.userTid || !world.teams[tid]) continue;
      const fit = G.Waivers.claimFit(world, tid, p, sal, { ...p.contract, expired: false, waived: false }, false);
      if (!fit.ok) continue;
      // award() expects the player off the FA list after
      p.status = 'waivers';
      return G.Waivers.__award ? G.Waivers.__award(world, p, fromTid, tid, { wid }, fit.cut, fit.tpe) : null;
    }
    return null;
  }

  // v0.87: what a serious extension offer looks like — the player's ask, capped by what the rules allow (140% of his
  // current salary, or the rookie / designated max). Used to judge a promise to offer one (Talk) and shown on the form.
  function extensionTarget(world, tid, p) {
    const start = world.season + 1, cur = CBA.salaryIn(p.contract, world.season);
    const mxf = CBA.maxSalaryFor(world, { ...p, yos: (p.yos || 0) + 1 }, tid, start, p.contract.type === 'rookie' ? 'rookie-ext' : 'vet-ext');
    const designated = /슈퍼맥스|로즈/.test(mxf.tag);
    const legal = Math.min(mxf.max, Math.max(cur * 1.4, p.contract.type === 'rookie' || designated ? mxf.max : 0));
    const ask = asking(world, p, start);
    return { ask, legal, fair: Math.min(ask, legal) };
  }
  // Extension: signed now, effective from the season after the current contract ends.
  function offerExtension(world, tid, pid, first, years) {
    const p = world.players[pid];
    const errors = [];
    if (!p || p.tid !== tid) errors.push('소속 선수가 아닙니다.');
    if (p.contract.end !== world.season) errors.push('연장은 계약 마지막 시즌 선수만 가능합니다(이 버전).');
    if (p.extension) errors.push('이미 연장 계약이 체결되어 있습니다.');
    const start = world.season + 1;
    const cur = CBA.salaryIn(p.contract, world.season);
    const mxf = CBA.maxSalaryFor(world, { ...p, yos: (p.yos || 0) + 1 }, tid, start, p.contract.type === 'rookie' ? 'rookie-ext' : 'vet-ext');
    const designated = /슈퍼맥스|로즈/.test(mxf.tag);
    if (first > Math.max(cur * 1.4, p.contract.type === 'rookie' || designated ? mxf.max : 0) + 1 && first > cur * 1.4) errors.push(`연장 첫해 연봉 한도 초과 (현재 연봉의 140% ${fmtM(cur * 1.4)}${p.contract.type === 'rookie' ? ' 또는 루키 맥스' : ''}).`);
    if (first > mxf.max + 1) errors.push(`최대 연봉 초과 (${mxf.tag} ${fmtM(mxf.max)}).`);
    if (years < 1 || years > (p.contract.type === 'rookie' ? 5 : 4)) errors.push('연장 기간 범위 오류.');
    if (errors.length) return { ok: false, errors };
    if (tid === world.userTid) { // a valid offer keeps a promise to offer one (Talk, v0.83) — if it is a serious one (v0.87)
      p.extOffered = world.season;
      const fair = extensionTarget(world, tid, p).fair, prev = p.extOfferBest && p.extOfferBest.season === world.season ? p.extOfferBest.ratio : 0;
      p.extOfferBest = { season: world.season, ratio: Math.max(prev, +(first / Math.max(1, fair)).toFixed(3)) };
    }
    const salaries = CBA.buildSalaries(first, years, 0.08);
    const o = { tid, pid, salaries, years, startSeason: start, type: 'vet' };
    const u = utility(world, p, o);
    const need = reservation(world, p) + 0.06 - (p.personality.loyalty - 50) / 600 - (p.extGoodwill === world.season ? 0.02 : 0); // goodwill from answering the agent's letter
    if (u < need) return { ok: false, errors: [`${p.name} 측 에이전트가 거절했습니다 — 조건이 FA 시장 기대치보다 낮다고 판단.`], rejected: true };
    p.extension = { start, end: start + years - 1, salaries, signedSeason: world.season, signedDay: world.day };
    ledger(world, 'extension', { pid, tid, salaries, start });
    if (tid === world.userTid && G.Talk && G.Talk.equity) G.Talk.equity(world, p, 'extend'); // v0.87: teammates notice
    news(world, `${world.teams[tid].abbr}, ${p.name}와 ${years}년 ${fmtM(salaries.reduce((a, b) => a + b, 0))} 연장 계약 (${G.util.seasonLabel(start)} 발효)`, { teams: [tid], tag: 'contract', important: tid === world.userTid });
    return { ok: true };
  }

  // At rollover, extensions replace expiring contracts (before free agency).
  function applyExtensions(world, oldSeason) {
    for (const id in world.players) {
      const p = world.players[id];
      if (p.extension && p.contract && p.contract.end === oldSeason && p.status === 'active') {
        p.contract = { start: p.extension.start, end: p.extension.end, salaries: p.extension.salaries, type: 'vet', options: [], guaranteed: true, signed: p.extension.signedSeason };
        p.extension = null;
      }
    }
  }

  // AI in-season extensions for valuable players entering their final year.
  function aiExtensions(world) {
    const rng = G.rngOf(world);
    for (const tid of Object.keys(world.teams)) {
      if (tid === world.userTid) continue;
      for (const id of world.teamRoster[tid]) {
        const p = world.players[id];
        if (!p.contract || p.contract.end !== world.season || p.extension || p.contract.type === 'twoway') continue;
        if (!rng.chance(0.02)) continue;
        const obs = G.Scouting.obsOvr(world, tid, p);
        if (obs < 72 || p.age > 31) continue;
        const ask = asking(world, p, world.season + 1);
        offerExtension(world, tid, id, Math.min(ask * 1.02, CBA.maxSalary(world, (p.yos || 0) + 1, world.season + 1)), desiredYears(p));
      }
    }
  }

  // ---- Sign-and-trade: the former team re-signs its free agent (Bird rights) and trades him in one transaction.
  // Rules: ≥3 years, raises ≤5%, receiving team hard-capped at the first apron (2023 CBA). Atomic: any failure restores everything.
  function signAndTrade(world, fromTid, toTid, pid, terms, comp) {
    const p = world.players[pid];
    const errors = [];
    if (world.phase !== 'freeagency') errors.push('사인앤트레이드는 FA 기간에만 가능합니다.');
    if (!p || p.status !== 'fa') errors.push('FA 선수가 아닙니다.');
    else if (p.lastTid !== fromTid || p.birdTid !== fromTid) errors.push('원소속 구단이 Bird 권리를 가진 선수만 가능합니다.');
    const years = Number(terms.years);
    if (years < 3) errors.push('사인앤트레이드 계약은 3년 이상이어야 합니다.');
    if ((terms.raise || 0) > 0.05) errors.push('사인앤트레이드 계약의 인상률은 5% 이하입니다.');
    if (errors.length) return { ok: false, errors };
    const salaries = CBA.buildSalaries(Math.round(terms.first), years, terms.raise || 0.05);
    const o = { pid, tid: toTid, salaries, years, startSeason: world.season, type: 'vet', kicker: terms.kicker || 0 };
    if (utility(world, p, o) < reservation(world, p)) return { ok: false, errors: [`${p.name} 측이 조건을 거절했습니다 (FA 시장 기대치 미달).`] };
    // former team must be compensated vs. losing him for nothing
    const fromV = (comp.players || []).reduce((a, id) => a + G.Value.playerValue(world, fromTid, world.players[id]), 0) + (comp.picks || []).reduce((a, id) => a + G.Value.pickValue(world, fromTid, world.picks[id]), 0);
    const needV = Math.max(0.02, 0.2 * Math.max(0, G.Value.playerValue(world, fromTid, { ...p, contract: { start: world.season, end: world.season + years - 1, salaries, type: 'vet' } })));
    if (fromV < needV) return { ok: false, errors: [`${world.teams[fromTid].abbr}: 보상이 부족합니다 (가치 ${fromV.toFixed(3)} < 요구 ${needV.toFixed(3)}).`], need: needV };
    const snap = G.util.deepClone({ p, rosters: { [fromTid]: world.teamRoster[fromTid], [toTid]: world.teamRoster[toTid] }, fa: world.freeAgents, from: { hardCap: world.teams[fromTid].hardCap, ex: world.teams[fromTid].exceptionsUsed }, to: { hardCap: world.teams[toTid].hardCap, ex: world.teams[toTid].exceptionsUsed } });
    const offersBefore = Object.keys(world.offers);
    const restore = () => { Object.assign(world.players[pid], snap.p); world.teamRoster[fromTid] = snap.rosters[fromTid]; world.teamRoster[toTid] = snap.rosters[toTid]; world.freeAgents = snap.fa; Object.assign(world.teams[fromTid], { hardCap: snap.from.hardCap, exceptionsUsed: snap.from.ex }); Object.assign(world.teams[toTid], { hardCap: snap.to.hardCap, exceptionsUsed: snap.to.ex }); for (const k of Object.keys(world.offers)) if (!offersBefore.includes(k)) delete world.offers[k]; };
    try {
      const so = { id: nextId(world, 'O'), pid, tid: fromTid, salaries, years, startSeason: world.season, type: 'vet', status: 'pending', day: world.day, faDay: world.faDay || 0, season: world.season, kicker: terms.kicker || 0 };
      world.offers[so.id] = so;
      if (!sign(world, so)) throw new Error('원소속 구단 재계약이 규정을 통과하지 못했습니다: ' + (so.errors || []).join(' '));
      const t = G.Trade.newTrade(world, [fromTid, toTid], toTid);
      G.Trade.addAsset(world, t, fromTid, 'player', pid, toTid);
      for (const id of comp.players || []) G.Trade.addAsset(world, t, toTid, 'player', id, fromTid);
      for (const id of comp.picks || []) G.Trade.addAsset(world, t, toTid, 'pick', id, fromTid);
      const v = CBA.validateTrade(world, t);
      const post = v.report[toTid] ? v.report[toTid].post : 0;
      if (post > CBA.rules(world).apron1) v.errors.push(`${world.teams[toTid].abbr}: 사인앤트레이드 영입 구단은 1차 에이프런(${fmtM(CBA.rules(world).apron1)}) 하드캡 — 거래 후 ${fmtM(post)}.`);
      const tc = world.teams[toTid].hardCap;
      if (tc && tc.season === world.season && post > (tc.level === 'apron1' ? CBA.rules(world).apron1 : CBA.rules(world).apron2)) v.errors.push('기존 하드캡 초과');
      if (v.errors.length) { delete world.trades[t.id]; throw new Error(v.errors.join(' / ')); }
      t.status = 'agreed';
      const r = G.Trade.execute(world, t);
      if (!r.ok) throw new Error(r.errors.join(' '));
      world.teams[toTid].hardCap = { season: world.season, level: 'apron1', reason: '사인앤트레이드 영입' };
      ledger(world, 'sign-and-trade', { pid, from: fromTid, to: toTid, salaries, trade: t.id });
      news(world, `[사인앤트레이드] ${p.name}: ${world.teams[fromTid].abbr} 재계약 후 ${world.teams[toTid].abbr} 이적 (${years}년 ${fmtM(salaries.reduce((a, b) => a + b, 0))})`, { teams: [fromTid, toTid], tag: 'trade', important: toTid === world.userTid || fromTid === world.userTid });
      return { ok: true, trade: t.id };
    } catch (e) { restore(); return { ok: false, errors: [String(e.message || e)], rolledBack: true }; }
  }
  // Minimal compensation package the former team would accept, built from the receiving team's assets (cheapest first).
  function sntCompensation(world, fromTid, toTid, pid, terms) {
    const p = world.players[pid]; const years = Number(terms.years);
    const salaries = CBA.buildSalaries(Math.round(terms.first), years, terms.raise || 0.05);
    const need = Math.max(0.02, 0.2 * Math.max(0, G.Value.playerValue(world, fromTid, { ...p, contract: { start: world.season, end: world.season + years - 1, salaries, type: 'vet' } })));
    const picks = Object.values(world.picks).filter(k => k.owner === toTid && !k.used && G.CBA.pickTradable(world, k) && !k.reservedBy && k.year > world.season && k.year <= world.season + 7).map(k => ({ id: k.id, v: G.Value.pickValue(world, fromTid, k) })).sort((a, b) => a.v - b.v);
    const out = []; let v = 0;
    for (const k of picks) { if (v >= need) break; if (k.v >= need - v || out.length < 2) { out.push(k.id); v += k.v; } }
    return { picks: out, value: v, need, ok: v >= need };
  }

  G.FA = { extensionTarget, FREEZE, freezeDays, frozen, moratoriumEnd, MORATORIUM, AGENCIES, PITCH, agencyOf, agencyName, agencyRel, bumpAgency, inMoratorium, priorities, pitchCredible, meetingBonus, expressInterest, holdMeeting, agreedFor, withdrawAgreement, finalizeAgreements, conclude, waiverClaim, signAndTrade, sntCompensation, stretchPlan, asking, desiredYears, makeOffer, utility, decide, sign, aiOffers, faDay, waive, ngShare, GUARANTEE_DAY, offerExtension, applyExtensions, aiExtensions, userMatch, consensusOvr, signingSeason, reach, means };
})(globalThis.NBAGM = globalThis.NBAGM || {});
