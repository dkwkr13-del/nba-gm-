// Press & fans (v0.33): interview requests after real events, question-by-question answers with visible consequences,
// pledges that are checked later, newspaper articles and a fan board. Text is chosen by stable hashes (no RNG draws),
// and only the user's answers change state (fan mood, media relations, owner trust, locker room).
(function (G) {
  'use strict';
  const { clamp, ledger } = G.util;
  const OUTLETS = ['데일리 후프스', '코트사이드 리포트', '농구일보', '더 림 매거진', '하프코트 뉴스'];
  const REPORTERS = ['이하은', '김태성', '박서진', '최민호', '정유나', '한도윤', '오지민'];
  // start from 'now': a new or migrated save does not replay old events as interviews
  const box = w => (w.press = w.press || { lastSeq: (w.ledger || []).reduce((m, e) => Math.max(m, e.seq || 0), 0), interviews: [], articles: [], posts: [], pledges: [], flags: {} });
  const hh = (...k) => G.hash01('press', ...k);
  const pick = (arr, ...k) => arr[Math.floor(hh(...k) * arr.length)];
  const user = w => w.teams[w.userTid];

  // ---- effects: fan (team fanHype, ±points/100), media (gm.media), owner (gm.ownerTrust), team (roster morale)
  const EFF_KO = { fan: '팬 여론', media: '언론', owner: '구단주', team: '선수단', star: '에이스 신뢰' };
  function apply(w, eff, o) {
    if (!eff) return;
    const t = user(w);
    if (eff.fan) t.fanHype = clamp((t.fanHype || 0.5) + eff.fan / 100, 0.05, 1);
    if (eff.media) w.gm.media = clamp((w.gm.media == null ? 50 : w.gm.media) + eff.media, 0, 100);
    if (eff.owner) w.gm.ownerTrust = clamp(w.gm.ownerTrust + eff.owner, 0, 100);
    // v0.34: words stick. Locker-room effects also go into each player's promise component (fades ~8%/week), so they
    // outlast the weekly morale update instead of being smoothed away within a fortnight.
    if (eff.team) for (const id of w.teamRoster[w.userTid]) { const p = w.players[id]; p.morale = clamp((p.morale == null ? 60 : p.morale) + eff.team, 0, 100); const m = p.mood || (p.mood = { role: 0, win: 0, promise: 0, contract: 0, history: [] }); m.promise = clamp((m.promise || 0) + eff.team * 1.5, -20, 20); }
    if (eff.star && o && o.starPid) {
      const p = w.players[o.starPid];
      if (p && p.tid === w.userTid) {
        const m = p.mood || (p.mood = { role: 0, win: 0, promise: 0, contract: 0, history: [] });
        m.promise = clamp((m.promise || 0) + eff.star, -20, 20); p.morale = clamp((p.morale == null ? 60 : p.morale) + Math.round(eff.star / 2), 0, 100);
        // a public shrug about his future is remembered: it counts as a grievance when trade requests are weighed
        if (eff.star < 0) (p.flags = p.flags || {}).pressSlight = w.season;
      }
    }
  }
  // ---- credibility & FA (v0.34): agents read the papers. Media standing, fan mood and the GM's pledge record shift what
  // free agents think of an offer from us (utility units; a typical offer gap is 0.02–0.08).
  function credibility(w) {
    const P = w.press || { pledges: [] };
    const recent = P.pledges.filter(p => p.season >= w.season - 1);
    const t = G.Talk && G.Talk.record ? G.Talk.record(w) : { kept: 0, broken: 0 }; // v0.83: promises made in meetings count too
    return { kept: recent.filter(p => p.status === 'kept').length + t.kept, broken: recent.filter(p => p.status === 'broken').length + t.broken };
  }
  function faFactor(w, p, tid) {
    if (tid !== w.userTid) return { v: 0, parts: [] };
    const media = w.gm.media == null ? 50 : w.gm.media, t = user(w), cr = credibility(w), parts = [];
    parts.push(['언론 관계', (media - 50) / 2500]);
    parts.push(['팬 여론', ((t.fanHype == null ? 0.5 : t.fanHype) - 0.5) / 25 * (0.6 + ((p.personality && p.personality.family) || 50) / 125)]);
    if (cr.kept || cr.broken) parts.push(['공약 이행 기록', Math.min(3, cr.kept) * 0.004 - Math.min(3, cr.broken) * 0.008]);
    // a winning-minded player believes a title pledge only from a GM who keeps his word
    const title = w.press && w.press.pledges.find(x => x.kind === 'title' && x.status === 'open' && x.season === w.season);
    if (title && p.personality && p.personality.winning >= 60) parts.push(['우승 공약', cr.broken ? -0.004 : 0.006]);
    const v = clamp(parts.reduce((a, x) => a + x[1], 0), -0.04, 0.04);
    return { v, parts: parts.filter(x => Math.abs(x[1]) >= 0.0005) };
  }
  function effText(eff) { return Object.entries(eff || {}).filter(([k, v]) => v && EFF_KO[k]).map(([k, v]) => `${EFF_KO[k]} ${v > 0 ? '+' : '−'}${Math.abs(v)}`).join(' · '); }

  // ---- question bank. eff values are applied as-is; pledge = a promise checked later.
  function star(w) { return w.teamRoster[w.userTid].map(id => w.players[id]).filter(p => p.contract && p.contract.type !== 'twoway').sort((a, b) => G.Scouting.obsOvr(w, w.userTid, b) - G.Scouting.obsOvr(w, w.userTid, a))[0]; }
  const TOPIC_Q = {
    season: w => ({ q: '올 시즌 목표는 어디입니까?', opts: [
      { k: 'title', tag: '우승 공약', quote: '우승에 도전합니다. 그만한 전력을 만들었습니다.', eff: { fan: 6, media: 2 }, pledge: { kind: 'title', text: '올 시즌 우승', fail: { fan: -10, owner: -4, media: -4 }, ok: { fan: 6, owner: 3 } } },
      { k: 'po', tag: '플레이오프 공약', quote: '플레이오프는 반드시 갑니다.', eff: { fan: 3, media: 1 }, pledge: { kind: 'playoffs', text: '올 시즌 플레이오프 진출', fail: { fan: -6, owner: -2, media: -2 }, ok: { fan: 3, owner: 1 } } },
      { k: 'step', tag: '신중', quote: '한 경기씩 이기다 보면 결과가 따라올 겁니다.', eff: { media: 1 } },
      { k: 'grow', tag: '현실', quote: '아직 만들어 가는 팀입니다. 성장하는 과정을 봐 주십시오.', eff: { fan: -2, owner: user(w).strategy === 'contend' ? -2 : 0, team: 1 } }] }),
    trade: w => { const st = (w.tradeStories || []).filter(x => x.season === w.season).slice(-1)[0], low = st && /^(B−|C|D|F)/.test(st.initGrade); return { q: st ? `전문가들은 이번 트레이드에 ${st.initGrade}를 줬습니다. 목적은 무엇입니까?` : '이번 트레이드의 목적은 무엇입니까?', opts: [
      { k: 'now', tag: '승부수', quote: '지금 이기기 위한 승부수입니다.', eff: { fan: 3, owner: user(w).strategy === 'contend' ? 1 : -1 } },
      { k: 'future', tag: '미래', quote: '몇 년 뒤를 보고 내린 선택입니다.', eff: { fan: -1, media: 1, owner: user(w).strategy === 'rebuild' ? 1 : 0 } },
      { k: 'no', tag: '함구', quote: '거래 배경은 말씀드리기 어렵습니다.', eff: { media: -2 } }].concat(low ? [
      { k: 'rebut', tag: '평가 반박', quote: '시장 가격표가 전부가 아닙니다. 코트에서 증명하겠습니다.', eff: { fan: 1, media: -1 }, pledge: { kind: 'trade-grade', story: st.id, text: `이 트레이드 시즌 결산 재평가 B 이상 (당일 ${st.initGrade})`, fail: { fan: -4, media: -2 }, ok: { fan: 3, media: 2 } } }] : []) }; },
    coach: w => ({ q: '새 감독을 선임한 이유는 무엇입니까?', opts: [
      { k: 'fit', tag: '방향', quote: '우리가 가려는 농구와 가장 잘 맞는 분입니다.', eff: { fan: 1, media: 1, team: 1 } },
      { k: 'proven', tag: '실적', quote: '검증된 지도자입니다. 결과로 보여 주실 겁니다.', eff: { fan: 2 } },
      { k: 'dev', tag: '육성', quote: '젊은 선수들을 키울 수 있는 분이 필요했습니다.', eff: { media: 1, team: 1 } }] }),
    signing: (w, ev) => ({ q: `${ev && ev.name ? ev.name + ' 영입은 ' : '이번 계약은 '}과감했다는 평가가 많습니다.`, opts: [
      { k: 'core', tag: '확신', quote: '팀의 중심이 될 선수입니다. 아깝지 않습니다.', eff: { fan: 3, team: 1 } },
      { k: 'market', tag: '시장가', quote: '시장 가격에 맞췄을 뿐입니다.', eff: { media: 1 } },
      { k: 'owner', tag: '감사', quote: '구단주님의 지원 덕분에 가능했습니다.', eff: { owner: 2, media: -1 } }] }),
    deadline: w => ({ q: '트레이드 마감일을 어떻게 평가하십니까?', opts: [
      { k: 'done', tag: '만족', quote: '할 일은 다 했습니다.', eff: { fan: 1 } },
      { k: 'wait', tag: '인내', quote: '무리하지 않고 기회를 기다렸습니다.', eff: { media: 1, fan: -1 } },
      { k: 'regret', tag: '솔직', quote: '아쉬움이 남습니다. 제 책임입니다.', eff: { media: 2, fan: -1, owner: -1 } }] }),
    end: w => { const st = (w.standingsCache || {})[w.userTid] || { w: 41, l: 41 }, good = st.w >= st.l; return { q: `${st.w}승 ${st.l}패, 시즌을 돌아보면 어떻습니까?`, opts: [
      { k: 'own', tag: good ? '성과' : '책임', quote: good ? '선수들이 잘해 줬습니다. 다음 단계로 가겠습니다.' : '결과가 말해 줍니다. 제가 책임지겠습니다.', eff: good ? { fan: 2, team: 1 } : { media: 2, owner: 1, fan: -1 } },
      { k: 'luck', tag: '변명', quote: '부상과 운이 따르지 않았습니다.', eff: { media: -2, team: 1 } },
      { k: 'plan', tag: '계획', quote: '오프시즌 계획은 이미 서 있습니다.', eff: { fan: 1, owner: 1 } }] }; },
  };
  const GENERIC_Q = [
    w => ({ q: '단장과 감독의 역할은 어떻게 나눕니까?', opts: [
      { k: 'clear', tag: '분명', quote: '선수 구성은 프런트, 기용은 감독입니다. 그 선은 지킵니다.', eff: { media: 1, team: 1 } },
      { k: 'collab', tag: '협업', quote: '늘 상의합니다. 생각이 다를 때는 대화로 풉니다.', eff: { team: 1 } },
      { k: 'push', tag: '개입', quote: '방향이 다르면 프런트가 말할 겁니다.', eff: { media: -1, team: -2, owner: 1 } }] }),
    w => ({ q: '사치세를 낼 생각이 있습니까?', opts: [
      { k: 'pay', tag: '투자', quote: '이길 수 있다면 냅니다.', eff: { fan: 2, owner: (user(w).owner || {}).taxTolerance >= 0.5 ? 1 : -2 } },
      { k: 'line', tag: '절제', quote: '선은 지킵니다. 효율로 이기겠습니다.', eff: { owner: (user(w).owner || {}).taxTolerance < 0.5 ? 2 : 0, fan: -1 } },
      { k: 'see', tag: '유보', quote: '상황을 보겠습니다.', eff: {} }] }),
    w => { const s = star(w); return { q: `${s ? s.name : '에이스'} 트레이드설이 계속 나옵니다.`, opts: [
      { k: 'never', tag: '부인', quote: '절대 없습니다. 우리 팀의 얼굴입니다.', eff: { fan: 2, team: 2, star: s ? 6 : 0 }, starPid: s && s.id, pledge: s ? { kind: 'keep', pid: s.id, text: `${s.name} 이번 시즌 트레이드 안 함`, fail: { fan: -8, media: -3, team: -3 }, ok: { team: 1 } } : null },
      { k: 'open', tag: '열어둠', quote: '모든 가능성은 열려 있습니다.', eff: { media: 1, team: -2, star: s ? -8 : 0 }, starPid: s && s.id },
      { k: 'skip', tag: '즉답 회피', quote: '선수 개인에 대한 질문엔 답하지 않겠습니다.', eff: { media: -1 } }] }; },
    w => ({ q: '끝으로 팬들께 하실 말씀이 있습니까?', opts: [
      { k: 'none', tag: '없음', quote: '오늘은 여기까지 하겠습니다.', eff: {} },
      { k: 'invest', tag: '투자 선언', quote: '올해는 과감하게 투자하겠습니다.', eff: { fan: 4 }, pledge: { kind: 'spend', base: G.CBA.payroll(w, w.userTid), text: '트레이드 마감까지 페이롤 5% 이상 늘리기', fail: { fan: -6, owner: -1 }, ok: { fan: 2 } } },
      { k: 'patience', tag: '인내 부탁', quote: '조금만 더 기다려 주십시오.', eff: { fan: -1, media: 1 } }] }),
  ];
  const TOPIC_KO = { season: '시즌 전망', trade: '트레이드', coach: '감독 선임', signing: 'FA 계약', deadline: '마감일 평가', end: '시즌 결산' };

  function request(w, topic, ev) {
    const P = box(w), key = `${topic}:${w.season}:${ev && ev.key ? ev.key : ''}`;
    if (P.flags[key]) return null;
    const last = P.interviews[P.interviews.length - 1];
    if (last && last.status === 'open') return null; // one at a time
    if (last && last.season === w.season && w.phase === 'regular' && w.day >= 0 && last.day >= 0 && w.day - last.day < 8 && topic !== 'season' && topic !== 'end') return null; // cool-down
    P.flags[key] = 1;
    const id = `IV${w.season}-${P.interviews.length + 1}`;
    const outlet = pick(OUTLETS, id, 'o'), rep = pick(REPORTERS, id, 'r');
    const gens = [TOPIC_Q[topic]].concat([0, 1, 2, 3].sort((a, b) => hh(id, 'g', a) - hh(id, 'g', b)).slice(0, 2).sort().map(i => GENERIC_Q[i]));
    const qs = gens.map(g => g(w, ev));
    const iv = { id, topic, season: w.season, day: w.day, phase: w.phase, outlet, reporter: rep, qs, answers: [], status: 'open' };
    P.interviews.push(iv);
    if (P.interviews.length > 30) P.interviews.splice(0, P.interviews.length - 30);
    if (G.Mail) {
      const m = G.Mail.send(w, { cat: 'media', from: { name: `${outlet} ${rep} 기자`, role: '언론' }, subject: `[인터뷰 요청] ${outlet}: ${TOPIC_KO[topic]}`, replyKind: 'interview-req', data: { iv: id }, defaultKey: 'A',
        expires: w.phase === 'regular' ? { season: w.season, day: Math.max(0, w.day) + 5 } : { season: w.season, phase: w.phase === 'draft' ? 'freeagency' : 'preseason' },
        action: { a: 'nav', v: 'press', label: '인터뷰 직접 하기' },
        body: [`${outlet} ${rep} 기자가 ${TOPIC_KO[topic]} 관련 단장 인터뷰를 요청했습니다. 질문은 ${qs.length}개입니다.`, '답에 따라 팬 여론·언론 관계·구단주 신뢰·선수단 분위기가 달라지고, 공약은 나중에 지켰는지 평가됩니다.', '직접 답하려면 "인터뷰 직접 하기"를 누르세요. 아래 답장으로는 홍보팀 입장문으로 대신하거나 거절할 수 있습니다.'],
        replies: [{ key: 'A', label: '홍보팀 입장문으로 대신한다', effect: '변화 없음' }, { key: 'B', label: '정중히 거절한다', effect: '언론 −2 · 팬 여론 −1 · "단장 침묵" 기사' }] });
      iv.mailId = m.id;
    }
    return iv;
  }
  function answer(w, ivId, qi, optKey) {
    const iv = box(w).interviews.find(x => x.id === ivId);
    if (!iv || iv.status !== 'open') return { ok: false, error: '진행 중인 인터뷰가 아닙니다.' };
    if (qi !== iv.answers.length) return { ok: false, error: '질문 순서가 맞지 않습니다.' };
    const o = iv.qs[qi].opts.find(x => x.k === optKey); if (!o) return { ok: false, error: '없는 답입니다.' };
    apply(w, o.eff, o);
    if (o.pledge) box(w).pledges.push({ ...o.pledge, season: w.season, day: w.day, iv: iv.id, status: 'open', quote: o.quote });
    if (o.soften) { const pl = box(w).pledges.filter(x => x.iv === iv.id && x.status === 'open').slice(-1)[0]; if (pl) { pl.soft = true; pl.fail = Object.fromEntries(Object.entries(pl.fail).map(([k, v]) => [k, Math.round(v / 2)])); pl.ok = Object.fromEntries(Object.entries(pl.ok).map(([k, v]) => [k, Math.round(v / 2)])); } }
    iv.answers.push({ k: o.k, tag: o.tag, quote: o.quote, eff: o.eff });
    const fu = !iv.followed && !iv.qs[qi].follow ? followUp(w, iv, qi, o) : null; // v0.77: a reporter presses on dodges and big promises (once per interview)
    if (fu) { iv.followed = true; iv.qs.splice(qi + 1, 0, fu); }
    if (iv.answers.length === iv.qs.length) finish(w, iv, 'done');
    return { ok: true, eff: effText(o.eff), done: iv.status === 'done' };
  }
  // design values: evasive answers get pressed 60% of the time, promises 70% (stable hash per interview/question)
  const EVASIVE = ['no', 'skip', 'luck', 'see', 'none'];
  function followUp(w, iv, qi, o) {
    if (o.pledge && hh(iv.id, qi, 'fu') < 0.7) return { follow: true, q: `"${o.quote.replace(/[.。]$/, '')}" — 그 말, 근거가 있습니까? 못 지키면 어떻게 하실 겁니까?`, opts: [
      { k: 'f-back', tag: '정면 돌파', quote: '책임지겠습니다. 결과로 말하겠습니다.', eff: { fan: 2, media: 1 } },
      { k: 'f-soft', tag: '수위 조절', quote: '목표라는 뜻이었습니다. 과정도 봐 주십시오.', eff: { media: 1, fan: -1 }, soften: true },
      { k: 'f-dodge', tag: '말 돌리기', quote: '다음 질문 받겠습니다.', eff: { media: -2 } }] };
    if (EVASIVE.includes(o.k) && hh(iv.id, qi, 'fu') < 0.6) return { follow: true, q: '답을 피하시는 것처럼 들립니다. 한 번만 더 여쭙겠습니다.', opts: [
      { k: 'f-firm', tag: '선 긋기', quote: '말씀드린 그대로입니다.', eff: { media: -1, team: 1 } },
      { k: 'f-open', tag: '한발 물러섬', quote: '조금 더 말씀드리면, 팀에 가장 좋은 쪽으로 판단했습니다.', eff: { media: 2 } },
      { k: 'f-joke', tag: '농담', quote: '오늘 질문이 참 날카롭네요. 그 부분은 다음에 꼭 말씀드리죠.', eff: { media: 1, fan: 1 } }] };
    return null;
  }
  function finish(w, iv, status) {
    iv.status = status;
    const P = box(w), t = user(w);
    const lead = iv.answers[0];
    const headline = status === 'done' ? `${t.abbr} 단장 "${lead.quote.replace(/[.。]$/, '')}"` : status === 'declined' ? `${t.abbr} 단장, ${TOPIC_KO[iv.topic]} 질문에 침묵` : `${t.abbr}, ${TOPIC_KO[iv.topic]} 관련 입장문 발표`;
    const tone = status === 'declined' ? 'neg' : status === 'statement' ? 'neu' : (iv.answers.reduce((a, x) => a + (x.eff.media || 0) + (x.eff.fan || 0), 0) >= 0 ? 'pos' : 'neg');
    article(w, { outlet: iv.outlet, reporter: iv.reporter, headline, tone, body: status === 'done' ? iv.answers.map((a, i) => `${iv.qs[i].q} — "${a.quote}"`) : status === 'declined' ? ['단장은 인터뷰 요청에 응하지 않았다. 구단은 "적절한 때 말씀드리겠다"는 입장만 냈다.'] : ['구단 홍보팀이 짧은 입장문을 냈다. 단장의 직접 발언은 없었다.'] });
    fanPosts(w, status === 'declined' ? 'silence' : tone === 'pos' ? 'happy' : 'mixed', iv.id);
    if (iv.mailId && G.Mail) { const m = G.Mail.box(w).items.find(x => x.id === iv.mailId); if (m && !m.replied) { m.replied = { key: 'I', label: status === 'done' ? '인터뷰에 응함' : status, result: status === 'done' ? `답변 ${iv.answers.length}개 · ${iv.answers.map(a => a.tag).join(' / ')}` : '', season: w.season, day: w.day }; m.read = true; const f = G.Mail.box(w).flags; if (f.replyStop === m.id) f.replyStop = null; } }
    ledger(w, 'interview', { id: iv.id, topic: iv.topic, status });
  }
  function replyHandler(w, m, key) {
    const iv = box(w).interviews.find(x => x.id === (m.data || {}).iv);
    if (!iv || iv.status !== 'open') return '이미 처리된 인터뷰입니다.';
    if (key === 'B') { apply(w, { media: -2, fan: -1 }); finish(w, iv, 'declined'); return '거절했습니다. 언론 −2 · 팬 여론 −1. "단장 침묵" 기사가 나갑니다.'; }
    finish(w, iv, 'statement'); return '홍보팀이 짧은 입장문을 냈습니다.';
  }

  // ---- articles & fan board
  function article(w, a) {
    const P = box(w);
    P.articles.push({ id: `AR${w.season}-${P.articles.length}-${w.day}`, season: w.season, day: w.day, phase: w.phase, outlet: a.outlet || pick(OUTLETS, w.season, w.day, a.headline), reporter: a.reporter || pick(REPORTERS, a.headline), headline: a.headline, body: a.body || [], tone: a.tone || 'neu', tid: a.tid || w.userTid });
    if (P.articles.length > 80) P.articles.splice(0, P.articles.length - 80);
  }
  const HANDLE_A = ['농구', '코트', '덩크', '림', '스윕', '버저비터', '픽앤롤', '클러치', '리바', '3점'];
  const HANDLE_B = ['장인', '중독', '사랑', '일기', '귀신', '요정', '수집가', '덕후', '지킴이', '천재'];
  const POSTS = {
    happy: ['이번엔 프런트가 일 좀 했네', '단장 말에 믿음이 간다', '올해는 진짜 다를 것 같은 느낌', '오랜만에 경기 볼 맛 난다', '이 조합 기대된다'],
    mixed: ['말은 좋은데 결과로 보여줘야지', '일단 지켜보자', '반은 맞고 반은 모르겠다', '기대 반 걱정 반', '인터뷰는 무난했네'],
    angry: ['이게 무슨 운영이냐', '단장 나와라', '시즌권 환불하고 싶다', '도대체 계획이 뭐냐', '또 이렇게 시즌 날리네'],
    silence: ['단장은 왜 말을 안 하냐', '인터뷰 거절은 좀 아니지 않나', '설명 좀 해줬으면', '팬들은 궁금하다고요'],
    trade: ['이 트레이드 이긴 거 맞음?', '보낸 선수 생각하면 눈물 난다', '받은 선수 하이라이트 보고 왔다 괜찮네', '트레이드 평가는 3년 뒤에'],
    signing: ['이 계약 너무 비싸지 않나', '드디어 거물 영입!', '연봉값만 해 주면 된다', '에이전트가 이겼네'],
    win: ['연승 가자!', '요즘 경기력 미쳤다', '이대로만 가자', '우승 후보 소리 들을 만하다'],
    lose: ['연패 언제 끊냐', '감독 교체해야 하는 거 아님?', '보기 힘들다 진짜', '로테이션 좀 바꿔라'],
  };
  function fanPosts(w, kind, key, n = 3) {
    const P = box(w), list = POSTS[kind] || POSTS.mixed;
    for (let i = 0; i < n; i++) {
      const h = `${pick(HANDLE_A, key, i, 'a')}${pick(HANDLE_B, key, i, 'b')}${Math.floor(hh(key, i, 'n') * 99)}`;
      P.posts.push({ id: `FP${w.season}-${P.posts.length}-${i}`, season: w.season, day: w.day, phase: w.phase, handle: h, text: pick(list, key, i, 't'), likes: Math.floor(hh(key, i, 'l') * (kind === 'angry' || kind === 'signing' ? 400 : 180)), kind });
    }
    if (P.posts.length > 90) P.posts.splice(0, P.posts.length - 90);
  }
  function fanMood(w) { const t = user(w); return Math.round((t.fanHype == null ? 0.5 : t.fanHype) * 100); }

  // ---- pledges: checked when their moment comes
  function checkPledges(w, moment) {
    const P = box(w), u = w.userTid;
    for (const pl of P.pledges) {
      if (pl.status !== 'open' || pl.season !== w.season) continue;
      let res = null;
      if (moment === 'deadline' && pl.kind === 'spend') res = G.CBA.payroll(w, u) >= pl.base * 1.05;
      if (moment === 'trade' && pl.kind === 'keep') { const p = w.players[pl.pid]; if (p && p.tid !== u) res = false; }
      if (moment === 'trade-review' && pl.kind === 'trade-grade') { const st = (w.tradeStories || []).find(x => x.id === pl.story); const r = st && st.reviews.filter(x => /결산/.test(x.label)).slice(-1)[0]; if (r) res = /^(A|B\+|B$)/.test(r.grade); }
      if (moment === 'season-end') {
        const po = w.playoffs, inPO = po && po.rounds && po.rounds[0] && po.rounds[0].some(s => s.hi === u || s.lo === u);
        if (pl.kind === 'title') res = !!(po && po.champion === u);
        if (pl.kind === 'playoffs') res = !!inPO;
        if (pl.kind === 'keep') { const p = w.players[pl.pid]; res = !!(p && p.tid === u); }
        if (pl.kind === 'spend') res = G.CBA.payroll(w, u) >= pl.base * 1.05;
      }
      if (res == null) continue;
      pl.status = res ? 'kept' : 'broken';
      apply(w, res ? pl.ok : pl.fail);
      if (!res && pl.kind === 'keep' && w.players[pl.pid] && G.FA && G.FA.bumpAgency) G.FA.bumpAgency(w, w.players[pl.pid], u, -1.5); // his agency won't forget
      article(w, { headline: res ? `${user(w).abbr} 단장, "${pl.text}" 약속 지켰다` : `${user(w).abbr} 단장의 "${pl.text}" 공약, 빈말로 끝나`, tone: res ? 'pos' : 'neg', body: [`단장은 앞서 "${pl.quote}"라고 말했다.`, res ? '약속은 지켜졌다.' : '결과는 달랐다. 팬들의 실망이 크다.'] });
      fanPosts(w, res ? 'happy' : 'angry', `pl-${pl.iv}-${pl.kind}`, 3);
      ledger(w, 'pledge', { kind: pl.kind, kept: res });
      if (G.Mail) G.Mail.send(w, { cat: 'media', from: { name: '홍보팀', role: '커뮤니케이션' }, subject: res ? `공약 이행: ${pl.text}` : `공약 불이행: ${pl.text}`, important: !res, body: [`"${pl.quote}"`, res ? `지켜졌습니다. ${effText(pl.ok)}` : `지키지 못했습니다. ${effText(pl.fail)}`, `에이전트들도 기사를 읽습니다. 공약 기록은 FA 선수들이 우리 제안을 평가할 때 반영됩니다${!res && pl.kind === 'keep' ? ' — 특히 이 선수의 에이전시와 관계가 나빠졌습니다' : ''}.`] });
    }
  }

  // ---- event scan (called from Mail.sync; idempotent via ledger sequence and flags)
  function sync(w) {
    if (!w || !w.teams || !w.teams[w.userTid]) return;
    const P = box(w), u = w.userTid, cap = G.CBA.rules(w).cap;
    const led = w.ledger || [];
    const fresh = led.filter(e => (e.seq || 0) > P.lastSeq);
    if (fresh.length) P.lastSeq = Math.max(...fresh.map(e => e.seq || 0));
    for (const e of fresh) {
      if (e.kind === 'trade' && (e.teams || []).includes(u)) {
        const got = Object.keys(e.dest || {}).filter(id => e.dest[id] === u && /^P/.test(id)).map(id => w.players[id] && w.players[id].name).filter(Boolean);
        const sent = Object.keys(e.dest || {}).filter(id => e.dest[id] !== u && /^P/.test(id) && (e.assets[u] || {}).players && e.assets[u].players.includes(id)).map(id => w.players[id] && w.players[id].name).filter(Boolean);
        article(w, { headline: `${user(w).abbr}, ${got.length ? got.join('·') + ' 영입' : '트레이드 단행'}${sent.length ? ` — ${sent.join('·')} 내줘` : ''}`, tone: 'neu', body: [e.summary || '트레이드가 확정됐다.', '팬들의 평가는 엇갈린다.'] });
        fanPosts(w, 'trade', `tr-${e.seq}`, 3);
        checkPledges(w, 'trade');
        request(w, 'trade', { key: e.seq });
      }
      if (e.kind === 'signing' && e.tid === u && (e.salaries || [0])[0] >= cap * 0.08) {
        const p = w.players[e.pid];
        article(w, { headline: `${user(w).abbr}, ${p ? p.name : '대형 FA'}와 ${e.salaries.length}년 계약`, tone: 'neu', body: [`첫해 연봉 ${G.util.fmtM(e.salaries[0])}.`, '구단은 "팀의 중심"이라고 설명했다.'] });
        fanPosts(w, 'signing', `sg-${e.seq}`, 3);
        request(w, 'signing', { key: e.seq, name: p && p.name });
      }
      if (e.kind === 'coach-hired' && e.tid === u) request(w, 'coach', { key: e.seq });
      if (e.kind === 'champion') { const ch = w.teams[e.tid]; if (ch) { article(w, { headline: `${ch.name}, ${G.util.seasonLabel(w.season)} 챔피언`, tone: e.tid === u ? 'pos' : 'neu', tid: e.tid, body: ['시즌이 막을 내렸다.'] }); if (e.tid === u) fanPosts(w, 'win', `ch-${w.season}`, 4); } }
    }
    // calendar moments
    if (w.phase === 'regular' && w.day >= 1 && w.day <= 3) request(w, 'season');
    if (w.phase === 'regular' && w.calendar && w.day === w.calendar.tradeDeadline + 1 && !P.flags[`dl-${w.season}`]) { P.flags[`dl-${w.season}`] = 1; checkPledges(w, 'deadline'); request(w, 'deadline'); }
    if (w.phase === 'draft' && !P.flags[`end-${w.season}`]) { P.flags[`end-${w.season}`] = 1; checkPledges(w, 'season-end'); request(w, 'end'); }
    // weekly fan mood post from the record
    if (w.phase === 'regular' && w.day > 0 && w.day % 7 === 0 && !P.flags[`wk-${w.season}-${w.day}`]) {
      P.flags[`wk-${w.season}-${w.day}`] = 1;
      const s = (w.standingsCache || {})[u]; if (s) { const st = s.streak || 0; fanPosts(w, st >= 4 ? 'win' : st <= -4 ? 'lose' : fanMood(w) >= 62 ? 'happy' : fanMood(w) <= 38 ? 'angry' : 'mixed', `wk-${w.season}-${w.day}`, 2); }
    }
    // trim old flags (keep this and last season)
    for (const k of Object.keys(P.flags)) { const m = k.match(/(\d{4})/); if (m && Number(m[1]) < w.season - 1) delete P.flags[k]; }
  }
  function open(w) { return box(w).interviews.find(x => x.status === 'open') || null; }

  // v0.40 award ceremony: when one of our players wins, the GM answers one question on stage. Once per award.
  const SPEECH = [
    { key: 'team', label: '"이 상은 팀 전체의 것입니다"', eff: { team: 2, media: 1 }, tone: 'pos', line: '단장은 수상의 공을 선수단 전체에 돌렸다.' },
    { key: 'star', label: '"리그 최고의 선수가 우리 팀에 있다"', eff: { star: 6, fan: 2, team: -1 }, tone: 'pos', line: '단장은 수상자를 "리그 최고"라 부르며 치켜세웠다.' },
    { key: 'ring', label: '"개인상은 시작일 뿐, 목표는 우승"', eff: { fan: 3, owner: 1, media: 1 }, tone: 'neu', line: '단장은 곧바로 우승을 다음 목표로 못 박았다.' },
  ];
  function awardSpeech(w, season, award, pid, key) {
    const P = box(w), flag = `aw-${season}-${award}`;
    if (P.flags[flag]) return { ok: false, error: '이미 답한 질문입니다.' };
    const s = SPEECH.find(x => x.key === key); if (!s) return { ok: false, error: '알 수 없는 답변' };
    const p = w.players[pid]; if (!p) return { ok: false, error: '선수 정보 없음' };
    P.flags[flag] = key;
    apply(w, s.eff, { starPid: pid });
    article(w, { headline: `${p.name} ${award} 수상 — 단장 ${s.label}`, tone: s.tone, tid: w.userTid, body: [`${G.util.seasonLabel(season)} ${award} 시상식에서 ${s.line}`, effText ? `반응: ${effText(s.eff)}` : ''].filter(Boolean) });
    return { ok: true, eff: s.eff, text: effText ? effText(s.eff) : '' };
  }

  G.Press = { SPEECH, awardSpeech, credibility, faFactor, EFF_KO, OUTLETS, box, apply, effText, request, answer, finish, replyHandler, article, fanPosts, fanMood, checkPledges, sync, open, TOPIC_KO };
})(globalThis.NBAGM = globalThis.NBAGM || {});
