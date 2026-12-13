import { deepEqual, ok } from 'node:assert/strict';
import { test } from 'vitest';
import { measureAssignments } from './check_assignments.mjs';

function checkStints(change = () => {}) {
  const a = {
    playerId: '1',
    name: '가',
    kind: 'standard',
    service: 2,
    opened: '2026-11-02',
    closed: '2026-11-08',
    games: 2,
    reason: '이적',
  };
  const b = { ...a, opened: '2026-11-08', closed: '2026-11-13', games: 1, reason: '소집' };
  const c = { ...a, playerId: '2', kind: 'twoWay', service: 3, games: 0, reason: '방출' };
  const p = { id: '1', gLeagueStats: { year: 2026, gp: 3 } };
  const teams = [
    { id: 'BOS', players: [], affiliateLog: { year: 2026, entries: [a, c] } },
    { id: 'WAS', players: [p], affiliateLog: { year: 2026, entries: [b] } },
    { id: 'ORL', players: [] },
  ];
  change({ a, b, c, p, teams });
  const errors = [];
  const rows = measureAssignments(teams, 2026, (valid, note) => {
    if (!valid) errors.push(note);
  });
  return { errors, rows };
}
test('이적일 재파견, 무출전 방출과 투웨이를 분리한다', () => {
  const { errors, rows } = checkStints();
  deepEqual(errors, []);
  deepEqual(rows, [
    ['BOS', '1', 'standard', 2, '2026-11-02', '2026-11-08', 2, '이적'],
    ['BOS', '2', 'twoWay', 3, '2026-11-02', '2026-11-08', 0, '방출'],
    ['WAS', '1', 'standard', 2, '2026-11-08', '2026-11-13', 1, '소집'],
  ]);
  deepEqual(checkStints(({ p }) => (p.gLeagueStats.gp = 5)).errors, []);
});
test('경력, 기간, 중복, 경기 수, 종료되지 않은 파견을 검사한다', () => {
  for (const change of [
    ({ a }) => (a.service = 3),
    ({ a }) => (a.service = undefined),
    ({ a }) => (a.service = -1),
    ({ a }) => (a.service = 0.5),
    ({ teams }) => (teams[0].affiliateLog.year = 2025),
    ({ a }) => (a.closed = '2026-11-01'),
    ({ a }) => (a.opened = '2026-06-29'),
    ({ b }) => (b.opened = '2026-11-07'),
    ({ b }) => (b.closed = '2027-03-30'),
    ({ c }) => delete c.reason,
    ({ a }) => (a.games = 1.5),
    ({ a }) => (a.games = -1),
    ({ a }) => (a.games = 3),
    ({ a, p }) => {
      a.games = 50;
      p.gLeagueStats.gp = 51;
    },
    ({ a }) => delete a.closed,
    ({ p }) => (p.gLeagueAssigned = true),
    ({ p }) => (p.gLeagueStats.year = 2025),
  ])
    ok(checkStints(change).errors.length > 0, change.toString());
});

test('베테랑의 복귀전은 두 동의가 같은 날 있고 한 경기 이하여야 한다', () => {
  const approve = ({ a }) =>
    Object.assign(a, {
      service: 10,
      games: 1,
      reason: '복귀전 완료',
      rehab: { cleared: '2026-10-30', missed: 10, player: a.opened, association: a.opened },
    });
  const valid = checkStints(approve);
  deepEqual(valid.errors, []);
  deepEqual(valid.rows[0].at(-1), ['2026-10-30', 10, '2026-11-02', '2026-11-02']);
  for (const breakIt of [
    (a) => delete a.rehab.association,
    (a) => delete a.rehab.player,
    (a) => (a.rehab.cleared = '2026-11-03'),
    (a) => (a.rehab.missed = 4),
    (a) => (a.games = 2),
    (a) => (a.games = 0),
    (a) => (a.service = 1),
  ]) {
    ok(
      checkStints((o) => {
        approve(o);
        breakIt(o.a);
      }).errors.length > 0
    );
  }
});
