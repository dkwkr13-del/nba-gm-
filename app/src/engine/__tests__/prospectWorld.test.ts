import { describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { advanceScoutingByDate, assignScoutToProspect, createInitialScoutingState } from '../scoutingEngine';
import { generateClass } from '../draftClass';
import type { DraftProspect, ScoutingState } from '../../types/game';

const run = (s: ScoutingState, p: DraftProspect[], day: string) =>
  advanceScoutingByDate(s, p, day, null).scouting!;
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe('독립 유망주 세계', () => {
  it('새 게임에서 2027년 원본 101명과 생성 140명은 각각 한 팀에만 배정된다', async () => {
    for (const generated of [false, true]) {
      await useGameStore.getState().selectTeam('BOS', generated);
      const { scouting: s, upcomingDraftClass: pool } = useGameStore.getState();
      expect(pool).toHaveLength(generated ? 140 : 101);
      expect(s?.world, '캠프에서 이미 다음 두 기수도 소속을 가지고 있어야 한다').toBeDefined();
      const w = s!.world!;
      const ids = Object.values(w.clubs).flatMap((t) => t.roster);
      expect(ids.length).toBeGreaterThan(380);
      expect(new Set(ids).size).toBe(ids.length);
      expect(pool.every((p) => ids.includes(p.id))).toBe(true);
      expect(w.fixtures.every((g) => !g.result)).toBe(true);
      expect(Object.values(w.members).filter((v) => v.year === 2028)).toHaveLength(140);
    }
  });
  it('독립 리그는 관찰과 무관하게 경기를 치르고 합계·일정·플레이오프가 일치한다', async () => {
    await useGameStore.getState().selectTeam('BOS');
    const { scouting: s, upcomingDraftClass: pool } = useGameStore.getState();
    const first = run(s!, pool, '2027-04-11');
    const w = first.world;
    expect(w?.champions.length).toBeGreaterThanOrEqual(6);
    const days = new Set<string>();
    for (const g of w!.fixtures) {
      const result = g.result!;
      expect(result.home).not.toBe(result.away);
      for (const id of [g.home, g.away]) {
        expect(days.has(id + g.date)).toBe(false);
        days.add(id + g.date);
      }
    }
    for (const t of Object.values(w!.clubs)) {
      const all = w!.fixtures.filter((g) => g.home === t.id || g.away === t.id);
      const pts = all.reduce((v, g) => v + (g.home === t.id ? g.result!.home : g.result!.away), 0);
      const minutes = all.reduce((v, g) => v + (t.duration + 5 * g.result!.ot) * 5, 0);
      const stats = t.roster.map((id) => w!.members[id].stats);
      expect(stats.reduce((v, r) => v + r.pts, 0)).toBe(pts);
      expect(stats.reduce((v, r) => v + r.min, 0)).toBe(minutes);
      expect(t.wins + t.losses).toBe(all.filter((g) => g.stage === 'season').length);
      for (const r of stats) expect(r.pts).toBe(2 * r.fgm + r.three + r.ft);
    }
    expect(first.reports[pool[0].id].games?.every((g) => g.opponent)).toBe(true);
  });
  it('월별 진행과 일괄 진행이 같은 세계를 만들고, 저장을 복원해도 판정이 중복되지 않는다', async () => {
    await useGameStore.getState().selectTeam('BOS');
    const { scouting: s, upcomingDraftClass: pool } = useGameStore.getState();
    expect(s!.world).toBeDefined();
    const final = run(s!, pool, '2027-06-21');
    const months = [
      '2026-11-01',
      '2026-12-04',
      '2027-02-23',
      '2027-03-25',
      '2027-04-09',
      '2027-05-06',
      '2027-06-21',
    ];
    const pieces = months.reduce((v, day) => run(json(v), pool, day), s!);
    expect(JSON.stringify(pieces.world) === JSON.stringify(final.world)).toBe(true);
    expect(JSON.stringify(run(pieces, pool, months.at(-1)!).world) === JSON.stringify(final.world)).toBe(
      true
    );
  });
});

import { startWorld, eligibleClass, nextWorldClass, toggleWatch } from '../prospectWorld';
const boot = (year = 2027, from?: string) => {
  const pool = generateClass(year, 'world-path');
  const s = startWorld(createInitialScoutingState(pool, year), pool, undefined, from);
  return { s, pool };
};
const rollover = (s: ScoutingState) => {
  const year = s.draftYear + 1;
  const pool = nextWorldClass(s, year, 'world-path');
  const next = startWorld(createInitialScoutingState(pool, year, s), pool, s);
  return { s: next, pool: pool.map((p) => next.world!.members[p.id].player) };
};
describe('장기 관찰과 참가 자격', () => {
  it('미래 후보에게 파견하고 시즌이 교체돼도 과거 판정과 신체·경기·부상 기록이 남는다', () => {
    const { s, pool } = boot();
    const target = Object.values(s.world!.members).find((a) => a.year === 2028)!;
    const p = target.player;
    const watched = toggleWatch(s, p.id);
    const result = assignScoutToProspect(watched, s.staff[0].id, p, '2026-11-11');
    expect(result.error).toBeUndefined();
    const end = run(result.scouting, pool, '2027-06-22');
    const { s: next, pool: nextPool } = rollover(json(end));
    expect(nextPool).toHaveLength(140);
    expect(nextPool.filter((v) => v.id === p.id)).toHaveLength(1);
    expect(next.world!.members[p.id].player).toMatchObject({ age: p.age + 1, potential: p.potential });
    const season = next.world!.history[p.id].years[0];
    expect(season.visits).toHaveLength(1);
    expect(season.visits).toEqual(end.reports[p.id].visits);
    expect(season.stats).toEqual(end.world!.members[p.id].stats);
    expect(season.injuries).toEqual(end.world!.members[p.id].injuries);
    expect(next.reports[p.id].visits).toBeUndefined();
    expect(next.world!.watch).toEqual([p.id]);
    expect(next.world!.seasons[0].games.length).toBe(end.world!.fixtures.length);
    expect(next.world!.events.some((e) => e.kind === '편입')).toBe(true);
    expect(next.world!.events.some((e) => e.kind === '이적')).toBe(true);
    const loans = Object.values(next.world!.members).filter((v) => v.loanFrom);
    expect(loans.length).toBeGreaterThan(0);
    const returned = rollover(run(next, nextPool, '2028-06-25'));
    expect(loans.every((v) => returned.s.world!.members[v.player.id].club === v.loanFrom)).toBe(true);
  });
  it('4월 선언, 5월 철회, 지명 제외, 재도전과 조기 참가를 시간순으로 반영한다', () => {
    const { s, pool } = boot(2028);
    const before = run(s, pool, '2028-04-07');
    const declared = run(before, pool, '2028-04-08');
    const combined = run(declared, pool, '2028-05-26');
    const full = run(s, pool, '2028-06-25');
    const entries = pool.filter((p) => full.world!.members[p.id].stage === 'withdrawn');
    expect(entries.length).toBeGreaterThan(0);
    const target = entries[0],
      id = target.id;
    expect(before.world!.members[id].stage).toBe('projected');
    expect(declared.world!.members[id].stage).toBe('declared');
    expect(combined.world!.members[id].stage).toBe('declared');
    combined.bigBoardIds = [id];
    combined.workoutsUsed = 1;
    Object.assign(combined.reports[id], {
      workoutStatus: 'scheduled',
      booking: { invited: '2028-05-24', replyOn: '2028-05-26', trainOn: '2028-05-28', focus: 'shooting' },
    });
    const withdrawn = run(combined, pool, '2028-05-27');
    expect(withdrawn.workoutsUsed).toBe(0);
    expect(withdrawn.reports[id].booking).toBeUndefined();
    expect(withdrawn.bigBoardIds).toHaveLength(0);
    expect(eligibleClass(withdrawn, pool)).toEqual(eligibleClass(full, pool));
    expect(eligibleClass(full, pool).some((p) => p.id === id)).toBe(false);
    const next = rollover(withdrawn);
    expect(next.pool.filter((p) => p.id === id)).toHaveLength(1);
    expect(next.s.world!.events.some((e) => e.kind === '조기 참가')).toBe(true);
    const ended = run(next.s, next.pool, '2029-06-25');
    expect(ended.world!.members[id].stage).toBe('confirmed');
    const advance = rollover(ended);
    const earlier = next.s.world!.events.filter((e) => e.kind === '조기 참가').map((e) => e.id);
    for (const p of eligibleClass(ended, next.pool)) {
      expect(advance.s.world!.members[p.id]).toBeUndefined();
      if (earlier.includes(p.id)) expect(advance.pool.some((v) => v.id === p.id)).toBe(false);
    }
    const all = Object.values(advance.s.world!.clubs).flatMap((t) => t.roster);
    expect(new Set(all).size).toBe(all.length);
  });
  it('이전 버전 저장에 지나간 경기와 선언·우승을 소급하지 않고 기존 지명 후보를 지킨다', () => {
    const { s, pool } = boot(2032, '2032-03-20');
    const after = run(s, pool, '2032-06-21');
    expect(eligibleClass(after, pool)).toEqual(pool);
    expect(after.world!.fixtures).toHaveLength(0);
    expect(after.world!.champions).toHaveLength(0);
    expect(after.world!.events).toHaveLength(0);
  });
});
