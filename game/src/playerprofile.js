// Player profile view model (v0.85). One read-only structure for every screen that shows "who is this player": identity
// facts with their source, play style, character (as words), career summary and a dated career timeline. It stores
// nothing in the save — it is derived from fields the engine already keeps — so old saves need no migration.
//
// Every fact carries a source so the screen can say how we know it:
//   real  실제 자료  — from the real-world data the league was seeded with (Basketball-Reference ids, real careers)
//   game  게임 기록  — what has happened in this save (trades, signings, awards won here)
//   obs   관측 추정  — our scouts' observed view (play style from observed ratings, never the true ones)
//   staff 구단 평가  — what our own staff know about our own players (character in words)
//   press 공개 보도  — what anyone can read in the papers (public trade request, reported discontent)
// Information boundary: no hidden number is returned. Character is given only as words, only for our own players
// (others: only what was reported publicly). Play style uses observed attributes for the viewing team.
(function (G) {
  'use strict';
  const SRC = { real: '실제 자료', game: '게임 기록', obs: '관측 추정', staff: '구단 평가', press: '공개 보도' };
  const AWARD_ORDER = ['MVP', '파이널 MVP', '올해의 수비수', '신인왕', '식스맨', '기량발전상', 'All-NBA 1st', 'All-NBA 2nd', 'All-NBA 3rd', '올스타'];
  // trait words: [personality key, high word, low word] — shown only when the trait is clearly high (≥ 70) or low (≤ 30)
  const TRAITS = [['work', '훈련 벌레', '훈련에 소홀'], ['leadership', '라커룸 리더', ''], ['ego', '자존심이 강함', '팀 우선'], ['loyalty', '의리파', '이적에 열려 있음'],
    ['winning', '승리 지상주의', ''], ['money', '연봉을 중시', '돈보다 역할'], ['coachable', '지도를 잘 받아들임', '고집이 셈'], ['family', '가족·연고 중시', '']];
  const HI = 70, LO = 30; // design values
  const MS_KO = { pts: '득점', reb: '리바운드', ast: '어시스트', gp: '출전' };
  const unit = k => k === 'gp' ? '경기' : '';

  const real = p => !!(p.bbr || p.preCareer === 'real' || p.source === 'real-stats');
  // career phase from age (a description, not a rating)
  function phase(p) {
    const a = p.age;
    return a <= 22 ? '유망주' : a <= 25 ? '성장기' : a <= 30 ? '전성기' : a <= 33 ? '베테랑' : '황혼기';
  }
  function observedStyle(w, viewer, p) {
    if (!p.attrs) return '—';
    const o = G.Scouting.obsAttrs(w, viewer, p); if (!o) return '—';
    const a = {}; for (const k of Object.keys(p.attrs)) a[k] = o[k] ? o[k].v : p.attrs[k];
    // debug mode never reaches here with truth: the observed view is the only input
    return G.Players.archetype(a, p.pos);
  }
  function traits(w, viewer, p) {
    const out = [];
    if (p.tid && p.tid === viewer && p.personality) {
      for (const [k, hi, lo] of TRAITS) { const v = p.personality[k]; if (v == null) continue; if (v >= HI && hi) out.push({ label: hi, tone: k === 'ego' || k === 'money' ? 'warn' : 'good', src: 'staff' }); else if (v <= LO && lo) out.push({ label: lo, tone: k === 'work' || k === 'coachable' ? 'bad' : '', src: 'staff' }); }
    }
    // v0.88 draft prospects: our own pre-draft interview is a noisy reading of character — words only, marked as observed
    const iv = p.status === 'prospect' && p.interviews && p.interviews[viewer];
    if (iv) {
      for (const [k, hi, lo] of TRAITS) { const v = iv[k]; if (v == null) continue; if (v >= HI && hi) out.push({ label: hi, tone: k === 'ego' ? 'warn' : 'good', src: 'obs' }); else if (v <= LO && lo) out.push({ label: lo, tone: k === 'work' || k === 'coachable' ? 'bad' : '', src: 'obs' }); }
      if (iv.flag) out.push({ label: iv.flag, tone: 'bad', src: 'obs' });
    }
    if (p.tradeRequest && p.tradeRequest.public) out.push({ label: '트레이드 요청(공개)', tone: 'bad', src: 'press' });
    if (p.flags && p.flags.discontent === w.season) out.push({ label: '출전 시간 불만 보도', tone: 'warn', src: 'press' });
    return out;
  }
  function career(w, p) {
    const reg = (p.stats || []).filter(s => !s.playoffs);
    const seasons = [...new Set(reg.map(s => s.season))].length;
    const teams = []; for (const s of (p.stats || []).slice().sort((a, b) => a.season - b.season)) if (s.tid && teams[teams.length - 1] !== s.tid) teams.push(s.tid);
    const count = {}; for (const a of (p.awards || [])) count[a.award] = (count[a.award] || 0) + 1;
    const awards = Object.entries(count).sort((a, b) => (AWARD_ORDER.indexOf(a[0]) + 1 || 99) - (AWARD_ORDER.indexOf(b[0]) + 1 || 99)).map(([award, n]) => ({ award, n }));
    const ms = (p.milestones || []).map(k => { const m = /^([a-z]+)(\d+)$/.exec(k); return m ? `통산 ${MS_KO[m[1]] || m[1]} ${Number(m[2]).toLocaleString()}${unit(m[1])}` : k; });
    return { seasons, teams, rings: (p.rings || []).length, allStars: (p.allStars || []).length, awards, milestones: ms };
  }
  const TX_KO = { trade: '트레이드', sign: 'FA 계약', waive: '방출', claim: '웨이버 영입', 'expansion-draft': '확장 드래프트', 'dispersal-draft': '분산 드래프트', release: '방출' };
  // dated events, oldest first: draft, moves, awards, titles, long injuries, extensions
  function timeline(w, p) {
    const ev = [];
    if (p.draft && p.draft.year) ev.push({ season: p.draft.year, order: 0, kind: 'draft', text: p.draft.round ? `${p.draft.round}라운드${p.draft.pick ? ' ' + p.draft.pick + '순위' : ''} 지명${p.draft.tid ? ` (${(w.teams[p.draft.tid] || {}).abbr || p.draft.tid})` : ''}` : '드래프트 미지명', src: real(p) && p.draft.year < (w.startSeason || w.season) ? 'real' : 'game' });
    if (p.acquired) ev.push({ season: w.startSeason || w.season, order: 1, kind: 'trade', text: `${(w.teams[p.acquired.from] || {}).abbr || p.acquired.from}에서 트레이드로 합류`, src: 'real' });
    for (const t of (p.transactions || [])) ev.push({ season: t.season, day: t.day, order: 2, kind: t.kind, text: `${TX_KO[t.kind] || t.kind}${t.to || t.tid ? ` → ${(w.teams[t.to || t.tid] || {}).abbr || ''}` : ''}${t.from ? ` (${(w.teams[t.from] || {}).abbr || t.from}에서)` : ''}`, src: 'game' });
    const startS = w.startSeason || 0;
    for (const a of (p.awards || [])) if (a.award !== '올스타') ev.push({ season: a.season, order: 3, kind: 'award', text: a.award, src: a.season < startS ? 'real' : 'game' });
    const as = p.allStars || []; if (as.length) ev.push({ season: as[as.length - 1], order: 3, kind: 'allstar', text: `올스타 (통산 ${as.length}회)`, src: as[as.length - 1] < startS ? 'real' : 'game' });
    for (const r of (p.rings || [])) ev.push({ season: r, order: 4, kind: 'ring', text: '우승', src: r < startS ? 'real' : 'game' });
    for (const i of (p.injuries || [])) if (i.days >= 30) ev.push({ season: i.season, order: 2, kind: 'injury', text: `${i.desc} (${i.days}일)`, src: 'game' });
    if (p.extension) ev.push({ season: p.extension.signedSeason, day: p.extension.signedDay, order: 5, kind: 'extension', text: `연장 계약 (${G.util.seasonLabel(p.extension.start)}부터)`, src: 'game' });
    return ev.sort((a, b) => a.season - b.season || a.order - b.order || (a.day || 0) - (b.day || 0));
  }
  function birthKo(s) { const m = /^([A-Z][a-z]+) (\d+), (\d{4})$/.exec(s || ''); const mo = m ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(m[1]) + 1 : 0; return mo ? `${m[3]}년 ${mo}월 ${+m[2]}일` : s; }
  // identity facts with sources
  function facts(w, viewer, p) {
    const R = real(p) ? 'real' : 'game', c = p.contract, F = [];
    F.push({ k: 'body', label: '신체', v: `${p.ht || '—'}cm · ${p.wt || '—'}kg`, sub: p.ws ? `윙스팬 ${p.ws}cm` : '윙스팬 측정 기록 없음', src: R });
    F.push({ k: 'born', label: '생년월일', v: birthKo(p.birthDate) || (p.born ? p.born + '년' : '—'), sub: `${p.age}세 · ${phase(p)}`, src: R });
    F.push({ k: 'origin', label: '국적·출신', v: p.country || '—', sub: p.origin && p.origin !== p.country ? p.origin : '', src: R });
    const d = p.draft;
    if (p.status === 'prospect') { // v0.88: not drafted yet — no NBA years, no contract
      F.push({ k: 'draft', label: '드래프트', v: `${d && d.year ? d.year : w.season} 드래프트 대상`, sub: p.age <= 19 ? '조기 진출' : '', src: 'game' });
      if (G.FA && G.FA.agencyName) F.push({ k: 'agency', label: '에이전시', v: G.FA.agencyName(p), sub: '게임 내 배정', src: 'game' });
      return F;
    }
    F.push({ k: 'draft', label: '드래프트', v: d && d.year ? `${d.year} ${d.round ? d.round + '라운드' + (d.pick ? ' ' + d.pick + '순위' : '') : '미지명'}` : d && d.round === 0 ? '미지명' : '—', sub: d && d.tid && w.teams[d.tid] ? w.teams[d.tid].abbr : '', src: d && d.year && d.year < (w.startSeason || w.season) && real(p) ? 'real' : 'game' });
    F.push({ k: 'yos', label: 'NBA 경력', v: p.yos != null ? `${p.yos}년차` : '—', sub: p.birdTid && p.tid === p.birdTid && p.birdYears ? `버드 권리 ${p.birdYears}년` : '', src: 'game' });
    F.push({ k: 'contract', label: '계약', v: c && !c.expired ? `${G.util.fmtM(G.CBA.salaryIn(c, w.season) || c.salaries[0])} · ${c.type === 'rookie' ? '신인 계약' : c.type === 'twoway' ? '투웨이' : c.type === 'min' ? '최저 연봉' : '일반'}` : '—', sub: c && !c.expired ? `${G.util.seasonLabel(c.end)}까지` : '', src: c && c.raw ? 'real' : 'game' });
    if (G.FA && G.FA.agencyName && p.status !== 'retired') F.push({ k: 'agency', label: '에이전시', v: G.FA.agencyName(p), sub: '게임 내 배정', src: 'game' });
    return F;
  }
  function view(w, viewer, p) {
    if (!p) return null;
    return { id: p.id, name: p.name, number: p.number || null, pos: p.pos, phase: phase(p), style: observedStyle(w, viewer, p), facts: facts(w, viewer, p), traits: traits(w, viewer, p), career: career(w, p), timeline: timeline(w, p), realData: real(p) };
  }
  G.PlayerProfile = { SRC, TRAITS, HI, LO, view, facts, traits, career, timeline, phase, observedStyle, birthKo };
})(globalThis.NBAGM = globalThis.NBAGM || {});
