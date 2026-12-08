// v0.33 views: press & fans (interviews, articles, fan board, pledges) and visual blocks for roster, trade and FA.
(function (G) {
  'use strict';
  const UI = G.UI, S = UI.S, esc = UI.esc, V = UI.views;
  const C = UI.c;
  const { fmtM, seasonLabel, clamp } = G.util;
  const CBA = G.CBA, P = G.Players;
  const W = () => UI.world();
  const art = () => UI.art;
  // v0.79: numbers only in truth mode; in normal play an answer shows how people reacted (after the fact), never a preview
  const effNum = (eff, o) => Object.entries(eff || {}).filter(([k, v]) => v && G.Press.EFF_KO[k]).map(([k, v]) => { const sp = k === 'star' && o && o.starPid && W().players[o.starPid]; return `${C.chip(`${sp ? esc(sp.name) + ' 신뢰' : G.Press.EFF_KO[k]} ${v > 0 ? '+' : '−'}${Math.abs(v)}`, v > 0 ? 'good' : 'bad')}`; }).join('');
  const REACT = { fan: ['팬들이 반겼다', '팬들이 실망했다'], media: ['기자들 반응이 괜찮았다', '기자들이 불편해했다'], owner: ['구단주가 흡족해했다', '구단주 측이 언짢아했다'], team: ['라커룸 반응이 좋았다', '라커룸이 술렁였다'] };
  const effChips = (eff, o, mode = 'after') => {
    if (UI.truth()) return effNum(eff, o);
    if (mode === 'preview') return '';
    if (mode === 'stakes') { const ks = Object.keys(eff || {}).filter(k => eff[k] && G.Press.EFF_KO[k]); return ks.length ? `<span class="note">${ks.map(k => G.Press.EFF_KO[k]).join('·')}</span>` : '—'; }
    return Object.entries(eff || {}).filter(([k, v]) => v).map(([k, v]) => { const sp = k === 'star' && o && o.starPid && W().players[o.starPid]; const t = sp ? `${sp.name}이(가) ${v > 0 ? '반겼다' : '서운해했다'}` : REACT[k] ? REACT[k][v > 0 ? 0 : 1] : null; return t ? `${C.chip(`${esc(t)}`, v > 0 ? 'good' : 'bad')}` : ''; }).join('');
  };
  const when = (w, x) => { try { return x.day >= 0 && ['regular', 'playin', 'playoffs'].includes(x.phase) ? UI.korDate(G.Season.dateOf(w, x.day)) : `${seasonLabel(x.season)} ${G.Game.PHASE_KO[x.phase] || ''}`; } catch (e) { return ''; } };

  // ---------------- Press & fans
  V.press = w => {
    G.Mail.sync(w);
    const Pr = G.Press.box(w), iv = G.Press.open(w), tab = S.pressTab || (iv ? 'interview' : 'articles');
    const openPl = Pr.pledges.filter(p => p.status === 'open');
    const media = w.gm.media == null ? 50 : Math.round(w.gm.media);
    const tabs = [['interview', `인터뷰${iv ? ' ●' : ''}`], ['articles', '기사'], ['board', '팬 게시판'], ['pledges', `공약${openPl.length ? ` (${openPl.length})` : ''}`], ['trades', `트레이드 스토리${(w.tradeStories || []).length ? ` (${w.tradeStories.length})` : ''}`]];
    let body = '';
    if (tab === 'interview') {
      const past = Pr.interviews.filter(x => x.status !== 'open').slice().reverse().slice(0, 8);
      body = iv ? interviewPanel(w, iv) : `<section class="panel"><p class="note">진행 중인 인터뷰 요청이 없습니다. 감독 선임·트레이드·대형 FA 계약·개막·트레이드 마감·시즌 종료 뒤에 기자들이 찾아옵니다.</p></section>`;
      body += past.length ? `${C.panel(`지난 인터뷰`, `<div class="tw"><table><tbody>${past.map(x => `<tr><td>${esc(when(w, x))}</td><td>${esc(x.outlet)}</td><td>${esc(G.Press.TOPIC_KO[x.topic] || x.topic)}</td><td>${x.status === 'done' ? x.answers.map(a => `${C.chip(`${esc(a.tag)}`)}`).join(' ') : `${C.chip(`${x.status === 'declined' ? '거절' : '입장문'}`, x.status === 'declined' ? 'bad' : '')}`}</td></tr>`).join('')}</tbody></table></div>`)}` : '';
    } else if (tab === 'articles') {
      const list = Pr.articles.slice().reverse();
      body = list.length ? `<div class="articles">${list.map(a => `<article class="news-card ${a.tone}"><div class="nc-k">${esc(a.outlet)} · ${esc(a.reporter)} 기자 · ${esc(when(w, a))}</div><h3>${esc(a.headline)}</h3>${a.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>`).join('')}</div>` : '<section class="panel"><p class="note">아직 기사가 없습니다.</p></section>';
    } else if (tab === 'board') {
      const list = Pr.posts.slice().reverse().slice(0, 60);
      body = list.length ? `<section class="panel board">${list.map(p => `<div class="post">${UI.person('fan-' + p.handle, { size: 32 })}<div class="post-b"><div class="post-h"><b>${esc(p.handle)}</b><span class="note">${esc(when(w, p))}</span></div><div>${esc(p.text)}</div></div><span class="likes" aria-label="공감 ${p.likes}">♥ ${p.likes}</span></div>`).join('')}</section>` : '<section class="panel"><p class="note">게시글이 없습니다.</p></section>';
    } else if (tab === 'trades') {
      body = tradeStories(w);
    } else {
      body = Pr.pledges.length ? `<div class="tw"><table><thead><tr><th>공약</th><th>발언</th><th>시점</th><th>상태</th><th>걸린 것 (지키면 / 못 지키면)</th></tr></thead><tbody>${Pr.pledges.slice().reverse().map(p => `<tr><td>${esc(p.text)}</td><td class="note">"${esc(p.quote)}"</td><td>${esc(when(w, p))}</td><td>${C.chip(`${p.status === 'kept' ? '이행' : p.status === 'broken' ? '불이행' : '진행 중'}`, p.status === 'kept' ? 'good' : p.status === 'broken' ? 'bad' : 'warn')}</td><td>${effChips(p.ok, null, 'stakes')} / ${effChips(p.fail, null, 'stakes')}</td></tr>`).join('')}</tbody></table></div>` : '<section class="panel"><p class="note">공약이 없습니다. 인터뷰에서 "우승 공약"처럼 약속하는 답을 고르면 여기에 기록되고, 때가 되면 지켰는지 평가됩니다.</p></section>';
    }
    return `${UI.head('언론·팬', '기자 인터뷰, 기사, 팬 게시판, 공약. 답변은 팬 여론·언론 관계·구단주 신뢰·선수단 분위기에 바로 반영됩니다.')}
      <div class="kpis">${C.kpi(`팬 여론`, `${G.Press.fanMood(w)}`, `관중·수입에 반영`)}${C.kpi(`언론 관계`, `${UI.tone('media', media)}`, `기사 논조`)}${C.kpi(`구단주 신뢰`, `${UI.tone('trust', w.gm.ownerTrust)}`)}${C.kpi(`에이전트들의 시선`, `${faRep(w)}`, `기사·공약 이력이 FA 협상에 미치는 영향`)}${C.kpi(`진행 중 공약`, `${openPl.length}`, `이행 ${Pr.pledges.filter(p => p.status === 'kept').length} · 불이행 ${Pr.pledges.filter(p => p.status === 'broken').length}`)}</div>
      ${C.seg(tabs, tab, 'press-tab')}${body}`;
  };
  function tradeStories(w) {
    const S = (w.tradeStories || []).slice().reverse();
    if (!S.length) return '<section class="panel"><p class="note">우리 구단이 트레이드를 하면 여기에 이야기가 쌓입니다: 당일 전문가 성적표, 합류·작별 소감, 친정 맞대결, 30일 뒤와 시즌마다(최대 3번) 실제 기록으로 다시 매기는 성적표.</p></section>';
    const nm = id => (w.players[id] || {}).name || G.Trade.assetName(w, id);
    const gc = g => g.startsWith('A') ? 'good' : g.startsWith('B') ? '' : g.startsWith('C') ? 'warn' : 'bad';
    return S.map(st => {
      const hist = [`${C.chip(`당일 ${esc(st.initGrade)}`, gc(st.initGrade))}`].concat(st.reviews.map(r => `<span class="chip ${gc(r.grade)}" title="${r.games}경기 · 받은 선수 기여 ${r.gotGs} / 보낸 선수 ${r.sentGs}">${esc(r.label)} ${esc(r.grade)}</span>`)).join(' → ');
      const mt = st.meetings.filter(m => m.first || m.big).slice(-6);
      return `${C.panel(`${esc(G.util.seasonLabel(st.season))} · ${esc(st.partners.map(t => w.teams[t] ? w.teams[t].abbr : t).join('·'))}와 트레이드`, `
        <p>받음: <b>${esc(st.got.concat(st.picksGot).map(nm).join(', ') || '없음')}</b> · 보냄: ${esc(st.sent.concat(st.picksSent).map(nm).join(', ') || '없음')}</p>
        <p>${hist}</p>
        ${st.events.length ? `<ul class="note">${st.events.slice(-8).map(e => `<li>${esc(e.text)}</li>`).join('')}</ul>` : ''}
        ${mt.length ? `<div class="tw"><table><thead><tr><th>친정 맞대결</th><th>상대</th><th>기록</th><th>결과</th></tr></thead><tbody>${mt.map(m => `<tr><td>${esc(nm(m.pid))}${m.first ? (' ' + C.chip('첫 만남')) : ''}${m.big ? (' ' + C.chip('폭발', 'warn')) : ''}</td><td>${esc(w.teams[m.vs] ? w.teams[m.vs].abbr : m.vs)}</td><td>${m.pts}점 ${m.reb}리바 ${m.ast}어시</td><td>${m.won ? '승' : '패'}</td></tr>`).join('')}</tbody></table></div>` : ''}
      `, { tools: `${C.chip(`현재 ${esc(st.grade)}`, gc(st.grade))}` })}`;
    }).join('') + '<p class="note">당일 성적표는 리그 시장가(다른 구단들이 실제로 낼 가격) 기준, 재평가는 트레이드 뒤 받은 선수와 보낸 선수의 게임 스코어 합계를 경기 수만큼 섞은 값입니다(설계값).</p>';
  }
  function faRep(w) { const f = G.Press.faFactor(w, { personality: { family: 50, winning: 50 } }, w.userTid); const pct = f.v / 0.7 * 100; if (!UI.truth()) return pct >= 2 ? '호의적' : pct > -2 ? '무난함' : '경계'; return `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`; }
  function interviewPanel(w, iv) {
    const qi = iv.answers.length, q = iv.qs[qi];
    const chat = iv.answers.map((a, i) => `<div class="bubble q">${UI.person('rep-' + iv.reporter, { kind: 'media', size: 30 })}<div><div class="note">${esc(iv.reporter)} 기자 · ${i + 1}/${iv.qs.length}</div>${esc(iv.qs[i].q)}</div></div><div class="bubble a"><div><div class="note">단장 · ${esc(a.tag)}</div>"${esc(a.quote)}"<div class="eff">${effChips(a.eff, iv.qs[i].opts.find(o => o.k === a.k))}</div></div></div>`).join('');
    return `${C.panel(`${esc(iv.outlet)} · ${esc(G.Press.TOPIC_KO[iv.topic] || '')} 인터뷰`, `${chat}
      ${q ? `<div class="bubble q">${UI.person('rep-' + iv.reporter, { kind: 'media', size: 30 })}<div><div class="note">${esc(iv.reporter)} 기자 · ${qi + 1}/${iv.qs.length}${q.follow ? ' · 추가 질문' : ''}</div>${esc(q.q)}</div></div>
      <div class="answers">${q.opts.map(o => `<button class="answer" data-a="iv-answer" data-id="${iv.id}" data-q="${qi}" data-k="${o.k}">${C.chip(`${esc(o.tag)}`, 'acc')}<span class="aq">"${esc(o.quote)}"</span><span class="eff">${effChips(o.eff, o, 'preview')}${o.pledge ? `${C.chip(`공약: ${esc(o.pledge.text)}`, 'warn')}` : ''}</span></button>`).join('')}</div>` : ''}`, { cls: `interview`, note: `답은 바로 기사·여론에 반영됩니다` })}`;
  }
  // ---------------- Conversations (v0.77): GM phone call, agent sit-down
  function talkView(w, id) {
    const s = G.Talk.get(w, id); if (!s) return '<p>대화를 찾을 수 없습니다.</p>';
    const them = s.kind === 'coach' ? UI.person('coach-' + (w.teams[w.userTid].coachId || ''), { kind: 'staff', size: 30 }) : s.kind === 'owner' ? UI.person('owner-' + w.userTid, { kind: 'media', size: 30 }) : s.kind === 'player' ? UI.person(s.pid, { kind: 'player', tid: w.userTid, size: 30 }) : s.kind === 'trade' || s.kind === 'offer' ? UI.person('gm-' + s.tid, { kind: 'media', size: 30 }) : UI.person('agent-' + s.pid, { kind: 'media', size: 30 });
    const lines = s.lines.map(l => l.who === 'sys' ? `<p class="note ta-c">${esc(l.text)}${UI.truth() && l.dbg ? ` ${C.chip(`${esc(l.dbg)}`)}` : ''}</p>` : l.who === 'me' ? `<div class="bubble a"><div><div class="note">단장${l.interp ? ` · 직접 입력 → "${esc(l.interp)}"로 이해함` : ''}</div>${esc(l.text)}</div></div>` : `<div class="bubble q">${l.by ? UI.person('by-' + l.by, { kind: 'staff', size: 30 }) : them}<div><div class="note">${esc(l.by || s.who)}</div>${esc(l.text)}</div></div>`);
    // effect chips sit under the reply they produced
    let out = '', lastEff = null;
    s.lines.forEach((l, i) => { out += lines[i]; if (l.who === 'me' && l.eff) lastEff = UI.effText(l.eff) + (UI.truth() && l.effDbg ? ` [${l.effDbg}]` : ''); if (l.who !== 'me' && lastEff && (i === s.lines.length - 1 || s.lines[i + 1].who === 'me' || s.lines[i + 1].who === 'sys')) { out += `<div class="eff ta-r">${C.chip(`${esc(lastEff)}`, /결렬|들킴|반발|불쾌|굳었|불을|믿지|식었/.test(lastEff) ? 'bad' : /받아들|물러|좋았|통했|끄덕|수긍|풀렸|추가:|기다려|약속했다/.test(lastEff) ? 'good' : '')}</div>`; lastEff = null; } });
    const opts = G.Talk.options(w, s), left = s.kind === 'player' && !s.chat ? G.Talk.PM.moves - s.used.length : G.Talk.MAX_MOVES - s.used.length;
    return `<h2>${esc(s.title)}</h2><section class="panel interview">${out}
      ${opts.length ? `<div class="note">${left > 0 ? `남은 발언 ${left}번 · ` : ''}상대의 반응은 말투와 태도로만 드러납니다</div><div class="answers">${opts.map(o => `<button class="answer" data-a="talk-say" data-id="${s.id}" data-k="${o.key}">${o.end ? C.chip('결론', 'acc') : ''}<span class="aq">"${esc(o.label)}"</span><span class="eff"><span class="note">${esc(UI.effText(o.hint))}</span></span></button>`).join('')}</div>
      <div class="row gap-3 mt-4"><input class="grow" id="talkIn" maxlength="200" placeholder="직접 말하기 (예: ${{ player: '무슨 일인지 말해 봐', agent: '선수가 제일 원하는 게 뭡니까', coach: '로테이션 구상을 듣고 싶어요', owner: '올해 기대치가 궁금합니다' }[s.kind] || '원하는 게 뭡니까'})">${C.btn(`말하기`, 'talk-type', { id: `${s.id}` })}</div>
      <p class="note">직접 입력은 키워드로 위 선택지 중 하나에 대응시키는 방식입니다. 자유 대화가 아니며, 대화만으로 트레이드 자산·계약 조건이 바뀌지 않습니다.</p>` : `<p class="note">대화가 끝났습니다 (${esc({ agreed: '합의', ended: '종료', walked: '결렬', counter: '요구안 검토', noted: '우리 제안 평가에 반영', expired: '시간 초과' }[s.outcome] || s.outcome)}).</p>`}
      </section><div class="row"><span class="spacer"></span>${C.btn(`닫기`, 'close-modal')}</div>`;
  }
  // ---------------- v0.82: coach / owner meetings, promises, talk history
  const PST = { open: ['지켜보는 중', 'warn'], kept: ['지킴', 'good'], broken: ['어김', 'bad'], void: ['무효', ''] };
  const SRC_KO = { talk: '면담', role: '면담·장면', press: '인터뷰' };
  const TALK_KIND = { trade: '단장 통화', offer: '제안 통화', agent: '에이전트', player: '선수 면담', coach: '감독 면담', owner: '구단주 보고' };
  const dateOf = (w, season, day) => `${seasonLabel(season)} ${day >= 0 && season === w.season ? G.Season.dateOf(w, day).slice(5) : day >= 0 ? 'D' + day : '오프'}`;
  function promiseRows(w, list) {
    // rows from G.Talk.ledgerAll (v0.83): meetings, role promises and press pledges in one list
    return list.length ? `<div class="tw"><table><thead><tr><th>상대</th><th>약속</th><th>한 날</th><th>결과</th><th>내용</th></tr></thead><tbody>${list.slice().reverse().map(x => `<tr><td>${esc(x.to)}<div class="note">${SRC_KO[x.src] || ''}</div></td><td>${esc(x.text)}</td><td>${dateOf(w, x.season, x.day)}</td><td>${C.chip((PST[x.status] || [x.status])[0], (PST[x.status] || [])[1])}</td><td class="note">${esc(x.note || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">아직 한 약속이 없습니다.</p>';
  }
  UI.meetingPanel = (w, kind) => {
    const st = G.Talk.talkStatus(w), cd = st[kind], who = kind === 'coach' ? '감독' : '구단주';
    const open = G.Talk.ledgerAll(w).filter(x => x.src === 'talk' && x.to === who && x.status === 'open');
    const btn = cd ? `<span class="note">${cd}일 뒤 다시 만날 수 있습니다</span>` : C.btn(kind === 'coach' ? '🗣 감독과 면담' : '🗣 구단주에게 보고', 'talk-' + kind, {}, { size: 'sm', variant: 'pri' });
    return C.panel(`${who}와의 대화`, `<p class="note">한 달에 한 번 만날 수 있습니다. 한 약속은 엔진이 기한에 확인하고, 다음 만남에서 상대가 기억합니다.</p>${open.length ? promiseRows(w, open) : ''}`, { tools: btn });
  };
  UI.talkHistory = w => {
    const talks = G.Talk.box(w).slice().reverse();
    return C.panel(`대화 기록`, `<div class="tw maxh-420"><table><tbody>${talks.map(s => `<tr><td>${dateOf(w, s.season, s.day)}</td><td>${C.chip(TALK_KIND[s.kind] || s.kind)}</td><td>${esc(s.title)}</td><td class="note">${s.status === 'open' ? '진행 중' : esc({ agreed: '합의', ended: '종료', walked: '결렬', counter: '요구안 검토', noted: '반영', expired: '시간 초과' }[s.outcome] || s.outcome || '')}</td><td>${C.btn('보기', 'talk-view', { id: s.id }, { size: 'sm' })}</td></tr>`).join('') || '<tr><td class="note">대화 기록 없음</td></tr>'}</tbody></table></div>`, { note: '최근 40건' })
      + C.panel(`약속 장부`, promiseRows(w, G.Talk.ledgerAll(w)), { note: '감독·구단주·선수·언론에게 한 약속과 결과 (최근 3시즌)' });
  };
  // player card (v0.83): sit-down button + this player's promises
  UI.playerTalkRow = (w, p) => {
    if (!G.Talk || !G.Talk.playerChat || p.tid !== w.userTid || (p.contract && p.contract.type === 'twoway')) return '';
    const cd = G.Talk.talkStatus(w, p.id).player, mine = G.Talk.ledgerAll(w).filter(x => x.pid === p.id && x.season >= w.season - 1);
    return `<div class="row mt-3">${cd ? `<span class="note">면담은 ${cd}일 뒤 다시 할 수 있습니다</span>` : C.btn('🗣 면담', 'talk-chat', { id: p.id }, { size: 'sm' })}${mine.map(x => C.chip(`${esc(x.text.replace(p.name + '에게 ', '').replace(p.name + ' ', ''))} · ${(PST[x.status] || [x.status])[0]}`, (PST[x.status] || [])[1])).join('')}</div>`;
  };
  // v0.85: player profile section — character words, career summary, dated timeline (G.PlayerProfile view model)
  UI.profileSection = (w, p, pv) => {
    const c = pv.career, abbr = t => (w.teams[t] || {}).abbr || t;
    const sum = [c.seasons ? `${c.seasons}시즌` : '', c.teams.length ? c.teams.map(abbr).join(' → ') : '', c.rings ? `우승 ${c.rings}회` : '', c.allStars ? `올스타 ${c.allStars}회` : ''].filter(Boolean).join(' · ');
    const aw = c.awards.filter(a => a.award !== '올스타').map(a => ({ label: esc(a.n > 1 ? `${a.award} ×${a.n}` : a.award), tone: 'acc', src: null }));
    const char = pv.traits.map(t => ({ label: esc(t.label), tone: t.tone, src: t.src }));
    return `<section class="pprof"><h3>프로필</h3><div class="grid two">
      <div><h4>커리어</h4><p>${esc(sum || '기록 없음')}</p>${aw.length ? C.tags(aw) : ''}${c.milestones.length ? `<p class="note">${esc(c.milestones.join(' · '))}</p>` : ''}
        <h4>성향</h4>${char.length ? C.tags(char) : `<p class="note">${p.tid === w.userTid ? '눈에 띄는 성향이 없습니다.' : '우리 팀 선수가 아니라 공개 보도 외에는 알 수 없습니다.'}</p>`}
        <p class="note">성향은 우리 선수만 구단 평가로 보입니다. 다른 팀 선수는 공개 보도만 보입니다.</p></div>
      <div><h4>커리어 타임라인</h4>${C.timeline(pv.timeline.slice(-12).map(e => ({ when: e.kind === 'draft' ? `${e.season} 드래프트` : seasonLabel(e.season), text: esc(e.text), kind: e.kind, src: e.src })), '아직 기록된 사건이 없습니다.')}</div>
    </div></section>`;
  };
  UI.talkView = talkView;
  const showTalk = id => { S.modal = () => talkView(W(), id); UI.render(); };
  UI.on('talk-trade', d => { const w = W(); const r = G.Talk.tradeCall(w, d.id); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); showTalk(r.talk.id); });
  UI.on('talk-offer', d => { const w = W(); const r = G.Talk.offerCall(w, d.id); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); showTalk(r.talk.id); });
  UI.on('talk-player', d => { const w = W(); const r = G.Talk.playerTalk(w, d.id); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); showTalk(r.talk.id); });
  UI.on('talk-chat', d => { const r = G.Talk.playerChat(W(), d.id); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); showTalk(r.talk.id); });
  UI.on('talk-coach', () => { const r = G.Talk.coachTalk(W()); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); showTalk(r.talk.id); });
  UI.on('talk-owner', () => { const r = G.Talk.ownerTalk(W()); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); showTalk(r.talk.id); });
  UI.on('talk-view', d => showTalk(d.id));
  UI.on('talk-agent', d => { const w = W(); const r = G.Talk.agentCall(w, d.id); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); showTalk(r.talk.id); });
  UI.on('talk-say', d => {
    const w = W(); const r = G.Talk.say(w, d.id, d.k); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`);
    afterSay(w, r.talk);
  });
  function afterSay(w, s) {
    if (s.kind === 'trade' && s.outcome === 'agreed' && S.trade) S.trade.result = { ok: true, status: 'agreed', id: s.trade };
    if (s.kind === 'trade' && s.loadCounter && w.trades[s.loadCounter]) { const t = w.trades[s.loadCounter]; S.trade.partners = t.teams.filter(x => x !== w.userTid); S.trade.sel = {}; S.trade.dest = {}; for (const id of Object.keys(t.dest)) { S.trade.sel[id] = true; S.trade.dest[id] = t.dest[id]; } S.trade.result = null; S.modal = null; S.view = 'trade'; UI.toast('상대 요구안을 편집기에 불러왔습니다.'); return UI.render(); }
    UI.render();
  }
  UI.on('talk-type', d => {
    const el = document.getElementById('talkIn'); const txt = el ? el.value : ''; const w = W();
    const r = G.Talk.parse(w, d.id, txt); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`);
    if (r.understood) return afterSay(w, r.talk); UI.render();
  });
  UI.on('press-tab', d => { S.pressTab = d.v; UI.render(); });
  UI.on('iv-answer', d => { const w = W(); const r = G.Press.answer(w, d.id, Number(d.q), d.k); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); if (r.done) { UI.toast('인터뷰를 마쳤습니다. 기사와 팬 반응을 확인하세요.'); } UI.render(); });

  // ---------------- Roster: lineup, composition, salary structure
  function obsComp(w, tid, p) { const oa = G.Scouting.obsAttrs(w, tid, p); if (!oa) return null; const a = {}; for (const k of P.ATTRS) a[k] = oa[k].v; return P.composites(a); }
  const COMP = [['inside', '골밑 득점'], ['shoot', '슈팅'], ['play', '플레이메이킹'], ['perD', '외곽 수비'], ['intD', '골밑 수비'], ['reb', '리바운드'], ['ath', '운동능력'], ['iq', '농구 IQ']];
  function teamComp(w, tid) {
    let rot; try { rot = G.Match.buildRotation(w, tid).players.slice(0, 8); } catch (e) { return null; }
    const out = {}; let n = 0;
    for (const x of rot) { const c = obsComp(w, w.userTid, x.p); if (!c) continue; n++; for (const [k] of COMP) out[k] = (out[k] || 0) + c[k]; }
    for (const [k] of COMP) out[k] = n ? out[k] / n : 0;
    return out;
  }
  UI.rosterTop = w => {
    const tid = w.userTid;
    let rot; try { rot = G.Match.buildRotation(w, tid); } catch (e) { return ''; }
    const starters = rot.players.slice(0, 5), bench = rot.players.slice(5, 10);
    const line = p => { const s = p.stats.filter(x => x.season === w.season && !x.playoffs).reduce((a, x) => { a.gp += x.gp; a.pts += x.pts; a.reb += x.orb + x.drb; a.ast += x.ast; return a; }, { gp: 0, pts: 0, reb: 0, ast: 0 }); return s.gp ? `${(s.pts / s.gp).toFixed(1)}점 ${(s.reb / s.gp).toFixed(1)}리 ${(s.ast / s.gp).toFixed(1)}어` : '기록 없음'; };
    const mine = teamComp(w, tid);
    const key = `${w.season}|${w.phase}|${w.day}`;
    if (!S.lgComp || S.lgComp.key !== key) { const all = Object.keys(w.teams).map(t => ({ t, c: teamComp(w, t) })).filter(x => x.c); S.lgComp = { key, all }; }
    const all = S.lgComp.all;
    const bars = mine ? COMP.map(([k, l]) => { const vals = all.map(x => x.c[k]).sort((a, b) => b - a); const rank = vals.findIndex(v => v <= mine[k]) + 1; const lo = vals[vals.length - 1], hi = vals[0]; const pctv = hi > lo ? (mine[k] - lo) / (hi - lo) : .5; return `<div class="cbar"><span class="cl">${l}</span><span class="ct"><i style="width:${Math.round(8 + pctv * 92)}%"></i></span><span class="cv">${Math.round(mine[k])}</span><span class="cr ${rank <= 8 ? 'ok' : rank >= 23 ? 'err' : 'note'}">${rank}위</span></div>`; }).join('') : '';
    // salary structure with cap lines
    const r = CBA.rules(w), ps = w.teamRoster[tid].map(id => w.players[id]).filter(p => p.contract && p.contract.type !== 'twoway').map(p => ({ p, s: CBA.salaryIn(p.contract, w.season) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    const dead = (w.teams[tid].deadMoney || []).filter(d => d.season === w.season).reduce((a, d) => a + d.amount, 0);
    const total = ps.reduce((a, x) => a + x.s, 0) + dead, scale = Math.max(r.apron2 * 1.08, total * 1.04);
    const segs = ps.slice(0, 6).map((x, i) => ({ l: x.p.name, v: x.s, c: i })).concat(ps.length > 6 ? [{ l: `기타 ${ps.length - 6}명`, v: ps.slice(6).reduce((a, x) => a + x.s, 0), c: 6 }] : []).concat(dead ? [{ l: '데드캡', v: dead, c: 7 }] : []);
    const mark = (v, l, lo) => `<span class="sline${lo ? ' lo' : ''}" style="left:${(v / scale * 100).toFixed(2)}%"><em>${l}</em></span>`;
    return `<div class="grid two">
      ${C.panel(`주전 라인업`, `
        <div class="lineup">${starters.map(x => `<button class="pcard" data-a="player" data-id="${x.p.id}">${UI.person(x.p.id, { kind: 'player', tid, size: 52 })}<b>${esc(x.p.name)}</b><span class="note">${esc(x.p.pos)} · ${x.p.age}세</span><span>${UI.ovrCell(x.p)}</span><span class="note">${Math.round(x.target / 60)}분 · ${line(x.p)}</span></button>`).join('')}</div>
        <div class="benchrow"><span class="note">벤치</span>${bench.map(x => `<button class="chip" data-a="player" data-id="${x.p.id}">${esc(x.p.name)} · ${Math.round(x.target / 60)}분</button>`).join('')}</div>`, { note: `감독 ${esc((rot.coach && rot.coach.name) || '')}의 현재 기용 · 출전 예상` })}
      ${C.panel(`팀 구성 분석`, `<div class="cbars">${bars}</div>`, { note: `로테이션 8명 평균(우리 관측) · 리그 순위` })}
    </div>
    ${C.panel(`연봉 구조`, `
      <div class="sbar">${segs.map(s => `<span class="seg-${s.c}" style="width:${(s.v / scale * 100).toFixed(2)}%" title="${esc(s.l)} ${fmtM(s.v)}"></span>`).join('')}${mark(r.cap, '캡')}${mark(r.tax, '사치세')}${mark(r.apron1, '1차', 1)}${mark(r.apron2, '2차')}</div>
      <div class="slegend">${segs.map(s => `<span><i class="seg-${s.c}"></i>${esc(s.l)} ${fmtM(s.v)}</span>`).join('')}</div>`, { note: `${seasonLabel(w.season)} · 총 ${fmtM(total)}` })}`;
  };

  // ---------------- Trade: deal board
  UI.dealBoard = (w, tmp, v) => {
    const ids = Object.keys(tmp.dest || {}); if (!ids.length) return '';
    const u = w.userTid;
    let ev = null; try { ev = G.Trade.evaluate(w, tmp, u); } catch (e) { ev = null; }
    const card = id => { if (/^P/.test(id)) { const p = w.players[id]; return `<div class="acard">${UI.person(p.id, { kind: 'player', tid: p.tid, size: 36 })}<div><b>${esc(p.name)}</b><span class="note">${esc(p.pos)} · ${p.age}세 · ${fmtM(CBA.salaryIn(p.contract, w.season))}${p.contract.end > w.season ? ` ~${String(p.contract.end).slice(2)}` : ''}</span></div><span class="ac-o">${UI.ovrCell(p)}</span></div>`; } return `<div class="acard pick"><span class="pk">픽</span><div><b>${esc(G.Trade.assetName(w, id))}</b></div></div>`; };
    const col = tid => { const out = ids.filter(id => (/^P/.test(id) ? w.players[id].tid : (w.picks[id] || {}).owner) === tid), inn = ids.filter(id => tmp.dest[id] === tid), rep = v && v.report ? v.report[tid] : null;
      const allowed = rep && rep.allowedIn != null ? rep.allowedIn : null, max = Math.max(rep ? rep.inn : 0, rep ? rep.out : 0, allowed || 0, 1);
      return `<div class="dcol"><div class="dh">${art().mark(tid, 30, UI.abbr(tid))}<b>${esc(UI.tname(tid))}</b></div><div class="note">보냄</div>${out.map(card).join('') || '<p class="note">없음</p>'}<div class="note">받음</div>${inn.map(card).join('') || '<p class="note">없음</p>'}
        ${rep ? `<div class="salm"><div class="sm-row"><span>보내는 연봉</span><span class="sm-t"><i style="width:${(rep.out / max * 100).toFixed(1)}%"></i></span><b>${fmtM(rep.out)}</b></div><div class="sm-row"><span>받는 연봉</span><span class="sm-t in ${allowed != null && rep.inn > allowed ? 'over' : ''}"><i style="width:${(rep.inn / max * 100).toFixed(1)}%"></i>${allowed != null ? `<em style="left:${(allowed / max * 100).toFixed(1)}%"></em>` : ''}</span><b>${fmtM(rep.inn)}</b></div><div class="note">${allowed != null ? `받을 수 있는 한도 ${fmtM(allowed)}` : '한도 제한 없음(캡 여유)'}${rep.rule ? ` · ${esc(rep.rule)}` : ''}</div></div>` : ''}</div>`; };
    const d = ev ? ev.delta : 0, pos = clamp(50 + d * 120, 2, 98);
    return `${C.panel(`거래판`, `
      <div class="dcols">${tmp.teams.map(col).join('')}</div>
      ${ev ? `<div class="vmeter"><span class="note">우리 프런트 의견</span><span class="vm-t"><i style="left:${pos}%"></i></span><b class="${d >= 0 ? 'ok' : 'err'}">${d >= 0.06 ? '확실히 남는 거래' : d >= 0.02 ? '우리에게 유리' : d <= -0.06 ? '크게 손해' : d <= -0.02 ? '우리가 손해' : '비슷한 가치'}</b>${UI.truth() ? ` ${C.chip(`${d >= 0 ? '+' : ''}${d.toFixed(3)}`)}` : ''}<span class="note">우리 프런트 의견(관측 기준) · 상대 평가는 알 수 없습니다</span></div>` : ''}
      ${v && !v.ok ? `<p class="err">${v.errors.map(esc).join(' ')}</p>` : ''}`, { cls: `deal`, tools: `${v ? `${C.chip(`${v.ok ? '규정 통과' : '규정 위반'}`, v.ok ? 'good' : 'bad')}` : ''}` })}`;
  };

  // ---------------- FA: top free agent cards
  UI.faCards = (w, fas, season) => {
    const top = fas.slice(0, 12);
    if (!top.length) return '';
    const u = w.userTid;
    return `${C.panel(`주요 FA`, `<div class="facards">${top.map(x => { const p = x.p; const offers = Object.values(w.offers).filter(o => o.pid === p.id && (o.status === 'pending' || o.status === 'agreed')); const mine = offers.find(o => o.tid === u); const verbal = p.verbal ? p.verbal.tid : null; const int = p.faInterest && p.faInterest.season === w.season && p.faInterest.tids.includes(u); return `<button class="facard" data-a="fa-open" data-id="${p.id}"><div class="fh">${UI.person(p.id, { kind: 'player', tid: p.lastTid, size: 44 })}<div><b>${esc(p.name)}</b><span class="note">${esc(p.pos)} · ${p.age}세${p.rfa ? ' · RFA' : ''}</span></div><span class="fo">${UI.ovrCell(p)}</span></div><div class="fk"><span><i>요구</i><b>${fmtM(x.ask)}</b></span><span><i>기간</i><b>${G.FA.desiredYears(p)}년</b></span><span><i>오퍼</i><b>${offers.length}</b></span></div><div class="fs">${verbal ? `${C.chip(`${verbal === u ? '우리와 구두 합의' : UI.abbr(verbal) + '와 구두 합의'}`, verbal === u ? 'good' : 'warn')}` : mine ? C.chip('우리 제안 검토 중', 'info') : int ? C.chip('관심 전달함') : ''}${p.lastTid ? `<span class="note">전 소속 ${esc(UI.abbr(p.lastTid))}</span>` : ''}</div></button>`; }).join('')}</div>`, { note: `관측 OVR 상위 12명 · 경쟁 오퍼와 우리 진행 상황` })}`;
  };

  UI.faPressLine = (w, p) => { const f = G.Press.faFactor(w, p, w.userTid); if (!f.parts.length) return ''; if (!UI.truth()) { const good = f.parts.filter(([, v]) => v > 0).map(([l]) => l), bad = f.parts.filter(([, v]) => v < 0).map(([l]) => l); return `<p class="note">에이전트 쪽에서 들리는 우리 평판: <b class="${f.v >= 0 ? 'ok' : 'err'}">${f.v > 0.004 ? '좋게 보는 편' : f.v < -0.004 ? '불안해하는 편' : '무난한 편'}</b>${good.length ? ` — 긍정 요인: ${good.map(esc).join(', ')}` : ''}${bad.length ? ` — 걸리는 부분: ${bad.map(esc).join(', ')}` : ''}</p>`; } const pc = v => `${v >= 0 ? '+' : '−'}${Math.abs(v / 0.7 * 100).toFixed(1)}%`; return `<p class="note">언론·평판이 이 선수의 평가에 주는 영향(연봉 환산): <b class="${f.v >= 0 ? 'ok' : 'err'}">${pc(f.v)}</b> — ${f.parts.map(([l, v]) => `${esc(l)} ${pc(v)}`).join(' · ')} ${C.btn(`언론·팬`, 'nav', { v: 'press' }, { size: 'sm' })}</p>`; };
  // ---------------- Draft: big board (drag to reorder), prospect card, scout opinions (v0.34)
  function mediaRanks(w) {
    const key = `${w.season}|${w.phase}|${w.day}|${(w.prospects || []).length}`;
    if (S.mRank && S.mRank.key === key) return S.mRank.r;
    const pros = w.prospects.map(id => w.players[id]).filter(p => p && p.status === 'prospect');
    const r = {}; pros.map(p => ({ id: p.id, s: G.Scouts.publicScore(w, p) })).sort((a, b) => b.s - a.s).forEach((x, i) => r[x.id] = i + 1);
    S.mRank = { key, r }; return r;
  }
  const potBar = r => `<span class="potbar" title="잠재력 추정 ${r.lo}–${r.hi}"><i style="left:${((r.lo - 40) / 59 * 100).toFixed(1)}%;width:${(Math.max(2, r.hi - r.lo) / 59 * 100).toFixed(1)}%"></i><em style="left:${((r.est - 40) / 59 * 100).toFixed(1)}%"></em></span>`;
  UI.draftBoard = (w, onClock) => {
    const u = w.userTid, myTurn = onClock && onClock.owner === u;
    const board = G.Draft.board(w, u), mr = mediaRanks(w);
    if (!board.length) return '<section class="panel"><p class="note">드래프트 클래스가 아직 없습니다.</p></section>';
    const ub = w.teams[u].userBoard, custom = ub && ub.season === w.season ? ub.ids.length : 0;
    const showN = S.dbAll ? board.length : Math.min(board.length, 30);
    const sel = w.players[S.dbSel] && w.players[S.dbSel].status === 'prospect' ? w.players[S.dbSel] : w.players[board[0].id];
    const rows = board.slice(0, showN).map((x, i) => {
      const p = w.players[x.id], pr = G.Scouting.obsPotential(w, u, p), m = mr[p.id], diff = m - (i + 1);
      const wo = p.workoutNotes && p.workoutNotes[u], iv = p.interviews && p.interviews[u];
      return `<li class="dbrow${p.id === sel.id ? ' on' : ''}${i < custom ? ' mine' : ''}" draggable="true" data-drag-pid="${p.id}" data-idx="${i}">
        <span class="grip" aria-hidden="true">⋮⋮</span><span class="rk">${i + 1}</span>
        <button class="dbmain" data-a="db-sel" data-id="${p.id}">${UI.person(p.id, { kind: 'player', size: 32 })}<span class="dbn"><b>${esc(p.name)}</b><span class="note">${esc(p.pos)} · ${p.age}세 · ${esc(p.origin || '')}</span></span></button>
        <span class="dbo">${UI.ovrCell(p)}</span>${potBar(pr)}
        <span class="mr ${diff >= 5 ? 'ok' : diff <= -5 ? 'err' : 'note'}" title="언론 컨센서스 순위">언론 ${m}${diff >= 5 ? ' ▼' : diff <= -5 ? ' ▲' : ''}</span>
        <span class="dbb">${wo ? '<span class="chip info" title="워크아웃 완료">W</span>' : ''}${iv ? `<span class="chip ${iv.flag ? 'bad' : 'info'}" title="인터뷰 완료">I</span>` : ''}</span>
        <span class="dbmv">${C.btn(`▲`, 'db-move', { id: `${p.id}`, to: `${i - 1}` }, { size: 'sm', variant: 'ghost', attrs: { 'aria-label': '한 칸 위로' }, disabled: i === 0 })}${C.btn(`▼`, 'db-move', { id: `${p.id}`, to: `${i + 1}` }, { size: 'sm', variant: 'ghost', attrs: { 'aria-label': '한 칸 아래로' } })}</span>
        ${myTurn ? `${C.btn(`지명`, 'draft-pick', { id: `${p.id}` }, { size: 'sm', variant: 'pri' })}` : ''}</li>`;
    }).join('');
    return `${myTurn ? `<div class="callout good"><b>${onClock.overall}순위 — 우리 차례입니다.</b> ${onClock.note ? esc(onClock.note) : ''} ${C.btn(`우리 보드 1순위 지명`, 'draft-auto', {}, { size: 'sm' })}</div>` : ''}
      <div class="dbgrid">${C.panel(`우리 빅보드`, `
        <p class="note">자동 지명과 '우리 보드 1순위 지명'은 이 순서를 따릅니다. 막대는 잠재력 추정 범위(점은 중심값), '언론'은 공개 모의 드래프트 순위입니다(▲ 우리가 더 낮게, ▼ 더 높게 봄).</p>
        <ol class="dblist" id="dblist">${rows}</ol>${board.length > showN || S.dbAll ? `${C.btn(`${S.dbAll ? '상위 30명만' : `전체 ${board.length}명 보기`}`, 'db-all', {}, { size: 'sm' })}` : ''}`, { note: `${custom ? `상위 ${custom}명은 단장 순서` : '스태프 순서'} · 끌어서 순서 변경`, tools: `<span class="row">${custom ? '<button class="btn sm" data-a="db-reset">스태프 순서로</button>' : ''}${C.btn(`표 보기`, 'db-view', { v: 'table' }, { size: 'sm' })}</span>` })}
      ${prospectCard(w, sel, board.findIndex(x => x.id === sel.id) + 1, mr[sel.id], myTurn)}</div>`;
  };
  function prospectCard(w, p, rank, mrank, myTurn) {
    const u = w.userTid, r = UI.obs(p), pr = G.Scouting.obsPotential(w, u, p), ops = G.Scouts.opinions(w, u, p);
    const hi = Math.max(...ops.map(o => o.pot)), lo = Math.min(...ops.map(o => o.pot));
    const cm = v => v > 100 ? v : Math.round(v * 2.54);
    const pv = G.PlayerProfile ? G.PlayerProfile.view(w, u, p) : null; // v0.88: play style (observed) and interview character, in words
    return `<section class="panel pcard2"><div class="pc-h">${UI.person(p.id, { kind: 'player', size: 72 })}<div><h3>${esc(p.name)}</h3><div class="note">${esc(p.pos)} · ${p.age}세 · ${esc(p.origin || '')}</div><div class="note">${cm(p.ht)}cm · ${p.wt}kg${p.ws ? ` · 윙스팬 ${cm(p.ws)}cm` : ''}</div>${pv ? `<div class="row wrap mt-2">${C.chip(esc(pv.style))}${pv.traits.map(t => `<span class="${['chip', t.tone].filter(Boolean).join(' ')}" title="${esc(G.PlayerProfile.SRC[t.src])}">${esc(t.label)}</span>`).join('')}</div>` : ''}</div>
        <div class="pc-k"><span><i>우리 보드</i><b>${rank}위</b></span><span><i>언론</i><b>${mrank}위</b></span><span><i>관측 OVR</i><b>${UI.ovrCell(p)}</b></span></div></div>
      <div class="pc-pot"><span class="note">잠재력 추정 ${pr.lo}–${pr.hi} (중심 ${pr.est}) · 신뢰도 ${esc(r.confidence)}</span>${potBar(pr)}</div>
      <div class="pc-row"><span class="note">컴바인</span>${UI.combineCell ? UI.combineCell(p) : ''}</div>
      <div class="pc-row"><span class="note">워크아웃·인터뷰</span><span class="row">${UI.woCell ? UI.woCell(w, p) : ''}</span></div>
      <div class="pc-row"><span class="note">의료</span><span>${r.medical && r.medical.known ? esc(String(r.medical.risk)) : '컴바인 의료검사 전'}</span></div>
      <h4>스카우트 의견 <span class="note">${ops.length}명 · 잠재력 의견 차 ${hi - lo}</span></h4>
      <div class="ops">${ops.map(o => `<div class="op"><div class="op-h"><b>${esc(o.name)}</b><span class="note">${'★'.repeat(o.skill)} · ${esc(G.Scouts.REGIONS[o.region])}${o.here ? '' : ' (담당 밖)'} · ${esc(G.Scouts.SPECS[o.spec])}</span></div>
        <div class="op-v">${C.chip(`${esc(o.grade)}`, o.pot >= 80 ? 'good' : o.pot >= 73 ? 'info' : '')}<span>잠재력 <b>${o.pot}</b></span><span class="note">${o.conf}</span></div>
        <div class="op-n">"${esc(o.note)}"${o.biasKnown && o.bias !== 'none' ? ` <span class="chip warn" title="2년 이상 함께해 드러난 성향">${esc(G.Scouts.BIAS[o.bias])}</span>` : ''}</div></div>`).join('')}</div>
      <p class="note">의견 차가 크면 그만큼 불확실하다는 뜻입니다. 워크아웃과 담당 지역 배정으로 오차를 줄일 수 있습니다. 스카우트의 숨은 성향은 2년 이상 함께하면 드러납니다.</p>
      <div class="row">${rank > 1 ? `${C.btn(`우리 보드 1위로`, 'db-move', { id: `${p.id}`, to: '0' }, { size: 'sm' })}` : ''}${myTurn ? `${C.btn(`${esc(p.name)} 지명`, 'draft-pick', { id: `${p.id}` }, { variant: 'pri' })}` : ''}</div></section>`;
  }
  UI.on('db-sel', d => { S.dbSel = d.id; UI.render(); });
  UI.on('db-all', () => { S.dbAll = !S.dbAll; UI.render(); });
  UI.on('db-view', d => { S.draftTable = d.v === 'table'; UI.render(); });
  UI.on('db-reset', () => { G.Draft.resetBoard(W()); UI.toast('스태프 순서로 되돌렸습니다.'); UI.render(); });
  UI.on('db-move', d => { const to = Number(d.to); if (to < 0) return; const r = G.Draft.moveOnBoard(W(), d.id, to); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); S.dbSel = d.id; UI.render(); });
  // drag & drop on the board list (delegated once; rows carry data-drag-pid / data-idx)
  if (typeof document !== 'undefined' && !UI._dbDrag) {
    UI._dbDrag = true;
    let dragId = null;
    document.addEventListener('dragstart', e => { const li = e.target.closest && e.target.closest('[data-drag-pid]'); if (!li) return; dragId = li.dataset.dragPid; li.classList.add('dragging'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); } catch (x) { } });
    document.addEventListener('dragover', e => { if (!dragId) return; const li = e.target.closest && e.target.closest('[data-drag-pid]'); if (!li) return; e.preventDefault(); document.querySelectorAll('.dbrow.over').forEach(x => x !== li && x.classList.remove('over')); li.classList.add('over'); });
    document.addEventListener('drop', e => { if (!dragId) return; const li = e.target.closest && e.target.closest('[data-drag-pid]'); if (!li) return; e.preventDefault(); const to = Number(li.dataset.idx); const id = dragId; dragId = null; const r = G.Draft.moveOnBoard(W(), id, to); if (r.ok) { S.dbSel = id; UI.toast(`${esc(W().players[id].name)} → 우리 보드 ${r.rank}위`); } UI.render(); });
    document.addEventListener('dragend', () => { dragId = null; document.querySelectorAll('.dbrow.over,.dbrow.dragging').forEach(x => x.classList.remove('over', 'dragging')); });
  }
})(globalThis.NBAGM = globalThis.NBAGM || {});
