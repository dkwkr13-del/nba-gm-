import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { decodeScenario } from '../scenario';
import * as saves from '../../store/saveLoad';

const get = useGameStore.getState;
const item = { key: '08-world', team: 'BOS', date: '2028-04-11' } as const;
async function compress(json: string) {
  const source = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(source).arrayBuffer());
  let latin = '';
  for (let i = 0; i < bytes.length; i += 8192) latin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(latin);
}

describe('별도 체험판의 실제 저장 시점', () => {
  it('팀·일자·길이·구단 수가 일치해야 불러오며 잘못된 백업과 잘린 압축을 거절한다', async () => {
    const meta = { userTeamId: item.team, currentDate: item.date };
    const json = JSON.stringify({ meta, state: { ...meta, teams: get().teams.map((t) => ({ id: t.id })) } });
    const content = await compress(json);
    const bytes = new Blob([json]).size;
    const input = { ...item, bytes };
    const game = await decodeScenario(input, content);
    expect(game.meta.userTeamId).toBe(item.team);
    await expect(decodeScenario({ ...input, team: 'IND' }, content)).rejects.toThrow();
    await expect(decodeScenario({ ...input, date: '2026-01-01' }, content)).rejects.toThrow();
    await expect(decodeScenario({ ...input, bytes: bytes - 1 }, content)).rejects.toThrow();
    await expect(decodeScenario(input, content.slice(0, -10))).rejects.toThrow();
    const empty = JSON.stringify({ meta, state: { ...meta, teams: [] } });
    await expect(
      decodeScenario({ ...input, bytes: new Blob([empty]).size }, await compress(empty))
    ).rejects.toThrow();
  });
  it('슬롯에 쓰지 않고 기존 불러오기 경로를 거쳐 바로 지정한 탭으로 이동한다', async () => {
    const write = vi.spyOn(saves, 'saveSnapshot').mockResolvedValue(undefined);
    vi.spyOn(saves, 'listSaveMetas').mockResolvedValue([]);
    const read = vi.spyOn(saves, 'loadSnapshot');
    try {
      await get().selectTeam('BOS');
      const snap = JSON.parse(get().exportCurrentSave()!);
      get().returnToTeamSelect();
      write.mockClear();
      await get().loadFromSlot({ snapshot: snap, tab: 'draft', panel: 'world' });
      expect(get()).toMatchObject({
        userTeamId: 'BOS',
        activeTab: 'draft',
        openingPanel: 'world',
        currentDate: snap.state.currentDate,
      });
      expect(get().teams).toHaveLength(30);
      expect(write).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
      get().setActiveTab('schedule');
      expect(get().openingPanel).toBeUndefined();
      get().returnToTeamSelect();
      expect(get().userTeamId).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });
});
