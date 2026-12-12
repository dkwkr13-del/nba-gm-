'use strict';
/* 직원 반문 대화 (통합개발프롬프트 D.2 티키타카·D.6 '의료진에게 복귀 제한의 근거, 코치에게 훈련 효과 및 기용 문제를 반문', A.2 GM 직접/위임 권한).
   주제 3가지 — 모두 실제 게임 상태에서 근거를 꺼내 말하고, 합의하면 실제 상태가 바뀐다:
   ① 복귀 제한(수석 트레이너, staff.js S.ret): 결장 기간·같은 부위 반복·재발 이력·나이·내구도 관리·트레이너 유형으로 위험을 판단(숨김) →
      근거 설명 / 기간 단축 요청에 위험이 낮으면 타협안(남은 제한 2~4경기), 높으면 거절과 대안 / 팀 사정은 실제 순위·플레이오프일 때만 통한다 /
      출전 제한은 GM 권한이라 '내 책임으로 해제'가 가능하지만 트레이너는 반대 의견을 기록으로 남기고 관계가 나빠진다.
   ② 플레이오프 출전 시간(감독, fatigue.js): 출전 시간은 감독 권한. 감독이 트레이너 보고(피로 구간 — 말로만)·최근 출전 분(박스 기록)·연장·시리즈 상황으로 답한다.
      더 뛰게 / 줄여 달라 요청 → 수용·타협(36분, 이번 경기만)·반대. 시리즈 상황 논거는 실제로 리드하거나 탈락 위기일 때만 통한다. 직권 지시 가능(관계 악화, coach.js와 같은 비용).
   ③ 훈련 효과(선수개발 코치, staff.js S.res): 지난 오프시즌 결과를 나이·포커스 적합·훈련 태도(코치 평가 — 틀릴 수 있다)·개인 트레이너·훈련 중 부상으로 설명.
      '훈련 방식 문제 아닌가' 반문에는 실제로 포커스가 나이에 안 맞았을 때만 인정하고 다음 시즌 포커스를 바꾸자고 한다. 역량이 낮은 코치는 선수 탓으로 돌리기도 한다.
   - 같은 요청·같은 논거를 되풀이하면 같은 답에 불편함이 쌓인다(정답 문장 없음). 자연어 입력은 핵심어로 의도를 읽고, 못 읽으면 되묻는다.
   - 숨은 수치(위험 점수·피로 수치·역량)는 말하지 않는다. 주 난수 미사용. */
function stPerson(x, kind) { ensureTalk(); const id = (kind === 'hc' ? 'CO' : 'ST') + x.id; return G.people[id] || (G.people[id] = { id, kind: kind === 'hc' ? 'coach' : 'staff', name: x.name, tone: TONES[Math.floor(hrand('ctone', x.id) * 4)], trust: 0, tension: 0 }); }
function stTrust(x, kind, d, why) { const q = stPerson(x, kind); q.trust = clamp(q.trust + d, -10, 10); if (d < 0) q.tension = Math.min(10, (q.tension || 0) + 1); if (why) remember(q.id, kind === 'hc' ? 'coach' : 'staff', why); }
const STK_ROLE = { ret: ['med', '수석 트레이너'], fat: ['hc', '감독'], trn: ['dev', '선수개발 코치'] };

// ── 주제별 근거(실제 상태) ──
function stkRetRisk(p) {   /* 숨김: 위험 점수와 근거 문장 */
  const S = G.S, r = S && S.ret && S.ret[p.id], H = p.injH || [], last = H[H.length - 1], why = []; let k = 0; if (!r) return { k: 0, why };
  if (last && last.g >= 30) { k += 1; why.push(`이번 부상(${last.k})으로 ${last.g >= 900 ? '시즌을 통째로' : last.g + '경기를'} 쉬었습니다. 오래 쉰 몸은 처음 몇 주가 가장 위험합니다.`); }
  else if (last) why.push(`이번 부상(${last.k})은 ${last.g}경기 결장으로 큰 편은 아니었습니다.`);
  const same = last ? H.filter(h => h.k === last.k).length : 0; if (same >= 2) { k += same >= 3 ? 1.5 : 1; why.push(`같은 부상이 벌써 ${same}번째입니다.${same >= 3 ? ' 이제는 취약 부위로 봐야 합니다.' : ''}`); }
  if (last && last.re) { k += .5; why.push('지난번에도 복귀 직후 재발했습니다.'); }
  if (p.age >= 31) { k += .5; why.push(`${p.age}세라 회복 속도가 예전 같지 않습니다.`); }
  if ((p.dur || 0) >= 2) { k -= .5; why.push('오프시즌 내구도 관리 성과가 있어서 그 점은 안심이 됩니다.'); }
  const md = stfOf(G.user, 'med'); if (md && md.arch === '재활 전문') { k += .5; why.push('제 원칙은 복귀를 서두르지 않는 겁니다.'); }
  why.push(`재발 위험 구간이 ${r.g}경기 남았고, 출전 제한은 ${r.lim > 0 ? r.lim + '경기' : '걸려 있지 않습니다'}.`);
  return { k, why };
}
function stkRace() {   /* 실제 순위·플레이오프 사정 */
  const u = G.user, S = G.S; if (G.phase === 'po') return { real: true, txt: '플레이오프 중' };
  if (G.phase !== 'reg' || !S) return { real: false, txt: '지금은 시즌 중이 아닙니다' }; const rk = standings(conf(u)).indexOf(u) + 1;
  return rk >= 5 && rk <= 11 && S.day >= 45 ? { real: true, txt: `컨퍼런스 ${rk}위로 플레이오프 경쟁 중` } : { real: false, txt: `컨퍼런스 ${rk}위${S.day < 45 ? '이고 시즌이 아직 많이 남았습니다' : rk < 5 ? '로 여유가 있습니다' : '라 순위 싸움과는 거리가 있습니다'}` };
}
function stkRecentMin(p) {   /* 우리 플레이오프 박스에서 최근 3경기 출전 분 */
  const L = (G.poLog || []).filter(g => g.rd === G.po.ran || g.rd === G.po.ran - 1).slice(-3), m = L.map(g => (g.bh.concat(g.ba)).find(z => z.id === p.id)).filter(Boolean);
  return { n: m.length, avg: m.length ? m.reduce((a, z) => a + z.min, 0) / m.length : 0, ot: L.filter(g => g.ot).length };
}
function stkFatCtx(p) {
  const u = G.user, S = G.S, N = poNextOpp(u), s = N && N.live, f = fatBand(fatOf(S, p.id)), my = s ? (s.a === u ? [s.wa, s.wb] : [s.wb, s.wa]) : [0, 0];
  return { N, s, f, my, elim: my[1] === 3, lead: my[0] - my[1] >= 2, g7: my[0] === 3 && my[1] === 3, cap: poCapOf(S, u, p), coach: poCoachCap(S, u, p), star: G.teams[u].slice().sort((a, b) => b.ovr - a.ovr).slice(0, 3).includes(p) };
}
const STK_SUIT = (p, f) => f === 'skill' ? p.age <= 27 : f === 'shoot' ? p.age <= 31 : f === 'cond' ? p.age >= 28 : f === 'body' ? (p.injH || []).length >= 2 || p.age >= 30 : true;
function stkTrnPlan(p) { const d = stfArch(G.user, 'dev'); return (p.injH || []).filter(h => h.y >= G.year - 2).length >= 2 ? 'body' : p.age >= 30 ? 'cond' : p.age <= 24 ? (d === '슈팅 교정' && (p.ts || .55) < .55 ? 'shoot' : 'skill') : (p.ts || .55) < .54 ? 'shoot' : 'skill'; }

// ── 세션 ──
function stkOpen(topic, pid) {
  const u = G.user, p = findPlayer(+pid), [role, rk] = STK_ROLE[topic] || []; if (!role) return { ok: false, msg: '알 수 없는 주제' };
  if (!p || p.team !== u) return { ok: false, msg: '우리 선수가 아닙니다' }; const x = stfOf(u, role); if (!x) return { ok: false, msg: `${rk}이(가) 공석입니다` };
  const S = G.S, c = { topic, pid: p.id, sid: x.id, role, said: {}, log: [], offer: null, want: null, done: false, d: dateStr() };
  if (topic === 'ret') { const r = S && S.ret && S.ret[p.id]; if (!r || r.g <= 0 || S.inj[p.id]) return { ok: false, msg: '복귀 관리 구간인 선수만 상의할 수 있습니다' };
    c.log.push(['st', `${p.name} 건이시죠. 지금은 복귀 관리 구간이고${r.lim > 0 ? `, 출전 제한을 ${r.lim}경기 더 두자는 게 제 판단입니다` : ', 출전 제한은 풀려 있습니다'}. 궁금하신 걸 물어보세요.`]); }
  else if (topic === 'fat') { if (G.phase !== 'po' || !poNextOpp(u) || !poNextOpp(u).live) return { ok: false, msg: '플레이오프 시리즈 중에만 상의할 수 있습니다' }; if (S.inj[p.id]) return { ok: false, msg: `${p.name}은(는) 부상으로 결장 중입니다` };
    const k = stkFatCtx(p); c.log.push(['st', `${p.name} 출전 시간 말씀이군요. 트레이너 보고로는 지금 '${FAT_WORD[k.f]}' 상태입니다. 다음 경기 계획은 ${poCapWord(k.cap)}입니다.${S.poCap && S.poCap[p.id] ? ' (앞서 단장님과 정한 조정이 적용 중)' : ''}`]); }
  else { const r = G.staff && G.staff.res[p.id]; if (!r) return { ok: false, msg: '지난 오프시즌 훈련 결과가 있는 선수만 상의할 수 있습니다' };
    c.log.push(['st', `${p.name}의 ${seasonLabel(r.y)} 오프시즌 훈련(${TR_KO[r.f]}) 결과 말씀이죠. 제 평가는 '${r.f === 'rehab' ? '재활 진행' : r.f === 'body' ? (r.tier >= 1 ? '내구도 관리 성과' : '내구도 변화 없음') : TIER_KO[r.tier]}'입니다.${r.inj ? ' 훈련 중 부상도 있었습니다.' : ''}`]); }
  G.stk = c; return { ok: true, msg: '' };
}
function stkOpts(c = G.stk) {
  if (!c || c.done) return []; const o = [['why', '근거를 묻는다']];
  if (c.topic === 'ret') o.push(['short', '제한 기간을 줄일 수 없나'], ['team', '팀 사정을 설명한다'], ['keep', '제한 유지에 동의'], ['force', '내 책임으로 제한 해제']);
  if (c.topic === 'fat') o.push(['more', '더 뛰게 해 달라'], ['less', '출전 시간을 줄여 달라'], ['series', '시리즈 상황을 근거로 설득'], ['force', '직권 지시']);
  if (c.topic === 'trn') o.push(['method', '훈련 방식이 문제 아닌가'], ['plan', '다음 시즌 계획은'], ['pt', '개인 트레이너를 붙이면']);
  if (c.offer) o.splice(1, 0, ['accept', `제안 수락 — ${c.offer.l}`]); o.push(['end', '대화 끝내기']);
  return c.topic === 'ret' && !(G.S && G.S.ret && G.S.ret[c.pid] && G.S.ret[c.pid].lim > 0) ? o.filter(z => !['short', 'keep', 'force', 'team'].includes(z[0])) : o;   // 제한이 없으면 근거만
}
const STK_KEY = [['why', /왜|근거|이유|설명/], ['accept', /좋(아|습니다)|그렇게 하|합의|수락|동의/], ['force', /직권|내 책임|지시|명령/], ['more', /더 뛰|늘려|제한 (풀|없)|많이/], ['less', /쉬|휴식|빼|줄여/],
  ['short', /줄일|단축|빨리|앞당/], ['team', /순위|팀 사정|급하/], ['series', /시리즈|리드|탈락|7차전/], ['method', /방식|방법|훈련이 문제|잘못/], ['plan', /계획|다음 시즌|앞으로/], ['pt', /개인 트레이너|트레이너를 붙/], ['keep', /유지/], ['end', /끝|그만|됐(어|습니다)/]];
function stkText(txt) {   /* 자연어: 핵심어로 의도를 읽는다(지원 범위 밖이면 되묻는다) */
  const c = G.stk; if (!c || c.done) return { ok: false, msg: '진행 중인 대화가 없습니다' }; const t = String(txt || '').trim(); if (!t) return { ok: false, msg: '내용을 입력하세요' };
  const ok = stkOpts(c).map(z => z[0]), hit = STK_KEY.find(([k, re]) => ok.includes(k) && re.test(t));
  if (!hit) { c.log.push(['gm', t], ['st', c.topic === 'trn' ? '어떤 걸 원하시는지 — 결과의 이유를 물으시는 건가요, 다음 시즌 계획을 정하자는 건가요?' : '정확히 무엇을 원하시는지요 — 근거를 듣고 싶으신 건가요, 아니면 조정을 원하시는 건가요?']); return { ok: true, msg: '' }; }
  return stkSay(hit[0], t);
}
function stkSay(act, raw) {
  const c = G.stk; if (!c || c.done) return { ok: false, msg: '진행 중인 대화가 없습니다' }; if (!stkOpts(c).some(z => z[0] === act)) return { ok: false, msg: '지금은 할 수 없는 말입니다' };
  const u = G.user, p = findPlayer(c.pid), x = stfOf(u, c.role), S = G.S; if (!p || p.team !== u || !x || x.id !== c.sid) { c.done = true; c.res = '상황이 바뀌어 대화를 끝냈습니다'; return { ok: false, msg: c.res }; }
  const L = (a, b) => { c.log.push(['gm', raw || a]); c.log.push(['st', b]); }, rep = c.said[act] = (c.said[act] || 0) + 1, q = stPerson(x, c.role);
  const label = (stkOpts(c).find(z => z[0] === act) || [])[1];
  if (act === 'end') { c.done = true; c.res = c.res || '결정 없이 끝냄'; L(label, '알겠습니다. 필요하면 다시 말씀하세요.'); return { ok: true, msg: '대화 종료' }; }
  if (act === 'accept') { const o = c.offer; c.offer = null; stkApply(c, o, 'agree'); stTrust(x, c.role, +1, `${p.name}: ${o.l} — 합의`); L(label, '좋습니다. 그렇게 진행하겠습니다.'); c.done = true; c.res = `합의: ${o.l}`; return { ok: true, msg: c.res }; }
  if (rep >= 2 && act !== 'why' && act !== 'force') { q.tension = Math.min(10, (q.tension || 0) + 1); L(label, rep >= 3 ? '같은 말씀을 계속하시네요. 제 답은 바뀌지 않습니다.' : '앞서 드린 답과 같습니다. 상황이 바뀌면 다시 보죠.'); return { ok: true, msg: '' }; }
  if (c.topic === 'ret') return stkRet(c, act, p, x, label, L, rep);
  if (c.topic === 'fat') return stkFat(c, act, p, x, label, L, rep);
  return stkTrn(c, act, p, x, label, L, rep);
}
function stkRet(c, act, p, x, label, L, rep) {
  const S = G.S, r = S.ret[p.id], R = stkRetRisk(p), k = R.k, tr = stPerson(x, 'med').trust;
  if (act === 'why') { const shown = c.shown || 0, more = R.why.slice(shown, shown + 3); c.shown = shown + more.length; L(label, more.length ? more.join(' ') : '드릴 수 있는 근거는 다 말씀드렸습니다. 나머지는 경기 뒤 몸 상태를 보고 판단합니다.'); return { ok: true, msg: '' }; }
  if (act === 'short') { if (k < 1) { c.offer = { kind: 'lim', v: Math.min(r.lim, 2), l: `출전 제한 ${Math.min(r.lim, 2)}경기로 단축` }; L(label, `위험이 큰 경우는 아닙니다. ${c.offer.v}경기만 더 지켜보고 풀죠.`); }
    else if (k < 2 || tr >= 4) { c.offer = { kind: 'lim', v: Math.min(r.lim, 4), l: `출전 제한 ${Math.min(r.lim, 4)}경기로 단축` }; L(label, `전부는 어렵고, ${c.offer.v}경기까지는 줄여 볼 수 있습니다. 그 뒤에도 출전 분은 지켜보겠습니다.`); }
    else L(label, '지금은 줄이기 어렵습니다. 재발하면 이번 시즌 전체가 흔들립니다. 대신 남은 기간 중간에 다시 평가해서 말씀드리겠습니다.');
    return { ok: true, msg: '' }; }
  if (act === 'team') { const rc = stkRace(); if (!rc.real) { L(label, `${rc.txt}. 그 이유로 서두를 상황은 아닌 것 같습니다.`); return { ok: true, msg: '' }; }
    if (k < 2) { c.offer = { kind: 'lim', v: Math.min(r.lim, 3), l: `출전 제한 ${Math.min(r.lim, 3)}경기로 단축` }; L(label, `${rc.txt}이라는 건 압니다. 그렇다면 ${c.offer.v}경기로 줄이죠. 대신 그 뒤 첫 경기들은 분을 아껴 주세요.`); }
    else L(label, `${rc.txt}인 건 알지만, 지금 재발하면 그 경쟁 자체를 못 합니다. 제 판단은 그대로입니다.`);
    return { ok: true, msg: '' }; }
  if (act === 'keep') { stTrust(x, 'med', +1, `${p.name} 출전 제한 유지에 합의`); L(label, '감사합니다. 경과는 계속 보고드리겠습니다.'); c.done = true; c.res = '제한 유지'; return { ok: true, msg: c.res }; }
  if (act === 'force') { stkApply(c, { kind: 'lim', v: 0, l: '출전 제한 해제' }, 'force'); stTrust(x, 'med', k >= 2 ? -2 : -1, `${p.name} 출전 제한을 단장이 의료진 반대에도 해제했다`); r.forced = G.year;
    L(label, k >= 2 ? '단장님 권한이니 따르겠습니다. 다만 의료진은 반대했다는 걸 기록에 남기겠습니다.' : '알겠습니다. 위험이 아주 크진 않지만 경과는 지켜보겠습니다.'); c.done = true; c.res = '직권으로 제한 해제'; return { ok: true, msg: c.res }; }
  return { ok: false, msg: '알 수 없는 선택' };
}
function stkFat(c, act, p, x, label, L, rep) {
  const k = stkFatCtx(p), u = G.user, S = G.S, arch = x.arch, tr = stPerson(x, 'hc').trust, sid = G.po.series.indexOf(k.s);
  if (!k.s) { c.done = true; c.res = '시리즈가 끝났습니다'; L(label, '이 시리즈는 이미 끝났습니다.'); return { ok: true, msg: c.res }; }
  if (act === 'why') { const m = stkRecentMin(p), parts = [];
    parts.push(m.n ? `최근 ${m.n}경기 평균 ${m.avg.toFixed(1)}분을 뛰었습니다${m.ot ? `(그중 연장 ${m.ot}경기)` : ''}.` : '이번 플레이오프 출전 기록은 아직 많지 않습니다.');
    parts.push(k.f >= 2 ? `트레이너는 '${FAT_WORD[k.f]}' 상태라 부상 위험이 평소보다 높다고 봅니다.` : k.f === 1 ? '피로가 조금 쌓였지만 관리할 수준이라는 보고입니다.' : '몸 상태는 괜찮다는 보고입니다.');
    parts.push(k.elim ? '우리는 탈락 위기입니다. 지금은 아낄 때가 아닙니다.' : k.g7 ? '7차전입니다.' : k.lead ? '시리즈를 리드하고 있어 여유가 조금 있습니다.' : `시리즈 ${k.my[0]}-${k.my[1]}입니다.`);
    parts.push(FAT_SHIFT[arch] < 0 ? '저는 주전을 일찍 아끼는 편입니다.' : FAT_SHIFT[arch] > 0 ? '저는 큰 경기에서 주전을 길게 쓰는 편입니다.' : '');
    L(label, parts.filter(Boolean).join(' ')); return { ok: true, msg: '' }; }
  if (act === 'more') { c.want = 'more'; if (k.cap >= 48) { L(label, '지금도 출전 제한은 없습니다. 경기 흐름대로 씁니다.'); return { ok: true, msg: '' }; }
    if (k.f >= 3 && !k.elim && !k.g7) L(label, `트레이너가 강하게 반대합니다. 이 상태로 더 뛰게 하면 다칠 수 있습니다. 지금 계획(${poCapWord(k.cap)})을 지키겠습니다.`);
    else if (k.elim || k.g7 || arch === '베테랑 멘토' || tr >= 4) { c.offer = { kind: 'cap', v: 'none', n: 1, l: '다음 경기만 출전 제한 없음' }; L(label, `${k.elim || k.g7 ? '지면 끝나는 경기니까요.' : '알겠습니다.'} 다음 한 경기는 제한 없이 쓰겠습니다. 그 뒤는 다시 보죠.`); }
    else { const v = Math.min(48, k.cap + 4); c.offer = { kind: 'cap', v, n: 1, l: `다음 경기 약 ${v}분까지` }; L(label, `전부 풀기는 어렵습니다. 다음 경기는 ${v}분 정도까지 늘려 보죠.`); }
    return { ok: true, msg: '' }; }
  if (act === 'less') { c.want = 'less';
    if ((k.elim || k.g7) && k.star) L(label, `탈락 위기에 ${gcJo(p.name, '을', '를')} 줄일 수는 없습니다. 이번 경기는 쓰고, 이기면 다음 경기에서 보죠.`);
    else if (k.f >= 2) { const v = k.f >= 4 ? 'rest' : 32; c.offer = { kind: 'cap', v, n: null, l: v === 'rest' ? '다음 경기 휴식(시리즈 동안 재검토)' : '이번 시리즈 약 32분까지' }; L(label, `저도 같은 생각입니다. ${v === 'rest' ? '한 경기 쉬게 하겠습니다.' : '이번 시리즈는 32분 정도로 묶겠습니다.'}`); if (v === 'rest') c.offer.n = 1; }
    else { c.offer = { kind: 'cap', v: 36, n: 1, l: '다음 경기 약 36분까지' }; L(label, '몸은 괜찮다는 보고라 굳이 줄이면 전력 손해입니다. 정 원하시면 다음 경기만 36분 정도로 하죠.'); }
    return { ok: true, msg: '' }; }
  if (act === 'series') { if (!c.want) { L(label, '어느 쪽으로요? 더 뛰게 하자는 건지, 아끼자는 건지 먼저 말씀해 주세요.'); c.said.series--; return { ok: true, msg: '' }; }
    if (c.want === 'more' && (k.elim || k.g7)) { c.offer = { kind: 'cap', v: 'none', n: 1, l: '다음 경기만 출전 제한 없음' }; L(label, '맞습니다. 지면 끝입니다. 다음 경기는 다 쏟겠습니다.'); }
    else if (c.want === 'less' && k.lead) { c.offer = { kind: 'cap', v: k.f >= 2 ? 30 : 34, n: 1, l: `다음 경기 약 ${k.f >= 2 ? 30 : 34}분까지` }; L(label, '리드하고 있으니 여유는 있습니다. 다음 경기는 분을 아끼죠.'); }
    else L(label, `시리즈 ${k.my[0]}-${k.my[1]}에서 그 논리는 잘 안 맞습니다. ${c.want === 'more' ? '아직 탈락 위기는 아닙니다.' : '지금 아낄 만큼 여유가 있지는 않습니다.'}`);
    return { ok: true, msg: '' }; }
  if (act === 'force') { if (!c.want) { L(label, '무엇을 지시하시는 건지요? 더 뛰게 할지, 줄일지 먼저 말씀해 주세요.'); c.said.force--; return { ok: true, msg: '' }; }
    const o = c.want === 'more' ? { kind: 'cap', v: 'none', n: null, l: '이번 시리즈 출전 제한 없음(직권)' } : { kind: 'cap', v: k.f >= 4 ? 'rest' : 30, n: k.f >= 4 ? 1 : null, l: k.f >= 4 ? '다음 경기 휴식(직권)' : '이번 시리즈 약 30분까지(직권)' };
    stkApply(c, o, 'force'); const ok = (c.want === 'more' && (k.elim || k.g7)) || (c.want === 'less' && k.f >= 2); stTrust(x, 'hc', ok ? -1 : -2, `${p.name} 플레이오프 출전 시간을 단장이 직권으로 정했다`);
    L(label, ok ? '지시대로 하겠습니다.' : '지시는 따르겠습니다만, 제 판단과 다르다는 건 분명히 말씀드립니다.'); c.done = true; c.res = o.l; return { ok: true, msg: c.res }; }
  return { ok: false, msg: '알 수 없는 선택' };
}
function stkTrn(c, act, p, x, label, L, rep) {
  const r = G.staff.res[p.id], suit = STK_SUIT(p, r.f), we = workEthic(p), low = x.q < .45, plan = stkTrnPlan(p);
  if (act === 'why') { const parts = [];
    parts.push(p.age <= 24 ? `${p.age}세면 성장 여지가 큰 나이입니다.` : p.age <= 29 ? `${p.age}세는 기술 향상 폭이 줄어들기 시작하는 시기입니다.` : `${p.age}세는 유지가 목표인 나이입니다.`);
    parts.push(`훈련 태도는 제가 보기에 '${weWords(p)}'입니다.`); if (!suit) parts.push(`돌아보면 ${TR_KO[r.f]} 포커스가 나이에 잘 맞지는 않았습니다.`);
    if (r.pt) parts.push(`개인 트레이너(${PT_KO[r.pt]})가 붙어 있었습니다.`); if (r.inj) parts.push('훈련 강도가 과해서 부상이 났습니다.');
    if (low && r.tier != null && r.tier <= 0 && we >= .45) parts.push('솔직히 선수 본인의 의지가 부족했다고 봅니다.');   // 역량 낮은 코치: 실제 태도와 다른 진단
    L(label, parts.join(' ')); return { ok: true, msg: '' }; }
  if (act === 'method') { if (!suit && stPerson(x, 'dev').trust > -4 && !low) { c.offer = { kind: 'focus', v: plan, l: `다음 시즌 포커스 ${TR_KO[plan]}` }; L(label, `인정합니다. 포커스가 맞지 않았습니다. 다음 시즌은 ${TR_KO[plan]} 쪽으로 바꾸죠.`); }
    else if (!suit) { stTrust(x, 'dev', -1, null); L(label, '방식 문제라고 보지 않습니다. 선수가 따라오지 못한 겁니다.'); }
    else if (r.tier != null && r.tier >= 1) L(label, '결과가 나쁘지 않았습니다. 방식을 바꿀 이유가 없습니다.');
    else L(label, `포커스는 나이에 맞았습니다. 이번 결과는 ${we < .4 ? '선수의 자기관리 쪽이 컸습니다' : '운이 따르지 않은 면도 있습니다. 같은 방향으로 한 번 더 가 보죠'}.`);
    return { ok: true, msg: '' }; }
  if (act === 'plan') { const cur = trFocus(p); c.offer = plan === cur ? null : { kind: 'focus', v: plan, l: `다음 시즌 포커스 ${TR_KO[plan]}` };
    L(label, `${p.age}세${(p.injH || []).filter(h => h.y >= G.year - 2).length >= 2 ? ', 최근 부상이 잦은 점' : ''}을 보면 ${gcJo(TR_KO[plan], '이', '가')} 맞다고 봅니다.${plan === cur ? ' 지금 정해진 포커스와 같습니다.' : ''}`); return { ok: true, msg: '' }; }
  if (act === 'pt') { const t = ptOf(p); L(label, t ? `이미 ${PT_KO[t]} 개인 트레이너가 붙어 있습니다.` : p.age <= 27 && we >= .5 ? '효과를 볼 선수입니다. 선수 훈련 화면에서 계약할 수 있습니다.' : we < .35 ? '자기관리가 안 되는 선수는 돈을 써도 효과가 작고, 거부할 수도 있습니다.' : '나이를 생각하면 쇠퇴를 늦추는 정도의 효과입니다.'); return { ok: true, msg: '' }; }
  return { ok: false, msg: '알 수 없는 선택' };
}
function stkApply(c, o, by) {   /* 합의·직권 결과를 실제 상태에 반영 */
  const S = G.S, p = findPlayer(c.pid);
  if (o.kind === 'lim') { const r = S && S.ret && S.ret[c.pid]; if (r) r.lim = o.v; }
  else if (o.kind === 'cap') { const N = poNextOpp(G.user); S.poCap = S.poCap || {}; S.poCap[c.pid] = { v: o.v, n: o.n, sid: N && N.live ? G.po.series.indexOf(N.live) : -1, by, l: o.l }; }
  else if (o.kind === 'focus') stfSetFocus(c.pid, o.v);
  remember((c.role === 'hc' ? 'CO' : 'ST') + c.sid, c.role === 'hc' ? 'coach' : 'staff', `${p ? p.name : ''}: ${o.l} (${by === 'force' ? '단장 직권' : '합의'})`);
}
