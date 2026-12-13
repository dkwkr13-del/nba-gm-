import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, DraftRight } from '../../types/game';
import { generateClass } from '../draftClass';
import { runDraftLottery } from '../draftOrder';
import { prospectToPlayer } from '../offseasonEngine';
import { book, payroll, projectedCba } from '../financeBook';
import { bringOver, confirmArrivals, recommendedArrivals, rightsSalary } from '../draftStash';
import { newSummer } from '../summer';
import { runSummer, type SummerContext } from '../summerFlow';

const league = data as unknown as LeagueDataFile;
const { cba } = league;
const candidates = generateClass(2024, 'held-calls');
const veterans = generateClass(2026, 'signed');
const holding = (i: number): DraftRight => ({
  prospect: { ...candidates[i], origin: '유럽 리그', age: 22 },
  year: 2024,
  pick: i + 21,
  playerDecision: true,
  reports: [2025, 2026, 2027].map((year) => ({
    year,
    role: '주전',
    points: 15,
    injured: false,
    dominant: true,
    gp: 24,
    club: '류블랴나 BC',
    totalMin: 600,
    missed: 0,
  })),
});
const priority = holding(0).prospect.id,
  second = holding(1).prospect.id;

function setup(ending = 1): SummerContext {
  const teams = structuredClone(league.teams);
  for (const t of teams.filter((v) => ['BOS', 'DET'].includes(v.id))) {
    t.players = Array.from({ length: 15 }, (_, i) => ({
      ...prospectToPlayer(veterans[i], t.abbr, i + 1, 2026, 2700000),
      contractEndYear: i < ending ? 2027 : 2030,
    }));
    t.draftRights = t.id === 'BOS' ? [holding(0), holding(1)] : [holding(2)];
  }
  const off = runDraftLottery(teams, 2027, generateClass(2027, 'test'));
  off.stage = 'udfa_tw';
  off.availableProspects = [];
  off.summer = newSummer(off, 'BOS');
  off.summer.phase = 'options';
  return { cba, teams, freeAgents: [], offseason: off, scouting: null, userTeamId: 'BOS', playerStats: {} };
}
const cast = (c: SummerContext, id: string) => ({ ...c, ...runSummer(c, { type: 'reserve', id }) });
const club = (c: { teams: SummerContext['teams'] }, id = 'BOS') => c.teams.find((t) => t.id === id)!;

describe('팀 옵션 처리 뒤 해외 선수 계약', () => {
  it('6월 즉시 합류와 옵션 처리 후 예약 모두 이월 한도를 지키고 영입 실패 시 권리를 유지한다', () => {
    const team = club(setup());
    const salary = rightsSalary(holding(0), cba);
    team.players = team.players.slice(1).map((p) => ({ ...p, salary: 14_000_000 }));
    team.finance = {
      ...book(team),
      year: 2026,
      followingCap: { level: '1st', reasons: ['드래프트 매칭'], year: 2027 },
    };
    team.deadCap = 0;
    team.payroll = payroll(team);
    expect(bringOver(team, priority, 2027, cba)).toBeUndefined();
    expect(team.draftRights).toHaveLength(2);
    team.hardCap = '1st';
    team.finance = { ...book(team), year: 2027, followingCap: undefined };
    team.deadCap = projectedCba(cba).firstApron - payroll(team) - salary;
    team.payroll = payroll(team);
    const qo = { ...league.freeAgents[0], prevTeamId: team.id, qoExtended: true, isRfa: true, qoSalary: 1 };
    expect(confirmArrivals(team, 2027, cba, [priority], [qo])).toMatchObject([
      { id: priority, status: 'cap' },
    ]);
    expect(team.draftRights).toHaveLength(2);
    expect(confirmArrivals(team, 2027, cba, [priority], [])).toMatchObject([
      { id: priority, status: 'signed' },
    ]);
    expect(team.draftRights).toHaveLength(1);
  });
  it('AI는 마감일에 출전·득점·리바운드·도움과 자기 팀 공백을 보고, 상대의 숨은 능력치를 읽지 않는다', () => {
    const team = club(setup(3));
    team.players = team.players.slice(0, 12);
    const r = team.draftRights![0];
    team.draftRights = [r];
    r.prospect.pos = 'SF';
    for (const v of team.players) v.pos = 'C';
    r.reports = r.reports.map((line) => ({
      ...line,
      dominant: false,
      points: 4,
      totalReb: 48,
      totalAst: 24,
    }));
    expect(recommendedArrivals(team, 2027)).toEqual([]);
    r.prospect.ovr = 99;
    r.prospect.potential = 99;
    expect(recommendedArrivals(team, 2027)).toEqual([]);
    r.reports = r.reports.map((line) => ({ ...line, points: 8, totalReb: 96, totalAst: 48 }));
    expect(recommendedArrivals(team, 2027)).toEqual([r.prospect.id]);
    r.prospect.ovr = 45;
    r.prospect.potential = 45;
    expect(recommendedArrivals(team, 2027)).toEqual([r.prospect.id]);
    for (const p of team.players.slice(0, 3)) p.pos = 'SF/PF';
    expect(recommendedArrivals(team, 2027)).toEqual([]);
    r.reports = r.reports.map((v) => ({ ...v, totalAst: 156 }));
    expect(recommendedArrivals(team, 2027)).toEqual([r.prospect.id]);
    r.reports[2].gp = 3;
    expect(recommendedArrivals(team, 2027)).toEqual([]);
  });
  it('같은 포지션의 앞선 합류를 다음 결정을 내릴 때 반영한다', () => {
    const team = club(setup());
    team.players = team.players.slice(0, 10).map((p) => ({ ...p, pos: 'C' }));
    team.players[0].pos = 'SF';
    for (const r of team.draftRights!) {
      r.prospect.pos = 'SF';
      r.reports = r.reports.map((line) => ({
        ...line,
        dominant: false,
        points: 8,
        totalReb: 96,
        totalAst: 48,
      }));
    }
    expect(recommendedArrivals(team, 2027)).toEqual([priority]);
  });
  it('15인 명단에 있던 만료 선수가 FA로 옮기고 생긴 한 자리를 AI가 사용한다', () => {
    const ctx = setup();
    const who = club(ctx, 'DET').players[0];
    const next = runSummer(ctx, { type: 'delegate' });
    const current = club(next, 'DET');
    expect(current.draftRights).toHaveLength(0);
    expect(current.players).toHaveLength(15);
    const arrived = current.players.find((p) => p.rookieMeta?.prospectId === holding(2).prospect.id)!;
    expect(arrived).toMatchObject({
      age: 22,
      contractEndYear: 2031,
      salary: rightsSalary(holding(2), cba),
      rookieMeta: { entryYear: 2027, draftYear: 2024, yearsPro: 0 },
    });
    expect(current.payroll).toBe(current.players.reduce((n, p) => n + p.salary, current.deadCap));
    expect(next.freeAgents.find((p) => p.careerId === who.id)).toBeTruthy();
    expect(club(next).draftRights).toHaveLength(2);
    expect(club(next).players).toHaveLength(14);
    expect(club(ctx, 'DET').draftRights).toHaveLength(1);
  });
  it('구단이 정한 순서대로 무방출 합류를 시도하고 실패 사유와 서머리그 참가를 남긴다', () => {
    const ctx = setup();
    const selected = cast(cast(ctx, second), priority);
    expect(selected.offseason.summer!.arrivalOrder).toEqual([second, priority]);
    expect(club(selected)).toEqual(club(ctx));
    const restored = JSON.parse(JSON.stringify(selected)) as SummerContext;
    const next = runSummer(restored, { type: 'delegate' });
    const team = club(next);
    expect(team.players).toHaveLength(15);
    expect(team.draftRights!.map((r) => r.prospect.id)).toEqual([priority]);
    expect(team.deadCap).toBe(0);
    const s = next.offseason.summer!;
    expect(s.arrivals).toMatchObject([
      { id: second, status: 'signed' },
      { id: priority, status: 'full' },
    ]);
    const member = s.squads.BOS.find((m) => m.player.rookieMeta?.prospectId === second);
    expect(member?.origin).toBe('rookie');
    expect(teamsAt(next, second)).toBe(1);
  });
  it('예약 취소·순서 변경·외부 구단 요청 차단과 위임 시 명시적 선택 보존', () => {
    const ctx = setup(2);
    expect(() => cast(ctx, holding(2).prospect.id)).toThrow(/보유/);
    const first = cast(ctx, second);
    const gone = cast(first, second);
    expect(gone.offseason.summer!.arrivalOrder).toEqual([]);
    const finish = runSummer(gone, { type: 'all' });
    expect(club(finish).draftRights).toHaveLength(2);
    const confirmed = runSummer(cast(gone, priority), { type: 'delegate' });
    expect(club(confirmed).draftRights!.map((v) => v.prospect.id)).toEqual([second]);
    expect(() => cast({ ...ctx, ...confirmed }, second)).toThrow(/옵션/);
  });
  it('빈자리가 없으면 전원 보유하고 한 건도 강제 방출하지 않는다', () => {
    const ctx = cast(setup(0), priority);
    const next = runSummer(ctx, { type: 'delegate' });
    for (const team of ['BOS', 'DET']) {
      const before = club(ctx, team);
      expect(club(next, team).players.map((p) => p.id)).toEqual(before.players.map((p) => p.id));
      expect(club(next, team).draftRights).toEqual(before.draftRights);
    }
    expect(next.offseason.summer!.arrivals).toMatchObject([{ id: priority, status: 'full' }]);
  });
  it('서머리그 전체를 위임하면 선택하지 않은 보유권도 평가하되 심한 부상은 유보한다', () => {
    const ctx = setup(2);
    club(ctx).draftRights![0].reports[2].injured = true;
    const next = runSummer(ctx, { type: 'all' });
    expect(club(next).draftRights!.map((r) => r.prospect.id)).toEqual([priority]);
    expect(teamsAt(next, second)).toBe(1);
  });
});
function teamsAt(next: ReturnType<typeof runSummer>, id: string) {
  return next.teams.flatMap((t) => t.players).filter((p) => p.rookieMeta?.prospectId === id).length;
}
