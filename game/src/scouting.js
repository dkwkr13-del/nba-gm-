// Information asymmetry: every observer (team) sees a noisy, team-specific estimate of hidden truth.
// Noise is derived from stable hashes so it does not need storage, and shrinks with sample size and scouting quality.
(function (G) {
  'use strict';
  const { clamp, round } = G.util;
  const P = G.Players;

  function samples(world, p) {
    // games observed: career NBA games (last 3 seasons weighted)
    let g = 0;
    for (const s of p.stats) if (s.season >= world.season - 2 && !s.playoffs) g += s.gp;
    if (p.summer && G.Abroad) g += G.Abroad.scoutGames(world, p); // v0.56 summer league
    return g;
  }

  // Standard deviation of an observer's OVR estimate for player p.
  function sigma(world, observerTid, p) {
    const t = world.teams[observerTid];
    const scout = t ? t.staff.scouting : 3;
    const fog = { sharp: 0.7, normal: 1, foggy: 1.35 }[G.util.tuning(world).scout] || 1; // difficulty: scouting fog
    const scoutF = (1.35 - scout * 0.12) * fog * (G.Profile ? G.Profile.sigmaMult(world, observerTid, p.status === 'prospect') : 1); // level 1 → 1.23, level 5 → 0.75 (× fog × GM profile)
    if (p.status === 'prospect') {
      const focus = t && t.scoutFocus && t.scoutFocus[p.id] ? t.scoutFocus[p.id] : 0; // scouting trips/workouts on this player
      return clamp((7.5 - Math.min(4, focus) * 1.1) * scoutF * (G.Scouts && t ? G.Scouts.sigmaMult(world, observerTid, p) : 1), 1.6, 10);
    }
    const g = samples(world, p);
    const own = p.tid === observerTid ? 0.6 : 1;
    const pro = G.Scouts && t ? G.Scouts.proSigmaMult(world, observerTid, p) : 1; // pro scouts cover other clubs' players
    return clamp((1.2 + 6 / Math.sqrt(1 + g / 25)) * scoutF * own * pro, 0.8, 9);
  }

  // Observation epoch changes twice a season, so estimates are refreshed (not frozen) but stable within a period.
  function epoch(world) { return world.season * 2 + (world.phase === 'regular' && world.day > 80 ? 1 : 0) + (['playoffs', 'draft', 'freeagency', 'offseason'].includes(world.phase) ? 1 : 0); }

  function trueOvr(p) { return p.attrs ? P.ovrOf(p.attrs) : (p.peak ? p.peak.ovr : 0); }

  function obsOvr(world, observerTid, p) {
    if (!p.attrs) return trueOvr(p);
    if (G.Value && G.Value.memo && world.players[p.id] === p) return G.Value.memo(`oo|${observerTid}|${p.id}`, () => obsOvrRaw(world, observerTid, p));
    return obsOvrRaw(world, observerTid, p);
  }
  function obsOvrRaw(world, observerTid, p) {
    const s = sigma(world, observerTid, p);
    // Persistent team bias (an organisation's taste) + epoch noise
    const bias = G.hashNormal('bias', observerTid, p.id) * s * 0.55 + G.hashNormal('ep', observerTid, p.id, epoch(world)) * s * 0.45;
    const taste = !G.Scouts || !world.teams[observerTid] ? 0 : p.status === 'prospect' ? G.Scouts.biasOf(world, observerTid, p).ovr : G.Scouts.proBias(world, observerTid, p); // the covering scout's taste (v0.29: pro scouts too)
    return clamp(trueOvr(p) + bias + taste, 25, 99);
  }

  function obsPotential(world, observerTid, p) {
    if (!p.hidden) { const o = trueOvr(p); return { est: o, lo: o, hi: o, sd: 0 }; }
    const tru = Math.max(trueOvr(p), p.hidden.potential || trueOvr(p));
    const age = p.age;
    const s = sigma(world, observerTid, p) * (age <= 22 ? 1.4 : age <= 25 ? 1.0 : 0.5) + (age <= 21 ? 2 : 0);
    const est = tru + G.hashNormal('pot', observerTid, p.id, epoch(world)) * s + (p.status === 'prospect' && G.Scouts && world.teams[observerTid] ? G.Scouts.biasOf(world, observerTid, p).pot : 0);
    return { est: clamp(Math.round(est), 30, 99), lo: clamp(Math.round(est - 1.3 * s), 25, 99), hi: clamp(Math.round(est + 1.3 * s), 25, 99), sd: round(s, 1) };
  }

  // Attribute-level observation (rounded, with confidence band)
  function obsAttrs(world, observerTid, p) {
    if (!p.attrs) return null;
    const s = sigma(world, observerTid, p) * 1.1;
    const out = {};
    for (const k of P.ATTRS) {
      const sk = p.status === 'prospect' && G.Scouts && world.teams[observerTid] ? s * G.Scouts.specFactor(world, observerTid, p, k) : s; // a specialist sees his area sharper
      const v = p.attrs[k] + G.hashNormal('at', observerTid, p.id, k, epoch(world)) * sk;
      out[k] = { v: clamp(Math.round(v), 1, 99), band: Math.round(sk * 1.3) };
    }
    return out;
  }

  function report(world, observerTid, p) {
    const s = sigma(world, observerTid, p);
    const o = obsOvr(world, observerTid, p);
    const conf = s < 2 ? '높음' : s < 4 ? '보통' : s < 6 ? '낮음' : '매우 낮음';
    const gamesSeen = p.status === 'prospect' ? null : samples(world, p);
    const medical = medicalView(world, observerTid, p);
    return { ovr: Math.round(o), lo: Math.round(o - 1.3 * s), hi: Math.round(o + 1.3 * s), sd: round(s, 1), confidence: conf, gamesSeen, potential: obsPotential(world, observerTid, p), medical };
  }

  // Medical view: own team's doctors see durability in ranges; others only see injury history.
  function medicalView(world, observerTid, p) {
    if (!p.hidden) return { known: false, note: '보관된 은퇴 선수', history: p.injuryCount || 0 };
    const t = world.teams[observerTid];
    const med = t ? t.staff.medical : 3;
    const own = p.tid === observerTid;
    if (!own && p.status !== 'prospect') return { known: false, note: '타 구단 선수 — 공개 부상 이력만 확인 가능', history: p.injuries.length };
    if (p.status === 'prospect' && G.Scouts && !(p.combine && p.combine.invited) && !(p.workouts && p.workouts.includes(observerTid))) return { known: false, note: '컴바인 미초청 — 의료 정보 없음(워크아웃 때 검사 가능)', history: p.injuries.length };
    const worst = Object.entries(p.hidden.durability).sort((a, b) => a[1] - b[1])[0];
    const noise = G.hashNormal('med', observerTid, p.id, epoch(world)) * (14 - med * 2.2);
    const est = clamp(Math.round(worst[1] + noise), 20, 99);
    return { known: true, weakest: worst[0], est, risk: est < 55 ? '높음' : est < 70 ? '보통' : '낮음', note: p.status === 'prospect' ? '컴바인 의료검사 기반 추정' : '팀 의료진 평가(불확실성 포함)', history: p.injuries.length };
  }

  // v0.44: injury durability as seen by a club — own medical staff: narrow range (better staff, narrower); other players:
  // a public estimate from availability and injury history (wide range)
  function durabilityView(world, observerTid, p) {
    const v = G.Players.durabilityRating(p); if (v == null) return null;
    const t = world.teams[observerTid], med = t ? t.staff.medical : 3, own = p.tid === observerTid;
    const spread = own ? Math.max(2, 7 - med) : 10;
    const est = clamp(Math.round(v + G.hashNormal('dur', observerTid, p.id, epoch(world)) * spread * 0.6), 1, 99);
    return { v: est, lo: clamp(est - spread, 1, 99), hi: clamp(est + spread, 1, 99), known: own, label: G.Players.durabilityLabel(est) };
  }

  G.Scouting = { sigma, obsOvr, obsPotential, obsAttrs, report, trueOvr, medicalView, durabilityView, epoch };
})(globalThis.NBAGM = globalThis.NBAGM || {});
