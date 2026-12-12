'use strict';
/* 타임아웃·교체 연출 (통합개발프롬프트 A.2 감독별 교체·타임아웃 차이, A.3 경기센터, 룰_경기엔진 §26 모멘텀·타임아웃 AI, §82-B 타임아웃 7개).
   - 원칙: 경기 결과(점수·쿼터·박스·출전 시간·파울·퇴장·부상)는 바꾸지 않고, 그 기록과 모순되지 않는 '경기 흐름'을 감독 유형에 따라 배치한다.
     포제션 엔진은 플레이바이플레이를 저장하지 않으므로 연속 득점의 크기·시점은 쿼터 점수 안에서 정한 추정이고, 화면에도 그렇게 밝힌다. 가짜 승패·하이라이트는 만들지 않는다.
   - 난수: hrand(경기 해시)만 사용 — 주 난수(RNG.s) 호출 수 불변, 같은 경기는 언제 열어도 같은 흐름. 경기 기록에는 tm:{y,ca}(시즌·양 팀 감독 유형 번호)만 저장한다.
   - 타임아웃: 팀당 7개(룰 §82-B), 전반(1·2쿼터) 4개 이하, 4쿼터 막판 2분은 2개 이하. 상대 연속 득점이 감독 유형별 기준을 넘으면 요청한다.
     기준·유형별 아끼는 개수는 설계 추정(실제 감독별 타임아웃 통계 미확인).
   - 교체: 파울 3~4개(전반 3개·후반 4개) 벤치(룰 §26 파울 트러블)는 박스의 파울 수·출전 분과 맞는 경우만(출전 37분 이상이면 '유지'), 6반칙 퇴장·부상 이탈은 박스에서 읽는다.
     막판 수비 교체는 6점 이내 접전에서만, 실제로 뛴 수비형 선수만 고른다. */

const TM_ARCH = ['공격 전술가', '수비 설계자', '선수 조련가', '시스템 코치', '베테랑 멘토', '데이터 분석가'];
const TM_THR = { '공격 전술가': 9, '수비 설계자': 7, '선수 조련가': 6, '시스템 코치': 8, '베테랑 멘토': 7, '데이터 분석가': 8 };   // 상대 연속 득점이 이만큼이면 작전타임(설계 추정)
const TM_RES = { '공격 전술가': 1, '수비 설계자': 2, '선수 조련가': 1, '시스템 코치': 2, '베테랑 멘토': 2, '데이터 분석가': 3 };   // 접전 예상 시 후반을 위해 남겨 두는 타임아웃(설계 추정)
const TM_WHY = { '공격 전술가': '공격 세트를 다시 짭니다', '수비 설계자': '수비 조직을 다잡습니다', '선수 조련가': '선수들을 진정시킵니다', '시스템 코치': '시스템 약속을 확인합니다', '베테랑 멘토': '고참에게 분위기를 맡깁니다', '데이터 분석가': '데이터를 보고 매치업을 바꿉니다' };
const TM_QN = ['1Q', '2Q', '3Q', '4Q', 'OT', '2OT', '3OT'], TM_POS = ['초반', '중반', '후반', '막판'];
const TM_MAX = 7;

function tmRec(h, a) {   /* 경기 기록에 붙일 작은 메모: 시즌 + 양 팀 감독 유형 번호(해시 키·문장에만 사용) */
  const f = t => { const x = typeof stfOf === 'function' ? stfOf(t, 'hc') : null; return x ? TM_ARCH.indexOf(x.arch) : -1; };
  return { y: G.year, ca: [f(h), f(a)] };
}
const tmArchOf = (g, t) => { const i = g.tm && g.tm.ca ? g.tm.ca[t === g.h ? 0 : 1] : -1; return i >= 0 ? TM_ARCH[i] : null; };
const tmGrp = p => BIGS.has(p.arch) ? 'b' : GUARDS.has(p.arch) ? 'g' : 'w';

function tmEvents(g) {   /* → { ev:[{q,pos,t,k,...}], to:{[t]:사용 개수} } | null */
  if (!g || !g.q || !g.tm || !g.bh || !g.bh.length || g.bh[0].pf == null) return null;
  const kk = ['tmv', g.tm.y, g.po ? 'p' + g.sid + '_' + g.gi : g.day, g.h, g.a].join('|'), r = (...k) => hrand(kk, ...k), q = g.q;
  const QS = (t, i) => i < 4 ? q[t === g.h ? 'h' : 'a'][i] : (q[t === g.h ? 'oh' : 'oa'] || [])[i - 4] || 0;
  const mg = Math.abs(g.ph - g.pa), close = !!g.ot || mg <= 8 || !!(g.cl && g.cl.close), win = g.ph > g.pa ? g.h : g.a, lose = win === g.h ? g.a : g.h;
  const ev = [], used = { [g.h]: 0, [g.a]: 0 }, half1 = { [g.h]: 0, [g.a]: 0 }, late = { [g.h]: 0, [g.a]: 0 };
  /* 1) 상대 연속 득점 → 작전타임 (쿼터 점수 차이가 6점 이상 난 쿼터에서만, 연속 득점은 그 쿼터 안에서 가능한 크기로) */
  const cand = [];
  for (let i = 0; i < 4; i++) {
    const d = QS(g.h, i) - QS(g.a, i), ad = Math.abs(d); if (ad < 6) continue;
    const W = d > 0 ? g.h : g.a, L = W === g.h ? g.a : g.h, Wq = QS(W, i), Lq = QS(L, i);
    const run = clamp(Math.round(ad * (.55 + .5 * r('rn', i))) + 2, 6, Math.max(6, Math.min(Wq, ad + 6, 16)));
    const arch = tmArchOf(g, L), thr = (TM_THR[arch] || 7) + (r('th', i) < .25 ? -1 : r('th', i) > .8 ? 1 : 0);
    if (run >= thr) cand.push({ q: i, pos: Math.min(2, Math.floor(r('ps', i) * 3)), t: L, k: 'to', run, W, Wq, Lq, d: ad, arch });
  }
  cand.sort((a, b) => a.q - b.q || a.pos - b.pos);
  for (const c of cand) {
    const res = close ? (TM_RES[c.arch] || 1) : 0;
    if (c.q < 2 && half1[c.t] >= 4) continue; if (used[c.t] >= TM_MAX - res) continue;
    used[c.t]++; if (c.q < 2) half1[c.t]++; ev.push(c);
  }
  /* 2) 4쿼터 막판 작전타임 — 접전에서만. 뒤진 쪽은 마지막 공격 세트, 앞선 쪽은 3점 이내일 때 수비 세트(감독 유형이 갈림) */
  if (!g.ot && (close && mg <= 6 || g.cl && g.cl.close)) {
    for (const t of [lose, win]) {
      const arch = tmArchOf(g, t), rem = TM_MAX - used[t], trail = t === lose;
      if (rem <= 0) continue;
      const pr = trail ? .95 : mg <= 3 ? (arch === '수비 설계자' || arch === '베테랑 멘토' ? .85 : .55) : .25;
      if (r('lt', t) < pr && late[t] < 2) { late[t]++; used[t]++; ev.push({ q: 3, pos: 3, t, k: 'late', trail, arch, ml: mg }); }
      if (trail && rem >= 2 && mg <= 3 && r('lt2', t) < .5 && late[t] < 2) { late[t]++; used[t]++; ev.push({ q: 3, pos: 3, t, k: 'late', trail, arch, ml: mg, two: 1 }); }
    }
  }
  /* 3) 파울 트러블·퇴장·부상 — 박스(파울 수·출전 시간)에서 읽는다 */
  const sides = [[g.h, g.bh], [g.a, g.ba]];
  for (const [t, L] of sides) {
    const ord = L.filter(z => z.min > 0).sort((a, b) => b.min - a.min), start = ord.slice(0, 5).map(z => z.id), bench = ord.slice(5).filter(z => z.min >= 6 && !z.fo && z.pf < 4), arch = tmArchOf(g, t);
    const rep = z => { const gz = (p => p ? tmGrp(p) : 'w')(findPlayer(z.id)), P = bench.filter(b => b.id !== z.id), same = P.filter(b => (p => p && tmGrp(p) === gz)(findPlayer(b.id))), pool = same.length ? same : P; return pool.length ? pool[Math.floor(r('rp', z.id) * Math.min(2, pool.length))] : null; };
    let nFoul = 0;
    for (const z of ord.slice().sort((a, b) => b.pf - a.pf || b.min - a.min)) {
      if (z.fo) { const rp = rep(z); ev.push({ q: g.ot ? 4 : 3, pos: 2, t, k: 'out', n: z.n, id: z.id, min: z.min, rp: rp && rp.n, arch }); continue; }
      if (z.pf >= 3 && (z.pf >= 4 || z.min <= 20) && nFoul < 2) { nFoul++;
        if (z.min >= 37) { ev.push({ q: z.pf >= 5 ? 3 : 2, pos: 1, t, k: 'keep', n: z.n, id: z.id, pf: z.pf, min: z.min, arch }); continue; }
        const nF = z.pf >= 4 ? 4 : 3, qq = nF === 3 ? 1 : (r('fq', z.id) < .3 ? 1 : 2), rp = rep(z);
        ev.push({ q: qq, pos: Math.floor(r('fp', z.id) * 3), t, k: 'foul', n: z.n, id: z.id, nF, pf: z.pf, min: z.min, rp: rp && rp.n, arch, starter: start.includes(z.id) });
        if (z.pf >= 5) ev.push({ q: 3, pos: 1, t, k: 'five', n: z.n, id: z.id, pf: z.pf, min: z.min, arch });
      }
      if (z.hurt) ev.push({ q: clamp(Math.floor(z.min * 1.3 / 12), 0, 3), pos: 1, t, k: 'hurt', n: z.n, id: z.id, min: z.min });
    }
    /* 4) 막판 수비·공격 교체: 6점 이내(또는 연장) 접전. 앞선 팀은 실제로 뛴 수비형, 뒤진 팀은 실제로 뛴 슈터를 막판에 세운다 */
    if (mg <= 6 && !g.ot) {
      const wins = t === win, kind = wins ? 'dw' : 'sh', fav = wins ? (arch === '수비 설계자' ? .9 : arch === '공격 전술가' ? .35 : .65) : (arch === '공격 전술가' ? .9 : arch === '수비 설계자' ? .4 : .65);
      const pool = ord.filter(z => !z.fo && z.min >= 12 && (p => p && (kind === 'dw' ? TS.dw.has(p.arch) || TS.rim.has(p.arch) : TS.sh.has(p.arch)))(findPlayer(z.id)));
      if (pool.length && r('ls', t) < fav && true) { const z = pool[Math.floor(r('lz', t) * Math.min(2, pool.length))]; ev.push({ q: 3, pos: 3, t, k: wins ? 'dsub' : 'osub', n: z.n, id: z.id, min: z.min, arch, ml: mg }); }
    }
  }
  const O = { to: 0, late: 1, dsub: 3, osub: 4, out: 5, foul: 5, five: 5, keep: 5, hurt: 5 };
  ev.sort((a, b) => a.q - b.q || a.pos - b.pos || (O[a.k] || 0) - (O[b.k] || 0) || a.t - b.t);
  /* 점수 흐름과 무관한 일상 운용 작전타임(설계 추정 2~5개, 눈에 띈 것과 합쳐 팀당 7개 이하) — 개수만 추정하고 개별 이벤트는 만들지 않는다 */
  const rt = {}; for (const t of [g.h, g.a]) rt[t] = Math.max(0, Math.min(TM_MAX - ev.filter(e => e.t === t && (e.k === 'to' || e.k === 'late')).length, 2 + Math.floor(r('rt', t) * 4)));
  /* 타임 직후 해설: 작전타임 다음 쿼터의 실제 쿼터 점수(1~3쿼터 요청분만) */
  for (const e of ev) if (e.k === 'to' && e.q < 3) { e.ms = QS(e.t, e.q + 1); e.os = QS(e.t === g.h ? g.a : g.h, e.q + 1); }
  return { ev, to: used, rt };
}

function tmText(e, g, shown) {
  const t = tmText0(e, g, shown), part = shown != null && shown < (g.ot ? 5 : 4);
  return part ? t.replace(/\((?:[^()]*?)(?:최종|출전)[^()]*\)/g, '').replace(/\s+([.·])/g, '$1').replace(/\s{2,}/g, ' ') : t;   // 다시 보기 중에는 최종 파울·출전·점수 차를 가린다
}
function tmText0(e, g, shown) {   /* 한 줄 문장 — 기록(점수·파울·출전)에 있는 숫자만 쓴다 */
  const T = ABBR[e.t], O = ABBR[e.t === g.h ? g.a : g.h], c = e.arch ? `${T} ${e.arch}` : `${T} 감독`, pos = TM_POS[e.pos];
  switch (e.k) {
    case 'to': return `${O}의 연속 득점이 이어지자(이 쿼터 ${O} ${e.Wq} · ${T} ${e.Lq}, 연속 득점은 약 ${e.run}점으로 추정) ${gcJo(c, '이', '가')} 작전타임 — ${TM_WHY[e.arch] || '흐름을 끊습니다'}.${e.ms != null && (shown == null || e.q + 1 < shown) ? ` 다음 쿼터 ${T} ${e.ms}-${e.os} ${O} — ${e.ms - e.os >= 3 ? '흐름을 되돌렸습니다' : e.ms - e.os <= -4 ? '밀림이 이어졌습니다' : '팽팽했습니다'}.` : ''}`;
    case 'late': return e.trail ? `${c}: 4쿼터 막판 ${e.two ? '두 번째 ' : ''}작전타임 — 마지막 공격 세트를 그립니다(최종 ${e.ml}점 차 패배).` : `${c}: 4쿼터 막판 작전타임으로 수비 세트를 점검합니다(최종 ${e.ml}점 차 승리).`;
    case 'foul': return `${e.n} ${e.nF}번째 파울 — ${e.nF === 3 ? '전반에 3반칙, ' : ''}${e.starter ? '주전을 ' : ''}벤치로 뺍니다(최종 파울 ${e.pf}개, 출전 ${e.min}분)${e.rp ? ` · ${e.rp} 투입` : ''}.`;
    case 'five': return `${e.n} 5번째 파울 — 4쿼터는 퇴장 위험을 안고 뜁니다(최종 파울 ${e.pf}개).`;
    case 'keep': return `${e.n} — 파울 ${e.pf}개로 몰렸지만 ${gcJo(c, '은', '는')} 그를 코트에 둡니다(출전 ${e.min}분).`;
    case 'out': return `${e.n} 6번째 파울 퇴장(출전 ${e.min}분)${e.rp ? ` — ${e.rp} 투입으로 라인업 재편` : ''}.`;
    case 'hurt': return `${e.n} 부상으로 일찍 이탈(출전 ${e.min}분).`;
    case 'dsub': return `${c}: 리드를 지키려 막판에 수비형 ${e.n} 투입(출전 ${e.min}분, 최종 ${e.ml}점 차 승리).`;
    case 'osub': return `${c}: 막판 추격을 위해 슈터 ${e.n} 투입(출전 ${e.min}분, 최종 ${e.ml}점 차 패배).`;
  }
  return '';
}
const tmTag = k => ({ to: '작전타임', late: '작전타임', foul: '파울 교체', five: '파울', keep: '파울', out: '퇴장', hurt: '부상', dsub: '막판 교체', osub: '막판 교체' }[k] || '');

function tmCard(g, shown) {   /* 경기센터 카드: shown = 공개한 쿼터 수(다시 보기용) */
  const f = tmEvents(g); if (!f) return '';
  const ev = f.ev.filter(e => e.q < shown), by = {};
  ev.forEach(e => (by[e.q] = by[e.q] || []).push(e));
  const body = ev.length ? Object.keys(by).map(i => `<div class="small mt-6"><b>${TM_QN[i]}</b></div>${by[i].map(e => `<div class="small mt-6"><span class="tag">${tmTag(e.k)}</span> ${esc(tmText(e, g, shown))}</div>`).join('')}`).join('') : empty('여기까지 눈에 띄는 작전타임·교체는 없었습니다');
  const sum = shown >= (g.ot ? 5 : 4) ? `<div class="small mt-8 muted">눈에 띈 작전타임 ${ABBR[g.a]} ${f.to[g.a]}회 · ${ABBR[g.h]} ${f.to[g.h]}회 + 점수 흐름과 무관한 일상 운용 추정 ${ABBR[g.a]} ${f.rt[g.a]}개 · ${ABBR[g.h]} ${f.rt[g.h]}개 (팀당 상한 ${TM_MAX}개)</div>` : '';
  return card('작전타임·교체', body + sum + `<div class="small dim mt-8">경기 엔진의 점수·쿼터·박스(출전·파울)와 맞게 감독 유형별로 배치한 흐름입니다. 연속 득점의 크기와 시점은 쿼터 점수 안에서 정한 추정이며 포제션 기록이 아닙니다. 타임아웃 상한 7개는 룰(§82-B), 요청 기준은 설계 추정입니다. 일상 운용 작전타임은 개수만 추정했고 개별 장면은 적지 않았습니다(실제 사용량은 일반 관찰 팀당 5~6개, 통계 미확인).</div>`, { cls: 'flat', mt: 8 });
}

function tmPostLine(g) {   /* 감독 경기 후 한 줄: 우리 작전타임 다음 쿼터 점수로 확인되는 것만 */
  const f = tmEvents(g), u = G.user; if (!f || !g.q) return null;
  const mine = f.ev.filter(e => e.k === 'to' && e.t === u && e.q < 3); if (!mine.length) return null;
  const e = mine[0], me = u === g.h ? 'h' : 'a', op = me === 'h' ? 'a' : 'h', nd = g.q[me][e.q + 1] - g.q[op][e.q + 1], QN = ['1쿼터', '2쿼터', '3쿼터'];
  if (nd >= 3) return `${QN[e.q]} 작전타임으로 흐름을 끊었고 다음 쿼터를 ${g.q[me][e.q + 1]}-${g.q[op][e.q + 1]}${gcRo(g.q[op][e.q + 1])} 가져왔습니다.`;
  if (nd <= -4) return `${QN[e.q]} 작전타임을 불렀지만 다음 쿼터에도 ${g.q[me][e.q + 1]}-${g.q[op][e.q + 1]}${gcRo(g.q[op][e.q + 1])} 밀렸습니다. 타임아웃만으로는 부족했습니다.`;
  return null;
}
