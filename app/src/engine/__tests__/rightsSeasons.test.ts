import { useGameStore } from '../../store/gameStore';
import { changeDesk, publishWire } from '../newsWire';
import { describe, it, expect } from 'vitest';
import { createInitialScoutingState } from '../scoutingEngine';
import { advanceWorld, eligibleClass, nextWorldClass, startWorld } from '../prospectWorld';
import { generateClass } from '../draftClass';
import { advanceRights, releaseExpiredRights, eligibleForStash, bringOver } from '../draftStash';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';

const league = data as unknown as LeagueDataFile;
const original = generateClass(2027, 'rights-teams');
const p = original.find(eligibleForStash)!;
const teams: Team[] = [
  {
    ...league.teams[0],
    players: [],
    draftRights: [{ year: 2027, prospect: p, pick: 22, playerDecision: true, reports: [] }],
  },
];
const pool = generateClass(2028, 'rights-teams');

describe('지명 뒤 해외에서 뛰는 선수의 실제 기록', () => {
  it('세 시즌 연속 해외 소속팀의 경기·평가·나이를 이어가고 4년차에만 재참가한다', () => {
    let s = startWorld(createInitialScoutingState(original, 2027), original);
    let clubs = structuredClone(teams);
    advanceWorld(s, original, '2027-06-25');
    for (const year of [2028, 2029, 2030]) {
      const group = nextWorldClass(s, year, 'rights-teams');
      expect(group.some((a) => a.id === p.id)).toBe(false);
      s = startWorld(createInitialScoutingState(group, year, s), group, s, undefined, clubs);
      const w = s.world!;
      const a = w.members[p.id];
      expect(a).toMatchObject({ year: 0, stage: 'rights', rightsClub: clubs[0].id, rightsYear: 2027 });
      expect(
        w.events.some((e) => e.id === p.id && ['조기 참가', '참가 선언', '참가 확정'].includes(e.kind))
      ).toBe(false);
      expect(w.clubs[a.club].league).toMatch(/^(asia|europe|nbl|global)$/);
      expect(a.player.age).toBe(p.age + (year - 2027));
      expect(s.reports[p.id]).toBeUndefined();
      expect(eligibleClass(s, [p])).toEqual([]);
      expect(
        Object.values(w.clubs)
          .flatMap((c) => c.roster)
          .filter((id) => p.id === id)
      ).toHaveLength(1);
      advanceWorld(s, group, year + '-06-25');
      const games = w.fixtures.filter((f) => f.reserves?.[p.id]?.[0]);
      expect(games.length).toBeGreaterThan(0);
      expect(a.stats.gp).toBe(games.length);
      expect(a.stats.pts).toBe(games.reduce((n, g) => n + g.reserves![p.id][1], 0));
      clubs = advanceRights(clubs, year, w);
      const r = clubs[0].draftRights![0];
      expect(r.reports.at(-1)).toMatchObject({
        year,
        gp: a.stats.gp,
        club: w.clubs[a.club].name,
        totalMin: a.stats.min,
        totalReb: a.stats.reb,
        totalAst: a.stats.ast,
        missed: a.stats.missed,
        points: Math.round((a.stats.pts * 10) / a.stats.gp) / 10,
      });
      if(!r.reports.at(-1)!.injured) expect(r.prospect.developmentProfile?.history[0].date).toBe(year + '-06-25');
      expect(r.prospect.potential).toBe(p.potential);
      expect(r.prospect.age).toBe(a.player.age);
      expect(advanceRights(clubs, year, w)).toEqual(clubs);
    }
    const next = releaseExpiredRights(clubs, nextWorldClass(s, 2031, 'rights-teams'), 2030, clubs[0].id);
    expect(next.prospects.filter((a) => a.id === p.id)).toHaveLength(1);
    const fresh = startWorld(
      createInitialScoutingState(next.prospects, 2031, s),
      next.prospects,
      s,
      undefined,
      next.teams
    );
    const w = fresh.world!;
    expect(w.members[p.id]).toMatchObject({
      year: 2031,
      stage: 'confirmed',
      player: { age: p.age + 4, reentry: true },
    });
    const history = w.history[p.id].years;
    expect(history.map((v) => v.year)).toEqual([2027, 2028, 2029, 2030]);
    expect(history.slice(1).every((v) => v.destination?.includes(clubs[0].id) && v.stats.gp)).toBe(true);
    expect(w.events.filter((e) => e.id === p.id && e.kind === '보유권 만료')).toHaveLength(1);
    expect(w.events.some((e) => e.id === p.id && e.kind === '조기 참가')).toBe(false);
    expect(teams[0].draftRights![0].reports).toHaveLength(0);
  });
  it('해외 보유 선수 기사는 실제 첫 5경기 기준으로 한 번 발행하고 교차 취재에도 중복 파견을 권하지 않는다', async () => {
    await useGameStore.getState().selectTeam('BOS');
    const state = useGameStore.getState();
    const s = startWorld(createInitialScoutingState(pool, 2028), pool, null, undefined, teams);
    const board = s.world!;
    board.watch = [p.id];
    const before = { ...state, currentDate: board.from, scouting: structuredClone(s) };
    const a = board.members[p.id];
    for (const f of [...board.fixtures]) {
      advanceWorld(s, pool, f.date);
      if (a.stats.gp === 5) break;
    }
    const scene = { ...before, currentDate: board.through, scouting: s };
    const wire = publishWire(before, scene);
    const c = wire.cards.find((v) => v.id === 'form/2028/' + p.id)!;
    expect(c).toMatchObject({ scope: 'BOS', date: board.through, subject: p.id });
    expect(c.body).toContain((a.stats.min / 5).toFixed(1) + '분');
    const follow = changeDesk({ ...scene, wire }, { type: 'ask', route: 'cross', id: c.id });
    const reply = follow.wire!.pending.at(-1)!.article;
    expect(reply.body).toContain(board.clubs[a.club].name);
    expect(reply.body).toContain(a.rightsClub + ' 보유');
    expect(reply.body).not.toContain('파견 비용');
    const again = publishWire({ ...scene, wire }, { ...scene, wire, scouting: structuredClone(s) });
    expect(again.cards.filter((v) => v.id === c.id)).toHaveLength(1);
  });
  it('선수가 오래 결장한 시즌에는 득점을 지어내지 않고 성장과 자동 합류를 보류한다', () => {
    const s = startWorld(createInitialScoutingState(pool, 2028), pool, null, undefined, teams);
    const a = s.world!.members[p.id];
    expect(a).toBeDefined();
    a.returnOn = '2028-05-20';
    advanceWorld(s, pool, '2028-06-25');
    const [team] = advanceRights(teams, 2028, s.world);
    expect(team.draftRights![0].reports[0]).toMatchObject({
      gp: 0,
      points: 0,
      injured: true,
      dominant: false,
      role: '벤치',
    });
    expect(team.draftRights![0].prospect).toMatchObject({ age: p.age + 1, ovr: p.ovr });
    const player = bringOver(team, p.id, 2028, league.cba);
    expect(player?.rookieMeta).toMatchObject({ draftYear: 2027, entryYear: 2028, prospectId: p.id });
    const next = generateClass(2029, 'rights-teams');
    const after = startWorld(createInitialScoutingState(next, 2029, s), next, s, undefined, [team]);
    expect(after.world!.members[p.id]).toBeUndefined();
    expect(after.world!.history[p.id].years[0].stats.gp).toBe(0);
  });
  it('시즌이 끝난 뒤 불러온 구판의 보유권에 가상의 경기 기록을 붙이지 않는다', () => {
    const s = startWorld(createInitialScoutingState(pool, 2028), pool, null, '2028-04-30', teams);
    advanceWorld(s, pool, '2028-06-25');
    expect(s.world!.members[p.id]).toBeUndefined();
    expect(advanceRights(teams, 2028, s.world)).toEqual(advanceRights(teams, 2028));
  });
});
