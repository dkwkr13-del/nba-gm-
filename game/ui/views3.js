// Views: season & games, player database, compare, league world, news, history, GM career, decision log, save & settings.
(function (G) {
  'use strict';
  const UI = G.UI; const S = UI.S; const esc = UI.esc; const { fmtM, seasonLabel } = G.util; const CBA = G.CBA;
  const V = UI.views;
  const W = () => UI.world();
  const tabs = (key, list) => `<div class="seg">${list.map(([v, l]) => `<button class="${S[key] === v ? 'on' : ''}" data-a="tab" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  UI.on('tab', d => { S[d.k] = d.v; UI.render(); });

  // ---------------- Season
  function seriesPanel(w) {
    const s = G.Season.userSeries(w); if (!s) return '';
    const opp = s.hi === w.userTid ? s.lo : s.hi, mine = (s.adj || {})[w.userTid] || null, theirs = (s.adj || {})[opp] || null;
    const log = (s.adjLog || []).slice(-6).reverse();
    return `<section class="panel"><header><h3>시리즈 전술 조정 — vs ${UI.abbr(opp)} (${s.hi === w.userTid ? s.w[0] : s.w[1]}-${s.hi === w.userTid ? s.w[1] : s.w[0]})</h3><span class="note">다음 경기부터 적용 · 상대 감독도 지면 계획을 바꿉니다</span></header>
      <div class="row">${[[null, '기본']].concat(Object.entries(G.Season.ADJUST)).map(([k, l]) => `<button class="btn sm ${mine === k ? 'pri' : ''}" data-a="series-adj" data-v="${k || ''}">${l}</button>`).join('')}</div>
      <p class="note">상대 현재 계획: <b>${theirs ? G.Season.ADJUST[theirs] : '기본'}</b>. 더블팀은 상대 에이스 효율을 떨어뜨리지만 외곽을 열어주고, 핵어는 자유투가 약한 선수를 노립니다. 템포 늦추기는 전력이 약한 쪽에 유리하고, 로테이션 축소는 주전 출전을 늘립니다.</p>
      ${log.length ? `<ul class="note">${log.map(l => `<li>${l.g}차전 전: ${UI.abbr(l.tid)} → ${l.key ? G.Season.ADJUST[l.key] : '기본'}</li>`).join('')}</ul>` : ''}
      ${G.Season.todayUserGame(w) ? `<div class="row"><button class="btn pri" data-a="lv-start">${s.w[0] + s.w[1] + 1}차전 직접 지휘</button><span class="note">진행 버튼을 누르면 자동 시뮬레이션됩니다</span></div>` : ''}</section>`;
  }
  UI.on('series-adj', d => { const w = W(); const r = G.Season.setAdjust(w, d.v || null); UI.toast(r.ok ? '전술 조정 — 다음 경기부터 적용' : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  V.season = w => {
    let body = '';
    if (S.seasonTab === 'standings') {
      body = `<div class="grid two">${['East', 'West'].map(conf => `<section class="panel"><header><h3>${conf === 'East' ? '동부' : '서부'}</h3></header><div class="tw"><table><thead><tr><th class="n">#</th><th>구단</th><th class="n">W</th><th class="n">L</th><th class="n">승률</th><th class="n">GB</th><th class="n">홈</th><th class="n">원정</th><th class="n">득실</th><th class="n">연속</th><th class="n">L10</th></tr></thead><tbody>${G.Season.standings(w, conf).map((r, i) => `<tr class="${r.tid === w.userTid ? 'me' : ''}"><td class="n">${i + 1}${i === 5 ? '' : ''}</td><td>${UI.abbr(r.tid)} <span class="note">${esc(w.teams[r.tid].nick)}</span></td><td class="n">${r.w}</td><td class="n">${r.l}</td><td class="n">${r.gp ? r.pct.toFixed(3).slice(1) : '—'}</td><td class="n">${r.gb ? r.gb.toFixed(1) : '—'}</td><td class="n">${r.home[0]}-${r.home[1]}</td><td class="n">${r.road[0]}-${r.road[1]}</td><td class="n">${r.gp ? ((r.pf - r.pa) / r.gp).toFixed(1) : ''}</td><td class="n">${r.streak > 0 ? 'W' + r.streak : r.streak < 0 ? 'L' + (-r.streak) : ''}</td><td class="n">${r.last10.reduce((a, b) => a + b, 0)}-${r.last10.length - r.last10.reduce((a, b) => a + b, 0)}</td></tr>${i === 5 || i === 9 ? '<tr><td colspan="11" style="padding:0;border-bottom:2px solid var(--line2)"></td></tr>' : ''}`).join('')}</tbody></table></div></section>`).join('')}</div><p class="note">1–6위 플레이오프 직행 · 7–10위 플레이인 · 동률: 승률 → 상대전적 → 컨퍼런스 승수 → 득실차 → 추첨(시드 고정).</p>`;
    } else if (S.seasonTab === 'schedule') {
      const mine = w.schedule.filter(s => s.home === w.userTid || s.away === w.userTid);
      const evs = G.Events.upcoming(w, 10);
      const evPanel = `<section class="panel"><header><h3>예정 이벤트</h3><span class="note">이벤트 큐(저장에 포함)</span></header>${evs.length ? `<table><tbody>${evs.map(e => `<tr><td>${G.Season.dateOf(w, e.day)}</td><td>${esc(e.text)}${e.stop ? ' <span class="note">진행 멈춤</span>' : ''}</td><td>${e.user ? `<button class="btn sm" data-a="ev-cancel" data-id="${e.id}">취소</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="note">남은 예정 이벤트가 없습니다.</p>'}${w.phase === 'regular' ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><input type="date" data-bind="evDate" data-lazy="1" value="${esc(S.evDate || '')}"><input type="text" maxlength="80" placeholder="알림 내용" data-bind="evText" data-lazy="1" value="${esc(S.evText || '')}"><button class="btn sm" data-a="ev-add">알림 예약</button></div><p class="note">예약한 날짜에 진행이 멈추고 수신함에 알림이 옵니다.</p>` : ''}</section>`;
      body = evPanel + `<section class="panel"><header><h3>${seasonLabel(w.season)} 우리 팀 일정 (${mine.length}경기)</h3><span class="note">트레이드 마감 ${G.Season.dateOf(w, w.calendar.tradeDeadline)}</span></header><div class="tw" style="max-height:640px"><table><tbody>${mine.map(s => s.played ? UI.gameRow(s) : `<tr><td>${G.Season.dateOf(w, s.day)}</td><td>${s.home === w.userTid ? 'vs' : '@'} ${UI.abbr(s.home === w.userTid ? s.away : s.home)}</td><td class="muted">예정</td><td></td></tr>`).join('')}</tbody></table></div></section>`;
    } else if (S.seasonTab === 'leaders') {
      const ls = G.History.seasonLines(w, w.season).filter(x => x.s.gp >= Math.max(5, Math.floor(w.schedule.filter(s => s.played).length / 30 * 0.4)));
      const cat = (k, label, f = 1) => `<section class="panel"><header><h3>${label}</h3></header><div class="tw"><table><tbody>${ls.slice().sort((a, b) => b.pg[k] - a.pg[k]).slice(0, 10).map((x, i) => `<tr><td class="n">${i + 1}</td><td class="name">${UI.pname(x.p)}</td><td>${UI.abbr(x.s.tid)}</td><td class="n">${f === 100 ? (x.pg[k] * 100).toFixed(1) : x.pg[k].toFixed(1)}</td></tr>`).join('') || '<tr><td class="note">기록 없음</td></tr>'}</tbody></table></div></section>`;
      body = `<div class="grid">${cat('pts', '득점')}${cat('reb', '리바운드')}${cat('ast', '어시스트')}${cat('stl', '스틸')}${cat('blk', '블록')}${cat('ts', 'TS%', 100)}</div>`;
    } else if (S.seasonTab === 'playoffs') {
      const po = w.playoffs;
      if (!po || !po.rounds.length) body = '<p class="note">플레이오프가 아직 시작되지 않았습니다.</p>';
      else body = `<div class="bracket">${po.rounds.map((r, i) => `<div><h3>${['1라운드', '컨퍼런스 준결승', '컨퍼런스 결승', '파이널'][i]}</h3>${r.map(s => `<div class="series"><div class="${s.winner === s.hi ? 'w' : s.winner ? 'l' : ''}">(${s.hiSeed}) ${UI.abbr(s.hi)} ${s.w[0]}</div><div class="${s.winner === s.lo ? 'w' : s.winner ? 'l' : ''}">(${s.loSeed}) ${UI.abbr(s.lo)} ${s.w[1]}</div></div>`).join('')}</div>`).join('')}</div>${po.champion ? `<p>🏆 챔피언: <b>${esc(UI.tname(po.champion))}</b></p>` : ''}${seriesPanel(w)}`;
    } else if (S.seasonTab === 'advanced') {
      const pct = v => (v * 100).toFixed(1), f1 = v => v == null ? '—' : v.toFixed(1);
      const tr = G.AdvStats.teamRows(w).sort((a, b) => (b.net || 0) - (a.net || 0));
      const pr = G.AdvStats.playerRows(w).sort((a, b) => b.gmsc36 * Math.min(1, b.mpg / 20) - a.gmsc36 * Math.min(1, a.mpg / 20));
      const mineOnly = S.advMine; const prs = (mineOnly ? pr.filter(x => x.tid === w.userTid) : pr).slice(0, 60);
      body = tr.length ? `<section class="panel"><header><h3>팀 고급 지표</h3><span class="note">100포제션당 득실 · 4요소 · 바이얼레이션(경기당)</span></header><div class="tw"><table><thead><tr><th>구단</th><th class="n">G</th><th class="n">페이스</th><th class="n">ORtg</th><th class="n">DRtg</th><th class="n">Net</th><th class="n">eFG%</th><th class="n">TOV%</th><th class="n">ORB%</th><th class="n">FT/FGA</th><th class="n">3PAr</th><th class="n">24초</th><th class="n">트래블</th><th class="n">공격자 파울</th><th class="n">수비 3초</th><th class="n">골텐딩</th></tr></thead><tbody>${tr.map(r => `<tr class="${r.tid === w.userTid ? 'me' : ''}"><td>${UI.abbr(r.tid)}</td><td class="n">${r.gp}</td><td class="n">${f1(r.pace)}</td><td class="n">${f1(r.ortg)}</td><td class="n">${f1(r.drtg)}</td><td class="n">${r.net == null ? '—' : (r.net > 0 ? '+' : '') + r.net.toFixed(1)}</td><td class="n">${pct(r.efg)}</td><td class="n">${pct(r.tovp)}</td><td class="n">${pct(r.orbp)}</td><td class="n">${r.ftr.toFixed(3)}</td><td class="n">${pct(r.tpar)}</td>${['shotClock', 'travel', 'offFoul', 'def3', 'goaltend'].map(k => `<td class="n">${((r.viol[k] || 0) / r.gp).toFixed(2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
        <section class="panel"><header><h3>선수 고급 지표</h3><label class="f"><input type="checkbox" data-bind="advMine" ${mineOnly ? 'checked' : ''}> 우리 팀만</label><span class="note">출전 100분 이상 · GmSc/36 순(출전시간 보정)</span></header><div class="tw" style="max-height:620px"><table><thead><tr><th>선수</th><th>팀</th><th class="n">G</th><th class="n">MPG</th><th class="n">TS%</th><th class="n">eFG%</th><th class="n">USG%</th><th class="n">AST%</th><th class="n">TRB%</th><th class="n">STL%</th><th class="n">BLK%</th><th class="n">TOV%</th><th class="n">GmSc/36</th><th class="n">+/-/100</th></tr></thead><tbody>${prs.map(x => `<tr class="${x.tid === w.userTid ? 'me' : ''}"><td class="name">${UI.pname(x.p)}</td><td>${UI.abbr(x.tid)}</td><td class="n">${x.gp}</td><td class="n">${x.mpg.toFixed(1)}</td><td class="n">${pct(x.ts)}</td><td class="n">${pct(x.efg)}</td><td class="n">${x.usg.toFixed(1)}</td><td class="n">${x.astp.toFixed(1)}</td><td class="n">${x.trbp.toFixed(1)}</td><td class="n">${x.stlp.toFixed(1)}</td><td class="n">${x.blkp.toFixed(1)}</td><td class="n">${x.tovp.toFixed(1)}</td><td class="n">${x.gmsc36.toFixed(1)}</td><td class="n">${x.pm100 > 0 ? '+' : ''}${x.pm100.toFixed(1)}</td></tr>`).join('')}</tbody></table></div><p class="note">상대 리바운드·포제션은 리그 평균으로 근사합니다(박스스코어에 상대 기록이 없음). 트레이드된 선수는 마지막 팀 기준.</p></section>` : '<p class="note">시즌 경기가 진행되면 집계됩니다.</p>';
    } else if (S.seasonTab === 'realism') {
      const hist = (w.history.realism || []).slice().reverse();
      const live = w.phase === 'regular' || w.phase === 'playin' || w.phase === 'playoffs' ? G.History.realismReport(w) : null;
      const opts = (live ? [{ key: 'live', label: `${seasonLabel(w.season)} (진행 중)`, rep: live }] : []).concat(hist.map(h => ({ key: String(h.season), label: seasonLabel(h.season), rep: h })));
      const sel = opts.find(o => o.key === S.realSeason) || opts[0];
      if (!sel) body = '<p class="note">시즌을 진행하면 실제 기록 대비 리포트가 생성됩니다.</p>';
      else {
        const rp = sel.rep.rows ? sel.rep : { ...sel.rep, rows: [] }; // seasons older than 5 keep only the summary (save size)
        const fmtR = v => v == null ? '—' : v.toFixed(3);
        const row = x => `<tr class="${x.tid === w.userTid ? 'me' : ''}"><td class="name">${w.players[x.pid] ? UI.pname(w.players[x.pid]) : esc(x.name)}</td><td>${UI.abbr(x.tid)}</td><td class="n">${x.gp}</td>${['pts', 'reb', 'ast', 'min'].map(k => { const d = x.real[k] == null ? null : x.sim[k] - x.real[k]; return `<td class="n">${x.sim[k]}</td><td class="n muted">${x.real[k] == null ? '—' : x.real[k]}</td><td class="n ${d == null ? '' : Math.abs(d) >= (k === 'min' ? 8 : 5) ? 'err' : ''}">${d == null ? '' : (d > 0 ? '+' : '') + d.toFixed(1)}</td>`; }).join('')}</tr>`;
        const head = `<thead><tr><th>선수</th><th>팀</th><th class="n">G</th>${['득점', '리바운드', '어시스트', '출전'].map(l => `<th class="n">${l} 시뮬</th><th class="n">실제</th><th class="n">차이</th>`).join('')}</tr></thead>`;
        const mine = rp.rows.filter(x => x.tid === w.userTid);
        const gaps = rp.rows.slice().sort((a, b) => Math.abs(b.sim.pts - b.real.pts) - Math.abs(a.sim.pts - a.real.pts)).slice(0, 20);
        body = `<div class="row"><label class="f">시즌<select id="realSel" data-bind="realSeason">${opts.map(o => `<option value="${o.key}" ${o === sel ? 'selected' : ''}>${o.label}</option>`).join('')}</select></label><span class="note">기준: 능력치 산정에 쓴 실제 3시즌 가중 기록(Basketball-Reference). 게임 연차가 지날수록 성장·노쇠·이적으로 차이가 커지는 것이 정상입니다 (기준 대비 ${rp.yearsFromBase}년 경과).</span></div>
          <div class="kpis"><div class="kpi"><div class="k">비교 선수</div><div class="v">${rp.n}</div></div>${['pts', 'reb', 'ast', 'min'].map(k => `<div class="kpi"><div class="k">${{ pts: '득점', reb: '리바운드', ast: '어시스트', min: '출전시간' }[k]} 상관 r</div><div class="v">${fmtR(rp.r[k])}</div><div class="s">평균 절대 오차 ${rp.mae[k] == null ? '—' : rp.mae[k]}</div></div>`).join('')}</div>
          <section class="panel"><header><h3>우리 팀</h3></header>${mine.length ? `<div class="tw"><table>${head}<tbody>${mine.map(row).join('')}</tbody></table></div>` : '<p class="note">실제 기록이 있는 우리 팀 선수가 없습니다.</p>'}</section>
          <section class="panel"><header><h3>득점 차이가 큰 선수</h3><span class="note">대부분 역할·출전시간 변화에서 발생</span></header><div class="tw"><table>${head}<tbody>${gaps.map(row).join('')}</tbody></table></div></section>`;
      }
    } else {
      const tot = G.Season.teamTotals(w, w.userTid);
      const gs = Object.values(w.games).filter(g => !g.playoffs && g.gid.startsWith('G' + w.season));
      const ppg = gs.length ? gs.reduce((s, g) => s + g.hs + g.as, 0) / (2 * gs.length) : 0;
      body = `<section class="panel"><header><h3>리그 지표 (경기 로그 집계)</h3></header><div class="kpis"><div class="kpi"><div class="k">경기</div><div class="v">${gs.length}</div></div><div class="kpi"><div class="k">평균 득점</div><div class="v">${ppg.toFixed(1)}</div></div><div class="kpi"><div class="k">우리 팀 FG%</div><div class="v">${tot.fga ? (tot.fgm / tot.fga * 100).toFixed(1) : '—'}</div></div><div class="kpi"><div class="k">우리 팀 3PA/G</div><div class="v">${tot.gp ? (tot.tpa / tot.gp).toFixed(1) : '—'}</div></div><div class="kpi"><div class="k">기록 검증 오류</div><div class="v ${(w.validation || []).length ? 'err' : 'ok'}">${(w.validation || []).length}</div></div></div></section>`;
    }
    return `${UI.head('경기·시즌', `${seasonLabel(w.season)} · ${G.Game.PHASE_KO[w.phase]} · 모든 경기는 동일한 포제션 엔진으로 시뮬레이션됩니다.`)}${tabs('seasonTab', [['standings', '순위'], ['schedule', '일정·결과'], ['leaders', '부문 리더'], ['playoffs', '플레이오프'], ['advanced', '고급 통계'], ['realism', '실제 대비'], ['metrics', '지표']])}${body}`;
  };

  // ---------------- Player DB
  V.players = w => {
    const f = S.db;
    let list = Object.values(w.players).filter(p => {
      if (f.status === 'active' && p.status !== 'active') return false;
      if (f.status === 'fa' && p.status !== 'fa') return false;
      if (f.status === 'prospect' && p.status !== 'prospect') return false;
      if (f.status === 'retired' && p.status !== 'retired') return false;
      if (f.status === 'overseas' && p.status !== 'overseas') return false;
      if (f.team && p.tid !== f.team) return false;
      if (f.pos && !p.pos.includes(f.pos)) return false;
      if (f.q && !p.name.toLowerCase().includes(f.q.toLowerCase())) return false;
      return true;
    });
    const key = p => { switch (f.sort) { case 'ovr': return G.Scouting.obsOvr(w, w.userTid, p); case 'age': return p.age; case 'sal': return p.contract && !p.contract.expired ? CBA.salaryIn(p.contract, w.season) : 0; case 'pts': { const s = p.stats.filter(x => x.season === w.season && !x.playoffs); const g = s.reduce((a, x) => a + x.gp, 0); return g ? s.reduce((a, x) => a + x.pts, 0) / g : 0; } case 'name': return p.name; } return 0; };
    list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * f.dir; });
    const total = list.length; const per = 50; const pages = Math.max(1, Math.ceil(total / per));
    const page = Math.min(f.page, pages - 1);
    list = list.slice(page * per, page * per + per);
    const th = (k, l, n) => `<th class="sort ${n ? 'n' : ''}" data-a="db-sort" data-k="${k}">${l}${f.sort === k ? (f.dir < 0 ? ' ▼' : ' ▲') : ''}</th>`;
    return `${UI.head('선수 데이터베이스', `${total}명 · 관측 수치는 우리 스카우팅 기준`)}
      <div class="row"><input type="search" id="dbq" placeholder="이름 검색" data-bind="db.q" data-live="1" value="${esc(f.q)}">
        <select id="dbs" data-bind="db.status">${[['active', '현역'], ['fa', 'FA'], ['prospect', '드래프트 유망주'], ['overseas', '해외/G리그'], ['retired', '은퇴'], ['all', '전체']].map(([v, l]) => `<option value="${v}" ${f.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="dbt" data-bind="db.team"><option value="">전 구단</option>${Object.values(w.teams).map(t => `<option value="${t.tid}" ${f.team === t.tid ? 'selected' : ''}>${t.abbr}</option>`).join('')}</select>
        <select id="dbp" data-bind="db.pos"><option value="">전 포지션</option>${['PG', 'SG', 'SF', 'PF', 'C'].map(p => `<option ${f.pos === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <span class="spacer"></span><button class="btn sm" data-a="db-page" data-d="-1" ${page <= 0 ? 'disabled' : ''}>이전</button><span class="note">${page + 1}/${pages}</span><button class="btn sm" data-a="db-page" data-d="1" ${page >= pages - 1 ? 'disabled' : ''}>다음</button></div>
      <div class="tw"><table><thead><tr>${th('name', '이름')}<th>구단</th><th>포지션</th>${th('age', '나이', 1)}${th('ovr', '관측 OVR')}<th>잠재력</th><th>아키타입</th>${th('pts', 'PTS', 1)}${th('sal', '연봉', 1)}<th>계약</th><th></th></tr></thead><tbody>${list.map(p => { const s = p.stats.filter(x => x.season === w.season && !x.playoffs); const g = s.reduce((a, x) => a + x.gp, 0); return `<tr class="${p.tid === w.userTid ? 'me' : ''}"><td class="name">${UI.pname(p)} ${UI.injChip(p)}</td><td>${p.tid ? UI.abbr(p.tid) : UI.statusKo(p.status)}</td><td>${esc(p.pos)}</td><td class="n">${p.age}</td><td>${UI.ovrCell(p)}</td><td>${UI.potCell(p)}</td><td>${esc(G.Players.archetype(p.attrs, p.pos))}</td><td class="n">${g ? (s.reduce((a, x) => a + x.pts, 0) / g).toFixed(1) : ''}</td><td class="n">${p.contract && !p.contract.expired ? fmtM(CBA.salaryIn(p.contract, w.season)) : ''}</td><td>${p.contract && !p.contract.expired ? UI.contractShort(p) : ''}</td><td><button class="btn sm" data-a="cmp-add" data-id="${p.id}">비교</button></td></tr>`; }).join('')}</tbody></table></div>`;
  };
  UI.on('db-sort', d => { if (S.db.sort === d.k) S.db.dir *= -1; else { S.db.sort = d.k; S.db.dir = d.k === 'name' ? 1 : -1; } UI.render(); });
  UI.on('db-page', d => { S.db.page = Math.max(0, S.db.page + Number(d.d)); UI.render(); window.scrollTo(0, 0); });

  // ---------------- Compare
  V.compare = w => {
    const ps = S.compare.map(id => w.players[id]).filter(p => p && p.attrs);
    if (!ps.length) return `${UI.head('선수 비교', '선수 카드나 데이터베이스에서 "비교"를 눌러 최대 4명을 추가하세요.')}`;
    const obs = ps.map(p => G.Scouting.obsAttrs(w, w.userTid, p));
    const rows = G.Players.ATTRS.map(k => { const vals = ps.map((p, i) => w.settings.debugTruth ? p.attrs[k] : obs[i][k].v); const mx = Math.max(...vals); return `<tr><td>${G.Players.ATTR_KO[k]}</td>${vals.map(v => `<td class="n ${v === mx && ps.length > 1 ? 'ok' : ''}">${v}</td>`).join('')}</tr>`; }).join('');
    return `${UI.head('선수 비교', '우리 스카우팅이 관측한 능력치 비교 — 표본이 적은 선수는 오차가 큽니다.')}
      <div class="tw"><table><thead><tr><th></th>${ps.map(p => `<th class="n">${UI.pname(p)} <button class="btn sm" data-a="cmp-rm" data-id="${p.id}">×</button></th>`).join('')}</tr></thead><tbody>
      <tr><td>구단·나이</td>${ps.map(p => `<td class="n">${p.tid ? UI.abbr(p.tid) : UI.statusKo(p.status)} · ${p.age}</td>`).join('')}</tr>
      <tr><td>관측 OVR (신뢰도)</td>${ps.map(p => { const r = UI.obs(p); return `<td class="n">${r.ovr} (${r.confidence})</td>`; }).join('')}</tr>
      <tr><td>잠재력 추정</td>${ps.map(p => `<td class="n">${UI.potCell(p)}</td>`).join('')}</tr>
      <tr><td>연봉</td>${ps.map(p => `<td class="n">${p.contract && !p.contract.expired ? fmtM(CBA.salaryIn(p.contract, w.season)) : '—'}</td>`).join('')}</tr>
      <tr><td>우리 기준 가치</td>${ps.map(p => `<td class="n">${G.Value.playerValue(w, w.userTid, p).toFixed(2)}</td>`).join('')}</tr>
      ${rows}</tbody></table></div>`;
  };
  UI.on('cmp-rm', d => { S.compare = S.compare.filter(x => x !== d.id); UI.render(); });

  // ---------------- Share: league summary as text (clipboard) or a PNG card (canvas)
  function shareData(w) {
    const t = w.teams[w.userTid], R = G.Owner.reputation(w), h = w.history;
    const champs = (h.champions || []).slice(-10).reverse().map(c => `${seasonLabel(c.season)} ${G.League.nameAt(w, c.champion, c.season)}`);
    const titles = {}; for (const c of h.champions || []) titles[c.champion] = (titles[c.champion] || 0) + 1;
    const topT = Object.entries(titles).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tid, n]) => `${UI.abbr(tid)} ${n}회`);
    const ev = (w.league && w.league.franchiseLog || []).filter(x => /expansion|relocation|contraction/.test(x.kind)).slice(-4).map(x => `${seasonLabel(x.season)} ${x.text}`);
    const cards = (w.gm.reportCards || []).slice(-5).map(c => `${seasonLabel(c.season)} ${c.overall}`);
    return { t, R, champs, topT, ev, cards, seasons: (h.seasons || []).length };
  }
  function shareText(w) {
    const d = shareData(w), g = w.gm;
    return [`🏀 NBA GM · ${w.mode === 'real' ? '실제 데이터' : '가상 리그'} · 시드 ${w.seed}`, `${seasonLabel(w.season)} 현재 · 완료 ${d.seasons}시즌 · ${Object.keys(w.teams).length}개 구단`, '',
      `GM ${g.name} — ${d.t.name} · 통산 ${g.record.w}-${g.record.l} · 우승 ${g.record.titles} · 평판 ${d.R.value}(${d.R.label})`,
      d.cards.length ? `성적표: ${d.cards.join(' · ')}` : '', w.scenario ? `시나리오: ${w.scenario.title} — ${{ active: '진행 중', won: '성공', lost: '실패' }[w.scenario.status]}` : '', '',
      d.champs.length ? `최근 우승: ${d.champs.join(' / ')}` : '아직 우승 기록 없음', d.topT.length ? `최다 우승: ${d.topT.join(', ')}` : '', d.ev.length ? `리그 변화: ${d.ev.join(' / ')}` : ''].filter(x => x !== '').join('\n');
  }
  function sharePng(w) {
    const d = shareData(w), c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    const x = c.getContext('2d'), cs = getComputedStyle(document.body), col = v => cs.getPropertyValue(v).trim() || null;
    const bg = col('--bg') || '#111', fg = col('--fg') || '#eee', mu = col('--muted') || '#aaa', ac = col('--accent') || '#e8a33d', pn = col('--panel') || '#1a1d22';
    x.fillStyle = bg; x.fillRect(0, 0, 1080, 1350); x.fillStyle = pn; x.fillRect(48, 48, 984, 1254);
    const font = (w8, sz) => `${w8} ${sz}px ${cs.getPropertyValue('--font-body') || 'sans-serif'}`;
    let y = 130; const line = (txt, sz = 30, c2 = fg, w8 = 400, gap = 1.6) => { x.font = font(w8, sz); x.fillStyle = c2; x.fillText(txt, 96, y, 888); y += sz * gap; };
    line('FRANCHISE ARCHITECT', 26, ac, 700); y += 40; line(`${d.t.name}`, 64, fg, 700, 1.3); line(`GM ${w.gm.name} · ${seasonLabel(w.season)} · 완료 ${d.seasons}시즌`, 30, mu);
    y += 20; line(`통산 ${w.gm.record.w}-${w.gm.record.l}  ·  우승 ${w.gm.record.titles}  ·  평판 ${d.R.value}`, 38, fg, 600);
    if (d.cards.length) line(`성적표  ${d.cards.join('   ')}`, 28, mu);
    if (w.scenario) line(`시나리오  ${w.scenario.title} — ${{ active: '진행 중', won: '성공', lost: '실패' }[w.scenario.status]}`, 28, mu);
    y += 30; line('최근 우승', 30, ac, 700); for (const s2 of d.champs.slice(0, 8)) line(s2, 28, fg, 400, 1.45);
    if (d.topT.length) { y += 16; line(`최다 우승  ${d.topT.join('  ·  ')}`, 28, mu); }
    if (d.ev.length) { y += 16; line('리그 변화', 30, ac, 700); for (const e of d.ev) line(e.length > 52 ? e.slice(0, 51) + '…' : e, 24, mu, 400, 1.45); }
    x.font = font(400, 22); x.fillStyle = mu; x.fillText(`시드 ${w.seed} · ${w.mode === 'real' ? '실제 데이터 모드' : '가상 리그'} · 시뮬레이션 기록`, 96, 1262);
    return c.toDataURL('image/png');
  }
  UI.on('share-text', async () => {
    const txt = shareText(W());
    try { await navigator.clipboard.writeText(txt); UI.toast('요약을 클립보드에 복사했습니다.'); }
    catch (e) { S.modal = () => `<div class="mh"><div><h2>리그 요약</h2></div><span class="spacer"></span><button class="btn" data-a="close-modal">닫기</button></div><p class="note">클립보드 접근이 막혀 있습니다. 아래 내용을 직접 복사하세요.</p><textarea readonly style="width:100%;min-height:260px">${esc(txt)}</textarea>`; UI.render(); }
  });
  UI.on('share-png', () => {
    const url = sharePng(W()); S.pngUrl = url;
    S.modal = () => `<div class="mh"><div><h2>요약 카드</h2></div><span class="spacer"></span><button class="btn pri" data-a="png-save">PNG 저장</button><button class="btn" data-a="close-modal">닫기</button></div><img src="${url}" alt="리그 요약 카드" style="max-width:100%;height:auto;border-radius:8px"><p class="note">저장이 안 되면 이미지를 길게 눌러(또는 우클릭) 저장하세요.</p>`;
    UI.render();
  });
  UI.on('png-save', () => { const url = S.pngUrl; if (!url) return; const b = atob(url.split(',')[1]), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); const blob = new Blob([u8], { type: 'image/png' }); UI.saveFile(`nba-gm-${W().season}.png`, blob); });
  UI.shareText = shareText;

  // ---------------- Records archive: all-time leaders, single-season bests, franchise season-by-season, folded ledger
  function recordsView(w) {
    const car = [], one = [];
    for (const p of Object.values(w.players)) {
      const ls = (p.stats || []).filter(x => !x.playoffs); if (!ls.length) continue;
      const c = { p, gp: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0 };
      const bySeason = {};
      for (const x of ls) { c.gp += x.gp; c.pts += x.pts; c.reb += (x.orb || 0) + (x.drb || 0); c.ast += x.ast; c.stl += x.stl || 0; c.blk += x.blk || 0; const b = bySeason[x.season] || (bySeason[x.season] = { gp: 0, pts: 0, reb: 0, ast: 0, tid: x.tid }); b.gp += x.gp; b.pts += x.pts; b.reb += (x.orb || 0) + (x.drb || 0); b.ast += x.ast; b.tid = x.tid; }
      car.push(c);
      for (const [season, b] of Object.entries(bySeason)) if (b.gp >= 50) one.push({ p, season: +season, tid: b.tid, gp: b.gp, ppg: b.pts / b.gp, rpg: b.reb / b.gp, apg: b.ast / b.gp });
    }
    const top = (arr, k, n = 10) => arr.slice().sort((a, b) => b[k] - a[k]).slice(0, n);
    const nm = p => p && w.players[p.id] ? UI.pname(p) : esc(p.name);
    const lead = (title, arr, k, fmt) => `<section class="panel"><header><h3>${title}</h3></header><div class="tw"><table><tbody>${arr.map((x, i) => `<tr><td class="n">${i + 1}</td><td class="name">${nm(x.p)}${x.season ? ` <span class="note">${seasonLabel(x.season)} ${esc(UI.abbr(x.tid, x.season))}</span>` : ''}</td><td class="n">${fmt(x[k])}</td></tr>`).join('') || '<tr><td class="note">기록 없음</td></tr>'}</tbody></table></div></section>`;
    const n0 = v => Math.round(v).toLocaleString(), f1 = v => v.toFixed(1);
    // franchise season-by-season (standings archived each season)
    const tid = S.recTeam && (w.teams[S.recTeam] || (w.defunctTeams || {})[S.recTeam]) ? S.recTeam : w.userTid;
    const champs = Object.fromEntries((w.history.champions || []).map(c => [c.season, c]));
    const rows = (w.history.seasons || []).map(sm => { const r = (sm.standings || []).find(x => x.tid === tid); return r ? { season: sm.season, w: r.w, l: r.l, champ: champs[sm.season] && champs[sm.season].champion === tid, runner: champs[sm.season] && champs[sm.season].runnerUp === tid } : null; }).filter(Boolean);
    const maxW = Math.max(60, ...rows.map(r => r.w));
    const teamOpts = Object.values(w.teams).concat(Object.values(w.defunctTeams || {})).sort((a, b) => a.name.localeCompare(b.name));
    const fr = `<section class="panel"><header><h3>구단별 시즌 성적</h3><select data-a-change="rec-team" aria-label="구단">${teamOpts.map(t => `<option value="${t.tid}" ${t.tid === tid ? 'selected' : ''}>${esc(t.name)}${w.teams[t.tid] ? '' : '†'}</option>`).join('')}</select></header>
      ${rows.length ? `<div class="hbars">${rows.slice().reverse().map(r => `<div class="hb" title="${seasonLabel(r.season)} ${r.w}-${r.l}${r.champ ? ' · 우승' : r.runner ? ' · 준우승' : ''}"><span class="hb-l">${seasonLabel(r.season)}</span><span class="hb-t"><span class="hb-f" style="width:${(r.w / maxW * 100).toFixed(1)}%"></span></span><span class="hb-v n">${r.w}-${r.l}${r.champ ? ' 🏆' : r.runner ? ' ·준' : ''}</span></div>`).join('')}</div>
      <p class="note">통산 ${rows.reduce((a, r) => a + r.w, 0)}승 ${rows.reduce((a, r) => a + r.l, 0)}패 · 우승 ${rows.filter(r => r.champ).length}회 · 시즌명은 당시 기준입니다(${esc(G.League.nameAt(w, tid, rows[0].season))} → ${esc(G.League.nameAt(w, tid, rows[rows.length - 1].season))}).</p>` : '<p class="note">완료된 시즌이 없습니다.</p>'}</section>`;
    // franchise all-time leaders (regular season with this club)
    const fl = [];
    for (const p of Object.values(w.players)) { const ls = (p.stats || []).filter(x => !x.playoffs && x.tid === tid); if (!ls.length) continue; const c = { p, gp: 0, pts: 0, reb: 0, ast: 0, seasons: new Set() }; for (const x of ls) { c.gp += x.gp; c.pts += x.pts; c.reb += (x.orb || 0) + (x.drb || 0); c.ast += x.ast; c.seasons.add(x.season); } fl.push(c); }
    const flHtml = `<section class="panel"><header><h3>${esc(G.League.nameAt(w, tid, w.season))} 역대 기록</h3></header><div class="tw"><table><thead><tr><th>#</th><th>선수</th><th class="n">시즌</th><th class="n">경기</th><th class="n">득점</th><th class="n">리바운드</th><th class="n">어시스트</th></tr></thead><tbody>${top(fl, 'pts', 8).map((c, i) => `<tr><td class="n">${i + 1}</td><td class="name">${nm(c.p)}</td><td class="n">${c.seasons.size}</td><td class="n">${c.gp}</td><td class="n">${n0(c.pts)}</td><td class="n">${n0(c.reb)}</td><td class="n">${n0(c.ast)}</td></tr>`).join('') || '<tr><td class="note">기록 없음</td></tr>'}</tbody></table></div><p class="note">이 구단 소속으로 뛴 정규시즌 기록(게임 내) 기준, 득점순.</p></section>`;
    // our GM tenure
    const jobs = (w.gm.jobs || []).map(j => { const ev = (w.gm.evals || []).filter(e => e.tid === j.tid && e.season >= j.from && (!j.to || e.season <= j.to)); const trades = (w.ledger || []).filter(e => e.kind === 'trade' && (e.teams || []).includes(j.tid) && e.season >= j.from && (!j.to || e.season <= j.to)).length; return { j, ev, trades }; });
    const tenure = `<section class="panel"><header><h3>우리 GM 시절</h3></header><div class="tw"><table><thead><tr><th>구단</th><th>기간</th><th class="n">시즌</th><th class="n">전적</th><th class="n">PO</th><th class="n">우승</th><th class="n">트레이드</th></tr></thead><tbody>${jobs.map(({ j, ev, trades }) => `<tr><td>${esc(UI.tname(j.tid))}</td><td>${seasonLabel(j.from)}~${j.to ? seasonLabel(j.to) : '현재'}${j.reason ? ` <span class="chip bad">${esc(j.reason)}</span>` : ''}</td><td class="n">${ev.length}</td><td class="n">${ev.reduce((a, e) => a + e.w, 0)}-${ev.reduce((a, e) => a + e.l, 0)}</td><td class="n">${ev.filter(e => e.madePO).length}</td><td class="n">${ev.filter(e => e.champion).length}</td><td class="n">${trades}</td></tr>`).join('')}</tbody></table></div></section>`;
    const la = w.ledgerArchive || {}, seasons = Object.keys(la).sort();
    const kinds = [...new Set(seasons.flatMap(x => Object.keys(la[x])))];
    const arch = seasons.length ? `<section class="panel"><header><h3>정리된 옛 원장(요약)</h3><span class="note">5시즌보다 오래된 일상 기록은 종류별 개수로 보관됩니다</span></header><div class="tw"><table><thead><tr><th>시즌</th>${kinds.map(k => `<th class="n">${esc(k)}</th>`).join('')}</tr></thead><tbody>${seasons.map(x => `<tr><td>${seasonLabel(+x)}</td>${kinds.map(k => `<td class="n">${la[x][k] || ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : '';
    return `<div class="grid three">${lead('통산 득점', top(car, 'pts'), 'pts', n0)}${lead('통산 리바운드', top(car, 'reb'), 'reb', n0)}${lead('통산 어시스트', top(car, 'ast'), 'ast', n0)}${lead('통산 출전 경기', top(car, 'gp'), 'gp', n0)}${lead('통산 스틸', top(car, 'stl'), 'stl', n0)}${lead('통산 블록', top(car, 'blk'), 'blk', n0)}</div>
      <div class="grid three">${lead('단일 시즌 득점(경기당, 50경기+)', top(one, 'ppg'), 'ppg', f1)}${lead('단일 시즌 리바운드', top(one, 'rpg'), 'rpg', f1)}${lead('단일 시즌 어시스트', top(one, 'apg'), 'apg', f1)}</div>
      <div class="grid two">${fr}${flHtml}</div>${tenure}${arch}<p class="note">통산 기록은 정규시즌 기록입니다(실제 리그는 2003-04 이후 실제 기록 포함, 가상 리그는 생성된 과거 기록 포함). 기록이 정리된 은퇴 선수(82경기 미만·수상 없음)는 집계에서 빠집니다.</p>`;
  }
  UI.on('rec-team', (d, el) => { S.recTeam = el.value; UI.render(); });

  // ---------------- League history (timeline, titles, dynasties, franchise lineage)
  function leagueEvents(w) {
    const lg = G.League.ensure(w), h = w.history, ev = [];
    for (const c of h.champions) ev.push({ s: c.season, k: 'champ', t: `${G.League.nameAt(w, c.champion, c.season)} 우승 (${c.result || ''}${c.fmvp ? ', FMVP ' + c.fmvp : ''})` });
    for (const r of lg.rulesLog || []) ev.push({ s: r.season, k: 'rule', t: `규정 발효: ${r.title}${r.verdict ? ` → 평가 "${r.verdict}"` : ''}` });
    for (const c of (lg.cbaHistory || []).concat([lg.cba])) if (c.status !== 'real') ev.push({ s: c.start, k: 'cba', t: `${c.name} 발효 (~${seasonLabel(c.end)})` });
    for (const x of lg.lockouts || []) ev.push({ s: x.season, k: 'lockout', t: x.games >= 82 ? '오프시즌 직장폐쇄 (경기 손실 없음)' : `직장폐쇄 — ${x.games}경기 단축 시즌` });
    for (const x of lg.franchiseLog || []) ev.push({ s: x.season, k: x.kind.startsWith('relocation') || x.kind === 'stay' ? 'move' : x.kind.startsWith('contraction') ? 'contract' : 'expansion', t: x.text });
    return ev.sort((a, b) => b.s - a.s);
  }
  const EV_LABEL = { champ: '우승', rule: '규정', cba: '노사', lockout: '직장폐쇄', expansion: '확장', move: '연고지', contract: '해체' };
  function leagueHistory(w) {
    const lg = G.League.ensure(w), h = w.history;
    const titles = {}; for (const c of h.champions) (titles[c.champion] = titles[c.champion] || []).push(c.season);
    const rowsT = Object.entries(titles).sort((a, b) => b[1].length - a[1].length || a[1][0] - b[1][0]);
    const max = rowsT.length ? rowsT[0][1].length : 1;
    const bars = rowsT.length ? `<div class="hbars" role="table" aria-label="구단별 우승 횟수">${rowsT.map(([tid, ss]) => `<div class="hb" role="row" title="${esc(G.League.nameAt(w, tid, ss[ss.length - 1]))}: ${ss.map(seasonLabel).join(', ')}"><span class="hb-l" role="cell">${esc(UI.abbr(tid))}</span><span class="hb-t"><span class="hb-f" style="width:${(ss.length / max * 100).toFixed(1)}%"></span></span><span class="hb-v n" role="cell">${ss.length}</span></div>`).join('')}</div>` : '<p class="note">아직 우승 기록이 없습니다.</p>';
    // dynasties: ≥3 titles within any 5-season window; streaks ≥2
    const champs = h.champions.map(c => c.champion), seasons = h.champions.map(c => c.season), dyn = [];
    for (const tid of Object.keys(titles)) { let best = null; for (let i = 0; i < champs.length; i++) { const win = champs.slice(i, i + 5).filter(c => c === tid).length; if (win >= 3 && (!best || win > best.n)) best = { n: win, from: seasons[i], to: seasons[Math.min(i + 4, seasons.length - 1)] }; } if (best) dyn.push({ tid, ...best }); }
    const streaks = []; for (let i = 0; i < champs.length;) { let j = i; while (j + 1 < champs.length && champs[j + 1] === champs[i]) j++; if (j > i) streaks.push({ tid: champs[i], n: j - i + 1, from: seasons[i], to: seasons[j] }); i = j + 1; }
    const lineage = Object.values(w.teams).filter(t => t.lineage && t.lineage.length || t.expansion).map(t => ({ t, alive: true })).concat(Object.values(w.defunctTeams || {}).map(t => ({ t, alive: false })));
    const ev = leagueEvents(w), f = S.levFilter || 'all';
    const evs = ev.filter(e => f === 'all' || e.k === f);
    const kpi = (k, v, sub) => `<div class="kpi"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
    const exH = lg.expansionHistory || [];
    return `<div class="kpis">${kpi('현재 구단 수', Object.keys(w.teams).length, `최대 ${G.League.MAX_TEAMS}개까지 확장 가능`)}${kpi('우승 구단 수', rowsT.length, `${h.champions.length}시즌`)}${kpi('확장', exH.length + '차', exH.map(e => e.teams.length + '팀').join('·') || '없음')}${kpi('연고지 이전', (lg.franchiseLog || []).filter(x => x.kind === 'relocation').length + '건')}${kpi('구단 해체', Object.keys(w.defunctTeams || {}).length + '건')}${kpi('직장폐쇄', (lg.lockouts || []).length + '회')}</div>
      <div class="grid two"><section class="panel"><header><h3>구단별 우승</h3></header>${bars}<p class="note">막대에 마우스를 올리면 우승 시즌이 보입니다. † 표시는 해체된 구단입니다.</p></section>
      <section class="panel"><header><h3>왕조와 연속 우승</h3></header>${dyn.length || streaks.length ? `<div class="tw"><table><thead><tr><th>구단</th><th>기록</th><th>기간</th></tr></thead><tbody>${dyn.map(d => `<tr><td>${esc(G.League.nameAt(w, d.tid, d.to))}</td><td>5년 내 ${d.n}회 우승</td><td>${seasonLabel(d.from)}~${seasonLabel(d.to)}</td></tr>`).join('')}${streaks.map(d => `<tr><td>${esc(G.League.nameAt(w, d.tid, d.to))}</td><td>${d.n}연패</td><td>${seasonLabel(d.from)}~${seasonLabel(d.to)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">아직 왕조나 연속 우승이 없습니다.</p>'}<p class="note">기준: 5시즌 안에 3회 이상 우승하면 왕조로 봅니다. 실제 NBA(1995-96~2024-25)는 최장 3연패였습니다.</p></section></div>
      <section class="panel"><header><h3>리그 연표</h3><div class="row"><select data-a-change="lev-filter" aria-label="사건 종류">${[['all', '전체']].concat(Object.entries(EV_LABEL)).map(([k, v]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></header>${evs.length ? `<div class="tw"><table><thead><tr><th>시즌</th><th>종류</th><th>내용</th></tr></thead><tbody>${evs.slice(0, 200).map(e => `<tr><td>${seasonLabel(e.s)}</td><td><span class="chip ${e.k === 'contract' || e.k === 'lockout' ? 'warn' : e.k === 'champ' ? 'good' : ''}">${EV_LABEL[e.k]}</span></td><td>${esc(e.t)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">해당 종류의 사건이 없습니다.</p>'}</section>
      <section class="panel"><header><h3>구단 계보</h3></header>${lineage.length ? `<div class="tw"><table><thead><tr><th>구단</th><th>계보</th><th>상태</th></tr></thead><tbody>${lineage.map(({ t, alive }) => `<tr><td>${esc(t.name)}${alive ? '' : '†'}</td><td>${(t.lineage || []).map(l => `${esc(l.city + ' ' + l.nick)} (~${seasonLabel(l.until)})`).concat(t.expansion ? [`${seasonLabel(t.expansion)} 창단`] : []).join(' → ') || '—'}</td><td>${alive ? (t.relocatedSeason ? `${seasonLabel(t.relocatedSeason)}부터 ${esc(t.city)}` : '운영 중') : `${seasonLabel(t.defunct)} 해체`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">확장·이전·해체 이력이 아직 없습니다.</p>'}</section>`;
  }
  UI.on('lev-filter', (d, el) => { S.levFilter = el ? el.value : d.v; UI.render(); });

  // ---------------- League world
  V.world = w => {
    const rows = Object.values(w.teams).map(t => ({ t, st: CBA.capStatus(w, t.tid), r: G.Value.teamRating(w, t.tid, w.userTid) })).sort((a, b) => b.r - a.r);
    const lg = G.League.ensure(w); const c = lg.cba; const P = c.params; const tr = lg.trend;
    const office = `<div class="grid two"><section class="panel"><header><h3>리그 트렌드·규정</h3></header><div class="kpis"><div class="kpi"><div class="k">3점 비중 목표(시대 흐름)</div><div class="v">${(tr.three * 100).toFixed(1)}%</div><div class="s">연 ±1%p 이내 이동, 36~50% 범위</div></div><div class="kpi"><div class="k">페이스 계수</div><div class="v">${tr.pace.toFixed(3)}</div></div><div class="kpi"><div class="k">공격 규정 보정</div><div class="v">${tr.off >= 0 ? '+' : ''}${(tr.off * 100).toFixed(1)}%p</div><div class="s">3점 라인 ${tr.threeLine >= 0 ? '+' : ''}${(tr.threeLine * 100).toFixed(1)}%p</div></div><div class="kpi"><div class="k">트레이드 마감</div><div class="v">${G.Season.dateOf(w, w.calendar.tradeDeadline).slice(5)}</div><div class="s">로터리: ${lg.lotteryOdds ? '평준화(하위 5팀)' : '2019 방식'}</div></div></div>${lg.rulesLog.length ? `<div class="tw"><table><tbody>${lg.rulesLog.slice().reverse().map(x => `<tr><td>${seasonLabel(x.season)} 발효</td><td>${esc(x.title)}</td><td class="n">찬성 ${x.votes}/${x.of || 30}</td><td>${x.verdict ? esc(x.verdict) : x.season > w.season ? '유예 중' : '평가 대기'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">가결된 규정 개편이 아직 없습니다.</p>'}${lg.proposals.filter(p => p.status === 'voting').map(p => `<div class="callout">투표 중: ${esc(p.title)} — ${esc(p.why)} <button class="btn sm" data-a="scene" data-id="${(w.scenes || []).find(s => s.proposal === p.id) ? w.scenes.find(s => s.proposal === p.id).id : ''}">투표하기</button></div>`).join('')}<p class="note">사무국은 시즌 종료 후 리그 지표(득점·3점 비중·탱킹)를 보고 안건을 올리고, ${Object.keys(w.teams).length}개 구단이 각자의 이익에 따라 투표합니다(2/3 가결, 다음 시즌 발효 — 3점 라인·로터리 같은 구조 개편은 1시즌 유예). 같은 계열 안건은 가결 후 3시즌·부결 후 2시즌 재상정 금지, 발효 2시즌 뒤 효과를 평가해 과잉·역효과면 철회안을 올립니다. 모두 시뮬레이션 속 가상 규정입니다.</p></section>
      <section class="panel"><header><h3>노사 단체협약</h3><span class="chip ${c.status === 'real' ? 'good' : 'warn'}">${c.status === 'real' ? '실제' : '가상'}</span></header><p><b>${esc(c.name)}</b> · ${seasonLabel(c.start)} ~ ${seasonLabel(c.end)} · 상호 옵트아웃: ${seasonLabel(c.optOut)} 종료 후</p><div class="tw"><table><tbody><tr><td>사치세선 / 캡</td><td class="n">${(P.taxRatio * 100).toFixed(1)}%</td></tr><tr><td>1차 / 2차 에이프런 / 캡</td><td class="n">${(P.apron1Ratio * 100).toFixed(1)}% / ${(P.apron2Ratio * 100).toFixed(1)}%</td></tr><tr><td>최대 연봉(0-6 / 7-9 / 10년+)</td><td class="n">${P.maxPct.map(x => Math.round(x * 100) + '%').join(' / ')}</td></tr><tr><td>캡 연 상승 상한</td><td class="n">${Math.round(P.smoothing * 100)}%</td></tr></tbody></table></div>${lg.cbaHistory.length ? `<p class="note">이전: ${lg.cbaHistory.map(h => `${esc(h.name)}(${seasonLabel(h.start)}~, ${seasonLabel(h.replaced)} 교체)`).join(' · ')}</p>` : ''}<p class="note">2023 CBA의 기간·옵트아웃(2028-29 종료 후)과 2025-26 비율은 실제 기준이며, 이후 협상 결과는 시뮬레이션입니다.</p></section></div>${talksPanel(w, lg)}`;
    return `${UI.head('리그 월드', `${Object.keys(w.teams).length - 1}개 구단은 각자의 평가·재정·구단주 성향으로 독립적으로 움직입니다. 전력 평가는 우리 스카우팅 관측 기준입니다.`)}
      <div class="tw"><table><thead><tr><th>구단</th><th class="n">전적</th><th>방향</th><th>판단 근거(공개 정보)</th><th class="n">전력(관측)</th><th class="n">페이롤</th><th>구간</th><th>감독</th><th>단장(성향)</th><th class="n">관계</th><th class="n">시장</th><th class="n">현금</th></tr></thead><tbody>${rows.map(({ t, st, r }) => `<tr class="${t.tid === w.userTid ? 'me' : ''}"><td>${t.abbr} <span class="note">${esc(t.nick)}</span></td><td class="n">${UI.record(t.tid)}</td><td>${UI.stratChip(t.strategy)}</td><td class="note">${esc(t.tid === w.userTid ? 'GM 결정' : t.strategyReason || '')}</td><td class="n">${r.toFixed(1)}</td><td class="n">${fmtM(st.payroll)}</td><td>${UI.levelKo(st.level)}${st.hardCap ? ' · 하드캡' : ''}</td><td>${w.coaches[t.coachId] ? esc(w.coaches[t.coachId].name) : '공석'}</td><td>${t.tid === w.userTid ? '우리 구단' : `${esc((G.GMNet.gm(w, t.tid) || {}).name || '—')} <span class="chip">${esc(G.GMNet.style(w, t.tid).label)}</span>`}</td><td class="n">${t.tid === w.userTid ? '' : relChip(G.GMNet.rel(w, t.tid))}</td><td class="n">${t.market}/5</td><td class="n">${fmtM(t.finances.cash)}</td></tr>`).join('')}</tbody></table></div>${gmNetwork(w)}${office}${officeExtra(w, lg)}`;
  };
  function talksPanel(w, lg) {
    const T = lg.talks; if (!T || T.status === 'none' || !T.issues) return '';
    const C = G.CBATalks, ST = { open: ['협상 중', 'warn'], tentative: ['잠정 합의·비준 대기', 'info'], agreed: ['비준 통과', 'good'], impasse: ['결렬 — 직장폐쇄', 'bad'] }[T.status] || [T.status, ''];
    const deal = T.deal || (T.final && null);
    return `<section class="panel"><header><h3>사무국 · 단체협약 협상 (${seasonLabel(T.season)})</h3><span class="chip ${ST[1]}">${ST[0]}</span></header>
      <p>${T.round}차까지 진행 · 쟁점 격차 ${C.gap(T).toFixed(1)}${T.status === 'open' ? ` · 격차 1.4 미만이면 잠정 합의 · 시즌 종료까지 미타결이면 직장폐쇄` : ''} · 우리 구단 입장: ${T.userStance ? esc(C.STANCE[T.userStance].label) : '미정(구단주 편지에 답장)'}${T.ratify && T.ratify.yes != null ? ` · 비준 ${T.ratify.yes}/${T.ratify.n}` : ''}</p>
      <div class="tw"><table><thead><tr><th>쟁점</th><th class="n">현행</th><th class="n">구단 측</th><th class="n">선수협</th>${deal ? '<th class="n">합의안</th>' : ''}</tr></thead><tbody>${Object.entries(C.ISSUES).map(([k, d]) => { const i = T.issues[k]; return `<tr><td>${esc(d.label)}</td><td class="n">${d.fmt(i.cur)}</td><td class="n">${d.fmt(i.owners)}</td><td class="n">${d.fmt(i.union)}</td>${deal ? `<td class="n">${d.fmt(deal[k])}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>
      <ul class="note">${T.log.slice().reverse().slice(0, 8).map(l => `<li>${G.Season.dateOf(w, l.day).slice(5)} · ${esc(l.text)}</li>`).join('')}</ul></section>`;
  }
  function relChip(v) { const r = Math.round(v * 10) / 10; return `<span class="chip ${r >= 1.5 ? 'good' : r <= -1.5 ? 'bad' : ''}">${UI.tone('rel', r)}</span>`; }
  function gmNetwork(w) {
    const rows = Object.keys(w.teams).filter(t => t !== w.userTid).map(t => ({ t, g: G.GMNet.gm(w, t), st: G.GMNet.style(w, t), rel: G.GMNet.rel(w, t) })).filter(x => x.g);
    const best = rows.slice().sort((a, b) => b.rel - a.rel).slice(0, 5), worst = rows.slice().sort((a, b) => a.rel - b.rel).slice(0, 5).filter(x => x.rel < 0);
    const line = x => `<tr><td>${UI.abbr(x.t)}</td><td>${esc(x.g.name)} <span class="chip">${esc(x.st.label)}</span></td><td class="n">${relChip(x.rel)}</td><td class="note">${(x.g.history || []).slice(-3).reverse().map(h => `${G.util.seasonLabel(h.season)} ${esc(h.note)}${h.delta ? ` (${h.delta > 0 ? '+' : ''}${h.delta})` : ''}`).join(' · ') || '교류 없음'}</td></tr>`;
    return `<section class="panel"><header><h3>단장 네트워크</h3><span class="note">관계는 상대 단장이 우리 프런트를 보는 시각(−5~+5)입니다</span></header>
      <div class="tw"><table><thead><tr><th>구단</th><th>단장</th><th class="n">관계</th><th>최근 교류</th></tr></thead><tbody>${best.map(line).join('')}${worst.length ? `<tr><td colspan="4" class="note">관계가 나쁜 구단</td></tr>${worst.map(line).join('')}` : ''}</tbody></table></div>
      <p class="note">공격적인 단장은 문의와 제안을 더 자주 보내고 더 얇은 이득에도 거래에 응합니다. 보수적인 단장은 더 큰 이득을 요구하고, 분석형 단장은 우리 제안을 더 의심합니다(정보 우위 경계). 트레이드 성사, 편지 답장, 제안 거절이 관계에 쌓입니다.</p></section>`;
  }
  function officeExtra(w, lg) {
    const ex = lg.expansion, lo = lg.lockouts || [], evs = (lg.evaluations || []).slice(-6).reverse();
    let exHtml = '<p class="note">확장 안건은 2031-32 시즌 이후 사무국이 상정할 수 있습니다(가상 구단, 2/3 가결 시 2시즌 뒤 참가).</p>';
    if (ex && ex.status === 'announced') {
      const prot = new Set(G.League.protectedList(w, w.userTid));
      const roster = w.teamRoster[w.userTid].map(id => w.players[id]);
      exHtml = `<p><b>${ex.teams.join('·')}</b> 창단 확정 — ${seasonLabel(ex.season)} 참가 · ${seasonLabel(ex.season - 1)} 시즌 종료(드래프트 직후) 확장 드래프트. 구단당 ${ex.protect}명 보호, 최대 1명 지명.</p>
        <div class="tw"><table><thead><tr><th>보호</th><th>선수</th><th class="n">계약 종료</th><th>상태</th></tr></thead><tbody>${roster.map(p => `<tr><td><button class="btn sm ${prot.has(p.id) ? 'pri' : ''}" data-a="exp-protect" data-id="${p.id}">${prot.has(p.id) ? '보호' : '노출'}</button></td><td>${esc(p.name)}</td><td class="n">${p.contract ? seasonLabel(p.contract.end) : '—'}</td><td>${!p.contract || p.contract.type === 'twoway' || p.contract.end <= w.season || (p.draft && p.draft.year === w.season) ? '지명 대상 아님' : prot.has(p.id) ? '' : '지명 가능'}</td></tr>`).join('')}</tbody></table></div><p class="note">보호 ${prot.size}/${ex.protect}명. 직접 지정하지 않으면 우리 구단 평가 기준 상위 ${ex.protect}명이 자동 보호됩니다. 투웨이·계약 만료·당해 드래프티는 지명 대상이 아닙니다.</p>`;
    } else if (ex && ex.status === 'done') exHtml = `<p><b>${ex.teams.map(t => w.teams[t] ? esc(UI.tname(t)) : t).join(' · ')}</b> — ${seasonLabel(ex.season)} 참가 완료. 가입비 분배 구단당 ${fmtM(ex.feeShare)}. ${ex.realign && ex.realign.length ? '지구 재편: ' + esc(ex.realign.join(', ')) : ''}</p><div class="tw"><table><thead><tr><th class="n">#</th><th>구단</th><th>선수</th><th>전 소속</th></tr></thead><tbody>${ex.draft.map((d, i) => `<tr><td class="n">${i + 1}</td><td>${UI.abbr(d.tid)}</td><td>${esc(d.name)}</td><td>${UI.abbr(d.from)}</td></tr>`).join('')}</tbody></table></div>`;
    const loHtml = lo.length ? `<div class="tw"><table><tbody>${lo.map(x => `<tr><td>${seasonLabel(x.season)}</td><td>${x.games >= 82 ? '오프시즌 직장폐쇄 · 경기 손실 없음' : `직장폐쇄 · ${x.games}경기 단축(${x.lostGames}경기 취소)`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">직장폐쇄 이력 없음. 협상이 강경하게 흘러가면(사치세 구단 과다 등) 단축 시즌이 발생할 수 있습니다.</p>';
    const cur = w.calendar && w.calendar.lockout ? `<div class="callout">이번 시즌은 직장폐쇄로 ${w.calendar.games}경기 단축 시즌입니다. 연봉·수입이 경기 수에 비례해 감소하고 일정이 압축됩니다.</div>` : '';
    const evHtml = evs.length ? `<div class="tw"><table><thead><tr><th>평가 시즌</th><th>규정</th><th>지표</th><th class="n">전 → 후</th><th>판정</th></tr></thead><tbody>${evs.map(e => `<tr><td>${seasonLabel(e.season)}</td><td>${esc(e.rule)}</td><td>${esc(e.metric)}</td><td class="n">${e.before} → ${e.after}</td><td>${esc(e.verdict)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">아직 평가된 규정이 없습니다(발효 2시즌 뒤 평가).</p>';
    return `<div class="grid two"><section class="panel"><header><h3>리그 확장</h3><span class="chip warn">가상</span></header>${exHtml}</section><section class="panel"><header><h3>노사 분쟁 · 규정 효과 평가</h3></header>${cur}${loHtml}${evHtml}</section></div>`;
  }
  UI.on('exp-protect', d => {
    const w = W(), ex = w.league.expansion; if (!ex || ex.status !== 'announced') return;
    const cur = G.League.protectedList(w, w.userTid);
    let list = cur.includes(d.id) ? cur.filter(x => x !== d.id) : cur.concat([d.id]);
    if (list.length > ex.protect) { UI.toast(`<span class="err">보호 인원은 최대 ${ex.protect}명입니다. 먼저 다른 선수를 노출로 바꾸세요.</span>`); return; }
    ex.userProtect = list; ex.userProtectManual = true; UI.render();
  });

  // ---------------- News
  V.news = w => {
    const tagsKo = { '': '전체', trade: '트레이드', fa: 'FA', contract: '계약', injury: '부상', draft: '드래프트', playoffs: '플레이오프', award: '수상', strategy: '구단 전략', staff: '감독·스태프', gm: 'GM', retire: '은퇴', league: '리그', transaction: '이동', locker: '라커룸' };
    const list = w.news.filter(n => !S.newsTag || n.tag === S.newsTag);
    return `${UI.head('뉴스', '모든 기사는 확정된 시뮬레이션 결과에서 생성됩니다 (루머 시스템 미구현).')}<div class="row">${Object.entries(tagsKo).map(([k, l]) => `<button class="btn sm ${S.newsTag === k ? 'pri' : ''}" data-a="news-tag" data-v="${k}">${l}</button>`).join('')}</div><section class="panel">${UI.newsFeed(list, 200)}</section>`;
  };
  UI.on('news-tag', d => { S.newsTag = d.v; UI.render(); });

  // ---------------- History
  V.history = w => {
    let body = '';
    const h = w.history;
    if (S.histTab === 'champions') body = `<div class="tw"><table><thead><tr><th>시즌</th><th>챔피언</th><th>준우승</th><th>결과</th><th>파이널 MVP</th><th>MVP</th></tr></thead><tbody>${h.champions.slice().reverse().map(c => { const aw = h.awards.find(a => a.season === c.season); const mvp = aw && aw.list.find(x => x.award === 'MVP'); return `<tr><td>${seasonLabel(c.season)}</td><td>${esc(G.League.nameAt(w, c.champion, c.season))}</td><td>${UI.abbr(c.runnerUp, c.season)}</td><td>${c.result}</td><td>${esc(c.fmvp || '')}</td><td>${mvp ? esc(mvp.name) : ''}</td></tr>`; }).join('') || '<tr><td class="note">아직 완료된 시즌이 없습니다.</td></tr>'}</tbody></table></div>`;
    else if (S.histTab === 'league') body = leagueHistory(w);
    else if (S.histTab === 'records') body = recordsView(w);
    else if (S.histTab === 'allstar') body = (h.allStars || []).slice().reverse().map(a => `<section class="panel"><header><h3>${seasonLabel(a.season)} 올스타</h3><span class="note">${a.result ? `${a.result.winner === 'East' ? '동부' : '서부'} ${a.result.w}-${a.result.l} 승` : ''}${a.mvp ? ` · MVP ${esc(a.mvp.name)}` : ''}</span></header><div class="grid two">${['East', 'West'].map(c => `<div><h4>${c === 'East' ? '동부' : '서부'}</h4><div class="tw"><table><tbody>${a[c].map(r => `<tr class="${r.tid === w.userTid ? 'me' : ''}"><td class="name">${w.players[r.pid] ? UI.pname(w.players[r.pid]) : esc(r.name)}${r.starter ? ' <span class="chip info">선발</span>' : ''}</td><td>${UI.abbr(r.tid)}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}</div></section>`).join('') || '<p class="note">올스타 휴식기에 선정됩니다(정규시즌 중반).</p>';
    else if (S.histTab === 'jerseys') { const rows = Object.values(w.teams).flatMap(t => (t.retiredNumbers || []).map(r => ({ ...r, tid: t.tid }))).sort((a, b) => b.season - a.season); body = rows.length ? `<div class="tw"><table><thead><tr><th>구단</th><th class="n">번호</th><th>선수</th><th>업적</th><th>영구결번</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.tid === w.userTid ? 'me' : ''}"><td>${UI.abbr(r.tid)}</td><td class="n"><b>${r.num}</b></td><td class="name">${w.players[r.pid] ? UI.pname(w.players[r.pid]) : esc(r.name)}</td><td>${r.seasons || ''}시즌 · ${esc(r.why || '')}</td><td>${seasonLabel(r.season)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">구단에서 오래 뛴 스타(5시즌 이상, MVP·올스타 3회·우승 등)가 은퇴하면 등번호가 영구결번됩니다. 시뮬레이션 이전의 실제 영구결번은 포함하지 않습니다.</p>'; }
    else if (S.histTab === 'awards') body = h.awards.slice().reverse().map(a => `<section class="panel"><header><h3>${seasonLabel(a.season)}</h3></header><div class="row">${a.list.map(x => `<span class="chip">${esc(x.award)}: ${esc(x.name)} (${UI.abbr(x.tid)})</span>`).join('')}</div></section>`).join('') || '<p class="note">수상 기록 없음</p>';
    else if (S.histTab === 'seasons') body = `<div class="tw"><table><thead><tr><th>시즌</th><th>1위</th><th>최하위</th><th class="n">평균 득점</th><th class="n">평균 나이</th><th class="n">리그 평균 OVR</th><th>득점왕</th><th class="n">검증 오류</th></tr></thead><tbody>${h.seasons.slice().reverse().map(s => `<tr><td>${seasonLabel(s.season)}</td><td>${UI.abbr(s.standings[0].tid)} ${s.standings[0].w}-${s.standings[0].l}</td><td>${UI.abbr(s.standings[s.standings.length - 1].tid)} ${s.standings[s.standings.length - 1].w}-${s.standings[s.standings.length - 1].l}</td><td class="n">${s.ppg.toFixed(1)}</td><td class="n">${s.avgAge.toFixed(1)}</td><td class="n">${s.avgOvr.toFixed(1)}</td><td>${s.leaders.pts ? esc(s.leaders.pts.name) + ' ' + s.leaders.pts.v : ''}</td><td class="n">${s.validationErrors}</td></tr>`).join('')}</tbody></table></div>`;
    else if (S.histTab === 'drafts') body = h.drafts.slice().reverse().map(d => `<section class="panel"><header><h3>${d.year} 드래프트 1라운드</h3></header><div class="tw"><table><tbody>${d.results.filter(r => r.round === 1).map(r => { const p = w.players[r.pid]; return `<tr><td class="n">${r.overall}</td><td>${UI.abbr(r.tid)}</td><td class="name">${UI.pname(p)}</td><td>${esc(p.pos)}</td><td>현재 ${UI.ovrCell(p)}</td><td>${UI.statusKo(p.status) === p.status ? (p.tid ? UI.abbr(p.tid) : '') : UI.statusKo(p.status)}</td></tr>`; }).join('')}</tbody></table></div></section>`).join('') || '<p class="note">드래프트 기록 없음</p>';
    else body = `<div class="tw"><table><tbody>${(h.hof || []).map(x => `<tr><td>${seasonLabel(x.season)}</td><td class="name">${UI.pname(w.players[x.pid])}</td></tr>`).join('') || '<tr><td class="note">명예의 전당 헌액자 없음 (통산 20,000점 또는 All-NBA/MVP 4회 이상)</td></tr>'}</tbody></table></div>`;
    return `${UI.head('역사', '시즌·우승·수상·드래프트 기록은 확정 원장에서 보존됩니다.', '<div class="row"><button class="btn sm" data-a="share-text">요약 텍스트 복사</button><button class="btn sm" data-a="share-png">요약 카드 이미지</button></div>')}${tabs('histTab', [['league', '리그 연표'], ['records', '기록 보관소'], ['champions', '우승'], ['awards', '수상'], ['seasons', '시즌 요약'], ['allstar', '올스타'], ['jerseys', '영구결번'], ['drafts', '드래프트'], ['hof', '명예의 전당']])}${body}`;
  };

  // ---------------- GM career
  V.career = w => {
    const g = w.gm;
    const offers = w.jobOffers || [];
    const pf = G.Profile ? G.Profile.of(w) : null;
    return `${UI.head('GM 커리어', `${esc(g.name)} · ${pf ? `${esc(pf.p.label)} · ${esc(pf.c.label)}` : esc(g.personality)}`)}
      ${pf ? `<section class="panel"><header><h3>GM 프로필</h3></header><p><b>${esc(pf.p.label)}</b> — ${esc(pf.p.desc)}</p><p><b>${esc(pf.c.label)}</b> — ${esc(pf.c.desc)}</p>${(g.pastCareer || []).length ? `<p class="note">이전 경력: ${g.pastCareer.map(j => `${esc(UI.tname(j.tid))} ${j.seasons}시즌(${esc(j.note)})`).join(' · ')}</p>` : ''}</section>` : ''}
      ${g.fired && offers.length ? `<section class="panel"><header><h3>GM 제안</h3></header><p>경질 이후 다음 구단들이 면접을 제안했습니다.</p><div class="row">${offers.map(tid => `<button class="btn pri" data-a="take-job" data-v="${tid}">${esc(UI.tname(tid))} (${UI.record(tid)})</button>`).join('')}</div><p class="note">휴식(무직 상태로 시즌 관전)은 아직 지원되지 않습니다.</p></section>` : ''}
      ${(() => { const R = G.Owner.reputation(w); return `<section class="panel"><header><h3>GM 평판 · ${R.value}/100</h3><span class="chip ${R.value >= 60 ? 'good' : R.value < 35 ? 'bad' : ''}">${esc(R.label)}</span></header><p class="note">기본 50 · 성적표(최근 5시즌 가중 평점 ${R.gpa}) ${R.parts.cards >= 0 ? '+' : ''}${R.parts.cards} · 우승 +${R.parts.titles} · 플레이오프 +${R.parts.playoffs} · 경력 +${R.parts.exp}${R.parts.fired ? ` · 경질 ${R.parts.fired}` : ''}${R.parts.bench ? ` · 직접 지휘 ${R.parts.bench > 0 ? '+' : ''}${R.parts.bench}` : ''}</p><p class="note">평판은 경질 뒤 받는 제안의 수(1~5곳)와 구단 수준, 새 구단주의 첫 신뢰, 다른 단장의 첫인상(관계 ±1), FA 에이전트의 판단에 반영됩니다.</p></section>`; })()}
      <div class="kpis"><div class="kpi"><div class="k">통산 정규시즌</div><div class="v">${g.record.w}-${g.record.l}</div></div><div class="kpi"><div class="k">플레이오프 진출</div><div class="v">${g.record.playoffs}</div></div><div class="kpi"><div class="k">우승</div><div class="v">${g.record.titles}</div></div><div class="kpi"><div class="k">트레이드</div><div class="v">${g.trades}</div></div><div class="kpi"><div class="k">FA 계약</div><div class="v">${g.signings}</div></div><div class="kpi"><div class="k">구단주 신뢰</div><div class="v">${UI.tone('trust', g.ownerTrust)}</div></div></div>
      ${(g.scenarios || []).length ? `<section class="panel"><header><h3>시나리오 기록</h3></header><div class="tw"><table><tbody>${g.scenarios.map(x => `<tr><td>${esc(x.title)}</td><td>${UI.abbr(x.tid, x.start)}</td><td>${seasonLabel(x.start)}~${seasonLabel(x.ended)}</td><td><span class="chip ${x.won ? 'good' : 'bad'}">${x.won ? '성공' : '실패'}</span></td></tr>`).join('')}</tbody></table></div></section>` : ''}
      ${(g.reportCards || []).length ? `<section class="panel"><header><h3>시즌 성적표</h3><span class="note">프런트 오피스 분석팀의 내부 평가(구단주 신뢰도와 별개)</span></header><div class="tw"><table><thead><tr><th>시즌</th><th>구단</th><th>종합</th>${g.reportCards[0].rows.map(r => `<th>${esc(r.k)}</th>`).join('')}</tr></thead><tbody>${g.reportCards.slice().reverse().map(c => `<tr><td>${seasonLabel(c.season)}</td><td>${UI.abbr(c.tid, c.season)}</td><td><b>${c.overall}</b> <span class="note">${c.gpa.toFixed(2)}</span></td>${c.rows.map(r => `<td>${r.grade}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : ''}
      <section class="panel"><header><h3>경력</h3></header><div class="tw"><table><tbody>${g.jobs.map(j => `<tr><td>${esc(UI.tname(j.tid))}</td><td>${seasonLabel(j.from)} – ${j.to ? seasonLabel(j.to) : '현재'}</td><td>${esc(j.reason || '')}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="panel"><header><h3>우리 드래프트 지명</h3></header><div class="tw"><table><tbody>${w.history.drafts.flatMap(d => d.results.filter(r => g.jobs.some(j => j.tid === r.tid) && r.tid === r.tid && w.decisions.some(x => x.kind === 'draft' && w.players[r.pid] && x.text.includes(w.players[r.pid].name))).map(r => ({ d, r }))).map(({ d, r }) => `<tr><td>${d.year} #${r.overall}</td><td class="name">${UI.pname(w.players[r.pid])}</td><td>현재 ${UI.ovrCell(w.players[r.pid])}</td></tr>`).join('') || '<tr><td class="note">아직 직접 지명한 선수가 없습니다.</td></tr>'}</tbody></table></div></section>`;
  };
  UI.on('take-job', d => { const w = W(); if (G.Owner.takeJob(w, d.v)) { S.view = 'home'; UI.toast(`${esc(UI.tname(d.v))} GM 부임`); } });

  // ---------------- Decision log & ledger
  V.log = w => {
    const kinds = [...new Set(w.ledger.map(e => e.kind))];
    const led = w.ledger.filter(e => !S.ledgerKind || e.kind === S.ledgerKind).slice(-200).reverse();
    return `${UI.head('결정 로그', 'GM의 결정과 리그 확정 원장(append-only). 오류 정정은 audit 항목으로 기록됩니다.')}
      <div class="grid two"><section class="panel"><header><h3>GM 결정</h3></header><div class="tw" style="max-height:560px"><table><tbody>${w.decisions.slice().reverse().map(d => `<tr><td>${seasonLabel(d.season)} ${d.day >= 0 ? G.Season.dateOf(w, d.day).slice(5) : '오프'}</td><td><span class="chip">${esc(d.kind)}</span></td><td>${esc(d.text)}</td></tr>`).join('') || '<tr><td class="note">결정 기록 없음</td></tr>'}</tbody></table></div></section>
      <section class="panel"><header><h3>확정 원장</h3><select id="ledk" data-bind="ledgerKind"><option value="">전체 (${w.ledger.length}${w.ledgerArchive && Object.keys(w.ledgerArchive).length ? ' + 요약 보관 ' + Object.values(w.ledgerArchive).reduce((a, x) => a + Object.values(x).reduce((b, c) => b + c, 0), 0) : ''})</option>${kinds.map(k => `<option ${S.ledgerKind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></header><div class="tw" style="max-height:560px"><table><tbody>${led.map(e => `<tr><td class="n">#${e.seq}</td><td>${seasonLabel(e.season)} ${e.day >= 0 ? 'D' + e.day : ''}</td><td><span class="chip">${esc(e.kind)}</span></td><td class="note">${esc(e.summary || e.desc || e.reason || (e.pid && w.players[e.pid] ? w.players[e.pid].name : '') || '')}</td></tr>`).join('')}</tbody></table></div></section></div>`;
  };

  // ---------------- Save & settings
  V.settings = w => {
    const chk = S.lastCheck;
    return `${UI.head('저장·설정', `버전 ${G.VERSION.game} · 세이브 v${G.VERSION.save} · 엔진 ${G.VERSION.engine} · 규정 ${G.VERSION.rules} · 시드 ${esc(w.seed)}`)}
      <div class="grid two">
        <section class="panel"><header><h3>저장</h3><span class="note">저장소: ${G.Save.storageKind() === false ? '메모리(브라우저 저장소 차단됨 — 새로고침하면 사라짐)' : 'IndexedDB'}${S.storage && S.storage.quota ? ` · 사용 ${(S.storage.usage / 1e6).toFixed(1)}MB / ${(S.storage.quota / 1e9).toFixed(1)}GB${S.storage.persisted ? ' · 영구 보관' : ''}` : ''}</span></header>
          <p>현재 계보: <b>${esc((w.saveMeta && w.saveMeta.branch) || '본선')}</b>${w.saveMeta && w.saveMeta.slot ? ` · 마지막 슬롯 ${esc(w.saveMeta.slot)}` : ''}${w.saveMeta && w.saveMeta.forkedAt ? ` · ${seasonLabel(w.saveMeta.forkedAt.season)} ${esc(w.saveMeta.forkedAt.phase)}에서 분기` : ''}</p>
          <div class="row wrap">${['slot1', 'slot2', 'slot3'].map(s => `<button class="btn" data-a="save-slot" data-slot="${s}">${s} 저장</button>`).join('')}<button class="btn" data-a="snapshot">스냅샷 만들기</button><button class="btn" data-a="refresh-slots">목록 새로고침</button><button class="btn sm" data-a="persist">영구 보관 요청</button></div>
          <div class="row"><label class="f">분기 이름<input type="text" maxlength="24" data-bind="branchName" data-lazy="1" value="${esc(S.branchName || '')}" placeholder="예: 탱킹 루트"></label><button class="btn" data-a="branch">분기 저장</button></div>
          ${slotGroups(S.slots)}
          <p class="note">저장은 직렬화 → 역직렬화 → 무결성 검사 → 체크섬 기록 → 다시 읽어 확인 순서로 진행되고, 덮어쓰기 전 기존 기록을 '~bak'으로 남깁니다. 불러올 때 체크섬이 맞지 않으면 손상으로 판정하고 백업에서 복구합니다. 자동 저장은 시즌 구간(정규시즌 전반·후반, 플레이오프, 드래프트, FA)마다 마지막 상태를 최대 4개까지 따로 남깁니다. 스냅샷은 최근 12개까지 보관합니다.</p>
          <label class="f"><span><input type="checkbox" id="autos" data-a-change="set-auto" ${w.settings.autoSave ? 'checked' : ''}> 자동 저장</span></label>
        </section>
        <section class="panel"><header><h3>내보내기·가져오기</h3></header>
          <div class="row"><button class="btn pri" data-a="export-packed">압축 텍스트 생성 (권장)</button><button class="btn" data-a="export">JSON 생성</button><button class="btn" data-a="copy-export" ${S.exportText ? '' : 'disabled'}>클립보드 복사</button><button class="btn" data-a="file-export" ${S.exportText ? '' : 'disabled'}>파일로 저장</button><label class="f">파일 가져오기<input type="file" id="importFile2" accept=".json,.gz,.txt,application/json,application/gzip" data-a-change="import-file"></label></div>
          ${S.exportText ? `<textarea id="exportBox" rows="5" readonly>${esc(S.exportText.slice(0, 200000))}${S.exportText.length > 200000 ? '\n…(미리보기 잘림 — 복사 버튼은 전체를 복사합니다)' : ''}</textarea><p class="note">${(S.exportText.length / 1e6).toFixed(2)}MB${S.exportRaw ? ` (일반 JSON ${(S.exportRaw / 1e6).toFixed(2)}MB의 ${Math.round(S.exportText.length / S.exportRaw * 100)}%)` : ''} · "파일로 저장"이 막힌 화면에서는 복사해서 ${S.exportRaw ? '.txt' : '.json'} 파일로 저장하세요. ${S.exportRaw ? '압축 텍스트는 "NBAGMZ1:"로 시작하며, 아래 붙여넣기나 파일 가져오기로 그대로 불러올 수 있습니다.' : ''}</p>` : ''}
          <h4>기록 파일(CSV)</h4><div class="row wrap"><button class="btn sm" data-a="csv" data-k="seasons">시즌별 우승·수상</button><button class="btn sm" data-a="csv" data-k="team">우리 팀 선수 기록(이번 시즌)</button><button class="btn sm" data-a="csv" data-k="team-po">우리 팀 플레이오프 기록</button><button class="btn sm" data-a="csv" data-k="tx">거래 기록</button></div><p class="note">CSV는 엑셀·구글 시트에서 열 수 있습니다. 저장 파일(.json·.txt)은 아래 '파일 가져오기'로 다시 불러올 수 있습니다.</p>
          <label class="f">JSON·압축 텍스트 붙여넣기 가져오기<textarea id="importBox" rows="3" data-bind="importText" data-lazy="1"></textarea></label><div class="row"><button class="btn" data-a="import-text">붙여넣은 내용 가져오기</button></div>
        </section>
        <section class="panel"><header><h3>비서·결재</h3></header>
          <label><input type="checkbox" data-a-change="set-flag" data-k="approvals" ${w.settings.approvals !== false ? 'checked' : ''}> 결재 창 보기 (트레이드·계약·감독 교체 등 되돌릴 수 없는 결정 전에 요약 확인)</label>
          <label><input type="checkbox" data-a-change="set-flag" data-k="precheck" ${w.settings.precheck !== false ? 'checked' : ''}> 진행 전 확인 (결정이 남아 있으면 진행 전에 비서가 알림)</label>
          <div><div class="note">비서에게 맡긴 편지 종류</div>${Object.keys(w.settings.delegate || {}).filter(k => w.settings.delegate[k]).map(k => `<span class="chip">${esc(k)} <button class="link" data-a="undelegate" data-k="${esc(k)}" aria-label="위임 해제">✕</button></span>`).join(' ') || '<span class="note">없음</span>'}</div>
        </section>
        <section class="panel"><header><h3>진행·알림 정책</h3></header>
          ${[['injuries', '주요 부상 시 정지'], ['offers', '트레이드 제안 도착 시 정지'], ['owner', '구단주 평가 시 정지'], ['draft', '드래프트 알림']].map(([k, l]) => `<label><input type="checkbox" id="n-${k}" data-a-change="set-notify" data-k="${k}" ${w.settings.notify[k] ? 'checked' : ''}> ${l}</label>`).join('')}
          <label class="f">답장이 필요한 편지<select id="n-mail" data-a-change="set-mail-level">${[['important', '중요한 편지만 정지 (언론 질문·인터뷰 요청은 수신함에서 대기)'], ['all', '모든 편지에서 정지'], ['off', '정지하지 않음']].map(([v, l]) => `<option value="${v}" ${G.Mail.mailLevel(w) === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="note">멈추지 않은 편지도 기한까지 답장할 수 있고, 기한이 지나면 기본안으로 처리됩니다.</span></label>
          <p class="note">"다음 이벤트" 진행은 정지 대상 알림이 생기면 멈춥니다.</p>
          ${(() => { const T = G.util.tuning(w); const sel = (k, label, opts, note) => `<label class="f">${label}<select data-a-change="set-tuning" data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${T[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="note">${note}</span></label>`;
            return `<h4>난이도 세부 설정</h4><div class="row wrap">${['easy', 'normal', 'hard'].map(d => `<button class="btn sm" data-a="tuning-preset" data-v="${d}">${{ easy: '쉬움', normal: '보통', hard: '어려움' }[d]} 프리셋</button>`).join('')}</div>
            <div class="grid">${sel('ai', 'AI 협상 수준', [['easy', '느슨함'], ['normal', '보통'], ['hard', '깐깐함']], 'AI가 거래를 받아들이는 데 요구하는 이득 마진')}${sel('scout', '스카우팅 정보', [['sharp', '선명함'], ['normal', '보통'], ['foggy', '불확실함']], '관측 OVR·잠재력의 오차 폭(스태프 수준과 곱해짐)')}${sel('owner', '구단주 인내심', [['lenient', '관대함'], ['normal', '보통'], ['strict', '엄격함']], '시즌 평가의 신뢰 증감 폭과 경질 기준(15/22/30)')}</div>
            <p class="note">경기 결과는 어떤 설정에서도 조작하지 않습니다.</p>`; })()}
        </section>
        <section class="panel"><header><h3>데이터·무결성</h3></header>
          ${w.dataNotes.map(n => `<p class="note">• ${esc(n)}</p>`).join('')}
          <div class="row"><button class="btn" data-a="run-check">무결성 검사 실행</button><label><input type="checkbox" id="dbg" data-a-change="set-debug" ${w.settings.debugTruth ? 'checked' : ''}> 디버그: 내부 진실 데이터 표시</label></div>
          ${chk ? `<div class="callout ${chk.ok ? 'good' : 'bad'}">${chk.ok ? '오류 없음' : chk.errs.slice(0, 10).map(esc).join('<br>')}${chk.warns.length ? `<br><span class="note">경고 ${chk.warns.length}건: ${chk.warns.slice(0, 4).map(esc).join(' / ')}</span>` : ''}</div>` : ''}
          <div class="row"><button class="btn danger" data-a="ask-quit">메인 화면으로</button></div>${S.confirm && S.confirm.kind === 'quit' ? `<div class="callout bad">저장하지 않은 진행은 자동 저장 슬롯에만 남습니다. <button class="btn sm danger" data-a="quit">나가기</button> <button class="btn sm" data-a="cancel-confirm">취소</button></div>` : ''}
        </section>
      </div>`;
  };
  function slotGroups(list) {
    const groups = [['수동 슬롯', x => /^slot/.test(x.slot) && !/~bak$/.test(x.slot)], ['분기', x => /^branch:/.test(x.slot) && !/~bak$/.test(x.slot)], ['스냅샷', x => /^snap:/.test(x.slot)], ['자동 저장', x => /^auto/.test(x.slot) && !/~bak$/.test(x.slot)], ['백업·안전 보관', x => /~bak$/.test(x.slot) || x.slot === 'pre-import']];
    const row = x => `<tr><td>${esc(x.label || x.slot)}${x.branch && x.branch !== '본선' && !/^branch:/.test(x.slot) ? ` <span class="chip info">${esc(x.branch)}</span>` : ''}</td><td>${esc((x.savedAt || '').replace('T', ' ').slice(0, 16))}</td><td class="n">${((x.size || 0) / 1e6).toFixed(1)}MB</td><td><button class="btn sm" data-a="load-slot" data-slot="${esc(x.slot)}">불러오기</button> <button class="btn sm danger" data-a="del-slot" data-slot="${esc(x.slot)}">삭제</button></td></tr>`;
    const out = groups.map(([name, f]) => { const xs = (list || []).filter(f).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt))); return xs.length ? `<h4>${name}</h4><div class="tw"><table><tbody>${xs.map(row).join('')}</tbody></table></div>` : ''; }).join('');
    return out || '<p class="note">저장된 기록이 없습니다.</p>';
  }
  UI.on('snapshot', async () => { try { const r = await G.Save.snapshot(W()); S.slots = await G.Save.listSlots(); UI.toast(r.ok ? '스냅샷 저장' : `<span class="err">${esc(r.error)}</span>`); UI.render(); } catch (e) { UI.toast(`<span class="err">스냅샷 실패 — 기존 기록은 유지됩니다: ${esc(e.message)}</span>`); } });
  UI.on('branch', async () => { try { const r = await G.Save.branch(W(), S.branchName); S.slots = await G.Save.listSlots(); S.branchName = ''; UI.toast(r.ok ? `분기 저장: ${esc(r.slot.slice(7))} — 이후 저장은 이 계보로 기록됩니다` : `<span class="err">${esc(r.error)}</span>`); UI.render(); } catch (e) { UI.toast(`<span class="err">분기 저장 실패: ${esc(e.message)}</span>`); } });
  UI.on('persist', async () => { const ok = await G.Save.requestPersist(); S.storage = await G.Save.storageInfo(); UI.toast(ok ? '브라우저가 영구 보관을 허용했습니다(저장 공간 정리 시에도 유지).' : '브라우저가 영구 보관을 허용하지 않았습니다. 중요한 진행은 JSON 내보내기로도 보관하세요.'); UI.render(); });
  UI.on('save-slot', async d => { try { const r = await G.Save.saveSlot(d.slot, W()); S.slots = await G.Save.listSlots(); UI.toast(`저장 완료 (${r.raw && r.raw !== r.size ? `gzip ${(r.size / 1e6).toFixed(2)}MB · 원본 ${(r.raw / 1e6).toFixed(1)}MB` : `${(r.size / 1e6).toFixed(1)}MB`}, ${esc(r.storage)})`); } catch (e) { UI.toast(`<span class="err">저장 실패 — 기존 슬롯은 유지됩니다: ${esc(e.message)}</span>`); } });
  UI.on('refresh-slots', async () => { S.slots = await G.Save.listSlots(); S.storage = await G.Save.storageInfo(); UI.render(); });
  UI.on('del-slot', async d => { await G.Save.deleteSlot(d.slot); S.slots = await G.Save.listSlots(); UI.render(); });
  UI.on('file-export', () => { const t = S.exportText; if (!t) return; const packed = t.startsWith(G.Save.PACK); UI.saveFile(`nba-gm-${W().seed}-${W().season}.${packed ? 'txt' : 'json'}`, t); });
  UI.on('csv', d => { const w = W(), E = G.Export, ab = w.userTid;
    const f = { seasons: () => [`nba-gm-seasons-${w.seed}.csv`, E.seasonsCsv(w)], team: () => [`nba-gm-${ab}-${w.season}.csv`, E.teamStatsCsv(w, ab, w.season)], 'team-po': () => [`nba-gm-${ab}-${w.season}-playoffs.csv`, E.teamStatsCsv(w, ab, w.season, true)], tx: () => [`nba-gm-transactions-${w.seed}.csv`, E.transactionsCsv(w)] }[d.k];
    const [name, text] = f(); if (text.split('\r\n').length <= 2) return UI.toast('아직 기록이 없습니다.'); UI.saveFile(name, text); });
  UI.on('export', () => { S.exportText = G.Save.serialize(W()); S.exportRaw = null; UI.render(); });
  UI.on('export-packed', async () => { const r = await G.Save.exportPacked(W()); if (!r.ok) { UI.toast(`<span class="err">${esc(r.error)}</span>`); S.exportText = r.text; S.exportRaw = null; } else { S.exportText = r.text; S.exportRaw = r.raw; } UI.render(); });
  UI.on('copy-export', () => { const txt = S.exportText; try { navigator.clipboard.writeText(txt).then(() => UI.toast('복사했습니다.'), () => { const el = document.getElementById('exportBox'); if (el) el.select(); UI.toast('자동 복사가 막혀 있어 텍스트를 선택했습니다.'); }); } catch (e) { const el = document.getElementById('exportBox'); if (el) el.select(); } });
  UI.on('import-text', async () => { const r = await G.Save.safeImport(S.importText, W()); if (!r.ok) return UI.toast(`<span class="err">가져오기 실패 (현재 게임은 그대로입니다): ${esc(r.error)}</span>`); UI.setWorld(r.world); S.importText = ''; S.view = 'home'; UI.toast(`가져오기 완료 — 무결성 검사 통과${r.safety ? ' · 이전 게임은 \'가져오기 직전 자동 보관\'에 저장됨' : ''}`); });
  UI.on('set-auto', (d, el) => { W().settings.autoSave = el.checked; });
  UI.on('set-flag', (d, el) => { W().settings[d.k] = el.checked; });
  UI.on('undelegate', d => { const w = W(); if (w.settings.delegate) delete w.settings.delegate[d.k]; UI.render(); });
  UI.on('set-notify', (d, el) => { W().settings.notify[d.k] = el.checked; });
  UI.on('set-mail-level', (d, el) => { const n = W().settings.notify; n.mail = el.value !== 'off'; n.mailLevel = el.value === 'all' ? 'all' : 'important'; });
  UI.on('set-tuning', (d, el) => { const w = W(); w.settings.tuning = Object.assign({}, G.util.tuning(w), { [d.k]: el.value }); w.decisions.push({ season: w.season, day: w.day, kind: 'settings', text: `난이도 세부: ${d.k} → ${el.value}` }); UI.render(); });
  UI.on('tuning-preset', d => { const w = W(); w.settings.difficulty = d.v; w.settings.tuning = Object.assign({}, G.util.TUNING_PRESET[d.v]); UI.render(); UI.toast('난이도 프리셋 적용'); });
  UI.on('set-debug', (d, el) => { W().settings.debugTruth = el.checked; UI.render(); });
  UI.on('run-check', () => { S.lastCheck = G.Validate.full(W()); UI.render(); });
  UI.on('ask-quit', () => { S.confirm = { kind: 'quit' }; UI.render(); });
  UI.on('quit', async () => { S.confirm = null; UI.setWorld(null); S.slots = await G.Save.listSlots(); UI.render(); });
  UI.on('ev-add', () => { const w = UI.world(); if (!w || !S.evDate) return UI.toast('날짜를 고르세요.'); const base = new Date(G.Season.dateOf(w, 0) + 'T00:00:00Z'), day = Math.round((new Date(S.evDate + 'T00:00:00Z') - base) / 864e5); const r = G.Events.addReminder(w, day, S.evText || '알림'); if (!r.ok) return UI.toast(r.error); S.evText = ''; UI.toast(`알림 예약: ${G.Season.dateOf(w, day)}`); });
  UI.on('ev-cancel', d => { const w = UI.world(); if (w && G.Events.cancel(w, d.id)) UI.toast('알림을 취소했습니다.'); });
})(globalThis.NBAGM = globalThis.NBAGM || {});
