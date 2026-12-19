'use strict';
/* 특기 40종 (2026-12-19, 사용자 승인 "여태말한거 다넣어줘") — 능력치 숫자로는 안 보이는 장기를 스카우트 말투로.
   - 등급: 능숙 · 뛰어남 · 리그 정상급(메달 그림 없음).
   - 실제 선수: 실제 기록 기준(자격 있는 선수 중 상위 25% · 10% · 3%)을 넘은 경우만 붙는다(data/tools/build_ratings2.py → realdata.js sk).
     p.sk = { 코드: [등급, 백분위, 근거 값…] } — 근거 라벨은 아래 SK_DEF.
   - 생성 선수: 연결된 세부 능력치 평균으로 같은 비율이 나오게 붙인다(주 난수 미사용, hrand).
   - 경기 효과(engine.js pxSkAdj): 실력을 공짜로 더하지 않는다. 같은 슛 안에서 상황별로 나눠 준다 —
     캐치앤슛 특기는 패스 받고 쏘는 3점에 +, 드리블 3점에 −(그 선수 시도 비율로 맞춰 시즌 기대 3P%는 그대로).
     림 마무리 ↔ 중거리, 속공 엔진 ↔ 하프코트도 같은 방식. 나머지 특기는 능력치·성향이 이미 경기에 반영하므로 설명용이다.
   - OVR: 식(능력치) + 숨은 기여 그대로. 특기는 숨은 기여 중 일부를 설명할 뿐 OVR을 바꾸지 않는다(skHidCard 설명).
   - 성장·쇠퇴(skGrow, 오프시즌): 연결 능력치가 4 이상 오르면 한 단계 오르거나 새로 따고, 4 이상 내리면 한 단계 내린다. 운동능력에 묶인 특기가 나이와 함께 먼저 빠진다.
   - 유망주: 스카우트 보고서가 쌓일수록 하나씩 드러난다.
   - 신체 조건(키·몸무게·윙스팬)은 어떤 특기 기준에도 들어가지 않는다. */
const SK_TIER = ['', '능숙', '뛰어남', '리그 정상급'];
const SK_GRP = { sht: '슈팅', fin: '마무리', pm: '플레이메이킹', def: '수비·리바운드', men: '멘탈·영향력' };
/* 코드: [묶음, 이름, [[근거 라벨, 단위]…], 연결 능력치, 운동능력 특기] — 단위: % = 백분율, pp = %p, '' = 그대로 */
const SK_DEF = {
  S1: ['sht', '캐치앤슛 저격수', [['캐치앤슛 3P%', '%'], ['캐치앤슛 3PA/36', '']], ['three', 'offball']],
  S2: ['sht', '풀업 슈터', [['풀업 3P%', '%'], ['풀업 3PA/36', '']], ['three', 'handle']],
  S3: ['sht', '3점 볼륨 슈터', [['3PA/36', ''], ['3P%', '%']], ['three']],
  S4: ['sht', '코너 스페셜리스트', [['코너 3P%', '%']], ['three']],
  S5: ['sht', '중거리 장인', [['10ft~3점 안 야투율', '%']], ['mid']],
  S6: ['sht', '자유투 명사수', [['자유투%', '%']], ['ft']],
  S7: ['sht', '스팟업 슈터', [['스팟업 득점/공격', '']], ['three', 'offball']],
  S8: ['sht', '오프스크린 슈터', [['오프스크린 득점/공격', '']], ['offball', 'three']],
  F1: ['fin', '림 마무리', [['림 근처(0~3ft) 야투율', '%']], ['layup', 'dunk']],
  F2: ['fin', '덩커', [['덩크/36분', '']], ['dunk', 'vert'], 1],
  F3: ['fin', '앤드원 메이커', [['앤드원/36분', '']], ['str', 'layup']],
  F4: ['fin', '드라이브 마무리', [['드라이브 야투율', '%'], ['드라이브/36분', '']], ['layup', 'acc']],
  F5: ['fin', '파울 유도', [['자유투 시도/야투 시도', '']], ['str', 'acc']],
  F6: ['fin', '포스트 장인', [['포스트업 득점/공격', '']], ['postc', 'hook']],
  F7: ['fin', '근거리 터치', [['3~10ft 야투율', '%']], ['close']],
  F8: ['fin', '컷 마무리', [['컷 득점/공격', '']], ['offball', 'layup']],
  F9: ['fin', '풋백', [['풋백 득점/공격', '']], ['oreb', 'vert'], 1],
  P1: ['pm', '플로어 제너럴', [['AST%', ''], ['TOV%', '']], ['pass', 'biq']],
  P2: ['pm', '픽앤롤 지휘관', [['픽앤롤 볼 핸들러 득점/공격', '']], ['pass', 'handle']],
  P3: ['pm', '아이솔레이션 해결사', [['아이솔레이션 득점/공격', '']], ['handle', 'mid']],
  P4: ['pm', '드라이브 앤 킥', [['드라이브 중 패스 비율', '%'], ['드라이브/36분', '']], ['pass', 'spdball']],
  P5: ['pm', '볼 안전', [['TOV%', ''], ['USG%', '']], ['handle', 'biq']],
  P6: ['pm', '롤맨', [['롤맨 득점/공격', '']], ['offball', 'dunk']],
  P7: ['pm', '속공 엔진', [['속공 득점/공격', '']], ['spd', 'spdball'], 1],
  P8: ['pm', '찬스 메이커', [['잠재 어시스트/36분', '']], ['pass']],
  D1: ['def', '림 프로텍터', [['림 근처 상대 야투율 차(기대 대비)', 'pp']], ['intd', 'blk'], 1],
  D2: ['def', '블록 장인', [['BLK%', '']], ['blk', 'vert'], 1],
  D3: ['def', '스틸 사냥꾼', [['STL%', '']], ['stl', 'lat'], 1],
  D4: ['def', '손질 장인', [['디플렉션/36분', '']], ['stl', 'lat'], 1],
  D5: ['def', '락다운 수비수', [['상대 야투율 차(기대 대비)', 'pp']], ['perim', 'lat'], 1],
  D6: ['def', '슛 견제', [['슛 견제/36분', '']], ['hus', 'intd'], 1],
  D7: ['def', '차지 유도', [['차지 유도/36분', '']], ['diq']],
  D8: ['def', '공격 리바운더', [['ORB%', '']], ['oreb']],
  D9: ['def', '수비 리바운더', [['DRB%', '']], ['dreb']],
  D10: ['def', '박스아웃', [['박스아웃/36분', '']], ['str', 'dreb']],
  M1: ['men', '철인', [['최근 3시즌 경기 수', ''], ['경기당 출전', '']], ['sta'], 1],
  M2: ['men', '허슬', [['루즈볼 확보/36분', '']], ['hus'], 1],
  M3: ['men', '수비 지휘관', [['D-LEBRON', '']], ['diq']],
  M4: ['men', '공격 엔진', [['O-LEBRON', '']], ['biq']],
  M5: ['men', '승리 기여', [['온·오프 득실차/100', '']], ['biq', 'diq']]
};
const SK_CODES = Object.keys(SK_DEF);
/* 생성 선수 기준: 연결 능력치 평균 → 실제 선수와 비슷한 비율(상위 25/10/3%)이 되게 잡은 문턱(실제 선수 능력치 분포 기준 설계값) */
const SK_CUT = [79, 85, 91];
function skLinked(p, c) { const L = SK_DEF[c][3]; return p.at ? L.reduce((a, k) => a + p.at[RT_IX[k]], 0) / L.length : null; }
function skCalc(p) {   /* 생성 선수: 지금 능력치로 계산(저장하지 않음 — 화면에서 불러도 상태가 바뀌지 않게). 오프시즌 skGrow가 처음 고정한다 */
  const o = {}; if (!p.at) return o;
  for (const c of SK_CODES) { const m = skLinked(p, c) + (hrand('skg', p.id, c) - .5) * 4; const t = m >= SK_CUT[2] ? 3 : m >= SK_CUT[1] ? 2 : m >= SK_CUT[0] ? 1 : 0; if (t) o[c] = [t]; }
  return o;
}
function skOf(p) { return !p ? {} : p.sk || skCalc(p); }
function skTier(p, c) { const v = skOf(p)[c]; return v ? v[0] : 0; }
/* 유망주(NBA 경기 기록 없는 지명 전 선수): 스카우트 보고서 수만큼만 드러난다 */
function skHidden(p) { return p && p.team == null && !p.real && !(p.ss && p.ss.g) && !(p.pros && p.drafted) && (p.age || 30) <= 23; }
function skVisible(p) {
  const all = Object.keys(skOf(p)); if (!skHidden(p)) return all;
  const n = typeof curReports === 'function' ? curReports(p).length : 0;
  return all.sort((a, b) => hrand('skv', p.id, a) - hrand('skv', p.id, b)).slice(0, Math.min(all.length, n));
}
/* 엔진용 요약: [캐치앤슛−풀업, 림−중거리, 속공] 등급 차 */
function skEng(p) {
  const s = skOf(p); if (!s) return null; const t = c => s[c] ? s[c][0] : 0;
  const a = Math.max(t('S1'), t('S7')) - t('S2'), b = Math.max(t('F1'), t('F4')) - t('S5'), f = t('P7');
  return a || b || f ? [a, b, f] : null;
}
/* 오프시즌 성장·쇠퇴 */
function skGrow() {   /* 실제 선수(특기가 고정된 선수)만: 기준값(지난 판정 때 연결 능력치)과 비교해 ±4면 한 단계. 생성 선수는 skCalc가 지금 능력치를 그대로 따른다 */
  const all = []; for (const t in G.teams) all.push(...G.teams[t]); for (const p of G.fa || []) all.push(p);
  for (const p of all) {
    if (!p.sk) continue; if (!p.at && typeof rtSync === 'function') rtSync(p); if (!p.at) continue; const s = p.sk;
    const B = typeof p.skB === 'string' && p.skB.length === SK_CODES.length ? p.skB.split('') : null, nb = [];   /* 기준값: 코드 순서대로 한 글자씩(세이브 크기를 줄이려고 정수를 문자 하나로) */
    SK_CODES.forEach((c, i) => {
      const m = skLinked(p, c), b0 = B ? B[i].charCodeAt(0) - 32 : null; let keep = b0;
      if (b0 == null) keep = m;
      else { const d = m - b0, t0 = s[c] ? s[c][0] : 0;
        if (d >= 4 && t0 < 3 && m >= SK_CUT[t0] - 2) { s[c] = [t0 + 1]; keep = m; if ((p.team != null && p.team === G.user) || t0 + 1 === 3) say(`${p.name} 새 특기: ${SK_DEF[c][1]}(${SK_TIER[t0 + 1]})`, 'news'); }
        else if (d <= -4 && t0 > 0) { if (t0 === 1) delete s[c]; else s[c] = [t0 - 1]; keep = m; if (p.team != null && p.team === G.user && SK_DEF[c][4]) say(`${p.name} 특기 약화: ${SK_DEF[c][1]}${t0 === 1 ? ' 사라짐' : ' → ' + SK_TIER[t0 - 1]} (운동능력 하락)`, 'news'); } }
      nb.push(String.fromCharCode(32 + clamp(Math.round(keep), 0, 99)));
    });
    p.skB = nb.join('');
  }
}
/* 실제 기록 근거(카드 표시용): 세이브에는 [등급, 백분위]만 두고 근거 값은 REALDATA에서 찾는다 */
let SK_EV = null;
function skEv(p, c) {
  if (!p || !p.real || typeof REALDATA === 'undefined') return null;
  if (!SK_EV) { SK_EV = {}; const add = d => { if (d && d.sk) SK_EV[d.bbr || d.n] = d.sk; }; for (const t of Object.values(REALDATA.teams || {})) (t.players || []).forEach(add); (REALDATA.fa || []).forEach(add); }
  const r = SK_EV[p.real.bbr || p.name]; return r && r[c] ? r[c].slice(2) : null;
}
/* 특기가 설명하는 숨은 기여(OVR 환산, 표시용 — OVR은 바뀌지 않는다). 계수는 실제 선수 숨은 기여를 특기 등급 합으로 회귀(음수 없음) */
const SK_IRB = .057;   /* 실제 선수 462명: 숨은 기여 = 0.057 × 특기 등급 합 − 0.5 (상관 0.18 — 능력치가 이미 대부분을 잡는다) */
function skIrPart(p) { const s = skOf(p); const n = Object.values(s).reduce((a, v) => a + v[0], 0); const ir = p.ir || 0; return ir > 0 ? Math.min(ir, n * SK_IRB) : 0; }
function skCard(p) {
  const s = skOf(p), vis = skVisible(p), hid = skHidden(p);
  if (!vis.length) return hid ? `<div class="small muted">특기: 스카우트 보고서가 쌓이면 드러납니다.</div>` : `<div class="small muted">눈에 띄는 특기가 없습니다.</div>`;
  const by = {}; for (const c of vis) (by[SK_DEF[c][0]] = by[SK_DEF[c][0]] || []).push(c);
  const fmtV = (v, u) => v == null ? '-' : u === '%' ? v.toFixed(1) + '%' : u === 'pp' ? (v > 0 ? '+' : '') + v.toFixed(1) + '%p' : String(v);
  const rows = Object.keys(SK_GRP).filter(g => by[g]).map(g => `<div class="small mt-6"><b>${SK_GRP[g]}</b> ${by[g].sort((a, b) => s[b][0] - s[a][0]).map(c => {
    const v = s[c], e = v.length > 2 ? v.slice(2) : skEv(p, c), ev = e ? SK_DEF[c][2].map(([l, u], i) => `${l} ${fmtV(e[i], u)}`).join(' · ') + (v[1] != null ? ` · 자격 선수 중 상위 ${100 - v[1]}%` : '') : v[1] != null ? `실제 기록 기준 · 자격 선수 중 상위 ${100 - v[1]}%` : '능력치로 판단(실제 기록 없음)';
    return `<details class="skd"><summary>${esc(SK_DEF[c][1])} <span class="muted">${SK_TIER[v[0]]}</span></summary><div class="small dim">${esc(ev)}</div></details>`; }).join('')}</div>`).join('');
  const part = skIrPart(p);
  return `${rows}${hid && vis.length < Object.keys(s).length ? '<div class="small muted mt-6">스카우트가 더 지켜보면 특기가 더 드러날 수 있습니다.</div>' : ''}${part > .3 ? `<div class="small dim mt-6">특기가 능력치 밖 기여 중 약 ${part.toFixed(1)}점을 설명합니다(OVR은 그대로).</div>` : ''}`;
}
