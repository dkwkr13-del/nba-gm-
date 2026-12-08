// Views: trade center, negotiations inbox, free agency, contracts & cap, draft & picks.
(function (G) {
  'use strict';
  const UI = G.UI; const S = UI.S; const esc = UI.esc; const { fmtM, seasonLabel, clamp } = G.util; const CBA = G.CBA;
  const V = UI.views;
  const W = () => UI.world();

  // ---------------- Trade center
  function tradeTeams() { const w = W(); return [w.userTid].concat(S.trade.partners); }
  function tmpTrade() {
    const teams = tradeTeams();
    const t = { id: 'tmp', teams, assets: {}, dest: {}, kickerWaive: { ...(S.trade.kickerWaive || {}) } };
    for (const tid of teams) t.assets[tid] = { players: [], picks: [], swaps: [] };
    t.terms = {};
    for (const id of Object.keys(S.trade.sel)) {
      if (!S.trade.sel[id]) continue;
      if (id.startsWith('SW:')) { const g = id.split(':')[2]; if (!t.assets[g]) continue; t.assets[g].swaps.push(id); t.dest[id] = S.trade.dest[id] && teams.includes(S.trade.dest[id]) && S.trade.dest[id] !== g ? S.trade.dest[id] : teams.find(x => x !== g); continue; }
      const from = id.startsWith('P') ? W().players[id].tid : W().picks[id].owner;
      if (!t.assets[from]) continue;
      t.assets[from][id.startsWith('P') ? 'players' : 'picks'].push(id);
      t.dest[id] = S.trade.dest[id] && teams.includes(S.trade.dest[id]) && S.trade.dest[id] !== from ? S.trade.dest[id] : teams.find(x => x !== from);
      const prot = (S.trade.prot || {})[id]; if (prot && !id.startsWith('P')) t.terms[id] = { protection: +prot, chain: [{ protection: +prot }, { protection: 0 }], fallback: 'two-seconds' };
    }
    return t;
  }
  UI.on('to-trade', d => {
    const w = W(); const p = w.players[d.id];
    if (p.tid !== w.userTid && !S.trade.partners.includes(p.tid)) S.trade.partners = [p.tid];
    S.trade.sel[d.id] = true; S.trade.result = null; S.modal = null; S.view = 'trade'; UI.render();
  });
  UI.on('tr-partner', (d, el) => { S.trade.fit = null; const v = el.value; const i = Number(d.i); const p = S.trade.partners.slice(); if (v) p[i] = v; else p.splice(i, 1); S.trade.partners = [...new Set(p.filter(Boolean))]; S.trade.result = null; UI.render(); });
  UI.on('tr-add-team', () => { const w = W(); const free = Object.keys(w.teams).find(t => t !== w.userTid && !S.trade.partners.includes(t)); if (S.trade.partners.length < 3 && free) S.trade.partners.push(free); UI.render(); });
  UI.on('tr-toggle', (d, el) => { S.trade.sel[d.id] = el.checked; S.trade.result = null; UI.render(); });
  UI.on('tr-dest', (d, el) => { S.trade.dest[d.id] = el.value; UI.render(); });
  UI.on('tr-prot', (d, el) => { S.trade.prot = S.trade.prot || {}; if (el.value) S.trade.prot[d.id] = el.value; else delete S.trade.prot[d.id]; S.trade.result = null; UI.render(); });
  UI.on('tr-clear', () => { S.trade.prot = {}; S.trade.sel = {}; S.trade.dest = {}; S.trade.result = null; S.trade.fit = null; S.trade.kickerWaive = {}; UI.render(); });
  UI.on('tr-propose', () => {
    const w = W(); const tmp = tmpTrade();
    if (!Object.keys(tmp.dest).length) return UI.toast('거래 자산을 선택하세요.');
    const t = G.Trade.newTrade(w, tmp.teams, w.userTid);
    t.kickerWaive = { ...(S.trade.kickerWaive || {}) };
    for (const from of tmp.teams) { for (const id of tmp.assets[from].players) G.Trade.addAsset(w, t, from, 'player', id, tmp.dest[id]); for (const id of tmp.assets[from].picks) G.Trade.addAsset(w, t, from, 'pick', id, tmp.dest[id]); for (const id of tmp.assets[from].swaps || []) G.Trade.addAsset(w, t, from, 'swap', id, tmp.dest[id]); } for (const id of Object.keys(tmp.terms || {})) G.Trade.setPickTerms(w, t, id, tmp.terms[id].protection);
    const r = G.Trade.proposeTrade(w, t);
    S.trade.result = { ...r, id: t.id };
    w.decisions.push({ season: w.season, day: w.day, kind: 'trade-proposal', text: `트레이드 제안 (${tmp.teams.map(UI.abbr).join('·')}) → ${r.ok ? r.status : '규정 위반'}` });
    UI.render();
  });
  UI.on('tr-finalize', d => { const w = W(); const r = G.Trade.finalize(w, d.id); S.trade.result = { ...S.trade.result, final: r, status: w.trades[d.id].status }; if (r.ok) { S.trade.sel = {}; S.trade.dest = {}; } UI.toast(r.ok ? '트레이드 확정' : `<span class="err">${esc(r.errors.join(' '))}</span>`); });
  UI.on('tr-accept', d => { const w = W(); const r = G.Trade.userAccept(w, d.id); if (S.trade.result) S.trade.result.final = r; if (r.ok) { S.trade.sel = {}; S.trade.dest = {}; } const it = w.inbox.find(i => i.trade === d.id); if (it) it.read = true; UI.toast(r.ok ? '트레이드 확정' : `<span class="err">${esc(r.errors.join(' '))}</span>`); });
  UI.on('tr-reject', d => { const w = W(); G.Trade.userReject(w, d.id); const it = w.inbox.find(i => i.trade === d.id); if (it) it.read = true; w.decisions.push({ season: w.season, day: w.day, kind: 'trade', text: `제안 거절 (${d.id})` }); UI.render(); });
  UI.on('tr-load', d => { const w = W(); const t = w.trades[d.id]; S.trade.partners = t.teams.filter(x => x !== w.userTid); S.trade.sel = {}; S.trade.dest = {}; for (const id of Object.keys(t.dest)) { S.trade.sel[id] = true; S.trade.dest[id] = t.dest[id]; } S.trade.result = null; S.view = 'trade'; UI.render(); });

  function assetTable(w, tid, tmp, teams) {
    const ps = w.teamRoster[tid].map(id => w.players[id]).filter(p => p.contract.type !== 'twoway').sort((a, b) => CBA.salaryIn(b.contract, w.season) - CBA.salaryIn(a.contract, w.season));
    const picks = Object.values(w.picks).filter(k => k.owner === tid && !k.used && k.year >= w.season && k.year <= w.season + 7).sort((a, b) => a.year - b.year || a.round - b.round);
    const destSel = (id, from) => teams.length > 2 && S.trade.sel[id] ? `<select data-a-change="tr-dest" data-id="${id}" id="d-${id}">${teams.filter(t => t !== from).map(t => `<option value="${t}" ${tmp.dest[id] === t ? 'selected' : ''}>→ ${UI.abbr(t)}</option>`).join('')}</select>` : '';
    return `<div class="tw" style="max-height:380px"><table><thead><tr><th></th><th>선수</th><th class="n">나이</th><th>관측</th><th class="n">연봉</th><th class="n">잔여</th><th></th></tr></thead><tbody>
      ${ps.map(p => `<tr><td><input type="checkbox" id="c-${p.id}" data-a-change="tr-toggle" data-id="${p.id}" ${S.trade.sel[p.id] ? 'checked' : ''}></td><td class="name">${UI.pname(p)} ${UI.injChip(p)}${p.reservedBy ? ' <span class="chip warn">예약됨</span>' : ''}${p.contract.ntc ? ' <span class="chip">NTC</span>' : ''}</td><td class="n">${p.age}</td><td>${UI.ovrCell(p)}</td><td class="n">${fmtM(CBA.salaryIn(p.contract, w.season))}</td><td class="n">${p.contract.end - w.season + 1}년</td><td>${destSel(p.id, tid)}</td></tr>`).join('')}
      ${picks.map(k => `<tr><td><input type="checkbox" id="c-${k.id}" data-a-change="tr-toggle" data-id="${k.id}" ${S.trade.sel[k.id] ? 'checked' : ''}></td><td>${esc(CBA.pickLabel(w, k))}${S.trade.sel[k.id] && k.round === 1 && k.original === tid && k.owner === tid && !k.protection && k.year > w.season ? ` <select data-a-change="tr-prot" data-id="${k.id}" aria-label="보호 조건">${[['', '무보호'], ['3', 'Top-3 보호'], ['5', 'Top-5 보호'], ['10', 'Top-10 보호'], ['14', '로터리 보호']].map(([v, l]) => `<option value="${v}" ${String((S.trade.prot || {})[k.id] || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}${(w.swaps && Object.values(w.swaps).some(x => x.status === 'open' && (x.pickA === k.id || x.pickB === k.id))) ? ' <span class="chip warn">스왑 걸림</span>' : ''}${k.uncertain ? ' <span class="chip warn">원문 불확실</span>' : ''}${k.reservedBy ? ' <span class="chip warn">예약됨</span>' : ''}</td><td></td><td class="note">${esc((k.note || '').slice(0, 40))}</td><td></td><td></td><td>${destSel(k.id, tid)}</td></tr>`).join('')}
      </tbody></table></div>${swapRow(w, tid, teams)}`;
  }
  function swapRow(w, tid, teams) {
    const years = []; for (let y = w.season + 1; y <= w.season + 7; y++) { const k = w.picks[`K${y}-1-${tid}`]; if (k && k.owner === tid && !k.used) years.push(y); }
    if (!years.length) return '';
    return `<div class="row wrap" style="margin-top:6px"><span class="note">1R 스왑 권리 부여:</span>${years.map(y => { const id = `SW:${y}:${tid}`; return `<label class="chip"><input type="checkbox" data-a-change="tr-toggle" data-id="${id}" ${S.trade.sel[id] ? 'checked' : ''}> ${y}</label>${S.trade.sel[id] && teams.length > 2 ? `<select data-a-change="tr-dest" data-id="${id}">${teams.filter(t => t !== tid).map(t => `<option value="${t}" ${S.trade.dest[id] === t ? 'selected' : ''}>→ ${UI.abbr(t)}</option>`).join('')}</select>` : ''}`; }).join('')}</div>`;
  }

  // v0.73: why the deal is blocked and what would fix it (fixes are checked against the validator before they are shown)
  function unblockBox(w, tmp) {
    const list = G.Trade.unblock(w, tmp); if (!list.length) return '';
    return `<div class="callout"><b>막힌 이유와 풀 방법</b>${list.map(x => `<div style="margin-top:6px"><div>${esc(x.problem)}</div>${x.fixes.length ? `<ul style="margin:4px 0 0 18px;padding:0">${x.fixes.map(f => `<li>${esc(f.text)}${f.add ? ` <button class="btn sm" data-a="tr-fix-add" data-id="${f.add.id}" data-to="${f.add.to}">추가</button>` : f.remove ? ` <button class="btn sm" data-a="tr-fix-del" data-id="${f.remove}">빼기</button>` : ''}</li>`).join('')}</ul>` : ''}</div>`).join('')}<div class="note" style="margin-top:6px">제안된 추가·빼기는 리그 규정 검사를 미리 통과하는지 확인한 것입니다. 상대 구단이 받아들일지는 별개입니다.</div></div>`;
  }
  UI.on('tr-fix-add', d => { S.trade.sel[d.id] = true; S.trade.dest = S.trade.dest || {}; if (d.to) S.trade.dest[d.id] = d.to; S.trade.result = null; UI.render(); });
  UI.on('tr-fix-del', d => { delete S.trade.sel[d.id]; S.trade.result = null; UI.render(); });
  V.trade = w => {
    if (!S.trade.partners.length) S.trade.partners = [Object.keys(w.teams).find(t => t !== w.userTid)];
    const teams = tradeTeams();
    const tmp = tmpTrade();
    const hasAssets = Object.keys(tmp.dest).length > 0;
    const v = hasAssets ? CBA.validateTrade(w, tmp) : null;
    const res = S.trade.result;
    const canTrade = !(w.phase === 'regular' && w.day > w.calendar.tradeDeadline) && w.phase !== 'playoffs' && w.phase !== 'playin';
    const opts = cur => Object.values(w.teams).filter(t => t.tid !== w.userTid).map(t => `<option value="${t.tid}" ${cur === t.tid ? 'selected' : ''}>${t.abbr} · ${esc(t.name)} (${G.AI.label(t.strategy)})</option>`).join('');
    const counter = res && res.counterId ? w.trades[res.counterId] : null;
    const resultBox = res && res.status === 'ask' && counter ? `<div class="callout"><b>${UI.abbr(counter.counterBy)} 요구안</b> (협상 시작가 — ${G.Season.dateOf(w, counter.expires.day)}까지 유효)<div class="note">${counter.teams.map(t => `${UI.abbr(t)} 받음: ${Object.keys(counter.dest).filter(id => counter.dest[id] === t).map(id => esc(G.Trade.assetName(w, id))).join(', ') || '없음'}`).join(' · ')}</div><div class="row" style="margin-top:6px"><button class="btn pri" data-a="tr-accept" data-id="${counter.id}">요구안 수락</button><button class="btn" data-a="tr-load" data-id="${counter.id}">편집기로 불러와 재협상</button></div></div>` : res ? (!res.ok ? `<div class="callout bad"><b>${esc(res.title || '리그 규정 위반으로 제안할 수 없습니다.')}</b><br>${res.errors.map(esc).join('<br>')}</div>` :
      res.status === 'agreed' || (w.trades[res.id] && w.trades[res.id].status === 'agreed') ? `<div class="callout good"><b>구두 합의.</b> 상대 구단이 수락했습니다. 최종 승인 시 구단주 승인 → 리그 최종 검증 → 원자적 실행 순으로 처리되며 되돌릴 수 없습니다. 합의는 ${G.Season.dateOf(w, w.trades[res.id].expires.day)}까지 유효합니다.<div class="row" style="margin-top:6px"><button class="btn pri" data-a="tr-finalize" data-id="${res.id}">최종 승인하고 확정</button><button class="btn" data-a="tr-reject" data-id="${res.id}">철회</button></div></div>` :
      res.final && res.final.ok ? `<div class="callout good">트레이드가 확정되었습니다. ${esc(res.final.summary || '')}</div>` :
      res.final && !res.final.ok ? `<div class="callout bad">${res.final.errors.map(esc).join('<br>')}</div>` :
      `<div class="callout warn"><b>거절.</b> ${esc(res.feedback || '')}${G.Talk && w.trades[res.id] && w.trades[res.id].status === 'rejected' && !G.Talk.box(w).some(x => x.trade === res.id) ? ` <button class="btn sm" data-a="talk-trade" data-id="${res.id}">📞 단장과 통화</button>` : ''}${counter ? `<div style="margin-top:6px"><b>상대 역제안</b> (${esc(counter.history[counter.history.length - 1].note)}) — ${G.Season.dateOf(w, counter.expires.day)}까지 유효<div class="note">${counter.teams.map(t => `${UI.abbr(t)} 받음: ${Object.keys(counter.dest).filter(id => counter.dest[id] === t).map(id => esc(G.Trade.assetName(w, id))).join(', ') || '없음'}`).join(' · ')}</div><div class="row" style="margin-top:6px"><button class="btn pri" data-a="tr-accept" data-id="${counter.id}">역제안 수락</button><button class="btn" data-a="tr-load" data-id="${counter.id}">편집기로 불러오기</button></div></div>` : '<p class="note">상대가 받아들일 수 있는 역제안을 찾지 못했습니다.</p>'}</div>`) : '';
    return `${UI.head('트레이드 센터', '상대 구단은 자체 평가로 판단하며 내부 평가액을 알려주지 않습니다. 반응은 제한된 피드백으로만 제공됩니다.')}
      ${!canTrade ? '<div class="callout bad">현재 단계에서는 트레이드할 수 없습니다 (마감 이후 또는 플레이오프).</div>' : ''}
      <div class="row">${S.trade.partners.map((p, i) => `<label class="f">상대 구단 ${i + 1}<select id="tp-${i}" data-a-change="tr-partner" data-i="${i}">${opts(p)}${i > 0 ? '<option value="">— 제외 —</option>' : ''}</select></label>`).join('')}${S.trade.partners.length < 3 ? '<button class="btn" data-a="tr-add-team">구단 추가 (다자 거래)</button>' : ''}<span class="spacer"></span><button class="btn" data-a="tr-clear">초기화</button></div>
      <div class="grid ${teams.length > 2 ? '' : 'two'}">${teams.map(tid => `<section class="panel"><header><h3>${UI.abbr(tid)} 보냄</h3><span class="note">${tid === w.userTid ? '우리 팀' : esc(UI.tname(tid))} · ${UI.levelKo(CBA.capStatus(w, tid).level)} · ${fmtM(CBA.payroll(w, tid))}</span></header>${assetTable(w, tid, tmp, teams)}</section>`).join('')}</div>
      ${hasAssets && UI.dealBoard ? UI.dealBoard(w, tmp, v) : ''}
      <section class="panel"><header><h3>CBA 검증 (실시간)</h3>${hasAssets ? (v.ok ? '<span class="chip good">규정 통과</span>' : '<span class="chip bad">위반</span>') : ''}</header>
        ${hasAssets ? `<div class="tw"><table><thead><tr><th>구단</th><th class="n">보내는 연봉</th><th class="n">받는 연봉</th><th class="n">허용 한도</th><th class="n">거래 전</th><th class="n">거래 후</th><th>거래 후 구간</th><th class="n">정규 로스터</th></tr></thead><tbody>${teams.map(tid => { const r = v.report[tid]; return `<tr><td>${UI.abbr(tid)}</td><td class="n">${fmtM(r.out)}</td><td class="n">${fmtM(r.inn)}</td><td class="n">${r.allowedIn != null ? fmtM(r.allowedIn) : '캡 이하'}</td><td class="n">${fmtM(r.pre)}</td><td class="n">${fmtM(r.post)}</td><td>${esc(postLevel(w, r.post))}${r.tpeUse ? ` · <span class="chip info">TPE ${fmtM(r.tpeUse.amount)} 사용</span>` : ''}${r.tpeCreate > 250000 ? ` · <span class="chip">TPE ${fmtM(r.tpeCreate)} 생성</span>` : ''}${r.hardCapTrigger ? ' · <span class="chip warn">1차 에이프런 하드캡 발생</span>' : ''}${r.kickers && r.kickers.length ? ` · <span class="chip warn">키커 +${fmtM(r.kickers.reduce((a, k) => a + k.amount, 0))}</span>${r.kickers.map(k => (S.trade.kickerWaive || {})[k.pid] == null ? ` <button class="btn sm" data-a="kick-waive" data-id="${k.pid}" data-to="${tid}">${esc(w.players[k.pid].name)} 키커 포기 요청</button>` : '').join('')}` : ''}</td><td class="n">${r.postStd}</td></tr>`; }).join('')}</tbody></table></div>
        ${v.errors.length ? `<div class="callout bad">${v.errors.map(esc).join('<br>')}</div>` : ''}${!v.ok ? unblockBox(w, tmp) : ''}${v.warnings.length ? `<div class="callout warn">${v.warnings.map(esc).join('<br>')}</div>` : ''}
        <div class="row"><span class="note">받는 자산: ${teams.map(t => `${UI.abbr(t)} ← ${Object.keys(tmp.dest).filter(id => tmp.dest[id] === t).map(id => esc(G.Trade.assetName(w, id))).join(', ') || '없음'}`).join(' · ')}</span><span class="spacer"></span>${!v.ok && teams.length === 2 ? `<button class="btn" data-a="tr-broker" ${!canTrade ? 'disabled' : ''}>3구단 중개 요청</button>` : ''}${askTarget(w, tmp) ? `<button class="btn" data-a="tr-ask" data-id="${askTarget(w, tmp)}" ${!canTrade ? 'disabled' : ''}>상대 요구안 받기</button>` : ''}${askTarget(w, tmp) ? `<button class="btn" data-a="tr-fit" data-id="${askTarget(w, tmp)}" ${!canTrade ? 'disabled' : ''}>맞춰 보기</button>` : ''}${openAuctionFor(w, tmp) ? `<button class="btn" data-a="tr-bid" data-id="${openAuctionFor(w, tmp).id}">영입전 입찰로 제출</button>` : ''}<button class="btn pri" data-a="tr-propose" ${!canTrade ? 'disabled' : ''}>제안 보내기</button></div>` : '<p class="note">양쪽 자산을 선택하면 연봉 매칭·에이프런·하드캡·로스터·Stepien 규정을 실시간으로 검증합니다.</p>'}
        ${resultBox}${fitBox(w)}
      </section>
      ${marketPanels(w)}`;
  };
  // v0.74 "맞춰 보기": packages the seller would likely take for the chosen player, each loadable into the editor
  function fitBox(w) {
    const f = S.trade.fit; if (!f) return '';
    if (!f.ok) return `<div class="callout bad"><b>맞춰 보기 불발</b><br>${f.errors.map(esc).join('<br>')}</div>`;
    const p = w.players[f.pid]; if (!p || p.tid !== f.seller) return '';
    const sg = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
    return `<div class="callout"><b>맞춰 보기 — ${esc(p.name)}를 받는 대가로 ${UI.abbr(f.seller)}가 받아들일 만한 조합</b>
      <div class="grid ${f.packages.length > 1 ? 'two' : ''}" style="margin-top:6px">${f.packages.map((k, i) => `<div class="panel" style="padding:8px"><div class="row wrap">${k.tags.map((t, j) => `<span class="chip ${t === '출혈 큼' ? 'warn' : t === '우리에게 유리' ? 'good' : j === 0 ? 'acc' : ''}">${esc(t)}</span>`).join('')}</div>
        <div style="margin-top:4px">보냄: ${k.give.map(id => esc(G.Trade.assetName(w, id)) + (k.via && k.assets[id] === k.via ? ` → ${UI.abbr(k.via)}` : '')).join(' + ')}${(k.back || []).length ? ` · 함께 받음: ${k.back.map(id => esc(G.Trade.assetName(w, id))).join(', ')}` : ''}</div>
        <div class="note">우리 스카우트 기준 가치 ${k.ourRel >= 0 ? '+' : '−'}${Math.abs(k.ourRel * 100).toFixed(0)}% · 이번 시즌 전력(엔진) ${sg(k.engine)} · 페이롤 ${k.payroll >= 0 ? '+' : '−'}${fmtM(Math.abs(k.payroll))}</div>
        <button class="btn sm pri" style="margin-top:4px" data-a="tr-fit-load" data-i="${i}">이 조합 불러오기</button></div>`).join('')}</div>
      <p class="note">상대 구단 자체 평가로 맞춘 조합이라 수락 가능성이 높지만 확정은 아닙니다(관계·그날 기분·다른 협상). 맞춰 보기는 상대 요구안 문의와 같은 하루 3회 한도를 씁니다.</p></div>`;
  }
  // first selected player coming from an AI partner → target for "what would you want?"
  function askTarget(w, tmp) { for (const id of Object.keys(tmp.dest)) if (id.startsWith('P') && tmp.dest[id] === w.userTid && w.players[id].tid !== w.userTid) return id; return null; }
  function openAuctionFor(w, tmp) { return Object.values(w.auctions || {}).find(a => a.status === 'open' && tmp.dest[a.pid] === w.userTid) || null; }
  function marketPanels(w) {
    const auctions = Object.values(w.auctions || {}).filter(a => a.season === w.season).sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || b.opened - a.opened);
    const block = G.Market.leagueBlock(w).filter(x => x.tid !== w.userTid);
    const mine = (w.teams[w.userTid].tradeBlock || []).map(id => w.players[id]).filter(p => p && p.tid === w.userTid);
    const myBid = a => { const b = a.bids.find(x => x.buyer === w.userTid); if (!b) return ''; const t = w.trades[b.tradeId]; return `<span class="chip ${t && t.status === 'executed' ? 'good' : t && t.status === 'lost' ? 'bad' : 'acc'}">${t ? ({ bid: '입찰 중', executed: '낙찰', lost: '탈락', failed: '무효', void: '무효' }[t.status] || t.status) : '—'}</span>`; };
    return `<div class="grid two">
      <section class="panel"><header><h3>영입전 (경쟁 입찰)</h3><span class="note">트레이드 마감 2~3주 전 판매 구단이 공개 · 판매 구단 자체 평가 최고안 낙찰</span></header>
        ${auctions.length ? `<div class="tw"><table><thead><tr><th>대상</th><th>판매</th><th>마감</th><th class="n">관심 구단</th><th>결과</th><th>우리 입찰</th><th></th></tr></thead><tbody>${auctions.map(a => { const p = w.players[a.pid]; return `<tr><td class="name">${UI.pname(p)}</td><td>${UI.abbr(a.seller)}</td><td>${G.Season.dateOf(w, a.closes).slice(5)}</td><td class="n">${a.bids.length}</td><td>${a.status === 'open' ? '<span class="chip acc">진행 중</span>' : a.winner ? `${UI.abbr(a.winner)} 낙찰` : '유찰'}</td><td>${myBid(a)}</td><td>${a.status === 'open' ? `<button class="btn sm" data-a="tr-target" data-id="${a.pid}">편집기로</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="note">이번 시즌 공개된 영입전이 없습니다.</p>'}
        <p class="note">입찰 방법: 대상 선수를 편집기에 넣고 패키지를 구성한 뒤 "영입전 입찰로 제출". 마감일에 규정 재검증 후 결정되며, 그전에는 어떤 자산도 이동하지 않습니다.</p></section>
      <section class="panel"><header><h3>트레이드 블록</h3></header>
        <div class="tw" style="max-height:300px"><table><thead><tr><th>구단</th><th>선수</th><th class="n">나이</th><th>관측</th><th class="n">연봉</th><th></th></tr></thead><tbody>${block.map(x => { const p = w.players[x.pid]; return `<tr><td>${UI.abbr(x.tid)} ${UI.stratChip(w.teams[x.tid].strategy)}</td><td class="name">${UI.pname(p)}</td><td class="n">${p.age}</td><td>${UI.ovrCell(p)}</td><td class="n">${fmtM(CBA.salaryIn(p.contract, w.season))}</td><td><button class="btn sm" data-a="tr-target" data-id="${p.id}">편집기로</button></td></tr>`; }).join('') || '<tr><td class="note">공개된 매물이 없습니다 (정규시즌 중 매주 갱신).</td></tr>'}</tbody></table></div>
        <p class="note">우리 블록: ${mine.map(p => `${esc(p.name)} <button class="btn sm" data-a="block" data-id="${p.id}">해제</button>`).join(' ') || '없음 — 로스터에서 "블록" 버튼으로 등록하면 AI 구단의 문의가 늘어납니다.'}</p></section>
    </div>`;
  }
  function postLevel(w, pay) { const r = CBA.rules(w); return pay > r.apron2 ? '2차 에이프런 초과' : pay > r.apron1 ? '1차 에이프런 초과' : pay > r.tax ? '사치세' : pay > r.cap ? '캡 초과' : '캡 이하'; }

  // ---------------- Inbox / negotiations
  V.inbox = w => {
    const active = Object.values(w.trades).filter(t => t.teams.includes(w.userTid) && ['awaiting-user', 'countered', 'agreed'].includes(t.status) && !(t.status === 'countered' && false));
    const past = Object.values(w.trades).filter(t => t.teams.includes(w.userTid) && !['draft', 'awaiting-user', 'countered', 'agreed'].includes(t.status)).slice(-25).reverse();
    const offers = Object.values(w.offers).filter(o => o.tid === w.userTid).slice(-30).reverse();
    const items = w.inbox.slice().reverse().slice(0, 40);
    const tdesc = t => t.teams.map(tid => `${UI.abbr(tid)} 받음: ${Object.keys(t.dest).filter(id => t.dest[id] === tid).map(id => esc(G.Trade.assetName(w, id))).join(', ') || '없음'}`).join(' · ');
    const stKo = s => ({ bid: '입찰 중', lost: '영입전 탈락', 'awaiting-user': '우리 답변 대기', countered: '역제안', agreed: '구두 합의', executed: '확정', rejected: '거절됨', 'rejected-by-user': '우리가 거절', expired: '만료', withdrawn: '상대 철회', failed: '실패', void: '무효', 'owner-rejected': '구단주 거부', proposed: '제안됨' }[s] || s);
    return `${UI.head('협상함', '제안·역제안·합의·만료 상태와 FA 오퍼, 결정이 필요한 알림을 모아 봅니다.')}
      <section class="panel"><header><h3>진행 중 트레이드</h3></header>${active.length ? active.map(t => `<div class="callout"><div class="row"><span class="chip warn">${stKo(t.status)}</span><b>${t.initiator === w.userTid ? '우리 제안' : UI.abbr(t.initiator) + ' 제안'}</b><span class="note">만료 ${t.expires ? G.Season.dateOf(w, t.expires.day) : '—'}</span></div><p>${tdesc(t)}</p>${t.status === 'awaiting-user' ? offerSummary(w, t) : ''}${(() => { const v = CBA.validateTrade(w, t); return v.ok ? '<span class="chip good">현재 규정 통과</span>' : `<span class="chip bad">현재 규정 위반: ${esc(v.errors[0])}</span>`; })()}<div class="row" style="margin-top:6px">${t.status === 'agreed' ? `<button class="btn pri" data-a="tr-finalize" data-id="${t.id}">최종 승인</button>` : `<button class="btn pri" data-a="tr-accept" data-id="${t.id}">수락</button>`}<button class="btn" data-a="tr-load" data-id="${t.id}">편집기로 재협상</button>${t.status === 'awaiting-user' && t.initiator !== w.userTid && G.Talk && !G.Talk.box(w).some(x => x.kind === 'offer' && x.trade === t.id) ? `<button class="btn" data-a="talk-offer" data-id="${t.id}">📞 상대 단장과 통화</button>` : ''}<button class="btn" data-a="tr-reject" data-id="${t.id}">거절</button></div></div>`).join('') : '<p class="note">진행 중인 트레이드가 없습니다.</p>'}</section>
      <div class="grid two">
        <section class="panel"><header><h3>FA·연장 오퍼</h3></header>${offers.length ? `<div class="tw"><table><thead><tr><th>선수</th><th class="n">기간</th><th class="n">총액</th><th>예외</th><th>상태</th></tr></thead><tbody>${offers.map(o => `<tr><td class="name">${UI.pname(w.players[o.pid])}</td><td class="n">${o.years}년</td><td class="n">${fmtM(o.salaries.reduce((a, b) => a + b, 0))}</td><td>${esc(o.exception || '')}</td><td>${esc(offerKo(o.status))}${o.reason ? ` <span class="note">${esc(o.reason)}${o.hint ? ` (요구 약 ${fmtM(o.hint)}/년)` : ''}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">오퍼 기록 없음</p>'}</section>
        <section class="panel"><header><h3>알림</h3></header>${items.length ? items.map(i => `<div class="row"><span class="chip ${i.read ? '' : 'warn'}">${esc(UI.kindKo(i.kind))}</span><span class="${i.read ? 'muted' : ''}">${esc(i.text)}</span><span class="spacer"></span>${!i.read ? UI.inboxAction(i) : ''}</div>`).join('') : '<p class="note">알림 없음</p>'}</section>
      </div>
      <section class="panel"><header><h3>지난 협상</h3></header><div class="tw"><table><tbody>${past.map(t => `<tr><td>${seasonLabel(t.created.season)} ${t.created.day >= 0 ? G.Season.dateOf(w, t.created.day).slice(5) : ''}</td><td><span class="chip">${stKo(t.status)}</span></td><td>${tdesc(t)}</td><td class="note">${esc((t.history[t.history.length - 1] || {}).note || '')}</td></tr>`).join('') || '<tr><td class="note">없음</td></tr>'}</tbody></table></div></section>`;
  };
  // v0.66 summary of an offer to us, through our own scouts' eyes (observed ratings, our value model)
  function offerSummary(w, t) {
    const u = w.userTid, e = G.Trade.fairness(w, t, u), rep = e.legal && e.legal.report && e.legal.report[u];
    const rel = e.rel, tag = rel >= 0.1 ? ['good', '우리에게 유리'] : rel <= -0.1 ? ['bad', '우리에게 불리'] : ['', '대체로 비슷'];
    const pay = rep ? rep.post - rep.pre : 0;
    return `<div class="row wrap"><span class="chip ${tag[0]}">${tag[1]}</span><span class="note">우리 스카우트 기준 받는 가치 ${e.inVal.toFixed(2)} · 주는 가치 ${e.outVal.toFixed(2)}${e.taxCost > 0.005 ? ` · 사치세 부담 ${e.taxCost.toFixed(2)}` : ''} · 차이 ${e.delta >= 0 ? '+' : ''}${e.delta.toFixed(2)} (${rel >= 0 ? '+' : ''}${(rel * 100).toFixed(0)}%)</span><span class="note">페이롤 ${pay >= 0 ? '+' : '−'}${fmtM(Math.abs(pay))}${rep ? ` → ${fmtM(rep.post)}` : ''}</span>${(() => { const r = G.Trade.rotationDelta(w, t, u, { engine: true }), g = r.engine, sg = x => (x >= 0 ? '+' : '') + x.toFixed(1); const d = g ? g.total : r.delta; return `<span class="chip ${d <= -0.5 ? 'warn' : d >= 0.5 ? 'good' : ''}">이번 시즌 전력 ${sg(d)}</span><span class="note">${g ? `엔진 기준(OVR 환산): 로테이션 OVR ${sg(g.str)} · 라인업 궁합 ${sg(g.fit)} · 연속성 ${sg(g.cont)} (지난 시즌 출전시간 유지 ${(g.contBefore * 100).toFixed(0)}% → ${(g.contAfter * 100).toFixed(0)}%) · ` : ''}상위 가중 OVR ${r.before.toFixed(1)} → ${r.after.toFixed(1)} · 최고 선수 ${r.topBefore.toFixed(0)} → ${r.topAfter.toFixed(0)}</span>`; })()}${e.notes.length ? `<span class="note">${esc(e.notes.join(', '))}</span>` : ''}</div><p class="note">가치는 픽·나이·계약을 포함한 장기 평가라서, 유리한 거래도 이번 시즌 전력은 약해질 수 있습니다.</p>`;
  }
  function offerKo(s) { return { pending: '검토 중', accepted: '계약 체결', rejected: '거절', withdrawn: '철회', expired: '만료', invalid: '규정 위반', matched: '원소속 매칭', void: '무효', agreed: '구두 합의', reneged: '선수 번복', 'withdrawn-agreed': '합의 철회', collapsed: '서명 무산' }[s] || s; }

  // ---------------- Free agency
  // v0.56 summer league (src/abroad.js) and NBA returnees from overseas
  function summerPanel(w) {
    const sl = w.summerLeague, back = w.freeAgents.map(id => w.players[id]).filter(p => p && p.status === 'fa' && p.returnedFrom && p.returnedFrom.season === w.season);
    if ((!sl || sl.season !== w.season) && !back.length) return '';
    const me = sl && sl.season === w.season ? sl.standings.find(x => x.tid === w.userTid) : null;
    return `<section class="panel"><header><h3>서머리그 · 해외 복귀</h3><span class="note">서머리그는 요약 모델(경기 엔진 아님) — 출전 경기는 모든 구단 스카우트의 관측 표본에 절반 가중으로 더해집니다.</span></header>
      ${sl && sl.season === w.season ? `<p>1위 ${UI.abbr(sl.champion)} · 우리 ${me ? `${me.w}-${me.l}` : '—'}</p><div class="tw"><table><thead><tr><th>득점 순위</th><th>구단</th><th class="n">득점</th><th class="n">리바</th><th class="n">어시</th></tr></thead><tbody>${sl.leaders.slice(0, 8).map(x => `<tr class="${x.tid === w.userTid ? 'me' : ''}"><td class="name">${w.players[x.pid] ? UI.pname(w.players[x.pid]) : esc(x.name)}${x.invitee ? ' <span class="note">초청</span>' : ''}</td><td>${x.tid ? UI.abbr(x.tid) : '—'}</td><td class="n">${x.ppg.toFixed(1)}</td><td class="n">${x.rpg.toFixed(1)}</td><td class="n">${x.apg.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">서머리그는 FA 시장 10일째에 열립니다.</p>'}
      ${back.length ? `<p>해외리그에서 돌아온 FA ${back.length}명: ${back.slice(0, 8).map(p => `${UI.pname(p)} <span class="note">(${esc(p.returnedFrom.league)}${p.returnedFrom.buyout ? ', 바이아웃' : ''})</span>`).join(', ')}</p>` : ''}
    </section>`;
  }
  V.fa = w => {
    const season = G.FA.signingSeason(w);
    const fas = w.freeAgents.map(id => w.players[id]).filter(p => p && p.status === 'fa').map(p => ({ p, r: UI.obs(p), ask: G.FA.asking(w, p, season) })).sort((a, b) => b.r.ovr - a.r.ovr).slice(0, 120);
    const st = CBA.capStatus(w, w.userTid, season);
    const r = CBA.rules(w, season);
    const used = (w.teams[w.userTid].exceptionsUsed || {})[season] || {};
    const holds = CBA.faHolds(w, w.userTid);
    const own = fas.filter(x => x.p.lastTid === w.userTid);
    const M = G.FA.means(w, w.userTid, season), openM = M.list.filter(m => m.open && m.key !== 'minimum');
    const MKO = { 'cap-room': '캡 여유', bird: 'Bird', 'early-bird': '얼리 Bird', 'non-bird': '논 Bird', 'NT-MLE': '비납세자 MLE', 'TP-MLE': '납세자 MLE', BAE: 'BAE', minimum: '최저', EXP: '확장팀 특례' };
    // quick estimate for the list (own Bird players and the open composer use the exact G.FA.reach)
    const best = openM.length ? openM.reduce((a, b) => b.amount > a.amount ? b : a) : null;
    const canPay = x => { const mn = CBA.minSalary(w, x.p.yos || 0, season), ownBird = x.p.lastTid === w.userTid && x.p.birdTid === w.userTid && !x.p.renounced; if (ownBird && (x.p.birdYears || 0) >= 2) return { max: Infinity, via: (x.p.birdYears || 0) >= 3 ? 'bird' : 'early-bird' }; if (x.p.lastTid === w.userTid) { const nb = Math.max(mn * 1.2, (x.p.prevSalary || 0) * 1.2); if (!best || nb >= best.amount) return { max: nb, via: 'non-bird' }; } return best && best.amount > mn ? { max: best.amount, via: best.key } : { max: mn, via: 'minimum' }; };
    const f = S.fa; const fp = f.pid ? w.players[f.pid] : null;
    const pend = Object.values(w.offers).filter(o => o.status === 'pending' && o.pid === f.pid);
    return `${UI.head('FA 시장', `${seasonLabel(season)} 시즌 계약 · 선수와 에이전트는 연봉·기간·역할·전력·시장·감독·충성도를 독립적으로 평가합니다. 최고액이 항상 이기지 않습니다.`)}
      <div class="kpis"><div class="kpi"><div class="k">페이롤</div><div class="v">${fmtM(st.payroll)}</div><div class="s">캡 ${fmtM(r.cap)}</div></div><div class="kpi"><div class="k">캡 여유</div><div class="v">${fmtM(st.room - holds)}</div><div class="s">캡홀드 ${fmtM(holds)} 반영</div></div><div class="kpi"><div class="k">단계</div><div class="v">${G.Game.PHASE_KO[w.phase]}</div><div class="s">${w.phase === 'freeagency' ? `D${w.faDay}/${G.Game.FA_DAYS}` : ''}</div></div></div>
      <section class="panel"><header><h3>지금 쓸 수 있는 영입 수단</h3><span class="note">페이롤 ${fmtM(M.pay)}${M.holds ? ` + 캡홀드 ${fmtM(M.holds)}` : ''} · ${esc({ 'under-cap': '캡 아래', 'over-cap': '캡 초과', tax: '사치세 구간', apron1: '1차 에이프런 초과', apron2: '2차 에이프런 초과' }[M.level] || M.level)}${M.hard ? ` · 하드캡(${M.hard === 'apron1' ? '1차' : '2차'} 에이프런)` : ''}</span></header>
        <div class="tw"><table><thead><tr><th>수단</th><th class="n">남은 금액(첫해)</th><th>상태</th></tr></thead><tbody>${M.list.map(m => `<tr><td>${esc(m.label)}</td><td class="n">${m.open ? fmtM(m.amount) : '—'}</td><td>${m.open ? '<span class="chip good">사용 가능</span>' : '<span class="chip">불가</span>'} <span class="note">${esc(m.why)}</span></td></tr>`).join('')}</tbody></table></div>
        <p class="note">우리 팀 출신 FA는 Bird 권리로 캡과 상관없이 재계약할 수 있습니다(Bird·얼리 Bird는 최대 연봉까지 — 이 게임은 얼리 Bird의 175% 한도를 아직 적용하지 않음, 논 Bird는 이전 연봉 또는 최저연봉의 120%까지). ${openM.length ? `외부 FA에게 최저연봉보다 많이 줄 수 있는 최대는 ${fmtM(best.amount)}(${esc(best.label)})입니다.` : '외부 FA에게는 최저연봉 계약만 가능합니다.'}</p></section>
      ${faProcessPanel(w)}${wirePanel(w)}${summerPanel(w)}${UI.faCards ? UI.faCards(w, fas, season) : ''}
      ${own.length ? `<section class="panel"><header><h3>우리 팀 출신 FA (Bird 권리 · 캡홀드)</h3></header><div class="tw"><table><tbody>${own.map(x => `<tr><td class="name">${UI.pname(x.p)} ${x.p.rfa ? '<span class="chip info">RFA</span>' : ''}</td><td>${UI.ovrCell(x.p)}</td><td>Bird ${x.p.birdYears || 0}년</td><td class="n">이전 연봉 ${fmtM(x.p.prevSalary || 0)}</td><td>${x.p.renounced ? '<span class="chip">권리 포기</span>' : `<button class="btn sm" data-a="renounce" data-id="${x.p.id}">권리 포기(캡홀드 해제)</button>`}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      ${fp ? `<section class="panel"><header><h3>${esc(fp.name)} 제안 작성</h3><button class="btn sm" data-a="fa-close">닫기</button></header>
        <p>에이전트 요구: 약 <b>${fmtM(G.FA.asking(w, fp, season))}</b>/년 · 선호 기간 ${G.FA.desiredYears(fp)}년 · 최저 ${fmtM(CBA.minSalary(w, fp.yos || 0, season))} · 최대 ${fmtM(CBA.maxSalary(w, fp.yos || 0, season))}${pend.length ? ` · 현재 경쟁 오퍼 ${pend.filter(o => o.tid !== w.userTid).length}건` : ''}</p>
        ${(() => { const R = G.FA.reach(w, w.userTid, fp, season), ask = G.FA.asking(w, fp, season); return R.ok ? `<p>우리가 지금 낼 수 있는 첫해 최대: <b>${fmtM(R.max)}</b> (${esc(MKO[R.via] || R.via)}) ${R.max >= ask ? '<span class="chip good">요구액 가능</span>' : R.max >= ask * 0.85 ? '<span class="chip warn">요구액의 85% 이상</span>' : '<span class="chip bad">요구액에 크게 못 미침</span>'}</p>` : `<p class="err">지금은 계약할 수 없습니다: ${esc(R.errors.join(' '))}</p>`; })()}
        ${meetBlock(w, fp)}${UI.faPressLine ? UI.faPressLine(w, fp) : ''}
        <div class="row"><label class="f">계약 유형<select id="faType" data-bind="fa.type">${[['vet', '일반'], ['min', '최저연봉'], ['twoway', '투웨이']].concat(w.phase === 'regular' && w.day >= G.Contracts.TEN_DAY_START ? [['ten-day', '10일 계약']] : []).map(([v, l]) => `<option value="${v}" ${f.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${f.type === 'min' && w.phase !== 'regular' ? `<label class="f">비보장(보장일 ${G.Season.dateOf(w, G.Contracts.GUARANTEE_DAY).slice(5)})<input type="checkbox" id="faNG" data-bind="fa.ng" data-lazy="1" ${f.ng ? 'checked' : ''}></label>` : ''}
          ${f.type === 'vet' ? `<label class="f">첫해 연봉($M)<input type="number" id="faFirst" step="0.25" data-bind="fa.first" data-lazy="1" value="${f.first}"></label><label class="f">기간<select id="faYears" data-bind="fa.years" data-lazy="1">${[1, 2, 3, 4, 5].map(n => `<option ${f.years == n ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="f">연 인상률<select id="faRaise" data-bind="fa.raise" data-lazy="1">${[0, 0.03, 0.05, 0.08].map(n => `<option value="${n}" ${f.raise == n ? 'selected' : ''}>${n * 100}%</option>`).join('')}</select></label><label class="f">마지막 해 PO<input type="checkbox" id="faPO" data-bind="fa.po" data-lazy="1" ${f.po ? 'checked' : ''}></label><label class="f">트레이드 키커<select id="faKick" data-bind="fa.kicker" data-lazy="1">${[0, 0.05, 0.1, 0.15].map(n => `<option value="${n}" ${Number(f.kicker || 0) === n ? 'selected' : ''}>${n * 100}%</option>`).join('')}</select></label>` : ''}
          <button class="btn pri" data-a="fa-send">제안 보내기</button>${w.phase === 'freeagency' && fp.lastTid && fp.lastTid !== w.userTid && fp.birdTid === fp.lastTid && f.type === 'vet' ? `<button class="btn" data-a="snt-plan">사인앤트레이드 검토 (${UI.abbr(fp.lastTid)})</button>` : ''}</div>
        ${S.snt && S.snt.pid === fp.id ? `<div class="callout"><b>사인앤트레이드</b> — ${UI.abbr(fp.lastTid)}가 Bird 권리로 재계약한 뒤 즉시 우리에게 트레이드합니다. 3년 이상, 인상률 5% 이하, 우리 팀은 이번 시즌 1차 에이프런 하드캡.<br>${UI.abbr(fp.lastTid)} 요구 보상: ${S.snt.comp.picks.map(id => esc(G.Trade.assetName(w, id))).join(', ') || '없음'} (가치 ${S.snt.comp.value.toFixed(3)} / 필요 ${S.snt.comp.need.toFixed(3)})${S.snt.comp.ok ? '' : ' <span class="err">— 보낼 수 있는 픽으로는 보상이 부족합니다</span>'}<div class="row" style="margin-top:6px"><button class="btn pri" data-a="snt-go" ${S.snt.comp.ok ? '' : 'disabled'}>사인앤트레이드 실행</button></div>${S.snt.result ? `<p class="${S.snt.result.ok ? 'ok' : 'err'}">${S.snt.result.ok ? '사인앤트레이드 완료' : esc(S.snt.result.errors.join(' '))}</p>` : ''}</div>` : ''}
        ${f.result ? `<p class="${f.result.ok ? 'ok' : 'err'}">${f.result.ok ? `제안 전송 (${esc(f.result.offer.exception)}) — 선수는 경쟁 오퍼와 비교 후 결정합니다.` : esc(f.result.errors.join(' '))}</p>` : ''}
      </section>` : ''}
      <section class="panel"><header><h3>FA 목록</h3><span class="note">상위 120명 · 관측 OVR 기준</span></header><div class="tw" style="max-height:560px"><table><thead><tr><th>선수</th><th>포지션</th><th class="n">나이</th><th>관측</th><th>잠재력</th><th class="n">요구 연봉</th><th class="n">우리 최대(추정)</th><th class="n">선호 기간</th><th>이전 소속</th><th>오퍼</th><th></th></tr></thead><tbody>${fas.map(x => { const n = Object.values(w.offers).filter(o => o.pid === x.p.id && o.status === 'pending').length; const mine = Object.values(w.offers).some(o => o.pid === x.p.id && o.tid === w.userTid && o.status === 'pending'); return `<tr><td class="name">${UI.pname(x.p)} ${x.p.rfa ? '<span class="chip info">RFA</span>' : ''}${x.p.undrafted ? ' <span class="chip">미지명</span>' : ''}</td><td>${esc(x.p.pos)}</td><td class="n">${x.p.age}</td><td>${UI.ovrCell(x.p)}</td><td>${UI.potCell(x.p)}</td><td class="n">${fmtM(x.ask)}</td><td class="n">${(() => { const c = canPay(x); return c.max === Infinity ? `<span class="chip good">${esc(MKO[c.via])}</span>` : `<span class="${c.max >= x.ask ? 'ok' : c.max >= x.ask * 0.85 ? '' : 'note'}">${fmtM(c.max)}</span> <span class="note">${esc(MKO[c.via] || c.via)}</span>`; })()}</td><td class="n">${G.FA.desiredYears(x.p)}년</td><td>${UI.abbr(x.p.lastTid)}</td><td>${n ? `<span class="chip ${mine ? 'acc' : ''}">${n}건${mine ? ' (우리 포함)' : ''}</span>` : ''}</td><td><button class="btn sm" data-a="fa-open" data-id="${x.p.id}">제안</button></td></tr>`; }).join('')}</tbody></table></div></section>`;
  };
  function faProcessPanel(w) {
    const F = G.FA, u = w.userTid;
    const mine = Object.values(w.offers).filter(o => o.tid === u && ['agreed', 'reneged', 'withdrawn-agreed', 'collapsed'].includes(o.status) && o.season === w.season);
    const mor = F.inMoratorium(w);
    if (F.frozen(w)) return `<section class="panel"><header><h3>직장폐쇄 — FA·트레이드 동결</h3><span class="chip bad">D${w.faDay}/${F.freezeDays(w)}</span></header><p>노사 협상 결렬로 구단은 선수와 접촉할 수 없습니다. 동결이 풀리면 모라토리엄(${F.MORATORIUM}일)을 거쳐 ${F.moratoriumEnd(w)}일차부터 서명·트레이드가 가능합니다.</p></section>`;
    if (!mor && !mine.some(o => o.status === 'agreed')) return '';
    const ag = F.agreedFor(w, u, null, G.FA.signingSeason(w));
    return `<section class="panel"><header><h3>FA 절차 ${mor ? `<span class="chip warn">모라토리엄 D${w.faDay}/${F.moratoriumEnd(w)}</span>` : ''}</h3><span class="note">관심 전달 → 미팅 → 구두 합의 → 서명</span></header>
      ${mor ? `<p class="note">모라토리엄 기간에는 구두 합의만 가능하고 서명은 ${F.moratoriumEnd(w)}일차에 이뤄집니다(트레이드도 그때부터 실행). 그 사이 다른 구단이 더 좋은 조건으로 끼어들면 선수가 합의를 깰 수 있고, 우리가 철회하면 에이전시 관계가 나빠집니다.</p>` : ''}
      ${ag.n ? `<p>합의 반영 예상: 페이롤 ${fmtM(CBA.payroll(w, u, G.FA.signingSeason(w)) + ag.sal)} · 로스터 +${ag.n}명</p>` : ''}
      ${mine.length ? `<div class="tw"><table><thead><tr><th>선수</th><th>에이전시</th><th class="n">조건</th><th>상태</th><th></th></tr></thead><tbody>${mine.map(o => { const p = w.players[o.pid]; return `<tr><td class="name">${UI.pname(p)}</td><td>${esc(F.agencyName(p))}</td><td class="n">${o.years}년 ${fmtM(o.salaries.reduce((a, b) => a + b, 0))}</td><td><span class="chip ${o.status === 'agreed' ? 'good' : 'bad'}">${esc(offerKo(o.status))}</span></td><td>${o.status === 'agreed' ? `<button class="btn sm danger" data-a="fa-withdraw" data-id="${o.id}">합의 철회</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="note">구두 합의 없음</p>'}</section>`;
  }
  function meetBlock(w, p) {
    const F = G.FA, u = w.userTid;
    if (p.buyoutMkt && !p.buyoutMkt.closed && p.buyoutMkt.season === w.season) {
      const n = Object.values(w.offers).filter(o => o.pid === p.id && o.status === 'pending').length;
      return `<div class="callout"><b>바이아웃 영입전</b> — ${UI.abbr(p.buyoutMkt.from)}에서 바이아웃 · 마감 ${G.Season.dateOf(w, p.buyoutMkt.until).slice(5)} · 제안 ${n}건. 바이아웃 선수는 돈보다 우승 가능성과 출전 시간을 봅니다(최저 연봉 제안이 일반적).</div>`;
    }
    if (w.phase !== 'freeagency' && w.phase !== 'draft') return G.Talk && G.Talk.agentMode(w, p) && !G.Talk.box(w).some(x => x.kind === 'agent' && x.pid === p.id && x.season === w.season) ? `<div class="row"><button class="btn sm" data-a="talk-agent" data-id="${p.id}">💬 에이전트 면담</button><span class="note">제안 전에 에이전트와 이야기하면 이번 시즌 우리 제안 평가가 달라질 수 있습니다.</span></div>` : '';
    const int = p.faInterest && p.faInterest.season === w.season && p.faInterest.tids.includes(u);
    const mt = p.faMeet && p.faMeet[u] && p.faMeet[u].season === w.season ? p.faMeet[u] : null;
    const rivals = p.faMeet ? Object.keys(p.faMeet).filter(t => t !== u && p.faMeet[t].season === w.season).length : 0;
    const verbal = p.verbal && p.verbal.season === w.season ? p.verbal : null;
    return `<div class="callout"><b>에이전시</b> ${esc(F.agencyName(p))} · 우리와의 관계 ${F.agencyRel(w, p, u) >= 0 ? '+' : ''}${F.agencyRel(w, p, u)}${rivals ? ` · 다른 구단 미팅 ${rivals}건` : ''}${verbal ? ` · <span class="chip warn">${UI.abbr(verbal.tid)}와 구두 합의</span>` : ''}
      <div class="row" style="margin-top:6px">${int ? '<span class="chip good">관심 전달함</span>' : `<button class="btn sm" data-a="fa-interest" data-id="${p.id}">관심 전달</button>`}
      ${G.Talk && G.Talk.agentMode(w, p) && !G.Talk.box(w).some(x => x.kind === 'agent' && x.pid === p.id && x.season === w.season) ? `<button class="btn sm" data-a="talk-agent" data-id="${p.id}">💬 에이전트 면담</button>` : ''}
      ${mt ? `<span class="chip">미팅: ${esc(F.PITCH[mt.pitch])}</span> <span class="note">선수가 중시: ${(mt.revealed || []).map(k => esc(F.PITCH[k])).join(', ')}</span>` : int ? Object.entries(F.PITCH).filter(([k]) => k !== 'home' || p.lastTid === u).map(([k, l]) => `<button class="btn sm" data-a="fa-meet" data-id="${p.id}" data-v="${k}">미팅: ${esc(l)}</button>`).join('') : '<span class="note">관심을 전달하면 미팅(설득 방향 선택)을 잡을 수 있습니다.</span>'}</div>
      ${S.faMsg && S.faMsg.pid === p.id ? `<p class="${S.faMsg.ok ? 'ok' : 'err'}">${esc(S.faMsg.text)}</p>` : ''}</div>`;
  }
  function wirePanel(w) {
    if (w.phase !== 'regular' || !G.Waivers) return '';
    const wire = G.Waivers.wire(w);
    if (!wire.length) return '';
    const u = w.userTid;
    return `<section class="panel"><header><h3>웨이버 와이어</h3><span class="note">마감 시 성적 역순으로 우선권 · 클레임하면 남은 계약을 그대로 승계</span></header><div class="tw"><table><thead><tr><th>선수</th><th>관측</th><th>방출 구단</th><th class="n">승계 연봉</th><th class="n">계약 종료</th><th>마감</th><th></th></tr></thead><tbody>${wire.map(e => { const p = w.players[e.pid]; const on = e.claims.includes(u); return `<tr><td class="name">${UI.pname(p)}${e.buyout ? ' <span class="chip info">바이아웃</span>' : ''}</td><td>${UI.ovrCell(p)}</td><td>${UI.abbr(e.from)}</td><td class="n">${fmtM(e.salary)}</td><td class="n">${seasonLabel(p.contract.end)}</td><td>${G.Season.dateOf(w, e.until).slice(5)}</td><td>${e.from === u ? '<span class="note">우리 방출</span>' : `<button class="btn sm ${on ? '' : 'pri'}" data-a="wire-claim" data-id="${p.id}" data-v="${on ? 0 : 1}">${on ? '클레임 취소' : '클레임'}</button>`}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  }
  UI.on('fa-interest', d => { const w = W(); const r = G.FA.expressInterest(w, w.userTid, d.id); S.faMsg = { pid: d.id, ok: r.ok, text: r.ok ? r.text : r.error }; UI.render(); });
  UI.on('fa-meet', d => { const w = W(); const r = G.FA.holdMeeting(w, w.userTid, d.id, d.v); S.faMsg = { pid: d.id, ok: r.ok, text: r.ok ? r.text : r.error }; UI.render(); });
  UI.on('fa-withdraw', d => { const w = W(); const r = G.FA.withdrawAgreement(w, w.userTid, d.id); UI.toast(r.ok ? esc(r.text) : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('wire-claim', d => { const w = W(); const r = G.Waivers.userClaim(w, d.id, d.v === '1'); UI.toast(r.ok ? esc(r.text) : `<span class="err">${esc(r.error)}</span>`); UI.render(); });
  UI.on('fa-open', d => { const w = W(); const p = w.players[d.id]; const season = G.FA.signingSeason(w); S.fa = { pid: d.id, first: Math.round(G.FA.asking(w, p, season) / 1e5) / 10, years: G.FA.desiredYears(p), raise: p.birdTid === w.userTid ? 0.08 : 0.05, po: false, type: 'vet', result: null }; S.modal = null; S.view = 'fa'; UI.render(); window.scrollTo(0, 0); });
  UI.on('fa-close', () => { S.fa.pid = null; UI.render(); });
  UI.on('fa-send', () => {
    const w = W(); const f = S.fa; const p = w.players[f.pid]; const season = G.FA.signingSeason(w);
    let terms;
    if (f.type === 'ten-day') { const r = G.Contracts.signTenDay(w, w.userTid, f.pid); f.result = r.ok ? { ok: true, offer: { exception: `10일 계약 ${G.util.fmtM(r.salary)}` } } : r; if (r.ok) { w.decisions.push({ season: w.season, day: w.day, kind: 'ten-day', text: `${p.name} 10일 계약` }); UI.toast(`${esc(p.name)} 10일 계약 체결`); } return UI.render(); }
    if (f.type === 'min') terms = { first: CBA.minSalary(w, p.yos || 0, season), years: 1, type: 'min', nonGuaranteed: !!f.ng };
    else if (f.type === 'twoway') terms = { first: CBA.rules(w, season).twoWay, years: 1, type: 'twoway', raise: 0 };
    else terms = { first: Math.round(Number(f.first) * 1e6), years: Number(f.years), raise: Number(f.raise), playerOption: !!f.po, kicker: Number(f.kicker) || 0 };
    f.result = G.FA.makeOffer(w, w.userTid, f.pid, { ...terms, startSeason: season });
    if (f.result.ok && w.phase !== 'freeagency') { G.FA.decide(w); const o = f.result.offer; f.result = o.status === 'accepted' ? { ok: true, offer: o } : f.result; if (o.status === 'accepted') UI.toast(`${esc(p.name)} 계약 체결`); }
    UI.render();
  });
  UI.on('renounce', d => { const w = W(); w.players[d.id].renounced = true; w.decisions.push({ season: w.season, day: w.day, kind: 'fa', text: `${w.players[d.id].name} 캡홀드 권리 포기` }); UI.render(); });

  // ---------------- Contracts & cap
  V.cap = w => {
    const tid = w.userTid; const yrs = [0, 1, 2, 3, 4].map(i => w.season + i);
    const ps = w.teamRoster[tid].map(id => w.players[id]).sort((a, b) => CBA.salaryIn(b.contract, w.season) - CBA.salaryIn(a.contract, w.season));
    const t = w.teams[tid];
    const cell = (p, y) => { const s = CBA.salaryIn(p.contract, y); const o = (p.contract.options || []).find(x => x.season === y); const ext = p.extension && y >= p.extension.start ? p.extension.salaries[y - p.extension.start] : 0; if (!s && ext) return `<td class="n" style="color:var(--info)">${fmtM(ext)} 연장</td>`; return `<td class="n">${s ? fmtM(s) : ''}${o ? ` <span class="chip">${o.kind}</span>` : ''}</td>`; };
    const totals = yrs.map(y => CBA.payroll(w, tid, y) + ps.reduce((a, p) => a + (p.extension && y >= p.extension.start && !CBA.salaryIn(p.contract, y) ? (p.extension.salaries[y - p.extension.start] || 0) : 0), 0));
    const st = CBA.capStatus(w, tid);
    const rr = yrs.map(y => CBA.rules(w, y));
    return `${UI.head('계약·샐러리캡', `${rr[0].status === 'official' ? '2026-27 샐러리캡은 실제 수치, 사치세선·에이프런은 2023 CBA 비율로 환산' : '현재 시즌 규정은 시뮬레이션 가상 수치'}이며, 이후 시즌은 리그 수익에 따른 가상 추정치입니다. 소프트캡: Bird 권리·예외로 합법적인 초과 지출이 가능합니다.`)}
      <div class="kpis"><div class="kpi"><div class="k">현재 페이롤</div><div class="v">${fmtM(st.payroll)}</div><div class="s">${UI.levelKo(st.level)}</div></div><div class="kpi"><div class="k">예상 사치세</div><div class="v">${fmtM(st.tax)}</div><div class="s">${(t.taxHistory || []).filter(s => s >= w.season - 4).length >= 3 ? '반복세 적용' : '일반 세율'}</div></div><div class="kpi"><div class="k">하드캡</div><div class="v">${st.hardCap ? (st.hardCap.level === 'apron1' ? '1차' : '2차') : '없음'}</div><div class="s">${st.hardCap ? esc(st.hardCap.reason) : '발생 조건 미충족'}</div></div><div class="kpi"><div class="k">데드캡</div><div class="v">${fmtM((t.deadMoney || []).filter(d => d.season === w.season).reduce((a, b) => a + b.amount, 0))}</div><div class="s">${(t.deadMoney || []).filter(d => d.season === w.season).map(d => esc(d.note || '')).join(', ').slice(0, 60)}</div></div></div>
      <section class="panel"><header><h3>연도별 페이롤</h3></header><div class="tw"><table><thead><tr><th>선수</th><th>유형</th>${yrs.map(y => `<th class="n">${seasonLabel(y)}</th>`).join('')}</tr></thead><tbody>
        ${ps.map(p => `<tr><td class="name">${UI.pname(p)}${p.contract.estimated ? ' *' : ''}${p.contract.ntc ? ' <span class="chip">NTC</span>' : ''}</td><td>${p.contract.type === 'rookie' ? '루키' : p.contract.type === 'twoway' ? '투웨이(캡 제외)' : p.contract.type === 'min' ? '최저' : '일반'}${p.contract.guaranteed === false ? ' · 비보장' : ''}</td>${yrs.map(y => cell(p, y)).join('')}</tr>`).join('')}
        ${(t.deadMoney || []).map(d => `<tr><td class="muted">데드캡 — ${esc(d.note || '')}${d.stretched ? ' (스트레치)' : ''}</td><td></td>${yrs.map(y => `<td class="n">${d.season === y ? fmtM(d.amount) : ''}</td>`).join('')}</tr>`).join('')}
        <tr><td><b>합계 (보장 계약)</b></td><td></td>${totals.map(x => `<td class="n"><b>${fmtM(x)}</b></td>`).join('')}</tr>
        <tr><td class="muted">샐러리캡</td><td></td>${rr.map(r => `<td class="n">${fmtM(r.cap)}${r.status !== 'official' ? '<span class="band">*</span>' : ''}</td>`).join('')}</tr>
        <tr><td class="muted">사치세 라인</td><td></td>${rr.map(r => `<td class="n">${fmtM(r.tax)}</td>`).join('')}</tr>
        <tr><td class="muted">1차 에이프런</td><td></td>${rr.map(r => `<td class="n">${fmtM(r.apron1)}</td>`).join('')}</tr>
        <tr><td class="muted">2차 에이프런</td><td></td>${rr.map(r => `<td class="n">${fmtM(r.apron2)}</td>`).join('')}</tr>
        <tr><td class="muted">캡 여유 / 세금선까지</td><td></td>${totals.map((x, i) => `<td class="n">${fmtM(rr[i].cap - x)} / ${fmtM(rr[i].tax - x)}</td>`).join('')}</tr>
      </tbody></table></div><p class="note">* 원문 자료에 연도별 금액이 없어 추정한 계약 · 캡홀드는 FA 기간에 FA 화면에서 반영됩니다 · TPE·트레이드 키커·스트레치·사인앤트레이드·슈퍼맥스는 v0.7.0부터 적용됩니다.</p></section>
      <section class="panel"><header><h3>트레이드 예외 (TPE)</h3></header>${G.CBA.tpeList(w, tid).length ? `<div class="tw"><table><thead><tr><th>ID</th><th class="n">잔액</th><th>생성</th><th>만료</th></tr></thead><tbody>${G.CBA.tpeList(w, tid).map(x => `<tr><td>${esc(x.id)}${x.aggregated ? ' <span class="chip">합산</span>' : ''}</td><td class="n">${fmtM(x.amount)}</td><td>${seasonLabel(x.created.season)}</td><td>${seasonLabel(x.expires.season)} ${x.expires.day >= 0 ? G.Season.dateOf(w, x.expires.day).slice(5) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">보유 TPE 없음 — 캡 초과 상태에서 받는 연봉보다 많이 보내는 트레이드를 하면 차액만큼 1년 유효한 TPE가 생깁니다.</p>'}<p class="note">TPE로는 연봉 매칭 없이 잔액+$0.25M 이하의 선수를 받을 수 있습니다. 이 게임의 규칙: 거래 전 2차 에이프런 초과 구단은 사용 불가, 거래 후 1차 에이프런 이하만 가능, 여러 선수를 묶어 만든 '합산 TPE'는 거래 후 사치세선 이하일 때만 사용. 사용 시 받는 연봉이 보내는 연봉보다 많으므로 1차 에이프런 하드캡이 적용됩니다.</p></section>
      <section class="panel"><header><h3>적용 규정 (${seasonLabel(w.season)})</h3><span class="chip ${rr[0].status === 'official' ? 'good' : 'warn'}">${rr[0].status === 'official' ? '공식' : '가상'}</span></header>
        <p class="note">출처: ${esc(rr[0].source)} · 발효 ${esc(rr[0].effective)}</p>
        <div class="tw"><table><tbody>${[['샐러리캡', rr[0].cap], ['최소 팀연봉', rr[0].floor], ['사치세', rr[0].tax], ['1차 에이프런', rr[0].apron1], ['2차 에이프런', rr[0].apron2], ['NT-MLE', rr[0].ntmle], ['TP-MLE', rr[0].tpmle], ['Room MLE', rr[0].rmle], ['BAE', rr[0].bae], ['최저연봉(0년차)', rr[0].minByYos[0]], ['투웨이', rr[0].twoWay]].map(([k, v]) => `<tr><td>${k}</td><td class="n">${fmtM(v)}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">구현된 검증: 연봉 매칭 3단계(1차 에이프런 이하) · 1차 에이프런 초과 시 100% 매칭 · 2차 에이프런 연봉 합산 금지·7년 뒤 픽 거래 금지 · MLE/BAE 하드캡 · 로스터 15(오프시즌 21)/투웨이 3 · 7년 초과 픽 거래 금지 · Stepien · 계약 직후 트레이드 제한 · 최대/최저 연봉 · 인상률 8%/5% · Bird/Early Bird/Non-Bird · 반복세.</p></section>`;
  };

  // ---------------- Draft & picks
  // special drafts (expansion / dispersal): our picks when we are a drafter
  function specialDraftPanel(w) {
    const sd = w.specialDraft; if (!sd || sd.done) return '';
    const kind = G.Franchise.KIND_KO[sd.kind], on = sd.order[sd.cursor], mine = on === w.userTid;
    const myPicks = sd.picks.filter(x => x.tid === w.userTid && !x.pass);
    const left = sd.order.slice(sd.cursor).filter(t => t === w.userTid).length;
    const bd = G.Franchise.board(w), GK = { G: '가드', F: '포워드', C: '센터' };
    const pos = S.sdPos || 'all', sort = S.sdSort || 'ovr';
    let opts = mine ? G.Franchise.options(w).map(x => ({ ...x, r: UI.obs(x.p), sal: CBA.salaryIn(x.p.contract, sd.salarySeason), g: G.Franchise.posGroup(x.p.pos), mk: bd.mock[x.p.id] || 999 })) : [];
    if (pos !== 'all') opts = opts.filter(x => x.g === pos);
    const cmp = { ovr: (a, b) => b.r.ovr - a.r.ovr, mock: (a, b) => a.mk - b.mk, need: (a, b) => (bd.need[b.g] > 0) - (bd.need[a.g] > 0) || b.r.ovr - a.r.ovr, room: (a, b) => a.sal - b.sal || b.r.ovr - a.r.ovr }[sort] || ((a, b) => b.r.ovr - a.r.ovr);
    opts = opts.sort(cmp).slice(0, 150);
    const pay = bd.payroll, cap = bd.cap, ap2 = bd.apron2;
    const needRow = Object.keys(bd.target).map(k => `<span class="chip ${bd.need[k] > 0 ? 'warn' : 'good'}">${GK[k]} ${bd.have[k]}/${bd.target[k]}${bd.need[k] > 0 ? ` · ${bd.need[k]}명 필요` : ' · 충족'}</span>`).join('');
    const seg = (key, act, items) => `<div class="seg">${items.map(([v, l]) => `<button class="${key === v ? 'on' : ''}" data-a="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const nextTxt = bd.nextMine < 0 ? '남은 우리 지명 없음' : `다음 우리 차례까지 ${bd.picksBefore}픽${bd.raters.length ? `  · 모의 순위는 그 사이 지명하는 ${bd.raters.length}개 구단 평가 평균` : ''}`;
    return `<section class="panel"><header><h3>${kind}</h3><span class="chip ${mine ? 'good' : ''}">${mine ? '우리 지명 차례' : `${UI.abbr(on)} 지명 중`}</span></header>
      <p class="note">${sd.kind === 'expansion' ? '기존 구단마다 8명을 보호하고, 한 구단에서는 1명만 지명할 수 있습니다. 계약은 그대로 승계됩니다.' : sd.kind === 'fantasy' ? '리그 전체 선수가 한 풀에 있습니다. 스네이크 순서 15라운드, 계약은 그대로이며 2차 에이프런을 넘는 지명은 불가. 지명되지 않은 선수는 FA가 됩니다.' : '해체 구단 선수의 계약을 승계합니다. 지명되지 않은 선수는 FA가 됩니다.'} 진행 ${sd.cursor}/${sd.order.length} · 우리 남은 지명 ${left}회</p>
      <div class="row"><span class="note">포지션 필요도(목표 가드5·포워드6·센터3, 설계값)</span>${needRow}</div>
      <div class="row"><span class="chip">다음 시즌 페이롤 ${G.util.fmtM(pay)}</span><span class="chip ${pay < cap ? 'good' : ''}">캡 ${G.util.fmtM(cap)} ${pay < cap ? `· 여유 ${G.util.fmtM(cap - pay)}` : '초과'}</span><span class="chip ${bd.room > 0 ? '' : 'bad'}">2차 에이프런 ${G.util.fmtM(ap2)} · 여유 ${G.util.fmtM(Math.max(0, bd.room))}</span><span class="chip">${nextTxt}</span></div>
      ${myPicks.length ? `<div class="row">${myPicks.map(x => `<span class="chip">${esc(x.name)}${x.from && w.teams[x.from] ? ' · ' + UI.abbr(x.from) : ''}</span>`).join('')}</div>` : ''}
      ${mine ? `<div class="row"><button class="btn sm" data-a="sd-pass">이번 차례 패스</button><button class="btn sm" data-a="sd-auto">남은 지명 자동 진행</button>${seg(pos, 'sd-pos', [['all', '전체'], ['G', '가드'], ['F', '포워드'], ['C', '센터']])}${seg(sort, 'sd-sort', [['ovr', 'OVR순'], ['mock', '모의 순위'], ['need', '필요 포지션'], ['room', '연봉 낮은순']])}</div>
      <p class="note">모의 순위 = 우리 다음 차례 전에 지명하는 구단들이 자기 평가로 매길 순서(공개 관측치 기준이라 실제와 다를 수 있음). 순위가 ${bd.picksBefore} 이하면 다음 차례 전에 사라질 가능성이 큽니다.</p>
      <div class="tw"><table><thead><tr><th>선수</th><th>포지션</th><th class="n">나이</th><th>OVR(관측)</th><th class="n">모의 순위</th><th>전 소속</th><th class="n">연봉(다음 시즌)</th><th class="n">지명 후 에이프런 여유</th><th class="n">계약 종료</th><th></th></tr></thead><tbody>${opts.map(x => { const after = bd.room - x.sal, gone = bd.nextMine >= 0 && x.mk <= bd.picksBefore; return `<tr><td class="name">${UI.pname(x.p)}</td><td>${esc(x.p.pos)}${bd.need[x.g] > 0 ? ' <span class="chip warn">필요</span>' : ''}</td><td class="n">${x.p.age}</td><td>${UI.ovrCell(x.p)}</td><td class="n">${x.mk < 999 ? x.mk : '—'}${gone ? ' <span class="chip bad">소멸 예상</span>' : ''}</td><td>${x.src ? UI.abbr(x.src) : (x.p.fantasyFrom ? UI.abbr(x.p.fantasyFrom) : '—')}</td><td class="n">${G.util.fmtM(x.sal)}</td><td class="n">${after < 0 ? '<span class="err">초과</span>' : G.util.fmtM(after)}</td><td class="n">${x.p.contract ? G.util.seasonLabel(x.p.contract.end) : '—'}</td><td>${after < 0 ? '<span class="chip bad">에이프런 초과</span>' : `<button class="btn sm pri" data-a="sd-pick" data-id="${x.p.id}">지명</button>`}</td></tr>`; }).join('') || '<tr><td class="note">지명 가능한 선수가 없습니다. 패스하세요.</td></tr>'}</tbody></table></div>` : `<div class="row"><button class="btn pri" data-a="sd-continue">우리 차례까지 진행</button></div>`}
    </section>`;
  }
  UI.on('sd-pos', d => { S.sdPos = d.v; UI.render(); });
  UI.on('sd-sort', d => { S.sdSort = d.v; UI.render(); });
  UI.on('sd-pick', d => { const w = W(); const r = G.Franchise.userPick(w, d.id); if (!r.ok) return UI.toast(`<span class="err">${esc(r.error)}</span>`); UI.toast(`${esc(r.name)} 지명`); G.Franchise.step(w); UI.render(); });
  UI.on('sd-pass', () => { const w = W(); G.Franchise.userPass(w); G.Franchise.step(w); UI.render(); });
  UI.on('sd-auto', () => { const w = W(); G.Franchise.step(w, { auto: true }); UI.toast('특별 드래프트 완료'); UI.render(); });
  UI.on('sd-continue', () => { const w = W(); const r = G.Franchise.step(w); if (r.done) UI.toast('특별 드래프트 완료'); UI.render(); });

  V.draft = w => {
    const tabs = `<div class="seg">${[['board', '유망주 보드'], ['mock', '모의 드래프트'], ['order', '드래프트 진행'], ['picks', '픽 권리']].map(([v, l]) => `<button class="${S.draftTab === v ? 'on' : ''}" data-a="draft-tab" data-v="${v}">${l}</button>`).join('')}</div>`;
    let body = '';
    const d = w.draft;
    const onClock = w.phase === 'draft' && d && d.order[d.cursor];
    if (onClock && onClock.owner === w.userTid) S.draftTab = S.draftTab === 'picks' ? 'picks' : 'board';
    if (S.draftTab === 'board' && UI.draftBoard && !S.draftTable) {
      body = UI.draftBoard(w, onClock);
    } else if (S.draftTab === 'board') {
      const pros = w.prospects.map(id => w.players[id]).filter(p => p.status === 'prospect');
      const ourBoard = G.Draft.board(w, w.userTid);
      const rank = {}; ourBoard.forEach((x, i) => rank[x.id] = i + 1);
      const myTurn = onClock && onClock.owner === w.userTid;
      body = `${myTurn ? `<div class="callout good"><b>${onClock.overall}순위 — 우리 차례입니다.</b> ${onClock.note ? esc(onClock.note) : ''} <button class="btn sm" data-a="draft-auto">스태프 보드 1순위 지명</button></div>` : ''}
        <section class="panel"><header><h3>${w.season} 드래프트 클래스</h3><span class="note">${pros.length}명 · 정렬: 우리 스카우팅 보드 · 정확한 잠재력은 알 수 없습니다</span><button class="btn sm" data-a="db-view" data-v="cards">보드 화면</button></header><div class="tw" style="max-height:620px"><table><thead><tr><th class="n">보드</th><th>유망주</th><th>포지션</th><th class="n">나이</th><th>신체</th><th>출신</th><th>관측 OVR</th><th>잠재력 추정</th><th>신뢰도</th><th>의료</th><th></th></tr></thead><tbody>
        ${pros.sort((a, b) => rank[a.id] - rank[b.id]).map(p => { const r = UI.obs(p); return `<tr><td class="n">${rank[p.id]}</td><td class="name">${UI.pname(p)}${p.publicRank ? ` <span class="band">원문 #${p.publicRank}</span>` : ''}</td><td>${esc(p.pos)}</td><td class="n">${p.age}</td><td>${p.ht}cm/${p.wt}kg · WS ${p.ws}</td><td>${esc(p.origin || '')}</td><td>${UI.ovrCell(p)}</td><td>${UI.potCell(p)}</td><td>${r.confidence}</td><td>${r.medical.known ? r.medical.risk : '—'}</td><td>${myTurn ? `<button class="btn sm pri" data-a="draft-pick" data-id="${p.id}">지명</button>` : ''}</td></tr>`; }).join('')}
        </tbody></table></div></section>`;
    } else if (S.draftTab === 'mock') {
      const m = G.Scouts.mock(w); const ob = G.Draft.board(w, w.userTid); const rk = {}; ob.forEach((x, i) => rk[x.id] = i + 1);
      body = `<section class="panel"><header><h3>모의 드래프트 (언론 컨센서스)</h3><span class="note">${w.draft && w.draft.year === w.season ? '로터리 후 실제 순서' : '현재 순위 기준 예상 순서'} · 공개 정보 기반이라 실제 지명과 다를 수 있습니다</span></header><div class="tw"><table><thead><tr><th class="n">#</th><th>구단</th><th>예상 지명</th><th>포지션</th><th class="n">나이</th><th>출신</th><th class="n">우리 보드</th><th>예상 범위</th></tr></thead><tbody>${m.map(x => { const p = x.pid && w.players[x.pid]; return `<tr class="${x.tid === w.userTid ? 'me' : ''}"><td class="n">${x.overall}</td><td>${x.tid ? UI.abbr(x.tid) : '—'}</td><td class="name">${p ? UI.pname(p) : '—'}</td><td>${p ? esc(p.pos) : ''}</td><td class="n">${p ? p.age : ''}</td><td>${p ? esc(p.origin || '') : ''}</td><td class="n">${p ? rk[p.id] || '—' : ''}</td><td>${x.range}</td></tr>`; }).join('')}</tbody></table></div><p class="note">우리 보드 순위가 모의 드래프트보다 훨씬 높으면 남들이 놓치는 선수(또는 우리 스카우트의 편향)일 수 있습니다.</p></section>`;
    } else if (S.draftTab === 'order') {
      if (!d || d.year !== w.season) body = `<p class="note">드래프트 순서는 플레이오프 종료 후 로터리로 결정됩니다. 현재 순위 기준 로터리 확률(2019 개편): 하위 3팀 각 14%.</p>${lotteryPreview(w)}`;
      else body = `<section class="panel"><header><h3>로터리 결과</h3></header><div class="tw"><table><thead><tr><th class="n">결과</th><th>구단</th><th class="n">로터리 전 순위</th><th></th></tr></thead><tbody>${d.lottery.map(x => `<tr class="${x.tid === w.userTid ? 'me' : ''}"><td class="n">${x.post}</td><td>${UI.abbr(x.tid)}</td><td class="n">${x.pre}</td><td>${x.post < x.pre ? '<span class="chip good">상승</span>' : x.post > x.pre ? '<span class="chip bad">하락</span>' : ''}</td></tr>`).join('')}</tbody></table></div></section>
        <section class="panel"><header><h3>지명 순서</h3><span class="note">${d.cursor}/${d.order.length} 진행</span></header><div class="tw" style="max-height:620px"><table><thead><tr><th class="n">#</th><th>지명권</th><th>원소유</th><th>메모</th><th>지명</th></tr></thead><tbody>${d.order.map((s, i) => { const r = d.results.find(x => x.overall === s.overall); return `<tr class="${s.owner === w.userTid ? 'me' : ''}"><td class="n">${s.overall}</td><td>${s.owner ? UI.abbr(s.owner) : '몰수'}</td><td>${UI.abbr(s.original)}</td><td class="note">${esc(s.note || '')}</td><td>${r ? UI.pname(w.players[r.pid]) : i === d.cursor ? '<span class="chip acc">지명 중</span>' : ''}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    } else {
      const picks = Object.values(w.picks).filter(k => !k.used && k.year >= w.season && (k.owner === w.userTid || k.original === w.userTid)).sort((a, b) => a.year - b.year || a.round - b.round);
      const sws = Object.values(w.swaps || {}).filter(x => x.holder === w.userTid || (x.granters || [x.granter]).includes(w.userTid)).sort((a, b) => a.year - b.year);
      const grps = Object.values(w.pickGroups || {}).filter(g => g.order.includes(w.userTid) || g.picks.some(id => w.picks[id] && w.picks[id].original === w.userTid)).sort((a, b) => a.year - b.year);
      const swapHtml = sws.length ? `<section class="panel"><header><h3>1라운드 스왑 권리</h3></header><div class="tw"><table><thead><tr><th>연도</th><th>보유(더 좋은 픽 선택)</th><th>부여</th><th>보호</th><th>상태</th><th>근거</th></tr></thead><tbody>${sws.map(x => `<tr><td>${x.year}</td><td>${UI.abbr(x.holder)}</td><td>${(x.granters || [x.granter]).map(UI.abbr).join('·')}</td><td>${x.protection ? `Top-${x.protection}` : '—'}</td><td>${x.status === 'exercised' ? `행사 (${x.result.gave}↔${x.result.holderGot}순위)` : x.status === 'declined' ? (x.result && x.result.protectedOut ? '미행사(상대 픽 보호)' : '미행사(자기 픽이 더 좋음)') : ({ open: '대기', void: '소멸' }[x.status] || x.status)}</td><td class="note">${esc(x.note || (x.trade ? '게임 내 트레이드' : ''))}</td></tr>`).join('')}</tbody></table></div><p class="note">스왑이 걸린 픽은 정산 전까지 다른 거래에 넣을 수 없습니다(게임 규칙 단순화). 보유 구단은 드래프트 순서 확정 뒤 두 픽 중 더 높은 순위를 갖습니다.</p></section>` : '';
      const grpHtml = grps.length ? `<section class="panel"><header><h3>조건부 묶음 지명권</h3><span class="note">여러 구단 픽을 드래프트 순위로 나눔</span></header><div class="tw"><table><thead><tr><th>연도</th><th>라운드</th><th>대상 픽</th><th>배분 순서(좋은 픽부터)</th><th>보호</th><th>상태</th></tr></thead><tbody>${grps.map(g => `<tr><td>${g.year}</td><td>${g.round}R</td><td>${g.picks.map(id => UI.abbr(w.picks[id] ? w.picks[id].original : id)).join('·')}</td><td>${g.order.map(t => t === w.userTid ? `<b>${UI.abbr(t)}</b>` : UI.abbr(t)).join(' → ')}</td><td>${Object.entries(g.protect).map(([t, n]) => `${UI.abbr(t)} Top-${n}`).join(', ') || '—'}</td><td>${g.status === 'resolved' ? g.result.slice().sort((a, b) => a.overall - b.overall).map(r => `${r.overall}순위 ${UI.abbr(r.owner)}`).join(', ') : g.status === 'void' ? '소멸' : '대기'}</td></tr>`).join('')}</tbody></table></div><p class="note">${esc(grps.map(g => `${g.year}: ${g.note}`).join(' / '))} · 정산 전까지 거래할 수 없습니다.</p></section>` : '';
      body = swapHtml + grpHtml + `<section class="panel"><header><h3>우리 픽 권리 체인</h3></header><div class="tw"><table><thead><tr><th>연도</th><th>라운드</th><th>원소유</th><th>현재 보유</th><th>보호</th><th>원문 메모</th></tr></thead><tbody>${picks.map(k => `<tr class="${k.owner === w.userTid ? '' : 'muted'}"><td>${k.year}</td><td>${k.round}R</td><td>${UI.abbr(k.original)}</td><td>${k.owner ? UI.abbr(k.owner) : '몰수'}${k.uncertain ? ' <span class="chip warn">불확실</span>' : ''}</td><td>${k.protection ? `Top-${k.protection}${(k.chain || []).length ? ` → ${k.chain.map(c => c.protection ? `Top-${c.protection}` : '무보호').join(' → ')}` : ''}` : '없음'}${k.apronPenalty ? ' <span class="chip bad">에이프런 페널티</span>' : ''}</td><td class="note">${esc(k.note || '')}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">보호 조건이 발동하면 픽은 원소유 구단에 남고, 의무는 다음 해 같은 라운드 픽으로 이월됩니다(기본은 보호 해제, 원문에 규칙이 있으면 그 규칙: 예 DEN Top-5 계속 이월, LAL 2라운드 픽 전환). 스왑 권리와 묶음 조건은 드래프트 순서가 정해지면 자동으로 정산됩니다.</p></section>`;
    }
    return `${UI.head('드래프트·픽 보드', w.phase === 'draft' ? `${w.season} 드래프트 진행 중` : '시즌 중에도 스카우팅 출장으로 정보를 보강할 수 있습니다 (스태프·스카우팅)')}${specialDraftPanel(w)}${tabs}${body}`;
  };
  function lotteryPreview(w) {
    const st = G.Season.standings(w).slice().reverse().slice(0, 14);
    return `<div class="tw"><table><thead><tr><th class="n">예상</th><th>구단</th><th class="n">승-패</th><th class="n">1순위 확률</th><th class="n">Top 4 확률(근사)</th></tr></thead><tbody>${st.map((r, i) => `<tr class="${r.tid === w.userTid ? 'me' : ''}"><td class="n">${i + 1}</td><td>${UI.abbr(r.tid)}</td><td class="n">${r.w}-${r.l}</td><td class="n">${(G.Draft.LOTTERY_ODDS[i] / 10).toFixed(1)}%</td><td class="n">${Math.min(100, G.Draft.LOTTERY_ODDS[i] / 10 * 3.6).toFixed(0)}%</td></tr>`).join('')}</tbody></table></div>`;
  }
  UI.on('draft-tab', d => { S.draftTab = d.v; UI.render(); });
  UI.on('draft-pick', d => { const w = W(); const r = G.Game.userPick(w, d.id); if (!r.ok) return UI.toast(`<span class="err">${esc(r.errors.join(' '))}</span>`); UI.toast(`${esc(w.players[d.id].name)} 지명`); UI.simulate({ until: 'event' }); });
  UI.on('draft-auto', () => { const w = W(); const b = G.Draft.board(w, w.userTid); if (b[0]) { G.Game.userPick(w, b[0].id); UI.simulate({ until: 'event' }); } });
})(globalThis.NBAGM = globalThis.NBAGM || {});
;(function (G) {
  'use strict';
  const UI = G.UI; const S = UI.S; const esc = UI.esc;
  const W = () => UI.world();
  function tmpTradeFromState() {
    const w = W(); const teams = [w.userTid].concat(S.trade.partners);
    const t = { id: 'tmp', teams, assets: {}, dest: {} };
    for (const tid of teams) t.assets[tid] = { players: [], picks: [] };
    for (const id of Object.keys(S.trade.sel)) {
      if (!S.trade.sel[id]) continue;
      const from = id.startsWith('P') ? w.players[id].tid : w.picks[id].owner;
      if (!t.assets[from]) continue;
      t.assets[from][id.startsWith('P') ? 'players' : 'picks'].push(id);
      t.dest[id] = S.trade.dest[id] && teams.includes(S.trade.dest[id]) && S.trade.dest[id] !== from ? S.trade.dest[id] : teams.find(x => x !== from);
    }
    return t;
  }
  function loadTrade(w, t) {
    S.trade.partners = t.teams.filter(x => x !== w.userTid); S.trade.sel = {}; S.trade.dest = {};
    for (const id of Object.keys(t.dest)) { S.trade.sel[id] = true; S.trade.dest[id] = t.dest[id]; }
  }
  UI.on('block', d => { const w = W(); const on = G.Market.toggleUserBlock(w, d.id); w.decisions.push({ season: w.season, day: w.day, kind: 'trade-block', text: `${w.players[d.id].name} 트레이드 블록 ${on ? '등록' : '해제'}` }); UI.render(); });
  UI.on('tr-target', d => { const w = W(); const p = w.players[d.id]; S.trade.partners = [p.tid]; S.trade.sel = { [p.id]: true }; S.trade.dest = {}; S.trade.result = null; UI.render(); window.scrollTo(0, 0); });
  UI.on('tr-ask', d => {
    const w = W(); const p = w.players[d.id];
    const r = G.Market.ask(w, p.tid, d.id, w.userTid);
    w.decisions.push({ season: w.season, day: w.day, kind: 'trade-ask', text: `${p.name} 요구안 문의 → ${r.ok ? '제시됨' : '불발'}` });
    S.trade.result = r.ok ? { ok: true, status: 'ask', counterId: r.trade.id } : { ok: false, errors: r.errors, title: '요구안을 받지 못했습니다.' };
    UI.render();
  });
  UI.on('tr-fit', d => {
    const w = W(); const p = w.players[d.id];
    S.trade.fit = G.Market.fitPackages(w, d.id, w.userTid);
    w.decisions.push({ season: w.season, day: w.day, kind: 'trade-fit', text: `${p.name} 맞춰 보기 → ${S.trade.fit.ok ? S.trade.fit.packages.length + '개 조합' : '불발'}` });
    S.trade.result = null; UI.render();
  });
  UI.on('tr-fit-load', d => {
    const f = S.trade.fit; const k = f && f.packages && f.packages[+d.i]; if (!k) return;
    S.trade.partners = (k.teams || [W().userTid, f.seller]).filter(t => t !== W().userTid); S.trade.sel = {}; S.trade.dest = {}; S.trade.prot = {};
    for (const id of Object.keys(k.assets)) { S.trade.sel[id] = true; S.trade.dest[id] = k.assets[id]; }
    S.trade.result = null; UI.render(); UI.toast('맞춰 본 조합을 불러왔습니다. 확인하고 제안 보내기를 누르세요.');
  });
  UI.on('tr-broker', () => {
    const w = W(); const tmp = tmpTradeFromState();
    const t = G.Trade.newTrade(w, tmp.teams, w.userTid);
    for (const from of tmp.teams) { for (const id of tmp.assets[from].players) G.Trade.addAsset(w, t, from, 'player', id, tmp.dest[id]); for (const id of tmp.assets[from].picks) G.Trade.addAsset(w, t, from, 'pick', id, tmp.dest[id]); for (const id of tmp.assets[from].swaps || []) G.Trade.addAsset(w, t, from, 'swap', id, tmp.dest[id]); } for (const id of Object.keys(tmp.terms || {})) G.Trade.setPickTerms(w, t, id, tmp.terms[id].protection);
    const b = G.Market.broker(w, t);
    delete w.trades[t.id];
    if (!b) { S.trade.result = { ok: false, title: '중개 불발', errors: ['연봉·로스터를 흡수해 줄 제3구단을 찾지 못했습니다 (캡 여유·로스터 자리·대가 조건).'] }; return UI.render(); }
    loadTrade(w, b); delete w.trades[b.id];
    S.trade.result = null;
    w.decisions.push({ season: w.season, day: w.day, kind: 'trade-broker', text: `3구단 중개안 수신 (${b.teams.map(UI.abbr).join('·')})` });
    UI.toast(`${esc(UI.abbr(b.brokeredBy))} 중개안을 편집기에 불러왔습니다. 검토 후 제안하세요.`);
  });
  UI.on('tr-bid', d => {
    const w = W(); const r = G.Market.userBid(w, d.id, tmpTradeFromState());
    S.trade.result = r.ok ? null : { ok: false, errors: r.errors, title: '입찰할 수 없습니다.' };
    if (r.ok) UI.toast('영입전 입찰 접수 — 마감일에 결과가 나옵니다. 그전에는 자산이 이동하지 않습니다.'); else UI.render();
  });
})(globalThis.NBAGM = globalThis.NBAGM || {});
;(function (G) {
  'use strict';
  const UI = G.UI; const S = UI.S; const W = () => UI.world();
  UI.on('snt-plan', () => { const w = W(); const f = S.fa; const p = w.players[f.pid]; const terms = { first: Math.round(Number(f.first) * 1e6), years: Math.max(3, Number(f.years)), raise: Math.min(0.05, Number(f.raise)), kicker: Number(f.kicker) || 0 }; S.snt = { pid: p.id, terms, comp: G.FA.sntCompensation(w, p.lastTid, w.userTid, p.id, terms), result: null }; UI.render(); });
  UI.on('snt-go', () => { const w = W(); const p = w.players[S.snt.pid]; const from = p.lastTid; const r = G.FA.signAndTrade(w, from, w.userTid, p.id, S.snt.terms, { picks: S.snt.comp.picks, players: [] }); S.snt.result = r; w.decisions.push({ season: w.season, day: w.day, kind: 'sign-and-trade', text: `${p.name} 사인앤트레이드 (${UI.abbr(from)}) → ${r.ok ? '완료' : '불발'}` }); UI.render(); });
})(globalThis.NBAGM = globalThis.NBAGM || {});

;(function (G) {
  'use strict';
  const UI = G.UI; const S = UI.S; const W = () => UI.world();
  UI.on('kick-waive', d => { const w = W(); const r = G.Contracts.requestKickerWaiver(w, d.id, d.to); S.trade.kickerWaive = Object.assign({}, S.trade.kickerWaive, { [d.id]: r.ok ? r.fraction : 0 }); UI.toast(UI.esc(r.ok ? r.text : r.error)); w.decisions.push({ season: w.season, day: w.day, kind: 'kicker-waiver', text: r.ok ? r.text : r.error }); });
  UI.on('tr-clear-kw', () => { S.trade.kickerWaive = {}; UI.render(); });
  UI.on('convert-tw', d => { const w = W(); const r = G.Contracts.convertTwoWay(w, w.userTid, d.id, 2); w.decisions.push({ season: w.season, day: w.day, kind: 'two-way', text: `${w.players[d.id].name} 정규 전환 ${r.ok ? '완료' : '불가'}` }); UI.toast(r.ok ? '정규 계약으로 전환했습니다.' : `<span class="err">${UI.esc(r.errors.join(' '))}</span>`); });
})(globalThis.NBAGM = globalThis.NBAGM || {});
