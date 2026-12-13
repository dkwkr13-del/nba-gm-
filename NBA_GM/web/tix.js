'use strict';
/* 입장권 가격(우리 구단). finance.js 다음에 로드. 주 난수 미사용, 경기 결과·능력치 영향 없음.
   - 가격 수준 6단계(리그 평균 대비 80~135%). 바꾸면 그날부터 반영되고, 시즌 입장권 수입은 날마다의 효과를 평균해 정산한다.
   - 관중 수요 = finance.js 입장권 식과 같은 요소(팬 여론·승률·경기장 시설). 기본 가격일 때 좌석 점유율 = 0.97 × 수요^0.6 (평균 팀 97%, 실제 NBA 평균 약 96%·하위 팀 80%대).
     가격을 올리면 잠재 수요가 가격^-1.3로 줄어든다(설계 추정). 매진 팀은 올려도 좌석이 차서 수입이 늘고, 빈자리가 많은 팀은 올리면 관중이 줄어 수입도 준다.
   - 경기 당일 매점·주차 등은 '굿즈·기타' 수입의 35%로 보고 관중 수에 비례(설계 추정).
   - 팬 여론: 정규시즌 하루마다 −(가격−1)×0.11 → 20% 올리면 시즌 동안 약 −1.8, 20% 내리면 약 +1.8.
   - AI 구단은 기본 가격(수요에 맞춘 리그 표준)을 쓴다. */
const TIX_LV = [.8, .9, 1, 1.1, 1.2, 1.35], TIX_E = 1.3, TIX_OTH = .35, TIX_FAN = .11;
const tixLv = () => (G.fin && G.fin.tix) || 1;
function tixDem(fan, g, Ea) { return (.65 + .7 * fan / 100) * (.8 + .4 * g) * (1 + .04 * Ea); }
function tixMul(x, dem) { const L0 = .97 * Math.pow(Math.max(.2, dem), .6), a0 = Math.min(1, L0), a = Math.min(1, L0 * Math.pow(x, -TIX_E)); return { rev: x * a / a0, att: a, att0: a0 }; }
function tixNow() { const t = me(), r = G.S && G.S.rec ? G.S.rec[t] : [0, 0], g = r[0] + r[1] ? r[0] / (r[0] + r[1]) : .5; return tixDem(G.metrics.fan, g, typeof facE === 'function' ? facE(t, 'arena') : 0); }
function tixDay() {   /* finDay 다음: 오늘 가격의 수입·관중 효과를 표본에 더하고 팬 여론 반영 */
  const f = G.fin; if (!f || G.user == null || G.phase !== 'reg' || !G.S) return; const c = f.cur; if (c.tixD === G.S.day) return; c.tixD = G.S.day;
  const x = tixLv(), m = tixMul(x, tixNow()); c.tR = (c.tR || 0) + m.rev; c.tA = (c.tA || 0) + m.att / m.att0; c.tAt = (c.tAt || 0) + m.att; c.tN = (c.tN || 0) + 1;
  if (x !== 1) G.metrics.fan = clamp(G.metrics.fan - (x - 1) * TIX_FAN, 0, 100);
}
function tixAdj(f, fan, g, Ea) {   /* finStatement(우리 구단)용 배율: 시즌 표본 평균, 표본이 없으면 지금 가격 기준 추정 */
  const c = f.cur; if (c.tN) return { gate: c.tR / c.tN, oth: 1 + TIX_OTH * (c.tA / c.tN - 1), att: c.tAt / c.tN };
  const m = tixMul(tixLv(), tixDem(fan, g, Ea)); return { gate: m.rev, oth: 1 + TIX_OTH * (m.att / m.att0 - 1), att: m.att };
}
function tixSet(v) {
  const x = +v; if (!TIX_LV.includes(x)) return { ok: false, msg: '가격 수준을 고르세요.' }; const f = ensureFin(); if (!f) return { ok: false, msg: '구단이 없습니다.' }; if (G.over) return { ok: false, msg: '더 이상 단장이 아닙니다.' };
  const old = tixLv(); if (old === x) return { ok: false, msg: '이미 그 가격입니다.' }; f.tix = x; const m = tixMul(x, tixNow());
  finLog('tix', `입장권 가격 ${Math.round(old * 100)}% → ${Math.round(x * 100)}%`); if (Math.abs(x - old) >= .2) say(`[구단] 입장권 가격을 리그 평균의 ${Math.round(x * 100)}%로 ${x > old ? '올렸습니다' : '내렸습니다'}`, 'news');
  return { ok: true, msg: `입장권 가격을 리그 평균의 ${Math.round(x * 100)}%로 정했습니다. 지금 수요라면 좌석 점유율 약 ${Math.round(m.att * 100)}%입니다.` };
}
function tixHtml() {
  const f = ensureFin(); if (!f || G.user == null) return ''; const x = tixLv(), d = tixNow(), c = f.cur;
  const row = v => { const m = tixMul(v, d); return `<tr class="${v === x ? 'me' : ''}"><td>${Math.round(v * 100)}%${v === 1 ? ' (기본)' : ''}</td><td class="r">${Math.round(m.att * 100)}%</td><td class="r ${m.rev > 1.005 ? 'good' : m.rev < .995 ? 'bad' : 'dim'}">${m.rev >= 1 ? '+' : ''}${Math.round((m.rev - 1) * 100)}%</td><td class="r small">${v === 1 ? '–' : (v > 1 ? '−' : '+') + (Math.abs(v - 1) * TIX_FAN * 82).toFixed(1)}</td><td class="r">${v === x ? '<span class="gold">지금</span>' : `<button class="btn s" data-a="tixset" data-v="${v}">정하기</button>`}</td></tr>`; };
  return `<div class="card mb-12"><h3>입장권 가격 <span class="r small muted">${c.tN ? `이번 시즌 평균 좌석 점유율 ${Math.round(c.tAt / c.tN * 100)}%` : `지금 수요 기준 점유율 ${Math.round(tixMul(x, d).att * 100)}%`}</span></h3>
  <table><tr><th>가격(리그 평균 대비)</th><th class="r">예상 점유율</th><th class="r">입장권 수입</th><th class="r">시즌 팬 여론</th><th></th></tr>${TIX_LV.map(row).join('')}</table>
  <div class="small muted mt-6">팬 여론·성적·경기장 시설로 수요가 정해집니다. 매진되는 팀은 올려도 좌석이 차지만, 빈자리가 많은 팀은 올리면 관중과 수입이 함께 줄어듭니다. 매점·주차 수입도 관중 수를 따라갑니다. 수요 반응 크기는 설계 추정입니다.</div></div>`;
}
