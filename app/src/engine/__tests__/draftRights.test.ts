import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, DraftRight, DraftProspect } from '../../types/game';
import { generateClass, openingClass, randomFor } from '../draftClass';
import { runPicks } from '../draftNight';
import { runDraftLottery } from '../draftOrder';
import { createInitialScoutingState } from '../scoutingEngine';
import { fillUnderstaffedAiRosters, prospectToPlayer, rolloverToNextSeason } from '../offseasonEngine';
import {
  advanceRights,
  bringOver,
  canJoin,
  debutRequested,
  eligibleForStash,
  insistsOnStash,
  releaseExpiredRights,
  settleRights,
} from '../draftStash';
const league = data as unknown as LeagueDataFile;
const { teams, cba } = league;
const pool = openingClass(league.draft2027, 'overseas');
const off = runDraftLottery(teams, 2027, pool);
const userTeamId = off.pickSlots[0].ownerTeamId;
const context = {
  teams,
  userTeamId,
  cba,
  currentDate: '2027-06-25',
  scouting: createInitialScoutingState(pool, 2027),
};
const canStay = pool.find((p) => eligibleForStash(p) && !insistsOnStash(p))!;
const mine = teams.find((t) => t.id === userTeamId)!;
const claim: DraftRight = { year: 2027, prospect: canStay, pick: 1, playerDecision: false, reports: [] };
const holding = { ...mine, players: mine.players.slice(0, 11), draftRights: [claim] };

describe('해외 지명권과 합류', () => {
  it('해외 잔류 시 원본과 로스터, 급여, 방출 풀을 유지하고 국내 선수는 즉시 계약만 허용한다', () => {
    const result = runPicks(context, off, { prospectId: canStay.id, contractType: 'stash' })!;
    const team = result.teams.find((t) => t.id === userTeamId)!;
    expect(team.draftRights).toHaveLength(1);
    expect(team.players).toEqual(mine.players);
    expect(team.payroll).toBe(mine.payroll);
    expect(team.deadCap).toBe(mine.deadCap);
    expect(result.released).toHaveLength(0);
    expect(result.offseason.selections[0]).toMatchObject({ salary: 0, contractType: 'stash' });
    expect(mine.draftRights).toBeUndefined();
    expect(
      runPicks(context, off, {
        prospectId: pool.find((p) => !eligibleForStash(p))!.id,
        contractType: 'stash',
      })
    ).toBeUndefined();
    expect(
      runPicks(context, off, { prospectId: canStay.id, contractType: 'stash', waiveId: [mine.players[0].id] })
    ).toBeUndefined();
  });
  it('선수 측 잔류 선언은 계약 요청이나 저장·복원으로 무시할 수 없다', () => {
    const intl = generateClass(2027, 'foreign').find(insistsOnStash)!;
    expect(intl).toBeTruthy();
    const first = { ...off, availableProspects: [intl] };
    const result = runPicks(context, first, { prospectId: intl.id, contractType: 'rookie_scale_1r' })!;
    const restored = structuredClone(result.teams.find((t) => t.id === userTeamId)!);
    expect(restored.draftRights![0].playerDecision).toBe(true);
    expect(bringOver(restored, intl.id, 2027, cba)).toBeUndefined();
    expect(settleRights([restored], 2027, cba, null)[0].players).toHaveLength(mine.players.length);
  });
  it('해외 리포트는 한 해 한 번 누적하고, 부상 시에는 나이만 증가한다', () => {
    const p = generateClass(2027, 'injury').find(
      (p) => eligibleForStash(p) && randomFor(p, 'stash/health/2028') < 0.08
    )!;
    expect(p).toBeTruthy();
    const next = advanceRights([{ ...holding, draftRights: [{ ...claim, prospect: p }] }], 2028);
    expect(advanceRights(next, 2028)).toEqual(next);
    const r = next[0].draftRights![0];
    expect(r.reports[0].injured).toBe(true);
    expect(r.prospect).toEqual({ ...p, age: p.age + 1 });
  });
  it('합류 후 원지명 연도, 4년 계약, 프로 경력, 나이 및 성장 내역이 유지되며 중복 입단할 수 없다', () => {
    const [team] = advanceRights([holding], 2028);
    const r = team.draftRights![0];
    expect(canJoin(r, 2028)).toBe(true);
    const overcrowded = { ...team, players: [...team.players, ...team.players] };
    expect(bringOver(overcrowded, canStay.id, 2028, cba)).toBeUndefined();
    const p = bringOver(team, canStay.id, 2028, cba)!;
    expect(p).toMatchObject({
      contractEndYear: 2032,
      age: canStay.age + 1,
      rookieMeta: { draftYear: 2027, draftPick: 1, entryYear: 2028, yearsPro: 0 },
    });
    expect(p.contractHistory?.map((h) => h.annualSalary)).toEqual([0, p.salary]);
    expect(team.draftRights).toHaveLength(0);
    expect(bringOver(team, canStay.id, 2028, cba)).toBeUndefined();
    const rolled = rolloverToNextSeason([team], [], cba, 2028);
    expect(rolled.teams[0].players.find((t) => t.id === p.id)).toEqual(p);
  });
  it('3년 연속 맹활약은 데뷔 요청으로 이어지고, AI만 자동 합류를 결정한다', () => {
    const reports = [2028, 2029, 2030].map((year) => ({
      year,
      role: '주전',
      points: 16,
      injured: false,
      dominant: true,
    }));
    const team = { ...holding, draftRights: [{ ...claim, reports }] };
    expect(debutRequested(team.draftRights[0])).toBe(true);
    expect(settleRights([team], 2030, cba, userTeamId)[0].draftRights).toHaveLength(1);
    expect(settleRights([team], 2030, cba, null)[0].draftRights).toHaveLength(0);
  });
  it('3년 내 미행사한 권리만 만료되고, 새 클래스에 같은 ID로 한 번만 재진입한다', () => {
    const fresh = generateClass(2031, 'foreign');
    const current = [2028, 2029, 2030].reduce((list, year) => advanceRights(list, year), [
      holding,
    ] as typeof teams);
    expect(releaseExpiredRights(current, fresh, 2029, userTeamId).expired).toHaveLength(0);
    const out = releaseExpiredRights(current, fresh, 2030, userTeamId);
    expect(out.expired).toEqual([canStay.name]);
    expect(out.prospects).toHaveLength(141);
    expect(out.teams[0].draftRights).toHaveLength(0);
    expect(out.prospects.every((p, i) => p.rank === i + 1)).toBe(true);
    const returning = out.prospects.find((p) => p.id === canStay.id)!;
    expect(returning.age).toBe(canStay.age + 4);
    expect(eligibleForStash(returning)).toBe(false);
    expect(releaseExpiredRights(out.teams, out.prospects, 2030, userTeamId).prospects).toBe(out.prospects);
  });
});

describe('신인 계약 이후의 선수 이동', () => {
  it('지명자의 계약 종료 시 원소속팀이 적법하게 재계약한다. 직접 운영을 선택한 구단에는 개입하지 않는다', () => {
    const p = prospectToPlayer({ ...pool[0], age: 19 }, mine.abbr, 1, 2027, 12000000);
    const expiring = { ...mine, players: [{ ...p, age: 22, ovr: 85, isExpiring: true }] };
    const summer = rolloverToNextSeason([expiring], [], cba, 2031);
    expect(summer.teams[0].players).toHaveLength(0);
    const delegated = fillUnderstaffedAiRosters(summer.teams, summer.freeAgents, summer.cba, null, 2031);
    const manual = fillUnderstaffedAiRosters(summer.teams, summer.freeAgents, summer.cba, userTeamId, 2031);
    expect(manual.teams[0].players).toHaveLength(0);
    expect(delegated.teams[0].players[0]).toMatchObject({
      id: p.id,
      contractEndYear: 2034,
      salary: summer.freeAgents[0].askingSalary,
    });
    expect(delegated.teams[0].players[0].contractHistory?.at(-1)?.type).toBe('fa_signing');
    expect(delegated.freeAgents).toHaveLength(0);
  });
  it('기존 다년 계약과 투웨이 만료를 읽고 날짜가 명시된 재계약은 과거 계약보다 우선한다', () => {
    const players = mine.players.slice(0, 3).map((p, i) => ({
      ...p,
      isExpiring: false,
      isTwoWay: i === 2,
      contract: i === 2 ? 'Two-Way (2026-27)' : '2026-28 (PO 27-28)',
      contractEndYear: i === 0 ? 2029 : undefined,
    }));
    const a = rolloverToNextSeason([{ ...mine, players }], [], cba, 2027);
    expect(a.teams[0].players.map((p) => p.contractEndYear)).toEqual([2029, 2028]);
    const b = rolloverToNextSeason(a.teams, a.freeAgents, a.cba, 2028);
    expect(b.teams[0].players.map((p) => p.id)).toEqual([players[0].id]);
    expect(rolloverToNextSeason(b.teams, b.freeAgents, b.cba, 2029).teams[0].players).toHaveLength(0);
  });
  it('30구단의 11회 드래프트와 FA 위임에서 선수·권리 중복과 급여 누락을 감시한다', () => {
    let clubs = structuredClone(teams),
      market = structuredClone(league.freeAgents),
      rules = cba,
      prospects: DraftProspect[] = pool;
    for (let y = 2027; y <= 2037; y++) {
      clubs = advanceRights(clubs, y);
      const night = runDraftLottery(clubs, y, prospects);
      const s = createInitialScoutingState(prospects, y);
      const r = runPicks(
        { teams: clubs, userTeamId, cba: rules, currentDate: y + '-06-25', scouting: s },
        night,
        'remaining'
      )!;
      expect(r.offseason.selections).toHaveLength(60);
      const summer = rolloverToNextSeason(r.teams, [...r.released, ...market], rules, y);
      const ready = settleRights(summer.teams, y, rules, userTeamId);
      const filled = fillUnderstaffedAiRosters(ready, summer.freeAgents, summer.cba, null, y);
      const next = releaseExpiredRights(filled.teams, generateClass(y + 1, 'overseas'), y, userTeamId);
      clubs = next.teams;
      prospects = next.prospects;
      market = filled.freeAgents;
      rules = summer.cba;
      const players = clubs.flatMap((t) => t.players);
      const allIds = players.map((p) => p.id);
      expect(new Set(allIds).size, y + ' 중복 로스터 ID').toBe(players.length);
      const unsigned = market.flatMap((f) => (f.rookieMeta?.careerId ? [f.rookieMeta.careerId] : []));
      expect(unsigned.every((id) => !allIds.includes(id))).toBe(true);
      const eligible = [
        ...clubs.flatMap((t) => (t.draftRights ?? []).map((v) => v.prospect.id)),
        ...prospects.map((p) => p.id),
        ...players.flatMap((p) => (p.rookieMeta?.prospectId ? [p.rookieMeta.prospectId] : [])),
      ];
      expect(new Set(eligible).size).toBe(eligible.length);
      for (const team of clubs) {
        const active = team.players.filter((p) => !p.isTwoWay);
        expect(active.length, y + ' ' + team.id).toBeGreaterThanOrEqual(12);
        expect(active.length).toBeLessThanOrEqual(15);
        expect(team.players.length - active.length).toBeLessThanOrEqual(3);
        expect(team.payroll).toBe(active.reduce((sum, p) => sum + p.salary, team.deadCap));
      }
      if (y === 2032)
        expect(players.filter((p) => p.rookieMeta?.draftYear === 2027).length).toBeGreaterThan(10);
    }
  }, 30000);
});
