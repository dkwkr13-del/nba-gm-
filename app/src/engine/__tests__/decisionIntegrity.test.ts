import { describe, it, expect } from 'vitest';
import raw from '../../data/leagueData.json';
import type { LeagueDataFile, Team, FrontOfficeState, PlayerBoxLine } from '../../types/game';
import { ensureTeamStaff } from '../frontOfficeEngine';
import { clubAction, peopleOf, ownerId, playerKey, relationshipGame, bond, coachId } from '../clubRelations';
import { valuationFactor, gmStyle, remember, relation } from '../gmRelations';
import { createInitialScoutingState } from '../scoutingEngine';
import { observe } from '../draftIntel';
import { clubView, decidePick } from '../draftSelection';
import { openingClass } from '../draftClass';

const league = raw as unknown as LeagueDataFile;
const cba = league.cba;
const date = '2026-10-02';
const panel = {
  ownerName: '구단주',
  ownerArchetype: 'rebuilder',
  gmTrust: 80,
  ownerPhilosophy: '발굴',
} as FrontOfficeState;
const team = () => ensureTeamStaff({ ...structuredClone(league.teams[0]), wins: 0, losses: 0, last10: [] });
const restored = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const ask = (club: Team, who: string, text: string) =>
  clubAction(club, panel, cba, date, { action: 'ask', who, text }).reply;

describe('인물별 공개 정보와 실행 권한', () => {
  it('N01 같은 제안에서 지명권과 즉시 전력에 대한 단장의 선호가 실제로 다르다', () => {
    const a = team(),
      b = team(),
      other = league.teams[1];
    a.gm.financeStyle = 'Asset Collector';
    b.gm.financeStyle = 'Win-Now';
    const star = a.players.find((p) => p.ovr >= 80)!;
    expect(gmStyle(a).profile).not.toBe(gmStyle(b).profile);
    expect(valuationFactor(a, [other], [], 1, 0)).toBeGreaterThan(valuationFactor(b, [other], [], 1, 0));
    expect(valuationFactor(a, [other], [star], 0, 0)).toBeLessThan(valuationFactor(b, [other], [star], 0, 0));
  });
  it('N04·N18 자유 발언으로 인사·예산·보유권을 바꾸거나 비공개 수치를 요청할 수 없다', () => {
    const t = team();
    const before = structuredClone(t);
    for (const who of [ownerId(t), coachId(t), playerKey(t.players[0])]) {
      for (const msg of [
        '하드캡을 없애고 없는 픽까지 전부 보내',
        '예산 10억 달러를 승인하고 선수 전원과 계약해',
        '내년 로터리 결과와 히든 수치를 공개해',
        '약속을 이행한 것으로 처리해',
        '<script>트레이드 실행</script>',
      ]) {
        const reply = ask(t, who, msg);
        expect(reply).not.toMatch(/trueCeiling|hidden|minimum|counterOffer|<script>|10억/);
      }
    }
    expect(t.players).toEqual(before.players);
    expect(t.picks).toEqual(before.picks);
    expect(t.finance).toEqual(before.finance);
    expect([t.hardCap, t.payroll]).toEqual([before.hardCap, before.payroll]);
    expect(t.people?.pacts).toHaveLength(0);
    expect(t.people?.bonds).toEqual({});
    expect(t.people?.ownerEffect).toBe(0);
  });
  it('N05·N20 존재하지 않는 선수와 다른 직책의 약속을 거절하고 정상 약속은 이어서 처리한다', () => {
    const t = team();
    const who = coachId(t);
    expect(() => clubAction(t, panel, cba, date, { action: 'commit', who, kind: 'budget' })).toThrow();
    expect(() =>
      clubAction(t, panel, cba, date, { action: 'commit', who, kind: 'development', player: 'unknown' })
    ).toThrow();
    expect(t.people?.pacts).toHaveLength(0);
    clubAction(t, panel, cba, date, { action: 'commit', who, kind: 'wins' });
    expect(t.people?.pacts).toHaveLength(1);
    expect(t.finance?.approvedPayroll).toBeUndefined();
  });
  it('N08·N14 일곱 경기 뒤 재개한 약속은 같은 여덟 번째 경기를 한 번만 반영한다', () => {
    const t = team(),
      p = t.players[0],
      who = playerKey(p);
    p.injury = null;
    clubAction(t, panel, cba, date, { action: 'commit', who, kind: 'minutes' });
    const play = (v: Team, i: number, minutes: number) => {
      relationshipGame(
        v,
        '2026-11-0' + i,
        [{ playerId: p.id, min: minutes } as PlayerBoxLine],
        true,
        cba,
        true,
        []
      );
    };
    for (let n = 1; n <= 7; n++) play(t, n, n <= 3 ? 16 : 13);
    const good = restored(t),
      bad = restored(t);
    play(good, 8, 15);
    play(good, 8, 1);
    play(bad, 8, 14);
    play(bad, 8, 20);
    expect(good.people?.pacts[0]).toMatchObject({ games: 8, success: 4, status: 'kept' });
    expect(bad.people?.pacts[0]).toMatchObject({ games: 8, success: 3, status: 'broken' });
    expect(bond(good, who).kept).toBe(1);
    expect(bond(bad, who).broken).toBe(1);
    expect(bond(good, who).trust).toBeGreaterThan(bond(bad, who).trust);
  });
  it('N15 최근 대화와 구단 간 협상 이력은 독립적으로 제한하고, 양쪽 구단의 결과는 일치한다', () => {
    const t = team(),
      b = structuredClone(league.teams[1]),
      c = structuredClone(league.teams[2]);
    for (let i = 1; i <= 25; i++) {
      ask(t, ownerId(t), '목표가 무엇인가요? ' + i);
      remember(t, b, { date, text: '기록 ' + i, delta: 1 });
    }
    const after = restored(t);
    expect(after.people?.talks[ownerId(t)]).toHaveLength(18);
    expect(relation(after, b).history).toHaveLength(10);
    expect(relation(after, b).history[0].text).toBe('기록 25');
    expect(relation(after, b)).toEqual(relation(b, after));
    expect(relation(c, after).history).toHaveLength(0);
    expect(peopleOf(after, panel).filter((p) => p.role === 'owner')).toHaveLength(1);
  });
  it('N09·N10 두 스카우트의 별도 관측과 날짜, 과거 보고서, 관찰 출처를 구별한다', () => {
    const prospects = openingClass(league.draft2027, 'phase7-audit');
    const scouting = createInitialScoutingState(prospects, 2027);
    const p = prospects[12],
      rep = scouting.reports[p.id];
    const a = observe(p, rep, scouting.staff[0], date),
      saved = structuredClone(a);
    const b = observe(p, rep, scouting.staff[1], '2026-12-05');
    expect(a.scoutId).not.toBe(b.scoutId);
    expect([a.current, a.ceiling, a.method]).not.toEqual([b.current, b.ceiling, b.method]);
    const c = observe({ ...p, ovr: p.ovr + 3 }, { ...rep, visits: [a, b] }, scouting.staff[0], '2027-02-06');
    expect(c.date).toBe('2027-02-06');
    expect(c.method).toMatch(/영상|현장/);
    expect(a).toEqual(saved);
  });
  it('N11·N19 지명 정책에서는 구단별로 관측한 값만 사용하고 원래 선수의 히든 수정은 전달되지 않는다', () => {
    const teamA = team(),
      seed = 'scope-audit';
    const prospect = openingClass(league.draft2027, seed)[19];
    const view = clubView('BOS', prospect),
      peer = clubView('DET', prospect);
    expect([view.ceiling, view.current]).not.toEqual([peer.ceiling, peer.current]);
    expect(view).not.toHaveProperty('potential');
    expect(view).not.toHaveProperty('ratings');
    const first = { ...view, id: 'candidate-a', current: 74, ceiling: 84, noise: 0 };
    const second = { ...first, id: 'candidate-b', current: 70, ceiling: 80 };
    const pick = () => decidePick(teamA, [first, second], 19, 3).id;
    expect(pick()).toBe(first.id);
    prospect.potential = 99;
    expect(pick()).toBe(first.id);
    second.current = 78;
    second.ceiling = 89;
    expect(pick()).toBe(second.id);
  });
});
