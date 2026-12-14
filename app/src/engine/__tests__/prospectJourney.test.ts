import { describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { mergeSeasonIntoCareerStats } from '../awardsEngine';
import { createInitialDeadlineMarketState, createWaiverEntry } from '../deadlineMarketEngine';
import { departedPros, journeyIndex, pendingPros } from '../prospectJourney';
import type { DraftProspect, FreeAgent, Player, PlayerSeasonStats } from '../../types/game';

function game() {
  const s = useGameStore.getInitialState();
  const team = structuredClone(s.teams[0]);
  const p: Player = {
    ...team.players[0],
    id: 'pro-a',
    name: '같은 이름',
    rookieMeta: {
      draftPick: 61,
      yearsPro: 0,
      draftYear: 2027,
      prospectId: 'a',
      careerId: 'pro-a',
      trueCeiling: 98,
    } as Player['rookieMeta'],
  };
  team.players = [p];
  const stats: PlayerSeasonStats = {
    playerId: p.id,
    name: p.name,
    pos: p.pos,
    teamId: team.id,
    gp: 30,
    min: 720,
    pts: 300,
    reb: 121,
    ast: 86,
    stl: 30,
    blk: 10,
    fgm: 120,
    fga: 240,
    tpa: 80,
    tpm: 32,
    starts: 4,
    stints: [
      { teamId: 'LAL', first: '2027-11-01', last: '2027-11-25', gp: 10, pts: 100, min: 240 },
      { teamId: team.id, first: '2027-12-01', last: '2027-12-20', gp: 20, pts: 200, min: 480 },
    ],
  };
  return {
    s: {
      ...s,
      seasonStartYear: 2027,
      teams: [team],
      playerStats: { [p.id]: stats },
      careerStats: {},
      seasonHistory: [],
      freeAgents: [] as FreeAgent[],
    },
    p,
    team,
    stats,
  };
}
describe('장기 관찰 선수가 아마추어 리그를 떠난 뒤의 실제 진로', () => {
  it('이적 전후 성적은 한 줄로 합산하고 결산 전과 후가 겹치지 않는다', () => {
    const { s, p } = game();
    const live = journeyIndex(s).get('a')!;
    expect(live).toMatchObject({ status: 'standard', club: 'BOS', playerId: p.id, gp: 30, points: 300 });
    expect(live.seasons[0]).toMatchObject({
      teams: ['LAL', 'BOS'],
      year: 2027,
      gp: 30,
      minutes: 720,
      starts: 4,
      live: true,
    });
    const result = mergeSeasonIntoCareerStats({}, s.playerStats, s.teams, null, 'BOS', null, null, [], 2027);
    const archived = journeyIndex({ ...s, careerStats: result }).get('a')!;
    expect(archived.seasons).toHaveLength(1);
    expect(archived.seasons[0].live).toBeFalsy();
    expect(archived.gp).toBe(30);
    expect(archived.rings).toBe(1);
    const second = journeyIndex({ ...s, careerStats: result, seasonStartYear: 2028 }).get('a')!;
    expect(second.seasons.map((r) => r.year)).toEqual([2028, 2027]);
    expect(second.gp).toBe(60);
    expect(JSON.stringify(second)).not.toMatch(/trueCeiling|potential|evaluation/);
  });
  it('미지명 FA, 투웨이 G리그, 해외 보유권과 은퇴자를 이름이 아닌 ID로 연결한다', () => {
    const { s, p, team } = game();
    p.isTwoWay = true;
    p.gLeagueAssigned = true;
    p.gLeagueStats = { year: 2027, gp: 13, ppg: 21, apg: 3, rpg: 6, fgPct: 0.44, nbaAdjPpg: 12.6 };
    team.draftRights = [
      {
        year: 2027,
        pick: 41,
        playerDecision: false,
        prospect: { id: 'c', name: p.name } as DraftProspect,
        reports: [{ year: 2028, role: '주전', points: 14, dominant: true, injured: false }],
      },
    ];
    s.freeAgents.push({
      ...p,
      id: 'market',
      careerId: 'pro-b',
      rookieMeta: { ...p.rookieMeta!, prospectId: 'b', careerId: 'pro-b' },
    } as unknown as FreeAgent);
    const map = journeyIndex(s);
    expect(map.get('a')).toMatchObject({ status: 'twoWay', affiliate: { gp: 13, points: 21 } });
    expect(map.get('b')).toMatchObject({ status: 'free', playerId: 'pro-b', gp: 0 });
    expect(map.get('c')).toMatchObject({
      status: 'rights',
      club: 'BOS',
      foreign: [{ year: 2028, points: 14 }],
    });
    const stats = mergeSeasonIntoCareerStats({}, s.playerStats, s.teams, null, null, null, null, [], 2027);
    stats[p.id].retiredSeason = '2035-36';
    const later = journeyIndex({
      ...s,
      teams: [],
      careerStats: stats,
      playerStats: {},
      seasonStartYear: 2036,
    });
    expect(later.get('a')).toMatchObject({ status: 'retired', retired: '2035-36', gp: 30 });
    expect(later.get('c')).toBeUndefined();
  });
  it('결산 직전 심사 중인 방출 선수의 첫 시즌도 동명이인과 구분하고 확정한다', () => {
    const { s, p, team, stats } = game();
    const twin = {
      ...p,
      id: 'other',
      rookieMeta: { ...p.rookieMeta!, prospectId: 'other', careerId: 'other' },
    };
    team.players = [twin];
    const deadlineMarket = createInitialDeadlineMarketState([team], team.id, '2027-28', '2028-04-11', 2027);
    deadlineMarket.waiverWire.push(createWaiverEntry(team, p, '2028-04-10', 'waived'));
    const current = { ...s, deadlineMarket };
    expect(journeyIndex(current).get('a')).toMatchObject({ status: 'waivers', gp: 30 });
    const careerStats = mergeSeasonIntoCareerStats(
      {},
      s.playerStats,
      s.teams,
      null,
      null,
      null,
      null,
      pendingPros(deadlineMarket).map((v) => v.player),
      2027
    );
    expect(careerStats[p.id].route?.[0]).toMatchObject({ year: 2027, gp: 30, minutes: stats.min });
    expect(careerStats[twin.id].route).toBeUndefined();
    deadlineMarket.waiverWire[0].status = 'cleared';
    deadlineMarket.buyoutMarket.push({
      id: 'bo',
      player: p,
      prevTeamId: team.id,
      prevTeamAbbr: team.abbr,
      previousSalary: p.salary,
      forgivenAmount: 0,
      buyoutDate: '2028-04-10',
      playoffEligible: false,
      interestTeamIds: [],
      status: 'available',
    });
    expect(journeyIndex({ ...current, careerStats }).get('a')).toMatchObject({ status: 'buyout', gp: 30 });
    deadlineMarket.buyoutMarket[0].status = 'signed';
    expect(pendingPros(deadlineMarket)).toHaveLength(0);
  });
  it('방출 심사와 일반 FA 시장에서 같은 무출장 선수의 전 소속을 보존하되 계약권 정보는 건드리지 않는다', () => {
    const { s, p, team } = game();
    team.players = [];
    const deadlineMarket = createInitialDeadlineMarketState([team], team.id, '2027-28', '2028-04-11', 2027);
    p.availability = { year: 2027, incidents: 1, missed: 7, major: 0, recurrence: 0 };
    const entry = createWaiverEntry(team, p, '2028-04-10', 'waived');
    deadlineMarket.waiverWire.push(entry);
    const history = (freeAgents: FreeAgent[]) =>
      mergeSeasonIntoCareerStats(
        {},
        {},
        s.teams,
        null,
        null,
        null,
        null,
        departedPros({ deadlineMarket, freeAgents }),
        2027
      );
    expect(history([])[p.id]).toMatchObject({ gp: 0, absences: 7, lastTeamId: team.id });
    entry.status = 'cleared';
    const agent = {
      ...p,
      id: 'fa-' + p.id,
      careerId: p.id,
      expectedDeal: 'minimum',
      askingSalary: 1,
      note: '',
    };
    expect(history([agent])[p.id]).toMatchObject({ gp: 0, absences: 7, lastTeamId: team.id });
    expect(agent).not.toHaveProperty('prevTeamId');
  });
  it('선수가 어느 시장에도 남지 않아도 출전 당시 ID로 시즌을 보존한다', () => {
    const { s, p, stats } = game();
    const registered = { ...stats, prospectId: 'a', draftYear: 2027 };
    const careerStats = mergeSeasonIntoCareerStats(
      {},
      { [p.id]: registered },
      [],
      null,
      null,
      null,
      null,
      [],
      2027
    );
    expect(careerStats[p.id].route?.[0]?.gp).toBe(30);
    expect(journeyIndex({ ...s, teams: [], careerStats }).get('a')).toMatchObject({
      status: 'unlisted',
      gp: 30,
    });
  });
  it('집계만 남은 예전 저장에서는 과거 시즌을 생성하거나 시장 이탈을 은퇴 처리하지 않는다', () => {
    const { s } = game();
    const stats = mergeSeasonIntoCareerStats({}, s.playerStats, s.teams, null, null, null, null, []);
    const map = journeyIndex({ ...s, teams: [], careerStats: stats, playerStats: {}, seasonStartYear: 2032 });
    expect(map.get('a')).toMatchObject({ status: 'unlisted', gp: 30, seasons: [] });
  });
});
