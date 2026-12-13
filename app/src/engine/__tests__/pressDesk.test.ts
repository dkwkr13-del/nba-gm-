import { describe, it, expect } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { changeDesk, publishWire } from '../newsWire';
import { contact } from '../wireModel';
import { addDaysIso } from '../../utils/format';

const get = useGameStore.getState;
async function opening() {
  await get().selectTeam('BOS', false, undefined, { name: '박선호', age: 38, philosophy: '육성' });
  return get().lockerRoom!.activePressConference!;
}
async function support() {
  const event = await opening();
  await get().answerPressConference(event.choices[0]);
  return get();
}
const coach = () => get().teams.find((t) => t.id === 'BOS')!.coach;
describe('과거 공개 석상 발언을 대조하는 담당 기자', () => {
  it('다른 질문의 답변과 임의 효과를 거르고 선택 당시 발언과 인물만 기록한다', async () => {
    const event = await opening();
    const pick = event.choices[0];
    await get().answerPressConference({ ...pick, id: 'press-slump-fire' });
    expect(get().lockerRoom!.activePressConference).toBeTruthy();
    const original = get().lockerRoom!.teamChemistry;
    await get().answerPressConference({ ...pick, chemistryDelta: -71, label: '변경된 답변' });
    expect(get().lockerRoom!.teamChemistry).toBe(Math.min(99, original + 5));
    const item = get().wire.cards.find((c) => c.statement)!;
    expect(item).toMatchObject({
      subject: event.targetPlayerId,
      body: pick.label,
      statement: { coach: coach().personId },
    });
    expect(item.scope).toBeUndefined();
  });
  it('감독 신임 발언 뒤 실제 해임을 질문하고 정정하거나 무응답을 택할 수 있다', async () => {
    const s = await support();
    const old = coach();
    expect(await s.careerMove({ type: 'dismiss', id: old.personId! })).toBe(true);
    const state = get();
    const c = state.wire.cards.find((v) => v.question)!;
    expect(c).toBeDefined();
    expect(c.body).toContain(old.name);
    expect(c.body).toContain('전폭 신뢰');
    expect(c.scope).toBe('BOS');
    expect(c.deadline).toBe('2026-10-04');
    const action = { type: 'brief' as const, id: c.id, answer: 'own' as const };
    const late = { ...state, currentDate: '2026-10-06' };
    expect(changeDesk(late, action).error).toMatch(/기한/);
    expect(changeDesk({ ...state, userTeamId: 'ATL' }, action).error).toBeTruthy();
    const other = changeDesk(state, { ...action, answer: 'hold' });
    expect(other.lockerRoom!.mediaSentiment).toBeLessThan(state.lockerRoom!.mediaSentiment);
    await state.actOnNews(action);
    const next = get();
    const reply = next.wire.cards.find((v) => v.verdict === '답변' && v.parent === c.parent)!;
    expect(reply).toBeDefined();
    expect(reply.scope).toBeUndefined();
    expect(next.jobs!.fans).toBeGreaterThan(state.jobs!.fans);
    expect(next.lockerRoom!.mediaSentiment).toBeGreaterThan(state.lockerRoom!.mediaSentiment);
    expect(next.lockerRoom!.pressCooldownUntil).toBe(state.lockerRoom!.pressCooldownUntil);
    expect(contact(next.wire, c.source).affinity).toBeGreaterThan(contact(state.wire, c.source).affinity);
    expect(next.wire.handled).toContain(c.id);
    expect(next.wire.read).toContain(c.id);
    expect(changeDesk({ ...next, wire: structuredClone(next.wire) }, action).error).toMatch(/이미/);
    await next.actOnNews(action);
    expect(get().jobs!.fans).toBe(next.jobs!.fans);
    expect(get().wire.cards.filter((v) => v.question)).toHaveLength(1);
  });
  it('같은 영구 ID의 선수 거래만 묻고, 오래된 발언·관계없는 거래·가상 영입설과 구분한다', async () => {
    const s = await support();
    const root = s.wire.cards.find((c) => c.statement)!;
    expect(root).toBeDefined();
    const d = addDaysIso(s.currentDate, 9);
    const transaction = (id: string, date = d) => ({
      id: 't1',
      date,
      season: s.season,
      headline: '합의 완료',
      teams: ['BOS', 'PHX'],
      isMultiTeam: false,
      isAiGenerated: false,
      summary: [
        { teamId: 'PHX', receivedPlayerIds: [id], receivedPlayers: [root.person!], receivedPicks: [] },
      ],
    });
    const issue = (id: string, date = d) =>
      publishWire(s, { ...s, currentDate: date, leagueTrades: [transaction(id, date)] });
    expect(issue('동명이인').cards.some((c) => c.question)).toBe(false);
    expect(issue(root.subject!, '2027-05-11').cards.some((c) => c.question)).toBe(false);
    const wire = issue(root.subject!);
    const q = wire.cards.find((c) => c.question)!;
    expect(q).toMatchObject({ source: '다니엘 로웰', parent: root.id, date: d });
    expect(q.body).toContain(root.person);
    expect(q.body).toContain('PHX');
    const next = { ...s, currentDate: d, wire, leagueTrades: [transaction(root.subject!)] };
    expect(
      publishWire(next, { ...next, leagueTrades: structuredClone(next.leagueTrades) }).cards.filter(
        (c) => c.question
      )
    ).toHaveLength(1);
  });
  it('우승 도전 발언 뒤 실제 탈락을 물을 때는 승리한 팀으로 혼동하지 않는다', async () => {
    const event = await opening();
    await get().answerPressConference(event.choices[2]);
    const s = get();
    const playoff = (winnerId: string) =>
      ({
        series: [
          { id: 'match', round: 1, highSeedId: 'BOS', lowSeedId: 'DET', winnerId, label: '동부 1라운드' },
        ],
      }) as unknown as NonNullable<typeof s.playoffs>;
    const question = (winnerId: string) =>
      publishWire(s, { ...s, currentDate: '2027-04-30', playoffs: playoff(winnerId) }).cards.find(
        (c) => c.question
      );
    expect(question('BOS')).toBeUndefined();
    expect(question('DET')?.body).toContain('동부 1라운드');
  });
});
