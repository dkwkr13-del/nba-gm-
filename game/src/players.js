// Player model: skill vector, hidden traits, OVR summary (observation only), archetypes, generation.
(function (G) {
  'use strict';
  const { clamp, round, avg } = G.util;

  const ATTRS = ['close', 'layup', 'dunk', 'sdunk', 'hook', 'postc', 'mid', 'three', 'ft', 'pass', 'handle', 'spdball', 'offball', 'perim', 'lat', 'diq', 'intd', 'blk', 'stl', 'spd', 'acc', 'vert', 'str', 'sta', 'hus', 'biq', 'siq', 'clutch', 'oreb', 'dreb'];
  const ATTR_KO = { close: '근거리 슛', layup: '드라이브 레이업', dunk: '드라이브 덩크', sdunk: '스탠딩 덩크', hook: '포스트 훅', postc: '포스트 컨트롤', mid: '미드레인지', three: '3점슛', ft: '자유투', pass: '패스 정확도', handle: '볼 핸들링', spdball: '볼 소유 스피드', offball: '오프볼 무브', perim: '외곽 수비', lat: '수비 풋워크', diq: '수비 IQ', intd: '인사이드 수비', blk: '블록', stl: '스틸', spd: '스피드', acc: '가속', vert: '점프', str: '근력', sta: '지구력', hus: '허슬', biq: '농구 IQ', siq: '슛 선택', clutch: '클러치', oreb: '공격 리바운드', dreb: '수비 리바운드' };
  const GROUPS = {
    '피니시': ['close', 'layup', 'dunk', 'sdunk', 'hook', 'postc'], '슈팅': ['mid', 'three', 'ft'], '플레이메이킹': ['pass', 'handle', 'spdball', 'offball'],
    '수비': ['perim', 'lat', 'diq', 'intd', 'blk', 'stl'], '리바운드': ['oreb', 'dreb'], '신체': ['spd', 'acc', 'vert', 'str', 'sta', 'hus'], '멘탈·IQ': ['biq', 'siq', 'clutch'],
  };
  const ATHLETIC = new Set(['spd', 'acc', 'vert', 'sta', 'lat', 'dunk']);

  function fromSourceRatings(r, pos, ht) {
    const a = {};
    [a.close, a.layup, a.dunk, a.sdunk, a.hook, a.postc] = r.FIN;
    [a.mid, a.three, a.ft] = r.SHT;
    a.pass = r.PLY[0]; a.handle = r.PLY[1]; a.spdball = r.PLY[2]; a.offball = r.PLY[3] != null ? r.PLY[3] : Math.round((r.PLY[0] + r.PLY[2]) / 2);
    [a.perim, a.lat, a.diq, a.intd, a.blk, a.stl] = r.DEF;
    [a.spd, a.acc, a.vert, a.str, a.sta, a.hus] = r.ATH;
    [a.biq, a.siq, a.clutch] = r.IQ;
    const big = /C|PF/.test(pos) ? 1 : 0;
    const htF = ht ? (ht - 195) / 2 : (big ? 6 : 0);
    a.oreb = clamp(Math.round(0.35 * a.vert + 0.3 * a.str + 0.2 * a.hus + htF + big * 6 - 8), 20, 95);
    a.dreb = clamp(Math.round(0.3 * a.vert + 0.25 * a.str + 0.2 * a.diq + 0.1 * a.hus + htF * 1.2 + big * 8), 25, 97);
    for (const k of ATTRS) a[k] = clamp(Math.round(a[k] || 40), 1, 99);
    return a;
  }

  // Composite sub-scores used by the match engine and the OVR summary.
  function composites(a) {
    const inside = 0.35 * a.layup + 0.25 * a.close + 0.2 * a.dunk + 0.2 * Math.max(a.postc, a.hook) * 0.9;
    const shoot = 0.55 * a.three + 0.3 * a.mid + 0.15 * a.ft;
    const play = 0.45 * a.pass + 0.35 * a.handle + 0.2 * a.spdball;
    const perD = 0.35 * a.perim + 0.3 * a.lat + 0.2 * a.diq + 0.15 * a.stl;
    const intD = 0.4 * a.intd + 0.35 * a.blk + 0.25 * a.diq;
    const reb = 0.5 * a.dreb + 0.5 * a.oreb;
    const ath = (a.spd + a.acc + a.vert + a.str + a.sta) / 5;
    const iq = 0.5 * a.biq + 0.35 * a.siq + 0.15 * a.clutch;
    return { inside, shoot, play, perD, intD, reb, ath, iq };
  }
  // OVR: observation summary only. Linear map fitted to the source file's reference ratings (tools: tests/calibrate).
  const OVR_A = 1.123, OVR_B = 1.19; // fit on 24 reference players, MAE 1.6
  function ovrRaw(a) {
    const c = composites(a);
    const offs = [c.inside, c.shoot, c.play].sort((x, y) => y - x);
    const def = Math.max(c.perD, c.intD) * 0.7 + Math.min(c.perD, c.intD) * 0.3;
    return 0.24 * offs[0] + 0.13 * offs[1] + 0.08 * offs[2] + 0.17 * def + 0.08 * c.reb + 0.1 * c.ath + 0.2 * c.iq;
  }
  function ovrOf(a) { return clamp(Math.round(OVR_A * ovrRaw(a) + OVR_B), 25, 99); }

  // Archetype is derived from actual skill profile (changes with career).
  function archetype(a, pos) {
    if (!a) return '—';
    const c = composites(a);
    const big = /C/.test(pos) || (a.intd + a.blk) / 2 > 65;
    const tags = [];
    if (c.play > 78 && c.shoot > 75) tags.push('공격형 플레이메이커');
    else if (c.play > 76) tags.push('플로어 제너럴');
    if (c.shoot > 80 && c.play < 70) tags.push('슈팅 스페셜리스트');
    if (c.inside > 80 && a.acc > 78) tags.push('슬래셔');
    if (c.shoot > 72 && c.perD > 72) tags.push('3&D 윙');
    if (big && c.intD > 76) tags.push('림 프로텍터');
    if (big && a.three > 70) tags.push('스트레치 빅');
    if (big && Math.max(a.postc, a.hook) > 75) tags.push('포스트 스코어러');
    if (c.reb > 80) tags.push('리바운더');
    if (c.perD > 80 && !big) tags.push('윙 스토퍼');
    if (!tags.length) tags.push(big ? '롤 빅' : c.shoot > c.inside ? '스윙맨' : '에너지 가드');
    return tags.slice(0, 2).join(' · ');
  }

  // Template offsets per role used to generate attributes for players without source ratings.
  const TEMPLATES = {
    PG: { close: -6, layup: 4, dunk: -10, sdunk: -30, hook: -25, postc: -22, mid: 3, three: 4, ft: 6, pass: 12, handle: 13, spdball: 10, offball: 0, perim: 2, lat: 4, diq: 0, intd: -24, blk: -26, stl: 4, spd: 8, acc: 8, vert: -2, str: -12, sta: 4, hus: 0, biq: 4, siq: 2, clutch: 2, oreb: -20, dreb: -14 },
    SG: { close: -4, layup: 4, dunk: -4, sdunk: -24, hook: -24, postc: -18, mid: 5, three: 7, ft: 6, pass: 2, handle: 5, spdball: 5, offball: 6, perim: 3, lat: 3, diq: -1, intd: -20, blk: -22, stl: 2, spd: 6, acc: 6, vert: 2, str: -8, sta: 3, hus: 0, biq: 0, siq: 1, clutch: 2, oreb: -16, dreb: -12 },
    SF: { close: 0, layup: 3, dunk: 2, sdunk: -12, hook: -14, postc: -8, mid: 2, three: 3, ft: 1, pass: -3, handle: -2, spdball: 0, offball: 5, perim: 4, lat: 2, diq: 1, intd: -8, blk: -10, stl: 1, spd: 2, acc: 2, vert: 3, str: 0, sta: 2, hus: 2, biq: 0, siq: 0, clutch: 0, oreb: -6, dreb: -2 },
    PF: { close: 4, layup: 0, dunk: 4, sdunk: 4, hook: -2, postc: 2, mid: -2, three: -3, ft: -4, pass: -6, handle: -9, spdball: -8, offball: 2, perim: -2, lat: -4, diq: 2, intd: 5, blk: 2, stl: -4, spd: -3, acc: -3, vert: 2, str: 7, sta: 0, hus: 3, biq: 0, siq: 0, clutch: -2, oreb: 6, dreb: 8 },
    C: { close: 8, layup: -6, dunk: 4, sdunk: 12, hook: 6, postc: 6, mid: -8, three: -18, ft: -10, pass: -8, handle: -18, spdball: -18, offball: -2, perim: -10, lat: -10, diq: 3, intd: 12, blk: 12, stl: -8, spd: -10, acc: -10, vert: 2, str: 12, sta: -2, hus: 2, biq: 0, siq: 1, clutch: -4, oreb: 14, dreb: 16 },
  };
  function primaryPos(pos) { return (pos || 'SF').split('/')[0]; }

  // Archetype profiles (group offsets on top of the position template). Strengths and weaknesses are kept
  // so a high target OVR comes from elite specialties, not from inflating every skill.
  const GKEYS = { shoot: ['mid', 'three', 'ft'], inside: ['close', 'layup', 'dunk', 'sdunk'], post: ['hook', 'postc'], play: ['pass', 'handle', 'spdball'], off: ['offball'],
    perD: ['perim', 'lat', 'stl'], intD: ['intd', 'blk'], diq: ['diq'], reb: ['oreb', 'dreb'], ath: ['spd', 'acc', 'vert'], str: ['str'], motor: ['sta', 'hus'], iq: ['biq', 'siq', 'clutch'] };
  const ARCH = {
    PG: { 'floor-general': { play: 12, iq: 7, shoot: 3, perD: -5, inside: -3 }, 'scoring-guard': { shoot: 9, inside: 7, play: 3, perD: -11, intD: -4, iq: 3 }, '3d-guard': { shoot: 7, perD: 9, play: -7, inside: -6 }, 'slasher-guard': { inside: 10, ath: 8, shoot: -9, play: 2 } },
    SG: { 'shot-creator': { shoot: 10, inside: 5, play: 2, perD: -10, iq: 3 }, '3d-wing': { shoot: 8, perD: 9, play: -8, inside: -5 }, 'slasher': { inside: 10, ath: 8, shoot: -8 }, 'combo-guard': { play: 8, shoot: 4, perD: -6 } },
    SF: { '3d-wing': { shoot: 8, perD: 9, play: -6, inside: -4 }, 'shot-creator': { shoot: 9, inside: 6, perD: -8, play: 2 }, 'point-forward': { play: 10, iq: 6, shoot: -3, ath: 2 }, 'athletic-wing': { ath: 9, inside: 8, perD: 4, shoot: -9 } },
    PF: { 'stretch-four': { shoot: 10, intD: -5, reb: -4, inside: -3 }, 'power-forward': { inside: 8, reb: 7, str: 8, shoot: -10 }, 'defensive-forward': { perD: 7, intD: 7, shoot: -6, play: -4 }, 'point-forward': { play: 9, iq: 5, shoot: -2, reb: -2 } },
    C: { 'rim-protector': { intD: 12, reb: 9, shoot: -14, play: -6, post: -4 }, 'stretch-big': { shoot: 13, intD: -6, reb: -5, post: -2 }, 'post-scorer': { post: 12, inside: 6, str: 6, shoot: -8, perD: -6 }, 'playmaking-big': { play: 12, iq: 8, post: 4, ath: -4, intD: -3 } },
  };
  const ARCH_KO = { 'floor-general': '플로어 제너럴', 'scoring-guard': '득점형 가드', '3d-guard': '3&D 가드', 'slasher-guard': '돌파형 가드', 'shot-creator': '샷 크리에이터', '3d-wing': '3&D 윙', slasher: '슬래셔', 'combo-guard': '콤보 가드', 'point-forward': '포인트 포워드', 'athletic-wing': '운동능력 윙', 'stretch-four': '스트레치 4', 'power-forward': '파워 포워드', 'defensive-forward': '수비형 포워드', 'rim-protector': '림 프로텍터', 'stretch-big': '스트레치 빅', 'post-scorer': '포스트 스코어러', 'playmaking-big': '플레이메이킹 빅' };
  function pickArchetype(rng, pos) { const list = Object.keys(ARCH[primaryPos(pos)] || ARCH.SF); return rng.pick(list); }

  const GEN_CAL = { shoot: -2.2, inside: -1.6, intD: 3.4, reb: -2.2, play: 1.2, perD: -0.8 };
  function genAttrs(rng, pos, targetOvr, flavor = 0, archKey = null) {
    const pp = primaryPos(pos);
    const t = TEMPLATES[pp] || TEMPLATES.SF;
    const arch = (ARCH[pp] || ARCH.SF)[archKey] || (ARCH[pp] || ARCH.SF)[archKey = pickArchetype(rng, pos)];
    const off = {};
    // GEN_CAL: offsets that make generated profiles match real-stat profiles at equal OVR (measured: shoot +1.7, inside +1.2, intD −2.6, reb +1.8 before calibration)
    for (const [g, keys] of Object.entries(GKEYS)) { const v = (arch[g] || 0) + (GEN_CAL[g] || 0) + rng.normal(0, 2.5) + (g === 'ath' ? flavor : 0); for (const k of keys) off[k] = v; }
    const noise = {}; for (const k of ATTRS) noise[k] = t[k] + (off[k] || 0) + rng.normal(0, 3);
    // Strengths stretch more than weaknesses as the target rises (stars are elite at their thing, not at everything).
    const shape = (base, k) => { const n = noise[k]; const stretch = n > 0 ? 1 + Math.max(0, base - 65) / 60 : 1 - Math.max(0, base - 65) / 120; return base + n * stretch; };
    let lo = 20, hi = 95, a = null;
    for (let it = 0; it < 20; it++) {
      const base = (lo + hi) / 2;
      a = {}; for (const k of ATTRS) a[k] = clamp(Math.round(shape(base, k)), 5, 99);
      if (ovrOf(a) < targetOvr) lo = base; else hi = base;
    }
    a._arch = archKey;
    return a;
  }

  const FIRST = ['James', 'Marcus', 'Jalen', 'Tyler', 'Andre', 'Darius', 'Kevin', 'Isaiah', 'Malik', 'Jordan', 'Cameron', 'Elijah', 'Trey', 'Devin', 'Caleb', 'Josh', 'Bryce', 'Xavier', 'Miles', 'Terrence', 'Noah', 'Aaron', 'Chris', 'Damon', 'Jaylen', 'Keon', 'Omari', 'Reggie', 'Tre', 'Zion', 'Amari', 'Desmond', 'Ethan', 'Grant', 'Hunter', 'Ivan', 'Jabari', 'Kobe', 'Luka', 'Mateo', 'Nikola', 'Oscar', 'Pierre', 'Rui', 'Santiago', 'Theo', 'Victor', 'Yuki', 'Bogdan', 'Dario', 'Moussa', 'Kai', 'Emeka', 'Liam', 'Joel', 'Paolo', 'Alperen', 'Franz', 'Lauri', 'Dennis', 'Tomas', 'Ousmane', 'Bilal', 'Kyshawn', 'DeAndre', 'Cade', 'Jarace', 'Ronan', 'Dylan', 'Asa'];
  const LAST = ['Johnson', 'Williams', 'Brown', 'Davis', 'Miller', 'Wilson', 'Moore', 'Taylor', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Robinson', 'Clark', 'Lewis', 'Walker', 'Hall', 'Allen', 'Young', 'King', 'Wright', 'Scott', 'Green', 'Baker', 'Adams', 'Nelson', 'Carter', 'Mitchell', 'Perez', 'Roberts', 'Turner', 'Phillips', 'Campbell', 'Parker', 'Evans', 'Edwards', 'Collins', 'Stewart', 'Morris', 'Reed', 'Cook', 'Bell', 'Murphy', 'Rivera', 'Cooper', 'Richardson', 'Cox', 'Howard', 'Ward', 'Brooks', 'Watson', 'Sanders', 'Price', 'Bennett', 'Wood', 'Barnes', 'Ross', 'Henderson', 'Coleman', 'Jenkins', 'Perry', 'Powell', 'Long', 'Patterson', 'Hughes', 'Flores', 'Washington', 'Butler', 'Simmons', 'Foster', 'Bryant', 'Alexander', 'Russell', 'Griffin', 'Hayes', 'Myers', 'Ford', 'Hamilton', 'Graham', 'Sullivan', 'Wallace', 'Okafor', 'Diallo', 'Petrovic', 'Bertans', 'Nakamura', 'Fernandez', 'Kovac', 'Dubois', 'Schroeder', 'Lindqvist', 'Mensah', 'Okoro', 'Traore', 'Silva', 'Jovic', 'Hachimura', 'Mbaye'];
  const COUNTRIES = ['미국', '미국', '미국', '미국', '미국', '미국', '캐나다', '프랑스', '세르비아', '호주', '스페인', '독일', '나이지리아', '라트비아', '일본', '브라질', '튀르키예', '슬로베니아', '핀란드', '그리스', '세네갈', '리투아니아'];
  function genName(rng) { return `${rng.pick(FIRST)} ${rng.pick(LAST)}`; }

  const BODY = ['kneeL', 'kneeR', 'ankle', 'achilles', 'hamstring', 'back', 'foot', 'shoulder'];
  function genHidden(rng, age, opts = {}) {
    const durability = {}; for (const b of BODY) durability[b] = clamp(Math.round(rng.normal(80, 10)), 35, 99);
    return {
      potential: opts.potential != null ? opts.potential : null, // peak OVR target (hidden)
      learn: clamp(rng.normal(1, 0.25), 0.4, 1.7),                 // learning-speed multiplier
      injuryProne: clamp(rng.normal(1, 0.25), 0.5, 2.0),
      agingAthletic: clamp(Math.round(rng.normal(28, 1.8)), 25, 34), // athletic decline onset age
      agingSkill: clamp(Math.round(rng.normal(29.8, 1.6)), 27, 36),
      bloom: rng.pick(['early', 'standard', 'standard', 'standard', 'late']),
      durability, load: 0,
    };
  }
  // v0.44: visible injury durability (1–99) — how well a player holds up: the injury-proneness multiplier (60%), average
  // body-part durability (40%, worn down by past major injuries), minus age wear after 30. Higher = fewer/shorter injuries.
  function durabilityRating(p) {
    const h = p.hidden; if (!h) return null;
    const prone = clamp(100 - ((h.injuryProne || 1) - 0.5) * 66, 1, 99);
    const parts = Object.values(h.durability || {}); const body = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 80;
    const weakest = parts.length ? Math.min(...parts) : 80;
    return clamp(Math.round(prone * 0.6 + body * 0.3 + weakest * 0.1 - Math.max(0, (p.age || 25) - 30) * 1.5), 1, 99);
  }
  function durabilityLabel(v) { return v == null ? '—' : v >= 80 ? '철인' : v >= 68 ? '튼튼함' : v >= 55 ? '보통' : v >= 40 ? '잔부상 우려' : '부상 잦음'; }
  function genPersonality(rng) {
    const t = () => clamp(Math.round(rng.normal(55, 18)), 5, 99);
    return { work: t(), ego: t(), loyalty: t(), winning: t(), money: t(), leadership: t(), coachable: t(), family: t() };
  }

  function bodyFor(rng, pos) {
    const p = primaryPos(pos);
    const base = { PG: 188, SG: 195, SF: 201, PF: 205, C: 211 }[p] || 200;
    const ht = Math.round(rng.normal(base, 3));
    const wt = Math.round(ht * 0.48 + rng.normal(0, 5));
    return { ht, wt, ws: Math.round(ht + rng.normal(7, 4)) };
  }

  function tendencies(a) {
    const c = composites(a);
    const t3 = clamp(a.three - 40, 1, 60) * (a.siq / 70), tm = clamp(a.mid - 45, 1, 50) * 0.6, ti = clamp(c.inside - 35, 5, 70) * 1.1, tp = clamp(Math.max(a.postc, a.hook) - 55, 0, 40) * 0.7;
    const s = t3 + tm + ti + tp;
    return { three: t3 / s, mid: tm / s, rim: ti / s, post: tp / s, usage: clamp(0.5 + (Math.max(c.inside, c.shoot) * 0.6 + a.handle * 0.2 + 0.2 * c.play - 60) / 52 + (a.siq - 65) / 400, 0.2, 1.45), passer: c.play / 70 };
  }

  // ---- Tendencies on the real-stat scale (shares of FGA, USG%, AST%, ...). Derived from attributes when no record exists.
  // Ratio real/derived league means (computed from 460 real-stat players; recomputed per world in calibrateTend).
  const DEFAULT_TEND_CAL = { three: 1.395, rim: 0.736, short: 1.03, mid: 0.82, usg: 1.392, ast: 1.169, tov: 1.023, ftr: 1.898, dunk: 1.406, orb: 0.988, drb: 1.198, stl: 1.134, blk: 0.949 };
  function tendFromAttrs(a, pos, cal) {
    const raw = rawTendFromAttrs(a, pos);
    const c = cal || DEFAULT_TEND_CAL;
    for (const k of Object.keys(c)) raw[k] = raw[k] * c[k];
    const s = raw.three + raw.rim + raw.short + raw.mid; for (const k of ['three', 'rim', 'short', 'mid']) raw[k] = +(raw[k] / s).toFixed(3);
    for (const k of ['usg', 'ast', 'tov', 'ftr', 'dunk', 'orb', 'drb', 'stl', 'blk']) raw[k] = +raw[k].toFixed(3);
    return raw;
  }
  function calibrateTend(players) {
    const ps = players.filter(p => p.tend && !p.tend.derived && p.attrs);
    if (ps.length < 50) return { ...DEFAULT_TEND_CAL };
    const out = {};
    for (const k of Object.keys(DEFAULT_TEND_CAL)) { const r = ps.reduce((a, p) => a + p.tend[k], 0) / ps.length; const d = ps.reduce((a, p) => a + rawTendFromAttrs(p.attrs, p.pos)[k], 0) / ps.length; out[k] = +(r / Math.max(1e-6, d)).toFixed(3); }
    return out;
  }
  function rawTendFromAttrs(a, pos) {
    const t = tendencies(a);
    const big = /C/.test(pos) || pos === 'PF';
    return {
      three: +(t.three).toFixed(3), rim: +(t.rim * 0.72).toFixed(3), short: +(t.rim * 0.28 + t.post).toFixed(3), mid: +(t.mid).toFixed(3),
      usg: +(20 * Math.pow(t.usage / 0.8, 1 / 1.05)).toFixed(2), ast: +clamp((a.pass - 40) * 0.6, 3, 45).toFixed(2), tov: +clamp(12 + (62 - a.handle) * 0.06, 7, 20).toFixed(2),
      ftr: +clamp(0.16 + (a.layup + a.dunk - 140) / 500 + (big ? 0.05 : 0), 0.08, 0.6).toFixed(3), dunk: +clamp((a.dunk - 45) / 300 + (big ? 0.04 : 0), 0, 0.45).toFixed(3),
      orb: +clamp((a.oreb - 20) * 0.17, 0.5, 16).toFixed(2), drb: +clamp((a.dreb - 25) * 0.4, 5, 32).toFixed(2), stl: +clamp(a.stl * 0.025, 0.5, 3.2).toFixed(2),
      blk: +clamp((a.blk - 20) * 0.06, 0.1, 9).toFixed(2), pf: 4, astd3: 0.85, derived: true,
    };
  }
  const TEND_KEYS = ['three', 'rim', 'short', 'mid', 'usg', 'ast', 'tov', 'ftr', 'dunk', 'orb', 'drb', 'stl', 'blk'];
  // Season-to-season evolution: (1) carry the change implied by attribute growth/decline, (2) age effects,
  // (3) team role pressure on usage, (4) slow regression toward what the current skills imply. Shares renormalised.
  function evolveTend(p, impliedBefore, ctx = {}) {
    if (!p.tend) return;
    const T = p.tend, now = tendFromAttrs(p.attrs, p.pos, ctx.cal), age = p.age;
    const prev = { three: T.three, usg: T.usg, ast: T.ast, rim: T.rim };
    for (const k of TEND_KEYS) {
      const d = now[k] - impliedBefore[k];
      T[k] = T[k] + d * 0.8 + (now[k] - T[k]) * 0.06;
    }
    if (age >= 30) { T.three += 0.010; T.rim -= 0.008; T.dunk *= 0.88; T.ftr *= 0.97; }
    if (age >= 32) { T.usg -= 0.5; T.orb *= 0.95; }
    if (age <= 24 && ctx.ovrDelta > 1) T.usg += 0.4 * Math.min(3, ctx.ovrDelta);
    if (ctx.rank != null) { const roleUsg = ctx.rank <= 1 ? 27 : ctx.rank <= 3 ? 22 : ctx.rank <= 7 ? 18 : 15; T.usg += (roleUsg - T.usg) * 0.12; }
    T.three = clamp(T.three, 0, 0.92); T.rim = clamp(T.rim, 0.02, 0.85); T.short = clamp(T.short, 0.02, 0.6); T.mid = clamp(T.mid, 0, 0.6);
    const s = T.three + T.rim + T.short + T.mid; for (const k of ['three', 'rim', 'short', 'mid']) T[k] = +(T[k] / s).toFixed(3);
    T.usg = +clamp(T.usg, 8, 38).toFixed(2); T.ast = +clamp(T.ast, 2, 50).toFixed(2); T.tov = +clamp(T.tov, 5, 22).toFixed(2); T.ftr = +clamp(T.ftr, 0.05, 0.8).toFixed(3); T.dunk = +clamp(T.dunk, 0, 0.6).toFixed(3);
    for (const k of ['orb', 'drb', 'stl', 'blk']) T[k] = +clamp(T[k], 0.1, 40).toFixed(2);
    (p.tendHist = p.tendHist || []).push({ season: ctx.season, three: prev.three, usg: prev.usg, ast: prev.ast, rim: prev.rim });
    if (p.tendHist.length > 5) p.tendHist.splice(0, p.tendHist.length - 5); // only recent drift matters (save size)
  }

  // ---- Real-stat ratings (tools/build-ratings.py → G.REAL). Profile from 1st/2nd-tier stat percentiles; level fitted to the impact target.
  function normName(n) { return String(n).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ (jr|sr)\.?$/, '').replace(/ (iii|ii|iv)$/, '').replace(/[^a-z]/g, ''); }
  const REAL_SCALE = { a: 1.24, b: -23.5 }; // maps the stat impact target onto the engine's calibrated OVR scale (league mean ~70, MVP ~98)
  function realRating(name, minMp = 150) {
    const R = G.REAL && G.REAL.players[normName(name)];
    if (!R || R.mp < minMp) return null;
    const target = clamp(Math.round(REAL_SCALE.a * R.target + REAL_SCALE.b), 45, 99);
    const base = {}; for (const k of ATTRS) base[k] = R.attrs[k];
    let lo = -30, hi = 30, a = null;
    for (let it = 0; it < 22; it++) { const s = (lo + hi) / 2; a = {}; for (const k of ATTRS) a[k] = clamp(Math.round(base[k] + s), 1, 99); if (ovrOf(a) < target) lo = s; else hi = s; }
    return { attrs: a, target, basis: { ...R.basis }, mp: R.mp, g: R.g, seasons: R.seasons.slice(), tend: { ...R.tend }, role: { ...R.role } }; // copies: worlds must never share/mutate G.REAL
  }
  G.Players = { durabilityRating, durabilityLabel, tendFromAttrs, rawTendFromAttrs, calibrateTend, DEFAULT_TEND_CAL, evolveTend, TEND_KEYS, normName, realRating, REAL_SCALE, ARCH, ARCH_KO, GKEYS, pickArchetype, ATTRS, ATTR_KO, GROUPS, ATHLETIC, BODY, fromSourceRatings, composites, ovrRaw, ovrOf, archetype, genAttrs, genName, genHidden, genPersonality, bodyFor, tendencies, primaryPos, COUNTRIES, OVR: { A: OVR_A, B: OVR_B } };
})(globalThis.NBAGM = globalThis.NBAGM || {});
