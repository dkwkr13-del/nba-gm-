'use strict';
/* AI 구단 간 협상 (통합개발프롬프트 E.4·K 'AI 간 협상', feedback: 거래는 한 번에 끝나지 않는다)
   ─ 종전: AI 시장이 판매 후보를 고르면 같은 날 바로 체결. 이제: 구매 팀의 제안 → 판매 팀의 평가 → 추가 제시 → 합의/결렬이 며칠에 걸쳐 진행된다.
   ─ 협상 경과는 실제 평가에서 나온다: buildBid가 만든 패키지의 생성 순서(trail: 급여 매칭용 처음 안 → 지명권·선수 추가)가 곧 라운드이고,
     판매 팀은 매 라운드 같은 평가(aiTradeEval)로 받아들일지 정한다(낮은 안에서 받아들이면 일찍 합의). 합의되면 합법성·소속을 다시 확인해 체결(tradeLegal).
   ─ 사용자에게는 공식 거래 발표와 소문(기자 보도: rumor.js가 진행 중인 실제 협상을 취재)로만 보인다. 협상 원장(G.aiNeg)·평가값은 화면에 없다. AI 협상은 소문을 읽지 않는다.
   ─ 한 구단은 동시에 한 협상만(자산 중복 방지), 동시 협상 최대 6건. 난수 미사용(hrand) — 주 난수열 RNG.s는 aiTryTrade의 기존 호출만 쓴다.
   ─ 마감 패닉·데드라인 입찰·경쟁 제안(rival)·드래프트 거래는 종전대로(즉시). AINEG_ON=false면 종전 즉시 체결(비교용). */
let AINEG_ON = true;
const NEG_MAX = 6, NEG_KEEP = 80;
/* 단장 성격(숨은 값, trade_talk.js gmOf): 인내심은 라운드 사이 간격과 철수 문턱·참는 라운드 수에, 정직성은 협상이 새어 나갈 가능성(소문)에 쓴다. 난수 미사용 */
const negPat = t => gmOf(t).patience;
/* 라운드 사이 간격(2026-12-19 "협상은 현실처럼 길게"): 실제 날짜로 시즌 중 3~8일(인내심 높은 판매 단장 +3일, 낮으면 −2일), 오프시즌 1~2주, 마감 5일 전부터는 다음 날.
   종전엔 진행 1~2번(시즌 중 약 2~4일)이라 대부분 며칠 만에 끝났다 */
function negGap(n, k) { const p = negPat(n.s), h = hrand('negnx', n.id, k);
  if (G.phase === 'reg' && G.S && typeof DEADLINE_DAY !== 'undefined' && DEADLINE_DAY - G.S.day <= 5) return 1;
  const D = Math.max(1, (G.phase === 'off' ? 7 : 3) + Math.floor(h * (G.phase === 'off' ? 8 : 6)) + (p > .7 ? 3 : 0) - (p < .25 ? 2 : 0));
  return typeof calSteps === 'function' ? calSteps(D) : Math.max(1, Math.round(D / 2)); }
const negLeakP = n => .3 + .5 * (1 - Math.min(gmOf(n.s).honest, gmOf(n.b).honest));
const negList = () => G.aiNeg || (G.aiNeg = []);
const negBusy = t => negList().some(n => n.st === 'open' && (n.s === t || n.b === t));
function negOpen(bid) {
  if (!bid || !bid.trail || negBusy(bid.s) || negBusy(bid.b) || negList().filter(n => n.st === 'open').length >= NEG_MAX) return 0;
  if (negList().some(n => n.st === 'open' && n.pid === bid.X.id)) return 0;
  const clk = G.clock || 0, n = { id: (G.aiNegId = (G.aiNegId || 0) + 1), s: bid.s, b: bid.b, pid: bid.X.id, trail: bid.trail, i: 0, st: 'open', c0: clk, nx: 0, d0: dateStr(), y: G.year, hist: [] };
  n.hist.push({ d: dateStr(), who: 'b', txt: `${ABBR[n.b]}이(가) ${ABBR[n.s]}에 ${bid.X.name} 문의 — 첫 제안` });
  n.nx = clk + negGap(n, 0); negList().push(n); while (negList().length > NEG_KEEP) { const k = negList().findIndex(z => z.st !== 'open'); if (k < 0) break; negList().splice(k, 1); } return 1;
}
function negClose(n, st, txt) {
  n.st = st; n.hist.push({ d: dateStr(), who: 's', txt }); n.dEnd = dateStr();
  if (st === 'dead' && typeof rmSet === 'function') for (const r of G.rumors || []) if (r.st === 'open' && r.hid && r.hid.neg === n.id) { const X = findPlayer(n.pid); rmSet(r, 'faded', `${X ? X.name : '선수'} 건 — ${ABBR[n.s]}와 ${ABBR[n.b]}의 협상은 결렬된 것으로 알려짐.`); }
}
function negTick() {
  if (!G.aiNeg || !G.aiNeg.length) return; const clk = G.clock || 0;
  for (const n of G.aiNeg) {
    if (n.st !== 'open' || n.nx > clk) continue;
    const X = findPlayer(n.pid);
    if (!X || X.team !== n.s) { negClose(n, 'dead', '선수 소속이 바뀌어 협상 무산'); continue; }
    if (G.over || G.phase === 'po' || (G.phase === 'reg' && (G.flags.deadlinePassed || (G.S && G.S.day >= DEADLINE_DAY)))) { negClose(n, 'dead', '시한이 지나 협상 중단'); continue; }
    const pos = n.trail[n.i], outs = pos.o.map(findPlayer), ks = pos.k.map(pickById);
    if (outs.some(p => !p || p.team !== n.b) || ks.some(k => !k || k.own !== n.b)) { negClose(n, 'dead', '제시 자산이 바뀌어 협상 무산'); continue; }
    const e = aiTradeEval(n.s, outs, [X], ks, [], {}), last = n.i >= n.trail.length - 1;
    if (e.ok) {
      const r = execTradeAB(n.s, n.b, [X.id], pos.o, [], pos.k, 'ai');
      if (r.ok) { n.hist.push({ d: dateStr(), who: 's', txt: `${n.i ? '추가 제시를' : '첫 제안을'} 받아들임 — 체결` }); n.st = 'done'; n.dEnd = dateStr(); }
      else negClose(n, 'dead', '규정 문제로 체결 무산: ' + r.msg);
      continue;
    }
    if (last) { negClose(n, 'dead', '끝내 이견을 좁히지 못함'); continue; }
    { const np = n.trail[n.i + 1], no = np.o.map(findPlayer), nk = np.k.map(pickById); if (no.some(p => !p || p.team !== n.b) || nk.some(k => !k || k.own !== n.b)) { negClose(n, 'dead', '제시 자산이 바뀌어 협상 무산'); continue; }
      const pb = negPat(n.b), be = aiTradeEval(n.b, [X], no, [], nk, {}); if (pb < .3 && n.i >= 2) { negClose(n, 'dead', `${ABBR[n.b]} 단장이 시간을 끌지 말자며 철수`); continue; } if (be.gain < -1.5 - 3 * pb) { negClose(n, 'dead', `${ABBR[n.b]}이(가) 값이 맞지 않는다며 철수`); continue; } }   /* 구매 팀도 같은 평가로 더 얹을지 다시 본다 */
    n.i++; n.hist.push({ d: dateStr(), who: 's', txt: '부족하다며 더 요구' }); n.hist.push({ d: dateStr(), who: 'b', txt: '추가 제시' });
    n.nx = clk + negGap(n, n.i);
  }
}
