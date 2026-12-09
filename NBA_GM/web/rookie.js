'use strict';
/* 루키 계약 후속: 수상·선정 이력, 3·4년차 팀 옵션(우리 결정), 루키 맥스 연장(DRPE)
   룰: 드래프트_드래프트데이 4-1(1라운드 2+2, 팀 옵션 3·4년차, 옵션 포기 시 제한 FA 자격, 루키 맥스 연장·최대 5년)·룰_CBA재정 §79(A 구조·B 지정 루키 연장 25%/30%·C 타이밍 7/1~10/15)
   ─ 이력(p.hon): 게임 내 시즌 기록으로만 쌓는다(올스타 선정 pickAllstar, 시즌 종료 awards: MVP·DPOY·올-NBA 3팀). 올-NBA는 MVP와 같은 공개 성적 점수 상위 15명(1·2·3팀 5명씩, 포지션 무시)의 단순화 선정이다. 실제 NBA 과거 이력은 데이터가 없어 반영하지 않는다.
   ─ 팀 옵션: 1라운드 지명자는 4년 계약(1~2년차 보장, 3·4년차 팀 옵션). 우리 선수는 오프시즌에 행사/포기를 직접 정한다(소식함, 기본안=행사 또는 추정 64 미만이면 포기). 포기하면 FA 풀로 나간다(제한 FA 매칭권은 미구현).
   ─ 루키 연장(DRPE): 1라운드 지명자의 3번째 시즌이 끝난 오프시즌~프리시즌(7/1~10/15 창구의 단순화). 연봉 상한 캡의 25%, 지정 자격(올-NBA 1회·MVP·DPOY·올스타 2회 이상)이면 5년까지, 올-NBA 1팀 2회 또는 MVP면 30%.
     선수 요구액은 시장가 기반 숨은 값(화면은 에이전트 요구 범위만). 합의하면 현 계약 종료 후 p.ext로 적용. */
const DRPE_STD = .25, DRPE_DES = .30;
const honOf = p => p.hon || (p.hon = { as: 0, mvp: 0, dpoy: 0, a1: 0, a2: 0, a3: 0, y: [] });
function honorsAS(sel) { for (const id of [...sel.E, ...sel.W]) { const p = findPlayer(id); if (p) { const h = honOf(p); h.as++; h.y.push({ y: G.year, k: 'as' }); } } }
function honorsSeason(aw) {
  if (G.honY === G.year) return; G.honY = G.year; const S = G.S; if (!S) return;
  const pl = allPlayers().filter(p => p.ss && p.ss.g >= 40 && S.rec[p.team]), ppg = p => p.ss.pts / p.ss.g, sc = p => ppg(p) + (p.ovr - 70) * .9 + S.rec[p.team][0] * .12;
  pl.sort((a, b) => sc(b) - sc(a)).slice(0, 15).forEach((p, i) => { const h = honOf(p), k = 'a' + (Math.floor(i / 5) + 1); h[k]++; h.y.push({ y: G.year, k }); });
  if (aw.MVP) { const p = findPlayer(aw.MVP); if (p) { const h = honOf(p); h.mvp++; h.y.push({ y: G.year, k: 'mvp' }); } }
  if (aw.올해의수비수) { const p = findPlayer(aw.올해의수비수); if (p) { const h = honOf(p); h.dpoy++; h.y.push({ y: G.year, k: 'dpoy' }); } }
}
const honText = p => { const h = p.hon; if (!h) return ''; const a = []; if (h.mvp) a.push(`MVP ${h.mvp}`); if (h.dpoy) a.push(`DPOY ${h.dpoy}`); const n = h.a1 + h.a2 + h.a3; if (n) a.push(`올-NBA ${n}회${h.a1 ? `(1팀 ${h.a1})` : ''}`); if (h.as) a.push(`올스타 ${h.as}회`); return a.join(' · '); };

/* ── 팀 옵션 ── */
function rookieContract(p, slot) {   /* draftApply (1라운드): 4년, 3·4년차 팀 옵션 */
  const Y = G.year; p.sched = [slot, slot, slot, slot]; p.opt = [[Y + 3, 'TO'], [Y + 4, 'TO']];
}
function rkSetSal(p, sal) { const f = p.sal > 0 ? sal / p.sal : 1; p.sal = sal; if (p.sched) p.sched = p.sched.map(x => x * f); }
function rkOptAsk(p, o, next) {   /* engine contractOptions: 우리 루키 스케일 팀 옵션은 직접 결정 */
  const yr = o[0] - (p.draftYear || 0), def = p.est >= 64 ? 'yes' : 'no';
  addMsg({ from: '운영팀', type: 'rk_opt', crit: true, title: `팀 옵션 결정: ${p.name} (${yr}년차)`, data: { pid: p.id }, body: `${p.name}(${p.age}세, ${posKo(p)}, 지명 ${p.pick || '-'}순위)의 ${yr}년차 팀 옵션 연봉은 ${mon(next)}입니다. 행사하면 다음 시즌까지 보장됩니다. 포기하면 계약이 끝나 FA 시장으로 나갑니다(제한 FA 매칭권은 구현돼 있지 않습니다).\n추정 OVR ${ovrShow(p)} · ${estLabel(p)}${p.hon ? ' · ' + honText(p) : ''}\n오프시즌 안에 정하지 않으면 개막 때 기본안(${def === 'yes' ? '행사' : '포기'})으로 처리됩니다.`, opts: [{ k: 'yes', l: `행사 (${mon(next)})` }, { k: 'no', l: '포기 → FA' }], def });
}
function rkOptByMsg(m, key) {
  const p = findPlayer(m.data.pid); if (!p || p.team !== me() || key !== 'no') return; const R = G.teams[me()]; if (R.length <= 12 && G.phase !== 'draft') { m.res = (m.res || '') + ' (로스터 12명 미만이 되어 행사로 유지)'; return; }
  R.splice(R.indexOf(p), 1); p.team = null; p.sal = 0; p.years = 0; p.sched = null; p.opt = null; p.rookie = false; G.fa.push(p); say(`${p.name} 팀 옵션 포기 → FA`, 'hot');
}

/* ── 루키 맥스 연장 ── */
function drpeInfo(p) {
  if (!p || p.team !== me() || !p.rookie || !p.pick || p.pick > 30 || p.draftYear == null) return null;
  if (G.year - p.draftYear - 1 !== 3 || !(p.years >= 1) || p.ext || p.drpe || !['off', 'pre'].includes(G.phase)) return null;
  const h = p.hon || {}, des = (h.a1 + h.a2 + h.a3 >= 1) || h.mvp >= 1 || h.dpoy >= 1 || h.as >= 2, top = h.a1 >= 2 || h.mvp >= 1;
  return { des, top, pct: top ? DRPE_DES : DRPE_STD, max: Math.min(capNow() * (top ? DRPE_DES : DRPE_STD), P.MAXSAL * price(G.year)), maxYrs: des ? 5 : 4 };
}
function drpeAsk(p) { G.extAsk = G.extAsk || {}; return G.extAsk[p.id] || (G.extAsk[p.id] = marketOffer(p, G.year + 1, 0)); }
function drpeOffer(pid, sal, yrs) {
  const p = findPlayer(pid), i = drpeInfo(p); if (!i) return { ok: false, msg: '지금은 루키 연장 대상이 아닙니다.' };
  if (yrs < 1 || yrs > i.maxYrs) return { ok: false, msg: `연장 기간은 최대 ${i.maxYrs}년입니다.` }; if (sal > i.max + 1e-9) return { ok: false, msg: `연봉 상한(캡의 ${Math.round(i.pct * 100)}% = ${fmt(i.max)})을 넘습니다.` };
  const o = drpeAsk(p), ask = o.sal * (1 + Math.max(0, 60 - p.mood) * .004) * (i.des ? 1.04 : 1), need = ask * (yrs >= o.yrs ? .97 : yrs < 2 ? 1.04 : 1);
  if (sal >= need) { p.ext = { sal, years: yrs }; p.drpe = true; p.mood = Math.min(100, p.mood + 8); say(`루키 연장 합의: ${p.name} (${fmt(sal)}×${yrs}년, 현 계약 종료 후)`, 'trade'); return { ok: true, msg: `연장 합의! ${fmt(sal)} × ${yrs}년 (현 계약 종료 후 적용)` }; }
  p.mood -= 3; return { ok: false, msg: sal >= need * .93 ? '근접했지만 부족합니다. 조금 더 올려 주세요.' : '요구 조건과 차이가 큽니다.' };
}
const drpeList = () => G.user == null ? [] : G.teams[me()].filter(p => drpeInfo(p));
if (typeof module !== 'undefined') module.exports = { honText };
