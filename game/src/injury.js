// Injury & medical model (game model — fictional medicine, not real medical advice).
(function (G) {
  'use strict';
  const { clamp, news, ledger } = G.util;

  const TYPES = [
    // part, label, days [min,max], severity, weight, athleticLoss
    ['ankle', '발목 염좌', [2, 14], 'minor', 26, 0],
    ['ankle', '고위험 발목 염좌', [15, 45], 'moderate', 6, 0],
    ['hamstring', '햄스트링 긴장', [4, 21], 'minor', 12, 0],
    ['kneeL', '왼쪽 무릎 타박', [2, 10], 'minor', 7, 0], ['kneeR', '오른쪽 무릎 타박', [2, 10], 'minor', 7, 0],
    ['kneeL', '왼쪽 슬개건염', [5, 25], 'moderate', 4, 1], ['kneeR', '오른쪽 슬개건염', [5, 25], 'moderate', 4, 1],
    ['kneeL', '왼쪽 반월상연골 손상', [30, 70], 'moderate', 1.6, 2], ['kneeR', '오른쪽 반월상연골 손상', [30, 70], 'moderate', 1.6, 2],
    ['kneeL', '왼쪽 전방십자인대 파열', [240, 330], 'major', 0.6, 4], ['kneeR', '오른쪽 전방십자인대 파열', [240, 330], 'major', 0.6, 4],
    ['achilles', '아킬레스건 파열', [270, 380], 'major', 0.45, 6],
    ['back', '허리 통증', [3, 20], 'minor', 6, 0], ['foot', '발 염좌', [5, 30], 'minor', 5, 0], ['foot', '족부 피로골절', [45, 100], 'moderate', 0.8, 1],
    ['shoulder', '어깨 염좌', [3, 18], 'minor', 4, 0], ['hamstring', '햄스트링 파열', [30, 70], 'moderate', 0.9, 1],
  ];

  // Per-possession injury hazard for a player on the floor.
  function hazard(world, p, energy) { const k = hazardConst(world, p); return hazardFrom(k, p, energy); }
  // v0.31: the per-game constant part (age, proneness, medical staff) is computed once per game by the match engine;
  // the multiplication order is unchanged, so results are bit-identical.
  function hazardConst(world, p) {
    const age = p.age;
    const ageF = age < 24 ? 0.9 : age < 30 ? 1 : 1 + (age - 30) * 0.08;
    const med = world.teams[p.tid] ? world.teams[p.tid].staff.medical : 3;
    return { pre: 0.00021 * p.hidden.injuryProne * ageF, medF: 1.12 - med * 0.04 };
  }
  function hazardFrom(k, p, energy) {
    const loadF = 1 + Math.max(0, p.hidden.load - 60) / 80;
    const fatigueF = energy < 0.75 ? 1.35 : 1;
    return k.pre * loadF * fatigueF * k.medF;
  }

  function pickType(rng, p) {
    return rng.weighted(TYPES, t => {
      const dur = p.hidden.durability[t[0]] || 80;
      let w = t[4] * (1 + (80 - dur) / 40);
      const prior = p.injuries.filter(x => x.part === t[0]).length + ((p.injuryPrior || {})[t[0]] || 0); // + trimmed history (compaction)
      w *= 1 + prior * 0.35; // recurrence
      if (t[3] === 'major' && p.age >= 30) w *= 1.4;
      return w;
    });
  }

  function injure(world, p, rng, ctx = {}) {
    const t = pickType(rng, p);
    const med = world.teams[p.tid] ? world.teams[p.tid].staff.medical : 3;
    let days = rng.int(t[2][0], t[2][1]);
    // Diagnosis uncertainty: initial estimate shown to GM may differ from real recovery time.
    const estDays = Math.max(1, Math.round(days * clamp(rng.normal(1, 0.25 - med * 0.03), 0.6, 1.5)));
    const inj = { part: t[0], desc: t[1], days, estDays, severity: t[3], since: { season: world.season, day: world.day }, athleticLoss: t[5], gameId: ctx.gid || null };
    p.injury = inj;
    p.hidden.durability[t[0]] = clamp(p.hidden.durability[t[0]] - (t[3] === 'major' ? 14 : t[3] === 'moderate' ? 6 : 1), 20, 99);
    p.injuries.push({ season: world.season, day: world.day, part: t[0], desc: t[1], days, severity: t[3] });
    if (t[5]) for (const k of ['spd', 'acc', 'vert', 'lat']) p.attrs[k] = clamp(p.attrs[k] - rng.int(0, t[5]), 1, 99);
    if (t[3] !== 'minor' || p.tid === world.userTid) {
      const team = world.teams[p.tid];
      news(world, `${team ? team.abbr + ' ' : ''}${p.name} — ${t[1]} (예상 결장 약 ${estDays}일)`, { teams: [p.tid], tag: 'injury', important: t[3] !== 'minor' && p.tid === world.userTid });
      ledger(world, 'injury', { pid: p.id, tid: p.tid, part: t[0], desc: t[1], days, severity: t[3] });
    }
    if (p.tid === world.userTid && t[3] !== 'minor' && world.settings.notify.injuries) world.inbox.push({ id: G.util.nextId(world, 'I'), kind: 'injury', pid: p.id, text: `${p.name}: ${t[1]}, 예상 ${estDays}일 결장`, day: world.day, season: world.season, stop: true });
    return inj;
  }

  // Daily recovery for every player; load decays.
  function dailyRecovery(world, days = 1) {
    for (const id in world.players) {
      const p = world.players[id];
      if (p.status === 'retired') continue;
      p.hidden.load = Math.max(0, p.hidden.load - 6 * days);
      if (p.injury) {
        p.injury.days -= days;
        if (p.injury.estDays) p.injury.estDays = Math.max(0, p.injury.estDays - days);
        if (p.injury.days <= 0) {
          if (p.injury.severity !== 'minor' && p.tid) news(world, `${p.name} 부상 복귀 (${p.injury.desc}) — 복귀 초기 경기 감각 저하 가능`, { teams: [p.tid], tag: 'injury' });
          p.rust = p.injury.severity === 'major' ? 15 : p.injury.severity === 'moderate' ? 6 : 0;
          p.injury = null;
        }
      } else if (p.rust) p.rust = Math.max(0, p.rust - days);
    }
  }

  G.Injury = { hazardConst, hazardFrom, TYPES, hazard, injure, dailyRecovery };
})(globalThis.NBAGM = globalThis.NBAGM || {});
