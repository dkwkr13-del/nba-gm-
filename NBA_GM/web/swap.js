'use strict';
/* 1라운드 스왑 권리 거래 (2026-12-19 사용자 승인 "드래프트 재밌는 로직" 5번)
   ─ 실제 트레이드에는 "○○년 1라운드 지명권을 맞바꿀 권리(스왑)"가 자주 들어간다(예: 2013 브루클린–보스턴 트레이드의 2017 스왑).
     권리를 가진 팀(holder)은 드래프트 때 자기 1R과 상대(granter) 1R 중 더 높은 순번을 갖는다. 판정은 picks.js resolveDraftPicks 3) 스왑 그대로.
   ─ 지금까지는 실제 데이터에 있던 스왑만 처리했다. 이제 우리–AI 트레이드 협상에서 새 스왑을 주고받을 수 있다.
     조건: 다음 드래프트 다음 해부터 4년(D+1~D+4), 두 팀 모두 그해 자기 1R을 갖고 있어야 하고, 같은 해 두 팀 사이 스왑이 이미 있으면 안 된다.
     스왑만 단독으로 한쪽의 대가가 될 수는 없다(선수·지명권·현금 중 하나와 같이 — 게임 단순화).
   ─ AI 가치: 받는 팀 = E[max(0, 상대 1R 가치 − 자기 1R 가치)], 순번은 aiPickVal과 같은 투영(현재 전력 → 먼 해일수록 평균)·해마다 0.92 할인.
     내주는 팀은 그 1.1배를 손해로 본다(설계 추정). 숨은 값은 화면에 내지 않는다. 난수 미사용. */
const SW_YRS = 4;
const swYears = () => { const D = draftYearNow(); return [...Array(SW_YRS).keys()].map(i => D + 1 + i); };
const swOwn1 = (t, y) => (G.picks || []).some(k => k.y === y && k.rd === 1 && k.orig === t && k.own === t && !k.cur);
const swExists = (y, a, b) => (G.pickSwaps || []).some(s => s.y === y && ((s.holder === a && s.granters.includes(b)) || (s.holder === b && s.granters.includes(a))));
const swList = d => (d && d.sw) || [];
const swParties = (it, uT, aT) => it.dir === 'get' ? [uT, aT] : [aT, uT];   /* [holder, granter] */
function swErr(uT, aT, sw) {
  const Y = swYears(), seen = new Set();
  for (const it of sw) { if (!Y.includes(it.y)) return `${it.y} 스왑: ${Y[0]}~${Y[Y.length - 1]}년 1라운드만 스왑 권리를 만들 수 있습니다.`; if (seen.has(it.y)) return `${it.y} 스왑은 한 번만 넣을 수 있습니다.`; seen.add(it.y);
    if (!swOwn1(uT, it.y) || !swOwn1(aT, it.y)) return `${it.y} 스왑: 두 팀 모두 그해 자기 1라운드 지명권을 갖고 있어야 합니다.`;
    if (swExists(it.y, uT, aT)) return `${it.y}년에는 두 팀 사이 스왑 권리가 이미 있습니다.`; }
  return null;
}
function swVal(t, h, g, y) {   /* t 관점 가치(받는 팀 기준 양수) */
  const yo = Math.max(0, y - draftYearNow()), w = Math.min(.85, .15 + .2 * yo), sd = 2.5 + 2.5 * yo, pj = x => projSlot(x) * (1 - w) + 15.5 * w, ph = pj(h), pg = pj(g);
  const nd = (s, m) => Math.exp(-((s - m) ** 2) / (2 * sd * sd)); let v = 0, W = 0;
  for (let a = 1; a <= 30; a++) for (let b = 1; b <= 30; b++) { const ww = nd(a, ph) * nd(b, pg); W += ww; if (b < a) v += ww * (slotVal(b) - slotVal(a)); }
  v /= W; const mul = typeof plPickMul === 'function' ? plPickMul(t) : (teamMode(t) === 'rebuild' ? 1.3 : teamMode(t) === 'contend' ? .75 : 1); return v * mul * Math.pow(.92, yo);
}
/* 협상 상대(AI t)의 손익: 받으면 +, 내주면 −1.1배 */
function swGain(t, d, uT) { let s = 0; for (const it of swList(d)) { const [h, g] = swParties(it, uT, t); s += h === t ? swVal(t, h, g, it.y) : -1.1 * swVal(t, h, g, it.y); } return s; }
const swName = (it, uT, aT) => { const [h, g] = swParties(it, uT, aT); const nm = t => t == null ? '상대' : ABBR[t]; return `${it.y} 1R 스왑 권리(${nm(h)}가 ${nm(g)} 1R과 맞바꿀 수 있음)`; };
function swApply(uT, aT, d) { for (const it of swList(d)) { const [h, g] = swParties(it, uT, aT); (G.pickSwaps = G.pickSwaps || []).push({ y: it.y, holder: h, granters: [g], src: 'trade', d: dateStr() }); } }
/* 트레이드 화면 카드 */
function swCard(aT, L = []) {   /* L: 화면에서 고른 스왑 [{y, dir}] (app.js가 넘김) */
  if (typeof draftYearNow !== 'function') return ''; const u = me(), on = (y, dir) => L.some(x => x.y === y && x.dir === dir);
  const rows = swYears().map(y => { const ok = swOwn1(u, y) && swOwn1(aT, y) && !swExists(y, u, aT);
    return `<div class="small row g6 fx-c">${y} 1R ${ok ? `<button class="btn s ${on(y, 'get') ? 'p' : ''}" data-a="tsw" data-v="${y}" data-k="get">우리가 받기</button><button class="btn s ${on(y, 'give') ? 'p' : ''}" data-a="tsw" data-v="${y}" data-k="give">우리가 주기</button>` : '<span class="dim">불가 — 한쪽에 그해 자기 1라운드 지명권이 없거나 이미 스왑이 있음</span>'}</div>`; }).join('');
  return `<div class="card mt-12"><h3>1라운드 스왑 권리 <span class="r small muted">받은 팀이 두 1R 중 높은 순번을 갖는다</span></h3>${rows}${L.length ? `<div class="small gold mt-6">고른 스왑: ${L.map(x => `${x.y} 1R ${x.dir === 'get' ? '우리가 받음' : '우리가 줌'}`).join(' · ')}</div>` : ''}<div class="small dim mt-4">스왑만으로는 한쪽 대가가 될 수 없습니다(선수·지명권·현금과 함께).</div></div>`;
}
