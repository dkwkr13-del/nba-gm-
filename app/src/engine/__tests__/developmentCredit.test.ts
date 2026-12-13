import { describe, expect, it } from 'vitest';
import type { SeasonHistoryRecord, PlayerSeasonStats } from '../../types/game';
import { useGameStore } from '../../store/gameStore';
import { preparePlayer } from '../playerGrowth';
import { rolloverToNextSeason, prospectToPlayer } from '../offseasonEngine';
import { updateEmployment } from '../employment';

async function boot() {
  await useGameStore
    .getState()
    .selectTeam('BOS', false, undefined, { name: '이서준', age: 39, philosophy: '육성' });
  return useGameStore.getState();
}
describe('성장 결산 시점의 단장', () => {
  it('만료 계약도 결산 당시 성장에 포함하고 연령 초과나 이번 지명자는 빼며 흩어지는 선수의 기록을 남긴다', async () => {
    const state = await boot();
    const team = state.teams.find((t) => t.id === 'BOS')!;
    const players = Array.from({ length: 24 }, (_, i) => {
      const p = preparePlayer(
        {
          ...structuredClone(team.players[0]),
          id: 'youth-' + i,
          age: i === 22 ? 25 : 20,
          ovr: 65,
          developmentProfile: undefined,
          contractEndYear: 2027,
          isExpiring: true,
          salarySchedule: undefined,
        },
        'test'
      );
      p.developmentProfile!.hidden.peak = 92;
      p.developmentProfile!.hidden.work = 95;
      return p;
    });
    players.push(prospectToPlayer(state.upcomingDraftClass[0], team.id, 1, 2027, 12e6));
    const stats = Object.fromEntries(
      players.map((p) => [p.id, { gp: 82, min: 82 * 35 } as PlayerSeasonStats])
    );
    const r = rolloverToNextSeason([{ ...team, players }], [], state.cba, 2027, stats);
    const changed = r.freeAgents.filter((p) => p.ovr >= 67 && p.age <= 25);
    expect(changed.length).toBeGreaterThan(0);
    expect(r.growth).toHaveLength(changed.length);
    for (const p of changed)
      expect(r.growth).toContainEqual({
        club: 'BOS',
        gm: state.jobs!.user,
        id: p.careerId,
        name: p.name,
        age: p.age,
        before: 65,
        after: p.ovr,
      });
  });
  it('리그 전체가 성장할 때 평균과 같은 구단에 평판을 자동 적립하지 않고 팀별 실적은 그대로 센다', async () => {
    const s = await boot(),
      jobs = structuredClone(s.jobs!);
    const growth = s.teams.flatMap((team) => {
      const n = ({ BOS: 3, LAL: 4, MIA: 6, DEN: 1, CLE: 1 } as Record<string, number>)[team.id] ?? 3;
      return Array.from({ length: n }, (_, i) => ({
        club: team.id,
        gm: jobs.posts[team.id].gm,
        id: team.id + i,
        name: '루키',
        age: 22,
        before: 67,
        after: 69,
      }));
    });
    expect(growth.length).toBe(90);
    const hist = { season: s.season } as SeasonHistoryRecord;
    const prev = { ...s, currentDate: '2027-06-25', seasonHistory: [hist] };
    jobs.through = '2027-06-30';
    const x = updateEmployment(prev, {
      ...prev,
      currentDate: jobs.through,
      jobs,
      seasonHistory: [{ ...hist, growth }],
    }).jobs!;
    for (const [club, n, bonus] of [
      ['BOS', 3, 0],
      ['LAL', 4, 1],
      ['MIA', 6, 2],
      ['CLE', 1, 0],
    ] as const) {
      const id = x.posts[club].gm!;
      expect(x.people[id].terms[0].developed).toBe(n);
      expect(x.people[id].reputation - s.jobs!.people[id].reputation).toBe(bonus);
    }
  });
  it('유망주의 시즌 결산을 한 번 반영하고 단장 공석과 직후의 10월 선임에 점수를 넘기지 않는다', async () => {
    const s = await boot();
    const j = s.jobs!,
      gm = j.user;
    const hist = { season: s.season } as SeasonHistoryRecord;
    const prev = { ...s, currentDate: '2027-06-25', seasonHistory: [hist] };
    const row = { club: 'BOS', id: 'prospect1', name: '서준', age: 23, before: 71, after: 74, gm };
    const growth = [
      row,
      { ...row, id: 'prospect2' },
      { ...row, id: 'prospect3' },
      { ...row, club: 'MEM', id: 'prospect4', gm: null },
    ];
    const next = { ...prev, currentDate: '2027-06-30', seasonHistory: [{ ...hist, growth }] };
    const jobs = structuredClone(j);
    jobs.through = next.currentDate;
    const x = updateEmployment(prev, { ...next, jobs }).jobs!;
    expect(x.people[gm].terms[0].developed).toBe(3);
    expect(x.people[gm].reputation).toBe(j.people[gm].reputation + 2);
    expect(x.people[x.posts.MEM.gm!].terms[0].developed).toBe(0);
    const copy = { ...next, jobs: x };
    const twice = updateEmployment(copy, {
      ...copy,
      seasonHistory: structuredClone(copy.seasonHistory),
    }).jobs!;
    expect(twice.people[gm].terms[0].developed).toBe(3);
    const teams = structuredClone(s.teams);
    const p = teams.find((t) => t.id === 'BOS')!.players[0];
    p.age = 23;
    p.ovr += 3;
    const camp = updateEmployment(copy, { ...copy, currentDate: '2027-10-01', teams }).jobs!;
    expect(camp.people[gm].terms[0].developed).toBe(3);
  });
});
