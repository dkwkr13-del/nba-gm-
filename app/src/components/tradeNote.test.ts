import { describe, expect, it } from 'vitest';
import data from '../data/leagueData.json';
import { openingPlayer } from '../engine/contractRecord';
import type { LeagueDataFile } from '../types/game';
import { tradeNote } from './tradeNote';

const league = data as unknown as LeagueDataFile;
function status(id: string, date: string) {
  const player = league.teams.flatMap((t) => t.players).find((p) => p.id === id)!;
  return tradeNote(openingPlayer(player), date, league.cba);
}

describe('거래 블록에 표시할 사유와 해제일', () => {
  it('6개월이 지나도 2월 거래 마감 후라면 즉시 거래 가능하다고 표시하지 않는다', () => {
    const blocked = status('bos-payton-pritchard', '2026-10-01');
    expect(blocked.blocked).toBe(true);
    expect(blocked.text).toContain('2027-04-16');
    expect(blocked.text).toContain('거래 마감 이후');
    expect(blocked.text).not.toContain('부터 거래 가능');
  });
  it('신규 계약 제한은 12월 15일 당일부터 풀리고 미결 옵션은 6월에 걸린다', () => {
    expect(status('bos-mitchell-robinson', '2026-12-14').text).toContain('2026-12-15부터 거래 가능');
    expect(status('bos-mitchell-robinson', '2026-12-15').blocked).toBe(false);
    expect(status('bos-paul-george', '2027-06-25').text).toContain('옵션 미결');
  });
});
