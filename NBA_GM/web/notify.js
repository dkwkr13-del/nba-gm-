'use strict';
/* 엔진 쪽 기록·알림(2026-12-15 엔진·화면 분리: 화면 파일 timeline.js·watch.js에 있던 엔진 단계를 옮겼다).
   - tlLog: playDay가 우리 경기를 치른 직후 부른다 — 시즌 타임라인 문자열(S.tlR·tlI·tlD)을 쌓는다(난수 미사용). 화면은 timeline.js.
   - lvPack·lvTrim: 포제션 엔진(pxGame)이 우리 경기 사건 기록을 저장용 문자열로 묶고, playDay가 정규시즌 기록을 최근 LV_KEEP경기만 남긴다. 다시 보기 화면은 live.js.
   - wtScan: stepOne마다 관심 선수의 위치·부상·소문 변화를 소식함에 보낸다(난수 미사용). 등록·해제·화면은 watch.js. */
const LV_B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', LV_KEEP = 10, LV_CORNER = .25;
const LV_I = (() => { const m = {}; for (let i = 0; i < 64; i++) m[LV_B[i]] = i; return m; })();
function lvPack(EV, TM, ot) {   /* 엔진 기록 → 저장용 {e, p(선수 id), n(이름), sl(1분 단위 코트 위 5명 + 연장 5명), ot} */
  let e = ''; for (const v of EV) e += LV_B[v & 63];
  const sl = TM.map(k => k.SL.map(I => { let s = ''; for (let j = 0; j < 5; j++) s += I[j] != null ? LV_B[I[j]] : '.'; return s; }).join('') + (k.OT ? '|' + k.OT.map(i => LV_B[i]).join('') : ''));
  return { e, p: TM.map(k => k.act.map(p => p.id)), n: TM.map(k => k.act.map(p => p.name)), sl, ot };
}
function lvTrim(L) {   /* 정규시즌 기록은 최근 LV_KEEP경기만 사건 기록을 남긴다(세이브 크기) */
  let n = 0; for (let i = L.length - 1; i >= 0; i--) if (L[i].ev) { if (++n > LV_KEEP) L[i].ev = null; }
}
const TL_N = 82;
function tlLog(S, h, a, r) {
  const u = G.user, win = h === u ? r.ph > r.pa : r.pa > r.ph, d = S.day;
  const pad = (s, c) => (s || '').slice(0, d).padEnd(d, c);
  const top = (G.teams[u] || []).slice().sort((x, y) => y.est - x.est).slice(0, 8);
  const inj = top.filter(p => S.inj && S.inj[p.id]).length, rest = (G.teams[u] || []).filter(p => S.dnp && S.dnp[p.id]).length;
  S.tlR = pad(S.tlR, '-') + (win ? 'W' : 'L'); S.tlI = pad(S.tlI, '0') + Math.min(9, inj); S.tlD = pad(S.tlD, '0') + Math.min(9, rest);
}
const WT_MAX = 20;
const wtHas = id => (G.watch || []).some(w => w.id === id);
function wtWhere(p) { return !p ? 'X' : p.team != null ? 'T' + p.team : p.stashOf != null ? 'S' + p.stashOf : G.fa.includes(p) ? 'FA' : G.pending.includes(p) ? 'P' : 'T?'; }
function wtWhereKo(w) { return w === 'X' ? '리그 명단에 없음' : w === 'FA' ? 'FA 시장' : w === 'P' ? '재계약 대기' : w[0] === 'S' ? teamName(+w.slice(1)) + ' 드래프트 권리(해외)' : w[0] === 'T' && w !== 'T?' ? teamName(+w.slice(1)) : '소속 미정'; }
function wtInj(p) { const S = G.S; return !!(S && p && S.inj && S.inj[p.id]); }
function wtMsg(title, body, pid) { addMsg({ from: '관심 선수', type: 'league', title, body, data: { pid } }); }
function wtScan() {
  if (!G || !G.watch || !G.watch.length) return;
  for (const w of G.watch) {
    const p = findPlayer(w.id), now = wtWhere(p), name = p ? p.name : `선수 ${w.id}`, mine = p && p.team === G.user;
    if (now !== w.w) {
      if (now === 'X') wtMsg(`관심 선수 ${name} — 리그 명단에서 사라짐`, `${name}이(가) 더 이상 리그 명단에서 확인되지 않습니다(은퇴·해외 진출 등). 관심 선수 목록에는 남아 있습니다.`, w.id);
      else wtMsg(`관심 선수 ${name} — ${now === 'FA' ? 'FA 시장에 나옴' : now === 'P' ? '재계약 대기' : '소속 변경'}`, `${wtWhereKo(w.w)} → ${wtWhereKo(now)}`, w.id);
      w.w = now;
    }
    const inj = wtInj(p) ? 1 : 0;
    if (inj !== w.i && p) {
      if (inj) { const z = G.S.inj[p.id]; wtMsg(`관심 선수 ${name} 부상`, `${wtWhereKo(now)} · ${z.txt} — ${z.g >= 900 ? '시즌 아웃' : mine ? `약 ${z.g}경기 결장` : z.g <= 3 ? '단기 결장' : '결장 기간 미정'}`, w.id); }
      else wtMsg(`관심 선수 ${name} 복귀`, `${wtWhereKo(now)} · 부상에서 돌아왔습니다.`, w.id);
      w.i = inj;
    }
    if (typeof ensureRumor === 'function') for (const r of ensureRumor()) if (r.pid === w.id && !(w.seen || []).includes(r.id)) { (w.seen = w.seen || []).push(r.id); wtMsg(`관심 선수 ${name} 관련 보도`, `${RM_SRC[r.src] || '소문'} — ${r.hist && r.hist.length ? r.hist[r.hist.length - 1].txt : r.txt} (확인되지 않은 정보 포함)`, w.id); }
  }
}
