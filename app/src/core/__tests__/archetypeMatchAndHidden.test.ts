import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Player } from '../../types/game';
import {
  ARCHETYPE_MATCH_EFFECTS,
  SECONDARY_EFFECT_WEIGHT,
  computeArchetypeMatchEffect,
  evolvePlayerArchetype,
  resolvePlayerArchetypes,
} from '../match/archetypeEngine';
import {
  HIDDEN_ARCHETYPE_BY_CODE,
  computeHiddenArchetypeEdge,
  getLatentHiddenArchetypes,
  getRevealedHiddenArchetypes,
  recordHiddenActivation,
} from '../match/hiddenArchetypeEngine';

const data = rawLeagueData as unknown as LeagueDataFile;
const allPlayers: Player[] = data.teams.flatMap((t) => t.players);

describe('Phase 22 · 아키타입 경기 효과 (주 100% · 보조 50%)', () => {
  it('computeArchetypeMatchEffect = primary + 0.5 × secondary', () => {
    expect(SECONDARY_EFFECT_WEIGHT).toBe(0.5);
    const withSecondary = allPlayers.filter((p) => resolvePlayerArchetypes(p).secondary).slice(0, 25);
    expect(withSecondary.length).toBeGreaterThan(10);
    for (const p of withSecondary) {
      const a = resolvePlayerArchetypes(p);
      const pe = ARCHETYPE_MATCH_EFFECTS[a.primary.code];
      const se = ARCHETYPE_MATCH_EFFECTS[a.secondary!.code];
      const e = computeArchetypeMatchEffect(p);
      expect(e.three).toBeCloseTo(pe.three + se.three * 0.5, 6);
      expect(e.usage).toBeCloseTo(pe.usage + se.usage * 0.5, 6);
      expect(e.off).toBeCloseTo(pe.off + se.off * 0.5, 6);
    }
  });

  it('슈터 계열은 3점 비중↑, 볼호그는 사용률↑ 어시스트↓', () => {
    expect(ARCHETYPE_MATCH_EFFECTS['RP-06'].three).toBeGreaterThan(0);
    expect(ARCHETYPE_MATCH_EFFECTS['SS-11'].three).toBeLessThan(0);
    expect(ARCHETYPE_MATCH_EFFECTS['RP-16'].usage).toBeGreaterThan(0.1);
    expect(ARCHETYPE_MATCH_EFFECTS['RP-16'].ast).toBeLessThan(0);
  });

  it('레거시 목 선수(2K 프로필 없음)는 효과 0', () => {
    const p = { ...allPlayers[0], subRatings: undefined, archetypeState: undefined } as Player;
    const e = computeArchetypeMatchEffect(p);
    expect(e.off).toBe(0);
    expect(e.usage).toBe(0);
  });
});

describe('Phase 22 · 시즌 종료 아키타입 진화', () => {
  it('OVR 90 돌파 시 SS 로 티어 상승 + 이력 기록', () => {
    const base = allPlayers.find((p) => p.ovr >= 84 && p.ovr <= 87 && p.subRatings)!;
    const prevState = evolvePlayerArchetype(base, base, '2026-27').state;
    const prev = { ...base, archetypeState: prevState };
    const next = { ...base, ovr: 92, archetypeState: prevState };
    const evo = evolvePlayerArchetype(prev, next, '2027-28');
    expect(evo.state.tier).toBe('SS');
    expect(evo.transition?.kind).toBe('tier_up');
    expect(evo.state.history.length).toBe(prevState.history.length + 1);
    expect(evo.label).toBeTruthy();
  });

  it('SS 는 89까지 유지(버퍼) · 크게 하락하면 티어 하락', () => {
    const base = allPlayers.find((p) => p.ovr >= 91 && p.subRatings)!;
    const st = evolvePlayerArchetype(base, base, '2026-27').state;
    expect(st.tier).toBe('SS');
    const keep = evolvePlayerArchetype({ ...base, archetypeState: st }, { ...base, ovr: 89, archetypeState: st }, '2027-28');
    expect(keep.state.tier).toBe('SS');
    const drop = evolvePlayerArchetype({ ...base, archetypeState: st }, { ...base, ovr: 82, archetypeState: st }, '2027-28');
    expect(drop.state.tier).not.toBe('SS');
    expect(drop.transition?.kind).toBe('tier_down');
  });

  it('변화가 없으면 전환 없음', () => {
    const base = allPlayers.find((p) => p.subRatings)!;
    const st = evolvePlayerArchetype(base, base, '2026-27').state;
    const same = evolvePlayerArchetype({ ...base, archetypeState: st }, { ...base, archetypeState: st }, '2027-28');
    expect(same.transition).toBeNull();
    expect(same.state.primary).toBe(st.primary);
  });
});

describe('Phase 22 · 히든 아키타입 HD-01~14', () => {
  it('리그 약 15~30% 가 잠재 HD 보유 · 최대 2개 · 상충 조합 없음', () => {
    let holders = 0;
    for (const p of allPlayers) {
      const l = getLatentHiddenArchetypes(p);
      expect(l.length).toBeLessThanOrEqual(2);
      if (l.length) holders++;
      const codes = l.map((h) => h.code);
      expect(codes.includes('HD-01') && codes.includes('HD-07')).toBe(false);
      expect(codes.includes('HD-03') && codes.includes('HD-04')).toBe(false);
      for (const h of l) expect(h.revealed).toBe(false);
    }
    const share = holders / allPlayers.length;
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.3);
  });

  it('미공개 HD 는 UI 용 목록에서 제외 · 발동 누적 후에만 공개', () => {
    const p = { ...allPlayers[3], hiddenArchetypes: [{ code: 'HD-07', revealed: false, activations: 0 }] } as Player;
    expect(getRevealedHiddenArchetypes(p)).toHaveLength(0);
    const need = HIDDEN_ARCHETYPE_BY_CODE['HD-07'].revealAfter;
    let revealedAt = -1;
    for (let i = 1; i <= need; i++) {
      if (recordHiddenActivation(p, 'HD-07', `2027-04-${10 + i}`)) revealedAt = i;
    }
    expect(revealedAt).toBe(need);
    expect(getRevealedHiddenArchetypes(p).map((h) => h.code)).toEqual(['HD-07']);
  });

  it('HD-12 빅게임 헌터: 전국중계 +6 발동 기록 · 일반 경기 −2 는 기록하지 않음', () => {
    const team = data.teams[0];
    const opp = data.teams[1];
    const p = { ...team.players[0], hiddenArchetypes: [{ code: 'HD-12', revealed: false, activations: 0 }] } as Player;
    const ctx = { gameId: 'g1', date: '2026-12-25', isPlayoff: false, isHome: true, team, opponent: opp, opponentHasSuperstar: false };
    const big = computeHiddenArchetypeEdge(p, { ...ctx, isNationalTv: true });
    expect(big.off).toBe(6);
    expect(big.trigger?.code).toBe('HD-12');
    const normal = computeHiddenArchetypeEdge(p, { ...ctx, isNationalTv: false });
    expect(normal.off).toBe(-2);
    expect(normal.trigger).toBeNull();
  });

  it('HD-07 플레이오프 고스트는 PO 에서만 하락', () => {
    const team = data.teams[2];
    const opp = data.teams[3];
    const p = { ...team.players[0], hiddenArchetypes: [{ code: 'HD-07', revealed: false, activations: 0 }] } as Player;
    const ctx = { gameId: 'g2', date: '2027-04-25', isHome: false, isNationalTv: true, team, opponent: opp, opponentHasSuperstar: false };
    expect(computeHiddenArchetypeEdge(p, { ...ctx, isPlayoff: true }).off).toBeLessThan(0);
    expect(computeHiddenArchetypeEdge(p, { ...ctx, isPlayoff: false }).off).toBe(0);
  });
});
