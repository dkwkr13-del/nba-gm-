// 단장의 육성 기록을 선수 쪽의 시즌 결산 원장과 별도로 대조한다.
// 재계약 전 시장에 풀린 선수도 계약 전 소속과 임기를 따라서 확인한다.
export function growthAudit(store) {
  const credited = new Map();
  let current;
  store.subscribe((s, prev) => {
    const h = s.seasonHistory[0];
    if (!h?.growth || prev.seasonHistory[0]?.growth) return;
    const year = h.seasonStartYear + 1;
    const errors = [];
    const check = (ok, detail) => {
      if (!ok) errors.push(detail);
    };
    const before = new Map(prev.teams.flatMap((t) => t.players.map((p) => [p.id, { team: t.id, p }])));
    const after = new Map(s.teams.flatMap((t) => t.players.map((p) => [p.id, p])));
    for (const p of s.freeAgents) after.set(p.careerId ?? p.id, p);
    const actual = new Map(h.growth.map((v) => [v.id, v]));
    check(h.growth.length === actual.size, '성장 선수 중복');
    const totalByClub = new Map(s.teams.map((t) => [t.id, 0]));
    const leaps = { breakout: 0, third: 0, summer: 0 };
    const coverage = { coach: 0, report: 0, unpublished: 0, roster: 0 };
    const articles = s.wire?.cards.filter((c) => c.id.startsWith('leap/') && c.date === s.currentDate) ?? [];
    let free = 0,
      signed = 0,
      vacancy = 0,
      checked = 0;
    for (const [id, { p, team }] of before) {
      const one = after.get(id);
      if (!one) continue;
      const e = one.developmentProfile?.history.find(
        (v) => v.event === '시즌 결산' && v.date.startsWith(year + '-')
      );
      if (!e || one.age > 25 || e.to - e.from < 2) continue;
      checked++;
      if (one.careerId) free++;
      const gm = prev.jobs.posts[team].gm;
      const row = actual.get(id);
      check(
        row &&
          row.name === p.name &&
          row.gm === gm &&
          row.club === team &&
          row.age === one.age &&
          row.before === p.ovr &&
          e.from === row.before &&
          row.after === e.to &&
          e.date === s.currentDate,
        '성장 원장 ' + id
      );
      const leap = e.leap;
      check(JSON.stringify(leap) === JSON.stringify(row?.leap), '성장 이정표 불일치 ' + id);
      if (leap) {
        if (leap.kind === 'third') leaps.third++;
        else if (leap.kind === 'breakout') leaps.breakout++;
        else check(false, '확인할 수 없는 성장 기록 ' + id);
        const matches = articles.filter((c) => c.subject === id);
        const own = team === s.userTeamId;
        if (own || row?.after >= 76) {
          const c = matches[0];
          check(
            matches.length === 1 &&
              c.person === p.name &&
              c.teams.length === 1 &&
              c.teams[0] === team &&
              c.topic === 'prospect' &&
              c.kind === (own ? 'internal' : 'report') &&
              (own ? c.scope === team : !c.scope) &&
              !/잠재력|성실|OVR|히든|아킬레스|피로/.test(c.body + ' ' + c.basis),
            '성장 보도 범위 ' + id
          );
          if (own) {
            coverage.coach++;
            if (s.teams.find((t) => t.id === team).players.some((v) => v.id === id)) coverage.roster++;
          } else coverage.report++;
        } else {
          check(!matches.length, '미공개 육성 기록 노출 ' + id);
          coverage.unpublished++;
        }
        const stats = prev.playerStats[id];
        const entry = p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear;
        check(
          entry &&
            entry < year &&
            (leap.kind !== 'third' || year - entry === 2) &&
            leap.played === (stats?.gp ?? 0) &&
            leap.minutes === (stats?.min ?? 0) &&
            leap.games === (p.gLeagueStats?.gp ?? 0) &&
            leap.played + leap.games > 0,
          '도약 직전 출전 기록 ' + id
        );
        if (leap.summer) {
          const saved = p.developmentProfile?.summer;
          check(
            saved &&
              saved.year === year - 1 &&
              saved.games >= 1 &&
              saved.games <= 5 &&
              saved.points >= 0 &&
              JSON.stringify(saved) === JSON.stringify(leap.summer),
            '직전 서머리그 ' + id
          );
          leaps.summer++;
        }
      }
      if (!gm) {
        vacancy++;
        continue;
      }
      signed++;
      totalByClub.set(team, totalByClub.get(team) + 1);
      const who = prev.jobs.people[gm],
        i = who.terms.length - 1;
      check(who.terms[i].club === team && !who.terms[i].end, '성장 시점 단장 ' + id);
      const key = gm + '#' + i;
      credited.set(key, (credited.get(key) ?? 0) + 1);
    }
    check(checked === actual.size, '성장 명단 누락·과다 ' + checked + '/' + actual.size);
    check(articles.length === coverage.coach + coverage.report, '육성 기사 수와 원장 불일치');
    const byClub = [...totalByClub.entries()].map(([club, n]) => {
      const id = prev.jobs.posts[club].gm;
      const delta = id ? s.jobs.people[id].reputation - prev.jobs.people[id].reputation : 0;
      check(delta >= 0 && delta <= Math.min(2, n), '육성 평판 ' + club);
      return [n, delta];
    });
    current = { year, errors, report: { checked, free, signed, vacancy, byClub, leaps, coverage } };
  });
  return (s, year, check) => {
    if (!current || current.year !== year) throw Error('성장 결산 누락 ' + year);
    for (const issue of current.errors) check(false, issue);
    const grades = [];
    for (const gm of Object.values(s.jobs.people)) {
      if (gm.club && gm.role === 'gm') grades.push(gm.reputation);
      for (const [i, t] of gm.terms.entries()) {
        check(
          t.developed === (credited.get(gm.id + '#' + i) ?? 0),
          '재임별 육성 기여 ' + gm.id + ' ' + t.start
        );
      }
    }
    return { ...current.report, grades };
  };
}
