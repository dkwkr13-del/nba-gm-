import { describe, expect, it } from 'vitest';
import leagueDataJson from '../../data/leagueData.json';
import type { FreeAgent, Player, Team } from '../../types/game';
import {
  ARCHETYPE_BY_CODE,
  ARCHETYPE_CATALOG,
  ARCHETYPE_TIER_OVR,
  assignPlayerArchetypes,
} from '../match/archetypeEngine';
import { classifyAgingArchetype } from '../cba/progressionEngine';

const data = leagueDataJson as unknown as { teams: Team[]; freeAgents: FreeAgent[] };
const players: Player[] = data.teams.flatMap((t) => t.players);
const byName = (name: string): Player => {
  const p = players.find((x) => x.name === name);
  if (!p) throw new Error(`missing ${name}`);
  return p;
};

describe('archetypeEngine — 룰_선수시스템 §29·§71·§95·§96 아키타입 재설정 검증', () => {
  it('문서 공개 아키타입 50종(SS 15 · AS 17 · RP 18)이 모두 정의되어 있다', () => {
    const count = (t: string) => ARCHETYPE_CATALOG.filter((a) => a.tier === t).length;
    expect(ARCHETYPE_CATALOG).toHaveLength(50);
    expect(count('SS')).toBe(15);
    expect(count('AS')).toBe(17);
    expect(count('RP')).toBe(18);
    expect(new Set(ARCHETYPE_CATALOG.map((a) => a.code)).size).toBe(50);
    for (const a of ARCHETYPE_CATALOG) {
      expect(a.ranges).toHaveLength(6);
      for (const [lo, hi] of a.ranges) expect(lo).toBeLessThanOrEqual(hi);
    }
  });

  it('모든 선수(팀+FA)에게 Primary 1개 · Secondary 최대 1개가 배정되고 계층 규칙을 따른다', () => {
    const all: (Player | FreeAgent)[] = [...players, ...data.freeAgents];
    for (const p of all) {
      const a = assignPlayerArchetypes(p);
      expect(ARCHETYPE_BY_CODE[a.primary.code]).toBeDefined();
      expect(a.primary.tier).toBe(a.tier);
      if (a.secondary) {
        expect(a.secondary.code).not.toBe(a.primary.code);
        expect(a.secondaryFit).toBeGreaterThanOrEqual(70);
      }
      // 계층: 기준 OVR 미달이면 최대 3 이내 경계 승격만 허용
      if (a.tier === 'SS') expect(p.ovr).toBeGreaterThanOrEqual(ARCHETYPE_TIER_OVR.SS - 3);
      if (a.tier === 'AS') expect(p.ovr).toBeGreaterThanOrEqual(ARCHETYPE_TIER_OVR.AS - 3);
      if (p.ovr >= ARCHETYPE_TIER_OVR.SS) expect(a.tier).toBe('SS');
    }
  });

  it('리그 분포가 문서 계층 비율과 다양성을 만족한다', () => {
    const tiers: Record<string, number> = { SS: 0, AS: 0, RP: 0 };
    const codes: Record<string, number> = {};
    for (const p of players) {
      const a = assignPlayerArchetypes(p);
      tiers[a.tier] += 1;
      codes[a.primary.code] = (codes[a.primary.code] ?? 0) + 1;
    }
    const n = players.length;
    // SS: 리그 최정상 극소수 / AS: 상위 5~10% (+경계 승격) / RP: 나머지
    expect(tiers.SS).toBeGreaterThanOrEqual(6);
    expect(tiers.SS).toBeLessThanOrEqual(20);
    expect(tiers.AS / n).toBeGreaterThanOrEqual(0.06);
    expect(tiers.AS / n).toBeLessThanOrEqual(0.14);
    expect(Object.keys(codes).length).toBeGreaterThanOrEqual(32);
    expect(Math.max(...Object.values(codes)) / n).toBeLessThanOrEqual(0.2);
    // §71-A 볼호그: 드문 아키타입 (전체 1~6%)
    const ballHog = codes['RP-16'] ?? 0;
    expect(ballHog / n).toBeGreaterThanOrEqual(0.01);
    expect(ballHog / n).toBeLessThanOrEqual(0.06);
  });

  it('문서 레퍼런스 선수가 해당 아키타입으로 분류된다', () => {
    expect(assignPlayerArchetypes(byName('Nikola Jokic')).primary.code).toBe('SS-12'); // Playmaking Big (Jokic·Sabonis)
    expect(assignPlayerArchetypes(byName('Stephen Curry')).primary.code).toBe('SS-09'); // Gravity Creator (Curry)
    expect(assignPlayerArchetypes(byName('Tyrese Haliburton')).primary.code).toBe('SS-02'); // Point God
    expect(assignPlayerArchetypes(byName('Luka Doncic')).primary.code).toBe('SS-10'); // Iso Maestro (Harden·Luka)
    expect(assignPlayerArchetypes(byName('Derrick White')).primary.code).toBe('AS-16'); // §95-A 레퍼런스
    expect(assignPlayerArchetypes(byName('Rudy Gobert')).primary.code).toBe('AS-09'); // Rim Protector
    expect(assignPlayerArchetypes(byName('Karl-Anthony Towns')).primary.code).toBe('AS-03'); // Stretch Big
    expect(assignPlayerArchetypes(byName('Kevin Durant')).primary.code).toBe('AS-06'); // Mid-Range Maestro
    expect(assignPlayerArchetypes(byName('LeBron James')).primary.code).toBe('AS-08'); // Point Forward
    expect(assignPlayerArchetypes(byName('Dyson Daniels')).primary.code).toBe('AS-05'); // Defensive Stopper
    expect(assignPlayerArchetypes(byName('Klay Thompson')).primary.code).toBe('RP-01'); // 3&D Specialist
    expect(assignPlayerArchetypes(byName('Duncan Robinson')).primary.code).toBe('RP-06'); // Corner 3
    expect(assignPlayerArchetypes(byName('Clint Capela')).primary.code).toBe('RP-05'); // Energy Big
  });

  it('포지션 적합·나이 조건을 위반하지 않는다', () => {
    for (const p of players) {
      const a = assignPlayerArchetypes(p);
      if (a.primary.code === 'RP-15') expect(p.age).toBeLessThanOrEqual(23);
      if (a.primary.code === 'RP-14') expect(p.age).toBeGreaterThanOrEqual(31);
      if (a.primary.code === 'RP-12') expect(p.pos.toUpperCase()).toContain('C');
      if (a.primary.positions && a.primary.code !== 'RP-12') {
        const tokens = p.pos.toUpperCase().split(/[/\s-]+/);
        const expanded = tokens.flatMap((t) => (t === 'G' ? ['PG', 'SG'] : t === 'F' ? ['SF', 'PF'] : [t]));
        expect(a.primary.positions.some((pos) => expanded.includes(pos)), `${p.name} ${p.pos} ${a.primary.code}`).toBe(true);
      }
    }
  });

  it('에이징 곡선 클래스가 Primary 아키타입에서 일관되게 파생된다', () => {
    for (const p of players.slice(0, 120)) {
      expect(classifyAgingArchetype(p)).toBe(assignPlayerArchetypes(p).primary.agingClass);
    }
    expect(ARCHETYPE_BY_CODE['RP-18'].agingClass).toBe('skill_shooter'); // §95-D 쇠퇴 속도 -30%
    expect(ARCHETYPE_BY_CODE['AS-09'].agingClass).toBe('rim_anchor');
    expect(ARCHETYPE_BY_CODE['AS-04'].agingClass).toBe('athletic_slasher');
  });

  it('2K 프로필이 없는 레거시 선수도 크래시 없이 분류된다', () => {
    const legacy = { ...players[0], subRatings: undefined, badges: undefined, hiddenProfile: undefined } as Player;
    expect(() => assignPlayerArchetypes(legacy)).not.toThrow();
    expect(assignPlayerArchetypes(legacy).primary.code).toMatch(/^(SS|AS|RP)-\d{2}$/);
  });
});
