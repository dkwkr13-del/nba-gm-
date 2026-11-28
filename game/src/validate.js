// World integrity checks (used after trades, on save/load, and by the test runner).
(function (G) {
  'use strict';
  const CBA = G.CBA;

  function rosterIntegrity(world, tids) {
    const errs = [];
    const seen = new Map();
    for (const tid of (tids || Object.keys(world.teams))) {
      for (const pid of world.teamRoster[tid]) {
        const p = world.players[pid];
        if (!p) { errs.push(`${tid}: 존재하지 않는 선수 ${pid}`); continue; }
        if (p.tid !== tid) errs.push(`${p.name}: 소속(${p.tid}) ≠ 로스터(${tid})`);
        if (seen.has(pid)) errs.push(`${p.name}: 두 구단(${seen.get(pid)}, ${tid}) 로스터에 중복`);
        seen.set(pid, tid);
      }
    }
    return errs;
  }

  function full(world) {
    const errs = [], warns = [];
    errs.push(...rosterIntegrity(world));
    // every active player with a tid is on that roster; FA list consistency
    for (const id in world.players) {
      const p = world.players[id];
      if (p.id !== id) errs.push(`ID 불일치 ${id}`);
      if (p.status === 'active' && p.tid && !world.teamRoster[p.tid].includes(id)) errs.push(`${p.name}: 로스터 누락`);
      if (p.status === 'active' && !p.tid) errs.push(`${p.name}: 활성 상태인데 소속 없음`);
      if (p.status === 'active' && (!p.contract || p.contract.expired)) errs.push(`${p.name}: 유효 계약 없음`);
      if (p.status === 'fa' && p.tid) errs.push(`${p.name}: FA인데 소속 있음`);
      if (p.age < 16 || p.age > 48) errs.push(`${p.name}: 비정상 나이 ${p.age}`);
      if (p.contract && !p.contract.expired && p.contract.salaries && p.contract.salaries.length !== p.contract.end - p.contract.start + 1) errs.push(`${p.name}: 연봉 배열 길이 오류`);
    }
    const fa = new Set();
    for (const id of world.freeAgents) { if (fa.has(id)) errs.push(`FA 목록 중복 ${id}`); fa.add(id); const p = world.players[id]; if (p && p.status !== 'fa' && p.status !== 'retired') warns.push(`FA 목록에 비FA ${p.name}(${p.status})`); }
    // picks: one owner each, never both used and reserved
    for (const k of Object.values(world.picks)) {
      if (k.owner && !world.teams[k.owner]) errs.push(`픽 ${k.id}: 소유 구단 없음`);
      if (k.used && k.reservedBy) errs.push(`픽 ${k.id}: 사용된 픽이 예약됨`);
    }
    // roster limits (regular season)
    if (world.phase === 'regular') for (const tid of Object.keys(world.teams)) {
      const rc = CBA.rosterCounts(world, tid);
      const hs = world.teamRoster[tid].filter(id => world.players[id].hardship).length;
      if (rc.standard - hs > 15) errs.push(`${tid}: 정규 로스터 ${rc.standard}명 > 15 (하드십 ${hs}명 제외)`);
      if (rc.twoWay > 3) errs.push(`${tid}: 투웨이 ${rc.twoWay}명 > 3`);
      if (rc.standard < 12) warns.push(`${tid}: 정규 로스터 ${rc.standard}명 (최소 미달)`);
    }
    // standings consistency with games played
    if (world.standingsCache) {
      let w = 0, l = 0; for (const s of Object.values(world.standingsCache)) { w += s.w; l += s.l; }
      if (w !== l) errs.push(`순위표 승(${w}) ≠ 패(${l})`);
      const played = world.schedule.filter(s => s.played).length;
      if (world.phase === 'regular' && w !== played) errs.push(`순위표 승수 합(${w}) ≠ 진행 경기수(${played})`);
    }
    if (world.validation && world.validation.length) errs.push(`경기 기록 검증 실패 ${world.validation.length}건`);
    return { ok: errs.length === 0, errs, warns };
  }

  G.Validate = { rosterIntegrity, full };
})(globalThis.NBAGM = globalThis.NBAGM || {});
