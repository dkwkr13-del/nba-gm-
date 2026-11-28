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
    }
    return world.mail;
  }
  function send(world, m) {
    const mb = box(world);
    const msg = { id: nextId(world, 'M'), season: world.season, day: world.day, phase: world.phase, read: false, star: false, archived: false, cat: m.cat || 'league', from: m.from || { name: CATS[m.cat] || '리그' }, subject: m.subject, body: m.body || [], action: m.action || null, important: !!m.important, ref: m.ref || null };
    mb.items.push(msg);
    if (mb.items.length > MAX) { const keep = mb.items.filter(x => x.star || !x.read); const old = mb.items.filter(x => !x.star && x.read); mb.items = old.slice(old.length - Math.max(0, MAX - keep.length)).concat(keep).sort((a, b) => num(a.id) - num(b.id)); }
    return msg;
  }
  const owner = w => { const t = w.teams[w.userTid]; return { name: t && t.owner ? t.owner.name : '구단주', role: '구단주', tid: w.userTid }; };
  const gmOf = (w, tid) => { const t = w.teams[tid]; const g = t && w.gms && w.gms[t.gmId]; return { name: g ? g.name : `${t ? t.abbr : tid} 프런트`, role: `${t ? t.name : tid} 단장`, tid }; };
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
    const mb = box(world);
    const ib = world.inbox || [], fi = [];
    for (let j = ib.length - 1; j >= 0; j--) { const k = num(ib[j].id); if (k <= mb.lastInbox) break; fi.push(ib[j]); } // inbox is append-only: scan back to the last mirrored id
    if (fi.length) { mb.lastInbox = num(fi[0].id); for (const i of fi.reverse()) mirrorInbox(world, i); }
    const fresh = []; for (const n of world.news || []) { const k = num(n.id); if (k > mb.lastNews) fresh.push(n); else break; }
    if (fresh.length) { mb.lastNews = num(fresh[0].id); for (const n of fresh.reverse()) mirrorNews(world, n); }
    letters(world);
  }
  function unread(world) { return box(world).items.filter(m => !m.read && !m.archived).length; }

  G.Mail = { CATS, send, sync, unread, box };
})(globalThis.NBAGM = globalThis.NBAGM || {});
