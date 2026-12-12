import { fillUnderstaffedAiRosters, prospectToPlayer, rolloverToNextSeason } from '../offseasonEngine';
import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, PersistedGameSnapshot, PlayoffState, ScoutingState } from '../../types/game';
import { advanceShowcase, generateClass, openingClass } from '../draftClass';
import { answerInterview, gradeBoard, observe, profileOf, workoutSession, TRIP_COST } from '../draftIntel';
import {
  advanceScoutingByDate,
  assignScoutToProspect,
  cancelScoutAssignment,
  createInitialScoutingState,
  inviteProspectToPrivateWorkout,
  nextScoutDate,
  planScoutingTrip,
} from '../scoutingEngine';
import { archiveClass, clubView, decidePick, planClubVisits, reviewClasses } from '../draftSelection';
import { lotterySeeds, projectedSlots, runDraftLottery } from '../draftOrder';
import { applyRecruitInfo, runPicks } from '../draftNight';
import { restoreDraft } from '../draftSave';
import { applyMultiTeamTrade } from '../tradeEngine';
import { addDaysIso } from '../../utils/format';

const league = data as unknown as LeagueDataFile;
const pool = openingClass(league.draft2027, 'career');
const teams = league.teams.map((t, i) => ({ ...t, wins: 12 + 2 * i, losses: 70 - 2 * i }));
const ctx = { teams, userTeamId: 'BOS' };
const start = () => createInitialScoutingState(pool, 2027);

describe('유망주 클래스와 기록', () => {
  it('미지명 투웨이 계약은 가상의 61순위에 따라 사기가 오르거나 내려가지 않는다', () => {
    for (const p of [pool[0], pool[100]]) {
      const rookie = prospectToPlayer(p, 'BOS', 0, 2027, league.cba.twoWaySalary, 'two_way');
      applyRecruitInfo(rookie, p, start(), '2027-06-25');
      expect(rookie.morale).toBe(74);
      expect(rookie.rookieMeta?.arrival).toContain('투웨이 계약');
    }
  });

  it('2027 명단과 원본 파일을 보존하고 잘못 붙어 있던 소속·나이를 분리한다', () => {
    expect(pool.map((p) => p.id)).toEqual(league.draft2027.map((p) => p.id));
    expect(new Set(pool.map((p) => p.id)).size).toBe(101);
    expect(pool[31]).toMatchObject({ age: 18, origin: 'Florida State (예정)' });
    expect(pool.every((p) => !p.measurements.includes('|'))).toBe(true);
    expect(league.draft2027[31].measurements).toContain('|');
    expect(new Set(pool.slice(51).map((p) => p.potential)).size).toBeGreaterThan(5);
  });

  it('2028 이후 해마다 140명 생성, 커리어별 재현, 고유 이름과 실측 범위를 지킨다', () => {
    const a = generateClass(2028, 'a');
    expect(a).toEqual(generateClass(2028, 'a'));
    expect(a).not.toEqual(generateClass(2028, 'b'));
    for (let year = 2028; year < 2040; year++) {
      const list = generateClass(year, 'a');
      const s = createInitialScoutingState(list, year);
      expect(list).toHaveLength(140);
      expect(new Set(list.map((p) => p.id)).size).toBe(140);
      expect(new Set(list.map((p) => p.name)).size).toBe(140);
      expect(
        list.every((p, i) => p.rank === i + 1 && p.ovr >= 50 && p.ovr <= p.potential && p.potential <= 98)
      ).toBe(true);
      expect(
        list.every((p) => s.reports[p.id].region === (p.origin === 'NCAA' ? 'domestic' : 'international'))
      ).toBe(true);
    }
  });

  it('시즌을 나눠도 같은 30경기와 시점별 순위가 남고 스코어 합계가 맞는다', () => {
    const s = start(),
      direct = start();
    advanceShowcase(s, pool, '2026-10-02');
    expect(s.reports[pool[0].id].games).toBeUndefined();
    for (const date of ['2026-11-15', '2026-12-02', '2027-01-18', '2027-04-11', '2027-04-11'])
      advanceShowcase(s, pool, date);
    advanceShowcase(direct, pool, '2027-04-11');
    expect(s).toEqual(direct);
    const all = Object.values(s.reports);
    expect(all.every((v) => v.games?.length === 30 && v.history?.length === 5)).toBe(true);
    expect(new Set(all.map((v) => v.marketRank)).size).toBe(101);
    for (let i = 0; i < 30; i++) {
      const games = all.map((r) => r.games![i]).filter((g) => g.minutes > 0);
      expect(games.reduce((n, g) => n + g.minutes, 0)).toBe(8 * 400);
      expect(
        games.every((g) => g.teamPoints >= g.points && g.teamPoints !== g.opponentPoints && g.minutes <= 40)
      ).toBe(true);
      const winners = games.filter((g) => g.teamPoints > g.opponentPoints);
      expect(winners.reduce((n, g) => n + g.minutes, 0)).toBe(8 * 200);
      expect(games.reduce((n, g) => n + g.points * 200, 0)).toBe(
        games.reduce((n, g) => n + g.teamPoints * g.minutes, 0)
      );
    }
  });
});

describe('스카우팅 정보와 예약', () => {
  it('공개 추정치는 비공개 값에 의존하지 않고 재관찰에는 한도와 예산이 적용된다', () => {
    const p = pool[0],
      date = '2026-10-01',
      id = 'scout-dom-1';
    const initial = start();
    expect(gradeBoard(p, undefined, date)).toEqual(
      gradeBoard({ ...p, potential: 55, ovr: 50 }, undefined, date)
    );
    const limited = { ...initial, tripBudget: TRIP_COST };
    const booked = assignScoutToProspect(limited, id, p, date).scouting;
    expect(assignScoutToProspect(booked, 'scout-dom-2', pool[1], date).error).toContain('예산');
    expect(cancelScoutAssignment(booked, id).tripSpent).toBe(0);
    let s = initial,
      day = date;
    for (let i = 0; i < 4; i++) {
      const booking = assignScoutToProspect(s, id, p, day);
      expect(booking.days).toBe(i ? 7 : 8);
      if (i) expect(cancelScoutAssignment(booking.scouting, id).staff[0].repeatTrips).toBe(i - 1);
      day = nextScoutDate(booking.scouting)!;
      s = advanceScoutingByDate(booking.scouting, pool, day, null).scouting!;
    }
    expect(assignScoutToProspect(s, id, p, day).error).toContain('3회');
    const visits = s.reports[p.id].visits!;
    expect(visits).toHaveLength(3);
    expect(visits[2].currentError).toBeLessThan(visits[0].currentError);
    expect(gradeBoard(p, s.reports[p.id], addDaysIso(day, 61)).stale).toBe(true);
    expect(gradeBoard(p, s.reports[p.id], day).projection.sources).toBe(1);
    expect(s.tripSpent).toBe(TRIP_COST * 4);
    expect(initial.tripSpent).toBe(0);
  });

  it('같은 보고서를 다시 뽑아도 관측은 같고 이견이 크면 신뢰 범위가 넓어진다', () => {
    const s = start(),
      p = pool[33],
      r = s.reports[p.id],
      day = '2026-10-12';
    const a = observe(p, r, s.staff[0], day),
      b = observe(p, r, s.staff[1], day);
    expect(observe(p, r, s.staff[0], day)).toEqual(a);
    expect(a).not.toEqual(b);
    const one = gradeBoard(p, { ...r, visits: [a] }, day);
    const conflict = gradeBoard(
      p,
      {
        ...r,
        visits: [
          { ...a, current: 55 },
          { ...b, current: 85 },
        ],
      },
      day
    );
    expect(conflict.split).toBe(true);
    expect(conflict.projection.current[1] - conflict.projection.current[0]).toBeGreaterThan(
      one.projection.current[1] - one.projection.current[0]
    );
  });

  it('일별·일괄·저장 복귀에서 회신, 컴바인, 훈련과 AI 방문 한도가 일치한다', () => {
    let s = start();
    for (const p of pool.slice(40, 48))
      s = inviteProspectToPrivateWorkout({
        scouting: s,
        prospect: p,
        currentDate: '2027-05-10',
        postseason: true,
        offseason: null,
        focus: 'creation',
      }).scouting;
    const direct = advanceScoutingByDate(s, pool, '2027-05-22', 'r2', ctx);
    let replay = JSON.parse(JSON.stringify(s)) as ScoutingState;
    const keys: string[] = [];
    for (let i = 0; i <= 12; i++) {
      const day = addDaysIso('2027-05-10', i);
      const res = advanceScoutingByDate(replay, pool, day, 'r2', ctx);
      keys.push(...res.inboxMessages.map((m) => m.id));
      replay = res.scouting!;
    }
    expect(replay).toEqual(direct.scouting);
    expect(keys.sort()).toEqual(direct.inboxMessages.map((m) => m.id).sort());
    expect(new Set(keys).size).toBe(keys.length);
    expect(nextScoutDate(replay)).toBeUndefined();
    expect(replay.workoutsUsed).toBeGreaterThan(0);
    expect(new Set(Object.values(replay.reports).map((r) => r.combine?.rank)).size).toBe(101);
    const all = Object.values(replay.reports);
    expect(all.some((r) => r.combine?.attendance !== 'full')).toBe(true);
    for (const r of all) {
      if (r.combine?.attendance !== 'full') expect(r.combine?.makes).toBeUndefined();
      const guests = replay.aiWorkouts![r.prospectId] ?? [];
      expect(guests.length + Number(r.workoutStatus === 'completed')).toBeLessThanOrEqual(6);
      if (r.workoutStatus === 'completed') expect(r.workout?.drills[0].label).toContain('패스');
    }
    const owners = Object.values(replay.aiWorkouts!).flat();
    expect(owners).not.toContain(ctx.userTeamId);
    for (const t of teams) expect(owners.filter((id) => id === t.id).length).toBeLessThanOrEqual(8);
  });
  it('로터리 당일 미완료 예약을 한 번만 정리하고 미래 날짜의 결과를 남기지 않는다', () => {
    const day = '2027-06-14';
    const s = inviteProspectToPrivateWorkout({
      scouting: start(),
      prospect: pool[70],
      currentDate: day,
      postseason: true,
      offseason: null,
      focus: 'defense',
    }).scouting;
    const end = advanceScoutingByDate(s, pool, day, 'complete', ctx, true);
    const r = end.scouting!.reports[pool[70].id];
    expect(r.workoutStatus).toBe('completed');
    expect([r.booking?.replyOn, r.booking?.trainOn, r.workoutDate]).toEqual([day, day, day]);
    expect(nextScoutDate(end.scouting!)).toBeUndefined();
    expect(advanceScoutingByDate(end.scouting, pool, day, 'complete', ctx, true).inboxMessages).toEqual([]);
  });
  it('비공개 평가와 내 보드를 수정해도 AI 단장의 관측은 바뀌지 않는다', () => {
    const s = start(),
      p = pool[40];
    const view = clubView('MIA', p, s);
    s.bigBoardIds = [p.id];
    const r = s.reports[p.id];
    r.visits = [observe(p, r, s.staff[2], '2027-04-13')];
    r.workout = { ...workoutSession(p, '2027-05-15', 'shooting'), leaked: false };
    expect(clubView('MIA', p, s)).toEqual(view);
    expect(clubView('CHI', p, s)).not.toEqual(view);
    expect(decidePick(teams[0], [view], 15, 0).id).toBe(p.id);
    expect(planClubVisits(pool, s, projectedSlots(teams, 2027), 'BOS')).toEqual(
      planClubVisits(pool, start(), projectedSlots(teams, 2027), 'BOS')
    );
  });
});

describe('로터리·지명권·드래프트 당일', () => {
  it('14팀만 추첨하고 동률은 평균 확률을 쓰며 실제 1라운드 진출팀을 제외한다', () => {
    const tied = teams.map((t, i) => (i === 4 ? { ...t, wins: teams[3].wins, losses: teams[3].losses } : t));
    const order = lotterySeeds(tied);
    expect(order.lottery.slice(3, 5).map((v) => v.weight)).toEqual([115, 115]);
    const playoffTeams = [teams[0], ...teams.slice(15)];
    const po = {
      series: Array.from({ length: 8 }, (_, i) => ({
        round: 1,
        highSeedId: playoffTeams[i * 2].id,
        lowSeedId: playoffTeams[i * 2 + 1].id,
      })),
    } as PlayoffState;
    const { lottery } = runDraftLottery(tied, 2027, pool, po);
    expect(lottery).toHaveLength(14);
    expect(lottery!.reduce((a, v) => a + v.weight, 0)).toBeCloseTo(1000);
    expect(lottery!.some((v) => v.id === teams[0].id)).toBe(false);
    expect(lottery!.some((v) => v.id === teams[14].id)).toBe(true);
    expect(lottery!.filter((v) => v.finish > 4).map((v) => v.finish)).toEqual([
      5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
    ]);
    expect(lottery!.every((v) => v.finish - v.start <= 4)).toBe(true);
  });

  it('재로드 추첨은 같고 같은 커리어의 다른 연도는 독립적으로 뽑는다', () => {
    const order = (yr: number) => runDraftLottery(teams, yr, generateClass(yr, 'one')).lottery;
    expect(order(2032)).toEqual(order(2032));
    expect(order(2032)).not.toEqual(order(2033));
  });

  it('같은 해 다른 자산을 보유한 구단이 재판매한 지명권은 최종 소유자에게만 간다', () => {
    const sell = (fromTeamId: string, toTeamId: string, source = teams) =>
      applyMultiTeamTrade(
        source,
        {
          teamIds: [fromTeamId, toTeamId],
          playerTransfers: [],
          pickTransfers: [{ fromTeamId, toTeamId, year: '2027', round: '1R', desc: '보유 지명권' }],
        },
        '2027-02-01',
        '2026-27',
        false
      ).teams as typeof teams;
    // 최종 거래가 원래 소유자의 처리 순서보다 빠르면 문자열만으로 재구성이 불가능하다.
    const traded = sell('BOS', 'CHI', sell('POR', 'BOS'));
    const draft = runDraftLottery(traded, 2027, pool);
    const find = (id: string) =>
      draft.pickSlots.find((slot) => slot.round === 1 && slot.originalTeamId === id)?.ownerTeamId;
    expect(find('POR')).toBe('CHI');
    expect(find('BOS')).toBe('BOS');
    expect(draft.pickSlots).toHaveLength(60);
  });

  it('잘못된 차례, 중복과 잘못된 계약을 거부하고 내 보드 순서와 신인 능력치를 보존한다', () => {
    const off = runDraftLottery(teams, 2027, pool);
    const s = start();
    s.bigBoardIds = [pool[39].id, pool[2].id];
    const st = {
      teams,
      userTeamId: off.pickSlots[0].ownerTeamId,
      cba: league.cba,
      currentDate: '2027-06-20',
      scouting: s,
    };
    expect(runPicks({ ...st, userTeamId: null }, off, { prospectId: pool[0].id })).toBeUndefined();
    expect(runPicks(st, off, { prospectId: 'missing' })).toBeUndefined();
    expect(runPicks(st, off, { prospectId: pool[0].id, contractType: 'two_way' })).toBeUndefined();
    expect(runPicks(st, off, 'untilUser')).toBeUndefined();
    const res = runPicks(st, off, 'one')!;
    const sel = res.offseason.selections[0];
    expect(sel.prospect.id).toBe(pool[39].id);
    expect(sel.boardRank).toBe(1);
    expect(sel.projection).toBeTruthy();
    const p = res.teams.flatMap((t) => t.players).find((p) => p.rookieMeta?.draftPick === 1)!;
    const profile = profileOf(sel.prospect);
    expect(p.developmentProfile?.skills).toEqual(profile.skills);
    expect(p.developmentProfile?.hidden).toEqual({ ...profile.hidden, peak: sel.prospect.potential });
    expect(
      runPicks({ ...st, teams: res.teams, userTeamId: off.pickSlots[1].ownerTeamId }, res.offseason, {
        prospectId: sel.prospect.id,
      })
    ).toBeUndefined();
    expect(off.selections).toHaveLength(0);
  });

  it('60픽 일괄 진행과 라운드 단위 진행의 결과가 같고 방출자와 잔여 후보를 보존한다', () => {
    const off = runDraftLottery(teams, 2027, pool);
    const st = { ...ctx, cba: league.cba, currentDate: '2027-06-20', scouting: start() };
    const full = runPicks(st, off, 'remaining')!;
    const first = runPicks(st, off, 'round')!;
    const second = runPicks(
      { ...st, teams: first.teams },
      JSON.parse(JSON.stringify(first.offseason)),
      'round'
    )!;
    expect(first.offseason.currentPickIdx).toBe(30);
    expect(second.offseason.selections).toEqual(full.offseason.selections);
    expect(second.offseason.stage).toBe('udfa_tw');
    expect(new Set(full.offseason.selections.map((v) => v.prospect.id)).size).toBe(60);
    expect(full.offseason.availableProspects).toHaveLength(41);
    expect(
      full.teams.every(
        (t) =>
          t.players.filter((p) => p.isTwoWay).length <= 3 && t.players.filter((p) => !p.isTwoWay).length <= 15
      )
    ).toBe(true);
    const count = (a: typeof full.teams) => a.reduce((n, t) => n + t.players.length, 0);
    const rights = full.teams.flatMap((t) => t.draftRights ?? []);
    const contracted = full.teams.flatMap((t) => t.players.filter((p) => p.rookieMeta?.draftYear === 2027));
    expect(rights.length).toBeGreaterThan(0);
    expect(count(full.teams) + rights.length + full.released.length).toBe(count(teams) + 60);
    expect(
      new Set([...contracted.map((p) => p.rookieMeta!.prospectId), ...rights.map((r) => r.prospect.id)]).size
    ).toBe(60);
    expect(full.offseason.selections.filter((r) => r.contractType === 'stash')).toHaveLength(rights.length);
    expect(full.released.every((p) => p.developmentProfile)).toBe(true);
    expect(runPicks(st, full.offseason, 'remaining')).toBeUndefined();
  });
});

describe('세이브와 과거 지명 재평가', () => {
  it('구버전 명단은 저장된 선수와 진행일을 보존하고 새 명단은 누락 없이 복원한다', () => {
    const old = {
      season: '2026-27',
      currentDate: '2027-02-12',
      scouting: start(),
    } as PersistedGameSnapshot['state'];
    const legacy = restoreDraft(old, league);
    expect(legacy.upcomingDraftClass[0].ovr).toBe(league.draft2027[0].ovr);
    expect(legacy.scouting.gamesThrough).toBe(old.currentDate);
    const future = generateClass(2028, 'copy');
    const current = {
      season: '2027-28',
      currentDate: '2027-12-15',
      upcomingDraftClass: future,
      cba: { ...league.cba, salaryCap: 180000123 },
      scouting: createInitialScoutingState(future, 2028),
    } as PersistedGameSnapshot['state'];
    advanceShowcase(current.scouting!, future, current.currentDate);
    const saved = restoreDraft(JSON.parse(JSON.stringify(current)), league);
    expect(saved.upcomingDraftClass).toEqual(future);
    expect(saved.cba).toEqual(current.cba);
    expect(saved.scouting).toEqual(current.scouting);
    const backup = restoreDraft(
      { ...current, upcomingDraftClass: undefined, scouting: null, cba: undefined },
      league
    );
    expect(backup.upcomingDraftClass).toHaveLength(75);
  });
  it('1·3·5·10년 후 해당 시점 실적을 한 번씩 남긴다', () => {
    const off = runDraftLottery(teams, 2027, pool);
    const st = { ...ctx, cba: league.cba, currentDate: '2027-06-20', scouting: start() };
    const full = runPicks(st, off, 'remaining')!;
    const s = start();
    s.archive = [archiveClass(full.offseason)];
    const p = full.teams.find((t) => t.id === ctx.userTeamId)!.players.find((p) => p.rookieMeta)!;
    const career = { [p.id]: { gp: 60, pts: 1200 } } as Parameters<typeof reviewClasses>[3];
    for (const year of [2027, 2028, 2028, 2029, 2030, 2032, 2037])
      reviewClasses(s, year, full.teams, career, ctx.userTeamId);
    expect(s.archive[0].reviews?.map((v) => v.year)).toEqual([10, 5, 3, 1]);
    expect(s.archive[0].reviews![0].summary).toContain(p.name + ' 60경기 20.0점');
  });
});

describe('신인 계약과 정원', () => {
  it('클리퍼스 정원 초과 시 방출 2명을 명시해야 하고 표준 연봉은 그 시즌 데드캡으로 남는다', () => {
    const off = runDraftLottery(teams, 2027, pool);
    off.pickSlots[0].ownerTeamId = 'LAC';
    const st = { ...ctx, userTeamId: 'LAC', cba: league.cba, currentDate: '2027-06-25', scouting: start() };
    const lac = teams.find((t) => t.id === 'LAC')!;
    const ids = lac.players
      .filter((p) => !p.isTwoWay)
      .slice(-2)
      .map((p) => p.id);
    const act = { prospectId: pool[20].id };
    expect(runPicks(st, off, { ...act, waiveId: ids[0] })).toBeUndefined();
    expect(runPicks(st, off, { ...act, waiveId: [ids[0], ids[0]] })).toBeUndefined();
    const res = runPicks(st, off, { ...act, waiveId: ids })!;
    const next = res.teams.find((t) => t.id === 'LAC')!;
    expect(next.players.filter((p) => !p.isTwoWay)).toHaveLength(15);
    expect(res.released).toHaveLength(2);
    expect(next.deadCap - lac.deadCap).toBe(
      lac.players.filter((p) => ids.includes(p.id)).reduce((n, p) => n + p.salary, 0)
    );
    expect(next.payroll).toBe(
      next.players.filter((p) => !p.isTwoWay).reduce((n, p) => n + p.salary, next.deadCap)
    );
  });

  it('2·3·4년 신인 계약이 만료되면 FA로 이동하고 첫 시즌 나이와 선수 식별자가 보존된다', () => {
    const { cba } = league;
    const players = [
      prospectToPlayer(pool[1], 'BOS', 1, 2027, 10000000, 'rookie_scale_1r'),
      prospectToPlayer(pool[32], 'BOS', 33, 2027, 1500000, 'second_round_std'),
      prospectToPlayer(pool[61], 'BOS', 0, 2027, cba.twoWaySalary, 'two_way'),
    ];
    let season = rolloverToNextSeason([{ ...teams[0], players }], [], cba, 2027);
    expect(season.teams[0].players.map((p) => p.age)).toEqual(players.map((p) => p.age));
    for (let i = 1; i <= 4; i++) {
      season = rolloverToNextSeason(season.teams, season.freeAgents, season.cba, 2027 + i);
      expect(season.freeAgents).toHaveLength(i - 1);
      if (i <= 3)
        expect(season.teams[0].players.find((p) => p.id === players[3 - i].id)?.isExpiring).toBe(true);
    }
    expect(season.freeAgents.find((f) => f.rookieMeta?.draftPick === 1)?.isRfa).toBe(true);
    expect(season.teams[0].players).toHaveLength(0);
    const resigned = fillUnderstaffedAiRosters(season.teams, season.freeAgents, season.cba, null, 2031);
    expect(resigned.teams[0].players.map((p) => p.id).sort()).toEqual(players.map((p) => p.id).sort());
  });
});

it('연속 파견은 한도를 선점하고 중도 취소하면 남은 비용만 복구하며 지역 경험을 보존한다', () => {
  const s = start(),
    date = '2026-10-01',
    scout = s.staff[0];
  const list = pool.slice(2, 7);
  const plan = planScoutingTrip(s, scout.id, list, date);
  expect(plan.error).toBeUndefined();
  expect(plan.scouting.tripSpent).toBe(5 * TRIP_COST);
  expect(planScoutingTrip(s, scout.id, [pool[0], pool[0]], date).error).toBeTruthy();
  expect(assignScoutToProspect(plan.scouting, s.staff[1].id, list[4], date).error).toBeTruthy();
  expect(planScoutingTrip({ ...s, tripBudget: 3 * TRIP_COST }, scout.id, list, date).error).toContain('예산');
  const mid = advanceScoutingByDate(plan.scouting, pool, addDaysIso(date, 16), null).scouting!;
  expect(mid.staff[0].assignedProspectId).toBe(list[2].id);
  expect(cancelScoutAssignment(mid, scout.id).tripSpent).toBe(2 * TRIP_COST);
  const end = addDaysIso(date, plan.days);
  const direct = advanceScoutingByDate(plan.scouting, pool, end, null);
  expect(direct.completedCount).toBe(5);
  expect(direct.scouting).toEqual(
    advanceScoutingByDate(JSON.parse(JSON.stringify(mid)), pool, end, null).scouting!
  );
  expect(
    createInitialScoutingState(generateClass(2028, 'a'), 2028, direct.scouting).staff[0].localVisits
  ).toEqual(direct.scouting!.staff[0].localVisits);
});

it('저장소의 2027 WAS 1순위 제한과 2028 이후 조건 없는 양도를 반영한다', () => {
  const last = teams.map((t) => (t.id === 'WAS' ? { ...t, wins: 4, losses: 78 } : t));
  for (let i = 0; i < 100; i++) {
    const off = runDraftLottery(last, 2027, [{ ...pool[0], classSeed: 'run-' + i }]);
    expect(off.lottery!.find((v) => v.id === 'WAS')!.firstWeight).toBe(0);
    expect(off.lottery!.reduce((a, v) => a + (v.firstWeight ?? 0), 0)).toBeCloseTo(1000);
    expect(off.pickSlots[0].originalTeamId).not.toBe('WAS');
  }
  const next = runDraftLottery(last, 2028, generateClass(2028, 'next'));
  expect(next.lottery!.find((v) => v.id === 'WAS')!.firstWeight).toBe(140);
  expect(next.pickSlots.find((v) => v.round === 1 && v.originalTeamId === 'ORL')?.ownerTeamId).toBe('POR');
  expect(next.pickSlots.find((v) => v.round === 2 && v.originalTeamId === 'CLE')?.ownerTeamId).toBe('UTA');
});

it('결장·복귀 전 보고서를 보존하고 재관찰 이후 다시 신뢰한다', () => {
  const p = pool[8],
    s = start(),
    r = s.reports[p.id];
  r.visits = [observe(p, r, s.staff[0], '2027-04-01')];
  r.setbacks = [{ date: '2027-04-08', returnOn: '2027-04-22' }];
  expect(gradeBoard(p, r, '2027-04-04').stale).toBe(false);
  expect(gradeBoard(p, r, '2027-04-13').sinceChange).toBe(true);
  const invite = (currentDate: string) =>
    inviteProspectToPrivateWorkout({
      scouting: s,
      prospect: p,
      currentDate,
      offseason: null,
      focus: 'shooting',
      topic: 'habits',
      postseason: true,
    });
  expect(invite('2027-04-14').status).toBe('error');
  expect(invite('2027-04-22').scouting.reports[p.id].booking?.topic).toBe('habits');
  r.visits.push(observe(p, r, s.staff[1], '2027-04-26'));
  expect(gradeBoard(p, r, '2027-04-27').stale).toBe(false);
  expect(r.visits[0].date).toBe('2027-04-01');
});

it('컴바인 참가와 메디컬 공개 범위, 드릴별 합산, 후속 질문을 분리한다', () => {
  const s = advanceScoutingByDate(start(), pool, '2027-05-13', 'r2', ctx).scouting!;
  const rows = Object.values(s.reports).map((v) => v.combine!);
  expect(rows.filter((v) => v.attendance === 'outside')).toHaveLength(21);
  for (const c of rows) {
    if (c.attendance !== 'full') {
      expect(c.score).toBeUndefined();
      expect(c.skills).toBeUndefined();
      if (c.attendance !== 'limited') expect(c.medical).toBe('unknown');
    } else {
      expect(c.score).toBe(Object.values(c.parts!).reduce((a, b) => a + b, 0));
      expect(c.score).toBeLessThanOrEqual(100);
      expect(c.skills!.passing).toBeLessThanOrEqual(10);
    }
  }
  const p = pool[9],
    day = '2027-05-20';
  const a = workoutSession(p, day, 'creation', 'pressure');
  const b = workoutSession(p, day, 'creation', 'role');
  expect(a.drills).toEqual(b.drills);
  expect(a.interview).not.toBe(b.interview);
  expect(answerInterview(p, 'pressure')).toBe(a.interview);
});

it('드래프트가 끝난 뒤로 넘어가는 파견을 차단하고 막판 면담도 마감일까지 한 번만 처리한다', () => {
  const s = start(),
    p = pool[93];
  expect(assignScoutToProspect(s, s.staff[0].id, p, '2027-06-24').error).toContain('기간');
  expect(planScoutingTrip(s, s.staff[0].id, pool.slice(2, 7), '2027-06-01').error).toContain('지명 전');
  const late = inviteProspectToPrivateWorkout({
    scouting: s,
    prospect: p,
    currentDate: '2027-06-24',
    postseason: true,
    offseason: null,
    focus: 'defense',
  }).scouting;
  const final = advanceScoutingByDate(late, pool, '2027-06-25', 'complete', ctx);
  expect(nextScoutDate(final.scouting!)).toBeUndefined();
  expect(final.scouting!.reports[p.id].workoutDate).toBe('2027-06-25');
  expect(final.inboxMessages.filter((v) => v.subject.includes('[워크아웃 완료]'))).toHaveLength(1);
});

it('AI 단장은 같은 공개 순서에서도 서로 다른 관측을 받으면 선택을 바꾼다', () => {
  const a = {
    ...clubView('BOS', pool[18]),
    id: 'A',
    rank: 19,
    originalRank: 19,
    current: 66,
    ceiling: 68,
    noise: 0,
  };
  const b = { ...a, id: 'B', rank: 20, originalRank: 20, current: 77, ceiling: 84 };
  expect(decidePick(teams[0], [a, b], 19, 0).id).toBe('B');
  expect(decidePick(teams[0], [{ ...a, current: 82, ceiling: 93 }, b], 19, 0).id).toBe('A');
});
