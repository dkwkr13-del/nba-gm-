'use strict';
/* 관심 선수(워치리스트) (통합개발프롬프트 F.1 '홈에는 … 관심 선수 …', 숨은 값 노출 금지).
   - 선수 카드의 ☆/★와 선수 표의 별로 등록한다. 최대 WT_MAX명. G.watch = [{id, d(등록일), w(마지막 위치), i(부상 여부), seen(확인한 소문 id)}] — 세이브에 그대로 남는다.
   - 홈 카드: 팀·포지션·나이·계약·상태(부상·FA·재계약 대기·해외 권리·계약 만료 예정)·이번 시즌 평균(게임 내 기록). 모두 공개 정보.
   - 알림: stepOne마다 wtScan()이 등록 선수의 위치(이적·FA·은퇴/명단 이탈)·부상·복귀·새 소문을 이전 기록과 비교해 달라진 것만 소식함 '리그 소식'(발신 '관심 선수')에 한 건씩 보낸다.
     난수를 쓰지 않고 시뮬을 바꾸지 않는다(명단이 비어 있으면 아무 일도 하지 않는다). 우리 팀 밖 선수의 부상 기간은 엔진 공개 문구와 같게 '단기 결장/미정'으로만 말한다. */
const WT_MAX = 20;
const wtHas = id => (G.watch || []).some(w => w.id === id);
function wtWhere(p) { return !p ? 'X' : p.team != null ? 'T' + p.team : p.stashOf != null ? 'S' + p.stashOf : G.fa.includes(p) ? 'FA' : G.pending.includes(p) ? 'P' : 'T?'; }
function wtWhereKo(w) { return w === 'X' ? '리그 명단에 없음' : w === 'FA' ? 'FA 시장' : w === 'P' ? '재계약 대기' : w[0] === 'S' ? teamName(+w.slice(1)) + ' 드래프트 권리(해외)' : w[0] === 'T' && w !== 'T?' ? teamName(+w.slice(1)) : '소속 미정'; }
function wtInj(p) { const S = G.S; return !!(S && p && S.inj && S.inj[p.id]); }
function wtToggle(id) {
  G.watch = G.watch || []; const i = G.watch.findIndex(w => w.id === id), p = findPlayer(id);
  if (i >= 0) { G.watch.splice(i, 1); toast(`${p ? p.name : '선수'} 관심 선수에서 뺐습니다.`); return; }
  if (!p) return; if (G.watch.length >= WT_MAX) { toast(`관심 선수는 최대 ${WT_MAX}명입니다. 먼저 한 명을 빼 주세요.`); return; }
  const rm = typeof ensureRumor === 'function' ? ensureRumor().filter(r => r.pid === id).map(r => r.id) : [];
  G.watch.push({ id, d: dateStr(), w: wtWhere(p), i: wtInj(p) ? 1 : 0, seen: rm }); toast(`${p.name} 관심 선수로 등록했습니다.`);
}
const wtStar = p => `<button class="wst${wtHas(p.id) ? ' on' : ''}" data-a="watch" data-v="${p.id}" aria-pressed="${wtHas(p.id)}" aria-label="${esc(p.name)} 관심 선수 ${wtHas(p.id) ? '해제' : '등록'}" title="관심 선수 ${wtHas(p.id) ? '해제' : '등록'}">${wtHas(p.id) ? '★' : '☆'}</button>`;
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
function wtStatus(p, w) {
  const S = G.S, live = G.phase === 'reg' || G.phase === 'po', ij = live && S && S.inj && S.inj[p.id], out = [];
  if (ij) out.push(`<span class="bad">🩹 ${esc(ij.txt)} — ${ij.g >= 900 ? '시즌 아웃' : p.team === G.user ? `약 ${ij.g}경기` : ij.g <= 3 ? '단기 결장' : '기간 미정'}</span>`);
  if (w === 'FA') out.push('<span class="blue">FA 시장</span>'); else if (w === 'P') out.push('<span class="gold">재계약 대기</span>');
  else if (p.team != null && p.years <= 1 && live) out.push('<span class="gold">이번 시즌 뒤 계약 만료</span>');
  return out.join(' · ') || '<span class="muted">특이 사항 없음</span>';
}
function watchCard() {
  if (G.user == null) return ''; const L = G.watch || [];
  if (!L.length) return `<div class="card"><h3>관심 선수 <span class="r small muted">0/${WT_MAX}</span></h3><div class="scrow empty">선수 카드의 ☆ 또는 선수 표의 ☆를 누르면 여기에 모아 보고, 이적·부상·복귀·새 보도가 소식함으로 옵니다.</div></div>`;
  const rows = L.map(w => { const p = findPlayer(w.id), now = wtWhere(p), ss = p && p.ss && p.ss.g ? p.ss : null;
    if (!p) return `<tr><td class="nm"><b>선수 ${w.id}</b></td><td colspan="4" class="muted">리그 명단에 없음(은퇴·해외 진출 등)</td><td class="r">${btn('빼기', 'watch', { s: 1, v: w.id })}</td></tr>`;
    return `<tr class="clk" data-a="player" data-v="${p.id}"><td class="nm"><b>${esc(p.name)}</b> <span class="small dim">${posKo(p)} · ${p.age}세</span></td><td class="small">${esc(wtWhereKo(now))}</td>
      <td class="small">${p.team != null || now === 'P' ? `${mon(p.sal)} × ${p.years}년` : '—'}</td><td class="small">${wtStatus(p, now)}</td>
      <td class="r small hm">${ss ? `${(ss.pts / ss.g).toFixed(1)}점 ${(ss.reb / ss.g).toFixed(1)}리바 ${(ss.ast / ss.g).toFixed(1)}어시` : '—'}</td><td class="r">${btn('빼기', 'watch', { s: 1, v: p.id })}</td></tr>`; }).join('');
  return `<div class="card span-all wt"><h3>관심 선수 <span class="r small muted">${L.length}/${WT_MAX} · 달라진 일은 소식함 '리그 소식'으로 옵니다</span></h3><div class="scroll"><table class="wtt"><tr><th>선수</th><th>소속</th><th>계약</th><th>상태</th><th class="r hm">이번 시즌(게임 내 기록)</th><th></th></tr>${rows}</table></div></div>`;
}
