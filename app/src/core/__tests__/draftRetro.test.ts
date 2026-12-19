import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Player } from '../../types/game';
import {
  buildDraftRetroReport,
  expectedOvrForSlot,
  judgeDraftPick,
  parseDraftLabel,
  seasonStartYearOf,
} from '../schedule-draft/draftRetroEngine';
import { generateFutureDraftClass, prospectToPlayer } from '../schedule-draft/offseasonEngine';

const data = rawLeagueData as unknown as LeagueDataFile;

describe('Phase 23 · 드래프트 붐/버스트 회고', () => {
  it('드래프트 문자열 파싱 · 시즌 연도 계산', () => {
    expect(parseDraftLabel('2024 R1 #19')).toEqual({ year: 2024, round: 1, pick: 19 });
    expect(parseDraftLabel('2023 R2 #38')).toEqual({ year: 2023, round: 2, pick: 38 });
    expect(parseDraftLabel('UDFA, debut 2022')).toBeNull();
    expect(parseDraftLabel('Two-Way')).toBeNull();
    expect(seasonStartYearOf('2026-11-19')).toBe(2026);
    expect(seasonStartYearOf('2027-04-10')).toBe(2026);
    expect(seasonStartYearOf('2027-07-02')).toBe(2027);
  });

  it('기대 OVR 곡선: 상위 지명일수록 높고 3년 차에 고원', () => {
    expect(expectedOvrForSlot(1, 2)).toBeGreaterThan(expectedOvrForSlot(15, 2));
    expect(expectedOvrForSlot(15, 2)).toBeGreaterThan(expectedOvrForSlot(50, 2));
    expect(expectedOvrForSlot(5, 3)).toBe(expectedOvrForSlot(5, 6));
    expect(expectedOvrForSlot(5, 1)).toBeLessThan(expectedOvrForSlot(5, 3));
  });

  it('판정 규칙: 루키 보류 · 로터리 하락 버스트 · 2R 스틸 붐', () => {
    expect(judgeDraftPick({ pick: 2, yearsSinceDraft: 0, currentOvr: 70 }).verdict).toBe('pending');
    expect(judgeDraftPick({ pick: 2, yearsSinceDraft: 2, currentOvr: 74 }).verdict).toBe('bust');
    expect(judgeDraftPick({ pick: 2, yearsSinceDraft: 1, currentOvr: 74 }).verdict).toBe('below'); // 2년 차 전엔 버스트 확정 X
    expect(judgeDraftPick({ pick: 45, yearsSinceDraft: 3, currentOvr: 79 }).verdict).toBe('boom');
    expect(judgeDraftPick({ pick: 45, yearsSinceDraft: 3, currentOvr: 62 }).verdict).toBe('below'); // 2R 은 버스트 아님
    expect(judgeDraftPick({ pick: 12, yearsSinceDraft: 3, currentOvr: 76 }).verdict).toBe('met');
  });

  it('실제 2024 클래스 리포트 (3년 차) 생성 — 생존 선수 집계', () => {
    const r = buildDraftRetroReport({ teams: data.teams, freeAgents: data.freeAgents, draftYear: 2024, currentDate: '2026-11-01' });
    expect(r.yearsSinceDraft).toBe(2);
    expect(r.rows.length).toBeGreaterThan(20);
    expect(r.rows.every((x) => x.draftYear === 2024)).toBe(true);
    expect(r.rows[0].pick).toBeLessThanOrEqual(r.rows[r.rows.length - 1].pick);
    expect(r.byBand.length).toBeGreaterThan(3);
    expect(r.avgGrowth).toBeNull(); // 게임 이전 지명은 지명 당시 OVR 없음
    const t = r.totals;
    expect(t.booms + t.above + t.met + t.below + t.busts + t.pending).toBe(t.count);
  });

  it('게임 내 지명자: 지명 OVR·템플릿 기록, 숨은 잠재력은 평가에 영향 없음', () => {
    const cls = generateFutureDraftClass(2027);
    const rookies: Player[] = cls.slice(0, 10).map((p, i) => prospectToPlayer(p, 'TST', i + 1, 2027, 1_000_000));
    expect(rookies[0].rookieMeta?.draftOvr).toBe(cls[0].ovr);
    expect(rookies[0].rookieMeta?.draftTemplate).toBe(cls[0].archetypeCode);
    const team = { id: 'tst', abbr: 'TST', players: rookies.map((p) => ({ ...p, ovr: p.ovr + 3 })) };
    const r = buildDraftRetroReport({ teams: [team], draftYear: 2027, currentDate: '2029-11-01' });
    expect(r.rows).toHaveLength(10);
    expect(r.avgGrowth).toBe(3);
    expect(r.byTemplateTier.length).toBeGreaterThan(0);
    // 숨은 잠재력을 극단적으로 바꿔도 판정 동일
    const tweaked = { ...team, players: team.players.map((p) => ({ ...p, hiddenProfile: p.hiddenProfile ? { ...p.hiddenProfile, potential: 99 } : p.hiddenProfile, rookieMeta: p.rookieMeta ? { ...p.rookieMeta, trueCeiling: 99 } : undefined })) };
    const r2 = buildDraftRetroReport({ teams: [tweaked], draftYear: 2027, currentDate: '2029-11-01' });
    expect(r2.rows.map((x) => x.verdict)).toEqual(r.rows.map((x) => x.verdict));
  });
});
