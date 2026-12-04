// v0.35 views: game center (live coaching + broadcast replay of our games) and the home dashboard blocks
// (next-game matchup card, seed trend, injury board).
(function (G) {
  'use strict';
  const UI = G.UI, S = UI.S, esc = UI.esc, V = UI.views;
  const W = () => UI.world();
  const art = () => UI.art;
  const Q = 720, OT = 300;
  const clockTxt = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  const perTxt = p => p <= 4 ? `${p}Q` : `OT${p - 4 > 1 ? p - 4 : ''}`;
  const tAt = t => { const p = t < 4 * Q ? Math.floor(t / Q) + 1 : 5 + Math.floor((t - 4 * Q) / OT); const left = p <= 4 ? p * Q - t : 4 * Q + (p - 4) * OT - t; return `${perTxt(p)} ${clockTxt(Math.max(0, left))}`; };
  let fcSeq = 0;
  function teamCol(tid, other) { const a = art().colors(tid), b = art().colors(other); return a[0] === b[0] ? a[1] : a[0]; }

  // ---- score-margin flow chart (our perspective). flow: [[t, hs, as], ...]
  UI.flowChart = (flow, home, away, us, opts = {}) => {
    if (!flow || flow.length < 2) return '<p class="note">이 경기는 흐름 기록이 없습니다.</p>';
    const me = us === 0 ? home : away, opp = us === 0 ? away : home;
    const T = Math.max(4 * Q, flow[flow.length - 1][0], opts.until || 0);
    const d = flow.map(([t, h, a]) => [t, us === 0 ? h - a : a - h]);
    const M = Math.max(8, ...d.map(x => Math.abs(x[1])));
    const Wd = 640, H = 170, pad = 22, mid = H / 2, X = t => pad + (t / T) * (Wd - pad - 6), Y = v => mid - (v / M) * (mid - 12);
    let path = `M${X(0).toFixed(1)},${Y(0).toFixed(1)}`; let prev = 0;
    for (const [t, v] of d) { path += ` H${X(t).toFixed(1)} V${Y(v).toFixed(1)}`; prev = v; }
    if (opts.until) path += ` H${X(opts.until).toFixed(1)}`;
    const end = opts.until || d[d.length - 1][0];
    const area = `${path} V${mid} H${X(0).toFixed(1)} Z`;
    const cm = teamCol(me, opp), co = teamCol(opp, me);
    const qs = []; for (let q = 1; q * Q < Math.min(T, 4 * Q) + 1 && q <= 4; q++) qs.push(q * Q); for (let t = 4 * Q + OT; t <= T; t += OT) qs.push(t);
    const big = d.reduce((a, x) => x[1] > a.mx ? { ...a, mx: x[1] } : x[1] < a.mn ? { ...a, mn: x[1] } : a, { mx: 0, mn: 0 });
    const id = 'fc' + (++fcSeq);
    return `<figure class="flow"><svg viewBox="0 0 ${Wd} ${H}" role="img" aria-label="점수 차 흐름: 최대 리드 ${big.mx}, 최대 열세 ${-big.mn}, 최종 ${d[d.length - 1][1] >= 0 ? '+' : ''}${d[d.length - 1][1]}">
      <defs><clipPath id="${id}a"><rect x="0" y="0" width="${Wd}" height="${mid}"/></clipPath><clipPath id="${id}b"><rect x="0" y="${mid}" width="${Wd}" height="${mid}"/></clipPath></defs>
      ${qs.map(t => `<line x1="${X(t)}" x2="${X(t)}" y1="6" y2="${H - 14}" class="fq"/>`).join('')}
      ${[1, 2, 3, 4].map(q => `<text x="${X((q - 0.5) * Q)}" y="${H - 3}" class="fl" text-anchor="middle">${q}Q</text>`).join('')}${T > 4 * Q ? `<text x="${X(4 * Q + (T - 4 * Q) / 2)}" y="${H - 3}" class="fl" text-anchor="middle">OT</text>` : ''}
      <line x1="${pad}" x2="${Wd - 6}" y1="${mid}" y2="${mid}" class="f0"/>
      <text x="2" y="${Y(M) + 8}" class="fl">+${M}</text><text x="2" y="${Y(-M)}" class="fl">−${M}</text>
      <path d="${area}" fill="${cm}" fill-opacity=".35" clip-path="url(#${id}a)"/><path d="${area}" fill="${co}" fill-opacity=".35" clip-path="url(#${id}b)"/>
      <path d="${path}" fill="none" stroke="currentColor" stroke-width="1.6"/>
      ${opts.until ? `<circle cx="${X(end)}" cy="${Y(prev)}" r="3.5" fill="currentColor"/>` : ''}
    </svg><figcaption><span><i style="background:${cm}"></i>${esc(UI.abbr(me))} 리드</span><span><i style="background:${co}"></i>${esc(UI.abbr(opp))} 리드</span><span class="note">최대 리드 ${big.mx} · 최대 열세 ${-big.mn}</span></figcaption></figure>`;
  };
  const PLAY_IC = { '3': '3점', clutch3: '클러치 3점', and1: '앤드원', clutch: '클러치', blk: '블록', stl: '스틸', mile: '기록', run: '런', runEnd: '런 종료', lead: '역전', inj: '부상', to: '작전 타임', period: '' };
  function playsList(plays, home, away, us, n = 40) {
    if (!plays || !plays.length) return '<p class="note">주요 장면이 아직 없습니다.</p>';
    return `<ol class="plays">${plays.slice().reverse().slice(0, n).map(e => {
      const side = e.si == null ? '' : e.si === us ? 'me' : 'op'; const tid = e.si == null ? null : e.si === 0 ? home : away;
      return e.k === 'period' ? `<li class="pl-per"><b>${esc(e.txt)}</b><span>${e.hs}-${e.as}</span></li>`
        : `<li class="pl ${side}"><span class="pt">${tAt(e.t)}</span>${tid ? `<span class="pm">${art().mark(tid, 20, UI.abbr(tid))}</span>` : ''}<span class="ptx">${PLAY_IC[e.k] ? `<span class="chip ${e.k === 'inj' ? 'bad' : e.k === 'to' ? 'info' : /clutch|lead|run$/.test(e.k) ? 'warn' : ''}">${PLAY_IC[e.k]}</span> ` : ''}${esc(e.txt.replace(/^[A-Z]{2,4} (?=\d+-0 런)/, ''))}</span><span class="ps">${e.hs}-${e.as}</span></li>`;
    }).join('')}</ol>`;
  }
  function quarterTable(q, home, away) {
    const n = Math.max(q[0].length, q[1].length);
    return `<div class="tw"><table class="qt"><thead><tr><th>구단</th>${Array.from({ length: n }, (_, i) => `<th class="n">${perTxt(i + 1)}</th>`).join('')}<th class="n">합계</th></tr></thead><tbody>${[home, away].map((tid, i) => `<tr class="${tid === W().userTid ? 'me' : ''}"><td>${art().mark(tid, 18, UI.abbr(tid))} ${esc(UI.abbr(tid))}</td>${q[i].map(v => `<td class="n">${v}</td>`).join('')}<td class="n"><b>${q[i].reduce((a, b) => a + b, 0)}</b></td></tr>`).join('')}</tbody></table></div>`;
  }
  function scoreboard(w, home, away, hs, as, sub) {
    return `<div class="sb">${[home, away].map((tid, i) => `<div class="sb-t ${i ? 'r' : ''}">${art().mark(tid, 46, UI.abbr(tid))}<div><b>${esc(UI.tname(tid))}</b><span class="note">${UI.record(tid)}${i === 0 ? ' · 홈' : ' · 원정'}</span></div><span class="sb-s">${i ? as : hs}</span></div>`).join('<div class="sb-mid">' + sub + '</div>')}</div>`;
  }

  // ---- live driver
  function liveState() { return S.live && S.live.game.state(); }
  // one possession at a time; the other bench thinks after each one (live games only)
  function stepLive(mode) {
    const L = S.live; if (!L || L.sched.played) return;
    const g = L.game, st0 = g.state(), w = W(), notes = [];
    const one = () => { const more = g.tick(); const a = G.Season.liveAiThink(w, L); if (a) notes.push(a); return more; };
    let guard = 0;
    if (mode === 'poss') one();
    else if (mode === '2m') { while (guard++ < 200) { const s = g.state(); if (s.done || s.period !== st0.period || st0.clock - s.clock >= 120) break; if (!one() || notes.length) break; } }
    else if (mode === 'q') { while (guard++ < 400) { if (!one() || notes.length) break; if (g.state().period !== st0.period) break; } }
    else if (mode === 'end') { while (one()) { } }
    if (notes.length) { UI.toast(notes.map(n => esc(n.text)).join('<br>')); if (mode !== 'poss' || S.liveTimer) stopAuto(); }
    if (g.isDone()) endLive();
  }
  function endLive() {
    const w = W(), L = S.live; if (!L || L.sched.played) return;
    G.Season.finishLive(w, L); S.gcGid = L.gid; S.liveDone = L.gid; stopAuto();
    UI.toast('경기가 끝났습니다. 결과가 기록되었습니다.');
  }
  function stopAuto() { if (S.liveTimer) { clearInterval(S.liveTimer); S.liveTimer = null; } }
  UI.finishLiveIfAny = () => { if (S.live && !S.live.sched.played) { stopAuto(); G.Season.finishLive(W(), S.live); } S.live = null; };

  UI.on('lv-start', () => { const w = W(); const r = G.Season.startLive(w); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); S.live = r.live; S.view = 'game'; S.liveDone = null; UI.render(); });
  UI.on('lv-step', d => { stopAuto(); stepLive(d.v); UI.render(); });
  function startAuto() { S.liveTimer = setInterval(() => { if (!S.live || S.live.sched.played || S.view !== 'game') { stopAuto(); UI.render(); return; } stepLive('poss'); UI.render(); }, Number(S.liveSpeed || 450)); }
  UI.on('lv-auto', () => { if (S.liveTimer) stopAuto(); else startAuto(); UI.render(); });
  UI.on('lv-speed', (d, el) => { S.liveSpeed = el.value; if (S.liveTimer) { stopAuto(); startAuto(); } });
  UI.on('lv-to', () => { const L = S.live; if (!L) return; const el = document.getElementById('lvPlan'); const plan = el && el.value ? el.value : null; const r = L.game.timeout(L.us, plan); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); stopAuto(); UI.toast(`작전 타임 — 남은 ${r.left}개${plan ? ` · ${esc(L.game.PLANS[plan])}` : ''}. 코트 위 선수들이 숨을 고릅니다.`); UI.render(); });
  UI.on('lv-role', d => { const L = S.live; if (!L) return; const r = L.game.setRole(L.us, d.id, d.v); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('lv-close', () => { S.live = null; UI.render(); });
  UI.on('gc-sel', d => { S.gcGid = d.gid; UI.render(); });

  // ---- Game center view
  V.game = w => {
    const L = S.live;
    if (L && !L.sched.played) return liveView(w, L);
    if (L && L.sched.played) S.live = null;
    const today = G.Season.todayUserGame(w);
    const mine = Object.values(w.games).filter(g => (g.home === w.userTid || g.away === w.userTid) && g.gid.includes(String(w.season))).sort((a, b) => (a.playoffs - b.playoffs) || a.day - b.day);
    const sel = w.games[S.gcGid] || mine.filter(g => g.flow).slice(-1)[0] || mine.slice(-1)[0];
    const todayCard = today ? `<section class="panel today"><header><h3>오늘 경기</h3><span class="note">${G.Season.dateOf(w, today.day)}</span></header>${UI.matchup ? UI.matchup(w, today, true) : ''}</section>` : '';
    return `${UI.head('경기 센터', '우리 경기의 점수 흐름과 주요 장면. 정규시즌 경기는 직접 지휘할 수 있습니다(작전 타임·전술 변경).')}
      ${todayCard}
      ${sel ? gameReport(w, sel) : '<section class="panel"><p class="note">이번 시즌 치른 경기가 없습니다.</p></section>'}
      ${mine.length ? `<section class="panel"><header><h3>이번 시즌 우리 경기</h3><span class="note">최근 12경기는 중계 기록 보관</span></header><div class="gclist">${mine.slice().reverse().slice(0, 40).map(g => { const us = g.home === w.userTid ? 0 : 1, my = us ? g.as : g.hs, op = us ? g.hs : g.as, opp = us ? g.home : g.away; return `<button class="gci ${sel && sel.gid === g.gid ? 'on' : ''}" data-a="gc-sel" data-gid="${g.gid}">${art().mark(opp, 22, UI.abbr(opp))}<span>${us ? '@' : 'vs'} ${esc(UI.abbr(opp))}</span><b class="${my > op ? 'ok' : 'err'}">${my > op ? 'W' : 'L'} ${my}-${op}</b>${g.flow ? '<span class="chip info">중계</span>' : ''}${g.live ? '<span class="chip warn">지휘</span>' : ''}${g.playoffs ? '<span class="chip">PO</span>' : ''}</button>`; }).join('')}</div></section>` : ''}`;
  };
  function gameReport(w, g) {
    const us = g.home === w.userTid ? 0 : 1;
    const date = (() => { try { return G.Season.dateOf(w, g.day); } catch (e) { return ''; } })();
    const tops = (g.box || []).map(b => b.slice().sort((a, c) => (c.pts + c.orb + c.drb + c.ast) - (a.pts + a.orb + a.drb + a.ast)).slice(0, 3));
    return `<section class="panel"><header><h3>${g.playoffs ? '플레이오프 · ' : ''}${esc(date)}${g.live ? ' · 직접 지휘' : ''}</h3>${g.box ? `<button class="btn sm" data-a="box" data-gid="${g.gid}">박스스코어</button>` : ''}</header>
      ${scoreboard(w, g.home, g.away, g.hs, g.as, `<b>종료</b>${g.ot ? `<span class="note">${g.ot}OT</span>` : ''}`)}
      ${quarterTable(g.quarters, g.home, g.away)}
      <div class="grid two"><div><h4>점수 차 흐름</h4>${UI.flowChart(g.flow, g.home, g.away, us)}</div><div><h4>주요 장면</h4>${g.plays ? playsList(g.plays, g.home, g.away, us, 30) : '<p class="note">중계 기록은 최근 12경기만 보관합니다.</p>'}</div></div>
      ${tops.length === 2 ? `<h4>수훈 선수</h4><div class="tops">${tops.map((b, i) => b.map(x => `<button class="topp" data-a="player" data-id="${x.pid}">${UI.person(x.pid, { kind: 'player', tid: i ? g.away : g.home, size: 34 })}<span><b>${esc(x.name)}</b><span class="note">${x.pts}점 ${x.orb + x.drb}리 ${x.ast}어 · ${x.min}분</span></span></button>`).join('')).join('')}</div>` : ''}
    </section>`;
  }
  function benchCtl(L, st) {
    const rs = L.game.roster(L.us), tid = L.us ? L.sched.away : L.sched.home;
    const status = x => x.out === 'inj' ? '<span class="chip bad">부상</span>' : x.out === 'foul' ? '<span class="chip bad">퇴장</span>' : x.on ? '<span class="chip good">코트</span>' : '<span class="chip">벤치</span>';
    return `<div class="tw"><table class="lvr"><thead><tr><th>선수</th><th></th><th class="n">분</th><th class="n">득점</th><th class="n">리·어</th><th class="n">파울</th><th>체력</th><th>지시</th></tr></thead><tbody>${rs.map(x => `<tr class="${x.on ? 'on' : ''}">
      <td class="name"><span class="lvn">${UI.person(x.pid, { kind: 'player', tid, size: 24 })}${esc(x.name)}</span></td><td>${status(x)}</td><td class="n">${x.min}</td><td class="n">${x.pts}</td><td class="n">${x.reb}·${x.ast}</td>
      <td class="n">${x.pf}${x.trouble ? ' <span class="chip warn" title="이 쿼터 기준 파울 트러블 — 자동이면 감독이 벤치로 뺍니다">!</span>' : ''}</td>
      <td><span class="en" title="체력 ${x.energy}"><i style="width:${x.energy}%" class="${x.energy < 70 ? 'lo' : ''}"></i></span></td>
      <td>${x.out ? '<span class="note">—</span>' : `<div class="seg sm">${[['auto', '자동'], ['lock', '고정'], ['rest', '휴식']].map(([k, l]) => `<button class="${x.role === k ? 'on' : ''}" data-a="lv-role" data-id="${x.pid}" data-v="${k}">${l}</button>`).join('')}</div>`}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function liveView(w, L) {
    const st = L.game.state(), us = L.us, h = L.sched.home, a = L.sched.away;
    const sub = `<b>${perTxt(st.period)} ${clockTxt(st.clock)}</b><span class="note">작전 타임 ${st.timeouts[0]} · ${st.timeouts[1]}</span><span class="note">팀파울 ${st.fouls[0]} · ${st.fouls[1]}</span>`;
    const t = st.period <= 4 ? (st.period - 1) * Q + (Q - st.clock) : 4 * Q + (st.period - 5) * OT + (OT - st.clock);
    const five = (i) => `<div class="five">${st.onFloor[i].map(x => `<div class="fp">${UI.person(x.pid, { kind: 'player', tid: i ? a : h, size: 30 })}<div><b>${esc(x.name)}</b><span class="note">${x.pts}점 ${x.reb}리 ${x.ast}어 · 파울 ${x.pf}</span><span class="en" title="체력 ${x.energy}"><i style="width:${x.energy}%" class="${x.energy < 70 ? 'lo' : ''}"></i></span></div></div>`).join('')}</div>`;
    const plan = st.adj[us];
    return `${UI.head('경기 센터 — 직접 지휘', '포제션 단위로 진행됩니다. 작전 타임은 코트 위 5명의 체력을 회복시키고, 남은 경기 전술을 바꿀 수 있습니다. 결과는 일반 시뮬레이션과 같은 엔진으로 계산됩니다.')}
      ${L.playoffs ? `<div class="callout">${esc(['1라운드', '컨퍼런스 준결승', '컨퍼런스 결승', 'NBA 파이널'][L.sched.rIdx] || '플레이오프')} ${L.sched.spec.gn + 1}차전 · 시리즈 ${(() => { const se = L.sched.series, m = se.hi === w.userTid ? 0 : 1; return `${se.w[m]}-${se.w[1 - m]}`; })()} · 상대 감독은 경기 중에도 전술을 바꿉니다</div>` : ''}
      <section class="panel live">${scoreboard(w, h, a, st.hs, st.as, sub)}
        <div class="lvc"><div class="seg">${[['poss', '1 포제션'], ['2m', '2분'], ['q', '쿼터 끝까지'], ['end', '경기 끝까지']].map(([k, l]) => `<button data-a="lv-step" data-v="${k}">${l}</button>`).join('')}</div>
          <button class="btn ${S.liveTimer ? '' : 'pri'}" data-a="lv-auto">${S.liveTimer ? '중계 멈춤' : '자동 중계'}</button>
          <label class="f inl">속도<select data-a-change="lv-speed">${[['800', '느림'], ['450', '보통'], ['150', '빠름']].map(([v, l]) => `<option value="${v}" ${String(S.liveSpeed || 450) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <span class="spacer"></span>
          <label class="f inl">전술<select id="lvPlan"><option value="">유지 (${esc(plan ? L.game.PLANS[plan] : '기본 전술')})</option>${Object.entries(L.game.PLANS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
          <button class="btn" data-a="lv-to" ${st.timeouts[us] <= 0 ? 'disabled' : ''}>작전 타임 (${st.timeouts[us]})</button></div>
        ${UI.flowChart(st.flow, h, a, us, { until: Math.max(t, 1) })}
        <div class="lvgrid"><div><h4>우리 선수단 <span class="note">자동 = 감독 판단 · 고정 = 코트 유지 · 휴식 = 벤치 대기</span></h4>${benchCtl(L, st)}</div>
          <div><h4>${esc(UI.abbr(us ? h : a))} 코트 위 <span class="note">전술: ${esc(st.adj[1 - us] ? L.game.PLANS[st.adj[1 - us]] : '기본 전술')}</span></h4>${five(1 - us)}<h4>주요 장면</h4>${playsList(st.plays, h, a, us, 25)}</div></div>
      </section>`;
  }

  // ---------------- Home dashboard blocks
  UI.matchup = (w, s, today) => {
    const u = w.userTid, opp = s.home === u ? s.away : s.home, home = s.home === u;
    const healthy = tid => w.teamRoster[tid].map(id => w.players[id]).filter(p => !(p.injury && p.injury.days > 0) && p.contract.type !== 'twoway').sort((x, y) => G.Scouting.obsOvr(w, u, y) - G.Scouting.obsOvr(w, u, x));
    const inj = tid => w.teamRoster[tid].map(id => w.players[id]).filter(p => p.injury && p.injury.days > 0);
    const st = w.standingsCache || {}, h2h = (st[u] && st[u].h2h[opp]) || [0, 0];
    const rank = tid => { const t = w.teams[tid]; return G.Season.standings(w, t.conf).findIndex(r => r.tid === tid) + 1; };
    const l10 = tid => { const l = (st[tid] && st[tid].last10) || []; return l.length ? `${l.filter(x => x).length}-${l.filter(x => !x).length}` : '—'; };
    const top8 = tid => healthy(tid).slice(0, 8), avg = tid => { const a = top8(tid); return a.length ? Math.round(a.reduce((s, p) => s + G.Scouting.obsOvr(w, u, p), 0) / a.length) : 0; };
    const side = (tid, mine) => `<div class="mu-side">${art().mark(tid, 52, UI.abbr(tid))}<b>${esc(UI.tname(tid))}</b><span class="note">${UI.record(tid)} · ${esc(w.teams[tid].conf)} ${rank(tid)}위 · 최근 10경기 ${l10(tid)}</span>
      <div class="mu-top">${healthy(tid).slice(0, 3).map(p => `<button class="mu-p" data-a="player" data-id="${p.id}">${UI.person(p.id, { kind: 'player', tid, size: 30 })}<span>${esc(p.name)}</span><span class="mu-o">${UI.ovrCell(p)}</span></button>`).join('')}</div>
      ${inj(tid).length ? `<div class="mu-inj">${inj(tid).map(p => `<span class="chip bad" title="${esc(p.injury.desc)}">${esc(p.name)} 결장</span>`).join(' ')}</div>` : `<div class="note">결장자 없음</div>`}</div>`;
    const a = avg(u), b = avg(opp);
    return `<div class="mu">${side(home ? u : opp, home)}<div class="mu-mid"><span class="note">${G.Season.dateOf(w, s.day)}</span><b>${home ? 'vs' : '@'}</b><span class="note">${home ? '홈' : '원정'}</span>
        <div class="mu-cmp"><span>${a}</span><span class="note">로테이션 평균(관측)</span><span>${b}</span></div>
        <span class="note">${s.playoffs ? (() => { const se = s.series, m = se.hi === u ? 0 : 1; return `플레이오프 ${s.spec.gn + 1}차전 · 시리즈 ${se.w[m]}-${se.w[1 - m]}`; })() : `시즌 맞대결 ${h2h[0]}승 ${h2h[1]}패`}</span>
        ${today ? `<button class="btn pri" data-a="lv-start">직접 지휘</button><span class="note">진행하면 자동 시뮬레이션됩니다</span>` : `<button class="btn sm" data-a="nav" data-v="game">경기 센터</button>`}</div>${side(home ? opp : u, !home)}</div>`;
  };
  // our seed and W−L margin after each game day this season (reconstructed from results; tiebreaks simplified to win%)
  function seedTrend(w) {
    const u = w.userTid, conf = w.teams[u].conf;
    const gs = Object.values(w.games).filter(g => !g.playoffs && g.gid.includes(String(w.season))).sort((a, b) => a.day - b.day);
    const key = `${w.season}|${gs.length}`; if (S.seedT && S.seedT.key === key) return S.seedT.pts;
    const rec = {}; for (const t of Object.keys(w.teams)) rec[t] = [0, 0];
    const pts = []; let i = 0;
    while (i < gs.length) {
      const day = gs[i].day; let ours = false;
      while (i < gs.length && gs[i].day === day) { const g = gs[i++]; const hw = g.hs > g.as; rec[g.home][hw ? 0 : 1]++; rec[g.away][hw ? 1 : 0]++; if (g.home === u || g.away === u) ours = true; }
      if (!ours) continue;
      const pct = t => { const [a, b] = rec[t]; return a + b ? a / (a + b) : 0.5; };
      const confT = Object.keys(w.teams).filter(t => w.teams[t].conf === conf);
      const seed = 1 + confT.filter(t => t !== u && pct(t) > pct(u)).length;
      pts.push({ day, seed, m: rec[u][0] - rec[u][1], n: confT.length });
    }
    S.seedT = { key, pts }; return pts;
  }
  function seedChart(w) {
    const pts = seedTrend(w); if (pts.length < 2) return '<p class="note">시즌 경기가 쌓이면 시드 추이가 그려집니다.</p>';
    const n = pts[0].n, Wd = 640, H = 150, pad = 26, X = i => pad + i / (pts.length - 1) * (Wd - pad - 8), Y = s => 8 + (s - 1) / (n - 1) * (H - 30);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.seed).toFixed(1)}`).join(' ');
    const mM = Math.max(4, ...pts.map(p => Math.abs(p.m))), bw = Math.max(1, (Wd - pad - 8) / pts.length - 1);
    const bars = pts.map((p, i) => { const hgt = Math.abs(p.m) / mM * 18; return `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="${p.m >= 0 ? H - 4 - hgt : H - 4}" width="${bw.toFixed(1)}" height="${Math.max(0.5, hgt).toFixed(1)}" class="${p.m >= 0 ? 'mp' : 'mn'}"/>`; }).join('');
    const last = pts[pts.length - 1];
    return `<figure class="seedc"><svg viewBox="0 0 ${Wd} ${H + 20}" role="img" aria-label="컨퍼런스 시드 추이, 현재 ${last.seed}위, 승패 마진 ${last.m}">
      <rect x="${pad}" y="${Y(0.5)}" width="${Wd - pad - 8}" height="${Y(6.5) - Y(0.5)}" class="band po"/><rect x="${pad}" y="${Y(6.5)}" width="${Wd - pad - 8}" height="${Y(10.5) - Y(6.5)}" class="band pi"/>
      ${[1, 6, 10, n].map(s => `<text x="2" y="${Y(s) + 4}" class="fl">${s}</text>`).join('')}
      <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="${X(pts.length - 1)}" cy="${Y(last.seed)}" r="4" fill="var(--accent)"/>
      <g transform="translate(0,20)">${bars}</g>
    </svg><figcaption><span><i class="po"></i>PO 직행(1~6)</span><span><i class="pi"></i>플레이인(7~10)</span><span class="note">아래 막대: 승패 마진(현재 ${last.m >= 0 ? '+' : ''}${last.m}) · 동률 처리는 승률만 반영</span></figcaption></figure>`;
  }
  function injuryBoard(w) {
    const u = w.userTid, ps = w.teamRoster[u].map(id => w.players[id]);
    const inj = ps.filter(p => p.injury && p.injury.days > 0).sort((a, b) => (b.injury.estDays || 0) - (a.injury.estDays || 0));
    const back = ps.filter(p => !p.injury && p.rust > 0);
    const load = ps.filter(p => !p.injury && p.hidden && p.hidden.load > 60).sort((a, b) => b.hidden.load - a.hidden.load).slice(0, 3);
    const lastDay = Math.max(...w.schedule.map(s => s.day)); const ret = p => { const d = p.injury.estDays != null ? p.injury.estDays : p.injury.days; return w.phase === 'regular' && w.day + d > lastDay ? '정규시즌 내 복귀 어려움' : `${G.Season.dateOf(w, w.day + d)} 전후`; };
    return `${inj.length ? `<div class="injl">${inj.map(p => `<button class="injr" data-a="player" data-id="${p.id}">${UI.person(p.id, { kind: 'player', tid: u, size: 32 })}<span><b>${esc(p.name)}</b><span class="note">${esc(p.injury.desc)} · ${p.injury.severity === 'major' ? '중상' : p.injury.severity === 'moderate' ? '중간' : '경미'}</span></span><span class="injd"><b>~${p.injury.estDays != null ? p.injury.estDays : p.injury.days}일</b><span class="note">${esc(ret(p))}</span></span></button>`).join('')}</div>` : '<p class="note">부상자가 없습니다.</p>'}
      ${back.length ? `<p class="note">복귀 직후 감각 회복 중: ${back.map(p => esc(p.name)).join(', ')}</p>` : ''}
      ${load.length ? `<p class="note">누적 피로 높음(의료진 추정): ${load.map(p => esc(p.name)).join(', ')} — 출전 관리 고려</p>` : ''}
      <p class="note">복귀일은 의료진 진단 추정치이며 실제와 다를 수 있습니다.</p>`;
  }
  UI.homeDash = w => {
    if (!['regular', 'playin', 'playoffs', 'preseason'].includes(w.phase)) return '';
    if (w.phase === 'playoffs' && !G.Season.todayUserGame(w)) return '';
    const u = w.userTid;
    const next = w.phase === 'playoffs' ? G.Season.todayUserGame(w) : w.schedule.find(s => !s.played && (s.home === u || s.away === u));
    const today = next && ((next.day === w.day && w.phase === 'regular') || next.playoffs);
    return `${next ? `<section class="panel mu-panel"><header><h3>${today ? '오늘 경기' : '다음 경기'}</h3><button class="btn sm" data-a="nav" data-v="game">경기 센터</button></header>${UI.matchup(w, next, today)}</section>` : ''}
      <div class="grid two"><section class="panel"><header><h3>시드 추이</h3><span class="note">${esc(w.teams[u].conf)}</span></header>${seedChart(w)}</section>
      <section class="panel"><header><h3>부상자 현황</h3><button class="btn sm" data-a="nav" data-v="health">건강·의료</button></header>${injuryBoard(w)}</section></div>`;
  };
})(globalThis.NBAGM = globalThis.NBAGM || {});
