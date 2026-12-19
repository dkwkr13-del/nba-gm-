import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { DraftProspect, LeagueDataFile } from '../../types/game';
import { resolvePlayerArchetypes } from '../match/archetypeEngine';
import { DRAFT_SS_MAX_PER_CLASS, createDraftRng, hydrateDraftClassArchetypes } from '../schedule-draft/draftArchetypeEngine';
import { generateFutureDraftClass, prospectToPlayer } from '../schedule-draft/offseasonEngine';
import { computeRealisticPlayerProgression } from '../cba/progressionEngine';

const data = rawLeagueData as unknown as LeagueDataFile;
const generated: DraftProspect[][] = [];
for (let y = 2028; y < 2068; y++) generated.push(generateFutureDraftClass(y));
const all = generated.flat();

describe('Phase 22 · 드래프트 신인 아키타입 생성기', () => {
  it('모든 신인에게 템플릿 코드와 숨은 진짜 잠재력이 부여된다 (버스트는 스카우팅 OVR보다 낮을 수 있음)', () => {
    let belowOvr = 0;
    for (const p of all) {
      expect(p.archetypeCode).toMatch(/^(SS|AS|RP)-\d{2}$/);
      expect(p.hiddenProfile?.potential).toBeGreaterThanOrEqual(62);
      expect(p.hiddenProfile?.potential).toBeLessThanOrEqual(97);
      if (p.hiddenProfile!.potential < p.ovr) belowOvr += 1;
      expect(p.subRatings).toBeTruthy();
    }
    expect(belowOvr).toBeGreaterThan(0);
  });

  it('볼호그(RP-16) 비율 3~5%', () => {
    const tpl = all.filter((p) => p.archetypeCode === 'RP-16').length / all.length;
    expect(tpl).toBeGreaterThanOrEqual(0.03);
    expect(tpl).toBeLessThanOrEqual(0.05);
    const live = all.filter((p) => resolvePlayerArchetypes(prospectToPlayer(p, 'TST', p.rank, 2030, 1_000_000)).primary.code === 'RP-16').length / all.length;
    expect(live).toBeGreaterThanOrEqual(0.03);
    expect(live).toBeLessThanOrEqual(0.05);
  });

  it('RP-01 쏠림 완화 (지명 후 실제 판정 10% 이하)', () => {
    const live = all.filter((p) => resolvePlayerArchetypes(prospectToPlayer(p, 'TST', p.rank, 2030, 1_000_000)).primary.code === 'RP-01').length;
    expect(live / all.length).toBeLessThanOrEqual(0.1);
  });

  it('생성 드래프트 클래스당 SS 템플릿 최대 2명 · 진짜 잠재력 90+ 최대 2명 · 85+ 최대 7명', () => {
    for (const c of generated) {
      expect(c.filter((p) => p.archetypeCode?.startsWith('SS')).length).toBeLessThanOrEqual(DRAFT_SS_MAX_PER_CLASS);
      expect(c.filter((p) => (p.hiddenProfile?.potential ?? 0) >= 90).length).toBeLessThanOrEqual(2);
      expect(c.filter((p) => (p.hiddenProfile?.potential ?? 0) >= 85).length).toBeLessThanOrEqual(7);
    }
  });

  it('SS/AS 템플릿도 버스트 존재 · RP 템플릿도 슈퍼스타급 진짜 잠재력 존재', () => {
    const star = all.filter((p) => /^(SS|AS)/.test(p.archetypeCode!));
    const busts = star.filter((p) => p.hiddenProfile!.potential <= p.potential - 5).length;
    expect(busts / star.length).toBeGreaterThanOrEqual(0.1);
    const rpStars = all.filter((p) => p.archetypeCode!.startsWith('RP') && p.hiddenProfile!.potential >= 88).length;
    expect(rpStars).toBeGreaterThan(20);
  });

  it('템플릿 성형 후에도 OVR 은 원본과 거의 일치', () => {
    let err = 0;
    for (const p of all) err += Math.abs(prospectToPlayer(p, 'TST', p.rank, 2030, 1_000_000).ovr - p.ovr);
    expect(err / all.length).toBeLessThanOrEqual(2);
  });

  it('결정론적 · 멱등 (같은 연도는 같은 결과, 재수화해도 불변)', () => {
    const a = generateFutureDraftClass(2031).map((p) => p.archetypeCode);
    const b = generateFutureDraftClass(2031).map((p) => p.archetypeCode);
    expect(a).toEqual(b);
    const once = hydrateDraftClassArchetypes(data.draft2027, 2027, { respectDocCodes: true });
    const twice = hydrateDraftClassArchetypes(once, 2027, { respectDocCodes: true });
    expect(twice.map((p) => p.archetypeCode)).toEqual(once.map((p) => p.archetypeCode));
  });

  it('지명 시 선수 숨은 잠재력 = 신인 진짜 잠재력 (스카우팅 잠재력과 별개)', () => {
    const p = all.find((x) => x.hiddenProfile!.potential !== x.potential)!;
    const pl = prospectToPlayer(p, 'TST', p.rank, 2030, 1_000_000);
    expect(pl.hiddenProfile?.potential).toBe(p.hiddenProfile!.potential);
  });

  it('몬테카를로 6시즌: RP 템플릿도 88+ 도달 사례 존재 · SS/AS 버스트는 스타로 크지 못함', () => {
    const rng = createDraftRng(424242);
    const grow = (p: DraftProspect): number => {
      let pl = prospectToPlayer(p, 'TST', p.rank, 2030, 1_000_000);
      for (let s = 0; s < 6; s++) {
        const r = computeRealisticPlayerProgression({ player: pl, seasonMpg: 28, seasonGp: 70, rng });
        pl = { ...pl, age: pl.age + 1, ovr: r.nextOvr, ratings: r.nextRatings, subRatings: r.nextSubRatings, badges: r.nextBadges };
      }
      return pl.ovr;
    };
    const rpBoom = all.filter((p) => p.archetypeCode!.startsWith('RP') && p.hiddenProfile!.potential >= 91).slice(0, 30);
    const rpPeaks = rpBoom.map(grow);
    expect(rpPeaks.filter((o) => o >= 88).length).toBeGreaterThan(0);
    const starBusts = all.filter((p) => /^(SS|AS)/.test(p.archetypeCode!) && p.hiddenProfile!.potential <= 80).slice(0, 30);
    expect(starBusts.length).toBeGreaterThan(5);
    const bustPeaks = starBusts.map(grow);
    expect(bustPeaks.filter((o) => o >= 88).length).toBe(0);
  });
});
