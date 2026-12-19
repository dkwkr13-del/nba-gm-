'use strict';
/* 선수단 한눈에 보기 (통합개발프롬프트 F.1 '로스터/뎁스차트', 숨은 값 노출 금지).
   - 선수단 화면 '계약·구성' 탭(2026-12-19 명단과 분리). 읽기 전용: 게임 상태를 읽어 그릴 때마다 계산하고 아무것도 쓰지 않는다.
   - ① 칩: 인원·평균 나이·페이롤(택스선 대비)·부상·올해 계약 만료·신인 계약 ② 포지션·나이 구성 막대
     ③ 계약 보드 — 행=선수(추정 OVR 순), 열=앞으로 5시즌. 막대 = 남은 계약 기간, 빗금 = 팀 옵션 해(우리 결정), 아래 줄 = 시즌별 확정 계약 합계.
   - 계약(연봉·잔여 연수·옵션)은 공개 정보. 추정 OVR은 기존 표와 같은 스카우트 추정치. 최근 경기 폼은 경기별 기록을 저장하지 않아 넣지 않았다(가짜 값 금지). */
const OV_COLS = 5;
function ovPosKind(p) { const t = String(posKo(p)).split(/[-\/ ,]/)[0]; return /C$/.test(t) ? 'C' : /F$/.test(t) ? 'F' : 'G'; }   // 첫 표기 기준: PG·SG·G→가드, SF·PF·F→포워드, C→센터
function ovBar(label, n, tot) { return `<div class="ovb"><span class="small muted">${label}</span><div class="bar"><i style="width:${tot ? Math.round(n / tot * 100) : 0}%"></i></div><b>${n}</b></div>`; }
function glanceCard() {
  const u = me(); if (u == null || !G.teams[u]) return '';
  const R = G.teams[u].slice().sort((a, b) => b.est - a.est), S = G.S, Y = G.year, live = G.phase === 'reg' || G.phase === 'po';
  const pay = payroll(u), tax = P.TAX * price(Y), over = pay - tax, avgAge = R.length ? R.reduce((a, p) => a + p.age, 0) / R.length : 0;
  const hurt = live && S ? R.filter(p => S.inj[p.id]) : [], exp = R.filter(p => p.years <= 1), rk = R.filter(p => p.rookie);
  const chips = [`<span class="tag">${R.length}명</span>`, `<span class="tag">평균 ${avgAge.toFixed(1)}세</span>`,
    `<span class="tag ${over > 0 ? 'bad' : ''}">페이롤 ${mon(pay)} · ${over > 0 ? '택스선 ' + mon(over) + ' 초과' : '택스선까지 ' + mon(-over)}</span>`,
    hurt.length ? `<span class="tag bad">부상 ${hurt.length}명</span>` : '', exp.length ? `<span class="tag" style="border-color:var(--gold)">${live ? '이번 시즌 뒤' : '올해'} 계약 만료 ${exp.length}명</span>` : '',
    rk.length ? `<span class="tag blue">신인 계약 ${rk.length}명</span>` : ''].filter(Boolean).join(' ');
  const pc = { G: 0, F: 0, C: 0 }; for (const p of R) pc[ovPosKind(p)]++;
  const ag = [['24세 이하', R.filter(p => p.age <= 24).length], ['25–29세', R.filter(p => p.age >= 25 && p.age <= 29).length], ['30세 이상', R.filter(p => p.age >= 30).length]];
  const bars = `<div class="ovg"><div><div class="bh small muted">포지션(공개 표기 기준)</div>${ovBar('가드', pc.G, R.length)}${ovBar('포워드', pc.F, R.length)}${ovBar('센터', pc.C, R.length)}</div>
    <div><div class="bh small muted">나이 구성</div>${ag.map(([l, n]) => ovBar(l, n, R.length)).join('')}</div></div>`;
  // 계약 보드
  const head = `<div class="ov-row ov-head"><div class="ov-nm"></div><div class="ov-cells">${Array.from({ length: OV_COLS }, (_, k) => `<span>${seasonLabel(Y + k)}</span>`).join('')}</div></div>`;
  const rows = R.map(p => {
    const n = Math.max(0, Math.min(OV_COLS, p.years)), ij = live && S && S.inj[p.id], opts = (p.opt || []).filter(o => o[1] === 'TO').map(o => o[0] - Y).filter(k => k >= 0 && k < n);
    const segs = n ? Array.from({ length: n }, (_, k) => `<i class="ov-s${opts.includes(k) ? ' to' : ''}" style="grid-column:${k + 1}" title="${esc(`${p.name} · ${seasonLabel(Y + k)} · ${mon(p.sal)}${opts.includes(k) ? ' · 팀 옵션(우리 결정)' : ''}`)}">${k === 0 || k === n - 1 ? mon(p.sal) : ''}</i>`).join('') : `<i class="ov-none">계약 없음</i>`;
    return `<div class="ov-row"><div class="ov-nm clk" data-a="player" data-v="${p.id}" tabindex="0" role="button"><b>${esc(p.name)}</b> <span class="small dim">${posKo(p)} · ${p.age}세${ij ? ` · <span class="bad">🩹${esc(ij.txt)}</span>` : ''}${p.rookie ? ' · 신인' : ''}</span></div><div class="ov-cells">${segs}</div></div>`;
  }).join('');
  const sums = Array.from({ length: OV_COLS }, (_, k) => R.filter(p => p.years > k).reduce((a, p) => a + p.sal, 0));
  const foot = `<div class="ov-row ov-foot"><div class="ov-nm small muted">확정 계약 합계</div><div class="ov-cells">${sums.map(s => `<span>${s > 0 ? mon(s) : '—'}</span>`).join('')}</div></div>`;
  return `<div class="card ov"><h3>선수단 한눈에 <span class="r small muted">${seasonLabel(Y)} · 계약은 공개 정보</span></h3><div class="tl-chips">${chips}</div>${bars}
    <div class="ov-board">${head}${rows}${foot}</div>
    <div class="small dim mt-8">막대는 남은 계약 기간(연봉 동일 가정), 빗금은 팀 옵션 해입니다. 합계에는 데드캡·드래프트 권리·투웨이가 들어 있지 않습니다. OVR은 스카우트 추정치이며 이 카드에는 표시하지 않았습니다.</div></div>`;
}
