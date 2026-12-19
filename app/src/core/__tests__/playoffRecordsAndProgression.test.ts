import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { GameResult, LeagueDataFile, Player, PlayoffSeries, Team } from '../../types/game';
import {
  analyzeSeriesMatchup,
  computeSeriesAdjustmentModifiers,
} from '../match/playoffTacticsEngine';
import { simSinglePlayoffSeriesGame } from '../schedule-draft/playoffs';
import {
  classifyAgingArchetype,
  computeRealisticPlayerProgression,
  getAgingArchetypeLabel,
} from '../cba/progressionEngine';
import {
  createInitialLeagueRecordsState,
  retireFranchiseJersey,
  updateRecordsFromGameResult,
  updateTeamSeasonWinsRecord,
} from '../analytics/recordsEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function makeTestPlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p-test-1',
    name: 'Test Player',
    pos: 'SF',
    age: 26,
    salary: 18_000_000,
    contract: '3yr/$54M',
    draft: '2021 R1 #12',
    isTwoWay: false,
    isExpiring: false,
    ovr: 82,
    ratings: { off: 82, def: 80, sht: 80, ply: 78, ath: 82, iq: 80 },
    injury: null,
    ...overrides,
  };
}

describe('Phase 12B: 현실적 NBA 성장·쇠퇴 곡선 (§55)', () => {
  it('선수 능력치 프로필에 따라 5종 에이징 유형을 정확히 분류한다', () => {
    const shooter = makeTestPlayer({ ratings: { off: 86, def: 75, sht: 93, ply: 80, ath: 76, iq: 88 } });
    const slasher = makeTestPlayer({ ratings: { off: 84, def: 77, sht: 72, ply: 74, ath: 93, iq: 76 } });
    const anchor = makeTestPlayer({ pos: 'C', ratings: { off: 76, def: 90, sht: 68, ply: 70, ath: 78, iq: 82 } });

    expect(classifyAgingArchetype(shooter)).toBe('skill_shooter');
    expect(getAgingArchetypeLabel(classifyAgingArchetype(shooter))).toBe('슈팅 기반 장수형');
    expect(classifyAgingArchetype(slasher)).toBe('athletic_slasher');
    expect(classifyAgingArchetype(anchor)).toBe('rim_anchor');
  });

  it('32~33세 구간에서 슈팅 장수형은 SHT/IQ를 유지하지만 운동능력 슬래셔형은 ATH·DEF가 더 크게 하락한다', () => {
    const fixedRng = () => 0.35;
    const shooter32 = makeTestPlayer({
      age: 32,
      ovr: 84,
      ratings: { off: 85, def: 76, sht: 91, ply: 81, ath: 77, iq: 87 },
    });
    const slasher32 = makeTestPlayer({
      age: 32,
      ovr: 84,
      ratings: { off: 85, def: 79, sht: 73, ply: 75, ath: 92, iq: 76 },
    });

    const resShooter = computeRealisticPlayerProgression({ player: shooter32, rng: fixedRng });
    const resSlasher = computeRealisticPlayerProgression({ player: slasher32, rng: fixedRng });

    // Both lose athleticism first, but slasher loses significantly more ATH & OVR
    expect(resShooter.ratingDeltas.ath).toBeLessThan(0);
    expect(resShooter.ratingDeltas.sht).toBeGreaterThanOrEqual(0);
    expect(resShooter.ratingDeltas.iq).toBeGreaterThanOrEqual(0);
    expect(resSlasher.ratingDeltas.ath).toBeLessThan(resShooter.ratingDeltas.ath);
    expect(resSlasher.ovrDelta).toBeLessThanOrEqual(resShooter.ovrDelta);
    expect(resSlasher.ratingDiffSummary).toContain('ATH');
  });

  it('OVR 90+ 슈퍼스타는 35세에도 일반 롤플레이어 대비 완만한 롱제비티 커브를 따른다', () => {
    const fixedRng = () => 0.5;
    const superstar35 = makeTestPlayer({
      age: 35,
      ovr: 92,
      ratings: { off: 94, def: 82, sht: 95, ply: 89, ath: 80, iq: 96 },
    });
    const rolePlayer35 = makeTestPlayer({
      age: 35,
      ovr: 76,
      ratings: { off: 76, def: 76, sht: 74, ply: 74, ath: 78, iq: 78 },
    });

    const supRes = computeRealisticPlayerProgression({ player: superstar35, rng: fixedRng });
    const roleRes = computeRealisticPlayerProgression({ player: rolePlayer35, rng: fixedRng });

    expect(supRes.ratingDeltas.ath).toBeGreaterThanOrEqual(roleRes.ratingDeltas.ath);
    expect(supRes.ovrDelta).toBeGreaterThanOrEqual(roleRes.ovrDelta);
    expect(supRes.shouldRetire).toBe(false);
  });

  it('대형 부상 이력이 있으면 ATH 추가 하락 및 대형 부상 여파 라벨이 반영된다', () => {
    const fixedRng = () => 0.5;
    const healthy = makeTestPlayer({ age: 30, ovr: 84 });
    const injured = makeTestPlayer({
      age: 30,
      ovr: 84,
      injuryHistory: [{ date: '2026-12-10', injury: 'ACL 파열', gamesMissed: 32, rehabProtocol: 'conservative' }],
    });

    const hRes = computeRealisticPlayerProgression({ player: healthy, rng: fixedRng });
    const iRes = computeRealisticPlayerProgression({ player: injured, rng: fixedRng });

    expect(iRes.ratingDeltas.ath).toBeLessThan(hRes.ratingDeltas.ath);
    expect(iRes.reasonLabel).toContain('대형 부상 여파');
  });

  it('유망주는 브레이크아웃(급성장)과 정체기 분기 변수를 모두 가진다', () => {
    const kid = makeTestPlayer({
      age: 20,
      ovr: 76,
      ratings: { off: 76, def: 74, sht: 75, ply: 74, ath: 84, iq: 74 },
    });

    const breakout = computeRealisticPlayerProgression({ player: kid, rng: () => 0.05 });
    const plateau = computeRealisticPlayerProgression({ player: kid, rng: () => 0.95 });

    expect(breakout.ovrDelta).toBeGreaterThan(plateau.ovrDelta);
    expect(breakout.reasonLabel).toContain('브레이크아웃');
    expect(plateau.reasonLabel).toContain('정체기');
  });
});

describe('Phase 12B: 플레이오프 7전 4선승제 매치업 전술 조정', () => {
  const teams: Team[] = structuredClone(leagueData.teams);
  const lal = teams.find((t) => t.id === 'LAL')!;
  const den = teams.find((t) => t.id === 'DEN')!;

  it('에이스 집중 더블팀은 OVR 90+ 슈퍼스타 보유 팀 상대로 강력한 수비 보너스를 제공한다', () => {
    const mod = computeSeriesAdjustmentModifiers(lal, den, 'double_star', 'balanced_default');
    expect(mod.defDelta).toBeGreaterThanOrEqual(3.5);
    expect(mod.matchupNote).toContain('봉쇄 대성공');
  });

  it('페인트 집중 공략은 상대 스몰볼 스위치 전술을 효과적으로 카운터한다', () => {
    const mod = computeSeriesAdjustmentModifiers(den, lal, 'attack_paint', 'small_ball_switch');
    expect(mod.offDelta).toBeGreaterThanOrEqual(3.0);
    expect(mod.matchupNote).toContain('스몰볼');
  });

  it('시리즈 매치업 분석과 1경기 단위 플레이오프 시뮬레이션이 전술 설정을 보존하며 승수를 갱신한다', () => {
    const analysis = analyzeSeriesMatchup(lal, den, 'double_star', 'balanced_default');
    expect(analysis.winProbPct).toBeGreaterThanOrEqual(18);
    expect(analysis.winProbPct).toBeLessThanOrEqual(86);
    expect(analysis.opponentThreatSummary.length).toBeGreaterThan(5);

    const series: PlayoffSeries = {
      id: 'r1-w-test',
      round: 1,
      conference: 'West',
      label: '서부 1라운드 (4 vs 5)',
      highSeedId: den.id,
      lowSeedId: lal.id,
      highSeedNum: 4,
      lowSeedNum: 5,
      highWins: 0,
      lowWins: 0,
      bestOf: 7,
      winnerId: null,
      lowAdjustment: 'double_star',
    };

    const afterG1 = simSinglePlayoffSeriesGame(series, teams, '2027-04-20');
    expect(afterG1.highWins + afterG1.lowWins).toBe(1);
    expect(afterG1.lowAdjustment).toBe('double_star');
    expect(afterG1.lastGame).toBeDefined();
    expect(afterG1.lastGame?.isPlayoff).toBe(true);
  });
});

describe('Phase 12B: 역대 리그 신기록실 & 구단 영구결번', () => {
  it('초기 상태에서 8개 NBA 기준 신기록과 주요 구단 시드 영구결번이 정상 로드된다', () => {
    const recState = createInitialLeagueRecordsState();
    expect(recState.records).toHaveLength(8);
    expect(recState.retiredJerseys.some((j) => j.teamId === 'LAL' && j.jerseyNumber === 24)).toBe(true);
    expect(recState.retiredJerseys.some((j) => j.teamId === 'CHI' && j.jerseyNumber === 23)).toBe(true);
  });

  it('단일 경기 75득점 및 플레이오프 65득점 폭발 시 역대 신기록이 자동 경신된다', () => {
    const base = createInitialLeagueRecordsState();
    const regGame: GameResult = {
      gameId: 'g-rec-reg',
      date: '2027-01-15',
      homeTeamId: 'LAL',
      awayTeamId: 'BOS',
      homeScore: 138,
      awayScore: 121,
      homeQuarters: [34, 35, 36, 33],
      awayQuarters: [30, 30, 31, 30],
      overtime: false,
      isPreseason: false,
      isPlayoff: false,
      homeBox: [
        {
          playerId: 'luka-1',
          name: 'Luka Doncic',
          pos: 'PG',
          min: 41,
          pts: 75,
          reb: 11,
          ast: 10,
          stl: 2,
          blk: 1,
          fgm: 26,
          fga: 40,
          tpm: 15,
          tpa: 22,
          ftm: 8,
          fta: 9,
        },
      ],
      awayBox: [],
    };

    const res1 = updateRecordsFromGameResult({ state: base, result: regGame, season: '2026-27' });
    expect(res1.brokenRecords.length).toBeGreaterThanOrEqual(2);
    const ptsRec = res1.state.records.find((r) => r.key === 'single_game_pts')!;
    const tpmRec = res1.state.records.find((r) => r.key === 'single_game_3pm')!;
    expect(ptsRec.value).toBe(75);
    expect(ptsRec.isUserEraRecord).toBe(true);
    expect(tpmRec.value).toBe(15);

    const poGame: GameResult = {
      ...regGame,
      gameId: 'g-rec-po',
      date: '2027-05-12',
      isPlayoff: true,
      homeBox: [{ ...regGame.homeBox[0], pts: 65, tpm: 7 }],
    };
    const res2 = updateRecordsFromGameResult({ state: res1.state, result: poGame, season: '2026-27' });
    const poRec = res2.state.records.find((r) => r.key === 'playoff_game_pts')!;
    expect(poRec.value).toBe(65);
    expect(poRec.isUserEraRecord).toBe(true);
  });

  it('단일 시즌 74승 달성 시 팀 최다승 신기록을 경신하고, 영구결번 등록 및 중복 등번호 차단이 동작한다', () => {
    const base = createInitialLeagueRecordsState();
    const teams: Team[] = structuredClone(leagueData.teams);
    teams[0].wins = 74;
    teams[0].losses = 8;

    const winUpdate = updateTeamSeasonWinsRecord({
      state: base,
      teams,
      season: '2026-27',
      date: '2027-04-12',
    });
    expect(winUpdate.broken?.value).toBe(74);
    expect(winUpdate.state.records.find((r) => r.key === 'team_season_wins')?.isUserEraRecord).toBe(true);

    // Duplicate #24 on LAL should fail
    const dup = retireFranchiseJersey({
      state: winUpdate.state,
      teamId: 'LAL',
      teamAbbr: 'LAL',
      jerseyNumber: 24,
      playerName: 'Someone Else',
      season: '2026-27',
      honorsLabel: '테스트',
      dedicationNote: '중복 테스트',
    });
    expect(dup.added).toBeNull();
    expect(dup.error).toContain('#24');

    // Valid #23 on LAL should succeed
    const ok = retireFranchiseJersey({
      state: winUpdate.state,
      teamId: 'LAL',
      teamAbbr: 'LAL',
      jerseyNumber: 23,
      playerName: 'LeBron James',
      season: '2026-27',
      honorsLabel: '4× 우승 · 4× MVP · 통산 득점 1위',
      dedicationNote: '더 킹 · 레이커스 2020 우승 레전드',
    });
    expect(ok.added?.jerseyNumber).toBe(23);
    expect(ok.added?.isUserInducted).toBe(true);
    expect(ok.state.retiredJerseys.length).toBe(winUpdate.state.retiredJerseys.length + 1);
  });
});
