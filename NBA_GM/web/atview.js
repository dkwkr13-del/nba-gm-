/* 역대 기록 화면(2026-12-19): 리그 › 역대 기록 — GOAT 순위·통산·한 시즌·한 경기·플레이오프. 읽기 전용(상태를 바꾸지 않는다) */
const AT_TABS = [['goat', 'GOAT 순위'], ['car', '통산'], ['sea', '한 시즌'], ['gm', '한 경기'], ['po', '플레이오프 통산']];
const AT_CBTN = [['pts', '득점'], ['trb', '리바운드'], ['ast', '어시스트'], ['stl', '스틸'], ['blk', '블록'], ['x3p', '3점'], ['g', '경기'], ['mp', '출전 시간'], ['ws', 'WS'], ['pts_g', '경기당 득점'], ['trb_g', '경기당 리바'], ['ast_g', '경기당 어시'], ['fgp', '야투%'], ['tpp', '3점%'], ['ftp', '자유투%']];
const AT_SBTN = [['pts', '득점'], ['pts_g', '경기당 득점'], ['trb', '리바운드'], ['trb_g', '경기당 리바'], ['ast', '어시스트'], ['ast_g', '경기당 어시'], ['stl', '스틸'], ['blk', '블록'], ['x3p', '3점']];
const atBtn = (k, v, cur, l) => `<button class="${cur === v ? 'on' : ''}" data-a="tab" data-v="${k}" data-s="${v}">${l}</button>`;
const atYrs = r => r.act ? `${r.f - 1}~ <span class="gold">현역</span>${r.tm != null && !r.fa ? ' ' + esc(ABBR[r.tm]) : r.fa ? ' FA' : ''}` : `${r.f - 1}~${String(r.t).slice(2)}`;
const atNm = r => r.pid != null && r.act ? `<b class="clk" data-a="player" data-v="${r.pid}">${esc(r.n)}</b>` : `<b>${esc(r.n)}</b>${r.h ? ' <span class="small dim">HOF</span>' : ''}`;
function atPage() {
  if (typeof atAll !== 'function' || typeof ATD === 'undefined') return '<div class="card muted">역대 기록 자료가 없습니다.</div>';
  const v = UI.tab.atv || 'goat', act = UI.tab.ata === '1', sub = `<div class="sub">${AT_TABS.map(([k, l]) => atBtn('atv', k, v, l)).join('')}</div>`;
  const tog = `<div class="sub">${atBtn('ata', '0', act ? '1' : '0', '전체')}${atBtn('ata', '1', act ? '1' : '0', '현역만')}</div>`;
  let b = '';
  if (v === 'goat') {
    const L = atAll().filter(r => r.sc > 0 && (!act || (r.act && !r.fa))).sort((a, c) => c.sc - a.sc).slice(0, 100), x = r => r.x || {};
    b = `<div class="card"><h3>역대 GOAT 순위 <span class="r small dim">실제 기록 + 게임 시즌</span></h3>${tog}<div class="oa"><table class="mrows small"><tr><th class="r">#</th><th>선수</th><th>기간</th><th class="r">점수</th><th class="r">WS</th><th class="r">전성기</th><th class="r">MVP</th><th class="r">파이널 MVP</th><th class="r">우승</th><th class="r">올-NBA 1st</th><th class="r">올스타</th></tr>
    ${L.map((r, i) => `<tr${r.act && r.tm === me() ? ' class="me"' : ''}><td class="r dim">${i + 1}</td><td>${atNm(r)}</td><td class="dim" data-l="기간">${atYrs(r)}</td><td class="r" data-l="점수"><b>${r.sc.toFixed(1)}</b></td><td class="r" data-l="WS">${r.w.toFixed(0)}</td><td class="r" data-l="전성기">${r.pk.slice(0, 5).reduce((a, c) => a + c, 0).toFixed(0)}</td><td class="r" data-l="MVP">${(x(r).mvp || 0) + (x(r).amvp ? `<span class="dim">+${x(r).amvp}</span>` : '')}</td><td class="r" data-l="파이널 MVP">${x(r).fmvp || 0}</td><td class="r" data-l="우승">${x(r).ring || 0}${x(r).aring ? `<span class="dim">+${x(r).aring}</span>` : ''}</td><td class="r" data-l="올-NBA 1st">${x(r).a1 || 0}</td><td class="r" data-l="올스타">${x(r).as || 0}</td></tr>`).join('')}</table></div>
    <div class="small dim mt-8">점수 = 통산 WS(정규시즌) + 전성기(시즌 WS 상위 5) + MVP 득표 점유율 + MVP·파이널 MVP·올-NBA·올-디펜시브·올스타·올해의 수비수·득점왕 + 우승(그 시즌 팀 내 WS 비중으로 무게). 가중치는 ESPN NBA 75(2022)·디 애슬레틱 Top 75 같은 실제 역대 순위의 상위권과 맞도록 맞춘 추정입니다. ABA 기록(+로 표시)은 일부 무게로 넣었습니다. 1969년 전에는 파이널 MVP가 없었고, 실제 플레이오프 기록은 자료에 없어 넣지 못했습니다. 2025-26 실제 수상은 자료에 아직 없습니다.</div></div>`;
  } else if (v === 'car' || v === 'po') {
    const po = v === 'po', c = UI.tab.atc || 'pts', B = atBoard(c, { act, po }).slice(0, 50), lab = (AT_CBTN.find(z => z[0] === c) || [0, ''])[1];
    b = `<div class="card"><h3>${po ? '플레이오프 통산' : 'NBA 통산'} ${esc(lab)} <span class="r small dim">${po ? '게임 시즌만' : '실제 1946-47~2025-26 + 게임 시즌'}</span></h3><div class="sub">${AT_CBTN.filter(([k]) => !(po && (k === 'ws' || k === 'mp'))).map(([k, l]) => atBtn('atc', k, c, l)).join('')}</div>${tog}
    <div class="oa"><table class="mrows small"><tr><th class="r">#</th><th>선수</th><th>기간</th><th class="r">${esc(lab)}</th><th class="r">경기</th></tr>${B.map(z => `<tr${z.r.act && z.r.tm === me() ? ' class="me"' : ''}><td class="r dim">${z.rk}</td><td>${atNm(z.r)}</td><td class="dim" data-l="기간">${atYrs(z.r)}</td><td class="r" data-l="${esc(lab)}"><b>${z.s}</b></td><td class="r dim" data-l="경기">${(po ? z.r.po : z.r.N)[0].toLocaleString('en-US')}</td></tr>`).join('') || '<tr><td class="muted">기록이 없습니다.</td></tr>'}</table></div>
    <div class="small dim mt-8">${po ? '실제 플레이오프 통산 기록은 자료에 없어, 게임에서 치른 플레이오프만 셉니다.' : 'NBA(BAA 포함) 정규시즌 기록만 셉니다(리그 공식 기준, ABA 제외). 스틸·블록은 1973-74, 턴오버는 1977-78, 3점은 1979-80부터 집계된 기록입니다.'} 경기당 기록은 ${po ? '80경기' : '400경기 또는 1만 점'} 이상, 야투%는 ${po ? '300' : '2,000'}개·3점%는 ${po ? '50' : '250'}개·자유투%는 ${po ? '150' : '1,200'}개 이상 성공한 선수만 셉니다(B-Ref 기준).</div></div>`;
  } else if (v === 'sea') {
    const c = UI.tab.atsc || 'pts', B = atSeasonBoard(c), lab = (AT_SBTN.find(z => z[0] === c) || [0, ''])[1], per = /_g$/.test(c);
    b = `<div class="card"><h3>한 시즌 ${esc(lab)} 역대 순위 <span class="r small dim">실제 + 게임 시즌</span></h3><div class="sub">${AT_SBTN.map(([k, l]) => atBtn('atsc', k, c, l)).join('')}</div>
    <div class="oa"><table class="mrows small"><tr><th class="r">#</th><th>선수</th><th>시즌</th><th>팀</th><th class="r">${esc(lab)}</th></tr>${B.map(z => `<tr${z.real ? '' : ' class="me"'}><td class="r dim">${z.rk}</td><td><b>${esc(z.n)}</b></td><td class="dim" data-l="시즌">${z.y - 1}-${String(z.y).slice(2)}${z.real ? '' : ' <span class="small gold">게임</span>'}</td><td class="dim" data-l="팀">${esc(z.tm || '')}</td><td class="r" data-l="${esc(lab)}"><b>${per ? z.v.toFixed(1) : z.v.toLocaleString('en-US')}</b></td></tr>`).join('')}</table></div>
    <div class="small dim mt-8">NBA(BAA 포함) 정규시즌. 경기당 기록은 그 시즌 최다 경기 수의 70% 이상 뛴 선수만 셉니다.</div></div>`;
  } else {
    const A = G.atg || { r: {}, p: {} }, part = (T, ttl) => `<div class="card"><h3>${ttl}</h3>${AT_GK.map(([k, l]) => { const L = T[k] || []; return `<div class="mt-8"><b>${l}</b>${L.length ? `<table class="small">${L.map((e, i) => `<tr><td class="r dim">${i + 1}</td><td>${esc(e[6])}</td><td class="r"><b>${e[1]}</b></td><td class="dim">${e[2] - 1}-${String(e[2]).slice(2)} · ${esc(ABBR[e[4]] || '')} vs ${esc(ABBR[e[5]] || '')}</td></tr>`).join('')}</table>` : '<div class="small muted">아직 없습니다.</div>'}</div>`; }).join('')}</div>`;
    b = `<div class="grid g2">${part(A.r, '한 경기 최고 기록 · 정규시즌')}${part(A.p, '한 경기 최고 기록 · 플레이오프')}</div><div class="small dim mt-8">게임에서 치른 경기만 셉니다. 실제 기록(윌트 체임벌린 100점, 코비 브라이언트 81점 등)은 경기별 자료가 없어 넣지 못했습니다.</div>`;
  }
  return sub + b;
}
/* 선수 카드: 역대 순위 한 줄 */
function atCard(p) {
  if (typeof atRanks !== 'function' || typeof ATD === 'undefined') return ''; const R = atRanks(p); if (!R || (R.goat > 300 && !R.cat.length)) return '';
  const cat = R.cat.map(([c, rk, v]) => `<span class="pill">통산 ${AT_CAT[c][1]} ${v.toLocaleString('en-US')} · 역대 ${rk}위</span>`).join(' ');
  return `<div class="card mt-10"><h3>역대 순위 <span class="r small dim">실제 기록 + 게임 시즌</span></h3><div>역대 GOAT <b>${R.goat}위</b>${R.act ? ` · 현역 ${R.act}위` : ''} <span class="small dim">(점수 ${R.sc.toFixed(1)})</span></div>${cat ? `<div class="small mt-6">${cat}</div>` : ''}</div>`;
}
