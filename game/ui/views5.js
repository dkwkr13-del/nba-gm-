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
  const PLAY_IC = { '3': '3점', clutch3: '클러치 3점', and1: '앤드원', clutch: '클러치', blk: '블록', stl: '스틸', mile: '기록', run: '런', runEnd: '런 종료', lead: '역전', inj: '부상', to: '작전 타임', fast: '속공', ifoul: '고의 파울', treb: '팀 리바운드', pnr: '픽앤롤', period: '' };
  function playsList(plays, home, away, us, n = 40) {
    if (!plays || !plays.length) return '<p class="note">주요 장면이 아직 없습니다.</p>';
    return `<ol class="plays">${plays.slice().reverse().slice(0, n).map(e => {
      const side = e.si == null ? '' : e.si === us ? 'me' : 'op'; const tid = e.si == null ? null : e.si === 0 ? home : away;
      return e.k === 'period' ? `<li class="pl-per"><b>${esc(e.txt)}</b><span>${e.hs}-${e.as}</span></li>`
        : `<li class="pl ${side}"><span class="pt">${tAt(e.t)}</span>${tid ? `<span class="pm">${art().mark(tid, 20, UI.abbr(tid))}</span>` : ''}<span class="ptx">${PLAY_IC[e.k] ? `<span class="chip ${e.k === 'inj' ? 'bad' : e.k === 'to' || e.k === 'ifoul' ? 'info' : e.k === 'fast' || e.k === 'pnr' ? 'good' : /clutch|lead|run$/.test(e.k) ? 'warn' : ''}">${PLAY_IC[e.k]}</span> ` : ''}${esc(e.txt.replace(/^[A-Z]{2,4} (?=\d+-0 런)/, ''))}</span><span class="ps">${e.hs}-${e.as}</span></li>`;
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
    const b = L.benchResult; UI.toast(`경기가 끝났습니다. 결과가 기록되었습니다.${b ? `<br>감독과의 분위기: ${UI.tone('coach', b.rel)}${b.d < 0 ? ' — 지시가 많아 감독이 불편해했습니다' : b.d > 0 ? ' — 감독이 만족스러워합니다' : ''} (지시 ${b.orders + b.tos}회)` : ''}`);
  }
  function stopAuto() { if (S.liveTimer) { clearInterval(S.liveTimer); S.liveTimer = null; } }
  UI.finishLiveIfAny = () => { if (S.live && !S.live.sched.played) { stopAuto(); G.Season.finishLive(W(), S.live); } S.live = null; };

  UI.on('lv-start', () => { const w = W(); const r = G.Season.startLive(w); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); S.live = r.live; S.view = 'game'; S.liveDone = null; UI.render(); });
  UI.on('lv-step', d => { stopAuto(); stepLive(d.v); UI.render(); });
  function startAuto() { S.liveTimer = setInterval(() => { if (!S.live || S.live.sched.played || S.view !== 'game') { stopAuto(); UI.render(); return; } stepLive('poss'); UI.render(); }, Number(S.liveSpeed || 450)); }
  UI.on('lv-auto', () => { if (S.liveTimer) stopAuto(); else startAuto(); UI.render(); });
  UI.on('lv-speed', (d, el) => { S.liveSpeed = el.value; if (S.liveTimer) { stopAuto(); startAuto(); } });
  UI.on('lv-to', () => { const L = S.live; if (!L) return; const el = document.getElementById('lvPlan'); let plan = el && el.value ? el.value : null, refusal = null; if (plan && G.Bench) { const o = G.Bench.liveOrder(W(), L, 'plan'); if (!o.ok) { refusal = o.error; plan = null; } } const r = L.game.timeout(L.us, plan); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); L.tos = (L.tos || 0) + 1; if (plan) L.orders = (L.orders || 0) + 1; stopAuto(); UI.toast(`작전 타임 — 남은 ${r.left}개${plan ? ` · ${esc(L.game.PLANS[plan])}` : ''}. 코트 위 선수들이 숨을 고릅니다.${refusal ? `<br><span class="err">${esc(refusal)}</span>` : ''}`); UI.render(); });
  UI.on('lv-role', d => { const L = S.live; if (!L) return; if (d.v !== 'auto' && G.Bench) { const o = G.Bench.liveOrder(W(), L, 'role'); if (!o.ok) { L.orders = (L.orders || 0) + 1; UI.toast(`<span class="err">${esc(o.error)}</span>`); return UI.render(); } } const r = L.game.setRole(L.us, d.id, d.v); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); L.orders = (L.orders || 0) + 1; UI.render(); });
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
        ${benchLine(w, L)}
        ${UI.flowChart(st.flow, h, a, us, { until: Math.max(t, 1) })}
        <div class="lvgrid"><div><h4>우리 선수단 <span class="note">자동 = 감독 판단 · 고정 = 코트 유지 · 휴식 = 벤치 대기</span></h4>${benchCtl(L, st)}</div>
          <div><h4>${esc(UI.abbr(us ? h : a))} 코트 위 <span class="note">전술: ${esc(st.adj[1 - us] ? L.game.PLANS[st.adj[1 - us]] : '기본 전술')}</span></h4>${five(1 - us)}<h4>주요 장면</h4>${playsList(st.plays, h, a, us, 25)}</div></div>
      </section>`;
  }

  function benchLine(w, L) {
    if (!G.Bench) return '';
    const b = G.Bench.box(w), tol = G.Bench.tolerance(w), n = (L.orders || 0) + (L.tos || 0), r = Math.round(b.rel);
    return `<p class="note bench-line">감독 관계 <b class="${r < 35 ? 'neg' : r >= 65 ? 'pos' : ''}">${esc(G.Bench.label(r))} ${r}</b> · 이번 경기 지시 <b class="${n > tol ? 'neg' : ''}">${n}</b> / 감독이 받아들이는 선 ${tol}회 — 넘기면 관계가 나빠지고, 이기면 회복됩니다.${G.Bench.refuseChance(w) > 0 ? ` <b class="neg">지시 거부 가능성 ${Math.round(G.Bench.refuseChance(w) * 100)}%</b>${L.refused ? ` (이번 경기 ${L.refused}회 거부)` : ''}` : ''}</p>`;
  }

  UI.benchPanel = w => {
    if (!G.Bench) return '';
    const b = w.gm.bench, c = w.coaches[w.teams[w.userTid].coachId], tol = G.Bench.tolerance(w);
    const rel = b && c && b.coachId === c.id ? Math.round(b.rel) : G.Bench.START, log = b && b.seasons[w.season];
    return `<div class="callout ${rel < 35 ? 'bad' : ''}"><b>감독과의 관계: ${esc(G.Bench.label(rel))}${UI.truth() ? ` (${rel}/100)` : ''}</b><br><span class="note">${UI.truth() ? `직접 지휘 때 지시가 한 경기 ${tol}회를 넘으면 관계가 나빠집니다. 35 아래 항의 편지, 40 아래 라커룸 케미 하락.` : '직접 지휘 때 작전 타임·전술 변경·교체 지시가 잦으면 감독이 불편해합니다(감독마다 참을성이 다릅니다). 이기면 누그러지고, 관계가 많이 틀어지면 항의하거나 라커룸에도 영향이 갑니다.'}</span>${log ? `<br><span class="note">이번 시즌 직접 지휘 ${log.games}경기 ${log.wins}승 · 지시 ${log.orders + log.timeouts}회</span>` : ''}${G.Bench.refuseChance(w) > 0 ? `<br><span class="note">${UI.truth() ? `관계 50 미만: 지시 거부 ${Math.round(G.Bench.refuseChance(w) * 100)}%` : '관계가 틀어져 감독이 직접 지휘 중 일부 지시(고정·휴식·전술)를 거부할 수 있습니다.'}</span>` : ''}</div>${c ? UI.coachContract(w) : ''}`;
  };
  UI.coachContract = w => {
    const k = G.Bench.contract(w), yl = G.Bench.yearsLeft(w), b = G.Bench.box(w), tried = b.extTried === w.season;
    return `<div class="kpis"><div class="kpi"><div class="k">연봉</div><div class="v">${G.util.fmtM(k.salary)}</div><div class="note">${k.salary > 4e6 ? `운영비 초과분 ${G.util.fmtM(k.salary - 4e6)}/시즌` : '기본 운영비 안'}</div></div><div class="kpi"><div class="k">계약</div><div class="v">${G.util.seasonLabel(k.exp)}까지</div><div class="note">남은 ${yl}시즌</div></div><div class="kpi"><div class="k">경질 위약금</div><div class="v">${G.util.fmtM(G.Bench.buyout(w))}</div><div class="note">잔여 연봉의 75%</div></div></div>
      <div class="row">${yl <= 2 ? `<button class="btn" data-a="coach-extend" ${tried ? 'disabled' : ''}>3년 연장 제안${tried ? ' (이번 시즌 완료)' : ` · 수락 가능성 ${Math.round(G.Bench.extendChance(w) * 100)}%`}</button>` : '<span class="note">연장 협상은 계약이 2시즌 이하 남았을 때 가능합니다.</span>'}</div>`;
  };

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
    if (w.phase === 'draft' && UI.ceremonyPending(w)) return `<section class="panel cer-call"><div>${art() ? art().icon('badge') : ''}</div><div><b>${G.util.seasonLabel(w.season)} 시상식이 열렸습니다</b><p class="note">MVP부터 단장상까지 투표 결과가 발표를 기다리고 있습니다. 우리 선수가 수상하면 무대 인터뷰에 답할 수 있습니다.</p></div><button class="btn pri" data-a="nav" data-v="awards">시상식 보기</button></section>`;
    if (!['regular', 'playin', 'playoffs', 'preseason'].includes(w.phase)) return '';
    if (w.phase === 'playoffs' && !G.Season.todayUserGame(w)) return '';
    const u = w.userTid;
    const next = w.phase === 'playoffs' ? G.Season.todayUserGame(w) : w.schedule.find(s => !s.played && (s.home === u || s.away === u));
    const today = next && ((next.day === w.day && w.phase === 'regular') || next.playoffs);
    return `${next ? `<section class="panel mu-panel"><header><h3>${today ? '오늘 경기' : '다음 경기'}</h3><button class="btn sm" data-a="nav" data-v="game">경기 센터</button></header>${UI.matchup(w, next, today)}</section>` : ''}
      <div class="grid two"><section class="panel"><header><h3>시드 추이</h3><span class="note">${esc(w.teams[u].conf)}</span></header>${seedChart(w)}</section>
      <section class="panel"><header><h3>부상자 현황</h3><button class="btn sm" data-a="nav" data-v="health">건강·의료</button></header>${injuryBoard(w)}</section></div>`;
  };

  // ---------------- v0.37 Awards ceremony & year-end review
  const AW_CARDS = [['MVP', 'MVP', '정규시즌 최우수 선수'], ['ROY', '올해의 신인', '신인왕'], ['DPOY', '올해의 수비수', '수비왕'], ['6MOY', '식스맨', '최우수 식스맨'], ['MIP', '기량발전상', '기량발전상'], ['COY', '올해의 감독', '감독상'], ['EOY', '올해의 단장', '단장상']];
  const statTxt = l => l ? `${l.pts}점 ${l.reb}리 ${l.ast}어${l.stl >= 1.4 ? ` ${l.stl}스` : ''}${l.blk >= 1.4 ? ` ${l.blk}블` : ''} · ${l.gp}경기` : '';
  // v0.40 ceremony: the newest season's awards are revealed one at a time (smaller awards first, MVP last).
  const REVEAL = ['MIP', '6MOY', 'ROY', 'DPOY', 'COY', 'EOY', 'MVP'];
  UI.ceremonyPending = w => { const A = w.history.awards[w.history.awards.length - 1]; return !!A && A.season === w.season && w.gm.ceremonySeen !== w.season; };
  function revealOrder(A) { return REVEAL.filter(k => AW_CARDS.some(c => c[0] === k && (A.list.some(x => x.award === c[1]) || ((A.votes || {})[k] || []).length))); }
  function speechBox(w, A, award, win) {
    if (!win || !win.pid || win.tid !== w.userTid || !G.Press.awardSpeech) return '';
    const P = G.Press.box(w), done = P.flags[`aw-${A.season}-${award}`];
    if (done) { const s = G.Press.SPEECH.find(x => x.key === done); return `<div class="speech done"><span class="note">무대 인터뷰: ${esc(s ? s.label : '')}</span></div>`; }
    return `<div class="speech"><b>사회자: "단장님, 수상 소감 한마디 부탁드립니다."</b><div class="col">${G.Press.SPEECH.map(s => `<button class="btn sm" data-a="aw-speech" data-season="${A.season}" data-award="${esc(award)}" data-id="${win.pid}" data-k="${s.key}">${esc(s.label)} <span class="note">${esc(G.Press.effText(s.eff))}</span></button>`).join('')}</div></div>`;
  }
  function awardCard(w, A, key, award, sub) {
    const v = (A.votes || {})[key] || [], win = A.list.find(x => x.award === award);
    if (!win && !v.length) return '';
    const R = S.awRev && S.awRev.season === A.season ? S.awRev : null, ord = R ? revealOrder(A) : [];
    if (R && ord.indexOf(key) >= R.n) return `<article class="awc sealed"><div class="awc-k">${esc(sub)}</div><div class="awc-seal">${ord.indexOf(key) === R.n ? '다음 발표' : '발표 대기'}</div><div class="note">최종 후보 ${v.slice(0, 3).map(r => r.name).sort((a, b) => a.localeCompare(b)).map(esc).join(' · ')}</div></article>`;
    const top = v[0] || {}, isPl = !!(win && win.pid), mine = win && win.tid === w.userTid;
    const face = isPl ? UI.person(win.pid, { kind: 'player', tid: win.tid, size: 56 }) : UI.person((key === 'COY' ? 'coach' : 'gm') + (win ? win.coachId || win.tid : ''), { kind: 'staff', size: 56 });
    const who = isPl && w.players[win.pid] ? UI.pname(w.players[win.pid]) : esc(win ? win.name : top.name || '—');
    const fin = v.slice(1, 3).map(r => `<li><span>${esc(r.name)} <span class="note">${esc(UI.abbr(r.tid))}</span></span><span class="awbar"><i style="width:${Math.max(2, r.share * 100)}%"></i></span><span class="note">${(r.share * 100).toFixed(0)}%</span></li>`).join('');
    return `<article class="awc ${mine ? 'mine' : ''}"><div class="awc-k">${esc(sub)}</div><div class="awc-w">${face}<div><b>${who}</b><span class="note">${esc(UI.abbr(win ? win.tid : top.tid))}${mine ? ' · 우리 구단' : ''}</span>${top.line ? `<span class="note">${statTxt(top.line)}</span>` : ''}</div></div>
      ${v.length ? `<div class="awc-v"><span>1위표 <b>${top.first}</b>/100</span><span>득표율 <b>${(top.share * 100).toFixed(0)}%</b></span></div><ol class="awc-f">${fin}</ol>` : ''}${speechBox(w, A, award, win)}</article>`;
  }
  V.awards = w => {
    const H = w.history, seasons = H.awards.map(a => a.season);
    const head = UI.head('시상식·연말 결산', '정규시즌 종료 뒤 미디어 투표인단 100명이 수상자를 뽑습니다. MVP는 10-7-5-3-1점, 나머지 개인상은 5-3-1점이며 MVP·올-NBA·수비상은 65경기 출전 규정을 적용합니다.');
    if (!seasons.length) return `${head}<section class="panel"><p class="note">아직 시상식이 열린 시즌이 없습니다. 정규시즌과 플레이오프가 끝나면 이 화면에 수상자와 우리 구단 결산이 정리됩니다.</p></section>`;
    if (UI.ceremonyPending(w) && (!S.awRev || S.awRev.season !== w.season)) { S.awRev = { season: w.season, n: 0 }; S.awSeason = w.season; }
    const season = seasons.includes(S.awSeason) ? S.awSeason : seasons[seasons.length - 1];
    const A = H.awards.find(a => a.season === season);
    const R = S.awRev && S.awRev.season === season && w.gm.ceremonySeen !== season ? S.awRev : null, ord = R ? revealOrder(A) : [];
    const stage = R ? (() => { const last = R.n ? ord[R.n - 1] : null, c = last && AW_CARDS.find(x => x[0] === last), win = c && A.list.find(x => x.award === c[1]); return `<section class="panel stage"><div class="stage-h"><div><div class="awc-k">${G.util.seasonLabel(season)} 시상식 · ${R.n}/${ord.length}</div><h2>${win ? `${esc(c[2])} — ${esc(win.name)} (${esc(UI.abbr(win.tid))})` : '곧 첫 번째 상이 발표됩니다'}</h2>${win && win.tid === w.userTid ? '<span class="chip good">우리 구단 수상!</span>' : ''}</div><div class="row"><button class="btn pri" data-a="aw-next">${R.n < ord.length - 1 ? '다음 상 발표' : R.n === ord.length - 1 ? 'MVP 발표' : '시상식 마치기'}</button><button class="btn" data-a="aw-all">모두 공개</button></div></div></section>`; })() : '';
    const sel = `<label class="f inl">시즌<select data-a-change="aw-season">${seasons.slice().reverse().map(s => `<option value="${s}" ${s === season ? 'selected' : ''}>${G.util.seasonLabel(s)}</option>`).join('')}</select></label>`;
    const cards = AW_CARDS.map(([k, a, sub]) => awardCard(w, A, k, a, sub)).join('');
    const fm = A.list.find(x => x.award === '파이널 MVP'), sc = A.list.find(x => x.award === '득점왕');
    const teams = [['All-NBA', ['All-NBA 1st', 'All-NBA 2nd', 'All-NBA 3rd']], ['All-Defensive', ['All-Defensive 1st', 'All-Defensive 2nd']], ['All-Rookie', ['All-Rookie 1st', 'All-Rookie 2nd']]];
    const nm = x => `${x.pid && w.players[x.pid] ? UI.pname(w.players[x.pid]) : esc(x.name)} <span class="note">${esc(UI.abbr(x.tid))}</span>`;
    const teamTbl = teams.map(([title, labels]) => { const rows = labels.map(l => [l, A.list.filter(x => x.award === l)]).filter(r => r[1].length); return rows.length ? `<h4>${title}</h4><div class="tw"><table class="awt"><tbody>${rows.map(([l, xs]) => `<tr><th>${esc(l.split(' ').pop())}</th>${xs.map(x => `<td class="${x.tid === w.userTid ? 'mine' : ''}">${nm(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''; }).join('');
    const rv = (H.reviews || []).find(r => r.season === season && r.tid === w.userTid) || (H.reviews || []).find(r => r.season === season);
    const card = (w.gm.reportCards || []).find(c => c.season === season);
    const review = rv ? `<section class="panel"><header><h3>${esc(UI.abbr(rv.tid))} 연말 결산</h3>${card ? `<span class="chip ${'AB'.includes(card.overall[0]) ? 'good' : card.overall[0] === 'D' || card.overall[0] === 'F' ? 'bad' : ''}">종합 ${esc(card.overall)}</span>` : ''}</header>
      <div class="kpis"><div class="kpi"><div class="k">정규시즌</div><div class="v">${rv.w}-${rv.l}</div>${rv.prevW != null ? `<div class="note">전 시즌 대비 ${rv.w - rv.prevW >= 0 ? '+' : ''}${rv.w - rv.prevW}승</div>` : ''}</div><div class="kpi"><div class="k">${esc(rv.conf)} 순위</div><div class="v">${rv.seed}위</div></div><div class="kpi"><div class="k">플레이오프</div><div class="v">${esc(rv.poText)}</div></div><div class="kpi"><div class="k">수상</div><div class="v">${rv.ours.length}개</div></div></div>
      ${card ? `<div class="grades">${card.rows.map(r => `<span class="chip">${esc(r.k)} <b>${esc(r.grade)}</b></span>`).join('')}</div>` : ''}
      <h4>시즌을 이끈 선수</h4><ol class="awc-f">${rv.top.map(p => `<li><span>${w.players[p.pid] ? UI.pname(w.players[p.pid]) : esc(p.name)}</span><span class="note">${statTxt(p)}</span></li>`).join('') || '<li class="note">기록 없음</li>'}</ol>
      ${rv.ours.length ? `<h4>우리 구단 수상</h4><div class="row">${rv.ours.map(x => `<span class="chip good">${esc(x.award)} · ${esc(x.name)}</span>`).join('')}</div>` : ''}
      ${rv.bench ? `<h4>단장 직접 지휘</h4><p class="note">${rv.bench.games}경기 ${rv.bench.wins}승 (승률 ${(rv.bench.live * 100).toFixed(0)}%, 팀 전체 ${(rv.bench.all * 100).toFixed(0)}%) · 경기당 지시 ${(rv.bench.orders / rv.bench.games).toFixed(1)}회 · 구단주 ${rv.bench.trust > 0 ? '호평' : rv.bench.trust < 0 ? '우려' : '무반응'} · 언론 ${rv.bench.media > 0 ? '호평' : rv.bench.media < 0 ? '비판' : '무반응'} · 감독과의 분위기 ${UI.tone('coach', rv.bench.rel)}</p>` : ''}
    </section>` : '';
    return `${head}<div class="row">${sel}<span class="spacer"></span><button class="btn sm" data-a="nav" data-v="press">시상식 기사 보기</button></div>
      ${stage}${R ? '' : review}
      <section class="panel"><header><h3>${G.util.seasonLabel(season)} 개인상</h3>${fm && !R ? `<span class="note">파이널 MVP ${esc(fm.name)} (${esc(UI.abbr(fm.tid))})${sc ? ` · 득점왕 ${esc(sc.name)}` : ''}</span>` : ''}</header><div class="awgrid">${cards}</div></section>
      ${R ? '' : `<section class="panel"><header><h3>올-NBA · 올-디펜시브 · 올-루키</h3></header>${teamTbl}</section>`}`;
  };
  UI.on('coach-extend', () => { const w = W(); const r = G.Bench.extend(w); w.decisions.push({ season: w.season, day: w.day, kind: 'staff', text: r.ok ? '감독 연장 계약' : '감독 연장 제안 거절됨' }); UI.toast(r.ok ? `연장 합의 — 연 ${G.util.fmtM(r.salary)}, ${G.util.seasonLabel(r.exp)}까지` : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('aw-season', (d, el) => { S.awSeason = Number(el.value); UI.render(); });
  UI.on('aw-next', () => { const w = W(), R = S.awRev; if (!R) return; const A = w.history.awards.find(a => a.season === R.season), n = revealOrder(A).length; if (R.n >= n) { w.gm.ceremonySeen = R.season; S.awRev = null; } else R.n++; UI.render(); });
  UI.on('aw-all', () => { const w = W(); if (S.awRev) w.gm.ceremonySeen = S.awRev.season; S.awRev = null; UI.render(); });
  UI.on('aw-speech', d => { const w = W(); const r = G.Press.awardSpeech(w, Number(d.season), d.award, d.id, d.k); UI.toast(r.ok ? `소감 발표 — ${esc(r.text)}` : `<span class="err">${esc(r.error)}</span>`); UI.render(); });

  // ---------------- v0.40 player career: trend chart, ballots, Hall of Fame odds
  UI.careerChart = (w, p) => {
    const by = {}; for (const s of p.stats) if (!s.playoffs) { const b = by[s.season] = by[s.season] || { gp: 0, pts: 0 }; b.gp += s.gp; b.pts += s.pts; }
    const ovr = {}; for (const h of p.ovrHist || []) ovr[h.season] = h.ovr;
    const seasons = [...new Set([...Object.keys(by), ...Object.keys(ovr)].map(Number))].sort((a, b) => a - b).slice(-20);
    if (seasons.length < 2) return '';
    const W0 = 640, H0 = 170, L = 30, R = 30, T = 14, B = 26, iw = W0 - L - R, ih = H0 - T - B;
    const ppg = seasons.map(s => by[s] && by[s].gp ? by[s].pts / by[s].gp : null);
    const pmax = Math.max(20, Math.ceil(Math.max(...ppg.filter(v => v != null)) / 5) * 5);
    const bw = iw / seasons.length, x = i => L + bw * i + bw / 2, yP = v => T + ih - v / pmax * ih, yO = v => T + ih - (Math.max(40, v) - 40) / 59 * ih;
    const aw = new Set((p.awards || []).map(a => a.season));
    const bars = ppg.map((v, i) => v == null ? '' : `<rect x="${(x(i) - bw * 0.32).toFixed(1)}" y="${yP(v).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${(T + ih - yP(v)).toFixed(1)}" rx="2" class="cc-bar"><title>${G.util.seasonLabel(seasons[i])} ${v.toFixed(1)}점</title></rect>`).join('');
    const pts = seasons.map((s, i) => ovr[s] != null ? [x(i), yO(ovr[s]), s] : null).filter(Boolean);
    const line = pts.length > 1 ? `<polyline points="${pts.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}" class="cc-line"/>` + pts.map(q => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${aw.has(q[2]) ? 4.5 : 2.8}" class="cc-dot ${aw.has(q[2]) ? 'aw' : ''}"><title>${G.util.seasonLabel(q[2])} OVR ${ovr[q[2]]}</title></circle>`).join('') : '';
    const step = Math.ceil(seasons.length / 10);
    const xl = seasons.map((s, i) => i % step ? '' : `<text x="${x(i).toFixed(1)}" y="${H0 - 8}" class="cc-t" text-anchor="middle">'${String(s).slice(2)}</text>`).join('');
    const grid = [0, 0.5, 1].map(f => `<line x1="${L}" x2="${W0 - R}" y1="${(T + ih * f).toFixed(1)}" y2="${(T + ih * f).toFixed(1)}" class="cc-g"/><text x="${L - 6}" y="${(T + ih * f + 4).toFixed(1)}" class="cc-t" text-anchor="end">${Math.round(pmax * (1 - f))}</text><text x="${W0 - R + 6}" y="${(T + ih * f + 4).toFixed(1)}" class="cc-t">${Math.round(99 - 59 * f)}</text>`).join('');
    return `<figure class="cc"><svg viewBox="0 0 ${W0} ${H0}" role="img" aria-label="시즌별 평균 득점과 OVR">${grid}${bars}${line}${xl}</svg><figcaption class="note"><span class="cc-k bar"></span>경기당 득점(왼쪽) <span class="cc-k ln"></span>시즌 시작 OVR(오른쪽) · 큰 점 = 수상 시즌</figcaption></figure>`;
  };
  UI.careerSection = (w, p) => {
    const votes = G.History.playerVotes ? G.History.playerVotes(w, p.id) : [];
    const hof = G.Legacy && G.Legacy.hofOdds ? G.Legacy.hofOdds(w, p) : null;
    const honours = (p.awards || []).slice().sort((a, b) => a.season - b.season);
    const bySeason = {}; for (const a of honours) (bySeason[a.season] = bySeason[a.season] || []).push(a.award);
    const counts = {}; for (const a of honours) counts[a.award] = (counts[a.award] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const hofTxt = !hof ? '' : hof.done ? (hof.prob ? '헌액' : '자격 미달') : `${Math.round(hof.prob * 100)}%`;
    return `<section class="career"><h3>커리어</h3>
      <div class="kpis">
        <div class="kpi"><div class="k">명예의 전당</div><div class="v">${hofTxt}</div><div class="s">${hof && !hof.done ? `예상 통산 ${hof.projPts.toLocaleString()}점 · 주요 수상 ${hof.projHon}회 (기준 20,000점 또는 4회)` : hof ? `통산 ${hof.pts.toLocaleString()}점 · 주요 수상 ${hof.honours}회` : ''}</div></div>
        <div class="kpi"><div class="k">수상</div><div class="v">${honours.length}개</div><div class="s">${top.map(([k, n]) => `${esc(k)}${n > 1 ? ` ×${n}` : ''}`).join(' · ') || '—'}</div></div>
        <div class="kpi"><div class="k">올스타</div><div class="v">${(p.allStars || []).length}회</div><div class="s">우승 ${(p.rings || []).length}회</div></div>
        <div class="kpi"><div class="k">투표 최고 순위</div><div class="v">${votes.length ? `${votes.slice().sort((a, b) => a.rank - b.rank || b.share - a.share)[0].award} ${votes.slice().sort((a, b) => a.rank - b.rank || b.share - a.share)[0].rank}위` : '—'}</div><div class="s">${votes.length}회 득표</div></div>
      </div>
      ${p.preCareer ? `<p class="note">${p.preCareer === 'real' ? '게임 시작 전 실제 NBA 커리어(2025-26 시즌까지, Basketball-Reference)가 포함되어 있습니다. 이전 시즌 투표는 순위만 기록됩니다.' : '게임 시작 전 커리어는 가상 리그 역사로 생성된 기록입니다.'}</p>` : ''}
      ${UI.careerChart(w, p)}
      ${votes.length ? `<h4>개인상 투표 기록</h4><div class="tw"><table><thead><tr><th>시즌</th><th>상</th><th class="n">순위</th><th class="n">1위표</th><th class="n">득표율</th></tr></thead><tbody>${votes.slice().reverse().map(v => `<tr class="${v.rank === 1 ? 'win' : ''}"><td>${G.util.seasonLabel(v.season)}</td><td>${esc(v.award)}</td><td class="n">${v.rank}위</td><td class="n">${v.first != null ? v.first : '—'}</td><td class="n">${v.share != null ? (v.share * 100).toFixed(0) + '%' : '—'}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${honours.length ? `<h4>수상 연표</h4><div class="aw-tl">${Object.entries(bySeason).map(([s, list]) => `<div><b>${G.util.seasonLabel(Number(s))}</b>${list.map(a => `<span class="chip">${esc(a)}</span>`).join('')}</div>`).join('')}</div>` : ''}
    </section>`;
  };

  // ---------------- v0.41 record book
  V.records = w => {
    const scope = S.recScope || 'career', stat = S.recStat || 'pts', R = G.Records, po = !!S.recPO;
    const real = w.mode !== 'fictional';
    const head = UI.head('기록실', real ? '통산·단일 시즌 기록은 실제 NBA 역대 기록(Basketball-Reference, 2025-26 시즌까지, 정규시즌·플레이오프 따로)과 이 게임에서 쌓인 기록을 합친 순위입니다. 한 경기 기록은 이 게임에서 나온 기록입니다.' : '가상 리그의 역대 기록입니다. 전설적인 은퇴 선수들의 기록과 현역 선수들의 지난 커리어(게임 시작 전 생성)에 이 게임에서 쌓인 기록을 더했습니다.');
    const scopes = [['career', '통산'], ['season', po && scope !== 'chase' ? '단일 PO' : '단일 시즌'], ['game', '한 경기'], ['chase', '기록 추격']];
    const toggle = scope === 'chase' ? '' : `<div class="seg"><button class="${po ? '' : 'on'}" data-a="rec-po" data-v="0">정규시즌</button><button class="${po ? 'on' : ''}" data-a="rec-po" data-v="1">플레이오프</button></div>`;
    if (scope === 'chase') return `${head}<section class="panel"><div class="row wrap"><div class="seg">${scopes.map(([k, l]) => `<button class="${scope === k ? 'on' : ''}" data-a="rec-scope" data-v="${k}">${l}</button>`).join('')}</div></div>${UI.chaseBoard(w)}</section>`;
    const stats = Object.entries(R.STATS).filter(([k, v]) => scope !== 'game' || v.game);
    const cur = stats.some(([k]) => k === stat) ? stat : 'pts';
    const rows = R.leaders(w, scope, cur, 25, po);
    const RG = po ? R.REAL_GAME_P : R.REAL_GAME;
    const bar = scope === 'game' && real && RG[cur] ? `<p class="note">실제 NBA ${po ? '플레이오프 ' : ''}한 경기 최고 기록: ${esc(RG[cur][0])} ${RG[cur][1]} (${G.util.seasonLabel(RG[cur][2])}) — 이 기록을 넘기면 신기록 뉴스가 나옵니다.</p>` : '';
    const who = r => r.pid && w.players[r.pid] ? UI.pname(w.players[r.pid]) : esc(r.name);
    const tag = r => r.legend ? '<span class="chip">은퇴 레전드</span>' : r.active ? `<span class="chip ${r.tid === w.userTid ? 'good' : ''}">현역${r.tid ? ' · ' + esc(UI.abbr(r.tid)) : ''}</span>` : '<span class="chip">은퇴</span>';
    const table = rows.length ? `<div class="tw"><table class="rec"><thead><tr><th class="n">#</th><th>선수</th><th></th>${scope !== 'career' ? '<th>시즌</th>' : ''}${scope === 'game' ? '<th>상대</th>' : ''}<th class="n">${esc(R.STATS[cur].ko)}</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.tid === w.userTid && r.active ? 'mine' : ''}"><td class="n">${i + 1}</td><td class="name">${who(r)}</td><td>${tag(r)}</td>${scope !== 'career' ? `<td>${r.season ? G.util.seasonLabel(r.season) : '—'}</td>` : ''}${scope === 'game' ? `<td>${r.opp ? 'vs ' + esc(UI.abbr(r.opp)) : '—'}</td>` : ''}<td class="n"><b>${r.val.toLocaleString()}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="note">아직 기록이 없습니다. 경기가 진행되면 채워집니다.</p>';
    const recent = w.news.filter(n => n.tag === 'record').slice(0, 8);
    return `${head}<section class="panel"><div class="row wrap"><div class="seg">${scopes.map(([k, l]) => `<button class="${scope === k ? 'on' : ''}" data-a="rec-scope" data-v="${k}">${l}</button>`).join('')}</div>${toggle}<div class="seg">${stats.map(([k, v]) => `<button class="${cur === k ? 'on' : ''}" data-a="rec-stat" data-v="${k}">${esc(v.ko)}</button>`).join('')}</div></div>${bar}${table}</section>
      ${recent.length ? `<section class="panel"><header><h3>최근 기록 소식</h3></header>${UI.newsFeed(recent, 8)}</section>` : ''}`;
  };
  UI.on('rec-scope', d => { S.recScope = d.v; UI.render(); });
  UI.on('rec-stat', d => { S.recStat = d.v; UI.render(); });
  UI.on('rec-po', d => { S.recPO = d.v === '1'; UI.render(); });
  // record chase board (v0.42): active players about to pass an all-time top-25 mark
  UI.chaseBoard = w => {
    const R = G.Records, rows = R.chaseBoard(w, 15);
    if (!rows.length) return '<p class="note">역대 25위 안을 추격 중인 현역 선수가 없습니다.</p>';
    return `<p class="note">현역 선수가 바로 위 순위의 기록을 넘기까지 남은 수치입니다. 예상 시점은 이번 시즌 경기당 기록(10경기 미만이면 지난 시즌)과 남은 경기 수로 계산합니다.</p><div class="tw"><table class="rec chase"><thead><tr><th>선수</th><th>기록</th><th class="n">현재</th><th class="n">순위</th><th>다음 목표</th><th class="n">남은 수치</th><th>예상</th></tr></thead><tbody>${rows.map(c => `<tr class="${c.tid === w.userTid ? 'mine' : ''}"><td class="name">${UI.pname(w.players[c.pid])}</td><td>${esc(c.ko)}</td><td class="n">${c.val.toLocaleString()}</td><td class="n">${c.rank}위</td><td>${esc(c.target.name)} ${c.target.val.toLocaleString()} (${c.rank - 1}위)</td><td class="n"><b>${c.need.toLocaleString()}</b></td><td>${esc(R.etaText(c))}</td></tr>`).join('')}</tbody></table></div>`;
  };
  // player card: next marks and playoff totals
  UI.chaseSection = (w, p) => {
    const R = G.Records; if (!R || p.status === 'retired') return '';
    const rows = R.chase(w, p.id).filter(c => c.rank <= 50);
    const po = p.stats.filter(s => s.playoffs), pt = po.reduce((a, s) => ({ gp: a.gp + s.gp, pts: a.pts + s.pts, reb: a.reb + s.orb + s.drb, ast: a.ast + s.ast }), { gp: 0, pts: 0, reb: 0, ast: 0 });
    const poLine = pt.gp ? `<p class="note">플레이오프 통산: ${pt.gp}경기 · ${pt.pts.toLocaleString()}점 (${(pt.pts / pt.gp).toFixed(1)}) · 리바운드 ${pt.reb.toLocaleString()} · 어시스트 ${pt.ast.toLocaleString()} · 시즌 ${new Set(po.map(s => s.season)).size}회</p>` : '<p class="note">플레이오프 출전 기록 없음</p>';
    if (!rows.length) return `<h4>기록 추격</h4>${poLine}`;
    return `<h4>기록 추격 (역대 순위)</h4><div class="tw"><table class="rec"><thead><tr><th>기록</th><th class="n">통산</th><th class="n">순위</th><th>다음 목표</th><th class="n">남은 수치</th><th>예상</th></tr></thead><tbody>${rows.map(c => `<tr><td>${esc(c.ko)}</td><td class="n">${c.val.toLocaleString()}</td><td class="n">${c.rank}위</td><td>${c.target ? `${esc(c.target.name)} ${c.target.val.toLocaleString()}` : '—'}</td><td class="n">${c.target ? c.need.toLocaleString() : '—'}</td><td>${esc(R.etaText(c))}</td></tr>`).join('')}</tbody></table></div>${poLine}`;
  };
})(globalThis.NBAGM = globalThis.NBAGM || {});
