// Views: start screen, GM home, owner, roster, coach, staff/scouting, health, player card.
(function (G) {
  'use strict';
  const UI = G.UI; const S = UI.S; const esc = UI.esc; const { fmtM, seasonLabel, clamp } = G.util; const CBA = G.CBA;
  const V = UI.views = UI.views || {};
  const W = () => UI.world();

  UI.on('load-slot', async d => { try { const w = await G.Save.loadSlot(d.slot); const warn = w._restoredFrom ? `손상 감지(${w._loadError}) — 백업에서 복구했습니다` : ''; delete w._restoredFrom; delete w._loadError; UI.setWorld(w); S.view = 'home'; UI.render(); UI.toast(warn ? `<span class="err">${esc(warn)}</span>` : '불러오기 완료'); } catch (e) { UI.toast(`<span class="err">불러오기 실패: ${esc(e.message)}</span>`); } });
  UI.on('import-file', (d, el) => {
    const f = el.files && el.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => { const r = await G.Save.safeImport(new Uint8Array(rd.result), W()); el.value = ''; if (!r.ok) return UI.toast(`<span class="err">가져오기 실패 (기존 데이터는 그대로입니다): ${esc(r.error)}</span>`); UI.setWorld(r.world); S.view = 'home'; UI.render(); UI.toast(`가져오기 완료 — 무결성 검사 통과${r.safety ? ' · 이전 게임은 가져오기 직전 자동 보관에 저장됨' : ''}`); };
    rd.readAsArrayBuffer(f);
  });

  // ---------------- shared bits
  UI.newsFeed = (list, n = 12) => `<div class="feed">${list.slice(0, n).map(x => `<div class="it ${x.important ? 'imp' : ''}"><span class="d">${x.day >= 0 ? G.Season.dateOf(W(), x.day).slice(5) : '오프'} ${String(x.season).slice(2)}</span><span class="t">${x.status === 'rumor' ? '<span class="chip warn">루머</span> ' : ''}${esc(x.text)}</span></div>`).join('') || '<p class="note">소식이 없습니다.</p>'}</div>`;
  UI.head = (title, sub, right = '') => { const h = G.Guide && G.Guide.HELP[S.view]; return `<div class="pagehead"><div><h2>${esc(title)}${h ? ` <button class="btn sm help" data-a="help-toggle" aria-label="도움말" aria-expanded="${S.help ? 'true' : 'false'}">?</button>` : ''}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="spacer"></div>${right}</div>${h && S.help ? `<div class="callout helpbox">${esc(h)}</div>` : ''}`; };
  UI.on('help-toggle', () => { S.help = !S.help; UI.render(); });

  // ---------------- GM Home
  V.home = w => {
    const t = w.teams[w.userTid];
    const st = CBA.capStatus(w, w.userTid);
    const stand = G.Season.standings(w, t.conf);
    const rank = stand.findIndex(r => r.tid === w.userTid) + 1;
    const inbox = w.inbox.filter(i => !i.read).slice(-8).reverse();
    const upcoming = w.schedule.filter(s => !s.played && (s.home === w.userTid || s.away === w.userTid)).slice(0, 5);
    const recent = w.schedule.filter(s => s.played && (s.home === w.userTid || s.away === w.userTid)).slice(-5).reverse();
    const injured = w.teamRoster[w.userTid].map(id => w.players[id]).filter(p => p.injury && p.injury.days > 0);
    const probs = G.Game.userRosterProblems(w);
    const coach = w.coaches[t.coachId];
    return `${UI.head(`${t.name}`, `${esc(t.division)} · ${esc(t.conf)} ${rank}위 · 감독 ${coach ? esc(coach.name) : '공석'} · 구단 방향 ${G.AI.label(t.strategy)}`)}
      ${UI.briefing ? UI.briefing(w) : ''}
      ${UI.homeDash ? UI.homeDash(w) : ''}
      ${w.gm.fired ? `<div class="callout bad">경질되었습니다. <button class="btn sm" data-a="nav" data-v="career">GM 커리어에서 새 구단 선택</button></div>` : ''}
      ${probs.length && ['preseason', 'freeagency'].includes(w.phase) ? `<div class="callout warn">${probs.map(esc).join('<br>')}</div>` : ''}
      <div class="kpis">
        <div class="kpi"><div class="k">전적</div><div class="v">${UI.record(w.userTid)}</div><div class="s">${t.conf} ${rank}위</div></div>
        <div class="kpi"><div class="k">페이롤</div><div class="v">${fmtM(st.payroll)}</div><div class="s">${levelKo(st.level)}</div></div>
        <div class="kpi"><div class="k">사치세까지</div><div class="v ${st.toTax < 0 ? 'err' : ''}">${fmtM(st.toTax)}</div><div class="s">1차 에이프런까지 ${fmtM(st.toApron1)}</div></div>
        <div class="kpi"><div class="k">예상 사치세</div><div class="v">${fmtM(st.tax)}</div><div class="s">${st.hardCap ? `하드캡: ${st.hardCap.level === 'apron1' ? '1차' : '2차'} 에이프런` : '하드캡 없음'}</div></div>
        <div class="kpi"><div class="k">구단주 신뢰</div><div class="v">${UI.tone('trust', w.gm.ownerTrust)}</div><div class="s">목표 ${t.goals ? t.goals.wins + '승' : '—'}</div></div>
      </div>
      <div class="grid two">
        ${guidePanel(w)}
        <section class="panel"><header><h3>알림·결정 대기</h3><div class="row"><button class="btn sm" data-a="nav" data-v="mail">수신함${G.Mail && G.Mail.unread(w) ? ` (${G.Mail.unread(w)})` : ''}${G.Mail && G.Mail.needsReply(w) ? ` · 답장 ${G.Mail.needsReply(w)}` : ''}</button><button class="btn sm" data-a="nav" data-v="inbox">협상함</button></div></header>
          ${inbox.length ? inbox.map(i => `<div class="row"><span class="chip ${i.stop ? 'warn' : ''}">${esc(kindKo(i.kind))}</span><span>${esc(UI.scrub(i.text))}</span><span class="spacer"></span>${inboxAction(i)}</div>`).join('') : '<p class="note">새 알림이 없습니다.</p>'}
        </section>
        <section class="panel"><header><h3>최근 소식</h3><button class="btn sm" data-a="nav" data-v="news">전체</button></header>${UI.newsFeed(w.news.filter(n => n.teams.includes(w.userTid) || n.important), 10)}</section>
        <section class="panel"><header><h3>경기</h3><button class="btn sm" data-a="nav" data-v="season">일정·순위</button></header>
          ${recent.length ? `<div class="tw"><table><tbody>${recent.map(s => UI.gameRow(s)).join('')}</tbody></table></div>` : ''}
          ${upcoming.length ? `<p class="note">다음 경기</p><div class="tw"><table><tbody>${upcoming.map(s => `<tr><td>${G.Season.dateOf(w, s.day)}</td><td>${s.home === w.userTid ? 'vs' : '@'} ${UI.abbr(s.home === w.userTid ? s.away : s.home)}</td><td>${UI.record(s.home === w.userTid ? s.away : s.home)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${esc(G.Game.PHASE_KO[w.phase] || '')} 단계 — 예정된 정규시즌 경기 없음</p>`}
        </section>
        ${lockerPanel(w)}
        ${UI.homeDash && UI.homeDash(w) ? '' : `<section class="panel"><header><h3>부상자</h3><button class="btn sm" data-a="nav" data-v="health">건강</button></header>
          ${injured.length ? injured.map(p => `<div class="row">${UI.pname(p)}<span class="chip bad">${esc(p.injury.desc)}</span><span class="note">${p.injury.estDays != null ? `의료진 예상 ~${p.injury.estDays}일` : /시즌 아웃/.test(p.injury.desc || '') ? '시즌 아웃' : `남은 기간 약 ${p.injury.days}일`}</span></div>`).join('') : '<p class="note">부상자 없음</p>'}
        </section>`}
      </div>`;
  };
  UI.moodChip = p => { const m = p.morale == null ? 60 : p.morale; const tip = UI.truth() && p.mood ? `역할 ${p.mood.role.toFixed(0)} · 성적 ${p.mood.win.toFixed(0)} · 계약 ${p.mood.contract.toFixed(0)} · 약속 ${(p.mood.promise || 0).toFixed(0)}` : '최근 행동·발언으로 본 분위기'; return `<span class="chip ${m < 35 ? 'bad' : m < 50 ? 'warn' : m >= 72 ? 'good' : ''}" title="${esc(tip)}">${UI.tone('morale', m)}</span>${p.tradeRequest ? ' <span class="chip bad">트레이드 요청</span>' : ''}`; };
  function lockerPanel(w) {
    const t = w.teams[w.userTid];
    const ps = w.teamRoster[w.userTid].map(id => w.players[id]).filter(p => p.contract.type !== 'twoway');
    const unhappy = ps.filter(p => (p.morale ?? 60) < 45 || p.tradeRequest).sort((a, b) => (a.morale ?? 60) - (b.morale ?? 60));
    const leader = ps.filter(p => p.age >= 27).sort((a, b) => b.personality.leadership - a.personality.leadership)[0];
    const active = (w.directives || []).filter(d => d.status === 'active' && d.season === w.season);
    return `<section class="panel"><header><h3>라커룸</h3><span class="chip ${t.chemistry != null && t.chemistry < 45 ? 'bad' : t.chemistry >= 68 ? 'good' : ''}">케미스트리 ${t.chemistry != null ? t.chemistry : '—'}</span></header>
      ${unhappy.length ? unhappy.slice(0, 5).map(p => { const e = G.People.expectedRole(w, p), c = G.People.seasonLine(w, p); return `<div class="row">${UI.pname(p)} ${UI.moodChip(p)}<span class="note">${e && c ? `출전 ${c.mpg.toFixed(1)}분 (기대 역할 ${e.mpg.toFixed(1)}분)` : ''}</span></div>`; }).join('') : '<p class="note">눈에 띄는 불만 선수가 없습니다.</p>'}
      <p class="note">${leader ? `베테랑 리더: ${esc(leader.name)} (리더십 평가 ${leader.personality.leadership >= 70 ? '높음' : leader.personality.leadership >= 50 ? '보통' : '낮음'}) · ` : ''}기분은 확립된 역할 대비 출전시간·선발, 팀 성적(우승 욕구), 연봉 대비 시장가, 약속 이행으로 매주 갱신됩니다. 경기력 영향은 개인 ±3%, 팀 케미스트리 ±1.5%.</p>
      ${active.length ? `<p>진행 중 구단주 지시: ${active.map(d => esc(d.text)).join(' / ')}</p>` : ''}</section>`;
  }
  UI.on('scene', d => { S.modal = () => sceneModal(d.id); UI.render(); });
  function sceneModal(id) {
    const w = W(); const sc = (w.scenes || []).find(x => x.id === id);
    if (!sc) return '<p>장면을 찾을 수 없습니다.</p><button class="btn" data-a="close-modal">닫기</button>';
    const p = sc.pid ? w.players[sc.pid] : null;
    return `<div class="mh"><div><h2>${esc(sc.title)}</h2><span class="note">${seasonLabel(sc.season)} ${sc.day >= 0 ? G.Season.dateOf(w, sc.day) : ''}${p ? ` · 분위기 ${UI.tone('morale', p.morale)}` : ''}</span></div><span class="spacer"></span><button class="btn" data-a="close-modal">닫기</button></div>
      <div class="callout">${sc.lines.map(l => `<p>${esc(UI.scrub(l))}</p>`).join('')}</div>
      ${sc.status === 'open' && G.Talk && ['role-talk', 'trade-request'].includes(sc.kind) && !G.Talk.box(w).some(x => x.kind === 'player' && x.scene === sc.id) ? `<div class="row" style="margin-bottom:8px"><button class="btn pri" data-a="talk-player" data-id="${sc.id}">🗣 먼저 직접 면담하기</button><span class="note">두 마디까지 이야기해 기분을 바꾼 뒤 아래 결론 중 하나를 고릅니다. 바로 결론을 골라도 됩니다.</span></div>` : ''}
      ${sc.status === 'open' ? `<div class="grid">${sc.options.map(o => `<button class="btn" style="text-align:left;white-space:normal;padding:10px" data-a="scene-choose" data-id="${sc.id}" data-k="${o.key}"><b>${o.key}. ${esc(o.label)}</b><br><span class="note">${esc(UI.effText(o.effect))}</span></button>`).join('')}</div>` : `<p class="ok">선택: ${esc((sc.options.find(o => o.key === sc.choice) || {}).label || '')} — ${esc(sc.result || '')}</p>`}
      <p class="note">장면 대사는 현재 확정된 기록·상태에서만 생성됩니다(생성형 AI 미사용).</p>`;
  }
  UI.on('scene-choose', d => { const w = W(); const r = G.People.resolveScene(w, d.id, d.k); UI.toast(r.ok ? esc(r.result) : `<span class="err">${esc(r.error)}</span>`); S.modal = () => sceneModal(d.id); UI.render(); });
  function levelKo(l) { return { 'under-cap': '캡 이하', 'over-cap': '캡 초과', tax: '사치세 구간', apron1: '1차 에이프런 초과', apron2: '2차 에이프런 초과' }[l] || l; }
  UI.levelKo = levelKo;
  function kindKo(k) { return { injury: '부상', scene: '결정 장면', locker: '라커룸', auction: '영입전', 'trade-offer': '트레이드 제안', 'rfa-match': 'RFA 매칭', 'owner-review': '구단주 평가', draft: '드래프트', 'fa-own': 'FA', fired: '경질', 'fa-verbal': '구두 합의', 'fa-renege': '합의 번복', 'waiver-won': '웨이버', 'waiver-fail': '웨이버', 'buyout-market': '바이아웃', 'buyout-lost': '바이아웃' }[k] || k; }
  UI.kindKo = kindKo;
  function inboxAction(i) {
    if (i.kind === 'scene') return `<button class="btn sm pri" data-a="scene" data-id="${i.scene}">장면 열기</button>`;
    if (i.kind === 'trade-offer') return `<button class="btn sm" data-a="nav" data-v="inbox">검토</button>`;
    if (i.kind === 'buyout-market' && i.pid) return `<button class="btn sm pri" data-a="fa-open" data-id="${i.pid}">영입전 참여</button><button class="btn sm" data-a="inbox-read" data-id="${i.id}">확인</button>`;
    if (i.kind === 'rfa-match') return `<button class="btn sm pri" data-a="rfa" data-pid="${i.pid}" data-m="1">매칭</button><button class="btn sm" data-a="rfa" data-pid="${i.pid}" data-m="0">포기</button>`;
    return `<button class="btn sm" data-a="inbox-read" data-id="${i.id}">확인</button>`;
  }
  UI.inboxAction = inboxAction;
  function guidePanel(w) {
    if (!G.Guide) return '';
    const g = G.Guide.status(w); if (!g.on) return '';
    return `<section class="panel guide"><header><h3>첫 시즌 가이드 · ${g.done}/${g.total}</h3><button class="btn sm" data-a="guide-off">숨기기</button></header>
      <ol class="guide-list">${g.steps.map(s => `<li class="${s.done ? 'done' : s === g.next ? 'next' : ''}"><span class="gk" aria-hidden="true">${s.done ? '✓' : s === g.next ? '→' : '·'}</span><span>${esc(s.t)}</span>${s === g.next ? ` <button class="btn sm pri" data-a="nav" data-v="${s.v}">바로 가기</button>` : ''}</li>`).join('')}</ol>
      <p class="note">할 일을 마치면 자동으로 체크됩니다. 각 화면 제목 옆 "?"에서 도움말을 볼 수 있습니다.</p></section>`;
  }
  UI.on('guide-off', () => { const w = W(); G.Guide.ensure(w).on = false; UI.render(); });
  UI.on('inbox-read', d => { const i = W().inbox.find(x => x.id === d.id); if (i) i.read = true; UI.render(); });
  UI.on('rfa', d => { const ok = G.FA.userMatch(W(), d.pid, d.m === '1'); UI.toast(d.m === '1' ? (ok ? '오퍼시트를 매칭했습니다.' : '<span class="err">규정상 매칭할 수 없어 선수가 이적했습니다.</span>') : '매칭을 포기했습니다.'); });

  UI.gameRow = s => {
    const w = W(); const home = s.home === w.userTid; const opp = home ? s.away : s.home;
    const my = home ? s.hs : s.as, op = home ? s.as : s.hs;
    const g = w.games[s.gid];
    return `<tr><td>${G.Season.dateOf(w, s.day)}</td><td>${home ? 'vs' : '@'} ${UI.abbr(opp)}</td><td class="${my > op ? 'ok' : 'err'}">${my > op ? 'W' : 'L'} ${my}-${op}${g && g.ot ? ` (${g.ot}OT)` : ''}</td><td>${g && g.box ? `<button class="btn sm" data-a="box" data-gid="${s.gid}">박스스코어</button>` : ''}</td></tr>`;
  };

  // ---------------- Owner & goals
  V.owner = w => {
    const t = w.teams[w.userTid]; const o = t.owner; const g = t.goals || {};
    const trait = (k, v, lo, hi) => `<div class="row"><span style="width:120px" class="muted">${k}</span><div class="bar acc" style="flex:1;max-width:240px"><i style="width:${Math.round(v * 100)}%"></i></div><span class="note">${v < 0.35 ? lo : v > 0.65 ? hi : '중간'}</span></div>`;
    const evals = (w.gm.evals || []).slice().reverse();
    const view = t.aiStrategyView;
    return `${UI.head('구단주·목표', `구단주 ${esc(o.name)}${o.style && o.style !== 'random' && G.Profile ? ` (${esc(G.Profile.OWNER[o.style].label)})` : ''} — 성향은 프런트 오피스의 관찰에 기반한 평가입니다.`)}
      <div class="grid two">
        <section class="panel"><header><h3>구단주 성향</h3></header>
          ${trait('재정력', o.wealth, '제한적', '막강')}${trait('사치세 감수', o.taxTolerance, '회피', '감수')}${trait('우승 욕구', o.winDesire, '낮음', '강함')}${trait('인내심', o.patience, '조급', '장기적')}${trait('간섭 정도', o.meddling, '위임형', '간섭형')}
          ${(() => { const f = G.CBA.taxFatigue(w, w.userTid); return f < 0.999 ? `<p class="note">사치세 피로: 연속 납부·최근 5시즌 세금 누적으로 실제 감수 성향이 ${Math.round(o.taxTolerance * 100)} → ${Math.round(o.taxTolerance * f * 100)}으로 낮아졌습니다(예산 한도에 반영).</p>` : ''; })()}
        </section>
        <section class="panel"><header><h3>${seasonLabel(w.season)} 목표</h3></header>
          <div class="kpis"><div class="kpi"><div class="k">목표 승수</div><div class="v">${g.wins || '—'}</div></div><div class="kpi"><div class="k">플레이오프</div><div class="v">${g.playoffs ? '필수' : '선택'}</div></div><div class="kpi"><div class="k">예산 한도(페이롤)</div><div class="v">${g.budget ? fmtM(g.budget) : '—'}</div></div></div>
          <p>${esc(g.text || '')}${g.development ? ` · ${esc(g.development)}` : ''}</p>
          <p class="note">예산 한도는 구단주 승인 기준이며, 리그 규정상 거래 가능 여부(CBA)와 별개로 계산됩니다.</p>
        </section>
        <section class="panel"><header><h3>구단 운영 방향</h3></header>
          <p>현재 방향: ${UI.stratChip(t.strategy)} ${view ? `<span class="note">프런트 분석 권고: ${G.AI.label(view.s)} (${esc(view.reason)})</span>` : ''}</p>
          <div class="row">${['contend', 'retool', 'rebuild'].map(s => `<button class="btn ${t.strategy === s ? 'pri' : ''}" data-a="set-strategy" data-v="${s}">${G.AI.label(s)}</button>`).join('')}</div>
          <p class="note">방향은 우리 프런트의 선수·픽 가치 평가(트레이드 센터의 가치 지표)와 구단주 목표에 반영됩니다. 다음 시즌 목표는 시즌 종료 후 다시 설정됩니다.</p>
        </section>
        <section class="panel"><header><h3>구단주 지시</h3></header>${(w.directives || []).length ? `<div class="tw"><table><tbody>${w.directives.slice().reverse().map(d => `<tr><td>${seasonLabel(d.season)}</td><td>${esc(d.text)}</td><td>${typeof d.due === 'number' ? G.Season.dateOf(w, d.due) + '까지' : '시즌 종료'}</td><td><span class="chip ${d.status === 'met' ? 'good' : d.status === 'failed' ? 'bad' : d.status === 'active' ? 'acc' : ''}">${{ active: '진행 중', met: '이행', failed: '불이행', withdrawn: '철회', expired: '만료' }[d.status] || d.status}</span>${d.accepted ? ' <span class="note">수용</span>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">아직 지시가 없습니다. 간섭 성향이 높은 구단주일수록 시즌 중 지시가 잦습니다.</p>'}</section>
        <section class="panel"><header><h3>시즌 평가 이력</h3></header>
          ${evals.length ? `<div class="tw"><table><thead><tr><th>시즌</th><th>구단</th><th class="n">승-패</th><th>PO</th><th class="n">페이롤</th><th class="n">신뢰</th><th>메모</th></tr></thead><tbody>${evals.map(e => `<tr><td>${seasonLabel(e.season)}</td><td>${UI.abbr(e.tid)}</td><td class="n">${e.w}-${e.l}</td><td>${e.champion ? '우승' : e.madePO ? `${e.roundsWon}R 통과` : '실패'}</td><td class="n">${fmtM(e.payroll)}</td><td class="n">${e.trustBefore}→${e.trustAfter}</td><td>${esc(e.notes.join(', '))}${e.fired ? ' · <span class="err">경질</span>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">첫 시즌 종료 후 평가가 기록됩니다.</p>'}
        </section>
      </div>${scenarioPanel(w)}${arenaPanel(w, t)}`;
  };
  function scenarioPanel(w) {
    const s = w.scenario; if (!s) return '';
    const st = { active: ['진행 중', 'warn'], won: ['성공', 'good'], lost: ['실패', 'bad'] }[s.status];
    return `<section class="panel"><header><h3>시나리오 · ${esc(s.title)}</h3><span class="chip ${st[1]}">${st[0]}</span></header><p>목표: ${esc(s.goal)} · 기한 ${seasonLabel(s.deadline)} 시즌 종료${s.why ? ` · ${esc(s.why)}` : ''}</p>${s.log.length ? `<div class="tw"><table><tbody>${s.log.map(x => `<tr><td>${seasonLabel(x.season)}</td><td class="n">${x.w}-${x.l}</td><td>${x.ok ? '목표 달성' : x.why ? esc(x.why) : '미달성'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">시즌이 끝날 때마다 판정합니다.</p>'}</section>`;
  }
  function arenaPanel(w, t) {
    const a = t.arena; if (!a) return '';
    const att = G.Franchise.attendance(w, t);
    const st = { ok: ['정상', 'good'], negotiating: ['시와 협상 중', 'warn'], expired: ['임대 만료(1년 단위)', 'bad'], construction: ['신구장 공사 중', 'warn'] }[a.status] || [a.status, ''];
    const fr = (w.league.franchise || {})[t.tid];
    const sc = (w.scenes || []).find(x => x.kind === 'arena' && x.tid === t.tid && x.status === 'open');
    return `<section class="panel"><header><h3>홈 구장 · ${esc(a.name)}</h3><span class="chip ${st[1]}">${st[0]}</span></header>
      <div class="kpis"><div class="kpi"><div class="k">수용 인원</div><div class="v">${a.capacity.toLocaleString()}</div><div class="s">${a.built} 개장/보수${a.real ? ' · 실제 구장' : ' · 가상'}</div></div>
      <div class="kpi"><div class="k">구장 상태</div><div class="v">${Math.round(a.condition)}/100</div><div class="s">노후화 연 1~2점</div></div>
      <div class="kpi"><div class="k">관중 점유율(추정)</div><div class="v">${Math.round(att.rate * 100)}%</div><div class="s">수입 계수 ×${att.mult.toFixed(2)}</div></div>
      <div class="kpi"><div class="k">임대 만료</div><div class="v">${G.util.seasonLabel(a.leaseEnd)}</div><div class="s">공공 분담 ${Math.round(a.publicShare * 100)}%</div></div></div>
      ${a.project ? `<p>신구장 <b>${esc(a.project.name)}</b> 공사 중 — ${a.project.left}시즌 남음 · ${a.project.capacity.toLocaleString()}석 · 공공 분담 ${Math.round(a.project.publicShare * 100)}%</p>` : ''}
      ${sc ? `<div class="callout">구장 협상 입장을 정해야 합니다. <button class="btn sm" data-a="scene" data-id="${sc.id}">협상 장면 열기</button></div>` : a.userStance ? `<p class="note">이번 협상 입장: ${{ A: '공공 자금 최대 요구', B: '구단 부담 확대', C: '신구장 추진', D: '구단주 위임' }[a.userStance]}</p>` : ''}
      ${fr && fr.stage ? `<div class="callout warn">연고지 위기 단계: ${{ threat: '이전 검토 보도', application: '이전 신청', contraction: '해체 논의' }[fr.stage] || fr.stage} (위기 지수 ${fr.distress.toFixed(1)})</div>` : ''}
      <p class="note">관중과 구장 상태는 경기 수입에 반영됩니다. 임대가 끝날 때까지 시와 합의하지 못하면 연고지 이전 위기로 이어질 수 있습니다. 임대 조건, 구장 상태, 협상 과정은 시뮬레이션입니다.</p></section>`;
  }
  UI.on('set-strategy', d => { const w = W(); const t = w.teams[w.userTid]; t.strategy = d.v; t.strategyReason = 'GM 결정'; w.decisions.push({ season: w.season, day: w.day, kind: 'strategy', text: `구단 방향을 ${G.AI.label(d.v)}(으)로 설정` }); UI.render(); });

  // ---------------- Roster
  V.roster = w => {
    const tid = w.userTid;
    const ps = w.teamRoster[tid].map(id => w.players[id]);
    const std = ps.filter(p => p.contract.type !== 'twoway').sort((a, b) => UI.obs(b).ovr - UI.obs(a).ovr);
    const tw = ps.filter(p => p.contract.type === 'twoway');
    const rc = CBA.rosterCounts(w, tid);
    const rows = list => list.map(p => {
      const s = p.stats.filter(x => x.season === w.season && !x.playoffs);
      const agg = s.reduce((a, x) => { a.gp += x.gp; a.min += x.min; a.pts += x.pts; a.reb += x.orb + x.drb; a.ast += x.ast; return a; }, { gp: 0, min: 0, pts: 0, reb: 0, ast: 0 });
      const g = Math.max(1, agg.gp);
      const lab = G.Value.contractLabel(w, tid, p);
      return `<tr><td class="name">${UI.pname(p)}</td><td>${esc(p.pos)}</td><td class="n">${p.age}</td><td>${UI.ovrCell(p)}</td><td>${UI.potCell(p)}</td><td>${esc(G.Players.archetype(p.attrs, p.pos))}</td><td class="n">${agg.gp}</td><td class="n">${(agg.min / g).toFixed(1)}</td><td class="n">${(agg.pts / g).toFixed(1)}</td><td class="n">${(agg.reb / g).toFixed(1)}</td><td class="n">${(agg.ast / g).toFixed(1)}</td><td>${UI.contractShort(p)}</td><td>${UI.moodChip(p)}</td><td>${lab ? `<span class="chip ${lab.includes('악성') ? 'bad' : 'good'}">${lab}</span>` : ''} ${UI.injChip(p)} ${p.extension ? '<span class="chip info">연장 체결</span>' : ''}</td>
        <td>${p.contract.type === 'twoway' ? `<button class="btn sm" data-a="convert-tw" data-id="${p.id}">정규 전환</button> ` : ''}<button class="btn sm ${(w.teams[tid].tradeBlock || []).includes(p.id) ? 'pri' : ''}" data-a="block" data-id="${p.id}">블록</button> <button class="btn sm" data-a="to-trade" data-id="${p.id}">트레이드</button> <button class="btn sm danger" data-a="ask-waive" data-id="${p.id}">방출</button></td></tr>`;
    }).join('');
    const head = `<thead><tr><th>이름</th><th>포지션</th><th class="n">나이</th><th>관측 OVR</th><th>잠재력 추정</th><th>아키타입</th><th class="n">G</th><th class="n">MIN</th><th class="n">PTS</th><th class="n">REB</th><th class="n">AST</th><th>계약</th><th>기분</th><th>상태</th><th></th></tr></thead>`;
    const ct = G.Match.continuity ? G.Match.continuity(w) : null;
    const ctTxt = ct ? ` · 로스터 연속성 ${Math.round(ct.map[tid] * 100)}%(리그 평균 ${Math.round(ct.mean * 100)}%, ${Object.values(ct.map).filter(v => v > ct.map[tid]).length + 1}위 — 지난 시즌 출전 시간 중 남아 있는 선수 몫, 시즌 초반 경기력에 영향)` : '';
    return `${UI.head('로스터', `정규 ${rc.standard}/${CBA.maxStandard(w)} · 투웨이 ${rc.twoWay}/3${ctTxt} · 관측 OVR은 우리 스태프의 추정치(±는 불확실성)입니다. * 표시 계약은 연도별 금액이 추정값입니다.`)}
      ${UI.rosterTop ? UI.rosterTop(w) : ''}
      ${S.confirm && S.confirm.kind === 'waive' ? waiveConfirm(w, S.confirm.pid) : ''}
      <section class="panel"><header><h3>정규 계약</h3></header><div class="tw"><table>${head}<tbody>${rows(std)}</tbody></table></div></section>
      ${devPanel(w)}
      <section class="panel"><header><h3>투웨이 · 육성</h3><span class="note">투웨이 선수는 캡에 포함되지 않으며 경기 출전이 제한됩니다(감독 평가 -3). G리그 독립 경기 엔진은 아직 없습니다.</span></header>${tw.length ? `<div class="tw"><table>${head}<tbody>${rows(tw)}</tbody></table></div>` : '<p class="note">투웨이 선수 없음</p>'}</section>`;
  };
  // ---------------- Development & G League (v0.29)
  V.gleague = w => {
    const GL = G.GLeague, tid = w.userTid, t = w.teams[tid];
    const ros = w.teamRoster[tid].map(id => w.players[id]);
    const st = ((w.gleague || {}).seasons || {})[w.season]; const rec = st && st.standings[tid];
    const assigned = ros.filter(p => p.assigned), tw = ros.filter(p => p.contract.type === 'twoway'), aff = GL.affiliatePlayers(w, tid), camp = GL.ex10List(w, tid);
    const glCell = p => { const g = p.glStats && p.glStats[w.season]; return g && g.gp ? `${g.gp}경기 · ${(g.min / g.gp).toFixed(1)}분 · ${(g.pts / g.gp).toFixed(1)}점 ${(g.reb / g.gp).toFixed(1)}리 ${(g.ast / g.gp).toFixed(1)}어` : '<span class="note">기록 없음</span>'; };
    const inSeason = w.phase === 'regular' || w.phase === 'preseason';
    const cands = ros.filter(p => !p.assigned && p.contract.type !== 'twoway').map(p => ({ p, o: G.Scouting.obsOvr(w, tid, p) })).sort((a, b) => a.o - b.o).slice(0, 8);
    const exPool = (w.phase === 'freeagency' || w.phase === 'preseason') ? w.freeAgents.map(id => w.players[id]).filter(p => p && p.status === 'fa' && (p.yos || 0) <= 3 && p.age <= 27 && p.attrs).map(p => ({ p, c: G.FA.consensusOvr(w, p) })).filter(x => x.c >= 44).sort((a, b) => b.c - a.c).slice(0, 25) : [];
    const lg = st ? Object.entries(st.standings).map(([k, v]) => ({ k, ...v })).sort((a, b) => b.w / Math.max(1, b.w + b.l) - a.w / Math.max(1, a.w + a.l)) : [];
    return `${UI.head('육성·G리그', `${GL.affName(w, tid)} · 어사인먼트·콜업, 투웨이, Exhibit 10 캠프 계약. NBA 출전이 부족한 젊은 선수는 G리그 출전 시간이 성장에 40% 비중으로 반영됩니다.`)}
      <div class="kpis"><div class="kpi"><div class="k">${esc(GL.affName(w, tid))}</div><div class="v">${rec ? `${rec.w}-${rec.l}` : '—'}</div><div class="s">G리그 시즌 성적</div></div><div class="kpi"><div class="k">어사인</div><div class="v">${assigned.length}</div></div><div class="kpi"><div class="k">투웨이</div><div class="v">${tw.length}/3</div></div><div class="kpi"><div class="k">제휴 선수</div><div class="v">${aff.length}</div><div class="s">Exhibit 10 방출 후 합류</div></div><div class="kpi"><div class="k">Exhibit 10</div><div class="v">${camp.length}/${GL.EX10_MAX}</div><div class="s">훈련캠프</div></div></div>
      <div class="grid two">
        <section class="panel"><header><h3>G리그 어사인 중</h3></header>${assigned.length ? `<div class="tw"><table><tbody>${assigned.map(p => `<tr><td class="name">${UI.pname(p)}</td><td>${UI.ovrCell(p)}</td><td class="note">${glCell(p)}</td><td><button class="btn sm" data-a="gl-recall" data-id="${p.id}">콜업</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="note">없음</p>'}
          ${inSeason ? `<h4>보낼 수 있는 선수(관측 OVR 낮은 순)</h4><div class="tw"><table><tbody>${cands.map(({ p }) => `<tr><td class="name">${UI.pname(p)}</td><td class="n">${p.age}세 · ${p.yos || 0}년차</td><td>${UI.ovrCell(p)}</td><td><button class="btn sm" data-a="gl-assign" data-id="${p.id}">G리그 어사인</button></td></tr>`).join('')}</tbody></table></div><p class="note">NBA 경력 3년 이하는 자유롭게, 그 이상은 본인 동의가 필요합니다. 어사인된 선수는 NBA 경기에 나서지 않습니다.</p>` : '<p class="note">어사인은 시즌 중에만 가능합니다.</p>'}</section>
        <section class="panel"><header><h3>투웨이 · 제휴 선수</h3></header><div class="tw"><table><tbody>${tw.map(p => `<tr><td class="name">${UI.pname(p)} <span class="chip info">투웨이</span></td><td>${UI.ovrCell(p)}</td><td class="note">${glCell(p)}</td><td><button class="btn sm" data-a="convert-tw" data-id="${p.id}">정규 전환</button></td></tr>`).join('')}${aff.map(p => `<tr><td class="name">${UI.pname(p)} <span class="chip">제휴</span></td><td>${UI.ovrCell(p)}</td><td class="note">${glCell(p)}</td><td><button class="btn sm" data-a="fa-open" data-id="${p.id}">NBA 계약(콜업)</button></td></tr>`).join('') || ''}</tbody></table></div>${!tw.length && !aff.length ? '<p class="note">없음</p>' : '<p class="note">제휴 선수는 G리그 계약 신분이라 다른 NBA 구단도 계약할 수 있습니다.</p>'}</section>
      </div>
      ${camp.length || exPool.length ? `<section class="panel"><header><h3>Exhibit 10 (훈련캠프 계약)</h3><span class="note">1년 최저 연봉·비보장 · 구단당 ${GL.EX10_MAX}명 · 개막 때 정규/투웨이 전환 또는 방출 후 G리그 합류(보너스 ${G.util.fmtM(GL.EX10_BONUS)})</span></header>
        ${camp.length ? `<div class="tw"><table><tbody>${camp.map(p => `<tr><td class="name">${UI.pname(p)}</td><td>${UI.ovrCell(p)}</td><td><button class="btn sm" data-a="ex10-decide" data-id="${p.id}" data-v="standard">정규 전환</button><button class="btn sm" data-a="ex10-decide" data-id="${p.id}" data-v="twoway">투웨이 전환</button><button class="btn sm" data-a="ex10-decide" data-id="${p.id}" data-v="affiliate">방출 → G리그</button></td></tr>`).join('')}</tbody></table></div><p class="note">결정하지 않은 캠프 선수는 개막 때 방출되어 G리그 팀에 합류합니다.</p>` : ''}
        ${exPool.length ? `<details><summary>후보 FA (${exPool.length}명)</summary><div class="tw"><table><tbody>${exPool.map(({ p }) => `<tr><td class="name">${UI.pname(p)}${p.undrafted ? ' <span class="chip">미지명</span>' : ''}</td><td class="n">${p.age}세</td><td>${UI.ovrCell(p)}</td><td>${UI.potCell(p)}</td><td><button class="btn sm" data-a="ex10-sign" data-id="${p.id}">Exhibit 10</button></td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>` : ''}
      ${lg.length ? `<section class="panel"><header><h3>G리그 순위 (${seasonLabel(w.season)})</h3></header><div class="tw" style="max-height:320px"><table><tbody>${lg.map((r, i) => `<tr class="${r.k === tid ? 'me' : ''}"><td class="n">${i + 1}</td><td>${esc(GL.affName(w, r.k))}</td><td class="n">${r.w}-${r.l}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      <section class="panel"><header><h3>육성 프로그램</h3></header>${devPanel(w)}</section>`;
  };
  UI.on('gl-assign', d => { const w = W(); const r = G.GLeague.assign(w, w.userTid, d.id); UI.toast(r.ok ? 'G리그 어사인' : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('gl-recall', d => { const w = W(); const r = G.GLeague.recall(w, w.userTid, d.id); UI.toast(r.ok ? '콜업' : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('ex10-sign', d => { const w = W(); const r = G.GLeague.signEx10(w, w.userTid, d.id); UI.toast(r.ok ? 'Exhibit 10 계약' : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('ex10-decide', d => { const w = W(); const r = G.GLeague.campDecide(w, d.id, d.v); UI.toast(r.ok ? esc(r.text) : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  function devPanel(w) {
    const tid = w.userTid, D = G.DevProgram, ps = w.teamRoster[tid].map(id => w.players[id]);
    const plans = D.plans(w, tid), slots = D.slots(w, tid), m = D.mentor(w, tid), locked = D.locked(w);
    const young = ps.filter(p => p.age <= 25).sort((a, b) => a.age - b.age), vets = ps.filter(p => p.age >= 30).sort((a, b) => b.personality.leadership - a.personality.leadership);
    const frac = D.frac(w);
    return `<section class="panel"><header><h3>육성 프로그램 · ${seasonLabel(w.season)}</h3><span class="chip ${locked ? 'warn' : ''}">${locked ? '마감 — 시즌 뒤 성장에 반영' : `훈련 계획 ${plans.length}/${slots}`}</span></header>
      <p class="note">슬롯 수는 육성 스태프 수준 + 1입니다. 계획 1건당 ${fmtM(D.PLAN_COST)}가 시즌 말 스태프 비용에 더해집니다. 트레이드 마감까지 바꿀 수 있고${frac < 1 ? `, 지금 지정하면 효과는 남은 시즌 비율(${Math.round(frac * 100)}%)만큼 적용됩니다` : ''}. 효과는 시즌 뒤 성장 단계에서 반영됩니다(통제 실험 기준 계획 +0.27, 멘토 +0.36 OVR/시즌 수준).</p>
      <div class="grid two"><div><h4>개인 훈련 계획 (25세 이하)</h4><div class="tw"><table><thead><tr><th>선수</th><th class="n">나이</th><th>잠재력 추정</th><th class="n">근면</th><th></th></tr></thead><tbody>${young.map(p => `<tr><td class="name">${UI.pname(p)}</td><td class="n">${p.age}</td><td>${UI.potCell(p)}</td><td class="n">${p.personality.work}</td><td>${p.devFocus === w.season ? `<button class="btn sm pri" data-a="dev-focus" data-id="${p.id}" data-v="0" ${locked ? 'disabled' : ''}>계획 중 ✓</button>` : `<button class="btn sm" data-a="dev-focus" data-id="${p.id}" data-v="1" ${locked || plans.length >= slots ? 'disabled' : ''}>계획 지정</button>`}</td></tr>`).join('') || '<tr><td class="note">25세 이하 선수가 없습니다.</td></tr>'}</tbody></table></div></div>
      <div><h4>멘토 (30세 이상, 1명)</h4><div class="tw"><table><thead><tr><th>선수</th><th class="n">나이</th><th class="n">리더십</th><th></th></tr></thead><tbody>${vets.map(p => `<tr><td class="name">${UI.pname(p)}</td><td class="n">${p.age}</td><td class="n">${p.personality.leadership}</td><td>${m && m.id === p.id ? `<button class="btn sm pri" data-a="dev-mentor" data-id="" ${locked ? 'disabled' : ''}>멘토 ✓ (해제)</button>` : `<button class="btn sm" data-a="dev-mentor" data-id="${p.id}" ${locked ? 'disabled' : ''}>멘토 지정</button>`}</td></tr>`).join('') || '<tr><td class="note">30세 이상 선수가 없습니다.</td></tr>'}</tbody></table></div><p class="note">멘토 효과는 23세 이하 동료에게 적용되며 리더십과 유망주의 지도 수용성에 비례합니다. 멘토를 트레이드하면 효과가 사라집니다.</p></div></div></section>`;
  }
  UI.on('dev-focus', d => { const w = W(); const r = G.DevProgram.setFocus(w, w.userTid, d.id, d.v === '1'); if (!r.ok) UI.toast(`<span class="err">${esc(r.error)}</span>`); else w.decisions.push({ season: w.season, day: w.day, kind: 'dev', text: `${w.players[d.id].name} 개인 훈련 계획 ${d.v === '1' ? '지정' : '해제'}` }); UI.render(); });
  UI.on('dev-mentor', d => { const w = W(); const r = G.DevProgram.setMentor(w, w.userTid, d.id || null); if (!r.ok) UI.toast(`<span class="err">${esc(r.error)}</span>`); else w.decisions.push({ season: w.season, day: w.day, kind: 'dev', text: d.id ? `${w.players[d.id].name} 멘토 지정` : '멘토 해제' }); UI.render(); });
  function waiveConfirm(w, pid) {
    const p = w.players[pid];
    let dead = 0; if (p.contract.guaranteed !== false) for (let s = Math.max(w.season, p.contract.start); s <= p.contract.end; s++) dead += CBA.salaryIn(p.contract, s);
    const sp = G.FA.stretchPlan(w, w.userTid, p);
    const bo = G.Waivers ? G.Waivers.buyoutTerms(w, w.userTid, pid) : null;
    const wireNote = w.phase === 'regular' && p.contract.type !== 'twoway' && p.contract.type !== 'ten-day' ? ` 시즌 중 방출 선수는 ${G.Waivers.WIRE_DAYS}일간 웨이버에 올라 다른 구단이 계약을 승계할 수 있고(클레임), 그러면 우리 데드캡이 사라집니다.` : '';
    return `<div class="callout bad"><b>${esc(p.name)} 방출 확인</b>${wireNote} — 일반 방출: 잔여 보장액 ${fmtM(dead)}이 남은 계약 기간 그대로 데드캡이 됩니다.
      ${sp ? `<br>스트레치 방출: ${sp.error ? `<span class="err">${esc(sp.error)}</span>` : `${['regular', 'playin', 'playoffs'].includes(w.phase) ? '이번 시즌 연봉은 그대로, ' : ''}남은 ${fmtM(sp.total)}을 ${sp.span}시즌에 걸쳐 연 ${fmtM(sp.per)}씩 분산 (2N+1)`}` : ''} — 되돌릴 수 없습니다.
      <div class="row" style="margin-top:6px"><button class="btn danger" data-a="do-waive" data-id="${pid}">일반 방출 확정</button>${sp && !sp.error ? `<button class="btn danger" data-a="do-waive" data-id="${pid}" data-stretch="1">스트레치 방출 확정</button>` : ''}<button class="btn" data-a="cancel-confirm">취소</button></div>
      ${bo && bo.ok ? `<div style="margin-top:8px"><b>바이아웃 협상</b> — 잔여 ${fmtM(bo.total)} 중 선수 반납 ${fmtM(bo.giveback)}, 데드캡 ${fmtM(bo.dead)}. ${esc(bo.text)}${bo.agree ? `<div class="row" style="margin-top:6px"><button class="btn danger" data-a="do-buyout" data-id="${pid}">바이아웃 확정</button></div>` : ''}</div>` : bo && w.phase === 'regular' && w.day > w.calendar.tradeDeadline ? `<p class="note">바이아웃: ${esc(bo.error)}</p>` : ''}</div>`;
  }
  UI.on('do-buyout', d => { const w = W(); const r = G.Waivers.buyout(w, w.userTid, d.id); S.confirm = null; UI.toast(r.ok ? `바이아웃 완료 — ${fmtM(r.giveback)} 반납` : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('ask-waive', d => { S.confirm = { kind: 'waive', pid: d.id }; S.modal = null; S.view = 'roster'; UI.render(); window.scrollTo(0, 0); });
  UI.on('cancel-confirm', () => { S.confirm = null; UI.render(); });
  UI.on('do-waive', d => { const w = W(); const r = G.FA.waive(w, w.userTid, d.id, { stretch: d.stretch === '1' }); S.confirm = null; w.decisions.push({ season: w.season, day: w.day, kind: 'waive', text: `${w.players[d.id].name} 방출` }); UI.toast(r.ok ? '방출 완료' : `<span class="err">${esc(r.error)}</span>`); });

  // ---------------- Coach & tactics
  V.coach = w => {
    const t = w.teams[w.userTid]; const c = w.coaches[t.coachId];
    let rot = null; try { rot = G.Match.buildRotation(w, w.userTid); } catch (e) { rot = null; }
    const pool = Object.values(w.coaches).filter(x => !x.tid && !x.retired).sort((a, b) => b.quality - a.quality).slice(0, 8);
    const scheme = { switch: '스위치 수비', drop: '드롭 커버리지', aggressive: '공격적 압박', 'zone-mix': '존 혼합' };
    const staffEval = q => q >= 75 ? '최상급' : q >= 62 ? '상위' : q >= 50 ? '평균' : q >= 40 ? '평균 이하' : '약함';
    return `${UI.head('감독·전술', '전술·선발·교체·출전시간은 감독이 결정합니다. GM은 역할을 논의할 수 있지만 출전시간을 강제할 수 없습니다.')}
      <div class="grid two">
        <section class="panel"><header><h3>감독</h3></header>
          ${c ? `<h2>${esc(c.name)} <span class="note">${c.age}세 · 재임 ${c.tenure || 0}시즌 · 통산 ${c.record.w}-${c.record.l}</span></h2>
          <div class="kpis"><div class="kpi"><div class="k">스태프 평가</div><div class="v">${staffEval(c.quality)}</div></div><div class="kpi"><div class="k">페이스</div><div class="v">${c.pace > 0.6 ? '빠름' : c.pace < 0.4 ? '느림' : '보통'}</div></div><div class="kpi"><div class="k">3점 지향</div><div class="v">${c.threeBias > 0.6 ? '높음' : c.threeBias < 0.4 ? '낮음' : '보통'}</div></div><div class="kpi"><div class="k">수비</div><div class="v">${scheme[c.scheme]}</div></div><div class="kpi"><div class="k">로테이션</div><div class="v">${c.depth}인</div></div><div class="kpi"><div class="k">유망주 신뢰</div><div class="v">${c.youthTrust > 0.6 ? '높음' : c.youthTrust < 0.4 ? '낮음' : '보통'}</div></div></div>
          ${UI.benchPanel ? UI.benchPanel(w) : ''}
          ${S.confirm && S.confirm.kind === 'fire-coach' ? `<div class="callout bad">감독을 경질합니다. 위약금 ${G.Bench ? G.util.fmtM(G.Bench.buyout(w)) : '—'}(잔여 연봉의 75%)을 현금으로 지급하고, 아래 후보 중 새 감독을 선임해야 합니다(공석이면 시즌 시작 때 자동 선임). <button class="btn danger sm" data-a="fire-coach">경질 확정</button> <button class="btn sm" data-a="cancel-confirm">취소</button></div>` : `<div class="row"><button class="btn danger" data-a="ask-fire-coach">감독 경질</button></div>`}` : `<p>감독 공석 — 아래 후보 중 선임하세요.</p>`}
        </section>
        <section class="panel"><header><h3>예상 로테이션 (감독 판단)</h3></header>
          ${rot ? `<div class="tw"><table><thead><tr><th>#</th><th>선수</th><th>포지션</th><th class="n">목표 출전</th><th>역할 논의</th></tr></thead><tbody>${rot.players.map((x, i) => `<tr><td>${i < 5 ? '선발' : i + 1}</td><td class="name">${UI.pname(x.p)}</td><td>${esc(x.p.pos)}</td><td class="n">${(x.target / 60).toFixed(1)}분</td><td><button class="btn sm" data-a="role" data-id="${x.id}" data-d="1">비중 확대 요청</button> <button class="btn sm" data-a="role" data-id="${x.id}" data-d="-1">축소 요청</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="note">로테이션을 만들 수 있는 인원이 부족합니다.</p>'}
          <p class="note">요청은 감독의 고집(ego)과 선수 평가에 따라 받아들여지거나 거절됩니다. 승인되어도 실제 출전은 경기 상황·파울·피로에 따라 달라집니다.</p>
        </section>
        <section class="panel"><header><h3>감독 후보 (무직)</h3></header>
          <div class="tw"><table><thead><tr><th>이름</th><th class="n">나이</th><th>평가</th><th>페이스</th><th>수비</th><th></th></tr></thead><tbody>${pool.map(x => `<tr><td>${esc(x.name)}</td><td class="n">${x.age}</td><td>${staffEval(x.quality + G.hashNormal('cv', w.userTid, x.id) * 6)}</td><td>${x.pace > 0.6 ? '빠름' : x.pace < 0.4 ? '느림' : '보통'}</td><td>${scheme[x.scheme]}</td><td>${!c ? `<button class="btn sm pri" data-a="hire-coach" data-id="${x.id}">선임</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
          <p class="note">후보 평가는 우리 스태프의 판단이며 오차가 있습니다.</p>
        </section>
      </div>`;
  };
  UI.on('ask-fire-coach', () => { S.confirm = { kind: 'fire-coach' }; UI.render(); });
  UI.on('fire-coach', () => { const w = W(); const fr = G.Bench ? G.Bench.fire(w, 'GM 결정') : (G.AI.fireCoach(w, w.userTid, 'GM 결정'), {}); if (fr.cost) UI.toast(`위약금 ${G.util.fmtM(fr.cost)} 지급`); S.confirm = null; w.decisions.push({ season: w.season, day: w.day, kind: 'staff', text: '감독 경질' }); UI.render(); });
  UI.on('hire-coach', d => { const w = W(); G.AI.hireBestCoach(w, w.userTid, d.id); w.decisions.push({ season: w.season, day: w.day, kind: 'staff', text: `감독 ${w.coaches[d.id].name} 선임` }); UI.render(); });
  UI.on('role', d => {
    const w = W(); const t = w.teams[w.userTid]; const c = w.coaches[t.coachId]; const p = w.players[d.id];
    if (!c) return UI.toast('감독이 없습니다.');
    t.roleOverrides = t.roleOverrides || {};
    const cur = t.roleOverrides[d.id] || 0;
    const ok = (c.ego < 55 || G.util.clamp(cur * Number(d.d), -9, 9) < 2) && Math.abs(cur + Number(d.d) * 2) <= 4;
    if (ok) { t.roleOverrides[d.id] = cur + Number(d.d) * 2; UI.toast(`${esc(c.name)} 감독: "${esc(p.name)}의 역할을 ${d.d > 0 ? '늘려' : '줄여'} 보겠습니다."`); }
    else UI.toast(`${esc(c.name)} 감독: "로테이션은 제 판단으로 운영하겠습니다." (요청 거절)`);
    w.decisions.push({ season: w.season, day: w.day, kind: 'coach', text: `${p.name} 역할 ${d.d > 0 ? '확대' : '축소'} 요청 — ${ok ? '수용' : '거절'}` });
  });

  // ---------------- Staff & scouting
  V.staff = w => {
    const t = w.teams[w.userTid];
    const budget = (t.staff.scouting + t.staff.medical + t.staff.development) * 2.5;
    const trips = t.staff.scouting * 4;
    const used = Object.values(t.scoutFocus || {}).reduce((a, b) => a + b, 0);
    const pros = w.prospects.map(id => w.players[id]).filter(p => p.status === 'prospect');
    const lvl = (k, label, desc) => `<div class="row"><span style="width:110px">${label}</span>${[1, 2, 3, 4, 5].map(n => `<button class="btn sm ${t.staff[k] === n ? 'pri' : ''}" data-a="staff" data-k="${k}" data-v="${n}">${n}</button>`).join('')}<span class="note">${desc}</span></div>`;
    return `${UI.head('스태프·스카우팅', `스태프 예산 약 ${budget.toFixed(1)}M/시즌 (재정 결산에 반영) — 수준이 높을수록 정보 오차·부상 위험·성장 환경이 개선됩니다.`)}
      <div class="grid two">
        <section class="panel"><header><h3>부서 수준</h3></header>
          ${lvl('scouting', '스카우팅', '관측 OVR·잠재력 오차, 스카우팅 출장 횟수')}${lvl('medical', '의료', '부상 위험·진단 정확도')}${lvl('development', '육성', '젊은 선수 성장 환경')}
          <p class="note">수준 변경은 즉시 적용되며 시즌 재정 결산에서 비용으로 계산됩니다.</p>
        </section>
        ${scoutsPanel(w)}
      </div>
        <section class="panel"><header><h3>스카우팅 출장 (${w.season} 드래프트)</h3><span class="chip">${used}/${trips}회 사용</span></header>
          <p class="note">유망주 1명당 최대 4회. 출장할수록 해당 선수에 대한 우리 평가의 불확실성이 줄어듭니다(진짜 잠재력을 정확히 보여주지는 않습니다).</p>
          <div class="tw" style="max-height:420px"><table><thead><tr><th>유망주</th><th>포지션</th><th class="n">나이</th><th>출신</th><th>관측 OVR</th><th>잠재력 추정</th><th>신뢰도</th><th>지역(담당)</th><th>컴바인</th><th class="n">출장</th><th></th><th>워크아웃·인터뷰</th></tr></thead><tbody>${pros.sort((a, b) => G.Scouting.obsPotential(w, w.userTid, b).est - G.Scouting.obsPotential(w, w.userTid, a).est).slice(0, 60).map(p => { const r = UI.obs(p); const f = (t.scoutFocus || {})[p.id] || 0; return `<tr><td class="name">${UI.pname(p)}</td><td>${esc(p.pos)}</td><td class="n">${p.age}</td><td>${esc(p.origin || '')}</td><td>${UI.ovrCell(p)}</td><td>${UI.potCell(p)}</td><td>${r.confidence}</td><td>${esc(G.Scouts.REGIONS[G.Scouts.regionOf(p)])}${(() => { const c = G.Scouts.coverage(w, w.userTid, p); return c ? ` <span class="note">${esc(c.name)}(${c.skill})</span>` : ' <span class="chip warn">담당 없음</span>'; })()}</td><td>${combineCell(p)}</td><td class="n">${f}</td><td><button class="btn sm" data-a="scout" data-id="${p.id}" ${used >= trips || f >= 4 ? 'disabled' : ''}>출장</button></td><td>${woCell(w, p)}</td></tr>`; }).join('')}</tbody></table></div>
        </section>
      `;
  };
  function combineCell(p) {
    const c = p.combine; if (!c) return '<span class="note">컴바인 전</span>';
    if (!c.invited) return '<span class="note">미초청</span>';
    if (c.skipDrills) return `<span class="note">신장 ${Math.floor(c.ht / 12)}'${c.ht % 12}" · 윙 ${Math.floor(c.ws / 12)}'${c.ws % 12}" · 측정만</span>`;
    return `<span class="note">윙 ${Math.floor(c.ws / 12)}'${c.ws % 12}" · 버티컬 ${c.vert}" · 레인 ${c.lane}s · 스프린트 ${c.sprint}s</span>`;
  }
  function woCell(w, p) {
    const u = w.userTid, wo = p.workoutNotes && p.workoutNotes[u], iv = p.interviews && p.interviews[u];
    return `${wo ? `<span class="note">슈팅 ${wo.shooting} · 운동 ${wo.athletic} · 활동량 ${wo.motor}</span>` : `<button class="btn sm" data-a="workout" data-id="${p.id}">워크아웃</button>`} ${iv ? `<span class="note">성실 ${iv.work} · 코칭 ${iv.coachable}${iv.flag ? ` <span class="chip bad">${esc(iv.flag)}</span>` : ''}</span>` : `<button class="btn sm" data-a="interview" data-id="${p.id}">인터뷰</button>`}`;
  }
  UI.combineCell = combineCell; UI.woCell = (w, p) => woCell(w, p);
  function scoutsPanel(w) {
    const S2 = G.Scouts, u = w.userTid, sc = S2.ensure(w, u), pl = S2.pool(w), L = S2.limits(w, u), U = S2.used(w, u);
    return `<section class="panel"><header><h3>스카우트 (${sc.length}명)</h3><span class="note">인원 = 스카우팅 수준 + 1 · 연봉 합계 ${G.util.fmtM(S2.salaries(w, u))} · 워크아웃 ${U.workouts}/${L.workouts} · 인터뷰 ${U.interviews}/${L.interviews}</span></header>
      <div class="tw"><table><thead><tr><th>이름</th><th>주 지역</th><th>담당 배정</th><th>전문</th><th class="n">능력</th><th>보고서 성향</th><th class="n">연봉</th></tr></thead><tbody>${sc.map(s => `<tr><td class="name">${esc(s.name)}</td><td>${esc(S2.REGIONS[s.region])}</td><td><select data-a-change="scout-assign" data-id="${s.id}">${Object.entries(S2.REGIONS).map(([k, l]) => `<option value="${k}" ${s.assign === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td><td>${esc(S2.SPECS[s.spec])}</td><td class="n">${'★'.repeat(s.skill)}</td><td>${S2.biasKnown(w, s) ? esc(S2.BIAS[s.bias]) : '<span class="note">아직 파악 중(함께 2시즌 후)</span>'}</td><td class="n">${G.util.fmtM(s.salary)}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">담당 지역 유망주에 대한 오차가 줄고(능력 5 ≈ −35%), 전문 분야 능력치는 더 정확히 보입니다. 스카우트마다 숨은 성향이 있어 같은 선수를 체계적으로 높게·낮게 볼 수 있습니다. 컴바인 측정은 모든 구단에 공개되고, 워크아웃·인터뷰는 우리만 압니다.</p>
      ${pl.length ? `<details><summary>스카우트 시장 (${pl.length}명)</summary><div class="tw"><table><tbody>${pl.map(c => `<tr><td class="name">${esc(c.name)}</td><td>${esc(S2.REGIONS[c.region])}</td><td>${esc(S2.SPECS[c.spec])}</td><td class="n">${'★'.repeat(c.skill)}</td><td class="n">${G.util.fmtM(c.salary)}</td><td><select data-a-change="scout-hire" data-id="${c.id}"><option value="">교체 대상 선택…</option>${sc.map(s => `<option value="${s.id}">${esc(s.name)} (${s.skill})</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>`;
  }
  UI.on('scout-assign', (d, el) => { const w = W(); G.Scouts.assign(w, d.id, el.value); UI.render(); });
  UI.on('scout-hire', (d, el) => { if (!el.value) return; const w = W(); const r = G.Scouts.hire(w, d.id, el.value); UI.toast(r.ok ? '스카우트 교체 완료' : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('workout', d => { const w = W(); const r = G.Scouts.workout(w, w.userTid, d.id); UI.toast(r.ok ? esc(r.text) : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('interview', d => { const w = W(); const r = G.Scouts.interview(w, w.userTid, d.id); UI.toast(r.ok ? esc(r.text) : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('staff', d => { const w = W(); w.teams[w.userTid].staff[d.k] = Number(d.v); w.decisions.push({ season: w.season, day: w.day, kind: 'staff', text: `${d.k} 부서 수준 ${d.v}` }); UI.render(); });
  UI.on('scout', d => { const w = W(); const t = w.teams[w.userTid]; t.scoutFocus = t.scoutFocus || {}; t.scoutFocus[d.id] = (t.scoutFocus[d.id] || 0) + 1; UI.render(); });

  // ---------------- Health
  V.health = w => {
    const ps = w.teamRoster[w.userTid].map(id => w.players[id]);
    const league = Object.values(w.players).filter(p => p.tid && p.injury && p.injury.days > 0 && p.tid !== w.userTid).sort((a, b) => b.injury.days - a.injury.days).slice(0, 25);
    return `${UI.head('건강·의료', '게임용 가상 의료 모델입니다. 실제 의학 정보가 아닙니다. 의료진 추정치에는 진단 불확실성이 있습니다.')}
      <section class="panel"><header><h3>우리 팀 의료 리포트</h3></header><div class="tw"><table><thead><tr><th>선수</th><th class="n">나이</th><th>현재 상태</th><th class="n">예상 복귀</th><th>취약 부위(추정)</th><th>위험도</th><th class="n">누적 부하</th><th class="n">부상 이력</th></tr></thead><tbody>${ps.map(p => { const m = G.Scouting.medicalView(w, w.userTid, p); return `<tr><td class="name">${UI.pname(p)}</td><td class="n">${p.age}</td><td>${p.injury && p.injury.days > 0 ? `<span class="chip bad">${esc(p.injury.desc)}</span>` : p.rust ? '<span class="chip warn">경기 감각 회복 중</span>' : '<span class="chip good">출전 가능</span>'}</td><td class="n">${p.injury && p.injury.days > 0 ? '~' + p.injury.estDays + '일' : ''}</td><td>${m.known ? esc(bodyKo(m.weakest)) : ''}</td><td>${m.known ? `<span class="chip ${m.risk === '높음' ? 'bad' : m.risk === '보통' ? 'warn' : 'good'}">${m.risk}</span>` : ''}</td><td class="n">${Math.round(p.hidden.load)}</td><td class="n">${p.injuries.length}</td></tr>`; }).join('')}</tbody></table></div></section>
      <section class="panel"><header><h3>리그 주요 부상자</h3></header><div class="tw"><table><tbody>${league.map(p => `<tr><td>${UI.abbr(p.tid)}</td><td class="name">${UI.pname(p)}</td><td>${esc(p.injury.desc)}</td><td class="n">${p.injury.severity === 'major' ? '장기' : '~' + (p.injury.estDays || p.injury.days) + '일'}</td></tr>`).join('') || '<tr><td>없음</td></tr>'}</tbody></table></div><p class="note">타 구단 부상은 공개 보고 기준입니다.</p></section>`;
  };
  function bodyKo(b) { return { kneeL: '왼쪽 무릎', kneeR: '오른쪽 무릎', ankle: '발목', achilles: '아킬레스건', hamstring: '햄스트링', back: '허리', foot: '발', shoulder: '어깨' }[b] || b; }
  UI.bodyKo = bodyKo;

  // ---------------- Player card
  UI.openPlayer = pid => { S.modal = () => playerCard(pid); UI.render(); };
  function playerCard(pid) {
    const w = W(); const p = w.players[pid];
    if (!p) return `<div class="mh"><div><h2>기록 정리된 선수</h2></div><span class="spacer"></span><button class="btn" data-a="close-modal">닫기</button></div><p class="note">은퇴 후 10시즌이 지나고 출전 82경기 미만·수상 없음이라 세이브 경량화로 상세 기록이 정리된 선수입니다.</p>`;
    const r = UI.obs(p); const at = G.Scouting.obsAttrs(w, w.userTid, p);
    const truth = w.settings.debugTruth;
    const groups = !p.attrs ? `<p class="note">보관된 은퇴 선수입니다 — 능력치·내부 데이터는 세이브 용량 관리를 위해 은퇴 1년 뒤 정리되며, 기록·수상·이력과 최고 OVR(${p.peak ? p.peak.ovr : '—'})만 보존됩니다.</p>` : Object.entries(G.Players.GROUPS).map(([g, keys]) => `<div class="g"><h4>${g}</h4>${keys.map(k => { const v = truth ? p.attrs[k] : at[k].v; return `<div class="a"><span>${G.Players.ATTR_KO[k]}</span><span class="v">${v}</span><div class="bar"><i style="width:${v}%"></i></div></div>`; }).join('')}</div>`).join('');
    const lines = p.stats.slice().sort((a, b) => a.season - b.season || (a.playoffs ? 1 : 0) - (b.playoffs ? 1 : 0));
    const statRows = lines.map(s => { const x = G.History.perGame(s); return `<tr><td>${seasonLabel(s.season)}${s.playoffs ? ' PO' : ''}</td><td>${UI.abbr(s.tid)}</td><td class="n">${s.gp}</td><td class="n">${s.gs}</td><td class="n">${x.min.toFixed(1)}</td><td class="n">${x.pts.toFixed(1)}</td><td class="n">${x.reb.toFixed(1)}</td><td class="n">${x.ast.toFixed(1)}</td><td class="n">${x.stl.toFixed(1)}</td><td class="n">${x.blk.toFixed(1)}</td><td class="n">${x.tov.toFixed(1)}</td><td class="n">${(x.fg * 100).toFixed(1)}</td><td class="n">${(x.tp * 100).toFixed(1)}</td><td class="n">${(x.ft * 100).toFixed(1)}</td><td class="n">${(x.ts * 100).toFixed(1)}</td><td class="n">${x.pm.toFixed(1)}</td></tr>`; }).join('');
    const tot = G.Dev.careerTotals(p);
    const c = p.contract;
    const contractRows = c && !c.expired ? c.salaries.map((s, i) => { const yr = c.start + i; const o = (c.options || []).find(x => x.season === yr); return `<tr><td>${seasonLabel(yr)}</td><td class="n">${fmtM(s)}</td><td>${o ? o.kind + (o.result ? ` (${o.result === 'exercised' ? '행사' : '거부'})` : '') : ''}${(c.notGuaranteed || []).includes(yr) ? ` <span class="chip warn" title="방출하면 이 연도 연봉은 데드캡이 되지 않습니다(이번 시즌은 1월 10일 보장일 전까지 지급분만)">비보장</span>` : ''}${c.partialGtd && c.partialGtd[yr] && !c.partialGtd[yr].full ? (c.partialGtd[yr].amount ? ` <span class="chip warn" title="방출하면 보장분만 데드캡이 됩니다. ${c.partialGtd[yr].fullAt === 'opening' ? '개막일에' : '1월 10일에'} 전액 보장으로 바뀝니다${c.partialGtd[yr].step ? ` (개막일부터 보장분 ${fmtM(c.partialGtd[yr].step)})` : ''}. 출처: ${esc(c.partialGtd[yr].source || '')}">부분 보장 ${fmtM(c.partialGtd[yr].amount)}</span>` : ` <span class="chip" title="원문에 부분 보장이라고만 있고 금액이 공개되지 않아, 방출 계산에서는 전액 보장으로 처리합니다.">부분 보장(금액 미확인)</span>`) : ''}</td></tr>`; }).join('') : '';
    const med = G.Scouting.medicalView(w, w.userTid, p);
    const mine = p.tid === w.userTid;
    const fa = p.status === 'fa';
    const val = p.tid || fa ? G.Value.playerValue(w, w.userTid, p) : null;
    const lab = p.contract && !p.contract.expired ? G.Value.contractLabel(w, w.userTid, p) : '';
    const tx = p.transactions.slice(-8).reverse();
    const dv = p.hidden ? G.Scouting.durabilityView(w, w.userTid, p) : null;
    const draftTxt = p.draft && p.draft.year ? `${p.draft.year} ${p.draft.round ? p.draft.round + '라운드' + (p.draft.pick ? ' ' + p.draft.pick + '순위' : '') : '미지명'}${p.draft.tid && w.teams[p.draft.tid] ? ` · ${UI.abbr(p.draft.tid)}` : ''}` : (p.draft && p.draft.round === 0 ? '미지명' : '—');
    const ranked = p.attrs ? Object.keys(at).filter(k => G.Players.ATTR_KO[k]).map(k => [k, truth ? p.attrs[k] : at[k].v]).sort((a, b) => b[1] - a[1]) : [];
    const strengths = ranked.slice(0, 3), weaknesses = ranked.slice(-2).reverse();
    const prof = [['신체', `${p.ht || '—'}cm · ${p.wt || '—'}kg`, p.ws ? `윙스팬 ${p.ws}cm` : '윙스팬 측정 기록 없음'], ['생년월일', esc(birthKo(p.birthDate) || (p.born ? p.born + '년' : '—')), `${p.age}세`], ['국적·출신', esc(p.country || '—'), esc(p.origin && p.origin !== p.country ? p.origin : '')], ['드래프트', draftTxt, ''], ['NBA 경력', `${p.yos != null ? p.yos : '—'}년차`, p.birdTid && p.tid === p.birdTid && p.birdYears ? `버드 권리 ${p.birdYears}년` : ''], ['계약', p.contract && !p.contract.expired ? esc(UI.contractShort(p)) : '—', p.contract && !p.contract.expired ? `${seasonLabel(p.contract.end)}까지` : '']];
    return `<div class="mh">${UI.person(p.id, { kind: 'player', tid: p.tid, size: 72 })}<div class="pid"><div class="nm"><h2>${esc(p.name)}</h2>${p.number ? `<span class="num">#${esc(String(p.number))}</span>` : ''}</div><div class="sub">${esc(p.pos)} · ${p.tid ? esc(UI.tname(p.tid)) : statusKo(p.status)}${p.status === 'overseas' && p.abroad ? ` (${esc(p.abroad.name)}, ${p.abroad.until}년까지)` : ''}${''}</div><div class="row"><span class="chip">${esc(G.Players.archetype(p.attrs, p.pos))}</span>${p.tid === w.userTid && p.devFocus === w.season ? '<span class="chip info">개인 훈련 계획</span>' : ''}${p.tid === w.userTid && p.mentor === w.season ? '<span class="chip good">멘토</span>' : ''}${(p.devNotes || []).length ? `<span class="chip" title="${esc(p.devNotes.map(n => `${seasonLabel(n.season)}: ${[n.focus ? '훈련 계획' : '', n.mentor ? '멘토 ' + n.mentor : ''].filter(Boolean).join(', ')} +${Math.round(n.envBonus * 100)}%`).join(' / '))}">육성 이력 ${p.devNotes.length}</span>` : ''}${p.source && p.source.startsWith('estimated') ? '<span class="chip warn">능력치 추정 데이터</span>' : p.statBasis ? '<span class="chip info">실제 기록 기반 능력치</span>' : ''}${UI.injChip(p)}</div></div><span class="spacer"></span><button class="btn" data-a="close-modal">닫기</button></div>
      <div class="prof">${prof.map(([k, v, x]) => `<div><span>${k}</span><b>${v}</b>${x ? `<i>${x}</i>` : ''}</div>`).join('')}</div>
      <div class="kpis">
        <div class="kpi"><div class="k">관측 OVR</div><div class="v">${truth ? G.Scouting.trueOvr(p) : r.ovr}</div><div class="s">범위 ${r.lo}–${r.hi} · 신뢰도 ${r.confidence}</div></div>
        <div class="kpi"><div class="k">잠재력 추정</div><div class="v">${truth ? p.hidden.potential : r.potential.est}</div><div class="s">${r.potential.lo}–${r.potential.hi}</div></div>
        <div class="kpi"><div class="k">관측 표본</div><div class="v">${r.gamesSeen != null ? r.gamesSeen + '경기' : '스카우팅'}</div><div class="s">최근 3시즌</div></div>
        <div class="kpi"><div class="k">우리 팀 기준 가치</div><div class="v">${val != null ? (val >= 0 ? '+' : '') + val.toFixed(2) : '—'}</div><div class="s">${lab || '캡 대비 잉여가치 지표'}</div></div>
        <div class="kpi"><div class="k">부상 내구도</div><div class="v">${dv ? dv.v : '—'}<small class="kl"> ${dv ? dv.label : ''}</small></div><div class="s">${dv ? `${dv.known ? '팀 의료진 평가' : '공개 출전·부상 기록 기반'} · ${dv.lo}–${dv.hi}` : '보관된 은퇴 선수'}</div></div>
      </div>
      ${truth ? '<div class="callout warn">디버그 모드: 내부 진실 데이터를 표시 중입니다(일반 게임 화면과 분리).</div>' : ''}
      <div class="row">${mine ? `<button class="btn" data-a="to-trade" data-id="${p.id}">트레이드 블록</button>${c && c.end === w.season && !p.extension && w.phase === 'regular' ? `<button class="btn" data-a="ext-open" data-id="${p.id}">연장 협상</button>` : ''}${c && (c.options || []).some(o => o.kind === 'TO' && o.season === w.season + 1 && !o.decided) ? `<button class="btn" data-a="decline-to" data-id="${p.id}">${p.userDeclineTO === w.season + 1 ? '팀 옵션 행사로 되돌리기' : '다음 시즌 팀 옵션 거부 예약'}</button>` : ''}` : ''}${p.tid && !mine ? `<button class="btn pri" data-a="to-trade" data-id="${p.id}">트레이드 문의</button>` : ''}${fa ? `<button class="btn pri" data-a="fa-open" data-id="${p.id}">FA 제안</button>` : ''}${!S.compare.includes(p.id) ? `<button class="btn" data-a="cmp-add" data-id="${p.id}">비교에 추가</button>` : ''}</div>
      ${S.ext && S.ext.pid === p.id ? extForm(w, p) : ''}
      ${strengths.length ? `<div class="row sw"><span class="note">강점</span>${strengths.map(([k, v]) => `<span class="chip good">${G.Players.ATTR_KO[k]} ${v}</span>`).join('')}<span class="note">약점</span>${weaknesses.map(([k, v]) => `<span class="chip bad">${G.Players.ATTR_KO[k]} ${v}</span>`).join('')}</div>` : ''}
      ${p.statBasis || p.tend ? `<details class="basis"><summary>능력치 산정 근거 · 플레이 성향</summary>` : ''}
      ${p.statBasis ? `<p class="note">능력치 산정 근거 (Basketball-Reference ${p.statBasis.seasons.map(y => seasonLabel(Number(y))).join(' + ')}, ${p.statBasis.g}경기 ${p.statBasis.mp}분): ${p.statBasis.pts}점 ${p.statBasis.trb}리바 ${p.statBasis.ast}어시 · TS ${(p.statBasis.ts * 100).toFixed(1)}% · USG ${p.statBasis.usg}% · PER ${p.statBasis.per} · BPM ${p.statBasis.bpm} · WS/48 ${p.statBasis.ws48} — 슈팅 위치·어시스트·리바운드·스틸·블록 비율 백분위로 프로필, 영향력(BPM·출전시간)으로 수준 산정. 게임 시작 이후 변화는 게임 내 성장으로 결정됩니다.</p>` : ''}
      ${p.tend ? `<p class="note">플레이 성향: 슛 분포 3점 ${(p.tend.three * 100).toFixed(0)}% · 림(0-3ft) ${(p.tend.rim * 100).toFixed(0)}% · 근거리(3-10ft) ${(p.tend.short * 100).toFixed(0)}% · 미드 ${(p.tend.mid * 100).toFixed(0)}% · 사용률 ${p.tend.usg.toFixed(1)}% · 어시스트율 ${p.tend.ast.toFixed(1)}% · 턴오버율 ${p.tend.tov.toFixed(1)}% · 자유투 유도 ${p.tend.ftr.toFixed(2)} · 덩크 비중 ${(p.tend.dunk * 100).toFixed(0)}% · 공/수 리바운드율 ${p.tend.orb.toFixed(1)}/${p.tend.drb.toFixed(1)}%${p.role ? ` · 최근 역할 ${p.role.mpg}분, 선발 ${(p.role.start * 100).toFixed(0)}%` : ''}${p.tend.derived ? ' · (기록 없음: 능력치에서 환산)' : ''}${p.tendHist && p.tendHist.length ? ` · 변화: ${p.tendHist.map(h => `${seasonLabel(h.season)} 3점 ${(h.three * 100).toFixed(0)}%/USG ${h.usg.toFixed(0)}`).join(' → ')} → 현재 3점 ${(p.tend.three * 100).toFixed(0)}%/USG ${p.tend.usg.toFixed(0)}` : ''}</p>` : ''}
      ${p.statBasis || p.tend ? `</details>` : ''}
      <div class="attrs">${groups}</div>
      <section><h3>시즌 기록</h3><div class="tw"><table><thead><tr><th>시즌</th><th>팀</th><th class="n">G</th><th class="n">GS</th><th class="n">MIN</th><th class="n">PTS</th><th class="n">REB</th><th class="n">AST</th><th class="n">STL</th><th class="n">BLK</th><th class="n">TOV</th><th class="n">FG%</th><th class="n">3P%</th><th class="n">FT%</th><th class="n">TS%</th><th class="n">+/-</th></tr></thead><tbody>${statRows || '<tr><td colspan="16" class="note">이 게임에서 기록된 경기가 없습니다.</td></tr>'}</tbody></table></div>
      <p class="note">통산(정규): ${tot.gp}경기 ${tot.pts}득점 ${tot.reb}리바운드 ${tot.ast}어시스트</p></section>
      ${UI.careerSection ? UI.careerSection(w, p) : ''}${UI.chaseSection ? `<section class="career">${UI.chaseSection(w, p)}</section>` : ''}
      <div class="grid two">
        <section><h3>계약</h3>${contractRows ? `<div class="tw"><table><tbody>${contractRows}</tbody></table></div><p class="note">${esc(c.raw || '')} ${c.estimated ? '· 연도별 금액 추정' : ''} ${c.exception ? '· ' + esc(c.exception) : ''}</p>` : '<p class="note">계약 없음</p>'}${p.extension ? `<p>연장: ${seasonLabel(p.extension.start)}부터 ${p.extension.salaries.length}년 ${fmtM(p.extension.salaries.reduce((a, b) => a + b, 0))}</p>` : ''}</section>
        <section><h3>이동 이력</h3>${p.acquired ? `<div class="note">${esc(birthKo(p.acquired.date) || '')} ${UI.abbr(p.acquired.from)}에서 트레이드로 합류(실제 기록)</div>` : ''}${tx.map(x => `<div class="note">${seasonLabel(x.season)} ${x.kind === 'trade' ? `트레이드 ${UI.abbr(x.from)}→${UI.abbr(x.to)}` : `계약 ${UI.abbr(x.tid)}`}</div>`).join('') || (p.acquired ? '' : '<p class="note">게임 시작 뒤 이동 없음</p>')}</section>
      </div>
      <section class="health"><h3>건강·내구도</h3><div class="grid two">
        <div>${p.injury && p.injury.days > 0 ? `<p><span class="chip bad">${esc(p.injury.desc)}</span> <span class="note">${p.injury.estDays != null ? `예상 복귀 약 ${p.injury.estDays}일 뒤` : `남은 기간 약 ${p.injury.days}일`}</span></p>${p.injury.basis ? `<p class="note">결장 기간 근거: ${esc(p.injury.basis)}${p.injury.missedReal ? ` · 실제 ${p.injury.missedTo}까지 ${p.injury.missedReal}경기 결장` : ''}</p>` : ''}${p.injury.report ? `<p class="note">원문 보고: ${esc(p.injury.report)}</p>` : ''}` : '<p><span class="chip good">출전 가능</span></p>'}
          ${dv ? `<div class="a dur"><span>부상 내구도</span><span class="v">${dv.v}</span><div class="bar"><i style="width:${dv.v}%"></i></div></div><p class="note">${dv.label} · ${dv.known ? '우리 의료진 평가(의료 스태프 수준에 따라 오차)' : '타 구단 선수 — 공개 기록으로 추정한 범위'} ${dv.lo}–${dv.hi}</p>` : ''}
          ${med.known ? `<p class="note">가장 약한 부위(추정): ${esc(bodyKo(med.weakest))} · 위험도 ${med.risk}</p>` : ''}</div>
        <div>${p.realAvail ? `<p class="note">최근 ${p.realAvail.seasons}시즌 실제 출전(BBR 경기 기록): ${p.realAvail.gp}경기 출전 · 부상 등 결장 ${p.realAvail.out}경기(유니폼 미착용·출전 명단 제외) → 출전 가능률 ${Math.round(p.realAvail.gp / p.realAvail.games * 100)}% · 평균 ${p.realAvail.mpg}분${p.realAvail.dnp ? ` · 감독 결정 미출전 ${p.realAvail.dnp}경기는 내구도에 반영 안 함` : ''}${p.realAvail.gleague ? ` · G리그 출전 ${p.realAvail.gleague}경기만큼 출전 명단 제외를 파견으로 보고 결장에서 뺌` : ''}${p.realAvail.other ? ` · 개인 사유·징계 ${p.realAvail.other}경기 제외` : ''}</p>` : (w.mode === 'real' ? '<p class="note">최근 3시즌 NBA 출전 기록 없음(신인·해외 출신): 내구도는 기본값</p>' : '')}
          ${(p.injuries || []).length ? `<p class="note">게임 내 부상 이력 ${p.injuries.length}건: ${p.injuries.slice(-6).map(i => `${seasonLabel(i.season)} ${esc(i.desc)}(${i.days}일)`).join(', ')}</p>` : '<p class="note">게임 내 부상 이력 없음</p>'}</div>
      </div></section>`;
  }
  // "May 30, 2003" (source format) → "2003년 5월 30일"
  function birthKo(s) { const m = /^([A-Z][a-z]+) (\d+), (\d{4})$/.exec(s || ''); const mo = m ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(m[1]) + 1 : 0; return mo ? `${m[3]}년 ${mo}월 ${+m[2]}일` : s; }
  function statusKo(s) { return { fa: 'FA', retired: '은퇴', prospect: '드래프트 유망주', overseas: '해외/G리그', drafted: '지명됨' }[s] || s; }
  UI.statusKo = statusKo;
  UI.on('cmp-add', d => { if (!S.compare.includes(d.id)) S.compare.push(d.id); if (S.compare.length > 4) S.compare.shift(); UI.toast('비교 목록에 추가했습니다.'); });
  UI.on('decline-to', d => { const w = W(); const p = w.players[d.id]; p.userDeclineTO = p.userDeclineTO === w.season + 1 ? null : w.season + 1; w.decisions.push({ season: w.season, day: w.day, kind: 'option', text: `${p.name} 팀 옵션 ${p.userDeclineTO ? '거부 예약' : '행사로 변경'}` }); UI.render(); });
  function extForm(w, p) {
    const e = S.ext;
    return `<div class="callout"><b>연장 협상</b> — 현재 계약 종료 후 ${seasonLabel(w.season + 1)}부터 발효. 최대 연봉 규정: ${esc(G.CBA.maxSalaryFor(w, { ...p, yos: (p.yos || 0) + 1 }, w.userTid, w.season + 1, p.contract.type === 'rookie' ? 'rookie-ext' : 'vet-ext').tag)} ${fmtM(G.CBA.maxSalaryFor(w, { ...p, yos: (p.yos || 0) + 1 }, w.userTid, w.season + 1, p.contract.type === 'rookie' ? 'rookie-ext' : 'vet-ext').max)} · 에이전트 요구 수준: 약 ${fmtM(G.FA.asking(w, p, w.season + 1))}/년, ${G.FA.desiredYears(p)}년 선호.
      <div class="row" style="margin-top:6px"><label class="f">첫해 연봉($M)<input type="number" id="extFirst" step="0.5" data-bind="ext.first" data-lazy="1" value="${e.first}"></label><label class="f">기간<select id="extYears" data-bind="ext.years" data-lazy="1">${[1, 2, 3, 4, 5].map(n => `<option ${e.years == n ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button class="btn pri" data-a="ext-send" data-id="${p.id}">제안</button>${G.Talk && G.Talk.agentMode(w, p) === 'ext' && !G.Talk.box(w).some(x => x.kind === 'agent' && x.pid === p.id && x.season === w.season) ? `<button class="btn" data-a="talk-agent" data-id="${p.id}">💬 에이전트 면담 먼저</button>` : ''}<button class="btn" data-a="ext-close">닫기</button></div>${e.result ? `<p class="${e.result.ok ? 'ok' : 'err'}">${e.result.ok ? '연장 계약 체결!' : esc(e.result.errors.join(' '))}</p>` : ''}</div>`;
  }
  UI.on('ext-open', d => { const w = W(); const p = w.players[d.id]; S.ext = { pid: d.id, first: Math.round(G.FA.asking(w, p, w.season + 1) / 1e5) / 10, years: G.FA.desiredYears(p), result: null }; UI.render(); });
  UI.on('ext-close', () => { S.ext = null; UI.render(); });
  UI.on('ext-send', d => { const w = W(); const r = G.FA.offerExtension(w, w.userTid, d.id, Math.round(Number(S.ext.first) * 1e6), Number(S.ext.years)); S.ext.result = r; w.decisions.push({ season: w.season, day: w.day, kind: 'extension', text: `${w.players[d.id].name} 연장 제안 ${S.ext.years}년 첫해 $${S.ext.first}M — ${r.ok ? '체결' : '불발'}` }); UI.render(); });

  UI.on('box', d => { S.modal = () => boxScore(d.gid); UI.render(); });
  function boxScore(gid) {
    const w = W(); const g = w.games[gid];
    if (!g || !g.box) return `<p>박스스코어가 보존되지 않은 경기입니다.</p><button class="btn" data-a="close-modal">닫기</button>`;
    const tbl = (i, tid) => `<h3>${esc(UI.tname(tid))} ${i === 0 ? g.hs : g.as}</h3><div class="tw"><table><thead><tr><th>선수</th><th class="n">MIN</th><th class="n">PTS</th><th class="n">FG</th><th class="n">3P</th><th class="n">FT</th><th class="n">OREB</th><th class="n">DREB</th><th class="n">AST</th><th class="n">STL</th><th class="n">BLK</th><th class="n">TOV</th><th class="n">PF</th><th class="n">+/-</th></tr></thead><tbody>${g.box[i].map(x => `<tr><td class="name">${x.gs ? '★ ' : ''}${esc(x.name)}</td><td class="n">${x.min}</td><td class="n">${x.pts}</td><td class="n">${x.fgm}-${x.fga}</td><td class="n">${x.tpm}-${x.tpa}</td><td class="n">${x.ftm}-${x.fta}</td><td class="n">${x.orb}</td><td class="n">${x.drb}</td><td class="n">${x.ast}</td><td class="n">${x.stl}</td><td class="n">${x.blk}</td><td class="n">${x.tov}</td><td class="n">${x.pf}</td><td class="n">${x.pm > 0 ? '+' : ''}${x.pm}</td></tr>`).join('')}</tbody></table></div>`;
    const errs = G.Match.checkGame({ hs: g.hs, as: g.as, box: g.box, quarters: g.quarters, ot: g.ot });
    return `<div class="mh"><h2>${UI.abbr(g.away)} ${g.as} @ ${UI.abbr(g.home)} ${g.hs}${g.ot ? ` · ${g.ot}OT` : ''}</h2><span class="spacer"></span><button class="btn" data-a="close-modal">닫기</button></div>
      <p class="note">쿼터: ${UI.abbr(g.away)} ${g.quarters[1].join(' / ')} · ${UI.abbr(g.home)} ${g.quarters[0].join(' / ')} · 기록 검증 ${errs.length ? `<span class="err">${esc(errs.join(', '))}</span>` : '<span class="ok">통과</span>'}</p>${tbl(1, g.away)}${tbl(0, g.home)}`;
  }

  // ---------------- Mailbox (수신함)
  V.mail = w => {
    G.Mail.sync(w);
    const mb = G.Mail.box(w), cat = S.mailCat || 'all';
    const vis = mb.items.filter(m => cat === 'archived' ? m.archived : !m.archived && (cat === 'all' || (cat === 'star' ? m.star : cat === 'unread' ? !m.read : cat === 'reply' ? m.replies && !m.replied : m.cat === cat))).slice().reverse();
    const count = c => mb.items.filter(m => !m.archived && !m.read && (c === 'all' || m.cat === c)).length;
    const sel = mb.items.find(m => m.id === S.mailSel) || null;
    const when = m => { let d = ''; try { d = m.day >= 0 && w.calendar ? G.Season.dateOf(w, m.day).slice(5) : (G.Game.PHASE_KO[m.phase] || ''); } catch (e) { d = ''; } return `${seasonLabel(m.season)} ${d}`; };
    const tabs = [['all', '전체'], ['reply', '답장 필요'], ['unread', '안 읽음'], ['star', '별표'], ...Object.entries(G.Mail.CATS), ['archived', '보관함']];
    const list = vis.slice(0, 150).map(m => `<button class="mrow ${m.read ? '' : 'unread'} ${sel && sel.id === m.id ? 'on' : ''}" data-a="mail-open" data-id="${m.id}"><span class="mdot" aria-hidden="true"></span><span class="mfrom">${esc(m.from.name || '')}${m.star ? ' ★' : ''}</span><span class="msub">${m.replies && !m.replied ? '<span class="chip warn">답장</span> ' : ''}${m.important ? '<b>' : ''}${esc(m.subject || '')}${m.important ? '</b>' : ''}</span><span class="mmeta"><span class="chip">${esc(G.Mail.CATS[m.cat] || m.cat)}</span> ${esc(when(m))}</span></button>`).join('');
    const act = sel && sel.action ? (sel.action.a === 'scene' ? ((w.scenes || []).some(s => s.id === sel.action.id && s.status === 'open') ? `<button class="btn pri" data-a="scene" data-id="${sel.action.id}">${esc(sel.action.label || '장면 열기')}</button>` : '<span class="chip good">처리 완료</span>') : sel.action.a === 'player' ? `<button class="btn" data-a="player" data-id="${sel.action.id}">${esc(sel.action.label || '선수 카드')}</button>` : `<button class="btn pri" data-a="nav" data-v="${sel.action.v}">${esc(sel.action.label || '이동')}</button>`) : '';
    const exp = sel && sel.expires ? (() => { try { return G.Season.dateOf(w, sel.expires.day).slice(5); } catch (e) { return ''; } })() : '';
    const replyBox = sel && sel.replies ? (sel.replied ? `<div class="callout ${sel.replied.auto ? 'warn' : ''}"><b>${sel.replied.delegated ? `비서 처리(${esc(UI.secretary(w).name)})` : sel.replied.auto ? '무응답 처리' : '보낸 답장'}:</b> ${esc(sel.replied.label)}<br>${esc(sel.replied.result || '')}</div>` : `<div class="replies"><h4>답장${exp ? ` <span class="note">(${esc(exp)}까지, 없으면 "${esc((sel.replies.find(r => r.key === sel.defaultKey) || {}).label || '')}"로 처리)</span>` : ''}</h4>${sel.replies.map(r => `<button class="reply" data-a="mail-reply" data-id="${sel.id}" data-k="${r.key}"><b>${esc(r.label)}</b><span class="note">${esc(UI.effText(r.effect || ''))}</span></button>`).join('')}<div class="delegate"><button class="btn sm" data-a="mail-delegate" data-id="${sel.id}">비서에게 맡기기</button><button class="btn sm" data-a="mail-delegate" data-id="${sel.id}" data-always="1">같은 종류는 앞으로도 맡기기</button><span class="note">비서는 기본안 "${esc((sel.replies.find(r => r.key === sel.defaultKey) || {}).label || '')}"로 답합니다.</span></div></div>`) : '';
    const reader = sel ? `<article class="mread"><header class="mread-h">${UI.person((sel.from && (sel.from.pid || sel.from.name)) || sel.id, { kind: sel.cat === 'owner' ? 'owner' : sel.cat === 'media' ? 'media' : sel.cat === 'player' ? 'agent' : 'staff', size: 48 })}<div><h3>${esc(sel.subject || '')}</h3><div class="note">${esc(sel.from.name || '')}${sel.from.role ? ` · ${esc(sel.from.role)}` : ''} · ${esc(G.Mail.CATS[sel.cat] || '')} · ${esc(when(sel))}</div></div></header>${sel.body.map(l => l ? `<p>${esc(UI.scrub(l))}</p>` : '<br>').join('')}${sel.card ? `<div class="tw"><table><thead><tr><th>항목</th><th>등급</th><th>근거</th></tr></thead><tbody>${sel.card.rows.map(r => `<tr><td>${esc(r.k)}</td><td><span class="chip ${r.grade === 'A' || r.grade === 'B' ? 'good' : r.grade === 'D' || r.grade === 'F' ? 'bad' : ''}">${r.grade}</span></td><td>${esc(r.detail)}</td></tr>`).join('')}<tr><td><b>종합</b></td><td><b>${sel.card.overall}</b></td><td>평점 ${sel.card.gpa.toFixed(2)}/4.0</td></tr></tbody></table></div>` : ''}${replyBox}<div class="row">${act}<button class="btn sm" data-a="mail-star" data-id="${sel.id}">${sel.star ? '별표 해제' : '별표'}</button><button class="btn sm" data-a="mail-archive" data-id="${sel.id}">${sel.archived ? '보관 해제' : '보관'}</button><button class="btn sm" data-a="mail-unread" data-id="${sel.id}">안 읽음으로</button></div></article>` : '<p class="note">왼쪽 목록에서 편지를 고르세요.</p>';
    return `${UI.head('수신함', '구단주, 선수·에이전트, 리그 사무국, 스태프, 타 구단, 지역 사회가 보낸 편지입니다. 결정이 필요한 편지에는 바로 가는 버튼이 있습니다.')}
      <div class="row wrap">${tabs.map(([k, l]) => { const c = k === 'reply' ? G.Mail.needsReply(w) : ['all', ...Object.keys(G.Mail.CATS)].includes(k) ? count(k) : 0; return `<button class="btn sm ${cat === k ? 'pri' : ''}" data-a="mail-cat" data-v="${k}">${l}${c ? ` <span class="badge">${c}</span>` : ''}</button>`; }).join('')}<span class="spacer"></span><button class="btn sm" data-a="mail-readall">모두 읽음</button></div>
      <div class="row wrap" style="margin-top:6px"><span class="chip">언론 관계 ${UI.tone('media', w.gm.media == null ? 50 : w.gm.media)}</span><span class="chip">라커룸 케미 ${w.teams[w.userTid].chemistry != null ? w.teams[w.userTid].chemistry : '—'}</span><span class="chip">구단주 신뢰 ${UI.tone('trust', w.gm.ownerTrust)}</span><span class="chip">GM 평판 ${G.Owner.reputation(w).value}</span><span class="chip">팬 열기 ${Math.round(w.teams[w.userTid].fanHype * 100)}</span>${(G.Mail.box(w).promises || []).filter(x => x.status === 'open').map(x => `<span class="chip warn">약속: ${esc(x.text)}</span>`).join('')}</div>
      <div class="mailgrid"><section class="panel mlist">${list || '<p class="note">편지가 없습니다.</p>'}</section><section class="panel">${reader}</section></div>`;
  };
  const MB = () => G.Mail.box(W());
  UI.on('mail-open', d => { const m = MB().items.find(x => x.id === d.id); if (m) { m.read = true; S.mailSel = m.id; } UI.render(); });
  UI.on('mail-cat', d => { S.mailCat = d.v; UI.render(); });
  UI.on('mail-delegate', d => { const w = W(), m = MB().items.find(x => x.id === d.id); if (!m) return; if (d.always) { w.settings.delegate = Object.assign({}, w.settings.delegate, { [m.replyKind]: true }); } const r = G.Mail.reply(w, m.id, m.defaultKey, { delegated: true }); UI.toast(r.ok ? `비서 ${esc(UI.secretary(w).name)}: 기본안으로 처리했습니다${d.always ? ' — 같은 종류는 앞으로도 처리합니다(설정에서 해제)' : ''}. ${esc(r.result || '')}` : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('mail-reply', d => { const r = G.Mail.reply(W(), d.id, d.k); UI.toast(r.ok ? esc(r.result || '답장을 보냈습니다.') : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('mail-star', d => { const m = MB().items.find(x => x.id === d.id); if (m) m.star = !m.star; UI.render(); });
  UI.on('mail-archive', d => { const m = MB().items.find(x => x.id === d.id); if (m) { m.archived = !m.archived; m.read = true; } UI.render(); });
  UI.on('mail-unread', d => { const m = MB().items.find(x => x.id === d.id); if (m) m.read = false; S.mailSel = null; UI.render(); });
  UI.on('mail-readall', () => { const c = S.mailCat || 'all'; for (const m of MB().items) if (!m.archived && (c === 'all' || m.cat === c || c === 'unread')) m.read = true; UI.render(); });
})(globalThis.NBAGM = globalThis.NBAGM || {});
