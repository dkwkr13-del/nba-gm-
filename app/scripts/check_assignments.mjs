// 정규시즌 막판에 실제 저장된 장부를 전 구단에 걸쳐 대조한다. 경기 엔진 함수는 호출하지 않는다.
export function measureAssignments(teams, year, check) {
  const log = [];
  const players = new Map();
  const visits = new Map();
  const dates = [year + '-06-30', year + 1 + '-03-29'];
  const reasons = ['소집', '결원', '일정 종료', '이적', '방출', '정규 전환', '복귀전 완료', '치료 복귀'];
  const cleared = new Set();
  const validDate = (value) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  for (const t of teams) {
    for (const p of t.players) {
      players.set(p.id, p);
      check(!p.gLeagueAssigned, '미복귀 ' + t.id + ' ' + p.id);
    }
    if (!t.affiliateLog) continue;
    check(t.affiliateLog.year === year, '산하팀 시즌 ' + t.id);
    for (const e of t.affiliateLog.entries) {
      const { playerId: id, kind, service, opened, closed, games, reason } = e;
      const who = t.id + ' ' + id + ' ' + opened;
      const proof = e.rehab;
      if (proof) {
        const key = id + '-' + proof.cleared;
        check(
          kind === 'standard' &&
            service >= 3 &&
            proof.player === opened &&
            proof.association === opened &&
            validDate(proof.cleared) &&
            proof.cleared <= opened &&
            Date.parse(opened) - Date.parse(proof.cleared) <= 10 * 86400000 &&
            Number.isInteger(proof.missed) &&
            proof.missed >= 10 &&
            games <= 1 &&
            (games === 1) === (reason === '복귀전 완료') &&
            !cleared.has(key),
          '복귀전 동의 ' + who
        );
        cleared.add(key);
      } else check(reason !== '복귀전 완료' && reason !== '치료 복귀', '복귀전 근거 ' + who);
      check(
        kind === 'twoWay' ||
          (kind === 'standard' && Number.isInteger(service) && service >= 0 && (service < 3 || !!proof)),
        '파견 자격 ' + who
      );
      check(
        validDate(opened) &&
          validDate(closed) &&
          dates[0] <= opened &&
          opened < dates[1] &&
          opened <= closed &&
          closed <= dates[1] &&
          reasons.includes(reason),
        '파견 기간 ' + who
      );
      check(Number.isInteger(games) && games >= 0 && games <= 50, '파견 출전 ' + who);
      const row = [t.id, id, kind, service ?? null, opened, closed, games, reason];
      if (proof) row.push([proof.cleared, proof.missed, proof.player, proof.association]);
      log.push(row);
      if (!visits.has(id)) visits.set(id, []);
      visits.get(id).push(e);
    }
  }
  for (const [id, entries] of visits) {
    entries.sort(
      (a, b) => a.opened.localeCompare(b.opened) || String(a.closed).localeCompare(String(b.closed))
    );
    let end = '',
      count = 0;
    for (const e of entries) {
      check(end <= e.opened, '파견 중복 ' + id + ' ' + e.opened);
      end = e.closed;
      count += e.games;
    }
    // 구단 파견 이외에도 산하팀 FA 자격으로 출전한 뒤 NBA 계약을 맺을 수 있다.
    const p = players.get(id);
    const stats = p?.gLeagueStats;
    check(
      count <= 50 && (!p || !count || (stats?.year === year && count <= stats.gp && stats.gp <= 50)),
      '파견 합계 ' + id + ' ' + count + ' / ' + stats?.gp
    );
  }
  return log;
}
