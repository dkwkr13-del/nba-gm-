'use strict';
/* 성격 세분화 (통합개발프롬프트 N01 '성격 차이'·F '숨겨진 성격과 심리의 정확한 값은 일반 UI에 노출하지 않는다', 룰_선수시스템 성격).
   - 기존 성격 축(ego·patience·loyalty·security·winning + 사회성 lead·temper)에 4축을 더했다(`chem.js` chTraits, 해시 계산·저장된 인물 기록이 있으면 같은 값 유지):
       work  성실·자기관리 — 프리시즌 캠프 몸 상태(성실할수록 잘 만들어 옴), 성실한 선수끼리 궁합(+)
       money 금전 지향   — 연장 협상 요구액(±5%), 에이전트의 '가장 중시하는 것' 설명, FA 경쟁 구단 선택(센 조건을 따라감)
       media 관심 욕구   — 소문·보도에 흔들리는 정도(기분 하락 1~3), 스포트라이트를 나눠야 하는 두 스타의 궁합(−), 면담 발언
       coach 지시 순응   — 출전 시간 면담의 요구 분과 타협 여지, 면담 첫 발언
   - 숨은 값은 점수·유형 이름으로 보여주지 않는다. 사건에서 드러난 '관찰 단서'만 원장 G.psObs[선수id] = [{k:'money+', d, y, src, txt}]에 남기고(선수당 최대 8건, 같은 해·같은 출처·같은 방향은 1건),
     선수 카드 '성향 관찰'에 날짜·출처와 함께 보여 준다. 같은 방향 단서가 2건 이상 쌓이면 '추정 경향'으로 말하고, 방향이 엇갈리면 엇갈린다고 말한다(단서는 우연일 수 있다).
   - 관찰은 우리 팀 선수(또는 우리가 직접 협상 중인 FA·재계약 대기 선수)에게만 쌓인다(우리가 직접 겪은 일). 난수를 쓰지 않는다(hrand/결정적 계산). */
const PS_WORD = { 'money+': '금액을 중시하는 편', 'money-': '금액보다 역할·팀을 먼저 보는 편', 'work+': '자기 관리가 철저한 편', 'work-': '몸·훈련 관리가 들쭉날쭉한 편', 'media+': '관심받는 것을 즐기는 편', 'media-': '조용히 지내는 편',
  'coach+': '코칭스태프 지시를 잘 따르는 편', 'coach-': '자기 방식을 고집하는 편' };
const PS_AX = [['money', '금전'], ['work', '자기 관리'], ['media', '관심'], ['coach', '지시 순응']], PS_MAX = 8;
function psObs(p, ax, dir, src, txt, force) {   // force: 우리가 직접 협상 중인 FA·재계약 대기 선수(소속은 아직 우리 팀이 아님)
  if (!G || G.user == null || !p || (p.team !== G.user && !force)) return false;
  G.psObs = G.psObs || {}; const L = G.psObs[p.id] = G.psObs[p.id] || [], k = ax + dir;
  if (L.some(o => o.k === k && o.y === G.year && o.src === src)) return false;
  L.push({ k, d: dateStr(), y: G.year, src, txt }); while (L.length > PS_MAX) L.shift(); return true;
}
function psExtLine(p, T) {
  if (T.money > .72) { psObs(p, 'money', '+', '연장 협상', '금액을 가장 큰 변수로 꼽았다'); return ' 선수는 금액이 가장 큰 변수라고 분명히 말했습니다.'; }
  if (T.money < .28) { psObs(p, 'money', '-', '연장 협상', '금액보다 역할과 팀 방향을 먼저 보겠다고 했다'); return ' 선수는 금액보다 역할과 팀 방향을 먼저 보겠다고 합니다.'; }
  return '';
}
function psMeetLine(p) {
  const T = chTraits(p);
  if (T.coach < .3) { psObs(p, 'coach', '-', '출전 시간 면담', '감독 구상과 자기 생각이 다르다고 말했다'); return ' 솔직히 감독님 구상과 제 생각이 다를 때가 많습니다.'; }
  if (T.coach > .8) { psObs(p, 'coach', '+', '출전 시간 면담', '감독 지시는 따르고 있다고 말했다'); return ' 감독님 지시는 따르고 있습니다. 다만 제 역할이 궁금합니다.'; }
  return '';
}
function psSummary(L) {   // 관찰 단서 → 축별 말(숫자 없음)
  const out = [];
  for (const [ax, name] of PS_AX) {
    const up = L.filter(o => o.k === ax + '+').length, dn = L.filter(o => o.k === ax + '-').length; if (!up && !dn) continue;
    if (up && dn) out.push(`${name}: 단서가 엇갈림(+${up}/−${dn}) — 아직 판단하기 이르다`);
    else { const k = ax + (up ? '+' : '-'), n = up || dn; out.push(n >= 2 ? `${name}: ${PS_WORD[k]} (추정 · 관찰 ${n}건)` : `${name}: ${PS_WORD[k]}일 수도 있다 (단서 1건)`); }
  }
  return out;
}
function psCard(p) {
  if (G.user == null || !p) return ''; const L = (G.psObs && G.psObs[p.id]) || [], mine = p.team === G.user; if (!L.length && !mine) return '';
  const sum = psSummary(L);
  return `<div class="card mt-10"><h3>성향 관찰 <span class="r small muted">사건에서 드러난 단서만 · 추정</span></h3>${L.length ? `${sum.map(s => `<div class="small">· ${esc(s)}</div>`).join('')}<table class="mt-6">${L.slice().reverse().map(o => `<tr><td class="dim small">${esc(o.d.slice(2))}</td><td class="small muted">${esc(o.src)}</td><td class="small">${esc(o.txt)}</td></tr>`).join('')}</table>` : '<div class="small muted">아직 관찰된 단서가 없습니다. 면담·연장 협상·프리시즌 캠프·라커룸 이야기에서 드러납니다.</div>'}
    <div class="small dim mt-6">성격 점수나 유형은 공개되지 않습니다. 단서는 우연일 수 있어 같은 방향이 쌓일수록 믿을 만해집니다.</div></div>`;
}
