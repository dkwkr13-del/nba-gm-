import { describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { mergeSeasonIntoCareerStats } from '../awardsEngine';
import { journeyIndex } from '../prospectJourney';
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
  it('집계만 남은 예전 저장에서는 과거 시즌을 생성하거나 시장 이탈을 은퇴 처리하지 않는다', () => {
    const { s } = game();
    const stats = mergeSeasonIntoCareerStats({}, s.playerStats, s.teams, null, null, null, null, []);
    const map = journeyIndex({ ...s, teams: [], careerStats: stats, playerStats: {}, seasonStartYear: 2032 });
    expect(map.get('a')).toMatchObject({ status: 'unlisted', gp: 30, seasons: [] });
  });
});
