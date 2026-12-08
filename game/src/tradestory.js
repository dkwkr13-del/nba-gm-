// Trade stories (v0.76): what happens after one of our trades. Analysts grade it on the day (league market prices, not
// our scouts), the players who arrive and leave say something in character, the first meeting with the old club and any
// big night against it make the news, an arriving player on an expiring deal asks about an extension, and the grade is
// revisited 30 days later and at each season's end (up to three) from what the players actually produced since.
// Text is chosen by stable hashes (no RNG draws). The only state changes are the GM's own answers (fan mood, player
// mood, agent relation) and small fan-mood effects of saying goodbye to a long-time player; the match engine is untouched.
(function (G) {
  'use strict';
  const { clamp, news, ledger } = G.util;
  const hh = (...k) => G.hash01('tstory', ...k);
  const pick = (arr, ...k) => arr[Math.floor(hh(...k) * arr.length)];
  const box = w => (w.tradeStories = w.tradeStories || []);
  // design values
  const GRADES = [[0.25, 'A'], [0.12, 'A−'], [0.04, 'B+'], [-0.04, 'B'], [-0.12, 'B−'], [-0.25, 'C'], [-0.45, 'D'], [-Infinity, 'F']];
  const REVIEW_DAYS = 30, EXT_DAYS = 21, EXT_OVR = 72, BIG_NIGHT = 8, TENURE = 3, MAX_REVIEWS = 3, KEEP_SEASONS = 4;
  const grade = rel => GRADES.find(([x]) => rel >= x)[1];
  const nm = (w, id) => (w.players[id] || {}).name || '?';
  const abbr = (w, t) => (w.teams[t] || {}).abbr || t;
  const ovr = p => G.Players.ovrOf(p.attrs);

  // league view of an asset: the clearing price among clubs that would buy (players) / our pick model (picks)
  function analystValue(w, id) {
    if (id.startsWith('P')) { const p = w.players[id]; return p ? G.Trade.marketValue(w, p) : 0; }
    const k = w.picks[id]; return k ? G.Value.pickValue(w, w.userTid, k) : 0;
  }
  function tenure(w, p, tid) { return new Set((p.stats || []).filter(r => r.tid === tid && !r.playoffs && r.gp > 0).map(r => r.season)).size; }
  function seasonAvg(p, season) { const r = (p.stats || []).filter(x => x.season === season && !x.playoffs); const gp = r.reduce((a, x) => a + x.gp, 0); return gp ? r.reduce((a, x) => a + x.pts, 0) / gp : 0; }
  // production since the trade: a box-score game score summed over games for the club that got him (v0.76 design formula)
  const gscore = s => s.pts + 0.4 * s.fgm - 0.7 * s.fga - 0.4 * (s.fta - s.ftm) + 0.7 * s.orb + 0.3 * s.drb + s.stl + 0.7 * s.ast + 0.7 * s.blk - 0.4 * s.pf - s.tov;
  function production(w, st, pid, tid) {
    const p = w.players[pid]; if (!p) return { gp: 0, gs: 0 };
    const rows = (p.stats || []).filter(r => r.tid === tid && !r.playoffs && r.season >= st.season && r.season < st.season + KEEP_SEASONS);
    // the trade season row of the club that got him only holds games after the trade
    return rows.reduce((a, r) => ({ gp: a.gp + r.gp, gs: a.gs + gscore(r) }), { gp: 0, gs: 0 });
  }

  const ARRIVE = {
    happy: ['"이 팀에서 뛰고 싶었습니다. 바로 보여 드리겠습니다."', '"우승을 노리는 팀이라 기대가 큽니다."', '"새 출발입니다. 동료들과 빨리 손발을 맞추겠습니다."'],
    shock: ['"솔직히 놀랐습니다. 하지만 프로니까 받아들입니다."', '"전화를 받고 한동안 아무 말도 못 했습니다."', '"정든 도시를 떠나는 건 쉽지 않네요."'],
    chip: ['"저를 보낸 팀이 틀렸다는 걸 증명하겠습니다."', '"이번 트레이드는 동기부여가 됩니다."'],
  };
  const LEAVE = {
    long: ['"이 도시와 팬들은 제 인생의 일부였습니다. 고맙습니다."', '"여기서 보낸 시간은 잊지 못할 겁니다."', '"떠나지만 늘 이 팀을 응원하겠습니다."'],
    bitter: ['"구단의 결정은 존중하지만 아쉬움이 큽니다."', '"미리 얘기라도 해 줬으면 좋았을 텐데요."'],
    plain: ['"새 팀에서 최선을 다하겠습니다."', '"비즈니스니까요. 이제 앞만 보겠습니다."'],
  };
  const FAREWELL_POSTS = ['고마웠다, 우리 레전드', '유니폼 영구결번까진 아니어도… 진짜 고마웠다', '이 선수 떠나는 날이 올 줄은 몰랐다', '친정 방문 때 기립박수 쳐 주자'];

  function onTrade(w, t) {
    const u = w.userTid; if (!t.teams.includes(u)) return null;
    const got = Object.keys(t.dest).filter(id => t.dest[id] === u && id.startsWith('P'));
    const sent = (t.assets[u].players || []).slice();
    const gotAll = Object.keys(t.dest).filter(id => t.dest[id] === u), sentAll = sent.concat(t.assets[u].picks || [], t.assets[u].swaps || []);
    const inV = gotAll.filter(id => !id.startsWith('SW')).reduce((a, id) => a + analystValue(w, id), 0), outV = sentAll.filter(id => !id.startsWith('SW')).reduce((a, id) => a + analystValue(w, id), 0);
    const rel = (inV - outV) / Math.max(0.15, inV, outV);
    const st = { id: `TS${w.season}-${box(w).length + 1}`, trade: t.id, season: w.season, day: w.day, phase: w.phase, partners: t.teams.filter(x => x !== u),
      got, sent, picksGot: gotAll.filter(id => !id.startsWith('P')), picksSent: sentAll.filter(id => !id.startsWith('P')),
      from: Object.fromEntries(got.map(id => [id, (t.assets && Object.keys(t.assets).find(tm => t.assets[tm].players.includes(id))) || null])),
      to: Object.fromEntries(sent.map(id => [id, t.dest[id]])),
      initRel: rel, initGrade: grade(rel), grade: grade(rel), reviews: [], meetings: [], events: [], ext: {} };
    box(w).push(st);
    const P = G.Press;
    // analysts
    const gradeLine = st.initGrade.startsWith('A') ? '시장 가치로 보면 확실히 남는 장사다.' : st.initGrade.startsWith('B') ? '양쪽 모두 납득할 만한 거래다.' : '시장 가치만 보면 내준 것이 더 크다.';
    if (P) P.article(w, { headline: `[트레이드 성적표] ${abbr(w, u)} ${st.initGrade} — ${got.length ? got.map(id => nm(w, id)).join('·') + ' 영입' : '자산 정리'}`, tone: rel >= 0.04 ? 'pos' : rel <= -0.12 ? 'neg' : 'neu',
      body: [`리그 전문가 평가(각 구단이 실제로 낼 가격 기준) ${st.initGrade}. ${gradeLine}`, `받은 것: ${gotAll.map(id => G.Trade.assetName(w, id)).join(', ') || '없음'} · 보낸 것: ${sentAll.map(id => G.Trade.assetName(w, id)).join(', ') || '없음'}.`, '전문가 평가는 출발점일 뿐, 성적표는 코트에서 다시 매겨진다. 30일 뒤와 시즌이 끝날 때 다시 평가한다.'] });
    // arrivals: the two best say something in character
    for (const id of got.slice().sort((a, b) => ovr(w.players[b]) - ovr(w.players[a])).slice(0, 2)) {
      const p = w.players[id], pe = p.personality || {}, old = st.from[id], ten = old ? tenure(w, p, old) : 0;
      const kind = ten >= TENURE || pe.loyalty >= 70 ? 'shock' : pe.ego >= 70 && pe.work >= 50 ? 'chip' : 'happy';
      const q = pick(ARRIVE[kind], st.id, id);
      st.events.push({ season: w.season, day: w.day, kind: 'arrive', pid: id, text: `${p.name} 합류 소감: ${q}` });
      if (P) P.article(w, { headline: `${p.name}, ${abbr(w, u)} 합류 "${q.replace(/^"|"$/g, '').split('.')[0]}"`, tone: kind === 'happy' ? 'pos' : 'neu', body: [`${p.name}이(가) ${abbr(w, old)}을(를) 떠나 ${abbr(w, u)}에 합류했다${ten ? ` (${abbr(w, old)}에서 ${ten}시즌)` : ''}.`, `${p.name}: ${q}`] });
    }
    // departures: long-time players say goodbye; the fans feel it
    let goodbyes = 0;
    for (const id of sent) {
      const p = w.players[id]; if (!p) continue;
      const ten = tenure(w, p, u), pe = p.personality || {};
      if (ten < TENURE && ovr(p) < 75) continue;
      const kind = ten >= TENURE ? (pe.loyalty >= 60 && (p.morale == null || p.morale < 55) ? 'bitter' : 'long') : 'plain';
      const q = pick(LEAVE[kind], st.id, id, 'l');
      st.events.push({ season: w.season, day: w.day, kind: 'leave', pid: id, text: `${p.name} 작별 인사: ${q}` });
      if (P) P.article(w, { headline: ten >= TENURE ? `${ten}시즌을 함께한 ${p.name}, ${abbr(w, u)}와 작별` : `${p.name}, ${abbr(w, st.to[id])}로 떠나며`, tone: kind === 'bitter' ? 'neg' : 'neu', body: [`${p.name}: ${q}`, ten >= TENURE ? '팬들은 구단 SNS에 감사 인사를 남기고 있다.' : '새 팀에서의 활약이 관심이다.'] });
      if (ten >= TENURE) { goodbyes++; if (P) { const B = P.box(w); for (let i = 0; i < 2; i++) B.posts.push({ id: `FP${w.season}-${B.posts.length}-tb${i}`, season: w.season, day: w.day, phase: w.phase, handle: `코트${['지킴이', '일기', '덕후'][Math.floor(hh(st.id, id, i, 'h') * 3)]}${Math.floor(hh(st.id, id, i, 'n') * 99)}`, text: pick(FAREWELL_POSTS, st.id, id, i), likes: 150 + Math.floor(hh(st.id, id, i) * 450), kind: 'trade' }); } }
    }
    if (goodbyes && P) P.apply(w, { fan: -2 * Math.min(2, goodbyes) }); // design value: losing a fan favourite stings a little
    ledger(w, 'trade-story', { id: st.id, trade: t.id, grade: st.initGrade, rel: +rel.toFixed(3) });
    return st;
  }

  // ---- after every game: old clubs meeting
  function afterGame(w, g, playoffs) {
    const S = box(w); if (!S.length) return;
    const recent = S.filter(st => st.season >= w.season - 1);
    if (!recent.length) return;
    const line = new Map(); g.box.forEach((b, i) => b.forEach(x => line.set(x.pid, { ...x, tid: i === 0 ? g.home : g.away, opp: i === 0 ? g.away : g.home, won: i === 0 ? g.hs > g.as : g.as > g.hs })));
    for (const st of recent) {
      for (const pid of st.got.concat(st.sent)) {
        const x = line.get(pid); if (!x || x.min <= 0) continue;
        const old = st.got.includes(pid) ? st.from[pid] : w.userTid;
        if (x.opp !== old) continue;
        const p = w.players[pid], first = !st.meetings.some(m => m.pid === pid);
        const avg = seasonAvg(p, w.season), big = x.pts >= Math.max(20, avg + BIG_NIGHT);
        const m = { season: w.season, day: w.day, pid, vs: old, pts: x.pts, reb: x.orb + x.drb, ast: x.ast, won: x.won, playoffs: !!playoffs, first, big };
        st.meetings.push(m); if (st.meetings.length > 40) st.meetings.shift();
        const ours = st.got.includes(pid); // he plays for us against his old club
        if (first || big) {
          const head = first ? (ours ? `${p.name}, 친정 ${abbr(w, old)} 첫 상대 — ${x.pts}점` : `${p.name}, 친정 ${abbr(w, old)} 첫 방문 — ${x.pts}점`) : (ours ? `${p.name}, 친정 ${abbr(w, old)}에 비수 ${x.pts}점` : `${p.name}, 친정에 복수 ${x.pts}점 — ${abbr(w, w.userTid)} 울렸다`);
          const tone = ours ? (x.won ? 'pos' : 'neu') : (x.won ? 'neg' : 'neu');
          st.events.push({ season: w.season, day: w.day, kind: big ? 'revenge' : 'reunion', pid, text: `${head} (${x.won ? '승' : '패'})` });
          if (G.Press) G.Press.article(w, { headline: head, tone, body: [`${x.pts}점 ${x.orb + x.drb}리바운드 ${x.ast}어시스트, 팀은 ${x.won ? '이겼다' : '졌다'}.`, first && !ours ? '경기 전 전광판에 헌정 영상이 나왔고 관중은 기립박수를 보냈다.' : big ? `시즌 평균 ${avg.toFixed(1)}점을 크게 넘는 활약이다.` : '트레이드 뒤 첫 맞대결이었다.'] });
          if (big || (first && ours)) news(w, head, { teams: [w.userTid, old], tag: 'trade-story' });
        }
      }
    }
  }

  // ---- scheduled: 30-day review, extension ask, season-end reviews
  function review(w, st, label) {
    const u = w.userTid;
    const pg = st.got.map(id => ({ id, ...production(w, st, id, u) })), ps = st.sent.map(id => ({ id, ...production(w, st, id, st.to[id]) }));
    const sg = pg.reduce((a, x) => a + x.gs, 0), ss = ps.reduce((a, x) => a + x.gs, 0);
    const games = Math.max(1, ...pg.map(x => x.gp), ...ps.map(x => x.gp));
    // on-court margin per game since the trade, scaled into the grade's units (design value: 8 game-score a night ≈ one grade step band)
    const court = (sg - ss) / games / 40;
    const weight = Math.min(0.75, games / 82); // the more games, the more the court counts
    const rel = (1 - weight) * st.initRel + weight * clamp(court, -0.6, 0.6);
    const g0 = st.grade; st.grade = grade(rel);
    const r = { season: w.season, day: w.day, label, games, gotGs: +sg.toFixed(1), sentGs: +ss.toFixed(1), rel: +rel.toFixed(3), grade: st.grade };
    st.reviews.push(r);
    const best = pg.concat(ps).filter(x => x.gp).sort((a, b) => b.gs / b.gp - a.gs / a.gp)[0];
    const moved = st.grade === g0 ? `${st.grade} 유지` : `${g0} → ${st.grade}`;
    if (G.Press) G.Press.article(w, { headline: `[트레이드 재평가 · ${label}] ${abbr(w, u)}의 ${st.got.map(id => nm(w, id)).join('·') || '거래'} 영입 — ${moved}`, tone: rel > st.initRel + 0.03 ? 'pos' : rel < st.initRel - 0.03 ? 'neg' : 'neu',
      body: [`트레이드 뒤 ${games}경기 기준. 받은 선수 경기 기여 합계 ${sg.toFixed(0)}, 보낸 선수 ${ss.toFixed(0)} (득점·리바운드·어시스트·수비·실책을 합친 게임 스코어).`, best ? `가장 돋보인 선수: ${nm(w, best.id)} (경기당 ${(best.gs / best.gp).toFixed(1)})` : '아직 뛴 경기가 거의 없다.', `처음 평가 ${st.initGrade}, 지금 ${st.grade}.`] });
    if (G.Mail && st.grade !== g0) G.Mail.send(w, { cat: 'media', from: { name: '홍보팀', role: '커뮤니케이션' }, subject: `트레이드 재평가: ${moved}`, body: [`${st.got.map(id => nm(w, id)).join('·') || '거래'} 영입 트레이드가 ${label} 재평가에서 ${moved}.`, `받은 선수 기여 ${sg.toFixed(0)} · 보낸 선수 ${ss.toFixed(0)} (${games}경기).`] });
    ledger(w, 'trade-review', { id: st.id, label, grade: st.grade });
    return r;
  }
  function daily(w) {
    if (w.phase !== 'regular') return;
    for (const st of box(w)) {
      if (st.season === w.season && !st.reviews.some(r => r.label === '30일') && w.day >= (st.phase === 'regular' ? st.day : 0) + REVIEW_DAYS) review(w, st, '30일');
      // extension ask: an arriving regular on an expiring deal (once per player)
      if (st.season === w.season && w.day >= (st.phase === 'regular' ? st.day : 0) + EXT_DAYS) for (const id of st.got) {
        if (st.ext[id]) continue;
        const p = w.players[id]; st.ext[id] = 'checked';
        if (!p || p.tid !== w.userTid || !p.contract || p.contract.end !== w.season || p.contract.type === 'twoway' || ovr(p) < EXT_OVR) continue;
        st.ext[id] = 'asked';
        if (G.People) G.People.addScene(w, { kind: 'trade-ext', story: st.id, pid: id, title: `${p.name} 측, 연장 계약 문의`,
          lines: [`에이전트: "${p.name}은(는) 이 팀에 온 걸 기뻐하고 있습니다. 시즌 뒤 FA가 되기 전에 미래를 이야기하고 싶어 합니다."`, `${p.name}: ${pick(['"여기서 오래 뛰고 싶습니다."', '"팀이 저를 어떻게 보는지 알고 싶어요."', '"조건만 맞으면 남겠습니다."'], st.id, id, 'x')}`, '연장은 계약 화면에서 직접 제시합니다. 지금 답에 따라 선수의 기분과 에이전트 관계가 달라집니다.'],
          options: [
            { key: 'A', label: '연장 협상을 시작하겠다', effect: '기분 +6 · 에이전트 관계 +1 · 계약 화면으로 (제시는 직접)' },
            { key: 'B', label: '시즌 뒤에 이야기하자', effect: '기분 −2 · FA 때 우선 협상 의사 전달' },
            { key: 'C', label: '지금은 계획이 없다', effect: '기분 −8 · 에이전트 관계 −1 · FA 시장에서 떠날 가능성 큼' }] });
      }
    }
  }
  function sceneChoice(w, sc, key) {
    const p = w.players[sc.pid], st = box(w).find(x => x.id === sc.story); if (!p) return '선수가 팀에 없습니다.';
    const m = p.mood || (p.mood = { role: 0, win: 0, promise: 0, contract: 0, history: [] }), t = w.teams[w.userTid], ak = 'agent:' + p.id;
    if (key === 'A') { m.contract = clamp((m.contract || 0) + 6, -20, 20); t.relations[ak] = (t.relations[ak] || 0) + 1; }
    else if (key === 'B') m.contract = clamp((m.contract || 0) - 2, -20, 20);
    else { m.contract = clamp((m.contract || 0) - 8, -20, 20); t.relations[ak] = (t.relations[ak] || 0) - 1; }
    if (st) { st.ext[p.id] = key; st.events.push({ season: w.season, day: w.day, kind: 'ext', pid: p.id, text: `${p.name} 연장 문의 → ${{ A: '협상 시작', B: '시즌 뒤로', C: '계획 없음' }[key]}` }); }
    return key === 'A' ? `${p.name} 측에 연장 협상 의사를 전했습니다. 계약 화면에서 조건을 제시하세요.` : key === 'B' ? '시즌 뒤에 이야기하기로 했습니다.' : `${p.name} 측이 실망했습니다.`;
  }
  // season end: yearly review for up to three seasons, then the story closes
  function seasonEnd(w) {
    for (const st of box(w)) {
      const n = st.reviews.filter(r => r.label.endsWith('시즌 결산')).length;
      if (n < MAX_REVIEWS && w.season >= st.season) review(w, st, `${n + 1}시즌 결산`);
    }
    if (G.Press && G.Press.checkPledges) G.Press.checkPledges(w, 'trade-review'); // v0.77: "I'll prove it on the court"
    w.tradeStories = box(w).filter(st => st.season >= w.season - KEEP_SEASONS);
  }
  G.TradeStory = { onTrade, afterGame, daily, review, sceneChoice, seasonEnd, grade, GRADES, box };
})(globalThis.NBAGM = globalThis.NBAGM || {});
