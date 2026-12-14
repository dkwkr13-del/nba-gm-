import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import type {
  Player,
  Team,
  FreeAgent,
  DraftArchive,
  PlayerSeasonStats,
  LeagueDataFile,
} from '../../types/game';
import {
  gameRisk,
  drawInjury,
  summerHealth,
  retirementRisk,
  retires,
  leavesMarket,
  emptyAvailability,
} from '../wellness';
import { applyPostGameFatigueAndMedical, applyRehabProtocolToPlayer } from '../medicalEngine';
import { getAvailableRotation, hardshipPlayer } from '../rotation';
import { computeSeasonAwards, mergeSeasonIntoCareerStats } from '../awardsEngine';
import { detailFor, preparePlayer, seasonGrowth } from '../playerGrowth';
import { bidBudget, campReserve } from '../aiFinance';
import { draftOutcomes, seasonReport } from '../seasonReport';
import { createLiveMatchSession, stepLivePossession } from '../liveMatchEngine';

const d = data as unknown as LeagueDataFile,
  c = d.cba;
const team = (i = 0): Team => ({
  ...structuredClone(d.teams[i]),
  wins: 46,
  losses: 36,
  pointsFor: 9300,
  pointsAgainst: 9100,
});
const person = (): Player =>
  preparePlayer({
    ...team().players[2],
    age: 21,
    ovr: 66,
    injury: null,
    isTwoWay: false,
    rookieMeta: {
      draftYear: 2027,
      draftPick: 4,
      prospectId: 'player4',
      yearsPro: 0,
      trueCeiling: 92,
      initialEstimate: 'A',
      currentEstimate: 'A',
      confidenceStage: '초기 윤곽 (1년차)',
      trajectoryNote: '',
    },
  });
const candidate = (ovr: number): FreeAgent => ({
  id: 'free',
  pos: 'SF',
  age: 24,
  ovr,
  name: '후보',
  ratings: person().ratings,
  askingSalary: 40000000,
  expectedDeal: '4년',
  draft: '2021',
  note: '',
});
const stats = (p: Player): PlayerSeasonStats => ({
  playerId: p.id,
  name: p.name,
  teamId: 'BOS',
  pos: p.pos,
  gp: 68,
  min: 1960,
  pts: 910,
  ast: 100,
  stl: 61,
  blk: 18,
  reb: 421,
  fgm: 350,
  fga: 700,
  tpm: 110,
  tpa: 300,
  fta: 125,
  ftm: 100,
  tov: 98,
  twentyMinutes: 63,
  fifteenMinutes: 2,
});
const context = { minutes: 25, away: false, b2b: false, medical: 0, rest: false, fatigue: 20 };
function medical(t: Team, playoff = false) {
  applyPostGameFatigueAndMedical({
    team: t,
    gameDate: playoff ? '2028-05-01' : '2028-04-13',
    boxScore: [],
    newLogs: [],
    newInbox: [],
    isUserTeam: false,
    playoff,
    rng: () => 0.99,
  });
}
describe('정규시즌 결장과 재활', () => {
  it('피로와 원정 연전은 발생 확률을 높이고 예방 휴식·내구성과 의료 예산은 낮춘다', () => {
    const p = person(),
      h = detailFor(p).hidden;
    const risk = (patch: Partial<typeof context> = {}) => gameRisk(p, { ...context, ...patch }).risk;
    const base = risk();
    expect(risk({ b2b: true, away: true, fatigue: 88 })).toBeGreaterThan(2 * base);
    expect(risk({ medical: 22 })).toBeLessThan(base);
    expect(risk({ minutes: 0 })).toBeLessThan(base);
    expect(risk({ minutes: 0, rest: true })).toBeLessThan(risk({ minutes: 0 }));
    p.recovery = { remaining: 15, risk: 40 };
    expect(risk()).toBeCloseTo(1.4 * base);
    h.durability = 0;
    const fragile = risk();
    h.durability = 1;
    expect(risk()).toBeLessThan(fragile);
  });
  it('부상과 급성 질환을 분리하고 큰 부상은 다음 시즌까지 재활한다', () => {
    const t = team(),
      p = person();
    t.wins = 30;
    t.losses = 20;
    const draw = (seq: number[]) => drawInjury(t, p, '2028-02-15', context, () => seq.shift() ?? 0.1);
    expect(draw([1])).toBeNull();
    expect(draw([gameRisk(p, context).risk + 0.001, 0])?.injury).toBe('급성 질환');
    expect([0.1, 0.55, 0.8, 0.96, 0.99].map((n) => draw([0, n])?.severity)).toEqual([
      'managed',
      'managed',
      'long',
      'long',
      'season',
    ]);
    p.injury = draw([0, 0.99, 0, 0, 0]);
    expect(p.injury).toMatchObject({ major: 'acl', gamesOut: 32, carry: 50 });
    expect(draw([0, 0])).toBeNull();
    t.players = [p];
    medical(t);
    expect(p.availability?.missed).toBe(1);
    const health = summerHealth(p, 2028);
    expect(health.medical.injury?.gamesOut).toBe(50);
    expect(health.medical.injuryHistory?.[0].gamesMissed).toBe(1);
    expect(health.delta).toBeLessThanOrEqual(-3);
    expect(summerHealth(p, 2028)).toEqual(health);
    Object.assign(p, health.medical);
    const early = applyRehabProtocolToPlayer(p, 'accelerated').player;
    const back = applyRehabProtocolToPlayer(early, 'standard').player;
    expect(early.injury?.reinjuryRiskBonus).toBe(58);
    expect(back.injury?.reinjuryRiskBonus).toBe(40);
    expect(back.injury?.gamesOut).toBe(50);
  });
  it('플레이오프도 재활 일수는 지나고 정규시즌 결장 기록에는 더하지 않는다', () => {
    const t = team(),
      p = person();
    p.injury = {
      gamesOut: 3,
      injury: '부상',
      team: t.id,
      status: '재활',
      severity: 'managed',
      baseGamesOut: 3,
    };
    t.players = [p];
    medical(t);
    medical(t, true);
    expect(p.injury.gamesOut).toBe(1);
    expect(applyRehabProtocolToPlayer(p, 'standard').player.injury?.gamesOut).toBe(1);
    medical(t, true);
    expect(p.injury).toBeNull();
    expect(p.minuteCapGames).toBe(3);
    expect(t.availability?.missed).toBe(1);
    expect(p.injuryHistory?.[0].gamesMissed).toBe(1);
    expect(p.availability?.missed).toBe(1);
  });
  it('투웨이 한도와 부상, 휴식, G리그 배정을 지키고 임시 선수는 장기 기록에 남지 않는다', () => {
    const t = team();
    t.players = [person(), ...t.players.slice(3, 7).map((p) => ({ ...p, injury: null }))];
    t.players[1].gLeagueAssigned = true;
    t.players[2].loadManagement = 'rest_next';
    t.players[3].isTwoWay = true;
    t.players[3].twoWayGames = 50;
    t.players[4].injury = { team: t.id, injury: '질병', gamesOut: 1, status: '치료', severity: 'managed' };
    const rotation = getAvailableRotation(t, false, false, '2028-03-19');
    expect(rotation).toHaveLength(8);
    expect(rotation.filter((p) => !p.id.startsWith('hardship-')).map((p) => p.id)).toEqual([t.players[0].id]);
    expect(t.players).toHaveLength(5);
    const tmp = hardshipPlayer(t.id, '2028-04-01', 0);
    const career = mergeSeasonIntoCareerStats({}, { [tmp.id]: stats(tmp) }, [t], null, null, null);
    expect(career[tmp.id]).toBeUndefined();
  });
});

describe('성장과 이탈을 구분하는 시장', () => {
  it('G리그와 NBA 경험은 성장 기회를 높이지만 원래 잠재력과 시즌 +8 상한을 넘지 않는다', () => {
    const p = person(),
      before = structuredClone(p),
      st = stats(p);
    const practice = seasonGrowth(p, 2028).ovr;
    const g = seasonGrowth(
      { ...p, gLeagueStats: { gp: 28, ppg: 21, rpg: 4, apg: 3, fgPct: 0.5, nbaAdjPpg: 12.6 } },
      2028
    ).ovr;
    const full = seasonGrowth(p, 2028, st).ovr;
    expect(g).toBeGreaterThan(practice);
    expect(full).toBeGreaterThanOrEqual(g);
    expect(
      seasonGrowth({ ...p, availability: { ...emptyAvailability(2027), missed: 46 } }, 2028, st).ovr
    ).toBeLessThan(full);
    expect(seasonGrowth(p, 2028, st, 15, 12).ovr).toBeLessThanOrEqual(p.ovr + 8);
    expect(p).toEqual(before);
    p.rookieMeta!.trueCeiling = p.ovr + 1;
    expect(seasonGrowth(p, 2028, st, 15, 12).ovr).toBeLessThanOrEqual(p.ovr + 1);
  });
  it('37세 이후 OVR 76을 유지한 베테랑은 은퇴 확률이 절반이고 벤치와 미계약 부담은 남는다', () => {
    const p = { ...person(), age: 36, ovr: 76 };
    detailFor(p).hidden.work = 0.5;
    const st = stats(p);
    expect(retirementRisk({ ...p, age: 35 }, true, st)).toBeCloseTo(0.05);
    expect(retirementRisk({ ...p, ovr: 75 }, true, st)).toBeCloseTo(0.15);
    expect(retirementRisk(p, true, st)).toBeCloseTo(0.075);
    expect(retirementRisk(p, false, st)).toBeGreaterThan(retirementRisk(p, true, st));
    expect(retirementRisk(p, true, { ...st, min: 200 })).toBeGreaterThan(retirementRisk(p, true, st));
    expect(retirementRisk({ ...p, age: 39 }, true, st)).toBeCloseTo(0.35);
    expect(retirementRisk({ ...p, age: 42 }, true, st)).toBe(1);
  });
  it('주전으로 높은 기여를 유지하면 노쇠가 완만해지지만 표본 부족·중대 파열은 제외한다', () => {
    const p = { ...person(), age: 36, ovr: 88 };
    detailFor(p).openingOvr = p.ovr;
    const full = { ...stats(p), pts: 1900, fga: 1300, fgm: 740, ast: 310, tov: 143 };
    const at = (s: PlayerSeasonStats) => seasonGrowth(p, 2042, s).ovr;
    const normal = at(stats(p));
    expect(at(full)).toBeGreaterThan(normal);
    expect(at(full)).toBeLessThanOrEqual(normal + 2);
    expect(at({ ...full, gp: 20 })).toBe(normal);
    expect(at({ ...full, min: 980 })).toBe(normal);
    detailFor(p).priorRupture = true;
    expect(at(full)).toBe(at(stats(p)));
    p.age = 29;
    detailFor(p).priorRupture = false;
    expect(at(full)).toBe(at(stats(p)));
  });
  it('선수 옵션 행사 직후 강제 은퇴를 방지하고 미계약 시장 이탈은 은퇴와 분리한다', () => {
    const p = person();
    p.age = 42;
    expect(retirementRisk(p, true)).toBe(1);
    expect(retires(p, 2028, true)).toBe(true);
    p.salarySchedule = [
      { year: 2028, option: 'PO', salary: 10000000, guaranteed: 10000000, decided: 'exercise' },
    ];
    expect(retires(p, 2028, true)).toBe(false);
    const reserve = candidate(59);
    expect(leavesMarket(reserve, 2028)).toBe(true);
    expect(retirementRisk(reserve, false)).toBe(0);
    expect(leavesMarket(candidate(81), 2028)).toBe(false);
  });
  it('최소 인원 충원 비용을 따로 보존하고 대형 FA의 최저 연봉 독점을 방지한다', () => {
    const t = team(),
      fa = candidate(91);
    t.players = t.players.slice(0, 8).map((p) => ({ ...p, isTwoWay: false, salary: 4500000 }));
    t.deadCap = 0;
    t.finance = {
      charges: [],
      history: [],
      plan: { focus: 'balanced', tickets: 'regular' },
      approvedPayroll: c.salaryCap,
    };
    const before = bidBudget(t, fa, c);
    t.players.push({ ...person(), salary: 2 * c.vetMinCapHit });
    expect(bidBudget(t, fa, c)).toBeLessThan(before);
    fa.prevTeamId = t.id;
    expect(bidBudget(t, fa, c)).toBeGreaterThan(before);
    expect(campReserve(fa, c)).toBeGreaterThan(0.7 * fa.askingSalary);
    expect(campReserve(candidate(68), c)).toBe(c.vetMinCapHit);
  });
});
describe('신인 추적과 시즌 성적', () => {
  it('65경기 중 20분 미만 예외는 15분 이상인 두 경기까지만 인정한다', () => {
    const t = team(),
      p = person(),
      v = stats(p);
    t.players = [p];
    const prizes = () => computeSeasonAwards([t], { [p.id]: v }, '2027-28', 2027);
    expect(prizes().mvp?.playerId).toBe(p.id);
    v.twentyMinutes = 62;
    v.fifteenMinutes = 6;
    expect(prizes().mvp).toBeNull();
    expect(prizes().dpoy).toBeNull();
    expect(prizes().allNbaFirst).toEqual([]);
    expect(prizes().roy?.playerId).toBe(p.id);
    v.gp = 64;
    v.twentyMinutes = 64;
    v.fifteenMinutes = 0;
    expect(prizes().mvp).toBeNull();
  });
  it('타 구단 이적 및 이탈 이후 기록과 초청 탈락 미지명자까지 분모에 남는다', () => {
    const t = team(1),
      p = person(),
      v = stats(p),
      u = person();
    u.id = 'undrafted';
    u.isTwoWay = true;
    u.rookieMeta = { ...u.rookieMeta!, draftPick: 61, prospectId: 'invite' };
    p.availability = { ...emptyAvailability(2027), missed: 10 };
    t.players = [p, u];
    const career = mergeSeasonIntoCareerStats({}, { [p.id]: v }, [t], null, null, null);
    const a: DraftArchive = {
      year: 2027,
      undrafted: ['invite', 'uninvited'],
      rows: [
        {
          pick: 4,
          teamId: 'LAL',
          name: p.name,
          pos: p.pos,
          prospectId: 'player4',
          rank: 1,
          rookieOvr: 66,
          contract: 'rookie_scale_1r',
        },
      ],
    };
    const [picked, udfa] = draftOutcomes(a, t.players, career).bands;
    expect(picked).toMatchObject({
      n: 1,
      active: 1,
      standard: 1,
      avgGp: 68,
      missed: 10,
      rotation: 1,
      debut: 1,
    });
    expect(udfa).toMatchObject({ n: 2, active: 1, standard: 0, rotation: 0, debut: 0 });
    const exited = draftOutcomes(a, [], career).bands[0];
    expect(exited).toMatchObject({ n: 1, active: 0, retired: 0, avgGp: 68, debut: 1, missed: 10 });
    expect(exited.salary).toBeUndefined();
    expect(exited.mpg).toBeCloseTo(1960 / 68, 2);
  });
  it('첫 출전 전 부상으로 결장하고 방출되어도 명단에 없어진 신인의 이력이 사라지지 않는다', () => {
    const p = person();
    const left = {
      ...candidate(66),
      careerId: p.id,
      rookieMeta: p.rookieMeta,
      prevTeamId: 'BOS',
      availability: { ...emptyAvailability(2027), missed: 9 },
    };
    const records = mergeSeasonIntoCareerStats({}, {}, [], null, null, null, null, [left], 2027);
    expect(records[p.id]).toMatchObject({
      playerId: p.id,
      lastTeamId: 'BOS',
      prospectId: 'player4',
      draftYear: 2027,
      absences: 9,
      gp: 0,
      seasons: 0,
      minutes: 0,
    });
    expect(records[p.id].route).toBeUndefined();
    const a = { year: 2027, rows: [], undrafted: ['player4'] };
    expect(draftOutcomes(a, [], records).bands[0]).toMatchObject({ active: 0, debut: 0, missed: 9 });
  });
  it('지난해 출장한 선수가 이번 해에는 0경기로 떠나도 결장을 누적하고 같은 기록은 한 번만 센다', () => {
    const t = team();
    const p = person();
    t.players = [p];
    p.availability = { ...emptyAvailability(2027), missed: 4 };
    const prior = mergeSeasonIntoCareerStats({}, { [p.id]: stats(p) }, [t], null, null, null, null, [], 2027);
    const f = { ...p, availability: { ...emptyAvailability(2028), missed: 1 } };
    const records = mergeSeasonIntoCareerStats(prior, {}, [], null, null, null, null, [f, f], 2028);
    expect(records[p.id]).toMatchObject({ absences: 5, gp: 68, seasons: 1 });
    expect(prior[p.id].absences).toBe(4);
    const retained = mergeSeasonIntoCareerStats(
      prior,
      { [p.id]: stats(p) },
      [t],
      null,
      null,
      null,
      null,
      [p],
      2027
    );
    expect(retained[p.id].absences).toBe(8);
  });
  it('지난 시즌 결장치를 다음 시즌 건강한 선수에게 다시 더하지 않는다', () => {
    const t = team();
    const p = person();
    t.players = [p];
    p.availability = { ...emptyAvailability(2027), missed: 16 };
    const previous = mergeSeasonIntoCareerStats({}, {}, [t], null, null, null, null, [], 2027);
    const next = mergeSeasonIntoCareerStats(previous, {}, [t], null, null, null, null, [], 2028);
    expect(next[p.id].absences).toBe(16);
    const left = mergeSeasonIntoCareerStats(
      previous,
      { [p.id]: stats(p) },
      [],
      null,
      null,
      null,
      null,
      [p],
      2028
    );
    expect(left[p.id].absences).toBe(16);
  });
  it('기존 세이브에서 수집 전인 부상·페이스를 0으로 꾸미지 않는다', () => {
    const t = team(),
      p = person(),
      report = seasonReport([t], { [p.id]: stats(p) }, c, []);
    expect(report.medical).toBeUndefined();
    expect(report.pace).toBeUndefined();
    expect(report.teams[0].absent).toBeUndefined();
  });
});
function tip() {
  const t = team();
  t.players = t.players.map((p) => ({ ...p, injury: null }));
  t.players[0].loadManagement = 'minutes_cap';
  return createLiveMatchSession({
    seed: 124,
    mode: 'schedule',
    gameId: 'tip',
    date: '2027-12-04',
    homeTeam: t,
    awayTeam: team(1),
    userTeamId: t.id,
    isPlayoff: false,
    isPreseason: false,
    countsForStandings: true,
  });
}
describe('경기 시간과 공격권', () => {
  it('공격 리바운드 뒤 14초 이내 재공격은 공격권을 두 번 세지 않는다', () => {
    let s = tip();
    for (let i = 0; i < 250 && !s.secondChance; i++) s = stepLivePossession(s);
    expect(s.secondChance).toBe(true);
    const clock = s.clockSec;
    const next = stepLivePossession(s, () => 0);
    expect(next.possessions).toBe(s.possessions);
    expect(clock - next.clockSec).toBeLessThanOrEqual(14);
    expect(next.possessionTeamId).not.toBe(s.possessionTeamId);
    expect(next.secondChance).toBe(false);
  });
  it('연속 동점 시 5분씩 늘리고 의료진의 24분 제한을 보존한다', () => {
    let s = tip();
    s.quarter = 4;
    s.homeQuarters = [0, 0, 0, 0];
    s.awayQuarters = [0, 0, 0, 0];
    for (let extra = 1; extra <= 3; extra++) {
      s.clockSec = 1;
      s = stepLivePossession(s, () => 0);
      expect(s.clockSec).toBe(300);
      expect(s.quarter).toBe(4 + extra);
      expect(s.homePlayers.some((p) => p.minuteLimit === 24)).toBe(true);
      expect(s.homePlayers.some((p) => p.minuteLimit === 42 + extra * 5)).toBe(true);
    }
  });
});
