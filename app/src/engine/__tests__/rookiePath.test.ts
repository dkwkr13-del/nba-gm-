import { describe, expect, it } from 'vitest';
import raw from '../../data/leagueData.json';
import type { LeagueDataFile, Player } from '../../types/game';
import { openingClass, startOpeningClass } from '../draftClass';
import { prospectToPlayer } from '../offseasonEngine';
import { seasonGrowth } from '../playerGrowth';
import { growthDistance } from '../rookiePath';

const league = raw as unknown as LeagueDataFile;
const source = league.draft2027;
const newcomer = (key: string) =>
  prospectToPlayer(startOpeningClass(source, key)[6], 'ATL', 5, 2027, 9_000_000);

describe('새 게임의 2027년 입단 준비도', () => {
  it('원본 후보 명단, 순위, 나이와 잠재력은 그대로 두고 준비도는 처음부터 각 시드에 고정한다', () => {
    const original = structuredClone(source);
    const first = startOpeningClass(source, 'one');
    const second = startOpeningClass(source, 'two');
    expect(startOpeningClass(source, 'one')).toEqual(first);
    expect(source).toEqual(original);
    for (const [i, p] of first.entries()) {
      const { ovr, ratings, ...identity } = openingClass(source, 'one')[i];
      expect(p).toMatchObject(identity);
      if (i >= 30) expect(p).toEqual({ ...identity, ovr, ratings });
      expect(p.ovr).toBeLessThanOrEqual(p.potential);
      expect(p.ratings).not.toBe(source[i].ratings);
    }
    expect(first.slice(0, 30).filter((p, i) => p.ovr !== second[i].ovr).length).toBeGreaterThan(20);
    expect(first.slice(0, 30).map((p) => p.potential)).toEqual(second.slice(0, 30).map((p) => p.potential));
  });
  it('같은 선수의 지명 순번과 영입팀이 달라도 성장 방향을 다시 뽑지 않는다', () => {
    const p = startOpeningClass(source, 'same')[6];
    const a = prospectToPlayer(p, 'ATL', 9, 2027, 8_000_000);
    const b = prospectToPlayer(p, 'BOS', 14, 2027, 3_000_000);
    expect(a.rookieMeta?.debut).toEqual({ age: p.age, ovr: p.ovr });
    expect(a.rookieMeta?.trueCeiling).toBe(p.potential);
    expect(seasonGrowth(a, 2028, { gp: 66, min: 1000 })).toEqual(
      seasonGrowth(b, 2028, { gp: 66, min: 1000 })
    );
    expect(seasonGrowth(a, 2028, { gp: 66, min: 1000 })).toEqual(
      seasonGrowth(JSON.parse(JSON.stringify(a)), 2028, { gp: 66, min: 1000 })
    );
  });
});

describe('천장과 실제 성장 경로의 구분', () => {
  it('입단 시점 기록이 없는 기존 선수는 예전 방식으로 성장한다', () => {
    expect(growthDistance(undefined, 91, 73, 0.7, () => 0.5)).toEqual(18);
  });
  it('같은 재능에서 입단 당시의 준비도와 훈련·출장 기회가 달라지면 성장 속도가 달라진다', () => {
    const regular = () => 0.5;
    const r = (ovr: number, opportunity: number) =>
      growthDistance({ age: 19, ovr }, 91, 75, opportunity, regular);
    expect(r(67, 0.45)).toBeLessThan(r(78, 0.45));
    expect(r(74, 0.45)).toBeLessThan(r(74, 1));
    expect(r(81, 1)).toBeLessThanOrEqual(16);
  });
  it('입단 준비가 크게 늦으면 정체 위험이 커지고, 같은 훈련 기회가 더 도움이 된다', () => {
    const progress = (readiness: number, time: number) =>
      growthDistance({ age: 18, ovr: readiness }, 95, 76, time, () => 0.5);
    const effect = (readiness: number) => progress(readiness, 1) - progress(readiness, 0.45);
    const early = progress(82, 0.45) - progress(78, 0.45);
    const late = progress(78, 0.45) - progress(74, 0.45);
    expect(late).toBeGreaterThan(early + 1);
    expect(effect(74)).toBeGreaterThan(effect(82) + 1);
    expect(progress(82, 1)).toBeLessThanOrEqual(95 - 76);
    expect(progress(82, 1)).toBeGreaterThan(95 - 76 - 1);
  });
  it('선수별 정체와 만개 가능성을 유지하고 실제 성장은 잠재력과 연간 상한 이내다', () => {
    let more = 0,
      stall = 0,
      same = 0;
    for (let i = 0; i < 180; i++) {
      const r = newcomer('curve' + i);
      const p: Player = { ...r, age: 23 };
      const held = p.rookieMeta!.trueCeiling;
      const before = structuredClone(p);
      const a = seasonGrowth(p, 2032, { gp: 70, min: 2170 }).ovr;
      const b = seasonGrowth(p, 2032, { gp: 9, min: 35 }).ovr;
      if (a > b) more++;
      if (a <= p.ovr) stall++;
      if (a === b) same++;
      expect(a).toBeLessThanOrEqual(Math.min(p.ovr + 8, held));
      expect(p).toEqual(before);
    }
    expect(more).toBeGreaterThan(80);
    expect(stall).toBeGreaterThan(1);
    expect(same).toBeGreaterThan(1);
  });
});
