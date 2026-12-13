import { expect, it } from 'vitest';
import { growthAudit } from './check_growth.mjs';

function audit(options = {}, change = () => {}) {
  const { after = 76, own = false } = options;
  const summer = { year: 2028, games: 4, points: 57 };
  const leap = { kind: 'third', played: 33, minutes: 921, games: 6, summer };
  const day = '2029-06-30';
  const person = {
    id: 'player',
    name: '임성우',
    age: 20,
    ovr: 70,
    rookieMeta: { draftYear: 2027 },
    gLeagueStats: { gp: 6 },
    developmentProfile: { summer },
  };
  const teams = [{ id: 'PHI', players: [person] }];
  const jobs = { people: {}, posts: { PHI: { gm: null } } };
  const old = { teams, jobs, playerStats: { player: { gp: 33, min: 921 } }, seasonHistory: [{}] };
  const cards =
    own || after >= 76
      ? [
          {
            id: 'leap/2028/player',
            date: day,
            person: person.name,
            subject: person.id,
            teams: ['PHI'],
            topic: 'prospect',
            kind: own ? 'internal' : 'report',
            scope: own ? 'PHI' : undefined,
            body: '코치 평가',
            basis: '출장',
          },
        ]
      : [];
  const line = { event: '시즌 결산', date: day, from: 70, to: after, leap: structuredClone(leap) };
  const next = {
    ...old,
    currentDate: day,
    userTeamId: own ? 'PHI' : 'BOS',
    freeAgents: [],
    teams: [
      { id: 'PHI', players: [{ ...person, age: 21, ovr: after, developmentProfile: { history: [line] } }] },
    ],
    seasonHistory: [
      {
        seasonStartYear: 2028,
        growth: [
          { id: 'player', club: 'PHI', name: person.name, age: 21, before: 70, after, gm: null, leap },
        ],
      },
    ],
    wire: { cards },
  };
  change(next, old);
  const read = growthAudit({ subscribe: (fn) => fn(next, old) });
  const failed = [];
  const report = read(next, 2029, (ok, reason) => {
    if (!ok) failed.push(reason);
  });
  return { failed, report };
}

it('공석 중의 공개 기사, 내부 보고, 미발행 기록을 구분한다', () => {
  for (const [options, key] of [
    [{}, 'report'],
    [{ own: true, after: 73 }, 'coach'],
    [{ after: 73 }, 'unpublished'],
  ]) {
    const { failed, report } = audit(options);
    expect(failed).toEqual([]);
    expect(report.coverage[key]).toBe(1);
    expect(report.coverage.roster).toBe(Number(!!options.own));
    expect(report.vacancy).toBe(1);
    expect(report.leaps).toEqual({ third: 1, breakout: 0, summer: 1 });
  }
});
it('기사 누락, 중복, 범위, 선수 원장·실제 출전을 재검증한다', () => {
  for (const change of [
    (s) => s.wire.cards.pop(),
    (s) => s.wire.cards.push(s.wire.cards[0]),
    (s) => (s.wire.cards[0].body = 'OVR +5'),
    (s) => (s.wire.cards[0].scope = 'PHI'),
    (s) => (s.wire.cards[0].subject = 'other'),
    (s) => s.seasonHistory[0].growth[0].leap.played++,
    (s, before) => before.playerStats.player.min--,
    (s, before) => before.teams[0].players[0].developmentProfile.summer.year--,
    (s) => (s.teams[0].players[0].developmentProfile.history[0].event += ' · 3년 차 도약'),
  ])
    expect(audit({}, change).failed.length).toBeGreaterThan(0);
});
