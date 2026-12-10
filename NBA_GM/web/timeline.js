'use strict';
/* 시즌 흐름 타임라인 (통합개발프롬프트 F.1 '일정·날짜 진행' 필수 화면, 숨은 값 노출 금지).
   - 82경기를 한 줄(82칸)로 펼쳐 지난 경기 결과·남은 일정(홈/원정)·백투백·전국 중계·트레이드 마감·올스타 휴식·
     주요 선수 결장 구간·연승/연패를 같은 가로 축 위에 겹쳐 보여준다. 읽기 전용(화면에서는 아무것도 쓰지 않는다).
   - 기록: playDay가 우리 경기를 치른 직후 tlLog(S,h,a,r)를 부른다. 난수 미사용, S에 문자열 3개만 쌓는다.
       S.tlR = 날짜 칸별 'W'/'L'/'-'(기록 없음), S.tlI = 그날 주요 선수(추정 상위 8) 결장 수 한 자리, S.tlD = 그날 휴식(DNP) 수 한 자리.
     옛 세이브에는 이 문자열이 없다 → 이미 지난 날짜는 '-'(기록 없음)로 채우고 그다음 경기부터 쌓는다.
   - 표시 값은 모두 공개 정보(경기 결과·일정·부상 발표 기간·휴식 여부). 피로·케미 등 숨은 값은 쓰지 않는다. */
const TL_N = 82;
function tlLog(S, h, a, r) {
  const u = G.user, win = h === u ? r.ph > r.pa : r.pa > r.ph, d = S.day;
  const pad = (s, c) => (s || '').slice(0, d).padEnd(d, c);
  const top = (G.teams[u] || []).slice().sort((x, y) => y.est - x.est).slice(0, 8);
  const inj = top.filter(p => S.inj && S.inj[p.id]).length, rest = (G.teams[u] || []).filter(p => S.dnp && S.dnp[p.id]).length;
  S.tlR = pad(S.tlR, '-') + (win ? 'W' : 'L'); S.tlI = pad(S.tlI, '0') + Math.min(9, inj); S.tlD = pad(S.tlD, '0') + Math.min(9, rest);
}
function tlDate(d) { const [, m, dd] = dayDate(2026 + G.year, d); return `${m}월 ${dd}일`; }
function tlStats(S) {
  const R = (S.tlR || '').slice(0, S.day); let bw = 0, bl = 0, cw = 0, cl = 0;
  for (const c of R) { if (c === 'W') { cw++; cl = 0; } else if (c === 'L') { cl++; cw = 0; } else { cw = 0; cl = 0; } bw = Math.max(bw, cw); bl = Math.max(bl, cl); }
  const L10 = R.slice(-10), w10 = [...L10].filter(c => c === 'W').length, l10 = [...L10].filter(c => c === 'L').length;
  return { bw, bl, w10, l10, known: [...R].filter(c => c !== '-').length };
}
function tlRow(label, cells, cls) { return `<div class="tl-row ${cls || ''}"><div class="tl-lab">${label}</div><div class="tl-cells">${cells}</div></div>`; }
function timelineCard() {
  const S = G.S, u = G.user;
  if (u == null || !S || !S.sched || (G.phase !== 'reg' && G.phase !== 'po')) return '';
  const day = Math.min(TL_N, S.day), R = S.tlR || '', I = S.tlI || '', D = S.tlD || '', log = {};
  for (const g of G.userLog) log[g.day] = g;
  const rows = [];
  // ① 경기 — 지난 경기는 승/패, 남은 경기는 홈(채움)/원정(테두리)
  let c1 = '', home = 0, away = 0;
  for (let d = 0; d < TL_N; d++) {
    const g = rlGame(S, u, d); if (!g) { c1 += `<i class="tl-c off"></i>`; continue; }
    const isH = g[0] === u, opp = isH ? g[1] : g[0], past = d < day, ch = past ? R[d] : '', lg = log[d];
    const sc = lg ? `${isH ? lg.ph : lg.pa}:${isH ? lg.pa : lg.ph}` : '';
    if (!past) isH ? home++ : away++;
    const cls = past ? (ch === 'W' ? 'w' : ch === 'L' ? 'l' : 'n') : isH ? 'fh' : 'fa';
    const tip = `${d + 1}경기 · ${tlDate(d)} · ${isH ? 'vs' : '@'} ${teamName(opp)}${past ? (ch === 'W' ? ` · 승 ${sc}` : ch === 'L' ? ` · 패 ${sc}` : ' · 기록 없음') : ''}`;
    c1 += `<i class="tl-c ${cls}${d === day && G.phase === 'reg' ? ' now' : ''}${lg ? ' clk' : ''}" title="${esc(tip)}"${lg ? ` data-a="box" data-v="${d}" role="button" aria-label="${esc(tip)} — 경기센터 열기"` : ''}></i>`;
  }
  rows.push(tlRow('경기', c1));
  // ② 일정 표지 — 백투백·전국 중계
  let c2 = '', b2bLeft = 0, tvLeft = 0;
  for (let d = 0; d < TL_N; d++) {
    const b = rlB2B(S, u, d), tv = rlTVof(S, u, d), past = d < day; if (!past) { if (b) b2bLeft++; if (tv) tvLeft++; }
    const cls = b && tv ? 'bt2' : b ? 'b2b' : tv ? 'tv' : '';
    c2 += `<i class="tl-c ${cls}${past && cls ? ' pst' : ''}"${cls ? ` title="${esc(`${d + 1}경기 · ${tlDate(d)} · ${b ? '백투백 둘째 날' : ''}${b && tv ? ' · ' : ''}${tv ? '전국 중계' : ''}`)}"` : ''}></i>`;
  }
  rows.push(tlRow('백투백·중계', c2));
  // ③ 마감·올스타 — 깃발
  const flag = (d, n, t, k) => `<b class="tl-f ${k}${d < day ? ' pst' : ''}" style="grid-column:${d + 1}/span ${n}" title="${esc(`${k === 'dl' ? '트레이드 마감' : '올스타 휴식'} — ${tlDate(d)} 무렵(${d}경기 뒤)${d < day ? ' · 지남' : ''}`)}">${t}</b>`;
  rows.push(tlRow('마감·올스타', flag(DEADLINE_DAY, 4, '마감', 'dl') + flag(ALLSTAR_DAY, 5, '올스타', 'as'), 'tl-ev'));
  // ④ 주요 선수 결장 — 지난 날은 그날 결장 수, 남은 날은 현재 부상 발표 기간 기준
  const R8 = G.teams[u].slice().sort((a, b) => b.est - a.est).slice(0, 8), hurt = R8.filter(p => S.inj[p.id]);
  const fut = new Array(TL_N).fill(0); for (const p of hurt) { const g = S.inj[p.id].g; for (let k = 0; k < Math.min(g >= 900 ? TL_N : g, TL_N - day); k++) fut[day + k]++; }
  let c4 = '';
  for (let d = 0; d < TL_N; d++) {
    const past = d < day, n = past ? +(I[d] || 0) : fut[d];     c4 += `<i class="tl-c ${n ? 'in' + Math.min(3, n) : ''}${past ? '' : ' fu'}"${n ? ` title="${esc(`${d + 1}경기 · ${tlDate(d)} · 주요 선수 ${n}명 결장${past ? '' : '(발표된 기간 기준)'}`)}"` : ''}></i>`;
  }
  rows.push(tlRow('주요 결장', c4));
  // ⑤ 휴식(감독 판단 DNP) — 지난 경기 중 쉬어간 주전이 있던 날
  let c5 = '', anyD = false;
  for (let d = 0; d < Math.min(day, TL_N); d++) { const n = +(D[d] || 0); if (n) anyD = true; }
  if (anyD) { for (let d = 0; d < TL_N; d++) { const n = d < day ? +(D[d] || 0) : 0; c5 += `<i class="tl-c ${n ? 'rs' : ''}"${n ? ` title="${esc(`${d + 1}경기 · ${tlDate(d)} · 휴식 ${n}명`)}"` : ''}></i>`; } rows.push(tlRow('휴식', c5)); }
  // ⑥ 선수별 결장 막대(남은 기간)
  const bars = hurt.slice(0, 4).map(p => { const g = S.inj[p.id].g, season = g >= 900, e = Math.min(TL_N, day + (season ? TL_N : g)), s0 = Math.min(day, TL_N - 1);
    return `<div class="tl-row tl-bar"><div class="tl-lab" title="${esc(p.name)}">${esc(p.name)}</div><div class="tl-cells"><b class="tl-b" style="grid-column:${s0 + 1}/${e + 1}" title="${esc(`${p.name} — ${S.inj[p.id].txt} · ${season ? '시즌 아웃' : `약 ${g}경기 결장(발표 기간)`}`)}">${esc(S.inj[p.id].txt)} · ${season ? '시즌 아웃' : `${g}경기`}</b></div></div>`; }).join('');
  const st = tlStats(S), sk = S.streak[u] || 0;
  const chips = [
    `<span class="tag ${sk > 0 ? 'good' : sk < 0 ? 'bad' : ''}">현재 ${sk > 0 ? sk + '연승' : sk < 0 ? -sk + '연패' : '—'}</span>`,
    st.known ? `<span class="tag">최근 10경기 ${st.w10}승 ${st.l10}패</span>` : '',
    st.known ? `<span class="tag">시즌 최장 ${st.bw}연승 · ${st.bl}연패</span>` : '',
    day < TL_N ? `<span class="tag">남은 ${TL_N - day}경기 · 홈 ${home} 원정 ${away}</span>` : '',
    day < TL_N ? `<span class="tag" style="border-color:var(--gold)">남은 백투백 ${b2bLeft}회</span>` : '',
    day < TL_N ? `<span class="tag blue">남은 전국 중계 ${tvLeft}경기</span>` : ''].filter(Boolean).join(' ');
  const legend = `<div class="small dim mt-8"><i class="tl-k w"></i>승 <i class="tl-k l"></i>패 <i class="tl-k fh"></i>홈 <i class="tl-k fa"></i>원정 <i class="tl-k b2b"></i>백투백 <i class="tl-k tv"></i>전국 중계 <i class="tl-k in2"></i>주요 선수 결장${anyD ? ' <i class="tl-k rs"></i>휴식' : ''}${st.known < Math.min(day, TL_N) ? ' · 회색 칸: 이전 세이브라 결과 기록 없음' : ''}</div>`;
  const now = day < TL_N ? `${day + 1}경기째 · ${tlDate(day)}` : '정규시즌 종료';
  return `<div class="card span-all tl"><h3>시즌 흐름 <span class="r small muted">${now} · 지난 경기 칸을 누르면 경기센터</span></h3><div class="tl-chips">${chips}</div><div class="tl-scroll"><div class="tl-in">${rows.join('')}${bars}</div></div>${legend}<div class="small dim mt-8">경기 일정·결과·부상 발표 기간은 공개 정보입니다. 휴식 판단은 감독이 하며, 몸 상태 수치는 표시하지 않습니다.</div></div>`;
}
function tlAfterRender() {   /* 좁은 화면: 가로로 스크롤되는 타임라인을 오늘 칸이 보이게 맞춘다(표시 위치만 바꾸며 상태는 건드리지 않는다) */
  const sc = document.querySelector('.tl-scroll'); if (!sc || sc.scrollWidth <= sc.clientWidth + 1) return;
  const now = sc.querySelector('.tl-c.now'); if (!now) return;
  sc.scrollLeft = Math.max(0, now.offsetLeft - sc.clientWidth * .6);
}
/* 월 단위 일정 달력 — 리그 '일정·결과' 탭. 우리 경기가 있는 날짜만 칸에 표시한다(게임 내 경기일은 2~3일 간격이라 달력 날짜는 dayDate 환산 값).
   읽기 전용. 필터(UI.cal, 세이브 아님): 상대 구단 / 전국 중계 / 백투백 / 홈 / 원정 — 맞지 않는 경기는 흐리게. */
const CAL_WD = ['일', '월', '화', '수', '목', '금', '토'], CAL_F = [['tv', '전국 중계'], ['b2b', '백투백'], ['home', '홈'], ['away', '원정']];
function calendarCard() {
  const S = G.S, u = G.user; if (u == null || !S || !S.sched || (G.phase !== 'reg' && G.phase !== 'po')) return '';
  const cal = UI.cal = UI.cal || { opp: '', f: '' }, Y0 = 2026 + G.year, day = Math.min(TL_N, S.day), R = S.tlR || '', log = {};
  for (const g of G.userLog) log[g.day] = g;
  const months = new Map(), info = [];
  for (let d = 0; d < TL_N; d++) {
    const [y, m, dd] = dayDate(Y0, d), g = rlGame(S, u, d); if (!g) continue; const isH = g[0] === u, opp = isH ? g[1] : g[0], b = rlB2B(S, u, d), tv = rlTVof(S, u, d);
    const hit = (!cal.opp || +cal.opp === opp) && (!cal.f || (cal.f === 'tv' && tv) || (cal.f === 'b2b' && b) || (cal.f === 'home' && isH) || (cal.f === 'away' && !isH));
    const o = { d, y, m, dd, isH, opp, b, tv, hit, past: d < day, ch: d < day ? R[d] : '' }; info.push(o); const k = y * 100 + m; if (!months.has(k)) months.set(k, { y, m, by: {} }); months.get(k).by[dd] = o;
  }
  const matched = info.filter(o => o.hit), left = matched.filter(o => !o.past).length, filt = !!(cal.opp || cal.f);
  const grid = [...months.values()].map(M => {
    const first = new Date(Date.UTC(M.y, M.m - 1, 1)).getUTCDay(), n = new Date(Date.UTC(M.y, M.m, 0)).getUTCDate();
    let cells = CAL_WD.map(w => `<i class="cl-h">${w}</i>`).join('') + '<i class="cl-e"></i>'.repeat(first);
    for (let dd = 1; dd <= n; dd++) {
      const o = M.by[dd]; if (!o) { cells += `<i class="cl-d"><s>${dd}</s></i>`; continue; }
      const res = o.past ? (o.ch === 'W' ? 'w' : o.ch === 'L' ? 'l' : 'n') : o.isH ? 'fh' : 'fa', lg = log[o.d], sc = lg ? `${o.isH ? lg.ph : lg.pa}:${o.isH ? lg.pa : lg.ph}` : '';
      const tip = `${o.d + 1}경기 · ${M.m}월 ${dd}일 · ${o.isH ? 'vs' : '@'} ${teamName(o.opp)}${o.b ? ' · 백투백' : ''}${o.tv ? ' · 전국 중계' : ''}${o.past ? (o.ch === 'W' ? ` · 승 ${sc}` : o.ch === 'L' ? ` · 패 ${sc}` : ' · 기록 없음') : ''}${o.d === DEADLINE_DAY ? ' · 트레이드 마감 무렵' : ''}${o.d === ALLSTAR_DAY ? ' · 올스타 휴식 무렵' : ''}`;
      cells += `<i class="cl-d cl-g ${res}${o.hit ? '' : ' off'}${o.d === day && G.phase === 'reg' ? ' now' : ''}${lg ? ' clk' : ''}" title="${esc(tip)}"${lg ? ` data-a="box" data-v="${o.d}" role="button" aria-label="${esc(tip)} — 경기센터 열기"` : ''}><s>${dd}</s><b>${o.isH ? '' : '@'}${ABBR[o.opp]}</b>${o.past && sc ? `<em>${sc}</em>` : ''}<u>${o.b ? '<span class="cl-b2b"></span>' : ''}${o.tv ? '<span class="cl-tv"></span>' : ''}${o.d === DEADLINE_DAY ? '<span class="cl-dl"></span>' : ''}${o.d === ALLSTAR_DAY ? '<span class="cl-as"></span>' : ''}</u></i>`;
    }
    return `<div class="cl-m"><div class="cl-t">${M.y}년 ${M.m}월</div><div class="cl-grid">${cells}</div></div>`;
  }).join('');
  const opts = `<option value="">상대 구단 전체</option>` + Array.from({ length: 30 }, (_, t) => t).filter(t => t !== u).sort((a, b) => teamName(a).localeCompare(teamName(b), 'ko')).map(t => `<option value="${t}" ${String(cal.opp) === String(t) ? 'selected' : ''}>${teamName(t)}</option>`).join('');
  const bar = `<div class="cl-bar"><select data-a="calopp" aria-label="상대 구단 필터">${opts}</select>${CAL_F.map(([k, l]) => btn(l, 'calf', { s: 1, v: k, p: cal.f === k })).join(' ')}${filt ? btn('필터 해제', 'calf', { s: 1, g: 1, v: '' }) : ''}<span class="small muted">${filt ? `조건에 맞는 경기 ${matched.length}경기 · 남은 ${left}경기` : `82경기 · 남은 ${info.filter(o => !o.past).length}경기`}</span></div>`;
  return `<div class="card span-all cal"><h3>일정 달력 <span class="r small muted">우리 경기가 있는 날만 표시 · 지난 경기 칸을 누르면 경기센터</span></h3>${bar}<div class="cl-wrap">${grid}</div>
    <div class="small dim mt-8"><i class="tl-k w"></i>승 <i class="tl-k l"></i>패 <i class="tl-k fh"></i>홈 <i class="tl-k fa"></i>원정 <span class="cl-b2b lg"></span>백투백 <span class="cl-tv lg"></span>전국 중계 <span class="cl-dl lg"></span>트레이드 마감 <span class="cl-as lg"></span>올스타 · 달력 날짜는 게임 내 경기일을 환산한 값이며 실제 NBA 일정이 아닙니다.</div></div>`;
}
