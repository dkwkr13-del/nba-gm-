// Draft scouting depth (v0.28): individual scouts, combine, workouts, interviews, mock drafts.
// Scouts have a region, a specialty, a skill and a hidden taste (bias). Regional coverage and workouts shrink a team's
// uncertainty about a prospect; a scout's bias shifts what the team believes. The combine is public information for
// everyone; workouts and interviews are private. Mock drafts are the media's consensus, not the truth.
(function (G) {
  'use strict';
  const { clamp, ledger, news, nextId } = G.util;
  const REGIONS = { ncaa: 'NCAA', intl: '해외 리그', pro: '프로(NBA·G리그·OTE)' }; // 'pro' scouts also cover NBA players (v0.29)
  const SPECS = { shooting: '슈팅', athletic: '운동능력', defense: '수비', iq: '농구 IQ·플레이메이킹', character: '인성·인터뷰' };
  const SPEC_ATTRS = { shooting: ['mid', 'three', 'ft', 'close'], athletic: ['spd', 'acc', 'vert', 'str', 'sta'], defense: ['perim', 'lat', 'diq', 'intd', 'blk', 'stl'], iq: ['pass', 'handle', 'offball', 'biq', 'siq', 'hus'], character: [] };
  const BIAS = { none: '뚜렷한 성향 없음', upside: '어린 원석 선호(잠재력 과대평가)', production: '대학 생산성 선호(완성형 과대평가)', size: '사이즈 선호(빅맨 과대평가)', skeptic: '해외 유망주 회의적', athletic: '운동능력 과신' };
  const FIRST = ['마이크', '존', '데이브', '스티브', '크리스', '톰', '빌', '제프', '라이언', '앤디', '토니', '마르코', '페드로', '루카', '켄지', '알렉스', '대니', '샘'];
  const LAST = ['존슨', '밀러', '데이비스', '가르시아', '로페스', '페트로비치', '스미스', '브라운', '테일러', '앤더슨', '마르티네스', '오코노', '파커', '휴즈', '레이놀즈', '바렐라', '사토', '키니'];

  function regionOf(p) {
    const o = p.origin || '';
    if (/해외|ACB|LNB|NBL|ABA|BBL|LKL|B리그|Euro|유로/.test(o)) return 'intl';
    if (/G리그|Overtime|OTE|이그나이트|고교|Ignite/.test(o)) return 'pro';
    return 'ncaa';
  }
  function mkScout(world, key, tid, skillBase) {
    const h = k => G.hash01('scout', key, k);
    const regions = Object.keys(REGIONS), specs = Object.keys(SPECS), biases = Object.keys(BIAS);
    const skill = clamp(Math.round(skillBase + (h('sk') - 0.5) * 2.2), 1, 5);
    const region = h('rg') < 0.6 ? 'ncaa' : h('rg') < 0.85 ? 'intl' : 'pro';
    return { id: `SC${key}`, name: `${FIRST[Math.floor(h('f') * FIRST.length)]} ${LAST[Math.floor(h('l') * LAST.length)]}`, region, assign: region, spec: specs[Math.floor(h('sp') * specs.length)], skill, bias: h('bn') < 0.3 ? 'none' : biases[1 + Math.floor(h('b') * (biases.length - 1))], biasMag: +(0.8 + h('bm') * 1.4).toFixed(2), salary: Math.round((0.25 + skill * 0.18 + h('sal') * 0.2) * 1e6 / 1e4) * 1e4, since: world.season, age: 30 + Math.floor(h('age') * 30), tid };
  }
  function ensure(world, tid) {
    const t = world.teams[tid]; if (!t) return [];
    const want = (t.staff.scouting || 3) + 1;
    t.scouts = t.scouts || [];
    let i = t.scouts.length + (t.scoutSeq || 0);
    while (t.scouts.length < want) { t.scouts.push(mkScout(world, `${tid}-${world.season}-${i++}`, tid, 1.6 + (t.staff.scouting || 3) * 0.45)); }
    t.scoutSeq = i - t.scouts.length;
    if (t.scouts.length > want) t.scouts = t.scouts.slice().sort((a, b) => b.skill - a.skill).slice(0, want); // budget cut: keep the best
    return t.scouts;
  }
  // Coverage: best skill among scouts assigned to the prospect's region (0 = nobody watches that region)
  function coverage(world, tid, p) {
    const sc = ensure(world, tid), r = regionOf(p);
    let best = null; for (const s of sc) if (s.assign === r && (!best || s.skill > best.skill)) best = s;
    return best;
  }
  function specFactor(world, tid, p, attr) {
    const sc = ensure(world, tid), r = regionOf(p);
    for (const s of sc) if (s.assign === r && (SPEC_ATTRS[s.spec] || []).includes(attr)) return 0.75;
    return 1;
  }
  // Sigma multiplier for a prospect: regional coverage, public combine, private workout.
  function sigmaMult(world, tid, p) {
    const c = coverage(world, tid, p);
    let m = c ? 1.12 - c.skill * 0.07 : 1.2; // skill 5 → 0.77, nobody → 1.2
    if (p.combine && p.combine.invited) m *= 0.92;
    if (p.workouts && p.workouts.includes(tid)) m *= 0.82;
    return m;
  }
  // Systematic belief shift from the covering scout's taste.
  function biasOf(world, tid, p) {
    return scoutBias(coverage(world, tid, p), p);
  }
  function scoutBias(c, p) {
    if (!c || c.bias === 'none') return { ovr: 0, pot: 0 };
    const m = c.biasMag, big = /C|PF/.test(p.pos), r = regionOf(p);
    switch (c.bias) {
      case 'upside': return { ovr: 0, pot: (p.age <= 19 ? 2 : p.age >= 22 ? -1.5 : 0.5) * m };
      case 'production': return { ovr: (p.age >= 21 ? 1.5 : -0.5) * m, pot: (p.age >= 21 ? 1 : -1) * m };
      case 'size': return { ovr: (big ? 1.2 : -0.4) * m, pot: (big ? 1.2 : -0.4) * m };
      case 'skeptic': return { ovr: r === 'intl' ? -1.5 * m : 0, pot: r === 'intl' ? -2 * m : 0 };
      case 'athletic': { const ath = ((p.attrs.spd + p.attrs.vert + p.attrs.acc) / 3 - 60) / 15; return { ovr: ath * 0.8 * m, pot: ath * 1.3 * m }; }
    }
    return { ovr: 0, pot: 0 };
  }

  // ---- pro scouting (v0.29): scouts assigned to 'pro' also shape how the club sees NBA players (and therefore trades)
  function proScout(world, tid) { let best = null; for (const s of ensure(world, tid)) if (s.assign === 'pro' && (!best || s.skill > best.skill)) best = s; return best; }
  function proSigmaMult(world, tid, p) { if (p.tid === tid) return 1; const c = proScout(world, tid); return c ? 1.06 - c.skill * 0.05 : 1.08; }
  function proBias(world, tid, p) {
    if (p.tid === tid) return 0; // our own players are seen by the coaches every day
    const c = proScout(world, tid); if (!c || c.bias === 'none') return 0;
    const m = c.biasMag * 0.5, big = /C|PF/.test(p.pos || '');
    switch (c.bias) {
      case 'upside': return p.age <= 23 ? 1.2 * m : p.age >= 30 ? -0.8 * m : 0;
      case 'production': { const g = p.stats.filter(s => s.season === world.season && !s.playoffs).reduce((a, s) => a + s.pts, 0); return p.age >= 26 && g > 600 ? 1 * m : 0; }
      case 'size': return big ? 0.9 * m : -0.3 * m;
      case 'skeptic': return p.country && p.country !== '미국' && p.country !== 'USA' ? -1 * m : 0;
      case 'athletic': return (((p.attrs.spd + p.attrs.vert + p.attrs.acc) / 3 - 60) / 15) * 0.6 * m;
    }
    return 0;
  }
  // Scout report letters: every ~30 days a pro or college scout flags a player our view rates well above the league's
  function reports(world) {
    if (!G.Mail || world.phase !== 'regular' || world.day < 20 || world.day % 30 !== 20) return null;
    const u = world.userTid, sc = ensure(world, u); if (!sc.length) return null;
    const pro = proScout(world, u);
    const seen = world.scoutReported && world.scoutReported.season === world.season ? world.scoutReported : (world.scoutReported = { season: world.season, ids: [] });
    const fresh = x => !seen.ids.includes(x.p.id);
    const late = world.day > world.calendar.tradeDeadline;
    if (pro && !late) {
      const cands = Object.values(world.players).filter(p => p.status === 'active' && p.tid && p.tid !== u && p.age <= 30 && p.attrs).map(p => ({ p, gap: G.Scouting.obsOvr(world, u, p) - G.FA.consensusOvr(world, p) })).filter(x => x.gap >= 3 && fresh(x)).sort((a, b) => b.gap - a.gap).slice(0, 3);
      seen.ids.push(...cands.map(x => x.p.id));
      if (cands.length) { G.Mail.send(world, { cat: 'staff', from: { name: pro.name, role: `프로 스카우트 · ${SPECS[pro.spec]}` }, subject: `저평가 선수 보고서 — ${cands.map(x => x.p.name).join(', ')}`, body: [`리그가 보는 것보다 우리 평가가 높은 선수들입니다: ${cands.map(x => `${x.p.name}(${world.teams[x.p.tid].abbr}, 우리 관측이 리그 평균보다 +${x.gap.toFixed(1)})`).join(', ')}.`, biasKnown(world, pro) ? `참고: 제 보고서는 '${BIAS[pro.bias]}' 성향이 있다는 평을 듣습니다.` : '트레이드 시장에서 검토해 볼 만합니다.'] }); return 'pro'; }
    }
    const pros = (world.prospects || []).map(id => world.players[id]).filter(p => p && p.status === 'prospect');
    const amateur = sc.filter(s => s.assign !== 'pro').sort((a, b) => b.skill - a.skill)[0];
    if (amateur && pros.length) {
      const cov = pros.filter(p => regionOf(p) === amateur.assign).map(p => ({ p, gap: G.Scouting.obsPotential(world, u, p).est - publicScore(world, p) })).filter(fresh).sort((a, b) => b.gap - a.gap).slice(0, 2);
      seen.ids.push(...cov.map(x => x.p.id));
      if (cov.length) { G.Mail.send(world, { cat: 'staff', from: { name: amateur.name, role: `${REGIONS[amateur.assign]} 스카우트` }, subject: `현장 보고서 — ${cov.map(x => x.p.name).join(', ')}`, body: [`${REGIONS[amateur.assign]}에서 눈여겨본 유망주: ${cov.map(x => `${x.p.name}(${x.p.pos}, ${x.p.origin || ''}, 예상 지명 ${projectedRange(world, x.p.id).lo}~${projectedRange(world, x.p.id).hi}순위)`).join(', ')}.`, '언론 순위보다 우리가 높게 봅니다. 시즌 뒤 워크아웃을 잡아 확인해 보시죠.'] }); return 'amateur'; }
    }
    return null;
  }

  // ---- combine (public): invitations, measurements, medical exams
  function combine(world) {
    const pros = (world.prospects || []).map(id => world.players[id]).filter(p => p && p.status === 'prospect');
    if (!pros.length || world.combineYear === world.season) return;
    world.combineYear = world.season;
    const cons = p => G.Scouting.trueOvr(p) * 0.5 + (p.hidden ? p.hidden.potential : 60) * 0.5 + G.hashNormal('combine-cons', p.id) * 4;
    const ranked = pros.slice().sort((a, b) => (a.publicRank || 999) - (b.publicRank || 999) || cons(b) - cons(a));
    ranked.forEach((p, i) => {
      const invited = i < 75;
      const skipDrills = invited && i < 6 && G.hash01('skipdrill', p.id) < 0.5; // top prospects often measure only
      const a = p.attrs, n = k => G.hashNormal('cmb', p.id, k);
      p.combine = { invited, skipDrills, rankAtInvite: i + 1 };
      if (invited) {
        const inch = v => v > 100 ? Math.round(v / 2.54) : v; // body data is stored in cm
        const htIn = inch(p.ht || 198);
        Object.assign(p.combine, { ht: htIn, ws: p.ws ? inch(p.ws) : Math.round(htIn + 3 + n('ws') * 2), wt: p.wt ? (p.wt < 150 ? Math.round(p.wt * 2.2046) : p.wt) : 210 });
        if (!skipDrills) Object.assign(p.combine, { vert: +(25 + a.vert * 0.14 + n('v') * 1.2).toFixed(1), lane: +(12.4 - a.lat * 0.016 + n('l') * 0.15).toFixed(2), sprint: +(3.5 - a.spd * 0.0045 + n('s') * 0.04).toFixed(2), shoot: Math.round(clamp(a.three * 0.9 + n('sh') * 6, 10, 99)) });
      }
    });
    // AI clubs work out prospects near their projected picks
    const stand = G.Season.standings(world).slice().reverse();
    stand.forEach((r, i) => {
      if (r.tid === world.userTid) return;
      const center = Math.min(ranked.length - 1, i);
      for (const p of ranked.slice(Math.max(0, center - 4), center + 5)) if (G.hash01('aiwork', r.tid, p.id) < 0.6) { p.workouts = p.workouts || []; if (!p.workouts.includes(r.tid)) p.workouts.push(r.tid); }
      for (const p of ranked.slice(Math.max(0, center - 3), center + 4)) if (G.hash01('aiint', r.tid, p.id) < 0.5) interviewRaw(world, r.tid, p);
    });
    ledger(world, 'combine', { invited: Math.min(75, ranked.length) });
    news(world, `[드래프트] ${world.season} 드래프트 컴바인 — ${Math.min(75, ranked.length)}명 초청, 측정·의료검사 결과 공개`, { tag: 'draft' });
  }
  function limits(world, tid) { const t = world.teams[tid]; return { workouts: 6 + (t.staff.scouting || 3) * 2, interviews: 8 + (t.staff.scouting || 3) }; }
  function used(world, tid) {
    let w = 0, i = 0;
    for (const id of world.prospects || []) { const p = world.players[id]; if (!p) continue; if (p.workouts && p.workouts.includes(tid)) w++; if (p.interviews && p.interviews[tid]) i++; }
    return { workouts: w, interviews: i };
  }
  const preDraft = world => world.phase === 'draft' || (world.phase === 'playoffs') || (world.phase === 'regular' && G.Season.regularSeasonOver && G.Season.regularSeasonOver(world));
  function ourFirstPick(world, tid) {
    const d = world.draft;
    if (d && d.year === world.season && d.order) { const s = d.order.slice(d.cursor).find(x => x.owner === tid); return s ? s.overall : 61; }
    const st = G.Season.standings(world).slice().reverse(); const i = st.findIndex(r => r.tid === tid);
    const own = Object.values(world.picks).some(k => k.year === world.season && k.round === 1 && k.owner === tid && !k.used);
    return own ? i + 1 : 31;
  }
  function workout(world, tid, pid) {
    const p = world.players[pid];
    if (!p || p.status !== 'prospect') return { ok: false, error: '드래프트 유망주가 아닙니다.' };
    if (!preDraft(world)) return { ok: false, error: '워크아웃은 정규시즌이 끝난 뒤 드래프트 전까지만 가능합니다.' };
    p.workouts = p.workouts || [];
    if (p.workouts.includes(tid)) return { ok: false, error: '이미 워크아웃했습니다.' };
    const L = limits(world, tid), U = used(world, tid);
    if (U.workouts >= L.workouts) return { ok: false, error: `워크아웃 한도(${L.workouts}명)를 다 썼습니다.` };
    const rank = (p.combine && p.combine.rankAtInvite) || 99, pick = ourFirstPick(world, tid);
    if (rank + 6 < pick && G.hash01('wo-refuse', p.id, tid, world.season) < 0.75) {
      ledger(world, 'workout-refused', { pid, tid });
      return { ok: false, refused: true, error: `${p.name} 측 에이전트가 워크아웃을 거절했습니다 — ${pick}순위까지 내려오지 않을 것으로 봅니다.` };
    }
    p.workouts.push(tid);
    const a = p.attrs, n = k => G.hashNormal('wo', p.id, tid, k) * 3;
    const note = { shooting: Math.round(clamp((a.three + a.mid + a.ft) / 3 + n('s'), 1, 99)), athletic: Math.round(clamp((a.spd + a.acc + a.vert) / 3 + n('a'), 1, 99)), motor: Math.round(clamp((a.hus + a.sta) / 2 + n('m'), 1, 99)) };
    p.workoutNotes = Object.assign({}, p.workoutNotes, { [tid]: note });
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'workout', text: `${p.name} 워크아웃 (슈팅 ${note.shooting} · 운동능력 ${note.athletic} · 활동량 ${note.motor})` });
    return { ok: true, note, text: `${p.name} 워크아웃: 슈팅 ${note.shooting} · 운동능력 ${note.athletic} · 활동량 ${note.motor} (관측치, ±3 내외)` };
  }
  function interviewRaw(world, tid, p) {
    const char = ensure(world, tid).filter(s => s.spec === 'character').reduce((m, s) => Math.max(m, s.skill), 0);
    const sd = 14 - char * 2;
    const pers = p.personality || {};
    const est = k => Math.round(clamp((pers[k] || 50) + G.hashNormal('iv', p.id, tid, k) * sd, 1, 99));
    const r = { work: est('work'), coachable: est('coachable'), ego: est('ego'), leadership: est('leadership'), sd };
    r.flag = r.work < 32 || r.coachable < 30 || r.ego > 85 ? (r.work < 32 ? '훈련 태도 우려' : r.coachable < 30 ? '코칭 수용성 우려' : '자존심 과다') : null;
    p.interviews = Object.assign({}, p.interviews, { [tid]: r });
    return r;
  }
  // v0.89: an interview is a noisy reading of character — players see it only as words plus how sure the read is
  const IV_WORDS = { work: ['성실함', '훈련 태도 의문'], coachable: ['지도를 잘 받아들임', '고집이 셈'], ego: ['자존심이 강함', '겸손함'], leadership: ['리더 기질', ''] };
  function ivWords(r) {
    if (!r) return null;
    const words = [];
    for (const k of ['work', 'coachable', 'ego', 'leadership']) { const v = r[k], [hi, lo] = IV_WORDS[k]; if (v >= 70 && hi) words.push(hi); else if (v <= 30 && lo) words.push(lo); }
    const conf = r.sd <= 7 ? '확신' : r.sd <= 11 ? '보통' : '불확실';
    return { words, flag: r.flag || null, conf, text: `${words.length ? words.join(' · ') : '두드러진 점 없음'}${r.flag ? ` — 우려: ${r.flag}` : ''} (판단 ${conf})` };
  }
  function interview(world, tid, pid) {
    const p = world.players[pid];
    if (!p || p.status !== 'prospect') return { ok: false, error: '드래프트 유망주가 아닙니다.' };
    if (!(preDraft(world) || (p.combine && p.combine.invited))) return { ok: false, error: '인터뷰는 컴바인 이후(정규시즌 종료 후) 가능합니다.' };
    if (p.interviews && p.interviews[tid]) return { ok: false, error: '이미 인터뷰했습니다.' };
    const L = limits(world, tid), U = used(world, tid);
    if (U.interviews >= L.interviews) return { ok: false, error: `인터뷰 한도(${L.interviews}명)를 다 썼습니다.` };
    const r = interviewRaw(world, tid, p);
    if (tid === world.userTid) world.decisions.push({ season: world.season, day: world.day, kind: 'interview', text: `${p.name} 인터뷰${r.flag ? ' — ' + r.flag : ''}` });
    return { ok: true, r, text: `${p.name} 인터뷰: ${ivWords(r).text}` };
  }
  // Character read lowers a club's board score for red flags (only what its own interview saw).
  function characterAdj(world, tid, p) {
    const r = p.interviews && p.interviews[tid]; if (!r) return 0;
    return (r.work - 55) / 25 + (r.coachable - 55) / 40 - Math.max(0, r.ego - 75) / 15;
  }

  // ---- mock draft (media consensus): public view with the league's average noise; teams by projected order
  function publicScore(world, p) {
    const s = 4.5 * (p.combine && p.combine.invited ? 0.85 : 1);
    const o = G.Scouting.trueOvr(p) + G.hashNormal('mock-o', p.id, world.season) * s;
    const pot = (p.hidden ? Math.max(G.Scouting.trueOvr(p), p.hidden.potential) : 60) + G.hashNormal('mock-p', p.id, world.season) * s * 1.4;
    return o * 0.45 + pot * 0.55 - Math.max(0, p.age - 20) * 0.8 - (p.publicRank ? Math.min(6, (p.publicRank - 1) * 0.06) : 0);
  }
  function mock(world) {
    const pros = (world.prospects || []).map(id => world.players[id]).filter(p => p && p.status === 'prospect');
    const ranked = pros.map(p => ({ p, s: publicScore(world, p) })).sort((a, b) => b.s - a.s);
    let order;
    const d = world.draft;
    if (d && d.year === world.season && d.order) order = d.order.slice(d.cursor).filter(x => x.round === 1).map(x => ({ overall: x.overall, tid: x.owner }));
    else { const st = G.Season.standings(world).slice().reverse(); order = st.map((r, i) => ({ overall: i + 1, tid: r.tid })).slice(0, 30); }
    return order.slice(0, 30).map((o, i) => ({ ...o, pid: ranked[i] ? ranked[i].p.id : null, range: ranked[i] ? `${Math.max(1, i + 1 - 4)}~${i + 5}` : '' }));
  }
  function projectedRange(world, pid) {
    const pros = (world.prospects || []).map(id => world.players[id]).filter(p => p && p.status === 'prospect');
    const p = world.players[pid]; const s = publicScore(world, p);
    const i = pros.filter(q => publicScore(world, q) > s).length;
    return { lo: Math.max(1, i + 1 - 4), hi: i + 5, mid: i + 1 };
  }

  // ---- scout market: pool, hiring, poaching (offseason)
  function pool(world) { return (world.scoutPool = world.scoutPool || []); }
  function offseason(world) {
    const pl = pool(world);
    if (world.scoutPoolSeason === world.season) return;
    world.scoutPoolSeason = world.season;
    // the market refreshes: 6 new candidates, AI clubs hire the best two available
    while (pl.length > 4) pl.shift();
    for (let i = 0; i < 6; i++) pl.push(mkScout(world, `pool-${world.season}-${i}`, null, 2.3));
    for (let k = 0; k < 2 && pl.length; k++) {
      const best = pl.slice().sort((a, b) => b.skill - a.skill)[0];
      const tids = Object.keys(world.teams).filter(t => t !== world.userTid);
      const to = tids[Math.floor(G.hash01('pool-hire', world.season, k) * tids.length)];
      const sc = ensure(world, to), worst = sc.slice().sort((a, b) => a.skill - b.skill)[0];
      if (worst && worst.skill < best.skill) { sc.splice(sc.indexOf(worst), 1, { ...best, tid: to, since: world.season }); pl.splice(pl.indexOf(best), 1); }
    }
    // poaching: an AI club calls about our best scout
    const ours = ensure(world, world.userTid).slice().sort((a, b) => b.skill - a.skill)[0];
    if (ours && ours.skill >= 4 && G.hash01('poach', world.season, ours.id) < 0.35 && G.Mail) {
      const tids = Object.keys(world.teams).filter(t => t !== world.userTid);
      const by = tids[Math.floor(G.hash01('poach-by', world.season) * tids.length)];
      G.Mail.send(world, { cat: 'staff', from: { name: ours.name, role: `스카우트 · ${REGIONS[ours.region]}` }, subject: `${world.teams[by].name}에서 영입 제안을 받았습니다`, replyKind: 'scout-poach', data: { sid: ours.id, by }, expires: { season: world.season, phase: 'freeagency' }, defaultKey: 'B',
        body: [`${world.teams[by].name}가 수석 스카우트 자리를 제안했습니다. 지금 연봉은 ${G.util.fmtM(ours.salary)}입니다.`, '구단에 남고 싶지만, 대우가 달라져야 할 것 같습니다.'],
        replies: [{ key: 'A', label: `연봉 40% 인상으로 붙잡는다 (${G.util.fmtM(Math.round(ours.salary * 1.4))})`, effect: '스카우트 잔류, 스태프 비용 증가' }, { key: 'B', label: '좋은 기회다, 보내준다', effect: '스카우트 이적, 풀에서 대체 인력 자동 채용' }] });
    }
  }
  function poachReply(world, m, key) {
    const t = world.teams[world.userTid], sc = ensure(world, world.userTid), s = sc.find(x => x.id === m.data.sid);
    if (!s) return '이미 정리된 건입니다.';
    if (key === 'A') { s.salary = Math.round(s.salary * 1.4); s.loyal = world.season; return `${s.name}: "감사합니다. 남겠습니다." — 연봉 ${G.util.fmtM(s.salary)}`; }
    sc.splice(sc.indexOf(s), 1);
    const to = world.teams[m.data.by]; if (to) { const os = ensure(world, m.data.by); os.sort((a, b) => a.skill - b.skill); os[0] = { ...s, tid: m.data.by, since: world.season }; }
    ledger(world, 'scout-poached', { sid: s.id, to: m.data.by });
    ensure(world, world.userTid);
    return `${s.name}가 ${to ? to.abbr : '타 구단'}로 떠났습니다. 빈자리는 신규 스카우트로 채웠습니다(스태프 화면에서 교체 가능).`;
  }
  function hire(world, poolId, replaceId) {
    const pl = pool(world), cand = pl.find(x => x.id === poolId), sc = ensure(world, world.userTid);
    if (!cand) return { ok: false, error: '후보가 없습니다.' };
    const out = sc.find(x => x.id === replaceId); if (!out) return { ok: false, error: '교체할 스카우트를 고르세요.' };
    sc.splice(sc.indexOf(out), 1, { ...cand, tid: world.userTid, since: world.season, assign: cand.region });
    pl.splice(pl.indexOf(cand), 1); pl.push({ ...out, tid: null });
    world.decisions.push({ season: world.season, day: world.day, kind: 'staff', text: `스카우트 교체: ${out.name} → ${cand.name}` });
    return { ok: true };
  }
  function assign(world, sid, region) {
    const s = ensure(world, world.userTid).find(x => x.id === sid);
    if (!s || !REGIONS[region]) return { ok: false };
    s.assign = region; return { ok: true };
  }
  function salaries(world, tid) { return ensure(world, tid).reduce((a, s) => a + s.salary, 0); }
  // What the club has learned about a scout's taste: visible after two drafts with him.
  function biasKnown(world, s) { return world.season - s.since >= 2; }

  // ---- individual scout opinions (v0.34). Centred on the club's consensus view (which already holds the covering scout's
  // taste); each scout adds his own taste and his own read. Better and on-region scouts stray less. No extra truth leaks:
  // the deviation is noise + bias, so two scouts disagreeing tells you about uncertainty, not the answer.
  const GRADES = [[88, '올스타 잠재력'], [80, '주전급'], [73, '로테이션'], [67, '벤치 자원'], [0, '프로 적응 미지수']]; // league scale: top-10 ≈ 88, 30th ≈ 83, 150th ≈ 72
  function gradeOf(v) { return GRADES.find(g => v >= g[0])[1]; }
  function opinions(world, tid, p) {
    if (!p || !p.attrs) return [];
    const base = G.Scouting.obsPotential(world, tid, p), baseO = G.Scouting.obsOvr(world, tid, p), teamB = biasOf(world, tid, p), r = regionOf(p);
    const ep = world.season;
    return ensure(world, tid).map(sc => {
      const here = sc.assign === r, b = scoutBias(sc, p);
      const spread = (6 - sc.skill) * 0.85 * (here ? 0.75 : 1.35);
      const pot = clamp(Math.round(base.est - teamB.pot + b.pot + G.hashNormal('sop', sc.id, p.id, ep) * spread), 30, 99);
      const ovr = clamp(Math.round(baseO - teamB.ovr + b.ovr + G.hashNormal('soo', sc.id, p.id, ep) * spread * 0.6), 25, 99);
      // a specialty line: the scout's read of his own area (noisy observation of the true attributes)
      let note = '';
      const keys = SPEC_ATTRS[sc.spec] || [];
      if (keys.length) {
        const v = keys.reduce((a, k) => a + p.attrs[k], 0) / keys.length + G.hashNormal('son', sc.id, p.id, ep) * spread * 1.4;
        const L = { shooting: ['슈팅 폼이 완성형', '슈팅은 평균 수준', '슈팅은 큰 공사가 필요'], athletic: ['운동능력은 리그 상위권', '운동능력은 평범', '운동능력이 NBA 기준에 못 미침'], defense: ['수비 본능이 좋음', '수비는 배우는 중', '수비에서 공략당할 것'], iq: ['코트 비전이 뛰어남', '판단력은 보통', '판단이 늦음'] }[sc.spec];
        note = v >= 62 ? L[0] : v >= 48 ? L[1] : L[2];
      } else {
        const iv = p.interviews && p.interviews[tid];
        note = iv ? (iv.flag ? `인터뷰에서 우려: ${iv.flag}` : `인터뷰: ${ivWords(iv).words.join(' · ') || '두드러진 점 없음'}`) : '인터뷰 전이라 성격 판단 유보';
      }
      const conf = spread <= 2.2 ? '확신' : spread <= 3.6 ? '보통' : '불확실';
      return { id: sc.id, name: sc.name, region: sc.assign, here, spec: sc.spec, skill: sc.skill, pot, ovr, grade: gradeOf(pot), conf, note, biasKnown: biasKnown(world, sc), bias: sc.bias };
    });
  }

  G.Scouts = { ivWords, IV_WORDS, opinions, gradeOf, scoutBias, proScout, proSigmaMult, proBias, reports, REGIONS, SPECS, SPEC_ATTRS, BIAS, regionOf, ensure, coverage, specFactor, sigmaMult, biasOf, combine, limits, used, workout, interview, interviewRaw, characterAdj, mock, projectedRange, publicScore, pool, offseason, poachReply, hire, assign, salaries, biasKnown, ourFirstPick };
})(globalThis.NBAGM = globalThis.NBAGM || {});
