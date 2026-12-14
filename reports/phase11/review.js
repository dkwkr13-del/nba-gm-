'use strict';
const id = (key) => document.getElementById(key);
const put = (key, text) => {
  id(key).innerHTML = text;
};
const on = (key, fn, type = 'click') => id(key).addEventListener(type, fn);
const setPressed = (node, filter, value) =>
  node
    .querySelectorAll('[' + filter + ']')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute(filter) === value)));
const data = JSON.parse(id('snapshot').textContent),
  s = data.summary,
  v = data.verification;
const E = data.evidence;
const after = v.after.periods,
  base = s.after.periods;
const groups = Object.keys(v.versions).filter((k) => k !== 'before');
const versions = ['before', ...groups];
const paths = groups.reduce((n, k) => n + s[k].careers, 0);
const seasons = groups.reduce((n, k) => n + s[k].seasons, 0);
const total = (k) => groups.reduce((n, g) => n + v[g].periods.all[k], 0);
const maps = { default: '기본 명단', generated: '생성 명단' };
const esc = (str) =>
  String(str).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const num = (n, d = 1) =>
  n == null ? '—' : n.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const signed = (n, d = 1) => (n > 0 ? '+' : '') + num(n, d);
const integer = (n) => num(n, 0);
const pct = (n, d = 1) => (n == null ? '—' : num(n, d) + '%');
const dollars = (n) => (n == null ? '—' : '$' + integer(n));
const paragraph = (t) => `<p class="foot">${t}</p>`;
const notice = (t) => `<p class="notice">${t}</p>`;
const head = (eyebrow, title, intro) =>
  `<div class="kicker">${eyebrow}</div><h1>${title}</h1><p>${intro}</p>`;
const ribbon = (items) =>
  items
    .map(
      ([label, value, note]) =>
        `<div><small>${label}</small><strong>${value}</strong>${note ? '<small>' + note + '</small>' : ''}</div>`
    )
    .join('');
const card = (text, value, explain) =>
  `<div class="block summary"><span>${text}</span><strong>${value}</strong><p>${explain}</p></div>`;
function table(title, headers, rows, limit = false, stack = false) {
  return `<div class="table-box${limit ? ' rows-limit' : ''}${stack ? ' stack-records' : ''}" role="region" aria-label="${esc(title)}" tabindex="0"><table aria-label="${esc(title)}">
    <thead><tr>${headers.map((name) => '<th scope="col">' + name + '</th>').join('')}</tr></thead>
    <tbody>${rows
      .map(
        (row) =>
          '<tr><th scope="row">' +
          row[0] +
          '</th>' +
          row
            .slice(1)
            .map(
              (a, col) => (stack ? '<td data-label="' + esc(headers[col + 1]) + '">' : '<td>') + a + '</td>'
            )
            .join('') +
          '</tr>'
      )
      .join('')}</tbody>
  </table></div>`;
}
function options(key, label, values, value) {
  return `<label>${label}<select id="${key}">${Object.entries(values)
    .map(([k, v]) => `<option value="${k}"${value === k ? ' selected' : ''}>${v}</option>`)
    .join('')}</select></label>`;
}
function buttons(attr, labels, value) {
  return Object.entries(labels)
    .map(
      ([k, label]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === value}">${label}</button>`
    )
    .join('');
}
function bind(node, attr, fn) {
  node.querySelectorAll('[' + attr + ']').forEach((b) =>
    b.addEventListener('click', () => {
      const value = b.getAttribute(attr);
      setPressed(node, attr, value);
      fn(value);
    })
  );
}
const pickRow = (ver, mode, afterYears, low = 1, high = 60) =>
  data.cohorts.find(
    (r) =>
      r.version === ver && r.mode === mode && r.low === low && r.high === high && r.after_years === afterYears
  );
const stageMap = {
  8: [
    '대학에서 프로까지',
    '두 해 전부터 지켜보고 편입, 해외 이적, 참가 철회 뒤의 기록을 같은 선수로 이어 봅니다.',
  ],
  9: ['뉴스와 취재', '루머를 확인하고 질문에 답합니다. 과거의 발언은 다음 협상과 후속 취재에 남습니다.'],
  10: [
    '해임과 재취업',
    '감독 해지 비용을 살피고 개인 단장으로 이직합니다. 예전에 만난 구단주와 동료를 다시 만날 수 있습니다.',
  ],
  11: [
    '계약 검증과 경기 조정',
    '연봉표와 원픽의 근거를 열고 3-2-1 추첨을 재생합니다. 플레이오프에서는 상대 에이스 수비를 결정합니다.',
  ],
};
function overview() {
  const a = pickRow('after', 'default', 10),
    b = pickRow('after', 'generated', 10);
  put(
    'opening',
    `2027년 지명자 60명 중 열 시즌 뒤 정규 또는 투웨이 계약을 가진 선수는 주 표본의 기본 명단에서 평균 <strong class="sky">${num(a.mean_active, 2)}명</strong>, 생성 명단에서 <strong class="hot">${num(b.mean_active, 2)}명</strong>이었습니다. 지명 순위와 첫해 능력치에 따라 차이가 납니다.`
  );
  const hero = data.images.find((img) => img.id === '86-alumni');
  put('cover-game', `<img src="${hero.wide}" alt="${hero.title}">`);
  put('cover-caption', `실제 플레이　/　${hero.title} · 클릭하면 확대`);
  on('cover-game', () => zoom(hero, hero.wide));
  put(
    'scope',
    ribbon([
      ['11단계 커리어', integer(paths) + '개', '같은 시드의 두 명단 포함'],
      ['진행한 시즌', integer(seasons) + '시즌', '7단계 비교판 제외'],
      ['정규시즌', integer(total('games')) + '경기', '플레이오프 별도'],
      ['대학·해외 리그', integer(total('amateur_games')) + '경기', '가상 7개 리그'],
    ])
  );
  put(
    'stages',
    Object.entries(stageMap)
      .map(
        ([k, [title, desc]]) =>
          `<button class="stage" data-stage="${k}"><span class="no">${String(k).padStart(2, '0')}</span><span><b>${title} ↗</b>${desc}</span></button>`
      )
      .join('')
  );
  document.querySelectorAll('[data-stage]').forEach((el) =>
    el.addEventListener('click', () => {
      filterPhotos(el.dataset.stage);
      location.hash = 'screens';
    })
  );
  put(
    'sample-table',
    table(
      '검증 표본',
      ['표본', '커리어', '진행 시즌', '정규 경기', '정합성 경고'],
      versions.map((k) => [
        v.versions[k],
        s[k].careers,
        s[k].seasons,
        integer(s[k].seasons * 1230),
        integer(s[k].warnings),
      ])
    )
  );
  put(
    'method',
    `7단계와 11단계의 주 표본은 같은 ${s.after.careers / 2}개 시드와 구단에서 두 종류의 2027년 명단을 비교했습니다. 시드가 같아도 새 사건이 생기면 이후 경기가 달라집니다. 한 커리어의 연도별 결과에는 앞선 시즌의 영향이 남습니다. 정합성 경고는 일정, 출전 기록, 지명권과 계약 등 검사에 걸린 건수입니다. 밸런스 목표와의 차이는 항목별로 따로 표시합니다.`
  );
}
let photos = data.images,
  position = 0,
  phone = false;
function zoom(item, src) {
  put('picture-title', esc(item.title));
  const holder = document.querySelector('.zoom');
  holder.innerHTML = `<img src="${src}" alt="${esc(item.title)}">`;
  id('viewer').showModal();
  holder.scrollTo(0, 0);
}
function photo() {
  const item = photos[position];
  const src = (phone && item.mobile) || item.wide;
  id('still').classList.toggle('phone', !!(phone && item.mobile));
  put('still', `<img src="${src}" alt="${esc(item.title)} 게임 캡처">`);
  put('photo-name', esc(item.title));
  put('photo-info', esc(item.caption) + (phone && !item.mobile ? ' 이 장면은 PC 화면으로 제공합니다.' : ''));
  put('photo-count', `${position + 1} / ${photos.length}`);
  setPressed(id('film'), 'data-frame', String(position));
  id('still').onclick = () => zoom(item, src);
}
function filterPhotos(group) {
  photos = data.images.filter((i) => !group || i.group === group);
  position = 0;
  setPressed(id('photo-filters'), 'data-group', group);
  put(
    'film',
    photos
      .map((item, i) => `<button data-frame="${i}"><span>${item.group}단계</span>${esc(item.title)}</button>`)
      .join('')
  );
  bind(id('film'), 'data-frame', (i) => {
    position = Number(i);
    photo();
  });
  photo();
}
function gallery() {
  put(
    'screens',
    head(
      '화면 기록　/　' + data.images.length + '개 장면',
      '직접 플레이한 화면',
      '이미지를 누르면 원본 크기로 열립니다. 사진에 초점을 두고 좌우 방향키로도 넘길 수 있습니다.'
    ) +
      `<div class="filters" id="photo-filters">${buttons('data-group', { 8: '8 · 유망주', 9: '9 · 뉴스', 10: '10 · 인사', 11: '11 · 검증과 경기', '': '전체' }, '')}</div>
 <div class="gallery"><nav id="film" aria-label="화면 선택"></nav><figure>
 <div class="heading"><h3 id="photo-name"></h3><div class="options" id="views">${buttons('data-view', { wide: 'PC', mobile: '모바일' }, 'wide')}</div></div>
 <button class="preview" id="still" aria-keyshortcuts="ArrowLeft ArrowRight" aria-label="선택 사진 확대"></button>
 <figcaption id="photo-info" aria-live="polite"></figcaption>
 <div class="paging"><button type="button" id="back">← 이전</button><span id="photo-count"></span><button type="button" id="next">다음 →</button></div>
 </figure></div>`
  );
  bind(id('photo-filters'), 'data-group', filterPhotos);
  bind(id('views'), 'data-view', (kind) => {
    phone = kind === 'mobile';
    photo();
  });
  on('next', () => {
    position = (position + 1) % photos.length;
    photo();
  });
  on('back', () => {
    position = (position + photos.length - 1) % photos.length;
    photo();
  });
  on(
    'still',
    (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      id(e.key === 'ArrowLeft' ? 'back' : 'next').click();
    },
    'keydown'
  );
  on('dismiss', () => id('viewer').close());
  filterPhotos('');
}

const bands = [
  [1, 5],
  [6, 14],
  [15, 30],
  [31, 45],
  [46, 60],
  [61, 61],
  [1, 60],
];
const band = (a, b) => (a === 61 ? '미지명' : a === 1 && b === 60 ? '지명 전체' : a + '~' + b + '위');
function twoGroups(rows, first, second) {
  return `<div class="legend"><span><i style="background:var(--sky)"></i>${first}</span><span><i style="background:var(--gold)"></i>${second}</span></div><div class="bars">${rows.map(([k, a, b]) => `<div class="barline"><strong>${k}</strong><span><i style="width:${a}%"></i></span><output>${pct(a)}</output><span><i class="gold" style="width:${b}%"></i></span><output>${pct(b)}</output></div>`).join('')}</div>`;
}
const observationTimes = { 0: '첫 캠프', 1: '1년 뒤', 3: '3년 뒤', 5: '5년 뒤', 10: '10년 뒤' };
const rangeMetrics = {
  min: ['누적 출전 시간', 'n', '전체 후보', (n) => integer(n) + '분'],
  gp: ['누적 출전 경기', 'n', '전체 후보', (n) => num(n, Number.isInteger(n) ? 0 : 1) + '경기'],
  missed: ['부상으로 결장한 경기', 'n', '전체 후보', (n) => num(n, Number.isInteger(n) ? 0 : 1) + '경기'],
  mpg: ['경기당 출전 시간', 'played', '한 경기 이상 출전한 선수', (n) => num(n) + '분'],
  pay: ['관찰 시점의 연봉', 'active', '현재 NBA 계약자', dollars],
  share: ['연봉의 캡 비중', 'active', '현재 NBA 계약자', (n) => pct(n, 2)],
};
function rangesPanel() {
  return `<section id="career-ranges" class="block" aria-labelledby="range-title">
    <div class="kicker">2027 드래프트　/　경력 분포</div>
    <h2 id="range-title">같은 지명 순위대에서 얼마나 차이 날까?</h2>
    <div class="filters">
      ${options('range-version', '실험', v.versions, 'after')}
      ${options('range-mode', '상세 표본', maps, 'default')}
      ${options('range-year', '관찰 시점', observationTimes, '10')}
      ${options('range-metric', '지표', Object.fromEntries(Object.entries(rangeMetrics).map(([k, r]) => [k, r[0]])), 'min')}
    </div>
    <div id="range-data" aria-live="polite"></div>
    <p class="foot">선은 하위 10%부터 상위 10% 경계까지의 범위입니다. 금색 점은 중앙값입니다. 같은 선수가 여러 커리어에 등장하므로 인원은 각 경로에서 관찰한 사례를 더한 값입니다. 첫 지명 당시의 기수와 순번을 유지합니다.</p>
  </section>`;
}
function showRanges() {
  const version = id('range-version').value;
  const key = id('range-metric').value;
  const [title, denominator, who, format] = rangeMetrics[key];
  const mode = id('roster-mode').value;
  const year = +id('year-at').value;
  id('range-mode').value = mode;
  id('range-year').value = String(year);
  const sample = data.ranges.filter(
    (r) => r.version === version && r.mode === mode && r.after_years === year
  );
  const rows = bands.map(([l, h]) => sample.find((r) => r.low === l && r.high === h));
  const max = Math.max(...rows.map((r) => r[key + '_p90'] ?? 0));
  const x = (n) => (max ? (100 * n) / max : 0);
  const note =
    denominator === 'active'
      ? '정규·투웨이 계약자만 포함합니다. FA와 해외 보유권은 제외합니다.'
      : denominator === 'played'
        ? '선수마다 누적 출전 시간을 출전 경기 수로 나눈 뒤 분포를 계산합니다. 미출전자는 제외합니다.'
        : '미출전자도 포함합니다. 기록이 없는 경우 0으로 셉니다.';
  const header = `<div class="range-sub"><b>${2027 + year}년 캠프 · ${title}</b><span>${v.versions[version]} · ${maps[mode]} · 커리어 ${rows[0].careers}회</span></div>
    <p class="foot">${who} 기준입니다. ${note}</p>`;
  const sparse = rows.some((r) => r[denominator] > 0 && r[denominator] < 10);
  const caution = sparse
    ? paragraph(
        '별표가 붙은 구간은 10명 미만입니다. 한 명뿐이면 세 지점의 값이 같고, 한 선수의 계약이나 부상으로도 분포가 크게 바뀝니다.'
      )
    : '';
  const bar = (r) => {
    const values = [10, 50, 90].map((p) => r[key + '_p' + p]);
    const n = r[denominator];
    const [a, mid, b] = values.map(x);
    const range = n
      ? `<div class="range-track" aria-hidden="true">
      <i style="left:${a}%;width:${b - a}%"></i><em style="left:${mid}%"></em>
    </div>`
      : '<div class="range-track empty"></div>';
    const numbers = n
      ? `<dl>${values.map((v, i) => `<div><dt>${['하위 10%', '중앙값', '상위 10%'][i]}</dt><dd>${format(v)}</dd></div>`).join('')}</dl>`
      : '<p class="range-empty">해당 선수 없음</p>';
    return `<div class="range-row" data-count="${n}">
      <div class="range-label"><strong>${band(r.low, r.high)}</strong><span>${integer(n)} / ${integer(r.n)}명${n > 0 && n < 10 ? ' <b class="small-n">*</b>' : ''}</span></div>
      ${range}${numbers}
    </div>`;
  };
  const marks = max
    ? `<div class="range-axis"><span>0</span><span>${format(max)}</span></div>`
    : '<span>관찰된 값이 모두 0이거나 대상이 없습니다.</span>';
  const cols = `<div class="range-row range-key"><span>순번 · 관찰 인원</span>${marks}
    <div><span>하위 10%</span><span>중앙값</span><span>상위 10%</span></div></div>`;
  put('range-data', header + cols + rows.map(bar).join('') + caution);
}
function initRanges() {
  for (const key of ['range-version', 'range-metric']) on(key, showRanges, 'change');
  for (const [from, to] of [
    ['range-mode', 'roster-mode'],
    ['range-year', 'year-at'],
  ]) {
    on(
      from,
      () => {
        id(to).value = id(from).value;
        id(to).dispatchEvent(new Event('change'));
      },
      'change'
    );
  }
}
function rookieStats() {
  showRanges();
  const mode = id('roster-mode').value,
    year = +id('year-at').value;
  const a = pickRow('after', mode, year),
    b = pickRow('before', mode, year);
  const m = v.after.outcomes[mode];
  put(
    'cohort-top',
    ribbon([
      ['7단계 계약', num(b.mean_active, 2) + '명', '지명 60명 기준'],
      ['11단계 계약', num(a.mean_active, 2) + '명', signed(a.mean_active - b.mean_active, 2) + '명 변화'],
      ['경로별 최저~최고', a.min_active + '~' + a.max_active + '명', integer(a.careers) + '개 커리어'],
      ['첫해 지명자 평균', num(m.age) + '세', '지명 당시 OVR ' + num(m.ovr)],
    ])
  );
  const people = m.trace[year];
  put(
    'trace-cohort',
    '<h3>' +
      (2027 + year) +
      '년 캠프 · 재참가까지 같은 인물로 추적</h3>' +
      '<div class="ribbon">' +
      ribbon([
        ['2027년 지명 기준', num(people.by_original, 2) + '명', '60명 중 커리어당 계약'],
        ['이후 참가까지 연결', num(people.by_id, 2) + '명', '동일 선수 ID로 추적'],
        ['누적 재참가', integer(people.returned) + '명', '이 중 재지명 ' + integer(people.reselected) + '명'],
        ['다른 기수로 계약 중', integer(people.later_contracts) + '명', m.n + '개 커리어 합계'],
      ]) +
      '</div>' +
      paragraph(
        '앞의 두 항목은 경로당 평균, 뒤의 두 항목은 ' +
          integer(people.appearances) +
          '개 지명 사례 중 합계입니다. 재참가 후 미지명으로 계약한 선수도 포함합니다.'
      )
  );
  const measure = id('split-metric').value;
  const rows = bands.map(([l, h]) => [
    band(l, h),
    ...['default', 'generated'].map((x) => pickRow('after', x, year, l, h)[measure]),
  ]);
  put('cohort-chart', twoGroups(rows, '기본 명단', '생성 명단'));
  const rows2 = bands.map(([l, h]) => {
    const x = pickRow('after', mode, year, l, h),
      y = pickRow('before', mode, year, l, h);
    return [
      band(l, h),
      integer(x.n),
      pct(y.pct_active),
      '<b class="sky">' + pct(x.pct_active) + '</b>',
      pct(x.pct_played),
      pct(x.pct_rotation),
      pct(x.pct_retired),
      integer(x.minutes),
      num(x.missed),
      pct(x.share_median, 2),
    ];
  });
  put(
    'cohort-details',
    table(
      '지명 순위별 진로',
      [
        '순번',
        '인원',
        '7단계 계약',
        '11단계 계약',
        '출전',
        '로테이션',
        '은퇴',
        '누적 분',
        '부상 결장',
        '연봉 / 캡',
      ],
      rows2
    )
  );
  const difference = s['difference_' + mode];
  put(
    'effect-info',
    `<h3>${maps[mode]}의 10년 뒤 변화</h3><p>같은 시드에서 이전판과 비교한 계약 선수 수 차이는 평균 <b class="hot">${signed(difference.mean, 2)}명</b>입니다. 95% 구간은 ${signed(difference.ci_lo, 2)}명에서 ${signed(difference.ci_hi, 2)}명입니다.</p>` +
      paragraph(
        '이 값은 10년 차에 고정됩니다. 구단·시드를 맞춘 커리어 사이의 차이로 계산하며, 하나의 규칙을 바꿔 얻은 효과로 해석하기는 어렵습니다.'
      ) +
      `<h3 style="margin-top:20px">처음부터 비슷했던 선수끼리 보면</h3>` +
      table(
        '15~30순위의 공통 집단',
        ['맞춘 조건', '가중 인원', '기본', '생성'],
        data.matched
          .filter(
            (x) => x.low === 15 && x.high === 30 && ['signed', 'age_ovr', 'age_ovr_pos'].includes(x.match)
          )
          .map((x) => [
            { signed: '계약자', age_ovr: '나이·OVR', age_ovr_pos: '나이·OVR·포지션' }[x.match],
            integer(x.weight),
            pct(x.default_active),
            pct(x.generated_active),
          ])
      ) +
      paragraph(
        '15~30순위 첫 캠프 계약자의 10년 뒤 계약률입니다. 공통 조건별로 인원이 작은 쪽에 맞춰 양쪽 평균에 같은 가중치를 줬습니다.'
      )
  );
}
function stashUsage(results) {
  const labels = ['변경 전', '변경 후'];
  const rows = ['before', 'after']
    .flatMap((k, i) => {
      const r = results[k];
      return [r.all, ...r.bands].map((record, band) => [band, i, record]);
    })
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return (
    '<h3 style="margin-top:20px">합류한 선수는 얼마나 뛰었나</h3><div id="stash-usage">' +
    table(
      '해외 잔류자의 10시즌 정규리그 성과',
      [
        '지명 순번',
        '판정',
        '잔류',
        '합류',
        '첫 출전',
        '정착¹',
        '누적 경기²',
        '누적 시간²',
        '10년 뒤³',
        '재도전 포함³',
      ],
      rows.map(([band, i, p]) => [
        band ? p.low + '~' + p.high + '순위' : '전체',
        labels[i],
        integer(p.n),
        integer(p.signed),
        integer(p.appeared),
        integer(p.steady),
        num(p.gp, Number.isInteger(p.gp) ? 0 : 1),
        p.minutes == null ? '—' : num(p.minutes, Number.isInteger(p.minutes) ? 0 : 1) + '분',
        integer(p.active),
        integer(p.by_id),
      ])
    ) +
    '</div>' +
    paragraph(
      '¹ 2027년 지명으로 합류한 뒤 한 시즌 이상 정규리그 30경기와 평균 15분을 모두 채운 인원입니다. 첫 출전은 적어도 한 경기를 뛴 인원입니다.'
    ) +
    paragraph(
      '² 2027–28부터 2036–37까지 10시즌 동안 합류자 한 명당 누적 경기 수와 출전 시간의 중앙값입니다. 출전하지 못한 합류자도 0으로 포함하며, 다시 지명된 뒤의 기록은 제외합니다. 합류자가 없으면 —로 표시합니다.'
    ) +
    paragraph(
      '³ 해외에 남은 지명자 전체를 기준으로 합니다. 2037년 캠프에서 정규·투웨이 계약 중인 인원을 2027년 지명 이력으로 먼저 세고, 마지막 열은 같은 선수가 재도전해서 계약한 사례도 셉니다. 합류 집단의 구성은 판정에 따라 달라집니다.'
    )
  );
}
function equalCamps(m) {
  const group = (label, a) =>
    `${label}에는 ${integer(a.eligible)}명을 5년까지 추적할 수 있었고 ${integer(a.late)}명은 첫 관찰이 늦었습니다. 계약이 한 번도 관찰되지 않은 인원은 ${integer(a.absent)}명입니다.`;
  const note = m.n
    ? `두 방식에서 각각 처음 계약이 확인된 10월 캠프부터 5시즌을 추적할 수 있었던 같은 ${integer(m.n)}명을 비교했습니다. 변경 후 ${integer(m.earlier)}명이 첫 명단에 더 빨리 올랐고, 전체 시점 차이는 평균 ${signed(m.gain, 2)}시즌입니다. 양수는 빨라진 경우입니다.`
    : '동일한 기간을 확보할 수 있는 선수가 없습니다.';
  return (
    '<h3 style="margin-top:20px">첫 계약을 확인한 뒤 같은 기간 비교</h3>' +
    paragraph(note) +
    '<div id="aligned-camps">' +
    table(
      '양쪽 모두 첫 명단부터 5시즌 이상 추적한 선수',
      ['첫 명단 이후', '변경 전 계약', '변경 후 계약', '양쪽 계약', '이전만', '이후만', '양쪽 미계약'],
      m.years.map((r) => [
        r.year + '년 뒤',
        ...[r.before, r.after, r.both, r.beforeOnly, r.afterOnly, r.neither].map(integer),
      ])
    ) +
    '</div>' +
    paragraph(
      '각 칸은 그해 캠프에 계약한 인원입니다. 중간에 리그를 떠났다 돌아온 선수도 셉니다. 첫 명단은 실제 첫 경기와 다를 수 있습니다. 양쪽 모두 계약을 확인할 수 있는 선수를 골랐으므로 전체 지명자의 생존율로 해석하기는 어렵습니다.'
    ) +
    notice(group('변경 전', m.before) + ' ' + group('변경 후', m.after))
  );
}
function retentionCheck(people) {
  const d = people.cross;
  const factors = [
    ['캠프 1회 이상 계약', people.ever],
    ['연도별 계약 인원 합계', people.camps],
    ['2037년 캠프 계약', people.active10],
  ];
  return (
    '<h3 style="margin-top:20px">재도전까지 따라간 결과</h3><div id="stash-people">' +
    table(
      '같은 해외 지명자들의 이직과 재진입 포함',
      ['커리어당 평균', '변경 전', '변경 후', '차이', '차이의 95% 구간'],
      factors.map(([name, row]) => [
        name,
        num(row.before, 2),
        num(row.after, 2),
        signed(row.change, 2),
        signed(row.lo, 2) + ' ~ ' + signed(row.hi, 2),
      ])
    ) +
    '</div>' +
    paragraph(
      '2028~2037년 10번의 캠프에서 최초 지명자와 동일한 선수 ID를 확인했습니다. 두 번째 행은 3개 연도에 명단에 있으면 3으로 셉니다. 정규·투웨이 계약을 함께 세며 캠프 사이에만 맺은 계약은 빠집니다. 시드 20개를 기준으로 계산한 대응 차이입니다.'
    ) +
    notice(
      '2037년 캠프에서 두 방식 모두 계약한 선수는 ' +
        integer(d.both) +
        '명, 변경 전만 ' +
        integer(d.before) +
        '명, 변경 후만 ' +
        integer(d.after) +
        '명, 양쪽 모두 미계약인 선수는 ' +
        integer(d.neither) +
        '명이었습니다. 같은 선수라도 시드나 시작 명단이 다르면 별도로 집계합니다.'
    ) +
    equalCamps(people.matched)
  );
}
function overseasSummary() {
  const due = v.slots,
    impact = due.signed_per_career;
  const world = after.next10;
  const lines = [
    ['처리 순서 변경 전', due.before],
    ['옵션·계약 만료 후', due.after],
  ];
  return (
    '<h2>해외 지명자가 원계약으로 합류할 수 있었나</h2>' +
    '<div class="ribbon">' +
    ribbon([
      ['시즌당 해외 잔류', num(world.heldCount) + '명', '2028~2037년 주 표본'],
      [
        '선수당 출전',
        num(world.heldGames / world.heldCount) + '경기',
        '경기당 ' + num(world.heldMinutes / world.heldGames) + '분',
      ],
      [
        '경기당 득점',
        num(world.heldPoints / world.heldGames) + '점',
        '선수당 결장 ' + num(world.heldMissed / world.heldCount) + '경기',
      ],
      [
        '경로당 합류 변화',
        signed(impact.change, 2) + '명',
        '95% 구간 ' + signed(impact.lo, 2) + ' ~ ' + signed(impact.hi, 2),
      ],
    ]) +
    '</div><div id="stash-compare">' +
    table(
      '2027년 해외 잔류 후 3년 안의 정규 계약',
      ['판정 방식', '해외 잔류', '1년 뒤', '2년 뒤', '3년 뒤', '합류율', '만료', '재지명'],
      lines.map(([title, row]) => [
        title,
        integer(row.n),
        ...row.by_year.map(integer),
        pct(row.rate),
        integer(row.expired),
        integer(row.again),
      ])
    ) +
    '</div>' +
    paragraph(
      '같은 40개 경로의 2027년 지명자 중 해외에 남은 선수만 대조했습니다. 이전에는 만료될 계약이 자리를 차지한 채 합류를 판단했습니다. 변경 후에는 옵션·만료·은퇴를 처리하고 기존 계약자를 방출하지 않는 범위에서 합류시킵니다. 만료 직전의 구단 평가와 일괄 위임 방식도 함께 바뀌었습니다. 합류 변화는 기본·생성 명단을 묶은 20개 시드의 평균 차이입니다. 진단용 이전판 440시즌은 11단계 최종 표본에서 제외했습니다.'
    ) +
    stashUsage(due.outcomes) +
    retentionCheck(due.people)
  );
}
const rankings = [
  [1, 60],
  [1, 5],
  [6, 14],
  [15, 30],
  [31, 45],
  [46, 60],
];
const pastMeasures = {
  played: '한 경기 이상 출전',
  regular: '30경기 · 평균 15분 이상',
  minutes_in_year: '지명자당 연간 출전 시간',
};
const cohorts = ['actual', 'tuning', 'after', 'fresh'];
const trailNames = {
  actual: '실제 NBA',
  tuning: '조정 전',
  after: '조정 후',
  fresh: '새 시드',
  before: '7단계',
  holdout: '별도 시드',
  long: '장기 첫해',
};
const mean = (rows, k) => rows.reduce((n, r) => n + r[k], 0) / rows.length;
function entryPanel() {
  const actual = Object.entries(data.history.entryAges);
  const collected = data.later.filter((r) => r.year === 1);
  const rows = rankings.map(([lo, hi]) => {
    const average = (old) => {
      const group = actual.filter(([y]) => Number(y) <= 2016 === old).flatMap(([, a]) => a.slice(lo - 1, hi));
      return group.reduce((x, n) => x + n, 0) / group.length;
    };
    const game = collected.filter((r) => r.low === lo && r.high === hi);
    const total = game.reduce((x, r) => x + r.n, 0);
    const age = game.reduce((x, r) => x + r.age_sum, 0) / total;
    const recent = average(false);
    return [
      hi - lo === 59 ? '전체' : lo + '–' + hi + '순위',
      num(average(true), 2) + '세',
      num(recent, 2) + '세',
      num(age, 2) + '세',
      signed(age - recent, 2) + '세',
      integer(total) + '명',
    ];
  });
  return (
    '<details id="entry-age"><summary>실제 지명자 1,193명과 게임의 지명 당시 나이</summary>' +
    paragraph(
      '2007~2016년 600명과 2017~2026년 593명은 원문에 표시된 나이입니다. 게임은 모든 장기 저장의 2028~2066년 기수를 대상으로 조기 참가·철회 이후 지명 당시 기록을 셉니다. 다시 지명된 선수는 각 지명 시점에 한 번씩 포함됩니다.'
    ) +
    table(
      '지명 당시 평균 나이',
      ['순위', '2007~2016년', '2017~2026년', '후속 기수', '최근 10회와 차이', '게임 지명 수'],
      rows,
      false,
      true
    ) +
    paragraph(
      '박탈된 순번은 분모에서 뺐습니다. 실제 표의 나이는 생일을 기준으로 바뀌지만 게임은 같은 시점에 일괄 갱신하므로 소수점 단위의 차이는 참고용입니다.'
    ) +
    '</details>'
  );
}
function minutePanel() {
  const src = data.minutes;
  const sets = [
    ['실제 · 전체', src.filter((r) => r.version === 'actual')],
    ['실제 · 최근 4시즌', src.filter((r) => r.version === 'actual' && r.year >= 2023)],
    ['조정 전', src.filter((r) => r.version === 'tuning')],
    ['조정 후', src.filter((r) => r.version === 'after')],
    ['새 시드', src.filter((r) => r.version === 'fresh')],
    ['장기 · 끝 30시즌', src.filter((r) => r.version === 'long' && r.year >= 21)],
  ];
  return (
    '<details><summary>리그 전체에서 출전 시간이 어떻게 달라졌나</summary><div id="rotation-diff">' +
    paragraph(
      '경기당 기용은 한 경기에서 한 팀이 실제 투입한 인원입니다. 나머지 열은 시즌별 리그 전체 평균입니다. 전체 출전자에는 지명받지 못한 선수도 포함됩니다. 2007–08부터 2025–26까지의 실제 19시즌 중 최근 4시즌은 2022–23부터입니다.'
    ) +
    table(
      '리그 전체 정규시즌 출전',
      [
        '표본',
        '경기당 기용',
        '출전자',
        '8경기 이하',
        '30경기 · 15분 미만',
        '30경기 · 15분 이상',
        '60경기 · 28분 이상',
        '30경기 · 32분 이상',
        '30경기 · 36분 이상',
      ],
      sets.map(([title, rows]) => [
        title,
        num(mean(rows, 'court'), 2) + '명',
        ...['people', 'short', 'bench', 'regular', 'core', 'heavy', 'extended'].map(
          (k) => num(mean(rows, k)) + '명'
        ),
      ]),
      false,
      true
    ) +
    paragraph(
      '경기 수는 8경기 이하 열을 제외하고 표시한 횟수 이상입니다. 각 열의 조건은 겹칠 수 있습니다. 이 표에서만 양쪽의 경기당 분을 정수로 반올림합니다. 예를 들어 14분 30초도 15분 이상에 들어갑니다. 위의 지명자 비교는 총 출전 시간으로 판정합니다.'
    ) +
    '</div></details>'
  );
}
function peakTable(mode) {
  const labels = ['tuning', 'after', 'fresh'];
  const cells = data.peaks.filter((r) => r.mode === mode);
  const groups = [
    [1, 3],
    [4, 14],
    [15, 30],
    [31, 60],
  ];
  return (
    '<h3>' +
    maps[mode] +
    ' · 첫 기수의 11번 캠프</h3>' +
    table(
      '최고 OVR 관찰',
      [
        '순위',
        '실험',
        '계약 관찰 / 지명',
        '처음 OVR',
        '계약 중 최고',
        '71 이상',
        '73 이상',
        '78 이상',
        '84 이상',
        '90 이상',
      ],
      groups.flatMap(([lo, hi]) =>
        labels.map((version) => {
          const r = cells.find((x) => x.version === version && x.low === lo && x.high === hi);
          return [
            lo + '–' + hi + '순위',
            trailNames[version],
            integer(r.seen) + ' / ' + integer(r.n),
            num(r.entry),
            num(r.peak),
            ...[71, 73, 78, 84, 90].map((level) => pct((100 * r['ovr' + level]) / r.n)),
          ];
        })
      ),
      false,
      true
    ) +
    paragraph(
      '지명 당시 OVR은 전체 평균입니다. 계약 중 최고는 2027~2037년 캠프에서 한 번 이상 정규 또는 투웨이 계약이 확인된 선수별 최고 OVR의 평균입니다. 시즌 도중의 최고치와 해외 기록은 포함하지 않습니다.'
    ) +
    paragraph(
      '각 기준에 한 번이라도 도달한 선수의 비율은 해외 잔류를 포함한 전체 지명자가 분모입니다. 기준은 중복됩니다. 예를 들어 84 이상인 선수는 78 이상에도 들어갑니다. 이 표는 게임 설계 문서의 순위 구간을 사용합니다.'
    )
  );
}
function checkRoster() {
  const y = id('active-class').value;
  const s = data.history.contracts[y];
  const names = s.keys.map((key) => {
    const x = E.contracts.find((p) => p.key === key);
    return (
      '<button class="table-link" data-registered="' +
      esc(key) +
      '">' +
      esc(x.name) +
      '<small> ' +
      esc(x.team) +
      (x.tw ? ' · 투웨이' : '') +
      '</small></button>'
    );
  });
  put(
    'snapshot-names',
    '<p><b>' +
      y +
      '년 지명자 ' +
      s.n +
      '명 중 ' +
      s.signed +
      '명</b> · 투웨이 ' +
      s.tw +
      '명 포함</p>' +
      paragraph('1–5위 / 6–14위 / 15–30위 / 31–45위 / 46–60위 순으로 ' + s.bands.join(' · ') + '명입니다.') +
      '<div class="entry-buttons">' +
      names.join('') +
      '</div>'
  );
}
function pastControl() {
  const years = Object.keys(data.history.contracts);
  const sources = data.history.sources;
  const scope = Object.fromEntries(
    rankings.map(([a, b], i) => [i, i ? a + '–' + b + '순위' : '전체 지명자'])
  );
  return `<h2>지명 후 10시즌, 실제와 비교</h2>
  <p>2007~2016년에 지명된 600명과 게임의 2027년 지명자를 같은 연차에서 비교했습니다. 박스 스코어에 출전 기록이 있는지 매 시즌 새로 셉니다. 해외에 남거나 FA가 됐다가 돌아온 선수도 다시 집계합니다.</p>
  <div class="block" id="past-panel">
    <div class="filters">${options('past-mode', '2027년 후보 구성', maps, 'default')}${options('past-band', '지명 순위', scope, '0')}${options('past-metric', '연간 지표', pastMeasures, 'played')}</div>
    <div id="past-kpi" class="ribbon" aria-live="polite"></div>
    <div id="past-plot"></div>
    <div class="foot">가로축은 지명 후 연차입니다. 막대 아래 연차 또는 ← → 키로 선택하세요.</div>
    <div id="past-effects"></div>
    <details><summary>비교 표본과 실제 연도별 기록</summary>
      <div id="past-all"></div>
      <div id="past-classes"></div>
    </details>
    <details><summary>첫해 이후에 생성된 기수도 같은가</summary><div id="future-classes"></div></details>
    ${scoutPanel()}
    ${entryPanel()}
    ${minutePanel()}
    <details id="peak-record"><summary>2027년 지명자의 캠프별 최고 OVR과 도달 비율</summary><div id="peak-table"></div></details>
    <details id="active-snapshot"><summary>2014~2026년 지명자 중 2026–27 개막 명단에 남은 선수</summary>
      ${paragraph('공개 지명 기록 13개 기수의 ' + integer(years.reduce((n, y) => n + data.history.contracts[y].n, 0)) + '명을 검증한 게임의 개막 명단과 대조했습니다. 계약 유지와 실제 경기 출전은 구분합니다. 선수 이름을 누르면 계약 근거가 열립니다.')}
      <div class="filters">${options('active-class', '지명 연도', Object.fromEntries(years.map((y) => [y, y + '년'])), '2016')}</div>
      <div id="snapshot-names" aria-live="polite"></div>
    </details>
    <details id="past-sources"><summary>추가 공개 자료 ${Object.keys(sources).length}개와 계산 기준</summary>
      ${paragraph('RealGM 지명 명단 20개에서 나이를 확인했습니다. 그중 10시즌 기록이 쌓인 앞 10개 기수를 정규시즌 합계 19개와 선수 고유 번호로 연결했습니다. 미출전은 0으로 포함했고, 단축 시즌에도 같은 절대 기준을 적용했습니다. 연간 출전 시간은 출전하지 않은 지명자도 포함한 1인 평균입니다.')}
      ${paragraph('SalarySwish의 2014~2022년 지명 명단 9개와 계약·픽 탭에 있는 2023~2026년 명단으로 같은 시점의 계약도 대조했습니다. 모두 2026년 12월 13일에 확인했습니다. 선수가 빠진 이유가 은퇴인지 부상인지 이 표만으로는 알 수 없습니다.')}
      ${referenceLinks(Object.keys(sources), sources)}
    </details>
  </div>`;
}
let observedYear = 10;
function observed() {
  const mode = id('past-mode').value;
  const band = Number(id('past-band').value);
  const key = id('past-metric').value;
  const minutes = key === 'minutes_in_year';
  const suffix = minutes ? '분' : '명';
  const show = (n) => num(n, 1) + suffix;
  const [low, high] = rankings[band];
  const filtered = data.appearances.filter((r) => r.low === low && r.high === high);
  put('peak-table', peakTable(mode));
  const point = (c, y = observedYear) =>
    filtered.find((r) => r.version === (c === 'actual' ? c : c + '-' + mode) && r.year === y);
  const count = (r) => (minutes ? r[key] : r[key] / r.careers);
  const years = Array.from({ length: 10 }, (_, i) => i + 1);
  put(
    'past-kpi',
    ribbon(
      cohorts.map((c) => {
        const r = point(c);
        return [
          trailNames[c] + ' · ' + observedYear + '년 차',
          show(count(r)),
          r.careers + '개 기수 · ' + integer(r.n) + '명 관찰',
        ];
      })
    )
  );
  const max = minutes
    ? 250 * Math.ceil(Math.max(1, ...years.flatMap((y) => cohorts.map((c) => count(point(c, y))))) / 250)
    : high - low + 1;
  const buttons = years.map((y) => {
    const values = cohorts.map((c) => [c, count(point(c, y))]);
    return `<button type="button" data-year="${y}" aria-pressed="${y === observedYear}" aria-label="${y}년 차, ${values.map(([c, q]) => trailNames[c] + ' ' + show(q)).join(', ')}"><span class="past-bars" aria-hidden="true">${values.map(([c, q]) => '<i class="bar-' + c + '" style="height:' + (100 * q) / max + '%"></i>').join('')}</span><b>${y}</b></button>`;
  });
  put(
    'past-plot',
    '<div class="past-legend">' +
      cohorts.map((c) => '<span><i class="bar-' + c + '"></i>' + trailNames[c] + '</span>').join('') +
      '</div><div id="career-visual" role="group" aria-label="지명 후 연차별 비교"><div class="past-axis"><span>' +
      integer(max) +
      suffix +
      '</span><span>' +
      num(max / 2, max % 2 ? 1 : 0) +
      '</span><span>0</span></div>' +
      buttons.join('') +
      '</div>'
  );
  const change = data.history.effects[mode][band][key];
  const delta = count(point('after')) - count(point('actual'));
  put(
    'past-effects',
    notice(
      observedYear +
        '년 차 · 조정 후 평균과 실제의 차이 <b>' +
        signed(delta) +
        suffix +
        '</b>. ' +
        (minutes ? '선수 한 명당 출전 시간' : '기수당 인원') +
        '입니다. 실제 10개 기수는 시대와 선수층이 달라 참고 범위로 사용했습니다.'
    ) +
      paragraph(
        '10년 차에 조정 전후를 같은 구단·시드·최초 후보군 20쌍으로 비교한 평균 변화는 <b>' +
          signed(change.change) +
          suffix +
          '</b>입니다. 쌍별 차이에 대한 95% t 신뢰구간은 ' +
          signed(change.lo) +
          ' ~ ' +
          signed(change.hi) +
          suffix +
          '입니다. 이는 조정의 영향을 보는 구간입니다. 실제 리그와의 오차나 다음 기수의 예상 범위와는 다릅니다.'
      ) +
      paragraph(
        '조정 전은 같은 11단계에서 마지막 육성·로테이션 조정 직전의 결과입니다. 조정 후와 새 시드는 분리해 검증했습니다. 같은 시드라도 경기와 지명 순서는 달라질 수 있습니다.'
      )
  );
  put(
    'past-all',
    table(
      '표본별 ' + observedYear + '년 차',
      ['구분', '기수 수', '해당 시즌 출전', '30경기 · 평균 15분', '누적 출전 경험', '누적 1인당 시간'],
      Object.keys(trailNames).map((c) => {
        const r = point(c);
        return [
          trailNames[c],
          r.careers + '개',
          num(r.played / r.careers) + '명',
          num(r.regular / r.careers) + '명',
          num(r.ever / r.careers) + '명',
          integer(r.minutes) + '분',
        ];
      }),
      false,
      true
    ) +
      paragraph('각 열은 ' + observedYear + '년 차 기준이며, 장기 첫해는 50시즌 커리어의 2027년 기수입니다.')
  );
  put(
    'past-classes',
    '<h3>실제 각 기수 전체 60명 · ' +
      observedYear +
      '년 차</h3>' +
      table(
        '실제 10개 기수의 출전',
        ['지명', '정규시즌', '해당 시즌 출전', '30경기 · 평균 15분', '통산 1경기 이상', '누적 1인당 시간'],
        Object.entries(data.history.classes).map(([y, series]) => {
          const r = series[observedYear - 1];
          const yr = Number(y) + observedYear - 1;
          return [
            y + '년',
            yr + '–' + String(yr + 1).slice(-2),
            r.played + '명',
            r.regular + '명',
            r.ever + '명',
            integer(r.minutes) + '분',
          ];
        }),
        false,
        true
      )
  );
  const later = data.later.filter((r) => r.low === low && r.high === high && r.year === observedYear);
  const audit = data.history.longChecks;
  put(
    'future-classes',
    paragraph(
      '모든 50시즌 경로를 합친 ' +
        later.length +
        '개 기수입니다. 첫해의 후보 설정을 모두 포함합니다. 경로 안의 연속 기수는 같은 리그를 공유하므로 독립적인 표본으로 볼 수 없습니다. 현재 선택한 순위와 ' +
        observedYear +
        '년 차를 적용합니다.'
    ) +
      table(
        '후속 기수의 출전',
        ['지명 시기', '기수', '지명자', '기수당 출전', '기수당 30경기 · 15분', '지명자당 출전 시간'],
        [
          [2028, 2036],
          [2037, 2051],
          [2052, 2066],
          [2028, 2066],
        ].map(([a, b]) => {
          const rows = later.filter((x) => a <= x.draft && x.draft <= b);
          return [
            a + '~' + b + '년',
            rows.length + '개',
            integer(rows.reduce((n, r) => n + r.n, 0)) + '명',
            num(mean(rows, 'played')) + '명',
            num(mean(rows, 'regular')) + '명',
            num(mean(rows, 'minutes10') / 10 / mean(rows, 'n')) + '분',
          ];
        }),
        false,
        true
      ) +
      paragraph(
        '2029~2033년에는 박탈된 순번을 제외했습니다. 50시즌 백업에서 ' +
          integer(audit.reduce((n, p) => n + p.complete, 0)) +
          '개 기수·시즌의 순위별 합계를 검사하고 첫 기수의 ' +
          integer(audit.reduce((n, p) => n + p.matched, 0)) +
          '개 선수·시즌을 별도 출전 로그와 대조했습니다.'
      )
  );
}
function initPast() {
  for (const key of ['past-mode', 'past-band', 'past-metric']) {
    on(
      key,
      () => {
        id('roster-mode').value = id('past-mode').value;
        rookieStats();
        observed();
      },
      'change'
    );
  }
  on(
    'roster-mode',
    () => {
      id('past-mode').value = id('roster-mode').value;
      observed();
    },
    'change'
  );
  const selectYear = (y) => {
    if (y < 1 || y > 10) return;
    observedYear = y;
    observed();
    id('career-visual')
      .querySelector('[data-year="' + y + '"]')
      .focus({ preventScroll: true });
  };
  on('past-plot', (e) => {
    const b = e.target.closest('[data-year]');
    if (b) selectYear(Number(b.dataset.year));
  });
  on(
    'past-plot',
    (e) => {
      const b = e.target.closest('[data-year]');
      if (!b) return;
      const y = Number(b.dataset.year);
      const next = { ArrowLeft: y - 1, ArrowRight: y + 1, Home: 1, End: 10 }[e.key];
      if (next !== undefined) {
        e.preventDefault();
        selectYear(next);
      }
    },
    'keydown'
  );
  on('active-class', checkRoster, 'change');
  on('snapshot-names', (e) => {
    const key = e.target.closest('[data-registered]')?.dataset.registered;
    if (key) contractProfile(key);
  });
  checkRoster();
  observed();
}

function scoutPanel() {
  return `<details id="scout-test"><summary>스카우트를 보내면 10년 뒤 활약까지 예측할 수 있을까?</summary>
 <p>2027년 같은 후보를 여섯 방식으로 다시 평가했습니다. 이 비교만 별도 표본으로 바꿀 수 있습니다.</p>
 <div class="filters">${options('scout-group', '비교 표본', { fresh: '추가 검증 20경력', after: '기본 비교 40경력', all: '전체 60경력' }, 'fresh')}${options('scout-mode', '명단', { both: '두 명단 합계', ...maps }, 'both')}</div>
 <div id="scout-output" aria-live="polite"></div>
 ${notice('동일한 지명 당일 자료에 관찰 기록만 바꾼 실험입니다. 실제 경력의 파견 기록, 예산과 지명 결과는 그대로입니다. 기본 후보는 여러 경력에서 반복되므로 각 행을 독립된 선수로 볼 수 없습니다.')}
 </details>`;
}

function scoutComparison() {
  const sample = data.scouts[id('scout-group').value][id('scout-mode').value];
  const labels = {
    public: '미파견',
    hill: '힐',
    park: '박',
    novak: '노박',
    pair: '힐과 박',
    late: '힐 · 6월',
  };
  const rows = Object.entries(labels).map(([k, label]) => [label, sample.methods[k]]);
  const share = (n, total) => (n * 100) / total;
  const hit = (m, k) => share(m[k + 'Hit'], m[k + 'N']);
  const current = table(
    '현재 능력 평가의 정확도',
    ['담당자', '평균 오차', '평균 범위 폭', '범위 내', '오차 감소 경력', '출전 표본 없음'],
    rows.map(([k, v]) => [
      k,
      num(v.mae, 2) + '점',
      num(v.width, 2) + '점',
      pct(v.cover),
      k === labels.public ? '기준' : v.paired[0] + ' / ' + sample.boards,
      k === labels.public ? '—' : pct(share(v.zero, sample.candidates)),
    ]),
    false,
    true
  );
  const future = table(
    '전망 순서별 정착과 누적 출전 시간',
    ['담당자', '상위 15 정착', '상위 미출전', '상위 평균', '하위 30 정착', '하위 평균'],
    rows.map(([k, v]) => [
      k,
      integer(v.topHit) + ' / ' + integer(v.topN),
      integer(v.topDnp) + '명',
      integer(v.topMeanMinutes) + '분',
      integer(v.lowerHit) + ' / ' + integer(v.lowerN),
      integer(v.lowerMeanMinutes) + '분',
    ]),
    false,
    true
  );
  put(
    'scout-output',
    `<h3>실제 출전으로 본 정착률</h3>
 <p id="scout-info">${sample.boards}개 경력 · 전체 후보 ${integer(sample.candidates)}명 · 지명자 ${integer(sample.drafted)}명</p>
 <p>10시즌 중 3시즌 이상 정규리그 30경기와 평균 15분을 채운 선수는 ${integer(sample.rotation)}명입니다. 한 경기도 뛰지 못한 지명자는 ${integer(sample.never)}명입니다.</p>` +
      twoGroups(
        rows.map(([k, v]) => [k, hit(v, 'top'), hit(v, 'lower')]),
        '전망 상위 15명',
        '전망 하위 30명'
      ) +
      paragraph(
        '지명된 60명을 당시 성장 전망 범위의 중간값으로 다시 정렬했습니다. 동점일 때는 공개 순위와 선수 ID를 사용합니다. 가운데 15명은 양쪽에서 제외했습니다. 시간은 10시즌 누적으로 미출전 선수도 포함합니다.'
      ) +
      `<div id="scout-future">${future}</div><h3>지명일의 실력은 얼마나 잘 맞혔나</h3>
 <div id="scout-current">${current}</div>` +
      paragraph(
        '미지명자를 포함한 모든 후보의 예상 범위 중간값과 지명 당시 OVR 간의 절대 차이를 평균했습니다. 범위 내는 실제 OVR이 양쪽 끝을 포함한 예상 구간에 들어간 비율입니다. 오차가 줄어든 경력은 같은 명단의 미파견 결과와 비교했습니다.'
      ) +
      paragraph(
        '마커스 힐은 즉시 전력, 데이비드 박은 성장, 루카스 노박은 지역 경험을 중시합니다. 2월 20일에 끝난 담당자별 8일 또는 13일 관찰과, 힐 이후 박이 7일 더 관찰한 경우를 비교했습니다. 6월은 힐이 18일에 보고한 경우입니다. 파견 기간에 출전하지 않은 선수도 표본에서 빼지 않았습니다.'
      )
  );
}

function rookies() {
  const world = after.steady;
  put(
    'rookies',
    head(
      '08　/　유망주와 지명 결과',
      '지명 이후에 남은 선수',
      '2027년 후보 중 지명된 60명을 지명 직후부터 열 시즌 동안 관찰했습니다. 1라운드와 2라운드, 미지명을 같은 시점에서 비교할 수 있습니다.'
    ) +
      `<div class="filters">${options('roster-mode', '상세 표본', maps, 'default')}${options('year-at', '관찰 시점', observationTimes, '10')}</div>
 <div class="ribbon" id="cohort-top"></div>
 <div id="trace-cohort" class="block" aria-live="polite"></div>
 <div class="split">
 <div class="block"><h3>두 후보군의 순위별 결과</h3>
 <div class="filters">${options('split-metric', '지표', { pct_active: '계약 유지', pct_played: 'NBA 출전 경험', pct_rotation: '로테이션 진입', pct_allstar: '올스타 경험', pct_retired: '은퇴' }, 'pct_active')}</div>
 <div id="cohort-chart"></div></div>
 <div id="effect-info" class="block"></div>
 </div>
 <h2>누적 출전, 결장과 연봉</h2>
 <div id="cohort-details"></div>` +
      paragraph(
        '출전·로테이션·부상은 지명 이후 누적 기록입니다. 로테이션은 한 시즌에 30경기 이상 뛰며 경기당 15분 이상 출전한 경험입니다. 누적 분과 부상 결장은 해당 집단의 1인당 평균이고, 연봉은 현재 계약자의 샐러리캡 대비 중앙값입니다.'
      ) +
      notice(
        '계약은 해당 시점의 NBA 정규·투웨이 계약을 셉니다. 해외 권리만 보유한 선수와 FA는 제외합니다. 미지명 분모는 초청에 탈락한 사람까지 포함해 기본 명단 41명, 생성 명단 80명입니다. 동일한 유망주가 여러 경로에서 다시 관찰됩니다.'
      ) +
      rangesPanel() +
      pastControl() +
      `<h2>대학과 해외에서 먼저 일어난 일</h2>
 <div class="grid">${card('2029년 이후 · 시즌당 평균', num(world.transfers) + '건의 이동', '편입, 이적과 임대 이벤트를 합쳤습니다. 한 선수가 두 번 움직이면 각각 셉니다.')}${card('참가와 철회', num(world.withdrawn) + '명 철회', '조기 참가 ' + num(world.early) + '명, 재도전 ' + num(world.replay) + '명입니다. 다음 해에도 같은 선수의 관찰 기록을 엽니다.')}</div>
 <div class="ribbon">${ribbon([
   ['독립 리그', '7개', '가상 구단 44개'],
   ['연간 경기 수', integer(after.all.amateur_games / after.all.seasons) + '경기', '시즌·토너먼트'],
   ['프로 기록', integer(v.after.total_routes) + '건', '선수·시즌'],
   ['두 팀 이상 출전', integer(v.after.total_stints) + '건', '같은 시즌에 이적'],
 ])}</div>` +
      paragraph(
        '첫해 명단은 2027년 고정 101명 또는 자동 생성 140명입니다. 이듬해부터도 기본 후보를 생성하지만 참가 선언과 철회, 조기 참가와 재진입에 따라 실제 드래프트 인원은 달라집니다.'
      ) +
      overseasSummary()
  );
  for (const k of ['roster-mode', 'year-at', 'split-metric']) on(k, rookieStats, 'change');
  initRanges();
  rookieStats();
  initPast();
  for (const key of ['scout-group', 'scout-mode']) on(key, scoutComparison, 'change');
  scoutComparison();
}

const signals = {
  pts: ['정규 경기당 득점', '점', 112.6, 118.6],
  payroll: ['캡 대비 평균 급여', '%', 100, 130],
  missed: ['팀당 부상·질병 결장', '경기', 250, 300],
  aboveApron: ['2차 에이프런 초과', '팀', 0, 8],
  superstars: ['OVR 90 이상', '명', 9.5, 38],
  starters: ['OVR 80 이상', '명'],
  taxTeams: ['사치세 납부', '팀'],
  age: ['개막 평균 나이', '세'],
  retire_age: ['은퇴 평균 나이', '세'],
  over40: ['40세 이상 선수', '명'],
  coach_fired: ['감독 해임', '건'],
  gm_fired: ['단장 해임', '건'],
  po_game7: ['플레이오프 7차전', '번'],
  po_pts: ['PO 팀당 득점', '점', 104.9, 110.9],
  transfers: ['편입·임대·이적', '건'],
  replay: ['철회 후 재도전', '명'],
  heldCount: ['지명 뒤 해외 잔류', '명'],
  reentry: ['보유권 만료 재참가', '명'],
  selectedAgain: ['재지명', '명'],
};
function trend() {
  const key = id('trend').value,
    ver = id('career-key').value;
  const [title, unit, lo, hi] = signals[key];
  const xs = data.seasons
    .filter((y) => y.version === ver)
    .map((row) => ({ ...row, ...data.world.find((a) => a.year === row.year && a.version === row.version) }));
  const ys = xs.map((row) => row[key]);
  const top = Math.max(...ys, hi ?? -Infinity),
    bottom = Math.min(...ys, lo ?? Infinity),
    span = top - bottom || 1;
  const high = top + span * 0.13,
    low = Math.max(bottom - span * 0.13, 0);
  const width = Math.max(280, Math.floor(id('graph').getBoundingClientRect().width)),
    height = 236;
  const x = (i) => 41 + ((width - 62) * i) / (xs.length - 1),
    y = (val) => 14 + (height - 46) * (1 - (val - low) / (high - low || 1));
  const fmtY = (i) => num(high - (i * (high - low)) / 4, high - low < 20 ? 1 : 0);
  const color = key.includes('fired') ? 'var(--coral)' : 'var(--sky)';
  const path = ys.map((n, i) => x(i) + ',' + y(n)).join(' ');
  const tags = [0, 1, 2, 3, 4].map((i) => Math.round((i * (xs.length - 1)) / 4));
  const slider = id('scrubber');
  slider.max = xs.length - 1;
  if (slider.dataset.group !== ver) slider.value = xs.length - 1;
  slider.dataset.group = ver;
  const selected = +slider.value;
  const lower = key === 'superstars' ? Math.min(10, xs.length - 1) : 0;
  const failed = hi == null ? [] : xs.filter((x, i) => i >= lower && (x[key] < lo || x[key] > hi));
  put(
    'goaltext',
    hi == null
      ? '참고 구간 없이 변화를 표시합니다.'
      : `<span class="good">비교 범위 ${lo}~${hi}${unit}</span>　${lower ? '11시즌부터 적용 · ' : ''}범위 밖 ${failed.length ? failed.map((r) => r.year + '년').join(', ') : '없음'}`
  );
  put(
    'graph',
    `<svg xmlns="http://www.w3.org/2000/svg" class="line-chart" id="spark" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}. ${xs[0].year}년부터 ${xs.at(-1).year}년. 최솟값 ${num(Math.min(...ys))}, 최댓값 ${num(Math.max(...ys))}">
 ${hi == null ? '' : `<rect x="${x(lower)}" y="${y(hi)}" width="${x(xs.length - 1) - x(lower)}" height="${y(lo) - y(hi)}" fill="#236c59" opacity="0.23"/>`}
 ${tags.map((index, i) => `<g transform="translate(0 ${14 + ((height - 46) * i) / 4})"><line x1="41" x2="${width - 21}" stroke="#344761"/><text x="34" y="5" text-anchor="end">${fmtY(i)}</text></g><text x="${x(index)}" y="${height - 5}" text-anchor="middle">${xs[index].year}</text>`).join('')}
 <polyline points="${path}" stroke="${color}" stroke-linejoin="round" stroke-width="2.3" fill="none"/>
 ${ys.map((n, i) => `<circle fill="${color}" cx="${x(i)}" cy="${y(n)}" r="2.5"><title>${xs[i].year}년 · ${num(n, 2)}${unit}</title></circle>`).join('')}
 <g id="marker"><line y1="9" y2="${height - 26}" stroke="#ffcc70" stroke-dasharray="3 4"/><circle id="pin" r="5" fill="#ffcc70" stroke="#101928" stroke-width="1.5"/></g>
 </svg>`
  );
  const active = (i) => {
    slider.value = i;
    id('marker').setAttribute('transform', 'translate(' + x(i) + ' 0)');
    id('pin').setAttribute('cy', y(ys[i]));
    id('reading').textContent = xs[i].year + '년 · ' + num(ys[i], 2) + unit;
    slider.setAttribute('aria-valuetext', id('reading').textContent);
    const r = xs[i];
    put(
      'yearline',
      ribbon([
        ['시즌 종료', r.year + '년', s[ver].careers + '개 경로'],
        ['감독 해임', num(r.coach_fired) + '건', '단장 ' + num(r.gm_fired) + '건'],
        ['유망주 이동', num(r.transfers) + '건', '참가 철회 ' + num(r.withdrawn) + '명'],
        ['파이널', num(r.po_finals) + '경기', 'MVP ' + num(r.po_mvp) + '점'],
      ])
    );
  };
  slider.oninput = () => active(+slider.value);
  const select = (e) => {
    const box = id('spark').getBoundingClientRect();
    active(
      Math.max(
        0,
        Math.min(
          xs.length - 1,
          Math.round(((((e.clientX - box.left) * width) / box.width - 41) / (width - 62)) * (xs.length - 1))
        )
      )
    );
  };
  on('spark', select);
  on(
    'spark',
    (e) => {
      if (e.pointerType === 'mouse') select(e);
    },
    'pointermove'
  );
  active(selected);
}
function jobs() {
  const k = id('career-key').value,
    w = v[k].periods.all;
  put(
    'jobs-table',
    table(
      '리그 인사',
      ['직책', '해임', '선임', '재취업', '친정 복귀', '은퇴'],
      [
        ['gm', '단장'],
        ['coach', '감독'],
      ].map(([code, role]) => [
        role,
        ...['fired', 'hires', 'reemployed', 'returning', 'retired'].map((f) => num(w[code + '_' + f], 2)),
      ])
    )
  );
}
function ranking() {
  const k = id('rank-order').value;
  const teams = data.teams.slice().sort((a, b) => b[k] - a[k] || a.club.localeCompare(b.club));
  put(
    'champions',
    table(
      '구단별 경기와 자산',
      ['구단', '평균 승', 'PO 진출', '우승', '첫 5년', '이후 6년', '급여 / 캡', '결장'],
      teams.map((t) => [
        t.club,
        num(t.wins),
        pct(t.playoffs),
        t.titles,
        t.early_titles,
        t.later_titles,
        pct(t.pay_pct),
        num(t.absent),
      ]),
      true
    )
  );
}
function assignmentResults() {
  const period = id('loans-period').value;
  const rows = groups.map((group) => {
    const seasons = data.assignments.filter(
      (r) =>
        r.group === group &&
        (period === 'opening'
          ? r.year === 2027
          : period === 'after'
            ? r.year > 2027
            : period === 'tail'
              ? r.year >= 2032
              : true)
    );
    const n = seasons.length;
    const add = (k) => seasons.reduce((s, r) => s + r[k], 0);
    const mean = (k) => num(add(k) / n);
    const ratio = (a, b) => (add(b) ? num(add(a) / add(b), 2) : '—');
    return {
      display: [
        esc(v.versions[group]),
        integer(n),
        mean('people'),
        mean('visits'),
        ratio('visits', 'people'),
        mean('repeat'),
        mean('games'),
        ratio('games', 'visits'),
      ],
      consent: [
        esc(v.versions[group]),
        mean('rookies'),
        mean('first'),
        mean('second'),
        mean('consent'),
        mean('completed'),
        mean('empty'),
        mean('twoPeople'),
        mean('twoGames'),
      ],
    };
  });
  const reference = data.officialLoans.seasons[0];
  const label = reference.year + '–' + String(reference.year + 1).slice(2);
  put(
    'loans-annual',
    table(
      '정규 계약자 파견',
      ['경로', '시즌 수', '인원', '파견 횟수', '1인당 횟수', '재파견 인원', '출전 합계', '파견당 출전'],
      [
        [
          label + ' 실제',
          '1',
          integer(reference.people),
          integer(reference.visits),
          num(reference.visits / reference.people, 2),
          '—',
          '—',
          '—',
        ],
        ...rows.map((r) => r.display),
      ],
      false,
      true
    )
  );
  put(
    'loans-cba',
    table(
      '계약과 인정 경력에 따른 파견',
      [
        '경로',
        '경력 0년',
        '1년',
        '2년',
        '서면 동의',
        '복귀전 완료',
        '출전 없는 파견',
        '투웨이 인원',
        '투웨이 출전',
      ],
      rows.map((r) => r.consent),
      false,
      true
    )
  );
}

const ageBands = {
  16: '18세 이하',
  19: '19~22세',
  23: '23~25세',
  26: '26세',
  27: '27~28세',
  29: '29세',
  30: '30~31세',
  32: '32세',
  33: '33세',
  34: '34세',
  35: '35세',
  36: '36세 이상',
};
const ageTargets = {
  19: 2.2,
  23: 1,
  26: 0.5,
  27: 0,
  29: -0.5,
  30: -1.3,
  32: -2,
  33: -3,
  34: -3.3,
  35: -4,
  36: -5.5,
};
const medSites = {
  knee: '무릎',
  ankle: '발목',
  thigh: '고관절·허벅지',
  calf: '종아리·아킬레스',
  foot: '발',
  back: '허리',
  hand: '손·손목',
  shoulder: '어깨',
  head: '머리',
  other: '기타',
  illness: '질병',
  unknown: '미분류',
};
function progressTables() {
  const mode = id('growth-mode').value,
    period = id('growth-period').value,
    group = id('growth-group').value;
  const include = (r) => r.group === group && (mode === 'both' || r.mode === mode) && r.period === period;
  const records = data.usage.filter(include),
    sites = data.sites.filter(include);
  const seasons = [...new Map(sites.map((r) => [r.mode, r.seasons])).values()].reduce((a, b) => a + b, 0);
  const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
  const measure = (rows, key) => sum(rows, key) / sum(rows, 'players');
  const pick = +id('growth-age').value;
  const choices = records.filter((r) => r.age === pick);
  const percent = (rows, k) => pct(measure(rows, k) * 100);
  const sample = (rows) => integer(sum(rows, 'players'));
  put(
    'growth-summary',
    ribbon([
      ['결산 수', integer(seasons) + '시즌', esc(v.versions[group])],
      ['연속 등록', sample(records) + '명·시즌', '선수별 두 캠프 비교'],
      ['팀당 결장', num(sum(sites, 'missed') / seasons / 30) + '경기', '부상과 질병 포함'],
      ['리그 재발', num(sum(sites, 'recurrence') / seasons) + '건', '시즌당 같은 부위 재발'],
    ])
  );
  put(
    'growth-table',
    table(
      '연령별 종합 능력 변화',
      [
        '나이',
        '명·시즌',
        '설계 평균',
        '관측 평균',
        '표준편차',
        '2점 이상 상승',
        '하락',
        'NBA 경기',
        'G리그 경기',
      ],
      Object.entries(ageBands).map(([age, text]) => {
        const rows = records.filter((r) => r.age === +age);
        const mean = measure(rows, 'change');
        const goal = ageTargets[age];
        return [
          text,
          sample(rows),
          goal == null ? '—' : signed(goal),
          ...(rows.length
            ? [
                signed(mean, 2),
                num(Math.sqrt(Math.max(0, measure(rows, 'squared') - mean * mean)), 2),
                percent(rows, 'up'),
                percent(rows, 'loss'),
                num(measure(rows, 'nba')),
                num(measure(rows, 'games')),
              ]
            : Array(6).fill('—')),
        ];
      }),
      false,
      true
    )
  );
  const jobs = {
    injury: '30경기 이상 결장',
    rotation: 'NBA 평균 15분 이상',
    bench: 'NBA 평균 15분 미만',
    affiliate: 'G리그 10경기 이상',
    limited: '기타 단기 기용',
  };
  put(
    'growth-roles',
    table(
      ageBands[pick] + ' 실전과 성장',
      [
        '구분',
        '명·시즌',
        '평균 증감',
        '2점 이상 상승',
        'NBA 경기',
        'NBA 총 분',
        'G리그 경기',
        '결장',
        '투웨이 비율',
      ],
      Object.entries(jobs).map(([key, label]) => {
        const rows = choices.filter((r) => r.role === key);
        return [
          label,
          sample(rows),
          ...(rows.length
            ? [
                signed(measure(rows, 'change'), 2),
                percent(rows, 'up'),
                num(measure(rows, 'nba')),
                integer(measure(rows, 'minutes')),
                num(measure(rows, 'games')),
                num(measure(rows, 'missed')),
                percent(rows, 'two'),
              ]
            : Array(7).fill('—')),
        ];
      }),
      false,
      true
    )
  );
  const annual = (rows, key) => num(sum(rows, key) / seasons, 2);
  const body = Object.entries(medSites)
    .map(([site, label]) => ({ label, rows: sites.filter((r) => r.site === site) }))
    .filter((x) => x.rows.length)
    .sort((a, b) => sum(b.rows, 'missed') - sum(a.rows, 'missed'));
  put(
    'growth-health',
    table(
      '부위별 정규시즌의 결장과 재발',
      ['부위', '진단', '시즌 아웃', '재발', '리그 결장', '팀당 결장', '결장 비중'],
      [...body, { label: '합계', rows: sites }].map(({ label, rows }) => [
        label,
        annual(rows, 'incidents'),
        annual(rows, 'major'),
        annual(rows, 'recurrence'),
        num(sum(rows, 'missed') / seasons),
        num(sum(rows, 'missed') / seasons / 30, 2),
        pct((sum(rows, 'missed') / sum(sites, 'missed')) * 100),
      ]),
      false,
      true
    )
  );
}
function progressPanel() {
  return (
    '<h2>나이와 실전 기회에 따라 얼마나 성장했나</h2><div class="filters">' +
    options('growth-group', '분석 경로', Object.fromEntries(groups.map((g) => [g, v.versions[g]])), 'after') +
    options(
      'growth-period',
      '결산 연도',
      { all: '전 기간', opening: '2027년', early: '2028~2031년', later: '2032년부터' },
      'later'
    ) +
    options('growth-mode', '첫 드래프트', { both: '두 명단 합계', ...maps }, 'both') +
    '</div><div class="ribbon" id="growth-summary"></div><div id="growth-table"></div>' +
    paragraph(
      '나이는 처음 캠프 기준입니다. 두 캠프에 연속 등록된 선수만 비교하며 팀을 바꿔도 포함합니다. 한 선수가 여러 해 팀에 남으면 해마다 한 번씩 셉니다. 설계 평균은 저장소의 연령별 성장·쇠퇴표에서 가져왔습니다. 실제 NBA의 관측치는 아닙니다.'
    ) +
    '<div class="filters">' +
    options('growth-age', '실전 비교 연령', ageBands, '19') +
    '</div><div id="growth-roles"></div>' +
    paragraph(
      '먼저 정규시즌 부상·질병으로 30경기 이상 결장한 선수, 다음으로 NBA 30경기 이상 출전자를 분류합니다. 나머지 선수 중 G리그 10경기 이상 출전자를 구분합니다. 경기와 출전 시간은 1명당 시즌 평균이고 투웨이는 첫 캠프의 계약입니다. 나이와 출전 외에 준비도, 부상, 훈련이 달라 표의 차이를 출전의 인과 효과로 해석할 수 없습니다.'
    ) +
    '<h3>부상 부위와 질병별 결장</h3><div id="growth-health"></div>' +
    paragraph(
      '30개 구단의 정규시즌 전체 기록입니다. 다음 캠프의 계약 여부와 무관하게 포함합니다. 진단, 시즌 아웃, 재발, 결장은 리그의 시즌당 평균입니다. 시즌 아웃과 재발은 진단에 포함되며 한 건에 함께 기록될 수 있습니다. 개막 전 발생한 부상도 정규시즌 결장은 합산합니다.'
    )
  );
}

function league() {
  const labels = {
    okc_early: 'OKC 우승 · 첫 5년 (%)',
    okc_later: 'OKC 우승 · 이후 6년 (%)',
    champions: '경로당 우승 구단 수',
    league_leader: '최다승 팀 우승 (%)',
    missed: '팀 부상 결장 (경기)',
    salaries: '평균 급여 / 캡 (%)',
    veteran: '40세 이상 (명)',
    pts: '정규 득점 (점)',
    new_minutes: '신인 출전 시간 (%)',
    starters: 'OVR 80 이상 (명)',
  };
  const compare = v.paired
    ? table(
        '동일 출발 조건 전후 비교',
        ['항목', '7단계', '11단계', '변화', '변화의 95% 구간'],
        Object.entries(v.paired).map(([k, q]) => [
          labels[k],
          num(q.before, 2),
          num(q.after, 2),
          signed(q.change, 2),
          signed(q.lo, 2) + ' ~ ' + signed(q.hi, 2),
        ])
      )
    : '';
  const record = v.personal;
  const titles = v.after.titles;
  const fraction = (period, club) => pct(((period.leaders[club] || 0) * 100) / period.n);
  put(
    'career',
    head(
      '09 · 10　/　리그의 변화와 단장 경력',
      '구단을 옮겨도 이어지는 기록',
      '리그 그래프는 한 구단에 재직해 운영을 위임한 경로입니다. 개인 단장의 이직과 은퇴는 별도 경로로 확인했습니다.'
    ) +
      `<div class="filters">${options('career-key', '경로', Object.fromEntries(groups.map((g) => [g, v.versions[g]])), groups.includes('long') ? 'long' : 'after')}
 ${options('trend', '추세', Object.fromEntries(Object.entries(signals).map(([k, a]) => [k, a[0]])), 'payroll')}</div>
 <div class="block"><small id="goaltext"></small><div id="graph"></div>
 <div class="scrub"><label for="scrubber">종료 연도</label><input id="scrubber" type="range" min="0" max="10" step="1"><output id="reading" for="scrubber"></output></div>
 <div class="ribbon" id="yearline"></div></div>
 <h2>선택한 경로의 연간 인사</h2><div id="jobs-table"></div>` +
      paragraph(
        '30개 구단의 시즌당 평균입니다. 재취업은 이전 임기가 있는 인물의 선임입니다. 친정 복귀는 그중 같은 팀을 다시 맡은 경우라 서로 더하지 않습니다. 수동 해임과 자동 인사 모두 집계합니다.'
      ) +
      '<h2>거래 당일의 담당자 대조</h2><div id="deal-makers">' +
      table(
        '참여 구단별 대조',
        ['경로', '거래', '참여 구단', '재임자 확인', '그중 임기 종료', '단장 공석'],
        groups.map((k) => {
          const a = v[k].trading;
          return [
            esc(v.versions[k]),
            ...[a.trades, a.parties, a.signed, a.former, a.vacancy].map((n) => num(n, 0)),
          ];
        })
      ) +
      '</div>' +
      paragraph(
        '거래 1건마다 참여한 2~4개 구단을 각각 셉니다. 각 구단에 기록된 담당자를 거래 당일의 재임 이력과 대조했습니다. 임기 종료는 거래일부터 다음 캠프까지 해당 구단을 떠난 경우로, 한 사람이 여러 거래에 참여하면 건별로 집계합니다.'
      ) +
      '<h2>산하팀에서 받은 기회</h2>' +
      `<div class="filters">${options('loans-period', '산하팀 집계 구간', { all: '전체 기간', opening: '개막 시즌', after: '2027년 지명 이후', tail: '2031–32시즌 이후' }, 'all')}</div><div id="loans-annual"></div>` +
      paragraph(
        '30구단 전체의 시즌당 평균입니다. 정규 계약자가 한 시즌에 두 구단에서 뛰어도 한 명으로 셉니다. 재파견은 그해 두 번 이상 파견된 선수입니다. 1인당 횟수와 파견당 출전은 해당 구간의 합계끼리 나눴습니다.'
      ) +
      '<div id="loans-cba"></div>' +
      paragraph(
        '경력 0·1·2년은 파견 건수입니다. 3년 이상은 게임에서 복귀 승인 뒤 선수와 선수협회가 모두 동의한 한 경기만 허용합니다. 출전 없이 방출된 경우에도 파견은 한 건입니다. 투웨이와 산하팀 FA는 정규 계약 통계에 넣지 않습니다.'
      ) +
      paragraph(
        '실제 기록은 선수 수와 파견 횟수까지 공개됐습니다. 복귀전 비율과 실제 출전 수는 따로 추정하지 않았습니다. 게임은 50경기 일정과 즉시 합류를 가정하며 한 팀의 수동 파견은 자동으로 처리하지 않습니다.'
      ) +
      '<p><a href="' +
      esc(data.officialLoans.sources['gleague-all'].url) +
      '" target="_blank" rel="noreferrer">NBA G리그 역대 시즌 통계 ↗</a></p>' +
      progressPanel() +
      '<h2>계약이 끝난 선수의 성장도 남을까?</h2><div id="youth-credit">' +
      table(
        '선수 원장과 재임별 육성 실적 대조',
        [
          '경로',
          '성장 기록',
          '그중 FA',
          '재임자 확인',
          '단장 공석',
          '팀당 연간 평판 변화',
          '마지막 캠프 평판 평균',
        ],
        groups.map((k) => {
          const { all: a, last: r } = v[k].development;
          return [
            esc(v.versions[k]),
            ...[a.checked, a.free, a.signed, a.vacancy].map((n) => num(n, 0)),
            signed(a.points, 2),
            num(r.rated, 1),
          ];
        })
      ) +
      '</div>' +
      paragraph(
        '6월에 종합 능력이 2점 이상 오른 결산 시점 25세 이하 선수를 셌습니다. FA는 이 중 계약이 만료돼 시장에 나온 선수입니다. 같은 선수가 두 시즌에 걸쳐 성장했다면 두 건입니다. 신규 지명과 해외 잔류는 제외했습니다. 평판 변화는 육성으로 오른 점수만 30개 구단에 걸쳐 평균했습니다. 마지막 캠프는 해당 시점의 현직 단장만 집계했습니다.'
      ) +
      '<h3>실전 적응이 성장을 앞당긴 경우</h3><div id="leap-records">' +
      table(
        '성장 시점이 앞당겨진 기록',
        ['경로', '브레이크아웃', '3년 차 도약', '두 유형 중 서머리그 기록 보유', '성장 기록 중 비율'],
        groups.map((k) => {
          const { checked, leaps } = v[k].development.all;
          return [
            esc(v.versions[k]),
            integer(leaps.breakout),
            integer(leaps.third),
            integer(leaps.summer),
            pct(((leaps.breakout + leaps.third) / checked) * 100),
          ];
        }),
        false,
        true
      ) +
      '</div>' +
      paragraph(
        '두 유형을 동시에 기록하지 않습니다. 가속이 없을 때보다 결산 시 종합 능력이 더 높아지고 그 결산에서 실제로 2점 이상 오른 경우입니다. 서머리그 기록 보유는 직전 여름에 출전했다는 뜻입니다. 그 경기로 성장이 결정됐다는 의미는 아닙니다.'
      ) +
      '<div id="leap-articles">' +
      table(
        '도약 보고의 공개 범위',
        ['경로', '소속팀 내부 보고', '그중 명단 유지', '다른 구단 기사', '미발행'],
        groups.map((k) => {
          const { coverage } = v[k].development.all;
          return [
            esc(v.versions[k]),
            ...[coverage.coach, coverage.roster, coverage.report, coverage.unpublished].map(integer),
          ];
        }),
        false,
        true
      ) +
      '</div>' +
      paragraph(
        '코치가 내부 보고한 선수 중 결산 직후에도 그 팀에 등록된 사람을 명단 유지로 표시합니다. 다른 팀에서는 종합 능력이 76 이상인 경우에 한해 기사로 전합니다. 경기 지표만 싣고 숨은 수치와 의료 이력은 공개하지 않습니다.'
      ) +
      '<h2>육성에 따른 평판 변동</h2><div id="credit-policy">' +
      table(
        '같은 조건으로 출발한 3개의 50시즌 경로',
        ['비교 구간', '가산 방식', '팀당 연간 점수', '현직 단장 평균', '평판 95 이상 비율'],
        Object.entries({
          opening: '첫 시즌',
          all: '50시즌 전체',
          tail: '마지막 20시즌',
          last: '마지막 캠프',
        }).flatMap(([period, label]) =>
          ['before', 'after'].map((key) => {
            const r = v.credit[period][key];
            return [
              label,
              key === 'before' ? '1명부터' : '평균 초과분',
              signed(r.points, 2),
              num(r.rated, 1),
              pct(r.elite),
            ];
          })
        )
      ) +
      '</div>' +
      paragraph(
        '두 방식 모두 선수의 실제 성장 기록을 전부 남깁니다. 첫 방식은 1명부터, 현재 방식은 리그의 구단 평균을 넘은 첫 선수부터 평판을 1점씩 최대 2점 더합니다. 보너스 산입 방식을 변경하기 전 버전에서 평판 규칙만 바꾼 두 집단을 비교했습니다. 세 경로에서 첫 결산의 구단별 인원이 일치하는지 확인했습니다. 이후 단장 고용과 선수 구성에 차이가 날 수 있어 장기 수치는 해당 경로의 관찰 결과로 봐야 합니다.'
      ) +
      `<h2>한 단장의 ${record.records.length}시즌</h2>
 <div class="split">
   <div class="block"><h3>${record.terms.length}번의 임기</h3><ol class="timeline">${record.terms.map((t) => `<li><b>${esc(t.club)}</b>${esc(t.start)} ~ ${esc(t.end || '현재')}<small>${esc(t.reason ?? '재직')} · ${t.wins}승 ${t.losses}패 · 우승 ${t.titles}회 · 육성 ${t.developed}건</small></li>`).join('')}</ol></div>
   <div class="block"><h3>공석과 은퇴 이후</h3>
   ${table(
     '개인 단장 경력',
     ['캠프', '소속', '나이', '리그 우승'],
     record.records.map((y) => [
       y.year + 1,
       y.retired ? '은퇴' : esc(y.club || '무직'),
       y.age,
       esc(y.winner),
     ]),
     true
   )}
   ${paragraph('사임·휴식·지원·제안 수락을 포함한 개인 모드 테스트입니다. 마지막 두 시즌은 은퇴한 단장에게 구단 권한을 주지 않고 리그를 진행했습니다.')}</div>
 </div>
 <h2>초반 우승 집중과 장기 경쟁</h2>
 <div class="grid">${card('주 표본 · 첫 5시즌', 'OKC ' + fraction(titles.early, 'OKC'), titles.early.n + '시즌 중 ' + (titles.early.leaders.OKC || 0) + '번 우승했습니다.')}${card('주 표본 · 이후 6시즌', 'OKC ' + fraction(titles.later, 'OKC'), titles.later.n + '시즌 중 ' + (titles.later.leaders.OKC || 0) + '번 우승했습니다.')}</div>
 <div class="filters">${options('rank-order', '구단 정렬', { titles: '전체 우승', early_titles: '첫 5시즌 우승', later_titles: '이후 우승', wins: '평균 승수', playoffs: 'PO 진출', pay_pct: '캡 대비 급여', absent: '선수 결장' }, 'titles')}</div>
 <div id="champions"></div>
 <h2>같은 시드에서 무엇이 달라졌나</h2>${compare}` +
      paragraph(
        '우승은 전체 11시즌 중 표시 구간입니다. 팀과 선수 수치는 개막 다음 10년입니다. 최다승 팀이 여럿이면 그중 우승한 팀에 동률 팀 수의 역수만큼 가중치를 줍니다. 동일 시드의 두 후보군을 평균한 후 서로 다른 20개 시드 간 변화의 95% t 구간을 계산했습니다. % 지표의 변화는 %p 단위입니다. 지표별 구간이며 다중 비교 보정은 하지 않았습니다.'
      )
  );
  for (const key of ['career-key', 'trend'])
    on(
      key,
      () => {
        trend();
        jobs();
      },
      'change'
    );
  for (const key of ['growth-group', 'growth-mode', 'growth-period', 'growth-age'])
    on(key, progressTables, 'change');
  progressTables();
  on('loans-period', assignmentResults, 'change');
  assignmentResults();
  on('rank-order', ranking, 'change');
  jobs();
  ranking();
}

const lotteryNames = {
  floor: '최하위 세 팀',
  outside: '그 밖의 하위 7팀',
  playin910: '플레이인 9·10위',
  playin78: '7·8위전 패자',
};
function drawTable() {
  const stats = v.after[id('lottery-scope').value];
  put(
    'lottery-table',
    table(
      '로터리 집단별 순번',
      ['원픽 분류', '원픽 수', '1순위 제한', '1순위 기대', '1순위 관측', '상위 5', '상위 12'],
      Object.entries(stats.groups).map(([key, r]) => [
        lotteryNames[key],
        integer(r.n),
        integer(r.blocked),
        pct(r.expected, 2),
        pct(r.first, 2),
        pct(r.top5),
        pct(r.top12),
      ])
    )
  );
  put(
    'owner-changes',
    `주 표본에서 추첨 ${integer(stats.draws)}회 중 1순위 원픽을 다른 팀이 받은 경우는 ${integer(stats.changed)}건, 해당 원픽 자체가 박탈된 경우는 ${integer(stats.forfeited)}건입니다. 별도로 맨 뒤 배정이 확정된 로터리 참가 원픽은 총 ${integer(stats.demoted)}장입니다.`
  );
}
function referenceLinks(keys, sources = E.sources) {
  return (
    '<ul class="evidence-links">' +
    keys
      .map((k) => {
        const cite = sources[k];
        const label = cite.url.replace('https://', '');
        return (
          '<li><a href="' +
          esc(cite.url) +
          '" rel="noreferrer" target="_blank" title="' +
          esc(cite.sha256) +
          '">' +
          esc(label) +
          ' ↗</a></li>'
        );
      })
      .join('') +
    '</ul>'
  );
}
function openReference(title, label, text, citations) {
  id('origin-title').textContent = title;
  id('origin-tag').textContent = label;
  put('origin-body', text + '<h3>원문</h3>' + referenceLinks(citations));
  if (!id('origin').open) id('origin').showModal();
  id('origin-back').focus({ preventScroll: true });
  id('origin').scrollTo(0, 0);
}
const deltaMoney = (n) => (n == null ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + dollars(Math.abs(n)));
const capPosition = (n) => dollars(Math.abs(n)) + (n < 0 ? ' 초과' : ' 여유');
function rankedChanges() {
  const a = E.salaryRanks;
  const entries = E.contracts.filter((p) => p.ranking?.impact);
  entries.sort(
    (x, y) => Math.abs(y.start - y.ranking.impact.before[0]) - Math.abs(x.start - x.ranking.impact.before[0])
  );
  const rows = entries.map((p) => {
    const m = p.ranking.impact;
    return [
      esc(p.team),
      '<button class="table-link" data-ranked="' + esc(p.key) + '">' + esc(p.name) + '</button>',
      dollars(m.before[0]),
      dollars(p.start),
      deltaMoney(p.start - m.before[0]),
      capPosition(m.previousSpace),
      capPosition(m.space),
    ];
  });
  return `<h3>ESPN 급여 순위와 개막 캡</h3>
    <p>13쪽 ${a.n}행에서 선수 ID ${a.unique}개를 구별했습니다. 연봉 순위는 구단 명단과 별도로 대조했습니다. 게임의 정규 계약 중 ${a.statuses.match}명은 개막 산입액과 같고, ${a.statuses.base}명은 기본급과 같습니다. ${a.statuses.different}명은 금액이 다릅니다. 같은 ID에 여러 금액이 있는 ${a.statuses.ambiguous}명과 표에 없는 ${a.statuses.missing}명은 순위로 금액을 정하지 않았습니다.</p>
    <details id="ranking-summary"><summary>급여가 달라진 ${a.players}명 · ${a.clubs}개 구단 · 첫해 합계 ${deltaMoney(a.shift)}</summary>
    <p>선수 이름으로 개별 계약을 여세요. 이 대조에서 달라진 금액만 비교했습니다. 구단별 캡은 해당 구단의 변경을 모두 합산하고 데드캡을 포함했습니다. 기존 저장은 유지됩니다.</p>
    ${table('급여 순위 대조 전후', ['팀', '선수', '대조 전 급여', '대조 후 급여', '첫해 증감', '이전 구단 캡', '새 구단 캡'], rows, false, true)}</details>`;
}
function extraContractFacts(x) {
  const pieces = [];
  const { espn, maximum, selection, precision, draftChange, scale, deal } = x;
  if (deal) {
    const d = deal,
      low = d.kind === 'minimum';
    const points = [
      [low ? '선수 최저액' : d.rate ? '보도 전망' : '보도 총액', dollars(d.total)],
      [low ? '구단 캡 부담' : '게임 반영 합계', dollars(d.applied)],
    ];
    if (low) points.push(['리그 보전', dollars(d.total - d.applied)]);
    if (d.option) points.push(['마지막 해', { TO: '팀 옵션', PO: '선수 옵션', MO: '양측 옵션' }[d.option]]);
    if (d.extra) points.push(['별도 인센티브', dollars(d.extra)]);
    if (d.rate) points.push(['시작 비율', d.rate + '%']);
    if (d.method) points.push(['계약 예외', d.method === '2R-Exc' ? '2라운드 예외' : 'MLE']);
    if (d.kicker) points.push(['트레이드 보너스 보도', d.kicker + '%']);
    if (d.signed) points.push(['서명일', esc(d.signed)]);
    const title = {
      minimum: '경력별 최저 연봉',
      second: '2라운드 계약',
      extension: '연장 구간',
      salary: '계약 조건',
      projection: '맥스 전망',
    }[d.kind];
    pieces.push(
      '<h3>' +
        title +
        ' · ' +
        d.start +
        '년부터 ' +
        d.years +
        '시즌</h3><div class="ribbon">' +
        ribbon(points) +
        '</div>'
    );
    if (d.kicker) pieces.push(paragraph('트레이드 보너스는 참고 조건이며 거래 때 자동 가산하지 않습니다.'));
    if (d.signed > '2026-10-01')
      pieces.push(
        paragraph('실제 서명일은 10월 1일 이후입니다. 12월 5일 기준 명단에 포함된 연장 계약입니다.')
      );
  }
  for (const r of x.rows) {
    if (r.unlikely)
      pieces.push(
        paragraph(
          r.year +
            '년　일반 캡 ' +
            dollars(r.amount) +
            ' ＋ 별도 보너스 ' +
            dollars(r.unlikely) +
            ' ＝ 에이프런 ' +
            dollars(r.apron)
        )
      );
    if (r.kickerPaid)
      pieces.push(
        paragraph(
          r.year + '년　과거 트레이드 보너스 ' + dollars(r.kickerPaid) + '는 계약에 이미 반영되어 있습니다.'
        )
      );
  }
  if (maximum) {
    pieces.push(
      '<h3>연장 첫해 상한 · CBA 제2조 제7절</h3><div class="ribbon">' +
        ribbon([
          ['직전 연봉', dollars(maximum.prior)],
          ['직전 연봉의 105%', dollars(maximum.byPrior)],
          ['확정 캡의 ' + maximum.rate + '%', dollars(maximum.byCap)],
          ['적용 상한', dollars(Math.max(maximum.byPrior, maximum.byCap))],
        ]) +
        '</div>'
    );
  }
  if (x.ranking) {
    const r = x.ranking,
      m = r.impact;
    pieces.push(
      '<h3>ESPN 급여 순위 · ' +
        esc(r.verdict) +
        '</h3>' +
        paragraph(
          r.rows
            .map((v) => v.page + '쪽 · ' + v.rank + '위　' + esc(v.team) + '　' + dollars(v.amount))
            .join('<br>')
        )
    );
    if (m) {
      pieces.push(
        '<div class="ribbon">' +
          ribbon([
            ['대조 전 팀 급여', dollars(m.previous), capPosition(m.previousSpace)],
            ['대조 후 팀 급여', dollars(m.gross), capPosition(m.space)],
          ]) +
          '</div>'
      );
      pieces.push(
        paragraph(
          esc(x.team) +
            ' 개막 명단에서 정규 계약 ' +
            m.adjusted +
            '명의 변경을 합산했습니다. 데드캡을 포함합니다.<br>' +
            m.before
              .map((amount, i) =>
                amount === x.rows[i].amount
                  ? ''
                  : 2026 +
                    i +
                    '년 급여　' +
                    dollars(amount) +
                    ' → ' +
                    dollars(x.rows[i].amount) +
                    '　(' +
                    deltaMoney(x.rows[i].amount - amount) +
                    ')'
              )
              .filter(Boolean)
              .join('<br>')
        )
      );
    }
  }
  if (espn)
    pieces.push(
      paragraph(
        '<b class="sky">ESPN 구단 명단 · ' +
          esc(espn.team) +
          '</b>　' +
          esc(espn.name) +
          '　' +
          (espn.amount === null ? '' : dollars(espn.amount) + '　') +
          esc(espn.verdict)
      )
    );
  if (selection) {
    const pick =
      selection.year + '년 ' + (selection.pick <= 30 ? 1 : 2) + '라운드 ' + selection.pick + '순위';
    pieces.push(
      paragraph(
        '지명 이력　' +
          (draftChange ? esc(draftChange.before) + ' → ' + esc(draftChange.after) : pick) +
          (scale
            ? scale.match
              ? '　·　신인 급여표와 공개 캡 일치'
              : '　·　신인 급여표와 공개 캡 차이로 기존 금액 유지'
            : '')
      )
    );
  }
  if (precision) {
    pieces.push(
      '<h3>연도별 금액 조정</h3>' +
        paragraph(
          {
            scale: '신인 급여표와 SalarySwish',
            espn: 'ESPN 명단과 SalarySwish',
            ranking: 'ESPN 급여 순위와 SalarySwish',
            minimum: 'ESPN 급여 순위와 경력별 최저 연봉표',
          }[precision[0].source] +
            '의 수치를 비교했습니다.<br>' +
            precision
              .map(
                (r) =>
                  r.year +
                  '년　' +
                  dollars(r.before) +
                  ' → <b class="sky">' +
                  dollars(x.rows.find((y) => y.year === r.year)?.amount) +
                  '</b>'
              )
              .join('<br>')
        )
    );
  }
  return pieces.join('');
}
function contractProfile(key) {
  const x = E.contracts.find((i) => i.key === key);
  const short = { MO: '양측 옵션', TO: '팀 옵션', PO: '선수 옵션', player: '선수 옵션', team: '팀 옵션' };
  const choice = (r) =>
    r.result ? (r.result === 'Accepted' ? '행사' : '거절') + (r.decision ? ' · ' + esc(r.decision) : '') : '';
  const lines = x.rows.map((r) => [
    r.year + '–' + String(r.year + 1).slice(-2) + (r.extension ? '<br><small>연장</small>' : ''),
    '<b class="sky">' + (r.estimate ? '≈' : '') + dollars(r.amount) + '</b>',
    x.tw ? '—' : dollars(r.cap),
    '<span class="' + (r.delta ? 'hot' : '') + '">' + deltaMoney(r.delta) + '</span>',
    dollars(r.base),
    dollars(r.guaranteed),
    dollars(r.gameGuarantee),
    dollars(r.incentive),
    dollars(r.unlikely),
    x.tw ? '—' : dollars(r.apron),
    short[r.option] || '—',
    [short[r.publicOption], choice(r)].filter(Boolean).join(' · ') || '—',
  ]);
  const start = x.start == null ? '명단 외' : dollars(x.start);
  const before = x.before == null ? '명단 외' : dollars(x.before);
  const opt = lines.length
    ? table(
        '계약의 연도별 비교',
        [
          '시즌',
          '게임 시작',
          '공개 캡',
          '차액',
          '공개 기본급',
          '공개 보장액',
          '게임 보장액',
          '포함 보너스',
          '추가 보너스',
          '에이프런',
          '게임 옵션',
          '공개 옵션',
        ],
        lines,
        false,
        true
      )
    : '';
  const note = x.tw
    ? '투웨이는 팀 급여와 캡에서 제외하며 공개 기본급을 참고합니다.'
    : '차액은 공개 캡 산입액에서 검증 명단 금액을 뺀 값입니다. 한쪽 표에만 있는 연도는 차액을 비워 둡니다.';
  openReference(
    x.team + ' · ' + x.name,
    (x.tw ? '투웨이' : '정규 계약') + '　/　' + x.policy,
    '<p class="public-title">' +
      esc(x.label) +
      (x.unresolved ? ' · 판단 보류' : '') +
      '</p>' +
      '<p>' +
      esc(x.note) +
      '</p>' +
      '<div class="ribbon">' +
      ribbon([
        ['저장소 원본', before],
        ['게임 시작', start],
        ['공개 소속', esc(x.listed || '—')],
        ['표에 표시된 기간', lines.length ? lines.length + '시즌' : '—'],
      ]) +
      '</div>' +
      extraContractFacts(x) +
      opt +
      (lines.length
        ? paragraph(
            note + ' ≈는 추정액입니다. 2026년 10월 1일 이후 공개된 옵션 행사는 게임에서 다시 정합니다.'
          )
        : '') +
      (x.alias ? paragraph('공개 명단 표기　' + esc(x.alias)) : ''),
    x.sources
  );
}
const personKey = (x) =>
  x
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s.'-]/g, '');
function clubCaps() {
  const by = id('cap-order').value;
  const clubs = [...E.aprons].sort((x, y) => {
    const cmp =
      by === 'space' ? (x.space ?? Infinity) - (y.space ?? Infinity) : by === 'club' ? 0 : y[by] - x[by];
    return cmp || x.club.localeCompare(y.club);
  });
  const bracket = (r) =>
    r.apron > E.cba.secondApron
      ? '<b class="hot">2차 초과</b>'
      : r.apron > E.cba.firstApron
        ? '1차 초과'
        : '1차 이하';
  put(
    'club-caps',
    table(
      '30개 구단 개막 장부',
      [
        '계약 보기',
        '일반 캡',
        '그중 방출액',
        '포함 보너스',
        '추가 보너스',
        '에이프런 산입액',
        '구간',
        '하드캡',
        '한도까지',
      ],
      clubs.map((r) => [
        '<button type="button" data-club-caps="' +
          esc(r.club) +
          '" aria-label="' +
          esc(r.club) +
          ' 계약 보기">' +
          esc(r.club) +
          '</button>',
        dollars(r.gross),
        dollars(r.dead),
        dollars(r.included),
        dollars(r.extra),
        '<b class="sky">' + dollars(r.apron) + '</b>',
        bracket(r),
        r.hard === '1st' ? '1차' : r.hard === '2nd' ? '2차' : '없음',
        dollars(r.space),
      ]),
      true
    )
  );
}
function playerLink(player) {
  return '<button class="table-link" data-player="' + esc(player.key) + '">' + esc(player.name) + '</button>';
}
// 연봉표의 캡 차액과 보장 열의 차이는 서로 다른 값이다. 두 값은 합산하지 않는다.
function pendingContracts(players) {
  const year = Number(id('pending-year').value);
  const rows = [];
  for (const player of players) {
    const row = player.rows.find((r) => r.year === year);
    if (!row) continue;
    const guarantee =
      row.guaranteed != null && row.gameGuarantee != null ? row.guaranteed - row.gameGuarantee : null;
    rows.push({ player, row, guarantee });
  }
  const count = (field) => rows.filter((entry) => !!field(entry)).length;
  const caps = count((x) => x.row.delta);
  const guarantees = count((x) => x.guarantee);
  put('contract-count', `해당 시즌 계약 ${rows.length}명 / 검색 조건에 맞는 보류 계약 ${players.length}명`);
  put(
    'pending-overview',
    `<b>${year}–${String(year + 1).slice(2)}시즌</b>　캡 차이 ${caps}명　·　보장액 차이 ${guarantees}명`
  );
  const change = (value) => '<span class="' + (value ? 'hot' : '') + '">' + deltaMoney(value) + '</span>';
  rows.sort(
    (a, b) =>
      Math.abs(b.row.delta ?? 0) - Math.abs(a.row.delta ?? 0) ||
      Math.abs(b.guarantee ?? 0) - Math.abs(a.guarantee ?? 0)
  );
  put(
    'contracts',
    rows.length
      ? table(
          '보류 계약의 시즌별 캡과 보장액',
          [
            '선수 · 자세히',
            '시작 구단',
            '게임 캡',
            '공개 캡',
            '캡 차액',
            '게임 보장액',
            '공개 보장액',
            '보장액 차이',
          ],
          rows.map(({ player, row, guarantee }) => [
            playerLink(player),
            esc(player.team),
            dollars(row.amount),
            dollars(row.cap),
            change(row.delta),
            dollars(row.gameGuarantee),
            dollars(row.guaranteed),
            change(guarantee),
          ]),
          false,
          true
        )
      : '<p>해당 시즌에 비교할 계약이 없습니다. 연도나 검색 조건을 바꿔 보세요.</p>'
  );
}
function contracts() {
  const team = id('contract-team').value;
  const filter = id('contract-filter').value;
  const search = personKey(id('contract-search').value);
  const rows = E.contracts.filter(
    (p) =>
      (!team || p.team === team) &&
      (filter === 'all' ||
        (filter === 'unresolved' && p.unresolved) ||
        (filter === 'deal' && p.deal) ||
        (filter === 'bonus' && p.rows.some((r) => r.unlikely)) ||
        (filter === 'paid' && p.rows.some((r) => r.kickerPaid)) ||
        (filter === 'mutual' && p.deal?.option === 'MO') ||
        filter === p.deal?.kind ||
        (filter === 'tw' && p.tw) ||
        (filter === 'precision' && p.precision?.length) ||
        (filter === 'restored' && p.subsequentDecline && p.action === 'option') ||
        (filter === 'espn' && p.espn?.amount != null) ||
        (filter === 'ranked' && !p.tw && p.ranking) ||
        (filter === 'ambiguous' && p.ranking?.status === 'ambiguous') ||
        (filter === 'rankChange' && p.ranking?.impact) ||
        (filter === 'draftChange' && p.draftChange) ||
        p.status === filter ||
        p.action === filter) &&
      [p.name, p.alias, p.key, p.team, p.espn?.name, p.espn && String(p.espn.id)].some(
        (x) => x && personKey(x).includes(search)
      )
  );
  const pending = filter === 'unresolved';
  id('pending-controls').hidden = !pending;
  if (pending) return pendingContracts(rows);
  id('pending-year').value = '2026';
  put('contract-count', rows.length + '명 / ' + E.players + '명');
  put(
    'contracts',
    rows.length
      ? table(
          '검증 명단과 공개 계약표',
          ['선수 · 자세히', '소속', '게임 시작', '공개 캡', '공개 기본급', '처리', '차이'],
          rows.map((x) => {
            const start = x.rows.find((r) => r.year === 2026);
            return [
              playerLink(x),
              esc(x.team),
              dollars(x.start),
              x.tw ? '—' : dollars(start?.cap),
              dollars(start?.base),
              esc(x.policy),
              '<span class="' + (x.unresolved ? 'hot' : '') + '">' + esc(x.label) + '</span>',
            ];
          }),
          true
        )
      : '<p>해당하는 계약이 없습니다. 선수 이름이나 검색 조건을 바꿔 보세요.</p>'
  );
}
function claimProfile(key) {
  const p = E.paths.find((r) => r.key === key);
  const cases = p.candidates.map((team) => [
    esc(team),
    integer(p.witnesses[team][0]),
    '#' + integer(p.witnesses[team][1]),
  ]);
  const linked = p.related.filter((k) => k !== key);
  const diff = p.diff ? '공개 요약과 수령 후보 차이' : '공개 요약과 수령 후보 일치';
  openReference(
    p.orig + ' · ' + p.year + '년 ' + p.rd + '라운드',
    p.status === 'lost' ? '박탈' : diff,
    '<h3>' +
      esc(p.title) +
      '</h3><p>' +
      esc(p.rule) +
      '</p>' +
      (p.gap
        ? '<h3>' +
          esc(E.groups[p.gap.kind].title) +
          '</h3>' +
          paragraph(
            '공개 요약에만 표시　' +
              esc(p.gap.listed.join(' · ') || '없음') +
              '<br>게임 정산에서만 확인　' +
              esc(p.gap.game.join(' · ') || '없음')
          )
        : '') +
      (p.interpreted
        ? notice(
            '구단 공지에서 수량을 확인했습니다. 보호와 연속 교환이 겹치는 순서는 공개 조건을 조합한 게임의 해석입니다.'
          )
        : '') +
      (p.later ? notice(esc(p.later) + ' 거래는 시작 자료의 기준일 이후이므로 소급하지 않았습니다.') : '') +
      (p.changed
        ? notice(
            p.orig === 'BOS'
              ? '1라운드 1순위면 2라운드는 46순위로 고정되어 SAS 조건이 성립하지 않습니다.'
              : '상위 다섯 순번을 세 번 연속 받을 수 없어 OKC가 받는 조건이 성립하지 않습니다.'
          )
        : '') +
      '<p class="public-title">공개 요약　' +
      esc(p.listed.join(' · ') || '박탈') +
      '</p>' +
      (cases.length
        ? table(
            '3-2-1 추첨 후 정산에서 관측된 수령 구단',
            ['수령 구단', '관측 경로 수', '최초 사례'],
            cases
          ) +
          paragraph(
            '총 ' +
              integer(E.draws) +
              '개 경로에서 관측된 횟수입니다. 실제 수령 확률과 다를 수 있습니다. 사례를 재생하려면 게임의 지명권 검증 화면을 이용하세요.'
          )
        : '') +
      (linked.length
        ? '<h3>함께 정산하는 원픽</h3><div class="options">' +
          linked
            .map((k) => '<button data-related="' + esc(k) + '">' + esc(k.replaceAll(':', ' ')) + 'R</button>')
            .join('') +
          '</div>'
        : ''),
    p.sources
  );
}
function assets() {
  const year = id('asset-year').value,
    filter = id('asset-filter').value;
  const search = id('asset-search').value.trim().toUpperCase();
  const rows = E.paths
    .filter(
      (r) =>
        (!year || r.year === +year) &&
        (filter === 'all' ||
          (filter.startsWith('gap-')
            ? filter === 'gap-' + r.gap?.kind
            : filter === 'lost'
              ? r.status === 'lost'
              : r[filter])) &&
        [r.key, ...r.candidates, ...r.listed].some((x) => x.includes(search))
    )
    .sort((a, b) => a.year - b.year || a.rd - b.rd || a.orig.localeCompare(b.orig));
  put('asset-count', `${rows.length}장 / ${E.paths.length}장`);
  put(
    'assets',
    rows.length
      ? table(
          '원픽 대조',
          ['원픽 · 자세히', '공개 요약표', '3-2-1 정산', '비고'],
          rows.map((r) => [
            '<button class="table-link" data-claim="' +
              esc(r.key) +
              '">' +
              esc(r.orig) +
              ' ' +
              r.year +
              ' ' +
              r.rd +
              'R</button>',
            esc(r.listed.join(' · ') || '박탈'),
            esc(r.candidates.join(' · ') || '박탈'),
            r.status === 'lost'
              ? '박탈'
              : r.later
                ? '기준일 이후'
                : r.changed
                  ? '<b class="hot">순번 제한</b>'
                  : r.diff
                    ? '<span class="hot">' + esc(E.groups[r.gap.kind].title) + '</span>'
                    : '후보 일치',
          ]),
          true
        )
      : '<p>해당하는 원픽이 없습니다. 구단 약칭이나 연도 조건을 바꿔 보세요.</p>'
  );
}
function apronYears() {
  const rows = Object.keys(v.after.apron.byYear).map((year) => {
    const all = groups.map((k) => v[k].apron.byYear[year]);
    const add = (k) => all.reduce((s, r) => s + r[k], 0);
    const qty = add('seasons');
    return [
      String(year - 1) + '–' + year.slice(-2),
      integer(qty),
      dollars(add('opening') / qty),
      dollars(add('closing') / qty),
      integer(add('affected')),
      integer(add('shifts')),
    ];
  });
  return table(
    '정규 시즌 마지막 날의 보너스 적용',
    ['시즌', '경로 수', '개막 추가액 평균', '종료 추가액 평균', '잔여 구단 수 합계', '구간 변경 수'],
    rows
  );
}
function protectionPanel() {
  const choices = E.boundaries.map((b, i) => {
    const [club, year, round] = b.ids[0].split(':');
    return [i, esc(`${year} ${club} ${round}R · ${b.cut}–${b.cut + 1}순위　${b.title}`)];
  });
  return `<div id="protection-lab">
    <h2>한 순위 차이로 달라지는 지명권</h2>
    <p>시뮬레이션에서 보호선 바로 앞뒤의 순번과 최종 수령 구단을 비교하세요. 연결된 원픽을 누르면 정산 조건과 원문을 확인할 수 있습니다.</p>
    <div class="filters">
    ${options('protect-rule', '조건', Object.fromEntries(choices), '0')}
    ${options('protect-mode', '검산 방식', { lottery: '3-2-1 추첨', mixed: '임의 순서' }, 'lottery')}
    </div>
    <div aria-live="polite" aria-atomic="true" id="protect-result"></div>
  </div>`;
}

function showProtectionCases() {
  const b = E.boundaries[Number(id('protect-rule').value)];
  const mode = id('protect-mode').value;
  const drawn = mode === 'lottery';
  const cards = b[mode]
    .map((item, index) => {
      const title = `${esc(b.ids[0].split(':')[0])} ${b.cut + index}순위`;
      if (!item.run)
        return `<article class="protect-blocked">
      <div><strong>${title}</strong><span>추첨 제한</span></div>
      <p>${esc(b.blocked)}</p>
      <button id="protect-mixed">임의 순서로 이 조건 보기</button></article>`;
      const picked = item.slots
        .map(([rank, owner], i) => {
          const [club, year, round] = b.ids[i].split(':');
          const kept = club === owner;
          return `<button data-protect-pick="${esc(b.ids[i])}" title="정산 조건과 원문 열기">
       <span>${year} · ${round}R <small>${rank}순위</small></span>
       <span>${kept ? '' : esc(club)} <small>${kept ? '자체 보유' : '→'}</small> <b class="${kept ? 'stays' : 'moves'}">${esc(owner)}</b></span></button>`;
        })
        .join('');
      return `<article><div>
      <strong data-protect-rank="${b.cut + index}">${title}</strong>
      <span>${drawn ? '추첨' : '임의 순서'} #${integer(item.run)}</span></div>
      ${picked}
      <small>해당 순번과 조건이 맞는 경로 ${integer(item.count)}개</small>
      </article>`;
    })
    .join('');
  put(
    'protect-result',
    `<h3>${esc(b.title)}</h3><p>${esc(b.note)}</p>
    <div id="protect-cases">${cards}</div>` +
      (drawn
        ? paragraph(
            `${integer(E.draws)}개 추첨 경로에서 순번과 선행 조건이 맞는 첫 사례씩 뽑았습니다. 다른 구단의 순번은 경로마다 다릅니다. 경로 수는 실제 확률을 뜻하지 않습니다.`
          )
        : notice(
            '두 라운드를 따로 섞어 보호 조건만 시험했습니다. 실제 추첨에서 불가능한 순번이 포함될 수 있습니다.' +
              (b.blocked ? ' ' + esc(b.blocked) : '')
          ))
  );
}

function connectProtectionPanel() {
  on('protect-rule', showProtectionCases, 'change');
  on('protect-mode', showProtectionCases, 'change');
  on('protect-result', (e) => {
    if (e.target.closest('#protect-mixed')) {
      id('protect-mode').value = 'mixed';
      showProtectionCases();
      id('protect-mode').focus({ preventScroll: true });
      return;
    }
    const key = e.target.closest('[data-protect-pick]')?.dataset.protectPick;
    if (key) claimProfile(key);
  });
  showProtectionCases();
}

function claims() {
  const labels = {
    salaryCap: '샐러리캡',
    salaryFloor: '급여 하한',
    luxuryTax: '사치세 기준',
    firstApron: '1차 에이프런',
    secondApron: '2차 에이프런',
    bae: '격년 예외',
    roomMle: '룸 예외',
    nonTaxMle: '비납세 MLE',
    taxMle: '납세 MLE',
  };
  const count = E.paths.length,
    diff = E.paths.filter((i) => i.diff).length;
  const precision = E.contracts.filter((p) => p.precision?.length);
  const pending = E.contracts.filter((p) => p.unresolved);
  const periods = new Set(pending.flatMap((p) => p.rows.map((r) => r.year)));
  const years = Object.fromEntries([...periods].map((y) => [y, y + '–' + String(y + 1).slice(2)]));
  const matched = E.contracts.filter((p) => p.espn);
  const known = matched.filter((p) => p.espn.amount != null).length;
  const links = Object.values(E.sources).sort((a, b) => a.url.localeCompare(b.url));
  put(
    'claims',
    head(
      '11　/　2026–27 기준',
      '계약 금액과 지명권의 근거',
      '게임 달력은 2026년 10월 1일부터 시작합니다. 시작 로스터에는 12월 5일까지 자료가 들어 있으며 12월 11일의 브루클린과 뉴올리언스 거래는 소급하지 않았습니다.'
    ) +
      `<div class="ribbon">${ribbon([
        ['검토한 선수', integer(E.players) + '명', '합류·제외 포함'],
        ['검증 명단', '525명', '정규 435 · 투웨이 90'],
        ['원픽', count + '장', '2027~2033년'],
        ['확인한 원문', links.length + '개', '2026년 12월 13일'],
      ])}</div>
 <div class="split">
  <div class="block"><h3>연봉표 조정</h3>
   <p>주요 급여·보장액·만료 연도를 조정한 선수는 ${E.actions.correction}명입니다. 3명을 명단에 보완하고 이미 옵션을 거절한 선수 1명을 제외했습니다. 정규 계약자 전원에게 연도별 표가 있습니다.</p>
   <p>구단별 방출액은 개인 계약표와 비교해 36건을 반영했습니다. 10건은 여러 해에 걸쳐 남습니다. 새크라멘토의 기준일 이후 방출은 기존 추정액을 유지했습니다.</p>
   <p>직전 네 시즌 중 세 번 이상 사치세를 낸 일곱 구단에 반복 세율을 적용합니다. 이후에는 커리어의 결산 이력이 매년 한 해씩 대체합니다.</p>
   ${notice('일부 보장일과 인센티브, 트레이드 보너스, 투웨이 일할 금액은 미확정입니다. 구단·선수 페이지가 하나의 제공처인 경우도 있습니다.')}
  </div>
  <div>${table(
    '2026–27 CBA 기준액',
    ['항목', '미국 달러'],
    Object.entries(labels).map(([k, title]) => [title, dollars(E.cba[k])])
  )}</div>
 </div>
 <h2>30개 구단의 에이프런</h2>
 <p>일반 캡 급여에는 방출액과 달성 가능성이 높은 보너스가 들어갑니다. 에이프런을 판단할 때는 별도 조건이 붙은 성과 보너스도 더합니다. 개막 시점의 덴버와 올랜도가 그 차이로 2차 선을 넘었습니다.</p>
 <div class="ribbon">${ribbon([
   ['일반 캡에 이미 포함', dollars(E.aprons.reduce((s, r) => s + r.included, 0)), '30개 구단 합계'],
   ['에이프런에만 추가', dollars(E.aprons.reduce((s, r) => s + r.extra, 0)), '30개 구단 합계'],
   ['2차 초과', E.aprons.filter((r) => r.apron > E.cba.secondApron).length + '팀', '개막 기준'],
   ['하드캡 적용', E.aprons.filter((r) => r.hard).length + '팀', '1차 또는 2차'],
 ])}</div>
 <div class="filters">${options('cap-order', '구단 정렬', { apron: '에이프런 산입액이 큰 순', extra: '추가 보너스가 큰 순', space: '하드캡 여유가 적은 순', dead: '방출액이 큰 순', club: '구단 약칭순' }, 'apron')}</div>
 <div id="club-caps"></div>
 <p class="foot">각 구단 약칭을 누르면 해당 구단의 계약을 확인할 수 있습니다. 거래나 예외 사용으로 하드캡이 적용된 경우에만 한도까지의 여유를 표시합니다. 이 금액만으로 계약 가능 여부가 정해지지는 않습니다.</p>
 <details><summary>조건부 보너스가 시즌 종료 시점의 에이프런 판단을 얼마나 바꿨을까?</summary>
 <p>최종 ${paths}개 경로에서 각 시즌 개막과 정규 시즌 마지막 날의 리그 전체 추가액을 평균했습니다. 잔여 구단 수는 해당 시즌 마지막에 보너스가 남은 구단을 모든 경로에서 더한 값입니다. 구간 변경은 같은 날 일반 급여에 보너스를 더해 1차 또는 2차 선을 넘는 구단을 한 번씩 셉니다.</p>
 <div id="apron-shifts">${apronYears()}</div>
 <p class="foot">개막 계약에 명시된 보너스만 추적합니다. 2032–33시즌부터 해당 항목은 전부 만료됐습니다. 이후 게임에서 체결한 계약은 이 표에 새 조건부 보너스를 만들지 않습니다.</p></details>
 <h2 id="player-results" tabindex="-1">선수별 계약 대조</h2>
 <p>ESPN 30개 구단의 명단에서 ${matched.length}명의 신원을 연결했습니다. 금액이 표기된 ${known}명은 급여를 추가 대조했습니다. 빈칸 ${matched.length - known}건은 미표기로 남겼습니다. ESPN 급여에는 캡 산입 규칙이 명시되지 않아 단독으로 적용하지 않았습니다.</p>
 <p>신인 급여표나 두 곳의 연봉 자료가 일치하는 ${precision.length}명은 ${precision.reduce((n, p) => n + p.precision.length, 0)}개 시즌 금액을 달러 단위로 조정했습니다. 주요 수정과 중복된 선수가 있습니다. 10월 1일 뒤의 거절이 반영됐던 팀 옵션 4건은 선택권을 복원했습니다.</p>
 ${rankedChanges()}
 <details><summary>ESPN과 연결되지 않은 이름과 기준일</summary>
 <p>게임에서 제외된 바툼은 ESPN 명단에도 없습니다. ESPN 쪽에만 있는 ${E.unmatchedEspn.map((v) => esc(v.team) + ' ' + esc(v.name)).join(' · ')} 네 명은 12월 5일 계약 근거가 불충분해 추가하지 않았습니다. 12월 11일의 이적은 공개 명단에만 표시합니다.</p></details>
 <p>선수 이름을 누르면 연도별 급여와 보장액, 옵션, 적용 근거를 확인할 수 있습니다. 정규 계약 중 ${pending.length}명은 자료가 달라 판단을 보류했습니다. 상태에서 <b>판단 보류</b>를 선택하면 시즌별로 비교할 수 있습니다.</p>
 <div class="filters">
   <input id="contract-search" type="search" maxlength="64" aria-label="선수 영문 이름 또는 ID" placeholder="선수 이름　LaMelo Ball">
   ${options('contract-team', '시작 구단', { '': '전체', ...Object.fromEntries([...new Set(E.contracts.map((r) => r.team))].sort().map((k) => [k, k])) }, '')}
   ${options('contract-filter', '상태', { all: '전체', unresolved: '판단 보류', deal: '계약 보도·산식 대조', bonus: '에이프런 추가 보너스', paid: '과거 트레이드 보너스', mutual: '양측 옵션', projection: '맥스 전망', second: '2라운드 계약', minimum: '최저 연봉 보전', correction: '주요 계약 수정', precision: '달러 단위 조정', restored: '복원한 팀 옵션', espn: 'ESPN 구단 명단 급여', ranked: 'ESPN 급여 순위 · 정규 계약', rankChange: '급여 순위 대조 후 조정', ambiguous: '급여 순위 중복 금액', draftChange: '지명 이력 보완', linked: '연봉표 추가', option: '옵션 보완', moved: '기준일 이후 이적', included: '선수 추가', excluded: '선수 제외', tw: '투웨이', 'tw-diff': '투웨이 금액 차이' }, 'all')}
 </div>
 <div id="pending-summary">
   <div id="pending-controls" hidden>
     <div class="filters">
       ${options('pending-year', '비교 시즌', years, '2026')}
       <output id="pending-overview" aria-live="polite"></output>
     </div>
     <p class="foot">차액은 공개 표에서 게임의 시작 명단 금액을 뺀 값입니다. 캡과 보장액을 따로 비교하며 두 차액을 합치지 않습니다. 공개 보장액이 0달러여도 실제 비보장 여부는 추가 확인이 필요합니다. 선수 이름을 눌러 사유와 출처를 확인하세요.</p>
   </div>
   <output id="contract-count" aria-live="polite"></output>
   <div id="contracts"></div>
 </div>
 <p class="foot">표에 표시된 구단은 시작 자료 기준입니다. 투웨이 계약은 캡에서 제외합니다. 좁은 화면에서는 표를 좌우로 밀어 나머지 항목을 볼 수 있습니다.</p>
 <h2>공개 요약과 실제 정산의 차이</h2>
 <p>두 방식으로 비교한 원픽은 ${integer(E.checks.mixed.entries + E.checks.lottery.entries)}건입니다. 수령 경로를 게임 외부에서 다시 계산해 순번별 수령 구단과 박탈 내역을 검산했습니다.</p>
 <p>박탈 5장을 포함해 공개 표와 정산 결과가 같은 원픽은 <b class="sky">${count - diff}장</b>, 다른 원픽은 <b class="hot">${diff}장</b>입니다. 보호, 경유 구단, 여러 팀의 스왑, 기준일이 다른 거래가 섞여 있어 이 수치를 정확도로 해석하면 안 됩니다.</p>
 <div class="filters">
 <input id="asset-search" placeholder="예시　PHI 또는 PHI:2028:1" aria-label="원구단·수령 구단 또는 원픽 ID" maxlength="30">
 ${options('asset-year', '연도', { '': '전체', ...Object.fromEntries(Array.from({ length: 7 }, (_, k) => [2027 + k, 2027 + k])) }, '')}
 ${options(
   'asset-filter',
   '상태',
   {
     all: '전체',
     diff: '후보 차이',
     changed: '순번 제한',
     later: '기준일 이후',
     lost: '박탈',
     ...Object.fromEntries(
       Object.entries(E.groups)
         .filter(([k]) => !['date', 'constrained'].includes(k))
         .map(([k, g]) => ['gap-' + k, esc(g.title) + ' ' + g.n + '장'])
     ),
   },
   'diff'
 )}
 </div>
 <output id="asset-count" aria-live="polite"></output><div id="assets"></div>` +
      paragraph(
        '임의로 순서를 섞은 검사와 3-2-1 추첨 검사를 각각 2,048경로 × 7년 진행했습니다. 후자는 팀 전력을 무작위로 배정하고 신규 거래와 추가 2차 에이프런 초과를 제외합니다. 수령 후보는 각 표본에서 한 번이라도 관측된 구단입니다.'
      ) +
      notice(
        '임의 순서에서는 345장 일치, 75장 차이였습니다. 3-2-1에서 1순위 팀의 2라운드는 46순위가 되므로 BOS가 2028년 1순위와 31~45순위를 동시에 받을 수 없습니다. DEN은 3년 연속 1~5순위 조건을 충족할 수 없습니다. 두 픽 모두 게임의 자료 검증에서 사례를 재생할 수 있습니다.'
      ) +
      protectionPanel() +
      `<h2>3-2-1 로터리</h2>
 <p>공 37개를 16개 원구단에 나눕니다. 연속 1순위, 3년 연속 상위 5순위를 제한하고 최하위 세 팀은 12순위 안에 들어갑니다. 실제 공표 기간은 2027~2029년입니다. 2030년부터는 게임에서 같은 제도를 연장했습니다.</p>
 <div class="filters">${options('lottery-scope', '기간', { approved: '공표 기간 3년', lottery: '연장 포함 11년' }, 'approved')}</div>
 <div id="lottery-table"></div><p class="foot" id="owner-changes"></p>` +
      paragraph(
        '비율의 분모는 주 표본에서 각 집단이 낸 원픽 수입니다. 1순위 기대치는 원픽별 공의 수와 당해 자격을 고려한 평균 확률입니다. 1순위 제한 열은 직전 원순번에 따른 제한을 셉니다. 가상 연장 구간의 맨 뒤 배정은 최하위 팀 보장보다 우선합니다.'
      ) +
      `<details id="sources"><summary>공개 자료 ${links.length}개의 원문과 확인일</summary>
 <p class="foot">원문을 열려면 네트워크가 필요합니다. 이후 변경된 자료도 있습니다. 저장 시점의 SHA-256은 출처별 링크에 마우스를 올리면 보입니다.</p>
 <ol>${links.map((o) => `<li>${esc(o.date)}　<a href="${esc(o.url)}" target="_blank" rel="noreferrer" title="${esc(o.sha256)}">${esc(o.url.replace('https://', ''))}</a></li>`).join('')}</ol></details>`
  );
  on('cap-order', clubCaps, 'change');
  clubCaps();
  on('club-caps', (e) => {
    const key = e.target.closest('[data-club-caps]')?.dataset.clubCaps;
    if (!key) return;
    id('contract-team').value = key;
    id('contract-filter').value = 'all';
    id('contract-search').value = '';
    contracts();
    id('player-results').focus({ preventScroll: true });
    id('player-results').scrollIntoView({ block: 'start' });
  });
  on('pending-year', contracts, 'change');
  on('contract-team', contracts, 'change');
  on('contract-filter', contracts, 'change');
  on('contract-search', contracts, 'input');
  on('origin-back', () => id('origin').close());
  on('ranking-summary', (e) => {
    const key = e.target.closest('[data-ranked]')?.dataset.ranked;
    if (key) contractProfile(key);
  });
  on('contracts', (e) => {
    const key = e.target.closest('[data-player]')?.dataset.player;
    if (key) contractProfile(key);
  });
  on('assets', (e) => {
    const key = e.target.closest('[data-claim]')?.dataset.claim;
    if (key) claimProfile(key);
  });
  on('origin-body', (e) => {
    const key = e.target.closest('[data-related]')?.dataset.related;
    if (key) claimProfile(key);
  });
  contracts();
  connectProtectionPanel();
  on('asset-year', assets, 'change');
  on('asset-filter', assets, 'change');
  on('asset-search', assets, 'input');
  on('lottery-scope', drawTable, 'change');
  assets();
  drawTable();
}

const isGood = (key) => data.games.filter((x) => x['pass_' + key]).length;
function gameData() {
  const keys = {
    reg: '독립 정규',
    po: '독립 PO',
    first: '개막 정규',
    later: '이후 10년 정규',
    career_po: '커리어 PO',
  };
  const k = id('game-interval').value;
  const ref = ['po', 'career_po'].includes(k) ? 'ref_po' : 'ref_reg';
  put(
    'comparison',
    table(
      '경기당 12개 지표',
      ['팀당 지표', '비교값', keys[k], '차이', '허용 폭', '결과'],
      data.games.map((row) => [
        row.metric,
        num(row[ref]),
        num(row[k], 2),
        signed(row[k] - row[ref], 2),
        '±' + num(row.tolerance),
        row['pass_' + k] ? '<span class="good">범위 안</span>' : '<span class="warn">범위 밖</span>',
      ])
    )
  );
  put('pass-rate', isGood(k) + ' / ' + data.games.length + '개 범위 안');
}
const tacticLabels = {
  control: '기준',
  motion: '모션 오펜스',
  paint: '페인트 공략',
  space: '페이스 앤 스페이스',
  press: '압박 수비',
  drop: '드롭',
  switch: '전원 스위치',
  fast: '빠른 템포',
  slow: '느린 템포',
  stack: '모션 + 압박',
  screen: '공간 확보 + 스위치',
  plan: '출전 계획 변경',
  young: '선발 변경',
  coach: '공격형 감독',
};
function tactical() {
  const k = id('tactic-run').value;
  const { all, games, n } = data[k];
  put(
    'tactical',
    table(
      '홈팀 전술 실험',
      [
        '조건',
        '득실 변화',
        '95% 구간',
        '홈 득점',
        '실점',
        '3점 시도',
        '자유투',
        '어시스트',
        '홈 턴오버',
        '상대 턴오버',
      ],
      all.map((r) => [
        tacticLabels[r.name],
        signed(r.delta, 2),
        r.name === 'control' ? '—' : signed(r.lo, 2) + ' ~ ' + signed(r.hi, 2),
        ...['pts', 'allowed', 'tpa', 'fta', 'ast', 'lost', 'forced'].map((key) => num(r.values[key])),
      ])
    )
  );
  const order = { control: '기준', plan: '22분 / 26분 지시', young: '1위 대신 10위 선발' };
  put(
    'rotation-check',
    table(
      '출전 지시와 선수별 실제 출전 시간',
      ['홈팀 기용 방식', '1위 출전', '10위 출전', '득실 변화', '95% 구간'],
      all
        .filter((r) => Object.hasOwn(order, r.name))
        .map((r) => [
          order[r.name],
          num(r.values.vet, 2) + '분',
          num(r.values.young, 2) + '분',
          signed(r.delta, 2),
          r.name === 'control' ? '—' : signed(r.lo, 2) + ' ~ ' + signed(r.hi, 2),
        ]),
      false,
      true
    )
  );
  put(
    'tactic-note',
    `조건마다 ${integer(n)}경기, 기준을 포함해 ${integer(games)}경기입니다. 홈팀의 공격·수비·속도 기본값은 균형·대인·보통입니다. 출전 계획은 정규 계약 OVR 1위와 10위에게 22분과 26분을 지시합니다. 선발 변경은 10위를 1위 대신 선발로 씁니다. 득실 차이는 같은 경기의 기준 전술과 비교했습니다.`
  );
}
const duelLabels = {
  balanced: '균형 공격',
  motion: '모션 공격',
  paint_attack: '페인트 공략',
  pace_space: '페이스 & 스페이스',
  man: '대인',
  press: '전면 압박',
  drop: '드롭',
  switch_all: '스위치',
};
function matchupPanel() {
  const band = { 0: '전체', 1: '상위 10팀', 2: '중위 10팀', 3: '하위 10팀' };
  return `<section id="duel" aria-labelledby="duel-title">
    <h2 id="duel-title">어떤 수비가 실점을 줄였을까?</h2>
    <p>상대 공격을 고르고 홈팀의 수비를 바꿔 보세요. 조정에 쓰지 않은 시드로 <strong>대인 수비 대비 실점</strong>을 비교합니다.</p>
    <div class="filters">
      ${options('duel-offense', '상대 공격', { balanced: duelLabels.balanced, motion: duelLabels.motion, paint_attack: duelLabels.paint_attack, pace_space: duelLabels.pace_space }, 'paint_attack')}
      ${options('duel-defense', '우리 수비', { drop: duelLabels.drop, press: duelLabels.press, switch_all: duelLabels.switch_all }, 'drop')}
      ${options('duel-home', '우리 빅맨 기동력', band, '0')}
      ${options('duel-away', '상대 3점 능력', band, '0')}
    </div>
    <div id="duel-plot" aria-live="polite"></div>
    <p class="duel-help">표를 옆으로 밀면 유도 턴오버와 홈 득실까지 확인할 수 있습니다.</p>
    <div id="duel-table"></div>
    <div id="duel-calibration"></div>
    <details class="duel-method"><summary>구단 분류와 경기 조건</summary><div id="duel-clubs"></div>
      <p>개막 정규 계약자 중 종합 능력이 높은 PF·C 세 명의 스피드와 횡 이동 평균으로 기동력을 나눴습니다. 3점 능력은 포지션과 무관하게 종합 능력 상위 여덟 명의 3점슛 평균입니다. 높은 값부터 열 팀씩 나눴고 동점이면 구단 코드로 정렬했습니다.</p>
      <p>30팀이 서로 한 번씩 홈과 원정을 바꿔 치르는 870개 대진마다 서로 다른 시드 네 개를 사용했습니다. 홈팀의 공격은 균형, 원정팀 수비는 대인, 양쪽 템포는 보통으로 고정했습니다. 전원 건강한 상태에서 시작해 16가지 전술 조합을 총 ${integer(data.matchups.games)}경기 비교했습니다.</p>
      <p>대진마다 네 경기의 실점 차를 평균한 뒤 대진 간 편차로 95% 구간을 추정했습니다. 한 팀이 여러 대진에 반복되고 수십 가지 조건을 함께 비교합니다. 구단 분류는 능력치의 독립적인 효과를 증명하지 않습니다. 시즌 누적 피로, 선수 교체와 부상에 따라 결과가 달라집니다.</p>
    </details>
  </section>`;
}
function matchupView() {
  const pick = (key) => id('duel-' + key).value;
  const offense = pick('offense'),
    home = Number(pick('home')),
    away = Number(pick('away')),
    defense = pick('defense');
  const cell = data.matchups.cells.find((r) => r.offense === offense && r.home === home && r.away === away);
  const base = cell.rows[0],
    result = cell.rows.find((r) => r.defense === defense);
  const bins = { rim: '골밑', mid: '중거리', three: '3점', ft: '자유투' };
  const scale = Math.max(1, ...Object.keys(bins).map((k) => Math.abs(result[k] - base[k])));
  const [lo, hi] = result.interval;
  const direction =
    lo > 0
      ? '실점이 늘었습니다.'
      : hi < 0
        ? '실점이 줄었습니다.'
        : '구간에 0이 포함돼 실점 차이의 방향을 확정하기 어렵습니다.';
  const bars = Object.entries(bins)
    .map(([k, title], i) => {
      const change = result[k] - base[k];
      const width = (49.5 * Math.abs(change)) / scale;
      return `<div class="duel-zone"><span>${title}</span>
      <div class="duel-line" aria-hidden="true"><i style="width:${width}%;${change < 0 ? 'right:50%' : 'left:50%;background:var(--coral)'}"></i></div>
      <b class="${change < 0 ? 'less' : change > 0 ? 'more' : ''}">${signed(change, 2)}</b>
      <small>시도 ${num(base.attempts[i])} → ${num(result.attempts[i])}</small></div>`;
    })
    .join('');
  put(
    'duel-plot',
    `<div class="block duel-body"><div>
    <div class="kicker">${duelLabels[offense]} 상대 · ${duelLabels[defense]} 수비</div>
    <div class="duel-number ${result.change < 0 ? 'less' : result.change > 0 ? 'more' : ''}">${signed(result.change, 2)}<small>점 / 경기</small></div>
    <span>${integer(cell.pairs)}대진 · 수비별 ${integer(cell.n)}경기</span>
    <p>95% 구간 ${signed(lo, 2)} ~ ${signed(hi, 2)}점<br>${direction}</p>
    </div><div><div class="duel-legend"><span class="less">← 실점 감소</span><span class="more">실점 증가 →</span></div>${bars}</div></div>`
  );
  put(
    'duel-table',
    table(
      '수비별 상대 기록',
      ['수비', '실점', '대인 대비', '95% 구간', '골밑', '중거리', '3점', '자유투', '유도 턴오버', '홈 득실'],
      cell.rows.map((r) => [
        r.defense === defense
          ? `<span class="sky">${duelLabels[r.defense]} · 선택</span>`
          : duelLabels[r.defense],
        num(r.pts, 2),
        r === base ? '기준' : signed(r.change, 2),
        r === base ? '—' : r.interval.map((x) => signed(x, 2)).join(' ~ '),
        ...Object.keys(bins).map((k) => num(r[k], 2)),
        num(r.tov, 2),
        signed(r.margin, 2),
      ])
    ) +
      paragraph(
        '골밑에는 풋백이 포함됩니다. 막대는 구역별 실점 변화, 시도는 대인 수비와 선택한 수비의 상대 슛 횟수입니다. 홈 득실은 홈팀 득점에서 원정팀 득점을 뺀 값입니다.'
      )
  );
  const { before, adjusted, effect, interval } = cell.drop;
  const runs = data.matchups.calibration;
  const rows = [before, adjusted, result];
  put(
    'duel-calibration',
    defense === 'drop'
      ? `<h3>드롭 수비를 조정하니</h3>
     <p>가장 믿을 만한 골밑 수비수의 체력과 상대 다섯 명의 3점 능력을 반영했습니다. 선택한 조건에서 같은 대진·시드의 드롭 수비 실점은 조정 전보다 <strong>${signed(effect, 2)}점</strong> 변했습니다. 변화의 95% 구간은 ${interval.map((x) => signed(x, 2)).join(' ~ ')}점입니다.</p>` +
          table(
            '드롭 수비 조정 전후와 별도 검증',
            ['경기', '대인 대비', '95% 구간', '실점', '골밑', '3점'],
            rows.map((r, i) => [
              ['조정 전', '조정 후', '별도 검증'][i],
              signed(r.change, 2),
              r.interval.map((x) => signed(x, 2)).join(' ~ '),
              num(r.pts, 2),
              num(r.rim, 2),
              num(r.three, 2),
            ])
          ) +
          paragraph(
            `각 행은 ${integer(cell.n)}경기입니다. 처음 두 행은 같은 시드에서 비교했고, 셋째 행은 새 시드로 확인했습니다. 전체 대진 중 드롭을 제외한 세 수비 ${integer(runs.unchanged)}경기는 조정 전후에 점수·시도·성공·턴오버 기록이 모두 같았습니다. 세 실험은 총 ${integer(runs.games + data.matchups.games)}경기입니다.`
          )
      : ''
  );
  const clubs = (side, group) =>
    data.matchups.clubs
      .filter((t) => !group || t[side] === group)
      .map((t) => esc(t.id))
      .sort()
      .join(' · ');
  put(
    'duel-clubs',
    `<p><strong>홈팀</strong>　${clubs('home', home)}</p><p><strong>원정팀</strong>　${clubs('away', away)}</p>`
  );
}
function court() {
  const a = v.discipline.reference,
    b = v.discipline.final;
  const m = v.series.result;
  const lines = {
    score: '집중 수비 대상 득점',
    shots: '대상 야투 시도',
    passes: '대상 어시스트',
    other: '다른 상대 선수 득점',
    allowed: '전체 실점',
    margin: '홈팀 득실 차이',
    won: '홈 승률 (%)',
    stamina: '선발 잔여 체력',
  };
  const fixed = after.all;
  put(
    'court',
    head(
      '11　/　경기와 전술',
      '득점이 비슷해도 과정은 다릅니다',
      '개막 명단으로 독립 경기를 반복하고 같은 지표를 시즌과 플레이오프 기록에서도 확인했습니다.'
    ) +
      `<div class="ribbon">${ribbon([
        ['독립 정규', integer(b.regular.n) + '경기', isGood('reg') + ' / 12개 범위 안'],
        ['독립 플레이오프', integer(b.playoff.n) + '경기', isGood('po') + ' / 12개 범위 안'],
        ['부상·인원 제한', integer(b.stress.n) + '경기', '단기 대체 포함'],
        ['주 표본 PO', integer(fixed.po_n) + '경기', '플레이인 포함'],
      ])}</div>
 <h2>팀 파울과 보너스 자유투</h2>` +
      table(
        '파울 적용 전후',
        ['구간', '기존 반칙', '수정 반칙', '비교값', '자유투 시도', '6반칙 퇴장'],
        [
          ['regular', '정규', 19.9],
          ['playoff', '플레이오프', 22.0],
        ].map(([k, title, ref]) => [
          title,
          num(a[k].fouls, 2),
          '<b class="sky">' + num(b[k].fouls, 2) + '</b>',
          num(ref),
          num(b[k].fta, 2),
          num(b[k].fouled, 3),
        ])
      ) +
      paragraph(
        '기존 반칙은 11단계에서 파울을 조정하기 전의 같은 대진입니다. 일반 반칙, 슈팅 파울과 공격자 반칙을 구분하고 쿼터와 종료 2분의 보너스를 계산합니다. 모든 값은 한 팀의 한 경기 기준입니다.'
      ) +
      `<h2>경기당 지표</h2><div class="filters">
 ${options('game-interval', '비교 구간', { reg: '독립 정규', po: '독립 플레이오프', first: '개막 정규시즌', later: '이후 10년 정규', career_po: '커리어 플레이오프' }, 'reg')}
 <output id="pass-rate" class="hot" aria-live="polite"></output>
 </div><div id="comparison"></div>` +
      paragraph(
        '저장소가 채택한 2025–26 정규시즌과 2026 플레이오프의 비교값과 사전 허용 폭을 사용합니다. 성공률은 %이고 차이는 %p입니다. 개막과 이후 10년, 커리어 플레이오프는 11단계 주 표본을 사용합니다.'
      ) +
      `<h2>시리즈를 이기는 방법</h2>
 <div class="ribbon">${ribbon([
   ['하위 시드 승리', num(fixed.po_upsets, 2) + '회', '15개 시리즈 중'],
   ['7차전', num(fixed.po_game7, 2) + '회', '시즌당'],
   ['파이널 길이', num(fixed.po_finals, 2) + '경기', '평균'],
   ['자동 집중 수비', pct(fixed.po_locks_pct), '팀·경기별 계획'],
 ])}</div>
 <h2>집중 수비를 지시하면</h2>
 <div class="grid">${card('선발 중 공격 등급이 가장 높은 상대', signed(m.score.delta, 2) + '점', '야투 시도 ' + signed(m.shots.delta, 2) + '회, 어시스트 ' + signed(m.passes.delta, 2) + '개입니다.')}${card('다른 상대 선수', signed(m.other.delta, 2) + '점', '실점은 합계 ' + signed(m.allowed.delta, 2) + '점입니다. 상대가 다른 선수에게 기회를 돌립니다.')}</div>
 <div style="margin-top:17px">${table(
   '수동 집중 수비 짝 비교',
   ['항목', '기본', '집중', '변화', '95% 구간'],
   Object.entries(lines).map(([k, title]) => [
     title,
     num(m[k].base, 2),
     num(m[k].lock, 2),
     signed(m[k].delta, 2),
     signed(m[k].lo, 2) + ' ~ ' + signed(m[k].hi, 2),
   ])
 )}</div>` +
      paragraph(
        '같은 대진·시드에서 1,800쌍을 비교했습니다. 첫 경기에서 홈팀이 상대 에이스를 집중 수비한 효과입니다. 차이의 95% 구간은 각 쌍의 차이로 계산했습니다. 승률의 차이는 %p입니다.'
      ) +
      notice(
        '홈 승률의 구간은 0을 포함합니다. 에이스의 득점이 줄어도 반드시 승률이 오른다고 판단할 수 없습니다.'
      ) +
      `<h2>전술별 강점과 대가</h2><div class="filters">${options('tactic-run', '실험', { adjusted: '300경기씩', fresh: '별도 시드 900경기씩' }, 'fresh')}</div><div id="tactical"></div><p class="foot" id="tactic-note"></p><h3>출전 지시는 어떻게 반영됐을까?</h3><div id="rotation-check"></div><p class="foot">순위는 경기 전 홈팀 정규 계약 선수의 OVR 기준입니다. 시간은 실제 경기 기록의 평균입니다. 선수의 성장과 부상 위험은 이 단일 경기 실험으로 추정할 수 없습니다.</p>` +
      matchupPanel()
  );
  on('game-interval', gameData, 'change');
  on('tactic-run', tactical, 'change');
  for (const key of ['offense', 'defense', 'home', 'away']) on('duel-' + key, matchupView, 'change');
  matchupView();
  gameData();
  tactical();
}
function navigate(focus = false) {
  const links = Array.from(document.querySelectorAll('header nav a'));
  const section = links.find((a) => a.hash === location.hash) ?? links[0];
  for (const a of links) {
    id(a.hash.slice(1)).hidden = a !== section;
    if (a === section) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (section.hash === '#career') trend();
  if (focus) id('main').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
overview();
gallery();
rookies();
league();
claims();
court();
document.querySelector('.skip').addEventListener('click', (e) => {
  e.preventDefault();
  id('main').focus({ preventScroll: true });
  id('main').scrollIntoView({ block: 'start' });
});
window.addEventListener('hashchange', () => navigate(true));
window.addEventListener('resize', () => {
  if (!id('career').hidden) trend();
});
navigate();
