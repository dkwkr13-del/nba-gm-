import { it, expect, describe } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile } from '../../types/game';
import { runDraftLottery } from '../draftOrder';
import { runPicks } from '../draftNight';
import { openingClass } from '../draftClass';
import { decideOptions, dueOptions } from '../rookieOptions';
import { rolloverToNextSeason } from '../offseasonEngine';
import { newSummer, openSummerGame, finishSummerRound, invitations, summerStats } from '../summer';
import { runSummer, type SummerContext } from '../summerFlow';
import { simLiveToEnd, simLiveToQuarterEnd, stepLivePossession } from '../liveMatchEngine';
import { closeCamp, rosterDecision, slots } from '../summerDeals';

const league = data as unknown as LeagueDataFile;
const { cba, teams } = league;
function afterDraft(): SummerContext {
  const base = { teams, scouting: null, userTeamId: 'BOS', currentDate: '2027-06-25', cba };
  const off = runDraftLottery(teams, 2027, openingClass(league.draft2027, 'summer-1'));
  const done = runPicks(base, off, 'remaining')!;
  done.offseason.summer = newSummer(done.offseason, 'BOS');
  return {
    ...base,
    teams: done.teams,
    freeAgents: [...league.freeAgents, ...done.released],
    offseason: done.offseason,
    playerStats: {},
  };
}
const next = (ctx: SummerContext, cmd: Parameters<typeof runSummer>[1]) => ({
  ...ctx,
  ...runSummer(ctx, cmd),
});
describe('서머리그', () => {
  it('동시에 최대 네 명 초청, 24시간 이내 급여·방출·선점 없이 경쟁하고 대체 초청 가능', () => {
    let ctx = afterDraft();
    const before = ctx.teams;
    for (const p of ctx.offseason.availableProspects.slice(0, 4))
      ctx = next(ctx, { type: 'invite', role: 'rotation', id: p.id });
    expect(() =>
      next(ctx, { type: 'invite', role: 'reserve', id: ctx.offseason.availableProspects[4].id })
    ).toThrow();
    for (let i = 1; i <= 4; i++) {
      ctx = next(ctx, { type: 'next' });
      const s = ctx.offseason.summer!;
      expect(s.market.hour).toBe(i * 6);
      expect(ctx.teams).toEqual(before);
      expect(invitations(s, 'BOS').length).toBeLessThanOrEqual(4);
      if (i < 4 && invitations(s, 'BOS').length < 4) {
        const p = ctx.offseason.availableProspects.find(
          (p) => !s.market.winners[p.id] && !s.market.bids[p.id]?.some((b) => b.team === 'BOS')
        );
        if (p) ctx = next(ctx, { type: 'invite', id: p.id, role: 'rotation' });
      }
    }
    const s = ctx.offseason.summer!;
    expect(s.phase).toBe('options');
    expect(Object.values(s.market.bids).some((list) => list.length > 1)).toBe(true);
    for (const t of teams) expect(invitations(s, t.id).length).toBeLessThanOrEqual(4);
    if (dueOptions(ctx.teams.find((t) => t.id === 'BOS')!, 2027).length)
      expect(() => next(ctx, { type: 'next' })).toThrow(/옵션/);
  });
  it('같은 경기의 직접·자동 진행 일치, 도중 저장과 3차전 복원, 75경기와 48시간 정산', () => {
    let ctx = next(next(afterDraft(), { type: 'delegate' }), { type: 'delegate' });
    const initial = ctx.teams.flatMap((t) =>
      t.players.map((p) => [p.id, p.twoWayGames, p.rookieMeta?.trueCeiling])
    );
    const live = openSummerGame(ctx.offseason.summer!, ctx.teams);
    expect(live.clockSec).toBe(600);
    const one = simLiveToQuarterEnd(stepLivePossession(live));
    const finish = simLiveToEnd(JSON.parse(JSON.stringify(one)));
    expect(finish).toEqual(simLiveToEnd(live));
    ctx = next(ctx, { type: 'round', live: finish });
    const s = ctx.offseason.summer!;
    finishSummerRound(s, ctx.teams, finish);
    expect(s.games).toHaveLength(15);
    ctx = next(next(ctx, { type: 'next' }), { type: 'next' });
    const restored = next(JSON.parse(JSON.stringify(ctx)), { type: 'delegate' });
    ctx = next(ctx, { type: 'delegate' });
    const end = ctx.offseason.summer!;
    expect(JSON.parse(JSON.stringify(end))).toEqual(JSON.parse(JSON.stringify(restored.offseason.summer)));
    expect(end.phase).toBe('priority');
    expect(end.games).toHaveLength(75);
    for (const { player, origin } of Object.values(end.squads).flat()) {
      if (origin === 'guest') continue;
      const stats = summerStats(end, player.id);
      if (!stats.gp) continue;
      const sample = player.developmentProfile?.summer;
      expect(sample?.year).toBe(end.year);
      expect(sample?.games).toBe(stats.gp);
      expect(sample!.points / sample!.games).toBeCloseTo(stats.pts, 1);
      const held = ctx.teams.flatMap((t) => t.players).find((p) => p.id === player.id);
      if (held) expect(held.developmentProfile?.summer).toEqual(sample);
    }
    const medical = end.events.filter((e) => /발목 인대 손상|허벅지 근육 긴장/.test(e.message));
    expect(medical.length).toBeGreaterThan(0);
    for (const event of medical) {
      const p = end.squads[event.team].find((v) => v.player.id === event.playerId)!.player;
      const site = event.message.includes('발목') ? 'ankle' : 'thigh';
      expect(p.injurySites?.[site]?.cases).toBeGreaterThan(0);
      const held = ctx.teams.find((t) => t.id === event.team)?.players.find((v) => v.id === p.id);
      if (held) expect(held.injurySites).toEqual(p.injurySites);
    }
    expect(new Set(end.games.map((g) => g.gameId)).size).toBe(75);
    for (const t of teams)
      expect(end.games.filter((g) => [g.homeTeamId, g.awayTeamId].includes(t.id))).toHaveLength(5);
    for (const g of end.games) {
      for (const box of [g.homeBox, g.awayBox]) {
        expect(box.reduce((v, b) => v + b.min, 0)).toBe(200 + 10 * (g.homeQuarters.length - 4));
        for (const b of box) expect(g.shots.filter((sh) => sh.playerId === b.playerId)).toHaveLength(b.fga);
      }
    }
    expect(
      ctx.teams.flatMap((t) => t.players.map((p) => [p.id, p.twoWayGames, p.rookieMeta?.trueCeiling]))
    ).toEqual(initial);
    expect(end.mvp).toBeTruthy();
    expect(summerStats(end, end.mvp!).gp).toBeGreaterThanOrEqual(3);
    const count = ctx.freeAgents.length;
    for (let i = 1; i <= 4; i++) {
      ctx = next(ctx, { type: 'next' });
      expect(ctx.offseason.summer?.hours).toBe(i * 12);
      if (i < 4) expect(ctx.freeAgents).toHaveLength(count);
    }
    const st = ctx.offseason.summer!;
    expect(st.phase).toBe('complete');
    closeCamp(st, ctx.teams, ctx.cba, ctx.freeAgents, null);
    const ids = [...ctx.teams.flatMap((t) => t.players), ...ctx.freeAgents]
      .map((p) => p.rookieMeta?.prospectId)
      .filter(Boolean);
    for (const p of ctx.offseason.availableProspects) expect(ids.filter((v) => v === p.id)).toHaveLength(1);
    for (const t of ctx.teams) {
      const size = slots(t);
      expect(size.camp).toBe(0);
      expect(size.standard).toBeLessThanOrEqual(15);
      expect(size.twoWay).toBeLessThanOrEqual(3);
      expect(t.payroll).toBe(t.players.reduce((v, p) => v + (p.isTwoWay ? 0 : p.salary), t.deadCap));
    }
    expect(ctx.cba.salaryCap).toBe(Math.round(cba.salaryCap * 1.07));
  });
  it('투웨이 파견과 복귀는 정원 보존, 복귀 후 적응 3경기', () => {
    const ctx = next(afterDraft(), { type: 'all' });
    const s = ctx.offseason.summer!;
    const team = ctx.teams.find((t) =>
      t.players.some((p) => p.isTwoWay && !p.injury && s.squads[t.id].some((m) => m.player.id === p.id))
    )!;
    const id = team.players.find(
      (p) => p.isTwoWay && !p.injury && s.squads[team.id].some((m) => m.player.id === p.id)
    )!.id;
    const size = slots(team);
    rosterDecision(s, team, id, 'assign', ctx.cba, ctx.freeAgents);
    expect(slots(team)).toEqual(size);
    rosterDecision(s, team, id, 'recall', ctx.cba, ctx.freeAgents);
    expect(team.players.find((p) => p.id === id)?.gLeagueAdaptationGames).toBe(3);
  });
  it('FA 기간에 산하팀으로 배정한 투웨이의 정규 전환은 해당 날짜에 배정을 종료한다', () => {
    const ctx = next(afterDraft(), { type: 'all' });
    const s = ctx.offseason.summer!;
    const team = ctx.teams.find((t) =>
      t.players.some((p) => p.isTwoWay && !p.injury && s.squads[t.id].some((m) => m.player.id === p.id))
    )!;
    const id = team.players.find(
      (p) => p.isTwoWay && !p.injury && s.squads[team.id].some((m) => m.player.id === p.id)
    )!.id;
    team.players = team.players.filter((p, i) => p.id === id || i < 13);
    team.payroll = team.players.reduce((n, p) => n + (p.isTwoWay ? 0 : p.salary), team.deadCap);
    team.hardCap = null;
    const a = next(
      { ...ctx, userTeamId: team.id, currentDate: '2027-07-06' },
      { type: 'roster', id, action: 'assign' }
    );
    const b = next({ ...a, currentDate: '2027-07-09' }, { type: 'roster', id, action: 'standard' });
    const target = b.teams.find((t) => t.id === team.id)!;
    expect(target.players.find((p) => p.id === id)).toMatchObject({
      isTwoWay: false,
      gLeagueAssigned: false,
    });
    expect(target.affiliateLog?.entries).toMatchObject([
      { opened: '2027-07-06', closed: '2027-07-09', kind: 'twoWay', reason: '정규 전환', games: 0 },
    ]);
    expect(a.teams.find((t) => t.id === team.id)!.affiliateLog?.entries[0].closed).toBeUndefined();
    expect(target.players.find((p) => p.id === id)?.contractHistory?.at(-1)?.date).toBe('2027-07-09');
  });
  it('옵션 거절은 UFA, 행사한 연봉은 한 번만 반영', () => {
    const t = teams.find((t) => dueOptions(t, 2027).length)!;
    const { player, option } = dueOptions(t, 2027)[0];
    for (const decision of ['exercise', 'decline'] as const) {
      const voted = decideOptions(
        [t],
        2027,
        cba,
        t.id,
        Object.fromEntries(dueOptions(t, 2027).map((row) => [row.player.id, decision]))
      );
      const r = rolloverToNextSeason(voted, [], cba, 2027);
      const p = r.teams[0].players.find((v) => v.id === player.id);
      if (decision === 'exercise') expect(p?.salary).toBe(option.salary);
      else {
        expect(p).toBeUndefined();
        expect(r.freeAgents.find((f) => f.name === player.name)).toMatchObject({
          isRfa: false,
          qoExtended: false,
          declinedOptionLimit: option.salary,
        });
        expect(r.teams[0].deadCap).toBe(0);
      }
    }
  });
});
