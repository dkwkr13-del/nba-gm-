import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import * as db from '../../store/saveLoad';
import type { PersistedGameSnapshot } from '../../types/game';

const get = useGameStore.getState;
function draft(): PersistedGameSnapshot {
  return JSON.parse(get().exportCurrentSave()!);
}
beforeEach(async () => {
  vi.spyOn(db, 'saveSnapshot').mockResolvedValue();
  vi.spyOn(db, 'deleteSnapshot').mockResolvedValue();
  vi.spyOn(db, 'listSaveMetas').mockResolvedValue([]);
  await get().selectTeam('BOS');
  useGameStore.setState({ saveMetas: [] });
  vi.clearAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe('한 슬롯만 변경할 때의 저장 목록', () => {
  it('저장·가져오기·교체·삭제 뒤 다른 커리어의 본문을 다시 읽지 않는다', async () => {
    const source = draft();
    await get().saveToSlot(4, '개막 전');
    await get().saveToSlot(0, '자동 저장');
    await get().importSaveJson(JSON.stringify(source), 2);
    expect(get().saveMetas.map((v) => v.slotId)).toEqual([0, 2, 4]);
    expect(get().saveMetas[1]).toMatchObject({
      slotId: 2,
      userTeamId: 'BOS',
      currentDate: source.meta.currentDate,
    });
    await get().saveToSlot(4, '개막 직전');
    expect(get().saveMetas.map((v) => v.saveName)).toEqual(['자동 저장', source.meta.saveName, '개막 직전']);
    await get().deleteSlot(2);
    expect(get().saveMetas.map((v) => v.slotId)).toEqual([0, 4]);
    expect(db.saveSnapshot).toHaveBeenCalledTimes(4);
    expect(db.deleteSnapshot).toHaveBeenCalledExactlyOnceWith(2);
    expect(db.listSaveMetas).not.toHaveBeenCalled();
  });

  it('동시에 요청한 두 슬롯은 각 쓰기 완료 후에만 목록에 나타난다', async () => {
    let finish!: () => void;
    vi.mocked(db.saveSnapshot).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    const first = get().saveToSlot(2);
    await get().saveToSlot(1);
    expect(get().saveMetas.map((v) => v.slotId)).toEqual([1]);
    finish();
    await first;
    expect(get().saveMetas.map((v) => v.slotId)).toEqual([1, 2]);
  });

  it('저장소 쓰기 실패와 파일 검사 실패를 구분하고 기존 목록을 유지한다', async () => {
    await get().saveToSlot(2, '기존 진행');
    const before = get().saveMetas;
    vi.mocked(db.saveSnapshot).mockRejectedValueOnce(new Error('저장 공간 부족'));
    await get().importSaveJson(JSON.stringify(draft()), 2);
    expect(get().toast?.message).toContain('저장 공간');
    expect(get().saveMetas).toEqual(before);
    vi.mocked(db.deleteSnapshot).mockRejectedValueOnce(new Error('거부'));
    await get().deleteSlot(2);
    expect(get().saveMetas).toEqual(before);
  });

  it('날짜·소속이 맞지 않거나 명단이 끊긴 파일은 기존 슬롯을 교체하지 않는다', async () => {
    const good = draft();
    const { meta, state } = good;
    const team = state.teams[0];
    const bad = [
      { meta: { ...meta, currentDate: '2027-01-15' }, state },
      { meta: { ...meta, saveName: {} }, state },
      { meta, state: { ...state, userTeamId: 'ATL' } },
      { meta, state: { ...state, freeAgents: null } },
      { meta, state: { ...state, teams: [] } },
      { meta, state: { ...state, teams: [team, team, ...state.teams.slice(2)] } },
      { meta, state: { ...state, teams: [{ ...team, players: [null] }, ...state.teams.slice(1)] } },
    ];
    for (const data of bad) {
      await get().importSaveJson(JSON.stringify(data), 3);
      expect(get().toast?.tone).toBe('error');
    }
    for (const invalidSlot of [0, -1, 2.5, 6]) {
      await get().importSaveJson(JSON.stringify(good), invalidSlot);
    }
    expect(db.saveSnapshot).not.toHaveBeenCalled();
    expect(get().saveMetas).toEqual([]);
  });
});
