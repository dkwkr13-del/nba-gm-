import { describe, expect, it } from 'vitest';
import type { LeagueTradeRecord } from '../../types/game';
import { useGameStore } from '../../store/gameStore';
import { release } from '../personnel';
import { updateEmployment } from '../employment';
import { attachSigners, recoverSigners, signerLabel } from '../tradeTenure';

const entry = (date: string, id = date): LeagueTradeRecord => ({
  id,
  date,
  season: '2026-27',
  teams: ['BOS', 'MIN', 'MEM'],
  isMultiTeam: true,
  isAiGenerated: true,
  headline: '미네소타·보스턴·멤피스 거래',
  summary: [],
});
async function boot() {
  await useGameStore.getState().selectTeam('BOS');
  const state = useGameStore.getState();
  const jobs = structuredClone(state.jobs!);
  const teams = structuredClone(state.teams);
  const wolves = teams.find((t) => t.id === 'MIN')!;
  const gm = jobs.people[jobs.posts.MIN.gm!];
  return { state, jobs, teams, wolves, gm };
}
describe('재임 기간과 거래일', () => {
  it('일괄 진행 중 해임된 단장의 거래가 사라지거나 후임에게 넘어가지 않는다', async () => {
    const { state, jobs, teams, wolves, gm } = await boot();
    const first = entry('2027-01-03');
    const second = entry('2027-01-20');
    const third = entry('2027-01-31');
    const transactions = [third, second, first].map((t) => attachSigners(jobs, t));
    release(jobs, wolves, 'gm', '2027-02-03', '해임', '신뢰 하락');
    const fourth = attachSigners(jobs, entry('2027-02-04'));
    const updated = {
      ...state,
      teams,
      jobs,
      currentDate: '2027-04-11',
      leagueTrades: [fourth, ...transactions],
    };
    jobs.through = updated.currentDate;
    const patch = updateEmployment(state, updated);
    const p = patch.jobs!;
    expect(p.people[gm.id].terms[0].deals).toBe(3);
    expect(p.people[p.user].terms[0].deals).toBe(4);
    expect(p.people[p.posts.MEM.gm!].terms[0].deals).toBe(4);
    expect(signerLabel(p, transactions[0], 'MIN')).toBe(gm.name);
    expect(signerLabel(p, fourth, 'MIN')).toBe('단장 공석');
    expect(p.history[gm.id].notes.filter((v) => v.line.includes('거래 성사'))).toHaveLength(3);
    const saved = { ...updated, ...patch };
    const again = updateEmployment(saved, { ...saved, leagueTrades: [...saved.leagueTrades] });
    expect(again.jobs!.people[gm.id].terms[0].deals).toBe(3);
    expect(first.gmAtTrade).toBeUndefined();
  });
  it('당일 수동 거래는 신임을 잃은 날에도 직전 담당자의 서명과 재임 이력에 귀속한다', async () => {
    const { state, jobs, teams, wolves, gm } = await boot();
    release(jobs, wolves, 'gm', state.currentDate, '해임', '당일 사임');
    const trade = { ...entry(state.currentDate), isAiGenerated: false };
    const patch = updateEmployment(state, { ...state, jobs, teams, leagueTrades: [trade] });
    expect(patch.leagueTrades![0].gmAtTrade?.MIN).toBe(gm.id);
    expect(patch.jobs!.people[gm.id].terms.at(-1)!.deals).toBe(1);
  });
  it('이전 저장의 확실한 거래만 복원하고 기간이 겹치면 판단을 보류한다', async () => {
    const { jobs, wolves, gm } = await boot();
    const past = gm.terms[0];
    release(jobs, wolves, 'gm', '2027-02-03', '해임', '신뢰 하락');
    const other = jobs.people[jobs.posts.MEM.gm!];
    other.terms.push({ ...past, start: '2027-02-03', end: '2027-04-01' });
    const records = ['2027-01-03', '2027-01-20', '2027-02-03', '2027-03-01'].map((t) => entry(t));
    const source = jobs.people[jobs.user].terms[0];
    source.deals = 10;
    const result = recoverSigners(jobs, records);
    expect(past.deals).toBe(2);
    expect(other.terms.at(-1)!.deals).toBe(1);
    expect(source.deals).toBe(10);
    expect(result[0].gmAtTrade?.MIN).toBe(gm.id);
    expect(result[2].gmAtTrade?.MIN).toBeUndefined();
    expect(signerLabel(jobs, result[2], 'MIN')).toBe('미확인');
    expect(recoverSigners(jobs, result)).toEqual(result);
    expect(past.deals).toBe(2);
  });
});
