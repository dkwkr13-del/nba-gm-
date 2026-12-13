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

describe('어린 선수의 실전 경험과 성장 시점', () => {
  const sample = newcomer('same-opportunity');
  const active = { gp: 60, min: 60 * 20 };
  const one = (i: number, age = 20) => {
    const p = structuredClone(sample);
    p.age = age;
    p.ovr = 73;
    p.injury = null;
    p.rookieMeta!.debut = { age: 20, ovr: 73 };
    p.rookieMeta!.trueCeiling = 83;
    const d = p.developmentProfile!;
    d.openingOvr = 73;
    d.hidden.peak = 83;
    d.hidden.work = 0.5;
    d.hidden.seed = 'transition-' + i;
    return p;
  };
  it('준비도와 잠재력에 10점 차이가 있는 20세 후보의 실전 성장과 휴식·부상 구간을 분리한다', () => {
    let ready = 0,
      bench = 0,
      rest = 0,
      rehab = 0;
    for (let i = 0; i < 300; i++) {
      const p = one(i);
      const calc = (stats = active) => seasonGrowth(p, 2028, stats).ovr - p.ovr;
      ready += calc();
      bench += calc({ gp: 3, min: 9 });
      const partial = { gp: 36, min: 36 * 20 };
      rest += calc(partial);
      p.availability = { year: 2027, missed: 46, incidents: 1, major: 0, recurrence: 0 };
      rehab += calc(partial);
    }
    expect(ready / 300).toBeGreaterThan(2);
    expect(ready / 300).toBeLessThan(3.5);
    expect(ready / 300).toBeGreaterThan(bench / 300 + 0.8);
    expect(ready).toBeGreaterThan(rest);
    expect(rest / 300).toBeGreaterThan(rehab / 300 + 0.6);
  });
  it('20세의 충분한 G리그 실전은 벤치보다 빠르고, 장기 로테이션 합류에 가까운 성장 기회를 준다', () => {
    const weights = [0, 0, 0, 0];
    for (let i = 0; i < 300; i++) {
      const p = one(i);
      const bench = { gp: 4, min: 4 * 3 };
      weights[0] += seasonGrowth(p, 2028, bench).ovr - p.ovr;
      weights[3] += seasonGrowth(p, 2028, active).ovr - p.ovr;
      for (const [j, gp] of [5, 25].entries()) {
        p.gLeagueStats = { gp, mpg: 30, ppg: 13, rpg: 5, apg: 3, fgPct: 44, nbaAdjPpg: 7.8 };
        weights[j + 1] += seasonGrowth(p, 2028, bench).ovr - p.ovr;
      }
    }
    const [bench, visit, assigned, rotation] = weights.map((n) => n / 300);
    expect(bench).toBeLessThan(visit);
    expect(visit).toBeLessThan(assigned);
    expect(assigned).toBeGreaterThan(2.2);
    expect(assigned).toBeLessThanOrEqual(rotation);
    expect(rotation).toBeGreaterThanOrEqual(2.5);
    expect(rotation - assigned).toBeLessThan(0.5);
  });
  it('결산 직전 훈련으로 이미 8점 오르면 추가 OVR 상승은 없으며 숨은 잠재력도 변하지 않는다', () => {
    for (let i = 0; i < 50; i++) {
      const p = one(i);
      p.ovr = 81;
      expect(seasonGrowth(p, 2028, active).ovr).toBeLessThanOrEqual(81);
      expect(p.rookieMeta!.trueCeiling).toBe(83);
    }
  });
});
