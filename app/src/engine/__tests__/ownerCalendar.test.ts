import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { nextOwnerReview, playedInRound } from '../frontOfficeEngine';
import { initializePlayoffs } from '../playoffs';
import { activeGM, dismissalDue } from '../employment';
import { addDaysIso } from '../../utils/format';

const store = useGameStore;
const get = store.getState;
const personal = { name: '한윤재', age: 38, philosophy: '육성' as const };
const boss = () => get().teams.find((t) => t.id === 'BOS')!;

// 정규시즌 34경기 또는 35경기 직후를 구성한다. 다음 경기의 득점과 승패는 고정하지 않는다.
async function season(gp: number, trust: number, career: boolean, days: number[]) {
  await get().selectTeam('BOS', false, undefined, career ? personal : undefined);
  const original = get();
  const teams = structuredClone(original.teams);
  const t = teams.find((v) => v.id === 'BOS')!;
  t.wins = 3;
  t.losses = gp - t.wins;
  t.streak = -2;
  const currentDate = '2027-01-05';
  const j = structuredClone(original.jobs!);
  j.through = currentDate;
  const post = j.posts.BOS;
  post.seenWins = t.wins;
  post.seenLosses = t.losses;
  post.trust = trust;
  post.streak = t.streak;
  const base = original.schedule.find(
    (g) => !g.isPreseason && g.countsForStandings !== false && g.homeTeamId === 'BOS'
  )!;
  const schedule = [...days, 50].map((offset, i) => ({
    ...base,
    id: 'assessment-' + i,
    date: addDaysIso(currentDate, offset),
    played: false,
    eventType: undefined,
  }));
  store.setState({
    teams,
    schedule,
    jobs: j,
    currentDate,
    frontOffice: { ...original.frontOffice!, gmTrust: trust },
    gamePhase: '정규시즌',
    inbox: [],
  });
}

beforeEach(() => {
  store.setState({ saveToSlot: async () => {} });
});

describe('단장 경기 평가의 날짜와 휴식', () => {
  it('정규시즌 82경기를 마치면 정기 성적 평가를 종료한다', () => {
    expect([0, 4, 5, 79, 80, 81, 82].map(nextOwnerReview)).toEqual([5, 5, 10, 80, 82, 82, null]);
  });
  it('80경기 이후 이틀을 건너뛰어도 마지막 두 경기를 마친 날만 평가한다', async () => {
    await season(80, 44, false, [1, 3]);
    await get().advanceDays(1);
    expect(get().frontOffice?.gmTrust).toBe(44);
    await get().advanceDays(4);
    expect(get().frontOffice?.lastEvaluationDate).toBe('2027-01-08');
    expect(get().frontOffice!.gmTrust).toBeLessThan(44);
  });
  it('새 감독 선임 전 대행은 정식 감독의 지난 성적에 대해 책임지지 않는다', async () => {
    await season(34, 52, true, [1]);
    expect(await get().careerMove({ type: 'dismiss', id: boss().coach.personId! })).toBe(true);
    await get().advanceDays(1);
    expect(boss().coach.interimUntil).toBeTruthy();
    expect(boss().coach.hotSeat).toBe(0);
  });
  it('같은 성적에서 경기 없는 날들을 넘겨도 같은 패배 때문에 다시 감점하거나 해임하지 않는다', async () => {
    await season(35, 32, true, []);
    const coach = boss().coach.hotSeat;
    for (let i = 0; i < 3; i++) await get().advanceDays(1);
    expect(boss().wins + boss().losses).toBe(35);
    expect(activeGM(get().jobs!).club).toBe('BOS');
    expect(get().frontOffice!.gmTrust).toBe(32);
    expect(boss().coach.hotSeat).toBe(coach);
  });
  it('고정 모드에서도 휴식일이 추가 평가가 되지 않는다', async () => {
    await season(35, 44, false, []);
    await get().advanceDays(3);
    expect(get().frontOffice!.gmTrust).toBe(44);
    expect(get().frontOffice!.goals.some((g) => g.currentLabel.includes('3승'))).toBe(true);
  });
  it('평가 경기를 지난 뒤 다음 경기와 휴식일은 감점을 반복하지 않는다', async () => {
    await season(34, 44, false, [1, 3]);
    await get().advanceDays(5);
    expect(boss().wins + boss().losses).toBe(36);
    expect(get().frontOffice?.lastEvaluationDate).toBe('2027-01-06');
    const score = get().frontOffice!.gmTrust;
    expect(score).toBeLessThan(44);
    expect(get().inbox.filter((m) => m.id.startsWith('msg-owner-warn-'))).toHaveLength(1);
    await get().advanceDays(2);
    expect(get().frontOffice?.gmTrust).toBe(score);
    expect(get().inbox.filter((m) => m.id.startsWith('msg-owner-warn-'))).toHaveLength(1);
  });
  it('전임 단장의 패배는 새로 부임한 개인의 해임 조건에 들어가지 않는다', async () => {
    await season(35, 26, true, []);
    const jobs = structuredClone(get().jobs!);
    jobs.posts.BOS.gmStart = [1, 30];
    expect(dismissalDue(jobs, boss(), 26)).toBe(false);
    expect(dismissalDue(jobs, boss(), 9)).toBe(true);
    expect(dismissalDue(jobs, { ...boss(), wins: 5, losses: 61 }, 26)).toBe(true);
  });
  it('교체 1경기째인 단장과 감독에게 전임자의 성적 평가를 넘기지 않는다', async () => {
    await season(34, 47, true, [1]);
    const jobs = structuredClone(get().jobs!);
    jobs.posts.BOS.gmStart = [3, 31];
    jobs.posts.BOS.coachStart = [3, 31];
    store.setState({ jobs });
    const heat = boss().coach.hotSeat;
    await get().advanceDays(1);
    expect(boss().wins + boss().losses).toBe(35);
    expect(get().frontOffice?.gmTrust).toBe(47);
    expect(boss().coach.hotSeat).toBe(heat);
  });
  it('시즌 중 감독 교체 후 첫 5경기 4승 이상과 단장의 시즌 8승 이하를 분리한다', async () => {
    await season(34, 44, true, [1]);
    const jobs = structuredClone(get().jobs!);
    const teams = structuredClone(get().teams);
    const t = teams.find((v) => v.id === 'BOS')!;
    t.wins = 7;
    t.losses = 27;
    t.coach.hotSeat = 48;
    const p = jobs.posts.BOS;
    p.seenWins = 7;
    p.seenLosses = 27;
    p.coachStart = [3, 27];
    store.setState({ jobs, teams });
    await get().advanceDays(1);
    expect(get().frontOffice!.gmTrust).toBeLessThan(44);
    // 5경기 중 4승 또는 5승, 단장의 시즌 성적은 7승 또는 8승.
    expect(boss().coach.hotSeat).toBeLessThan(48);
  });
  it('플레이인에 출전하지 않은 구단은 그동안 정규시즌 성적을 다시 평가하지 않는다', async () => {
    await season(82, 44, false, []);
    const currentDate = '2027-04-11';
    const teams = structuredClone(get().teams);
    for (const t of teams) {
      t.wins = t.id === 'BOS' ? 64 : 42;
      t.losses = 82 - t.wins;
    }
    const playoffs = initializePlayoffs(teams, currentDate, 'play-in-test');
    const jobs = structuredClone(get().jobs!);
    jobs.through = currentDate;
    store.setState({ teams, jobs, currentDate, gamePhase: '플레이오프', playoffs });
    await get().simPlayoffRound();
    expect(get().playoffs?.stage).toBe('playin_2');
    const stage = get().playoffs!;
    const first = stage.series.find((s) => s.id === 'pi-e-78')!;
    const lost = first.winnerId === first.highSeedId ? first.lowSeedId : first.highSeedId;
    expect(playedInRound(stage, first.winnerId!)).toBe(false);
    expect(playedInRound(stage, lost)).toBe(true);
    expect(get().frontOffice!.goals.find((g) => g.id.endsWith('-po'))?.currentLabel).toContain('직행');
    expect(get().frontOffice?.gmTrust).toBe(44);
    await get().simPlayoffRound();
    expect(get().frontOffice?.gmTrust).toBe(44);
    await get().simPlayoffRound();
    expect(get().frontOffice!.gmTrust).toBeGreaterThan(44);
    expect(get().frontOffice?.lastEvaluationDate).toBe(get().currentDate);
  }, 90000);
  it('장기 진행은 개인 단장을 해임한 날 멈추고 나중 경기는 아직 치르지 않는다', async () => {
    await season(34, 32, true, [1, 3]);
    await get().advanceDays(5);
    expect(get().currentDate).toBe('2027-01-06');
    expect(get().schedule.map((g) => g.played)).toEqual([true, false, false]);
    const me = activeGM(get().jobs!);
    expect(me.club).toBeNull();
    expect(me.terms.at(-1)?.end).toBe('2027-01-06');
    expect(me.terms.at(-1)?.reason).toContain('해임');
    expect(get().frontOffice).toBeNull();
    expect(get().toast?.message).toContain('해임');
    expect(get().wire.cards.every((c) => !c.scope)).toBe(true);
  });
});
