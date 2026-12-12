import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { Team, FrontOfficeState, PlayerBoxLine, LeagueDataFile, InboxMessage } from '../../types/game';
import { ensureTeamStaff } from '../frontOfficeEngine';
import { detailFor } from '../playerGrowth';
import { book } from '../financeBook';
import { fiscalTrust, closeFinance, ownerLine } from '../fiscal';
import { createInitialScoutingState } from '../scoutingEngine';
import {
  ownerId,
  coachId,
  playerKey,
  agencyOf,
  agentKey,
  peopleOf,
  clubAction,
  relationshipGame,
  applyOwnerFeedback,
  clubStaffEffect,
  trainees,
  bond,
  bondCaption,
  recordBond,
  movedPlayer,
  reconcilePacts,
  relationDiscount,
  GM,
  type ClubMove,
} from '../clubRelations';
const league = data as unknown as LeagueDataFile;
const c = league.cba;
const day = '2026-10-01';
const initial = () =>
  ensureTeamStaff({
    ...structuredClone(league.teams.find((t) => t.id === 'BOS')!),
    wins: 0,
    losses: 0,
    last10: [],
    homeWins: 0,
    homeLosses: 0,
  });
const front = {
  gmTrust: 75,
  ownerArchetype: 'rebuilder',
  ownerName: '구단주',
  ownerPhilosophy: '미래 가치',
} as FrontOfficeState;
const run = (t: Team, m: ClubMove, d = day) => clubAction(t, front, c, d, m);
function next(t: Team, n: number, won = true, minutes = 19, mail: InboxMessage[] = []) {
  const date = '2026-11-' + String(n).padStart(2, '0');
  const box = t.players.map((p) => ({ playerId: p.id, min: minutes }) as PlayerBoxLine);
  if (won) t.wins++;
  else t.losses++;
  relationshipGame(t, date, box, won, c, true, mail);
}
describe('구단의 관계와 면담 이력', () => {
  it('자동 선발, 스카우트, 선수와 대리인을 구분하며 전후 대화를 반영한다', () => {
    const t = initial();
    const scouting = createInitialScoutingState(league.draft2027, 2027);
    const people = peopleOf(t, front, scouting);
    expect(people.filter((p) => p.specialty === 'scout')).toHaveLength(scouting.staff.length);
    expect(people.filter((p) => p.title.includes('선발'))).toHaveLength(5);
    const player = t.players[0],
      who = playerKey(player);
    const a = run(t, { action: 'ask', who, text: '올해 역할은요?' });
    expect(a.reply).toContain('지금 역할');
    expect(run(t, { action: 'ask', who, text: '계약 조건은요?' }).reply).toContain(agencyOf(player));
    expect(run(t, { action: 'ask', who, text: '모르는 질문' }).reply).toContain('확인할 수 없');
    expect(bond(t, who).kept).toBe(0);
    expect(t.people?.talks[who]).toHaveLength(3);
    expect(() => run(t, { action: 'ask', who, text: '   ' })).toThrow();
    expect(() => run(t, { action: 'ask', who: 'player/non-existent', text: '누구죠?' })).toThrow();
  });
  it('단방향 평가, 갈등 조정, 순서를 바꿔 반복하는 요청의 재사용 대기', () => {
    const t = initial(),
      a = ownerId(t),
      b = coachId(t);
    recordBond(t, a, b, day, '갈등', -18, -5, 54);
    const before = bond(t, a, b);
    expect(bondCaption(before)).toBe('갈등 고조');
    expect(before.tension).toBeGreaterThan(bond(t, b, a).tension);
    run(t, { action: 'mediate', who: a, other: b });
    expect(bond(t, a, b).tension).toBe(before.tension - 18);
    expect(() => run(t, { action: 'mediate', who: b, other: a }, '2026-10-21')).toThrow('2026-10-22');
    run(t, { action: 'mediate', who: b, other: a }, '2026-10-22');
    run(t, { action: 'listen', who: a }, '2026-10-22');
    expect(() => run(t, { action: 'defend', who: a }, '2026-10-25')).toThrow('2026-11-05');
    run(t, { action: 'defend', who: a }, '2026-11-05');
  });
  it('8경기 약속을 지키면 계약과 대리인 평가가 달라지며 중복 정산하지 않는다', () => {
    const t = initial(),
      pl = t.players[0],
      who = playerKey(pl),
      mail: InboxMessage[] = [];
    pl.injury = null;
    expect(relationDiscount(t, pl)).toBe(0);
    run(t, { action: 'commit', who, kind: 'minutes' });
    expect(() => run(t, { action: 'commit', who, kind: 'minutes' })).toThrow('진행 중');
    pl.injury = { team: t.id, status: '이탈', gamesOut: 1, severity: 'managed', injury: '발목' };
    next(t, 1);
    pl.injury = null;
    for (let i = 2; i <= 8; i++) next(t, i, true, i <= 5 ? 15 : 14, mail);
    expect(t.people?.pacts[0]).toMatchObject({ status: 'open', success: 4, games: 7, skipped: 1 });
    const question = run(t, { action: 'ask', who, text: '지금 약속은?' }, '2026-11-08');
    expect(question.reply).toContain('7경기');
    expect(run(t, { action: 'ask', who, text: '그럼?' }, '2026-11-08').reply).toContain('1경기');
    next(t, 9, true, 1, mail);
    relationshipGame(t, '2026-11-09', [], true, c, true, mail);
    expect(mail).toHaveLength(1);
    expect(t.people?.pacts[0]).toMatchObject({ status: 'kept', games: 8, success: 4 });
    expect(bond(t, who).kept).toBe(1);
    expect(relationDiscount(t, pl)).toBeGreaterThan(0);
    expect(() => run(t, { action: 'commit', who, kind: 'minutes' }, '2026-11-15')).toThrow('이번 시즌');
  });
  it('구단주의 거절, 증액, 실패에 따른 신임 변화와 순익·목표 급여 정산', () => {
    const t = initial(),
      who = ownerId(t),
      move = { action: 'commit', who, kind: 'budget' } as const;
    expect(() => clubAction(t, { ...front, gmTrust: 1 }, c, day, move)).toThrow('거절');
    expect(t.people?.pacts).toHaveLength(0);
    run(t, move);
    const budget = book(t).approvedPayroll!;
    expect(budget).toBeGreaterThan(ownerLine(front.ownerArchetype, c));
    for (let i = 1; i <= 8; i++) next(t, i, i <= 4);
    expect(book(t).approvedPayroll).toBeUndefined();
    const f = applyOwnerFeedback(t, front)!;
    expect(f.gmTrust).toBe(69);
    expect(applyOwnerFeedback(t, f)).toEqual(f);
    closeFinance([t], 2026, c, {}, { [t.id]: t.payroll - 1 });
    const impact = fiscalTrust(t, 2026);
    book(t).history[0].payrollGoal = t.payroll;
    expect(fiscalTrust(t, 2026)).toBe(impact + 5);
  });
  it('멘토링은 포지션과 나이, 능력 차이를 검사하고 공동 훈련만 반영한다', () => {
    const t = initial(),
      mentor = t.players.find((v) => trainees(t, v).length > 0)!,
      young = trainees(t, mentor)[0];
    const who = playerKey(mentor);
    const m = { action: 'commit', who, kind: 'mentor', focus: 'defense', player: young.id } as const;
    expect(() => run(t, { ...m, player: mentor.id })).toThrow('24세');
    expect(() =>
      run(t, { ...m, player: t.players.find((p) => p.age <= 24 && !trainees(t, mentor).includes(p))!.id })
    ).toThrow('포지션');
    const previous = detailFor(young);
    young.injury = null;
    mentor.injury = null;
    run(t, m);
    for (let i = 1; i <= 8; i++) {
      young.gLeagueAssigned = i < 4;
      next(t, i);
    }
    expect(t.people?.pacts[0]).toMatchObject({ success: 5, status: 'kept' });
    expect(detailFor(young).history[0].event).toContain('멘토링');
    expect(detailFor(young).hidden).toEqual(previous.hidden);
    expect(bond(t, playerKey(young), who).respect).toBeGreaterThan(65);
  });
  it('이적, 철회, 시즌 종료 및 담당자 교체를 구분한다', () => {
    const t = initial(),
      who = coachId(t),
      pl = t.players[0],
      owner = ownerId(t);
    const staff = peopleOf(t).find((v) => v.specialty === 'medical_director')!;
    run(t, { action: 'commit', who: playerKey(pl), kind: 'minutes' });
    run(t, { action: 'commit', who: staff.id, kind: 'health', player: t.players[1].id });
    run(t, { action: 'commit', who, kind: 'wins' });
    run(t, { action: 'commit', who: owner, kind: 'tax' });
    expect(() => run(t, { action: 'commit', who: playerKey(t.players[1]), kind: 'minutes' })).toThrow(
      '네 건'
    );
    const id = t.people!.pacts[0].id;
    run(t, { action: 'withdraw', who: owner, id });
    expect(() => run(t, { action: 'withdraw', who: owner, id })).toThrow('종료');
    const agent = agentKey(agencyOf(pl)),
      v = bond(t, agent).trust;
    t.players = t.players.filter((q) => q.id !== pl.id);
    movedPlayer(t, pl, day);
    expect(bond(t, agent).trust).toBeLessThan(v);
    t.coach.name = '후임 감독';
    expect(reconcilePacts(t, day)).toHaveLength(1);
    expect(reconcilePacts(t, day, true)).toHaveLength(1);
    expect(t.people?.pacts.map((v) => v.status)).toEqual(['broken', 'broken', 'expired', 'broken']);
    t.wins = 75;
    expect(() => run(t, { action: 'commit', who: owner, kind: 'wins' })).toThrow('8경기');
  });
  it('의료진 의견이 선수·감독 관계와 코칭 효과에 연결된다', () => {
    const t = initial(),
      who = peopleOf(t).find((v) => v.specialty === 'medical_director')!.id;
    const pl = t.players[0];
    pl.injury = null;
    run(t, { action: 'commit', who, kind: 'health', player: pl.id });
    const before = bond(t, playerKey(pl), who).trust;
    for (let i = 1; i <= 8; i++) next(t, i, true, 29);
    expect(bond(t, playerKey(pl), who).trust).toBeLessThan(before);
    recordBond(t, who, coachId(t), day, '갈등', -25, -22, 50);
    expect(clubStaffEffect(t)).toBeLessThan(0);
    recordBond(t, who, GM, day, '신뢰 손상', -47, -15, 57);
    expect(() => run(t, { action: 'commit', who, kind: 'health', player: pl.id })).toThrow('거절');
  });
});
