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

  function genAttrs(rng, pos, targetOvr, flavor = 0) {
    const t = TEMPLATES[primaryPos(pos)] || TEMPLATES.SF;
    // random specialisation: some players lean shooter, some lean slasher/defender
    const tilt = { shoot: rng.normal(0, 5), inside: rng.normal(0, 5), play: rng.normal(0, 4), def: rng.normal(0, 5), ath: rng.normal(0, 4) + flavor };
    const groupTilt = k => (['mid', 'three', 'ft'].includes(k) ? tilt.shoot : ['close', 'layup', 'dunk', 'sdunk', 'hook', 'postc'].includes(k) ? tilt.inside : ['pass', 'handle', 'spdball', 'offball'].includes(k) ? tilt.play : ['perim', 'lat', 'diq', 'intd', 'blk', 'stl'].includes(k) ? tilt.def : ['spd', 'acc', 'vert', 'str', 'sta', 'hus'].includes(k) ? tilt.ath : 0);
    const noise = {}; for (const k of ATTRS) noise[k] = rng.normal(0, 4) + groupTilt(k) + t[k];
    let lo = 20, hi = 95, a = null;
    for (let it = 0; it < 18; it++) {
      const base = (lo + hi) / 2;
      a = {}; for (const k of ATTRS) a[k] = clamp(Math.round(base + noise[k]), 5, 99);
      const o = ovrOf(a);
      if (o < targetOvr) lo = base; else hi = base;
    }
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
      agingAthletic: clamp(Math.round(rng.normal(29, 1.8)), 25, 34), // athletic decline onset age
      agingSkill: clamp(Math.round(rng.normal(30.5, 1.6)), 27, 36),
      bloom: rng.pick(['early', 'standard', 'standard', 'standard', 'late']),
      durability, load: 0,
    };
  }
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

  G.Players = { ATTRS, ATTR_KO, GROUPS, ATHLETIC, BODY, fromSourceRatings, composites, ovrRaw, ovrOf, archetype, genAttrs, genName, genHidden, genPersonality, bodyFor, tendencies, primaryPos, COUNTRIES, OVR: { A: OVR_A, B: OVR_B } };
})(globalThis.NBAGM = globalThis.NBAGM || {});
