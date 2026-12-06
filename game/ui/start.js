// Start flow (v0.32): title menu → ① how to start → ② club → ③ GM introduction. A preview league is built with the
// same seed so the club cards can show projected strength, payroll and key players that match the real start.
(function (G) {
  'use strict';
  const UI = G.UI, S = UI.S, esc = UI.esc;
  const { fmtM } = G.util;
  const A = () => UI.art;
  const st = () => S.start;
  const MODES = [
    { k: 'real', t: '단장 취임 · 실제 로스터', d: '2026-27 개막 전 실제 로스터·연봉·선수 프로필로 30개 구단 중 하나를 맡습니다.', tag: '추천' },
    { k: 'fictional', t: '가상 리그', d: '모든 구단·선수가 가상입니다. 매번 다른 리그가 만들어집니다.' },
    { k: 'expansion', t: '확장팀 창단', d: '신생 구단 단장으로 확장 드래프트부터 로스터를 만듭니다.' },
    { k: 'scenario', t: '시나리오', d: '목표와 기한이 정해진 도전. 실패하면 경질됩니다.' },
  ];
  const court = `<svg class="court" viewBox="0 0 400 300" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2"><rect x="10" y="10" width="380" height="280" rx="4"/><path d="M200 10V290"/><circle cx="200" cy="150" r="42"/><path d="M10 95H90V205H10 M390 95H310V205H390"/><path d="M10 40H40A110 110 0 0 1 40 260H10 M390 40H360A110 110 0 0 0 360 260H390"/><circle cx="90" cy="150" r="30"/><circle cx="310" cy="150" r="30"/></g></svg>`;

  function preview(mode, seed) {
    const key = `${mode}|${seed}`;
    if (S.startPreview && S.startPreview.key === key) return S.startPreview;
    if (S.startPreview && S.startPreview.key === key + '…') return null;
    S.startPreview = { key: key + '…' };
    setTimeout(() => {
      try {
        const w = G.Game.newGame({ seed, userTid: mode === 'fictional' ? G.World.FICT[0][2][0][0] : 'BOS', mode: mode === 'fictional' ? 'fictional' : 'real', difficulty: 'normal', gmName: 'preview' });
        const ranks = Object.keys(w.teams).map(t => ({ t, r: G.Value.teamRating(w, t) })).sort((a, b) => b.r - a.r);
        const teams = {};
        ranks.forEach(({ t }, i) => {
          const tm = w.teams[t], ros = w.teamRoster[t].map(id => w.players[id]).sort((a, b) => G.Scouting.trueOvr(b) - G.Scouting.trueOvr(a));
          const cs = G.CBA.capStatus(w, t);
          teams[t] = { tid: t, abbr: tm.abbr, name: tm.name, conf: tm.conf, div: tm.division, market: tm.market, rank: i + 1, payroll: cs.payroll, level: cs.level, stars: ros.slice(0, 2).map(p => p.name), owner: tm.owner };
        });
        S.startPreview = { key, teams, n: ranks.length };
      } catch (e) { console.error(e); S.startPreview = { key, error: e.message }; }
      UI.render();
    }, 30);
    return null;
  }
  const levelKo = l => (UI.levelKo ? UI.levelKo(l) : l);
  function steps(n) { return `<ol class="steps">${['시작 방식', '구단', '단장 소개'].map((l, i) => `<li class="${i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''}"><span>${i + 1}</span>${l}</li>`).join('')}</ol>`; }

  function title() {
    const slots = (S.slots || []).filter(s => !/~bak$/.test(s.slot)).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
    return `<div class="title-screen">${court}
      <div class="title-l"><div class="logo-word">FRANCHISE<br><span>ARCHITECT</span></div><p class="lede">확신할 수 없는 선수 가치, 제한된 캡과 픽, 각자 움직이는 다른 구단들. 구단주의 평가를 받으며 팀을 설계하는 NBA 프런트 오피스 시뮬레이션.</p>
        <div class="menu">
          <button class="menu-i pri" data-a="st-step" data-v="1"><b>새 게임</b><small>단장 취임, 가상 리그, 확장팀, 시나리오</small></button>
          <button class="menu-i" data-a="st-continue" ${slots.length ? '' : 'disabled'}><b>이어하기</b><small>${slots.length ? `${esc(slots[0].label || slots[0].slot)} · ${esc((slots[0].savedAt || '').replace('T', ' ').slice(0, 16))}` : '저장된 게임이 없습니다'}</small></button>
          <label class="menu-i file"><b>세이브 파일 불러오기</b><small>JSON 파일 · 검증을 통과해야 열립니다</small><input type="file" accept=".json,application/json" data-a-change="import-file"></label>
        </div>
        ${slots.length > 1 ? `<details class="slots"><summary>다른 저장 ${slots.length - 1}개</summary>${slots.slice(1, 12).map(s => `<button class="slot" data-a="load-slot" data-slot="${esc(s.slot)}"><span>${esc(s.label || s.slot)}</span><span class="note">${esc((s.savedAt || '').replace('T', ' ').slice(0, 16))}</span></button>`).join('')}</details>` : ''}
        <p class="fine">가상의 시뮬레이션입니다. 실제 리그·구단의 승인이나 후원을 받지 않았으며, 구단 마크와 인물 초상은 게임이 만든 그림입니다.</p></div></div>`;
  }
  function step1() {
    const s = st(); s.kind = s.kind || 'real';
    return `${steps(1)}<h1 class="st-h">어떻게 시작할까요</h1>
      <div class="mode-grid">${MODES.map(m => `<button class="mode ${s.kind === m.k ? 'on' : ''}" data-a="st-kind" data-v="${m.k}">${m.tag ? `<span class="chip acc">${m.tag}</span>` : ''}<b>${m.t}</b><small>${m.d}</small></button>`).join('')}</div>
      <div class="st-opts"><div><div class="lbl">난이도</div><div class="seg">${[['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']].map(([v, l]) => `<button class="${s.difficulty === v ? 'on' : ''}" data-a="st-diff" data-v="${v}">${l}</button>`).join('')}</div></div>
        ${s.kind === 'real' || s.kind === 'fictional' ? `<div><div class="lbl">시작 로스터</div><div class="seg">${[['actual', s.kind === 'real' ? '실제 로스터' : '생성 로스터'], ['fantasy', '판타지 드래프트']].map(([v, l]) => `<button class="${(s.startRoster || 'actual') === v ? 'on' : ''}" data-a="st-roster" data-v="${v}">${l}</button>`).join('')}</div></div>` : ''}
        <label class="f">시뮬레이션 시드<input type="text" id="st-seed" data-bind="start.seed" data-lazy="1" value="${esc(s.seed)}" placeholder="비우면 무작위"></label></div>
      ${s.kind === 'real' || s.kind === 'expansion' ? `<p class="note">로스터·연봉(연도별 실제 금액)·옵션·선수 프로필은 Basketball-Reference 자료(2026-12-05 수집)입니다. 미래 지명권 소유는 이전 자료(2026-02-28) 기준입니다. 능력치는 최근 3시즌 기록으로 산정했습니다.</p>` : ''}
      <div class="st-nav"><button class="btn" data-a="st-step" data-v="0">처음 화면</button><button class="btn pri" data-a="st-step" data-v="2" ${s.kind ? '' : 'disabled'}>다음 · 구단 고르기</button></div>`;
  }
  function teamCard(t, on) {
    return `<button class="tcard ${on ? 'on' : ''}" data-a="st-team" data-v="${t.tid}">
      <div class="tc-h">${A().mark(t.tid, 40, t.abbr)}<div><b>${esc(t.name)}</b><small>${esc(t.conf === 'East' ? '동부' : '서부')} · ${esc(t.div || '')}</small></div></div>
      <div class="tc-k"><span><i>예상 전력</i><b>${t.rank}위</b></span><span><i>시장</i><b>${'●'.repeat(t.market)}${'○'.repeat(5 - t.market)}</b></span><span><i>페이롤</i><b>${fmtM(t.payroll)}</b></span></div>
      <div class="tc-s"><span class="chip ${/apron/.test(t.level) ? 'bad' : t.level === 'tax' ? 'warn' : ''}">${esc(levelKo(t.level))}</span><span class="note">핵심: ${t.stars.map(esc).join(', ')}</span></div></button>`;
  }
  function step2() {
    const s = st();
    let body = '';
    if (s.kind === 'expansion') {
      body = `<div class="tgrid">${G.League.CITY_POOL.map(c => `<button class="tcard ${s.expCity === c.abbr ? 'on' : ''}" data-a="st-city" data-v="${c.abbr}"><div class="tc-h">${A().mark(c.abbr, 40, c.abbr)}<div><b>${esc(c.city)} ${esc(c.nick)}</b><small>${c.conf === 'East' ? '동부' : '서부'} · ${esc(c.division)}</small></div></div><div class="tc-k"><span><i>시장</i><b>${'●'.repeat(c.market)}${'○'.repeat(5 - c.market)}</b></span><span><i>시작</i><b>확장 드래프트</b></span></div></button>`).join('')}</div>`;
    } else if (s.kind === 'scenario') {
      body = `<div class="tgrid wide">${Object.entries(G.Scenario.SCEN).map(([id, sc]) => `<button class="tcard ${s.scenario === id ? 'on' : ''}" data-a="st-scen" data-v="${id}"><div class="tc-h"><div><b>${esc(sc.title)}</b><small>${esc(sc.blurb)}</small></div></div><div class="tc-s"><span class="note">목표: ${esc(sc.goalText)}</span></div></button>`).join('')}</div><p class="note">구단은 시나리오가 정합니다.</p>`;
    } else {
      const pv = preview(s.kind === 'fictional' ? 'fictional' : 'real', s.seedUsed);
      if (!pv) body = `<div class="loading"><span class="spin" aria-hidden="true"></span>리그를 만드는 중입니다… 구단별 예상 전력을 계산합니다.</div>`;
      else if (pv.error) body = `<div class="callout bad">미리보기 실패: ${esc(pv.error)}</div>`;
      else {
        const ts = Object.values(pv.teams).sort((a, b) => a.conf.localeCompare(b.conf) || a.name.localeCompare(b.name));
        if (!pv.teams[s.tid]) s.tid = ts[0].tid;
        body = ['East', 'West'].map(cf => `<h3 class="conf-h">${cf === 'East' ? '동부 컨퍼런스' : '서부 컨퍼런스'}</h3><div class="tgrid">${ts.filter(t => t.conf === cf).map(t => teamCard(t, s.tid === t.tid)).join('')}</div>`).join('');
      }
    }
    const ok = s.kind === 'expansion' ? !!s.expCity : s.kind === 'scenario' ? !!s.scenario : !!s.tid;
    return `${steps(2)}<h1 class="st-h">${s.kind === 'expansion' ? '연고 도시를 고르세요' : s.kind === 'scenario' ? '시나리오를 고르세요' : '맡을 구단을 고르세요'}</h1>${body}
      <div class="st-nav sticky"><button class="btn" data-a="st-step" data-v="1">이전</button><button class="btn pri" data-a="st-step" data-v="3" ${ok ? '' : 'disabled'}>다음 · 단장 소개</button></div>`;
  }
  function step3() {
    const s = st(), Pf = G.Profile;
    s.gmPersonality = s.gmPersonality || 'balanced'; s.gmCareer = s.gmCareer || 'rookie'; s.ownerStyle = s.ownerStyle || 'random'; s.avatar = s.avatar == null ? 0 : s.avatar;
    const pv = S.startPreview && S.startPreview.teams, t = s.kind === 'real' || s.kind === 'fictional' ? pv && pv[s.tid] : null;
    const sel = (key, lab, map) => `<label class="f">${lab}<select data-bind="start.${key}">${Object.entries(map).map(([k, v]) => `<option value="${k}" ${s[key] === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select><span class="note">${esc(map[s[key]].desc)}</span></label>`;
    const club = s.kind === 'expansion' ? (G.League.CITY_POOL.find(c => c.abbr === s.expCity) || {}) : null;
    const where = t ? `${A().mark(t.tid, 44, t.abbr)}<div><b>${esc(t.name)}</b><small>예상 전력 ${t.rank}위 · ${fmtM(t.payroll)} · ${esc(levelKo(t.level))}</small></div>` : club ? `${A().mark(club.abbr, 44, club.abbr)}<div><b>${esc(club.city)} ${esc(club.nick)}</b><small>확장팀 · 시장 ${club.market}/5</small></div>` : `<div><b>${esc((G.Scenario.SCEN[s.scenario] || {}).title || '')}</b><small>${esc((G.Scenario.SCEN[s.scenario] || {}).goalText || '')}</small></div>`;
    return `${steps(3)}<h1 class="st-h">단장 소개</h1>
      <div class="gm-grid"><section class="panel"><div class="club-sum">${where}</div>
        <div class="lbl">얼굴</div><div class="avs">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<button class="av ${s.avatar === i ? 'on' : ''}" data-a="st-av" data-v="${i}" aria-label="얼굴 ${i + 1}">${UI.person('gm-face-' + i, { kind: 'staff', size: 56 })}</button>`).join('')}</div>
        <label class="f">이름<input type="text" id="st-name" data-bind="start.gmName" data-lazy="1" value="${esc(s.gmName)}" placeholder="플레이어 GM" maxlength="16"></label></section>
        <section class="panel">${sel('gmPersonality', 'GM 성향', Pf.PERSONALITY)}${sel('gmCareer', '경력', Pf.CAREER)}${sel('ownerStyle', '구단주 성향', Pf.OWNER)}
          <p class="note">성향·경력의 효과는 처음 취임할 때 정해지고, 경기 결과 자체는 바꾸지 않습니다.</p></section></div>
      <div class="st-nav sticky"><button class="btn" data-a="st-step" data-v="2">이전</button><button class="btn pri big" data-a="st-go">이 단장으로 시작</button></div>`;
  }
  UI.startScreen = function () {
    const s = st(); s.step = s.step || 0;
    const body = s.step === 0 ? title() : s.step === 1 ? step1() : s.step === 2 ? step2() : step3();
    return `<div class="start ${s.step === 0 ? 'is-title' : ''}">${body}</div>${S.toast ? `<div class="toast" role="status">${S.toast.msg}</div>` : ''}`;
  };
  UI.on('st-step', d => { const s = st(); s.step = Number(d.v); if (s.step === 2 && !s.seedUsed) s.seedUsed = s.seed || String(Math.floor(Math.random() * 1e9)); if (s.step === 1) s.seedUsed = null; window.scrollTo(0, 0); UI.render(); });
  UI.on('st-kind', d => { const s = st(); s.kind = d.v; s.seedUsed = null; UI.render(); });
  UI.on('st-diff', d => { st().difficulty = d.v; UI.render(); });
  UI.on('st-roster', d => { st().startRoster = d.v; UI.render(); });
  UI.on('st-team', d => { st().tid = d.v; UI.render(); });
  UI.on('st-city', d => { st().expCity = d.v; UI.render(); });
  UI.on('st-scen', d => { st().scenario = d.v; UI.render(); });
  UI.on('st-av', d => { st().avatar = Number(d.v); UI.render(); });
  UI.on('st-continue', async () => { const s = (S.slots || []).filter(x => !/~bak$/.test(x.slot)).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)))[0]; if (s && UI.actions['load-slot']) UI.actions['load-slot']({ slot: s.slot }); });
  UI.on('st-go', () => {
    const s = st(), seed = s.seedUsed || s.seed || String(Math.floor(Math.random() * 1e9));
    const base = { seed, mode: s.kind === 'fictional' ? 'fictional' : 'real', difficulty: s.difficulty || 'normal', gmName: s.gmName || '플레이어 GM', created: new Date().toISOString(), gmPersonality: s.gmPersonality, gmCareer: s.gmCareer, ownerStyle: s.ownerStyle, startRoster: s.kind === 'real' || s.kind === 'fictional' ? s.startRoster : undefined };
    const opts = s.kind === 'expansion' ? { ...base, userTid: 'BOS', expansionCity: s.expCity } : s.kind === 'scenario' ? { ...base, userTid: 'BOS', scenario: s.scenario } : { ...base, userTid: s.tid };
    S.busy = null;
    const w = G.Game.newGame(opts);
    w.gm.avatar = 'gm-face-' + (s.avatar || 0);
    UI.setWorld(w); S.view = s.kind === 'expansion' || w.specialDraft || (s.kind === 'scenario' && G.Scenario.SCEN[s.scenario].expansion) ? 'draft' : 'home';
    s.step = 0; S.startPreview = null; UI.render(); UI.autosave();
  });
})(globalThis.NBAGM = globalThis.NBAGM || {});
