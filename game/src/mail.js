// Mailbox (수신함): letters from people around the club — owner, players/agents, league office, staff, other GMs, the city, media.
// Messages are derived from what the simulation already does (inbox notices, scenes, important news about our club or the league)
// plus a few dedicated letters (season goals, owner review, expansion welcome, special-draft turn, lottery result). sync() is idempotent.
(function (G) {
  'use strict';
  const { nextId } = G.util;
  const CATS = { owner: '구단주', player: '선수·에이전트', league: '리그 사무국', staff: '구단 스태프', market: '타 구단', city: '지역·구장', media: '언론' };
  const MAX = 350;
  const num = id => Number(String(id || '').replace(/\D/g, '')) || 0;

  function box(world) {
    if (!world.mail) { // new or migrated save: start from "now" so old notices are not replayed as letters
      const mx = (arr, f) => (arr || []).reduce((a, x) => Math.max(a, num(x.id)), 0);
      world.mail = { items: [], lastInbox: mx(world.inbox), lastNews: mx(world.news), flags: { sinceSeason: world.season, sinceDay: world.day } };
      if (world.phase === 'regular' && world.day >= 0) { const f = world.mail.flags, S = world.season, d = world.day; if (d >= 25) f[`coach-${S}-${Math.floor((d - 25) / 30)}`] = 1; if (d >= 40) f[`scout-${S}-${Math.floor((d - 40) / 45)}`] = 1; f[`inq-${S}-${Math.floor(d / 30)}`] = 1; } // migrated mid-season: the current periods count as handled
    }
    return world.mail;
  }
  const setTimeout0 = fn => fn(); // synchronous on purpose: keeps the simulation deterministic
  // v0.65 which reply letters stop the sim: 'important' (default) lets press letters (streak questions, rumours,
  // interview requests) wait in the mailbox without stopping; 'all' stops for every one (the old behaviour).
  const LIGHT = new Set(['media-streak', 'media-rumor', 'interview-req']);
  function mailLevel(world) { const n = (world.settings && world.settings.notify) || {}; return n.mail === false ? 'off' : n.mailLevel === 'all' ? 'all' : 'important'; }
  function stopsFor(world, kind) { const l = mailLevel(world); return l === 'all' || (l === 'important' && !LIGHT.has(kind)); }
  function send(world, m) {
    const mb = box(world);
    const msg = { card: m.card || null, id: nextId(world, 'M'), season: world.season, day: world.day, phase: world.phase, read: false, star: false, archived: false, cat: m.cat || 'league', from: m.from || { name: CATS[m.cat] || '리그' }, subject: m.subject, body: m.body || [], action: m.action || null, important: !!m.important, ref: m.ref || null };
    if (m.replies) { if (stopsFor(world, m.replyKind)) mb.flags.replyStop = msg.id; msg.replies = m.replies; msg.replyKind = m.replyKind; msg.data = m.data || {}; msg.expires = m.expires || null; msg.defaultKey = m.defaultKey || m.replies[m.replies.length - 1].key; msg.replied = null; msg.important = true; }
    mb.items.push(msg);
    if (msg.replies && world.settings && world.settings.delegate && world.settings.delegate[msg.replyKind]) { mb.flags.replyStop = null; setTimeout0(() => reply(world, msg.id, msg.defaultKey, { delegated: true })); } // the secretary answers kinds the GM delegated
    if (mb.items.length > MAX) { // drop oldest read letters first, then oldest unread ones; starred and pending replies stay
      const pinned = x => x.star || (x.replies && !x.replied);
      const order = mb.items.filter(x => !pinned(x)).sort((a, b) => (a.read === b.read ? num(a.id) - num(b.id) : a.read ? -1 : 1));
      const drop = new Set(order.slice(0, mb.items.length - MAX).map(x => x.id));
      mb.items = mb.items.filter(x => !drop.has(x.id));
    }
    return msg;
  }
  const owner = w => { const t = w.teams[w.userTid]; return { name: t && t.owner ? t.owner.name : '구단주', role: '구단주', tid: w.userTid }; };
  const gmOf = (w, tid) => { const t = w.teams[tid]; const g = t && w.gms && w.gms[t.gmId]; const st = G.GMNet ? G.GMNet.style(w, tid) : null; return { name: g ? g.name : `${t ? t.abbr : tid} 프런트`, role: `${t ? t.name : tid} 단장${st ? ` · ${st.label}` : ''}`, tid }; };
  const coach = w => { const t = w.teams[w.userTid]; const c = t && w.coaches[t.coachId]; return { name: c ? c.name : '코칭스태프', role: '감독' }; };
  const LEAGUE = { name: '리그 사무국', role: '커미셔너 오피스' };

  function fromScene(world, sc) {
    const p = sc.pid ? world.players[sc.pid] : null;
    switch (sc.kind) {
      case 'owner-directive': return { cat: 'owner', from: owner(world) };
      case 'rule-vote': return { cat: 'league', from: LEAGUE };
      case 'relocation': case 'relocation-brand': return { cat: 'owner', from: owner(world) };
      case 'arena': return { cat: 'city', from: { name: `${world.teams[world.userTid].city} 시청`, role: '구장 협상 담당' } };
      default: return p ? { cat: 'player', from: { name: p.name, role: `선수 · ${p.pos}`, pid: p.id } } : { cat: 'staff', from: coach(world) };
    }
  }
  function mirrorInbox(world, i) {
    const base = { body: [i.text], subject: i.text.length > 60 ? i.text.slice(0, 58) + '…' : i.text, important: !!i.stop, ref: i.id };
    if (i.kind === 'scene') {
      const sc = (world.scenes || []).find(s => s.id === i.scene); if (!sc) return;
      const who = fromScene(world, sc);
      return send(world, { ...base, ...who, subject: sc.title, body: (sc.lines || []).concat(sc.options ? ['', '선택지: ' + sc.options.map(o => `${o.key}. ${o.label}`).join(' / ')] : []), action: { a: 'scene', id: sc.id, label: '장면 열기' }, important: true });
    }
    if (i.kind === 'trade-offer') { const t = world.trades[i.trade]; const other = t ? t.teams.find(x => x !== world.userTid) : null; return send(world, { ...base, cat: 'market', from: other ? gmOf(world, other) : { name: '타 구단' }, subject: '트레이드 제안', action: { a: 'nav', v: 'inbox', label: '협상함에서 검토' } }); }
    if (i.kind === 'injury') { const p = world.players[i.pid]; return send(world, { ...base, cat: 'staff', from: { name: '의무팀', role: '메디컬 스태프' }, subject: `부상 보고 — ${p ? p.name : ''}`, body: [i.text, '진단은 추정치이며 실제 결장 기간은 달라질 수 있습니다.'], action: { a: 'nav', v: 'health', label: '건강·의료' } }); }
    if (i.kind === 'owner-review') return send(world, { ...base, cat: 'owner', from: owner(world), subject: '시즌 평가', action: { a: 'nav', v: 'owner', label: '구단주·목표' } });
    if (i.kind === 'rfa-match') return send(world, { ...base, cat: 'player', from: { name: '에이전트', role: 'RFA 오퍼시트' }, subject: 'RFA 오퍼시트 — 매칭 결정 필요', action: { a: 'nav', v: 'fa', label: 'FA 시장' } });
    if (i.kind === 'auction') return send(world, { ...base, cat: 'market', from: { name: '트레이드 시장', role: '영입전' }, subject: '영입전 소식', action: { a: 'nav', v: 'trade', label: '트레이드 센터' } });
    if (i.kind === 'fa-own') return send(world, { ...base, cat: 'player', from: { name: '에이전트 협회', role: 'FA' }, subject: '우리 팀 출신 FA', action: { a: 'nav', v: 'fa', label: 'FA 시장' } });
    if (i.kind === 'locker') return send(world, { ...base, cat: 'staff', from: coach(world), subject: '라커룸 보고' });
    if (i.kind === 'draft') return send(world, { ...base, cat: 'league', from: LEAGUE, subject: '드래프트 안내', action: { a: 'nav', v: 'draft', label: '드래프트·픽 보드' } });
    if (i.kind === 'fired') return send(world, { ...base, cat: 'owner', from: owner(world), subject: '경질 통보', important: true, action: { a: 'nav', v: 'career', label: 'GM 커리어' } });
    return send(world, { ...base, cat: 'staff', from: { name: '프런트 오피스', role: '운영팀' } });
  }
  function mirrorNews(world, n) {
    const ours = (n.teams || []).includes(world.userTid);
    if (!n.important) return;
    if (!ours && n.tag !== 'league') return;
    const text = n.text || '';
    if (/^\[사무국\]|^\[노사\]/.test(text)) return send(world, { cat: 'league', from: LEAGUE, subject: text.replace(/^\[[^\]]+\]\s*/, '').slice(0, 60), body: [text], ref: n.id, important: ours });
    if (!ours) return;
    if (/^\[현지\]/.test(text)) return send(world, { cat: 'city', from: { name: `${world.teams[world.userTid].city} 지역지`, role: '현지 언론' }, subject: text.replace(/^\[[^\]]+\]\s*/, '').slice(0, 60), body: [text], ref: n.id });
    if (/^\[소식통\]|^\[더비\]|^\[시범경기\]/.test(text)) return send(world, { cat: 'media', from: { name: '리그 담당 기자', role: '언론' }, subject: text.replace(/^\[[^\]]+\]\s*/, '').slice(0, 60), body: [text], ref: n.id });
    if (/확장 드래프트|분산 드래프트/.test(text)) return send(world, { cat: 'league', from: LEAGUE, subject: text.replace(/^\[[^\]]+\]\s*/, '').slice(0, 60), body: [text], ref: n.id, action: { a: 'nav', v: 'draft', label: '드래프트·픽 보드' } });
  }
  function letters(world) {
    const mb = box(world), f = mb.flags, t = world.teams[world.userTid]; if (!t) return;
    // season goals from the owner
    const g = t.goals;
    if (g && f.goals !== `${world.userTid}:${g.season}`) {
      f.goals = `${world.userTid}:${g.season}`;
      send(world, { cat: 'owner', from: owner(world), subject: `${G.util.seasonLabel(g.season)} 시즌 목표`, body: [`이번 시즌 목표는 "${g.text}"입니다.`, `목표 승수 ${g.wins}승${g.playoffs ? ', 플레이오프 진출' : ''}. 페이롤 한도는 ${G.util.fmtM(g.budget)}로 정했습니다.`, t.expansion && world.season - t.expansion < 3 ? '창단 초기이니 서두르지 맙시다. 리그가 주는 특례(로터리 우대, 추가 2라운드 픽, 확장팀 예외)를 잘 활용해 주시오.' : '결과로 보여주길 기대합니다.'], action: { a: 'nav', v: 'owner', label: '구단주·목표' } });
    }
    // expansion welcome from the commissioner (once per club)
    if (t.expansion && !f['welcome-' + t.tid]) {
      f['welcome-' + t.tid] = 1;
      const r = G.CBA.rules(world);
      send(world, { cat: 'league', from: LEAGUE, subject: `${t.name} 창단을 환영합니다`, important: true, body: [`${t.city}에 프로농구가 들어선 것을 축하합니다. 신생 구단에는 다음 특례가 적용됩니다(게임 규칙):`, `• 창단 후 첫 두 번의 드래프트: 로터리 진출 시 최하위 팀과 같은 최고 확률(14%)`, `• 첫 두 번의 드래프트: 추가 2라운드 지명권 1장씩(라운드 마지막 순번)`, `• 첫 세 시즌: '확장팀 예외' — 비납세자 MLE 규모(${G.util.fmtM(r.ntmle)})를 한 번 더 사용 가능, 사용 시 1차 에이프런 하드캡`, '확장 드래프트에서는 기존 구단마다 8명이 보호되고 한 구단에서 1명만 지명할 수 있습니다.'], action: world.specialDraft ? { a: 'nav', v: 'draft', label: '확장 드래프트로' } : null });
    }
    // our turn in a special draft
    const sd = world.specialDraft;
    if (sd && !sd.done && sd.order[sd.cursor] === world.userTid && !f['sd-' + sd.id]) {
      f['sd-' + sd.id] = 1;
      send(world, { cat: 'league', from: LEAGUE, subject: `${G.Franchise.KIND_KO[sd.kind]} — 지명 차례`, important: true, body: [`${G.Franchise.KIND_KO[sd.kind]}에서 우리 구단의 지명 차례가 되었습니다. 지명하거나 패스할 때까지 리그 일정은 진행되지 않습니다.`], action: { a: 'nav', v: 'draft', label: '드래프트·픽 보드' } });
    }
    // periodic front-office letters during the regular season (coach every ~30 days, scouts every ~45, owner at mid-season and before the deadline)
    if (world.phase === 'regular' && world.calendar) {
      const st = (world.standingsCache || {})[world.userTid] || { w: 0, l: 0 }, day = world.day, key = world.season;
      const block = Math.floor((day - 25) / 30);
      const elapsed = start => f.sinceSeason === key && start + 5 < f.sinceDay; // periods that ended before the mailbox existed (migrated saves)
      if (day >= 25 && !f[`coach-${key}-${block}`] && !elapsed(25 + block * 30)) {
        f[`coach-${key}-${block}`] = 1;
        const roster = world.teamRoster[world.userTid].map(id => world.players[id]);
        const lines = G.History && G.History.seasonLines ? G.History.seasonLines(world, world.season).filter(x => x.p.tid === world.userTid && x.s.gp >= 5) : [];
        const top = lines.sort((a, b) => b.pg.pts - a.pg.pts)[0];
        const hurt = roster.filter(p => p.injury && p.injury.days > 0);
        const unhappy = roster.filter(p => (p.morale || 50) < 35);
        send(world, { cat: 'staff', from: coach(world), subject: `감독 월간 보고 — ${st.w}승 ${st.l}패`, body: [`현재 ${st.w}승 ${st.l}패입니다.${top ? ` 공격은 ${top.p.name}(경기당 ${top.pg.pts.toFixed(1)}점)이 이끌고 있습니다.` : ''}`, hurt.length ? `부상자: ${hurt.map(p => `${p.name}(${p.injury.days}일)`).join(', ')}. 로테이션 깊이가 걱정입니다.` : '큰 부상 없이 로테이션을 운영하고 있습니다.', unhappy.length ? `출전 시간에 불만이 있는 선수: ${unhappy.map(p => p.name).join(', ')}. 면담이 필요할 수 있습니다.` : '라커룸 분위기는 안정적입니다.'], action: { a: 'nav', v: 'roster', label: '로스터' } });
      }
      const sb = Math.floor((day - 40) / 45);
      if (day >= 40 && !f[`scout-${key}-${sb}`] && !elapsed(40 + sb * 45)) {
        f[`scout-${key}-${sb}`] = 1;
        const b = G.Draft && G.Draft.board ? G.Draft.board(world, world.userTid).slice(0, 3).map(x => world.players[x.id] || x).filter(x => x && x.name) : [];
        if (b.length) send(world, { cat: 'staff', from: { name: '스카우팅 디렉터', role: '스카우트' }, subject: `스카우팅 보고 — ${world.season} 드래프트 보드 상위`, body: [`우리 보드 상위 3명: ${b.map((x, i) => `${i + 1}. ${x.name} (${x.pos}, ${x.origin || ''})`).join(' · ')}`, '보드는 관측치 기준이며, 출장 스카우팅을 보내면 정보 오차를 줄일 수 있습니다.'], action: { a: 'nav', v: 'draft', label: '드래프트·픽 보드' } });
      }
      const dl = world.calendar.tradeDeadline;
      if (day >= dl - 14 && day < dl && !f[`dl-${key}`]) {
        f[`dl-${key}`] = 1;
        const pace = st.w + st.l ? Math.round(st.w / (st.w + st.l) * (world.calendar.games || 82)) : 41;
        const goal = t.goals ? t.goals.wins : 41;
        send(world, { cat: 'owner', from: owner(world), subject: '트레이드 마감 2주 전', important: true, body: [`현재 페이스면 ${pace}승입니다. 목표는 ${goal}승이었소.`, pace >= goal + 3 ? '기회가 왔을 때 잡읍시다. 다만 미래 자산을 몽땅 내주는 건 원치 않소.' : pace <= goal - 6 ? '올해는 냉정하게 봅시다. 나이 든 계약을 정리하고 자산을 모으는 쪽도 고려하시오.' : '무리한 승부수보다 균형 잡힌 판단을 바라오.', `페이롤 한도는 ${G.util.fmtM(t.goals ? t.goals.budget : 0)}입니다.`], action: { a: 'nav', v: 'trade', label: '트레이드 센터' } });
      }
    }
    // development report after the offseason growth step: what the training plans and mentors did
    if (world.phase === 'freeagency' && !f[`devrep-${world.season - 1}`]) {
      f[`devrep-${world.season - 1}`] = 1;
      const rows = world.teamRoster[world.userTid].map(id => world.players[id]).filter(p => (p.devNotes || []).some(n => n.season === world.season - 1));
      if (rows.length) send(world, { cat: 'staff', from: { name: '육성 코치', role: '선수 육성' }, subject: `${G.util.seasonLabel(world.season - 1)} 시즌 뒤 육성 보고`, body: ['지난 시즌 개인 훈련 계획과 멘토링을 받은 선수들의 성장 결과입니다(관측 OVR 변화는 스카우팅 오차를 포함합니다).'].concat(rows.map(p => { const n = p.devNotes.find(x => x.season === world.season - 1); return `• ${p.name}(${p.age - 1}세): ${p.lastDelta >= 0 ? '+' : ''}${p.lastDelta} — ${[n.focus ? '개인 훈련 계획' : null, n.mentor ? `멘토 ${n.mentor}` : null].filter(Boolean).join(', ')} (환경 보너스 +${Math.round(n.envBonus * 100)}%)`; })), action: { a: 'nav', v: 'roster', label: '로스터' } });
    }
    // lottery result
    const d = world.draft;
    if (d && d.year === world.season && d.lottery && !f['lot-' + d.year]) {
      f['lot-' + d.year] = 1;
      const mine = d.lottery.find(x => x.tid === world.userTid);
      const picks = d.order.filter(s => s.owner === world.userTid);
      send(world, { cat: 'league', from: LEAGUE, subject: `${d.year} 드래프트 로터리 결과`, body: [mine ? `우리 구단은 추첨 전 ${mine.pre}순위에서 ${mine.post}순위가 되었습니다${mine.boost ? '(확장팀 우대 확률 적용)' : ''}.` : '우리 구단은 로터리 대상이 아닙니다.', picks.length ? `보유 지명권: ${picks.map(s => `${s.overall}순위${s.note && /추가/.test(s.note) ? '(추가)' : ''}`).join(', ')}` : '이번 드래프트에 보유한 지명권이 없습니다.'], action: { a: 'nav', v: 'draft', label: '드래프트·픽 보드' } });
    }
  }
  function sync(world) {
    if (!world || !world.teams) return;
    if (G.Press) G.Press.sync(world); // v0.33: interviews, articles, fan board
    const mb = box(world);
    const ib = world.inbox || [], fi = [];
    for (let j = ib.length - 1; j >= 0; j--) { const k = num(ib[j].id); if (k <= mb.lastInbox) break; fi.push(ib[j]); } // inbox is append-only: scan back to the last mirrored id
    if (fi.length) { mb.lastInbox = num(fi[0].id); for (const i of fi.reverse()) mirrorInbox(world, i); }
    const fresh = []; for (const n of world.news || []) { const k = num(n.id); if (k > mb.lastNews) fresh.push(n); else break; }
    if (fresh.length) { mb.lastNews = num(fresh[0].id); for (const n of fresh.reverse()) mirrorNews(world, n); }
    seasonSnapshot(world);
    letters(world);
    recap(world);
    offseasonLetter(world);
    planCheck(world);
    replyLetters(world);
    moreLetters(world);
    aftermath(world);
    expire(world);
    checkPromises(world);
  }
  function unread(world) { return box(world).items.filter(m => !m.read && !m.archived).length; }
  function needsReply(world) { return box(world).items.filter(m => m.replies && !m.replied).length; }

  // ------------------------------------------------------------ replies
  // Each reply-able letter carries replyKind + data; HANDLERS apply the chosen answer and return a one-line result.
  const clampT = v => Math.max(0, Math.min(100, v));
  const rel = (world, tid, key, d, note) => { const t = world.teams[tid]; if (!t) return; if (key === world.userTid && G.GMNet) return G.GMNet.log(world, tid, 'mail', note || '편지 답장', d); t.relations = t.relations || {}; t.relations[key] = Math.max(-5, Math.min(5, (t.relations[key] || 0) + d)); };
  const HANDLERS = {
    'bench-rel': (world, m, key, auto) => G.Bench.reply(world, m, key, auto),
    'coach-expiring': (world, m, key, auto) => G.Bench.expiringReply(world, m, key, auto),
    // agent asks about an extension for a player in the last year of his deal
    ext(world, m, key, auto) {
      const p = world.players[m.data.pid]; if (!p || p.tid !== world.userTid) return '선수가 더 이상 우리 소속이 아닙니다.';
      const agent = 'agent:' + p.id;
      if (key === 'A') { rel(world, world.userTid, agent, 2); p.extGoodwill = world.season; p.morale = Math.min(100, (p.morale || 50) + 3); return `에이전트: "좋습니다. 숫자를 보내 주시죠." — 연장 협상 시 선수 측 기대치가 약간 낮아집니다(이번 시즌).`; }
      if (key === 'B') { if ((p.personality.loyalty || 50) < 40) p.morale = Math.max(0, (p.morale || 50) - 3); return auto ? '답장이 없어 에이전트는 "시즌 후 FA에서 보자"는 뜻으로 받아들였습니다.' : '에이전트: "알겠습니다. 시즌이 끝나면 시장에서 이야기하죠."'; }
      rel(world, world.userTid, agent, -3); p.morale = Math.max(0, (p.morale || 50) - 6);
      return `에이전트: "유감이군요. 선수에게 그대로 전하겠습니다." — ${p.name}의 기분과 에이전트 관계가 나빠졌습니다.`;
    },
    // a rival GM asks about one of our players
    inquiry(world, m, key, auto) {
      const p = world.players[m.data.pid], buyer = m.data.buyer, u = world.userTid;
      if (!world.teams[buyer]) return '상대 구단이 더 이상 존재하지 않습니다.';
      if (key === 'A') {
        if (!p || p.tid !== u) return '해당 선수가 이미 우리 팀에 없습니다.';
        if (world.phase === 'regular' && world.day > world.calendar.tradeDeadline) return '트레이드 마감이 지나 협상할 수 없습니다.';
        const rng = G.rngOf(world);
        const t = G.Trade.buildPackage(world, buyer, u, rng, { initiator: buyer, targetPid: p.id });
        if (!t) { rel(world, buyer, u, 1, '문의에 성의 있게 응답'); return `${world.teams[buyer].abbr}: "지금은 맞는 조합을 못 찾겠군요. 나중에 다시 연락하죠."`; }
        t.status = 'awaiting-user'; t.expires = { season: world.season, day: Math.max(0, world.day) + 4 }; t.history.push({ day: world.day, actor: buyer, action: 'propose' });
        G.Trade.reserve(world, t, true);
        world.inbox.push({ id: nextId(world, 'I'), kind: 'trade-offer', trade: t.id, text: `${world.teams[buyer].name}의 ${p.name} 영입 제안 도착 (문의 후속)`, stop: false, day: world.day, season: world.season });
        rel(world, buyer, u, 1, '문의에 응해 협상 시작');
        return `${world.teams[buyer].abbr}가 구체적인 제안을 보냈습니다. 협상함에서 검토하세요.`;
      }
      if (key === 'B') { rel(world, buyer, u, auto ? -1 : 0, auto ? '문의 무응답' : '비매물 통보'); if (!auto && p && p.tid === u) p.morale = Math.min(100, (p.morale || 50) + 3); return auto ? `답장이 없어 ${world.teams[buyer].abbr}는 관심을 접었습니다(관계 소폭 하락).` : `"${p ? p.name : '선수'}는 비매물입니다." — 소식을 들은 선수의 기분이 조금 좋아졌습니다.`; }
      const cand = world.teamRoster[u].map(id => world.players[id]).filter(q => q.id !== m.data.pid && q.contract && q.contract.type !== 'twoway').sort((a, b) => G.Value.playerValue(world, u, a) - G.Value.playerValue(world, u, b)).slice(2, 4);
      for (const q of cand) if (!(world.teams[u].tradeBlock || []).includes(q.id)) G.Market.toggleUserBlock(world, q.id);
      rel(world, buyer, u, 1, '대안 선수 제시');
      return `대안으로 ${cand.map(q => q.name).join(', ')}을(를) 트레이드 블록에 올렸습니다.`;
    },
    // owner: luxury tax question
    'owner-tax'(world, m, key, auto) {
      const t = world.teams[world.userTid], o = t.owner;
      if (key === 'A') { const d = o.taxTolerance >= 0.5 ? 2 : -2; world.gm.ownerTrust = clampT(world.gm.ownerTrust + d); if (d > 0 && t.goals) t.goals.budget = Math.max(t.goals.budget, G.CBA.payroll(world, world.userTid)); return d > 0 ? '구단주: "좋소. 이번 시즌은 지원하겠소." — 예산 한도를 현재 페이롤까지 올렸습니다.' : '구단주: "세금 고지서는 내가 낸다는 걸 잊지 마시오." — 구단주 신뢰 −2'; }
      if (key === 'B') { addPromise(world, { kind: 'tax-cut', due: { season: world.season, day: world.calendar.tradeDeadline + 1 }, text: '트레이드 마감 전 사치세선 아래로 페이롤 정리' }); return '구단주: "마감일에 확인하겠소." — 약속이 기록되었습니다.'; }
      world.gm.ownerTrust = clampT(world.gm.ownerTrust - 1);
      return auto ? '답장이 없자 구단주는 불쾌해했습니다(신뢰 −1).' : '구단주: "흠, 결과로 증명하시오." — 신뢰 −1';
    },
    // owner: the team is far behind its goal
    'owner-slump'(world, m, key, auto) {
      const t = world.teams[world.userTid], o = t.owner;
      if (key === 'A') { addPromise(world, { kind: 'shake', due: { season: world.season, day: Math.min(world.calendar.tradeDeadline, world.day + 20) }, since: world.day, text: '20일 안(마감 전)에 트레이드로 로스터 개편' }); return '구단주: "말한 대로 움직이시오." — 20일 안 트레이드 약속이 기록되었습니다.'; }
      if (key === 'B') { addPromise(world, { kind: 'coach', due: { season: world.season, day: 9999 }, coachId: t.coachId, goal: t.goals ? t.goals.wins : 41, text: '시즌 종료까지 반등(목표 −4승 이내)하거나 감독 교체' }); return '구단주: "시즌이 끝나면 결과를 보겠소." — 반등하거나 감독을 바꾸겠다는 약속이 기록되었습니다.'; }
      const d = o.patience >= 0.5 ? 1 : -2; world.gm.ownerTrust = clampT(world.gm.ownerTrust + (auto ? Math.min(d, -1) : d));
      return d > 0 && !auto ? '구단주: "좋소, 조금 더 기다리겠소."' : '구단주: "인내에도 한계가 있소." — 신뢰 하락';
    },
  };
  // ---- media (A) and players (B)
  const media = w => { w.gm.media = w.gm.media == null ? 50 : w.gm.media; return w.gm; };
  const hype = (w, d) => { const t = w.teams[w.userTid]; t.fanHype = Math.max(0.05, Math.min(1, t.fanHype + d * (0.7 + media(w).media / 170))); };
  const mood = (p, d) => { if (p) p.morale = Math.max(0, Math.min(100, (p.morale || 50) + d)); };
  const chem = (w, d, days = 30) => { const t = w.teams[w.userTid]; t.chemBonus = { v: Math.max(-8, Math.min(8, ((t.chemBonus && t.chemBonus.until >= w.day && t.chemBonus.season === w.season) ? t.chemBonus.v : 0) + d)), season: w.season, until: w.day + days }; if (G.People) G.People.chemistry(w, w.userTid); };
  const ourRoster = w => w.teamRoster[w.userTid].map(id => w.players[id]);
  Object.assign(HANDLERS, {
    jersey(world, m, key) { return G.Legacy ? G.Legacy.jerseyReply(world, m, key) : ''; },
    'lockout-staff'(world, m, key) {
      const t = world.teams[world.userTid], o = t.owner || { taxTolerance: 0.5 };
      if (key === 'A') { t.finances.cash -= 3e6; const d = o.taxTolerance >= 0.5 ? 1 : -1; world.gm.ownerTrust = clampT(world.gm.ownerTrust + d); return `직원들이 고마워합니다. 구단주 신뢰 ${d > 0 ? '+1' : '−1'} (현금 −$3M)`; }
      t.finances.cash += 3e6;
      const sc = G.Scouts ? G.Scouts.ensure(world, world.userTid).slice().sort((a, b) => b.skill - a.skill)[0] : null;
      if (sc && G.hash01('lockout-leave', world.season, sc.id) < 0.5) { const s = G.Scouts.ensure(world, world.userTid); s.splice(s.indexOf(sc), 1); G.Scouts.ensure(world, world.userTid); return `현금 $3M 절감 — 그러나 ${sc.name} 스카우트가 휴직 중 다른 구단으로 떠났습니다.`; }
      return '현금 $3M 절감. 직원 사기는 떨어졌지만 이탈은 없었습니다.';
    },
    'interview-req'(world, m, key) { return G.Press ? G.Press.replyHandler(world, m, key) : ''; },
    'scout-poach'(world, m, key) { return G.Scouts ? G.Scouts.poachReply(world, m, key) : ''; },
    'cba-stance'(world, m, key, auto) { const r = G.CBATalks ? G.CBATalks.stanceReply(world, key) : ''; return auto ? `답장이 없어 균형 입장으로 처리됐습니다. ${r}` : r; },
    'cba-ratify'(world, m, key, auto) { const r = G.CBATalks ? G.CBATalks.ratifyReply(world, key) : ''; return auto ? `답장이 없어 찬성표를 던졌습니다. ${r}` : r; },
    'media-streak'(world, m, key, auto) {
      const win = m.data.win, g = media(world);
      if (key === 'C') { g.media = Math.max(0, g.media - (auto ? 3 : 2)); return auto ? '답이 없자 기사는 "GM 침묵"으로 나갔습니다(언론 관계 −3).' : '"노코멘트." — 언론 관계 −2'; }
      g.media = Math.min(100, g.media + 1);
      if (win && key === 'A') { chem(world, 2); return '"아직 갈 길이 멉니다." — 겸손한 메시지에 라커룸이 차분해졌습니다(케미 +2).'; }
      if (win && key === 'B') { hype(world, 0.03); world.mail.flags.boast = world.season; return '"우승 후보입니다." — 팬 열기가 올랐습니다. 시즌 목표에 못 미치면 실망도 커집니다.'; }
      if (!win && key === 'A') { for (const p of ourRoster(world)) mood(p, 2); return '"선수들을 믿습니다." — 선수단 기분 +2'; }
      for (const p of ourRoster(world)) if ((p.morale || 50) < 55) mood(p, -3);
      hype(world, 0.01); world.mail.flags.changeSignal = world.day;
      return '"변화가 필요합니다." — 팬들은 반겼지만 입지가 불안한 선수들은 동요했습니다. 다른 구단들의 문의가 늘 수 있습니다.';
    },
    'media-rumor'(world, m, key, auto) {
      const p = world.players[m.data.pid], g = media(world);
      if (!p || p.tid !== world.userTid) return '해당 선수는 이미 팀을 떠났습니다.';
      if (key === 'A') { mood(p, 4); p.denied = { season: world.season, day: world.day }; g.media = Math.min(100, g.media + 1); return `"${p.name} 트레이드는 사실무근입니다." — 선수 기분 +4. 15일 안에 트레이드하면 신뢰를 잃습니다.`; }
      if (key === 'B') { mood(p, -5); world.mail.flags.changeSignal = world.day; g.media = Math.min(100, g.media + 1); return '"모든 가능성을 열어 둡니다." — 선수 기분 −5, 타 구단 문의가 늘 수 있습니다.'; }
      g.media = Math.max(0, g.media - (auto ? 3 : 2)); return auto ? '답이 없자 "GM이 부인하지 않았다"는 기사가 나왔습니다(언론 관계 −3).' : '"노코멘트." — 언론 관계 −2';
    },
    'player-vet'(world, m, key) {
      const p = world.players[m.data.pid]; if (!p || p.tid !== world.userTid) return '선수가 더 이상 우리 소속이 아닙니다.';
      if (key === 'A') { p.retireNudge = { season: world.season, d: -0.25 }; mood(p, 4); return `${p.name}: "그 말이 큰 힘이 됩니다. 한 시즌 더 생각해 보겠습니다." — 은퇴 가능성 하락`; }
      if (key === 'B') { p.retireNudge = { season: world.season, d: 0.25 }; chem(world, 2, 60); return `${p.name}: "고맙습니다. 남은 경기를 마지막처럼 뛰겠습니다." — 케미 +2(은퇴 가능성 상승)`; }
      p.retireNudge = { season: world.season, d: -0.15 }; const mr = G.DevProgram.setMentor(world, world.userTid, p.id); if (!mr.ok) { p.mentor = world.season; p.mentorFrac = 0.3; } chem(world, 3, 60); for (const q of ourRoster(world)) if (q.age <= 23 && q.id !== p.id) mood(q, 3);
      return `${p.name}: "젊은 선수들을 돕는 건 저도 원하던 일입니다." — 멘토 역할, 케미 +3, 유망주 기분 +3`;
    },
    'player-dev'(world, m, key) {
      const p = world.players[m.data.pid]; if (!p || p.tid !== world.userTid) return '선수가 더 이상 우리 소속이 아닙니다.';
      const t = world.teams[world.userTid];
      if (key === 'A') { t.roleOverrides = t.roleOverrides || {}; t.roleOverrides[p.id] = (t.roleOverrides[p.id] || 0) + 4; mood(p, 6); return `감독에게 ${p.name}의 출전 비중을 늘리도록 요청했습니다(최종 결정은 감독). 선수 기분 +6`; }
      if (key === 'B') { const r = G.DevProgram.setFocus(world, world.userTid, p.id, true); if (!r.ok) { mood(p, -1); return `훈련 계획을 줄 수 없었습니다: ${r.error}`; } mood(p, p.personality.work >= 60 ? 2 : -1); return `${p.name}에게 개인 훈련 계획을 주었습니다(시즌 뒤 성장에 반영). ${p.personality.work >= 60 ? '선수가 의욕을 보였습니다.' : '선수는 시큰둥한 반응입니다.'}`; }
      mood(p, (p.personality.ego || 50) > 60 ? -6 : -4); return `${p.name}: "...알겠습니다." — 선수 기분 하락`;
    },
    'player-conflict'(world, m, key, auto) {
      const a = world.players[m.data.a], b = world.players[m.data.b];
      if (!a || !b || a.tid !== world.userTid || b.tid !== world.userTid) return '갈등 당사자 중 한 명이 팀을 떠나 문제가 사라졌습니다.';
      if (key === 'A') {
        const ok = G.hash01('mediate', a.id, b.id, world.season) < 0.65;
        if (ok) { mood(a, 3); mood(b, 3); chem(world, 4); return `중재 성공 — ${a.name}과(와) ${b.name}이(가) 화해했습니다. 케미 +4`; }
        mood(a, -2); mood(b, -2); chem(world, -1); return '중재가 실패했습니다. 두 선수 모두 GM이 상대 편을 든다고 느꼈습니다.';
      }
      if (key === 'B') { const [hi, lo] = G.Value.playerValue(world, world.userTid, a) >= G.Value.playerValue(world, world.userTid, b) ? [a, b] : [b, a]; mood(hi, 3); mood(lo, -5); chem(world, 2); return `${lo.name}의 비중을 줄이고 ${hi.name} 중심으로 정리했습니다. 케미 +2, ${lo.name} 기분 −5`; }
      chem(world, -3); return auto ? '아무 조치가 없자 갈등이 라커룸 전체로 번졌습니다(케미 −3).' : '선수들끼리 해결하게 두었습니다. 케미 −3';
    },
  });
  function addPromise(world, pr) { const mb = box(world); (mb.promises = mb.promises || []).push({ id: nextId(world, 'MP'), status: 'open', made: { season: world.season, day: world.day }, ...pr }); }
  function checkPromises(world) {
    const mb = box(world);
    for (const pr of mb.promises || []) {
      if (pr.status !== 'open') continue;
      const due = world.season > pr.due.season || (world.season === pr.due.season && (world.phase !== 'regular' || world.day >= pr.due.day));
      if (!due) continue;
      let kept = false;
      if (pr.kind === 'tax-cut') kept = G.CBA.payroll(world, world.userTid) <= G.CBA.rules(world).tax;
      if (pr.kind === 'coach') { const tt = world.teams[world.userTid], st = (world.standingsCache || {})[world.userTid] || { w: 0, l: 0 }; kept = tt.coachId !== pr.coachId || Math.round(st.w / Math.max(1, st.w + st.l) * ((world.calendar && world.calendar.games) || 82)) >= pr.goal - 4; }
      if (pr.kind === 'shake') kept = (world.ledger || []).some(e => e.kind === 'trade' && e.season === pr.made.season && e.day >= pr.made.day && (e.teams || []).includes(world.userTid));
      pr.status = kept ? 'kept' : 'broken';
      const d = kept ? 3 : -5; world.gm.ownerTrust = clampT(world.gm.ownerTrust + d);
      send(world, { cat: 'owner', from: owner(world), subject: kept ? '약속을 지켜 주었군요' : '약속이 지켜지지 않았소', important: !kept, body: [`약속: ${pr.text}`, kept ? `구단주 신뢰 +${d}` : `구단주 신뢰 ${d}. 다음 약속은 더 신중하게 하시오.`] });
      G.util.ledger(world, 'mail-promise', { promise: pr.kind, kept });
    }
  }
  function reply(world, mailId, key, opts = {}) {
    const m = box(world).items.find(x => x.id === mailId);
    if (!m || !m.replies) return { ok: false, error: '답장할 수 없는 편지입니다.' };
    if (m.replied) return { ok: false, error: '이미 답장했습니다.' };
    const r = m.replies.find(x => x.key === key); if (!r) return { ok: false, error: '선택지가 없습니다.' };
    const result = HANDLERS[m.replyKind] ? HANDLERS[m.replyKind](world, m, key, !!opts.auto) : '';
    m.replied = { key, label: r.label, result, auto: !!opts.auto, delegated: !!opts.delegated, season: world.season, day: world.day }; m.read = !opts.delegated || m.read;
    world.decisions.push({ season: world.season, day: world.day, kind: 'mail', text: `${m.subject} → ${opts.auto ? '무응답(기본 처리)' : r.label}` });
    G.util.ledger(world, 'mail-reply', { mail: m.id, replyKind: m.replyKind, key, auto: !!opts.auto });
    return { ok: true, result };
  }
  function expire(world) {
    for (const m of box(world).items) {
      if (!m.replies || m.replied || !m.expires) continue;
      const past = world.season > m.expires.season || (world.season === m.expires.season && !m.expires.phase && world.phase === 'regular' && world.day > m.expires.day) || (world.season === m.expires.season && m.expires.phase && world.phase !== m.expires.phase);
      if (past) reply(world, m.id, m.defaultKey, { auto: true });
    }
  }
  // generators (hash-based chances: no draw from the simulation RNG)
  function replyLetters(world) {
    const mb = box(world), f = mb.flags, u = world.userTid, t = world.teams[u]; if (!t || world.phase !== 'regular' || !world.calendar) return;
    const day = world.day, S = world.season, exp = d => ({ season: S, day: day + d });
    const roster = world.teamRoster[u].map(id => world.players[id]);
    // 1) agent extension requests (day 15–90, last-year contracts of rotation-level players)
    const extSent = Object.keys(f).filter(k => k.startsWith(`ext-${S}-`)).length;
    let ranked = null; // computed once, only if a candidate needs it (perf v0.30)
    if (day >= 15 && day <= 90 && extSent < 2 && !(f[`extlast-${S}`] && day - f[`extlast-${S}`] < 20)) for (const p of roster) {
      const c = p.contract; if (!c || c.end !== S || p.extension || c.type === 'twoway' || p.age > 33 || f[`ext-${S}-${p.id}`]) continue;
      if (!ranked) { const v = new Map(roster.map(q => [q.id, G.Value.playerValue(world, u, q)])); ranked = roster.slice().sort((a, b) => v.get(b.id) - v.get(a.id)); }
      const rank = ranked.indexOf(p);
      if (rank > 7 || G.hash01('extmail', p.id, S, day) > 0.08) continue;
      f[`ext-${S}-${p.id}`] = 1; f[`extlast-${S}`] = day;
      const ask = G.FA.asking ? G.FA.asking(world, p, S + 1) : null;
      send(world, { cat: 'player', from: { name: `${p.name} 에이전트`, role: '선수 에이전트', pid: p.id }, subject: `${p.name} 연장 계약 논의 요청`, replyKind: 'ext', data: { pid: p.id }, expires: exp(10), defaultKey: 'B',
        body: [`${p.name}은(는) 이번 시즌 뒤 계약이 끝납니다. 선수는 이 팀에 남는 것을 진지하게 생각하고 있습니다.`, ask ? `시장 기대치는 연 ${G.util.fmtM(typeof ask === 'number' ? ask : ask.first || ask.salary || 0)} 안팎입니다(에이전트 주장).` : '', '시즌 중에 이야기를 시작할지, 시즌 뒤 FA에서 볼지 알려 주십시오. 열흘 안에 답이 없으면 후자로 이해하겠습니다.'].filter(Boolean),
        replies: [{ key: 'A', label: '연장 협상을 시작하자', effect: '에이전트 관계 +2, 선수 기분 +3, 이번 시즌 연장 기대치 소폭 하락' }, { key: 'B', label: '시즌 뒤 FA에서 논의하자', effect: '변화 거의 없음(충성도 낮은 선수는 기분 −3)' }, { key: 'C', label: '연장 계획이 없다', effect: '에이전트 관계 −3, 선수 기분 −6' }], action: { a: 'player', id: p.id, label: '선수 카드(연장 협상)' } });
      break;
    }
    // 2) rival GM inquiry about one of our better players (before the deadline, ~every 3–4 weeks)
    const blk = Math.floor(day / 30);
    if (day >= 12 && day < world.calendar.tradeDeadline - 3 && !f[`inq-${S}-${blk}`] && G.hash01('inq', u, S, blk) < (f.changeSignal != null && day - f.changeSignal < 30 ? 0.8 : 0.4)) {
      f[`inq-${S}-${blk}`] = 1;
      const top = roster.filter(p => p.contract && p.contract.type !== 'twoway' && !(p.injury && p.injury.days > 15)).sort((a, b) => G.Value.playerValue(world, u, b) - G.Value.playerValue(world, u, a)).slice(0, 6);
      const p = top[Math.floor(G.hash01('inq-p', u, S, blk) * top.length)];
      const buyers = Object.keys(world.teams).filter(x => x !== u && world.teams[x].strategy !== 'rebuild');
      const buyer = G.GMNet ? G.GMNet.pickWeighted(buyers, x => G.GMNet.callWeight(world, x), G.hash01('inq-b', u, S, blk)) : buyers[Math.floor(G.hash01('inq-b', u, S, blk) * buyers.length)];
      if (p && buyer) send(world, { cat: 'market', from: gmOf(world, buyer), subject: `${p.name}에 대한 문의`, replyKind: 'inquiry', data: { pid: p.id, buyer }, expires: exp(5), defaultKey: 'B',
        body: [`${world.teams[buyer].name}입니다. ${p.name}을(를) 눈여겨보고 있습니다.`, '공식 제안 전에 협상 여지가 있는지 알고 싶습니다. 닷새 안에 답이 없으면 관심을 접겠습니다.'],
        replies: [{ key: 'A', label: '조건을 들어보겠다', effect: '상대가 구체적 트레이드 제안을 보냄(협상함)' }, { key: 'B', label: '비매물이다', effect: '선수 기분 +3, 상대 관계 변화 없음' }, { key: 'C', label: '다른 선수라면 가능하다', effect: '하위 가치 선수 2명을 트레이드 블록에 등록, 상대 관계 +1' }] });
    }
    // 3) owner questions: luxury tax (once a season) and a slump far below the goal (once a season)
    const st = (world.standingsCache || {})[u] || { w: 0, l: 0 }, g = t.goals;
    if (day >= 30 && day < world.calendar.tradeDeadline - 10 && !f[`otax-${S}`] && G.CBA.payroll(world, u) > G.CBA.rules(world).tax) {
      f[`otax-${S}`] = 1;
      send(world, { cat: 'owner', from: owner(world), subject: '사치세에 대해 묻겠소', replyKind: 'owner-tax', expires: exp(7), defaultKey: 'C',
        body: [`페이롤이 사치세선(${G.util.fmtM(G.CBA.rules(world).tax)})을 넘었소. 현재 ${G.util.fmtM(G.CBA.payroll(world, u))}.`, `지금 성적은 ${st.w}승 ${st.l}패요. 이 돈을 쓸 가치가 있는지 GM의 생각을 듣고 싶소.`],
        replies: [{ key: 'A', label: '우승을 위해 감수할 가치가 있다', effect: '구단주의 세금 감수 성향에 따라 신뢰 +2 또는 −2' }, { key: 'B', label: '마감 전까지 세금선 아래로 정리하겠다', effect: '약속: 지키면 신뢰 +3, 못 지키면 −5' }, { key: 'C', label: '현 구조를 유지하겠다', effect: '신뢰 −1' }] });
    }
    if (g && st.w + st.l >= 20 && !f[`oslump-${S}`]) {
      const pace = Math.round(st.w / (st.w + st.l) * (world.calendar.games || 82));
      if (pace <= g.wins - 8) {
        f[`oslump-${S}`] = 1;
        send(world, { cat: 'owner', from: owner(world), subject: '이대로 괜찮은 거요?', replyKind: 'owner-slump', expires: exp(7), defaultKey: 'C',
          body: [`${st.w}승 ${st.l}패, 이 페이스면 ${pace}승이오. 목표는 ${g.wins}승이었소.`, '무엇을 할 생각인지 듣고 싶소.'],
          replies: [{ key: 'A', label: '트레이드로 로스터를 손보겠다', effect: '약속: 20일 안(마감 전) 트레이드 — 지키면 +3, 못 지키면 −5' }, { key: 'B', label: '감독 평가를 엄격히 하겠다', effect: '약속: 시즌 끝까지 반등하거나 감독 교체 — 지키면 +3, 못 지키면 −5' }, { key: 'C', label: '시간이 더 필요하다', effect: '구단주 인내심에 따라 +1 또는 −2' }] });
      }
    }
  }

  function moreLetters(world) {
    const mb = box(world), f = mb.flags, u = world.userTid, t = world.teams[u]; if (!t || world.phase !== 'regular' || !world.calendar) return;
    const day = world.day, S = world.season, exp = d => ({ season: S, day: day + d }), st = (world.standingsCache || {})[u];
    const roster = ourRoster(world);
    const reporter = { name: `${t.city} 지역지 농구 담당 기자`, role: '언론' };
    const recentMedia = f[`mlast-${S}`] != null && day - f[`mlast-${S}`] < 20;
    // A1) streak questions (5+ wins or losses, once per streak)
    if (st && Math.abs(st.streak) >= 6 && !recentMedia && !f[`streak-${S}-${day - Math.abs(st.streak)}`]) {
      f[`streak-${S}-${day - Math.abs(st.streak)}`] = 1; f[`mlast-${S}`] = day;
      const win = st.streak > 0, n = Math.abs(st.streak);
      send(world, { cat: 'media', from: reporter, subject: win ? `${n}연승 — 우승 후보라고 봐도 됩니까?` : `${n}연패 — 해법이 있습니까?`, replyKind: 'media-streak', data: { win }, expires: exp(3), defaultKey: 'C',
        body: [win ? `${t.name}이(가) ${n}연승을 달렸습니다(${st.w}승 ${st.l}패). 팬들은 벌써 우승 이야기를 합니다.` : `${t.name}이(가) ${n}연패에 빠졌습니다(${st.w}승 ${st.l}패). 팬들의 인내심이 바닥나고 있습니다.`, '내일 기사에 GM의 코멘트를 싣고 싶습니다.'],
        replies: win ? [{ key: 'A', label: '아직 갈 길이 멀다', effect: '라커룸 케미 +2' }, { key: 'B', label: '우리는 우승 후보다', effect: '팬 열기 상승(목표 미달 시 실망 증가)' }, { key: 'C', label: '노코멘트', effect: '언론 관계 −2' }]
          : [{ key: 'A', label: '선수들을 믿는다', effect: '선수단 기분 +2' }, { key: 'B', label: '변화가 필요하다', effect: '팬 열기 소폭 상승, 입지 불안 선수 기분 −3, 타 구단 문의 증가' }, { key: 'C', label: '노코멘트', effect: '언론 관계 −2' }] });
      return;
    }
    // A2) trade-rumour question about a player on our block (or with a public request)
    if (!recentMedia && day >= 10 && day < world.calendar.tradeDeadline) {
      const cand = roster.filter(p => ((t.tradeBlock || []).includes(p.id) || (p.tradeRequest && p.tradeRequest.public)) && !f[`rum-${S}-${p.id}`]);
      const p = cand[0];
      if (p && G.hash01('rum', p.id, S, Math.floor(day / 10)) < 0.35) {
        f[`rum-${S}-${p.id}`] = 1; f[`mlast-${S}`] = day;
        send(world, { cat: 'media', from: { name: '전국 매체 NBA 인사이더', role: '언론' }, subject: `${p.name} 트레이드설 확인 요청`, replyKind: 'media-rumor', data: { pid: p.id }, expires: exp(3), defaultKey: 'C',
          body: [`복수의 구단 관계자에 따르면 ${t.abbr}가 ${p.name} 트레이드를 검토 중이라고 합니다.`, '사실입니까? 선수 본인도 기사를 볼 겁니다.'],
          replies: [{ key: 'A', label: '사실무근이다', effect: '선수 기분 +4 — 15일 안에 트레이드하면 신뢰 하락' }, { key: 'B', label: '모든 가능성을 열어 둔다', effect: '선수 기분 −5, 타 구단 문의 증가' }, { key: 'C', label: '노코멘트', effect: '언론 관계 −2' }] });
        return;
      }
    }
    // B1) veteran thinking about retirement (age ≥34, last contract year, after mid-season)
    if (day >= Math.round(world.calendar.regDays * 0.55)) for (const p of roster) {
      if (p.age < 34 || !p.contract || p.contract.end !== S || f[`vet-${S}-${p.id}`]) continue;
      if (G.hash01('vet', p.id, S) > 0.6) { f[`vet-${S}-${p.id}`] = 1; continue; }
      f[`vet-${S}-${p.id}`] = 1;
      send(world, { cat: 'player', from: { name: p.name, role: `선수 · ${p.pos} · ${p.age}세`, pid: p.id }, subject: '시즌이 끝나면 은퇴할까 고민 중입니다', replyKind: 'player-vet', data: { pid: p.id }, expires: exp(10), defaultKey: 'B',
        body: [`단장님, ${p.name}입니다. 몸이 예전 같지 않습니다. 이번 시즌이 마지막일지도 모르겠습니다.`, '구단이 저를 어떻게 생각하는지 듣고 결정하고 싶습니다.'],
        replies: [{ key: 'A', label: '한 시즌 더 함께하자', effect: '은퇴 가능성 하락, 선수 기분 +4' }, { key: 'B', label: '결정을 존중한다', effect: '은퇴 가능성 상승, 라커룸 케미 +2(고별 시즌)' }, { key: 'C', label: '멘토 역할을 맡아 달라', effect: '은퇴 가능성 소폭 하락, 케미 +3, 유망주 기분 +3' }] });
      return;
    }
    // B2) young player asking for development minutes (≤23, low minutes after 20 games, rated potential)
    if (day >= 30) for (const p of roster) {
      if (p.age > 23 || p.contract.type === 'twoway' || f[`dev-${S}-${p.id}`]) continue;
      const line = G.People.seasonLine(world, p);
      if (!line || line.gp < 12 || line.mpg >= 16) continue;
      const pot = G.Scouting.obsPotential ? G.Scouting.obsPotential(world, u, p) : null;
      const potV = pot ? (pot.est || pot.mid || pot) : 70;
      if (typeof potV === 'number' && potV < 70) continue;
      f[`dev-${S}-${p.id}`] = 1;
      send(world, { cat: 'player', from: { name: p.name, role: `선수 · ${p.pos} · ${p.age}세`, pid: p.id }, subject: '성장할 기회를 원합니다', replyKind: 'player-dev', data: { pid: p.id }, expires: exp(8), defaultKey: 'C',
        body: [`단장님, ${p.name}입니다. 평균 ${line.mpg.toFixed(1)}분밖에 못 뛰고 있습니다.`, '코트에서 실수하면서 배우고 싶습니다. 기회를 주실 수 있을까요?'],
        replies: [{ key: 'A', label: '출전 시간을 늘리겠다', effect: '감독에게 비중 확대 요청, 기분 +6' }, { key: 'B', label: '개인 훈련 계획을 주겠다', effect: '근면한 선수면 기분 +2' }, { key: 'C', label: '지금은 기다려라', effect: '기분 −4(자존심 강하면 −6)' }], action: { a: 'player', id: p.id, label: '선수 카드' } });
      return;
    }
    // B3) locker-room conflict reported by the captain (chemistry low)
    const ch = t.chemistry != null ? t.chemistry : 60;
    if (day >= 20 && ch < 55 && !f[`conf-${S}-${Math.floor(day / 40)}`] && G.hash01('conf', u, S, Math.floor(day / 40)) < 0.6) {
      f[`conf-${S}-${Math.floor(day / 40)}`] = 1;
      const rot = roster.filter(p => p.contract.type !== 'twoway').sort((a, b) => (b.personality.ego || 50) - (a.personality.ego || 50));
      const [a, b] = rot; const cap = roster.slice().sort((x, y) => (y.personality.leadership || 50) - (x.personality.leadership || 50))[0];
      if (a && b && cap) send(world, { cat: 'player', from: { name: cap.name, role: '주장' }, subject: `${a.name}와 ${b.name} 사이 문제`, replyKind: 'player-conflict', data: { a: a.id, b: b.id }, expires: exp(6), defaultKey: 'C',
        body: [`단장님, ${cap.name}입니다. 라커룸 분위기가 좋지 않습니다(케미 ${ch}).`, `${a.name}와 ${b.name}이(가) 볼 소유와 역할 문제로 부딪히고 있습니다. 더 커지기 전에 정리가 필요합니다.`],
        replies: [{ key: 'A', label: '내가 직접 중재하겠다', effect: '성공(약 65%) 시 두 선수 기분 +3, 케미 +4 / 실패 시 기분 −2' }, { key: 'B', label: '출전 비중으로 정리하겠다', effect: '핵심 선수 기분 +3, 다른 선수 −5, 케미 +2' }, { key: 'C', label: '선수들끼리 해결하게 두라', effect: '케미 −3' }] });
    }
  }
  // consequences that play out later: boasting before a disappointing season, denying a rumour then trading the player
  function aftermath(world) {
    const f = box(world).flags, u = world.userTid, t = world.teams[u]; if (!t) return;
    if (f.boast && world.phase !== 'regular' && f.boast === world.season && !f[`boastEval-${world.season}`]) {
      f[`boastEval-${world.season}`] = 1;
      const st = (world.standingsCache || {})[u] || { w: 0, l: 0 };
      if (t.goals && st.w < t.goals.wins) { t.fanHype = Math.max(0.05, t.fanHype - 0.04); send(world, { cat: 'media', from: { name: `${t.city} 지역지 칼럼니스트`, role: '언론' }, subject: '"우승 후보"라던 GM의 말은 어디로 갔나', body: [`시즌 중 "우승 후보"를 자처했던 ${t.name}은(는) ${st.w}승에 그쳤다. 팬들의 실망이 크다(팬 열기 하락).`] }); }
    }
    for (const id of Object.keys(world.players)) {
      const p = world.players[id]; if (!p.denied || p.denied.season !== world.season || p.denied.checked) continue;
      if (p.tid !== u && p.transactions.some(x => x.kind === 'trade' && x.from === u && x.season === world.season && x.day >= p.denied.day && x.day - p.denied.day <= 15)) {
        p.denied.checked = true; media(world).media = Math.max(0, media(world).media - 8); t.fanHype = Math.max(0.05, t.fanHype - 0.03); chem(world, -2);
        for (const q of ourRoster(world)) mood(q, -2);
        send(world, { cat: 'media', from: { name: '전국 매체 NBA 인사이더', role: '언론' }, subject: `"사실무근"이라더니 — ${p.name} 트레이드`, important: true, body: [`${t.abbr} GM이 부인한 지 며칠 만에 ${p.name}이(가) 트레이드됐다. 선수단과 언론의 신뢰가 흔들린다.`, '언론 관계 −8, 팬 열기 하락, 선수단 기분 −2'] });
      } else if (world.day - p.denied.day > 15 || world.phase !== 'regular') p.denied.checked = true;
    }
  }

  // ------------------------------------------------------------ season recap: four closing letters + a GM report card
  const GRADES = ['A', 'B', 'C', 'D', 'F'];
  const gradeBy = (v, cuts) => { for (let i = 0; i < cuts.length; i++) if (v >= cuts[i]) return GRADES[i]; return 'F'; };
  function seasonSnapshot(world) {
    const f = box(world).flags, S = world.season, t = world.teams[world.userTid];
    if (world.phase === 'regular' && !f[`s0-${S}`] && t) f[`s0-${S}`] = { trust: world.gm.ownerTrust, hype: +t.fanHype.toFixed(3), media: media(world).media, tid: world.userTid };
  }
  function reportCard(world) {
    const S = world.season, u = world.userTid, t = world.teams[u], mb = box(world), f = mb.flags;
    const st = (world.standingsCache || {})[u] || { w: 0, l: 0 }, games = (world.calendar && world.calendar.games) || 82;
    const goal = t.goals ? t.goals.wins : 41, wins82 = Math.round(st.w / Math.max(1, st.w + st.l) * 82), goal82 = Math.round(goal * 82 / games);
    const po = world.playoffs, rounds = po ? po.rounds.filter(r => r.some(x => x.hi === u || x.lo === u)).length : 0;
    const champ = po && po.champion === u;
    const poText = champ ? '우승' : rounds >= 4 ? '파이널 진출' : rounds === 3 ? '컨퍼런스 결승' : rounds === 2 ? '2라운드' : rounds === 1 ? '1라운드' : '플레이오프 탈락';
    let perf = gradeBy(wins82 - goal82, [5, 0, -5, -10]);
    if ((t.goals && t.goals.playoffs && rounds === 0) && perf < 'D') perf = GRADES[Math.min(4, GRADES.indexOf(perf) + 1)];
    if (rounds >= 2 && perf > 'A') perf = GRADES[Math.max(0, GRADES.indexOf(perf) - 1)];
    const pay = G.CBA.payroll(world, u), budget = t.goals ? t.goals.budget : pay;
    const fin = (t.finances.history || []).filter(x => x.season === S && !x.note).slice(-1)[0] || {};
    const money = gradeBy(-(pay / Math.max(1, budget) - 1), [0, -0.05, -0.1, -0.2]);
    const letters = mb.items.filter(m => m.replies && m.season === S && m.replied);
    const answered = letters.filter(m => !m.replied.auto).length, auto = letters.length - answered;
    const comm = letters.length ? gradeBy(answered / letters.length, [0.9, 0.75, 0.5, 0.25]) : '—';
    const prs = (mb.promises || []).filter(p => p.made.season === S && p.status !== 'open');
    const kept = prs.filter(p => p.status === 'kept').length;
    const prom = prs.length ? (kept === prs.length ? 'A' : gradeBy(kept / prs.length, [2, 0.67, 0.5, 0.01])) : '—';
    const chemV = G.People ? G.People.chemistry(world, u) : 60, chemG = gradeBy(chemV, [70, 60, 50, 40]);
    const medV = media(world).media, medG = gradeBy(medV, [65, 55, 45, 35]);
    const rows = [
      { k: '성적', grade: perf, detail: `${st.w}승 ${st.l}패 (목표 ${goal}승) · ${poText}` },
      { k: '재정', grade: money, detail: `페이롤 ${G.util.fmtM(pay)} / 예산 ${G.util.fmtM(budget)}${fin.tax ? ` · 사치세 ${G.util.fmtM(fin.tax)}` : ''}` },
      { k: '소통', grade: comm, detail: letters.length ? `답장 필요 편지 ${letters.length}통 중 직접 답장 ${answered}, 무응답 ${auto}` : '답장이 필요한 편지가 없었음' },
      { k: '약속', grade: prom, detail: prs.length ? `구단주와의 약속 ${prs.length}건 중 ${kept}건 이행` : '이번 시즌 약속 없음' },
      { k: '라커룸', grade: chemG, detail: `케미 ${chemV}` },
      { k: '언론', grade: medG, detail: `언론 관계 ${Math.round(medV)}/100` },
    ];
    const pts = rows.filter(r => r.grade !== '—').map(r => 4 - GRADES.indexOf(r.grade));
    const gpa = pts.reduce((a, b) => a + b, 0) / Math.max(1, pts.length);
    const overall = gpa >= 3.5 ? 'A' : gpa >= 2.75 ? 'B' : gpa >= 2 ? 'C' : gpa >= 1.25 ? 'D' : 'F';
    const s0 = f[`s0-${S}`] && f[`s0-${S}`].tid === u ? f[`s0-${S}`] : null;
    const trades = (world.ledger || []).filter(e => e.kind === 'trade' && e.season === S && (e.teams || []).includes(u)).length;
    const aw = (world.history.awards.find(a => a.season === S) || { list: [] }).list.filter(x => x.tid === u);
    return { season: S, tid: u, rows, gpa: +gpa.toFixed(2), overall, st, goal, rounds, champ, poText, s0, trades, aw, answered, auto, kept, promises: prs.length };
  }
  function recap(world) {
    const mb = box(world), f = mb.flags, S = world.season, u = world.userTid, t = world.teams[u];
    if (!t || world.phase !== 'draft' || f[`recap-${S}`] || world.gm.fired) return;
    f[`recap-${S}`] = 1;
    const c = reportCard(world);
    (world.gm.reportCards = world.gm.reportCards || []).push({ season: S, tid: u, overall: c.overall, gpa: c.gpa, rows: c.rows.map(r => ({ k: r.k, grade: r.grade })) });
    const o = owner(world), trust = world.gm.ownerTrust;
    const dTrust = c.s0 ? Math.round(trust - c.s0.trust) : null, dHype = c.s0 ? Math.round((t.fanHype - c.s0.hype) * 100) : null;
    const good = c.rows[0].grade <= 'B';
    send(world, { cat: 'owner', from: o, subject: `${G.util.seasonLabel(S)} 시즌을 돌아보며`, important: true, body: [
      `${c.st.w}승 ${c.st.l}패, ${c.poText}. 목표는 ${c.goal}승이었소. ${c.champ ? '우승 트로피를 이 도시에 가져다준 것에 감사하오.' : good ? '기대에 걸맞은 시즌이었소.' : '솔직히 실망스러운 결과요.'}`,
      `${dTrust == null || Math.abs(dTrust) < 3 ? '자네에 대한 내 생각은 시즌 초와 크게 다르지 않소' : dTrust > 0 ? (dTrust >= 10 ? '시즌 초보다 자네를 훨씬 믿게 됐소' : '시즌 초보다 자네를 조금 더 믿게 됐소') : (dTrust <= -10 ? '시즌 초보다 자네에 대한 믿음이 크게 흔들렸소' : '시즌 초보다 자네에 대한 믿음이 조금 줄었소')}. 지금은 ${G.Text.toneWord('trust', trust)} 단계요.`, // v0.84: words, not the trust number
      c.promises ? `올해 나와 한 약속 ${c.promises}건 중 ${c.kept}건을 지켰소.${c.kept < c.promises ? ' 지키지 못한 약속은 기억하고 있소.' : ''}` : '',
      `다음 시즌 목표는 오프시즌이 끝나면 따로 보내겠소.`].filter(Boolean), action: { a: 'nav', v: 'owner', label: '구단주·목표' } });
    const lines = G.History.seasonLines(world, S).filter(x => x.p.tid === u && x.s.gp >= 20).sort((a, b) => b.pg.pts - a.pg.pts);
    const hurt = (world.teamRoster[u] || []).map(id => world.players[id]).filter(p => (p.injuries || []).some(i => i.season === S && (i.days || 0) >= 20));
    send(world, { cat: 'staff', from: coach(world), subject: '감독 시즌 결산', body: [
      lines[0] ? `팀의 중심은 ${lines[0].p.name}(${lines[0].pg.pts.toFixed(1)}점)이었습니다.${lines[1] ? ` ${lines[1].p.name}(${lines[1].pg.pts.toFixed(1)}점)이 뒤를 받쳤습니다.` : ''}` : '',
      hurt.length ? `장기 부상자(20일 이상): ${hurt.map(p => p.name).join(', ')}. 로테이션 운영이 쉽지 않았습니다.` : '큰 장기 부상 없이 시즌을 치렀습니다.',
      c.aw.length ? `수상: ${c.aw.map(x => `${x.name} ${x.award}`).join(', ')}.` : '',
      `라커룸 케미는 ${c.rows[4].detail.replace('케미 ', '')}입니다. ${c.rows[4].grade <= 'B' ? '선수들이 서로를 믿고 있습니다.' : '여름 동안 분위기를 다잡아야 합니다.'}`].filter(Boolean), action: { a: 'nav', v: 'roster', label: '로스터' } });
    const cap = (world.teamRoster[u] || []).map(id => world.players[id]).sort((a, b) => (b.personality.leadership || 50) - (a.personality.leadership || 50))[0];
    if (cap) send(world, { cat: 'player', from: { name: cap.name, role: '주장', pid: cap.id }, subject: '주장으로서 한마디', body: [
      c.champ ? '단장님, 우리가 해냈습니다. 이 팀의 일원이라 자랑스럽습니다.' : c.rounds >= 2 ? '좋은 시즌이었지만 아직 배고픕니다.' : c.rounds ? '플레이오프에서 더 오래 버티고 싶었습니다.' : '이번 시즌은 선수들 모두 아쉬움이 큽니다.',
      c.answered + c.auto ? (c.auto > c.answered ? '솔직히 말씀드리면, 선수들의 편지에 답이 없을 때가 많아 서운해하는 동료들이 있었습니다.' : '선수들 이야기에 귀 기울여 주셔서 라커룸이 단단해졌습니다.') : '',
      `다음 시즌 ${c.rows[4].grade <= 'B' ? '이 분위기를 이어 가겠습니다.' : '라커룸을 다시 하나로 묶겠습니다.'}`].filter(Boolean) });
    send(world, { cat: 'media', from: { name: `${t.city} 지역지 칼럼니스트`, role: '언론' }, subject: `[시즌 총평] ${t.name}, ${c.poText} — GM 평점 ${c.overall}`, body: [
      `${t.name}은(는) ${c.st.w}승 ${c.st.l}패로 시즌을 마쳤다(${c.poText}). 시즌 중 거래 ${c.trades}건.`,
      dHype != null ? `팬 열기는 시즌 전보다 ${dHype >= 0 ? '+' : ''}${dHype} 변했다.` : '',
      c.rows[5].grade <= 'B' ? '프런트는 언론과 비교적 열린 관계를 유지했다.' : '프런트는 언론과 거리를 두었다. 침묵은 종종 추측을 낳는다.',
      `본지 평가: 성적 ${c.rows[0].grade} · 재정 ${c.rows[1].grade} · 소통 ${c.rows[2].grade} · 라커룸 ${c.rows[4].grade}.`].filter(Boolean) });
    send(world, { cat: 'staff', from: { name: '프런트 오피스 분석팀', role: '구단 내부 평가' }, subject: `GM 성적표 — ${G.util.seasonLabel(S)} · 종합 ${c.overall}`, important: true,
      body: [`종합 ${c.overall} (평점 ${c.gpa.toFixed(2)}/4.0). 항목별 근거는 아래 표와 같습니다. 구단주 평가(신뢰도)와는 별개인 내부 참고 지표입니다.`], card: { rows: c.rows, overall: c.overall, gpa: c.gpa }, action: { a: 'nav', v: 'career', label: 'GM 커리어(역대 성적표)' } });
    G.util.ledger(world, 'report-card', { season: S, overall: c.overall, gpa: c.gpa });
  }

  HANDLERS.offseason = function (world, m, key, auto) {
    const t = world.teams[world.userTid], o = t.owner, S = m.data.next;
    const plan = { A: 'contend', B: 'retool', C: 'rebuild', D: null }[key];
    world.gm.plan = { season: S, plan, chosen: !auto };
    if (!plan) return auto ? '답이 없자 구단주는 "내가 정하겠소"라고 했습니다. 다음 시즌 목표는 구단주 판단으로 정해집니다.' : '구단주가 직접 방향을 정합니다.';
    let d = 1, note = '';
    if (plan === 'rebuild' && o.winDesire >= 0.65) { d = -3; note = ' 우승 욕심이 큰 구단주는 리빌딩 계획이 달갑지 않습니다.'; }
    if (plan === 'contend' && o.taxTolerance < 0.4) { d = -1; note = ' 지출에 보수적인 구단주라 예산은 늘지 않습니다.'; }
    world.gm.ownerTrust = clampT(world.gm.ownerTrust + d);
    return `${{ contend: '우승 도전', retool: '경쟁력 유지', rebuild: '리빌딩' }[plan]} 계획이 다음 시즌 목표·예산에 반영됩니다(신뢰 ${d > 0 ? '+' : ''}${d}).${note}`;
  };
  function offseasonLetter(world) {
    const f = box(world).flags, S = world.season, t = world.teams[world.userTid];
    if (!t || world.phase !== 'draft' || f[`plan-${S}`] || world.gm.fired) return;
    f[`plan-${S}`] = 1;
    const st = (world.standingsCache || {})[world.userTid] || { w: 0, l: 0 };
    const core = (world.teamRoster[world.userTid] || []).map(id => world.players[id]).sort((a, b) => G.Value.playerValue(world, world.userTid, b) - G.Value.playerValue(world, world.userTid, a)).slice(0, 5);
    const age = core.length ? (core.reduce((a, p) => a + p.age, 0) / core.length).toFixed(1) : '—';
    send(world, { cat: 'owner', from: owner(world), subject: `${G.util.seasonLabel(S + 1)} 오프시즌 방향을 정합시다`, replyKind: 'offseason', data: { next: S + 1 }, expires: { season: S, day: 9999, phase: 'draft' }, defaultKey: 'D',
      body: [`${st.w}승 ${st.l}패로 시즌을 마쳤소. 핵심 5명 평균 나이는 ${age}세요.`, '드래프트와 FA 전에 다음 시즌 방향을 정해 두고 싶소. 선택에 따라 목표 승수와 예산이 달라질 것이오.', '드래프트가 끝날 때까지 답이 없으면 내가 정하겠소.'],
      replies: [{ key: 'A', label: '우승에 도전하자 (윈나우)', effect: '목표 50승대·플레이오프 필수, 예산 +8%(구단주가 세금을 감수할 때)' }, { key: 'B', label: '경쟁력을 유지하자', effect: '목표 41승 안팎·플레이오프 필수, 예산 유지' }, { key: 'C', label: '리빌딩하자', effect: '목표 28승 안팎·유망주 성장 평가, 예산 −8% (우승 욕심 큰 구단주는 신뢰 −3)' }, { key: 'D', label: '구단주께 맡기겠다', effect: '구단주가 구단 상황을 보고 결정' }] });
  }

  // the owner checks right after the trade deadline whether the club is run the way the GM planned in the off-season
  function planCheck(world) {
    const f = box(world).flags, S = world.season, u = world.userTid, t = world.teams[u], plan = world.gm.plan;
    if (!t || world.phase !== 'regular' || !world.calendar || world.day <= world.calendar.tradeDeadline || f[`pcheck-${S}`]) return;
    if (!plan || plan.season !== S || !plan.plan || !plan.chosen || plan.plan === 'retool') return;
    f[`pcheck-${S}`] = 1;
    const st = (world.standingsCache || {})[u] || { w: 0, l: 0 }, games = world.calendar.games || 82;
    const pace = Math.round(st.w / Math.max(1, st.w + st.l) * games), goal = t.goals ? t.goals.wins : 41;
    const trades = (world.ledger || []).filter(e => e.kind === 'trade' && e.season === S && (e.teams || []).includes(u));
    const lines = [], deltas = [];
    if (plan.plan === 'contend') {
      lines.push(`우승 도전을 하겠다고 했소. 지금 페이스는 ${pace}승, 목표는 ${goal}승이오.`);
      deltas.push(pace >= goal - 4 ? 2 : -2);
      const pay = G.CBA.payroll(world, u), budget = t.goals ? t.goals.budget : pay;
      if (pay < budget * 0.85 && !trades.length) { lines.push(`그런데 예산의 ${Math.round(pay / budget * 100)}%만 쓰고 마감까지 거래도 없었소. 말과 행동이 다르군.`); deltas.push(-1); }
      else if (trades.length) lines.push(`마감 전 거래 ${trades.length}건 — 승부를 걸겠다는 의지는 보였소.`);
    } else {
      const gaveFirsts = trades.reduce((n, e) => n + Object.entries((e.dest || {})).filter(([id, to]) => id.startsWith('K') && /-1-/.test(id) && to !== u).length, 0);
      const lines23 = G.History.seasonLines(world, S).filter(x => x.p.tid === u);
      const totMin = lines23.reduce((a, x) => a + x.s.min, 0), youngMin = lines23.filter(x => x.p.age <= 23).reduce((a, x) => a + x.s.min, 0);
      const share = totMin ? youngMin / totMin : 0;
      lines.push(`리빌딩을 하겠다고 했소. 23세 이하 선수들의 출전 비중은 ${Math.round(share * 100)}%요.`);
      deltas.push(share >= 0.25 ? 2 : -1);
      if (gaveFirsts) { lines.push(`그런데 1라운드 지명권 ${gaveFirsts}장을 내줬소. 리빌딩하는 팀이 할 일은 아니오.`); deltas.push(-3); }
    }
    const d = deltas.reduce((a, b) => a + b, 0);
    world.gm.ownerTrust = clampT(world.gm.ownerTrust + d);
    lines.push(`구단주 신뢰 ${d >= 0 ? '+' : ''}${d}.`);
    send(world, { cat: 'owner', from: owner(world), subject: `오프시즌 계획 점검 — ${plan.plan === 'contend' ? '우승 도전' : '리빌딩'}`, important: d < 0, body: lines, action: { a: 'nav', v: 'owner', label: '구단주·목표' } });
    G.util.ledger(world, 'plan-check', { plan: plan.plan, delta: d });
  }

  G.Mail = { CATS, LIGHT, mailLevel, stopsFor, send, sync, unread, needsReply, reply, box, HANDLERS, reportCard };
})(globalThis.NBAGM = globalThis.NBAGM || {});
