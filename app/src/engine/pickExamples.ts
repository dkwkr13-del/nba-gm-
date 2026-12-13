import data from '../data/leagueData.json';
import type { CBAConfig, DraftLotteryEntry, DraftPickSlot, DraftProspect, Team } from '../types/game';
import { seedLedger, closeLedger } from './pickLedger';
import { runDraftLottery } from './draftOrder';
import { initializePlayoffs } from './playoffs';
import { roll } from './playerGrowth';

interface PickYear {
  year: number;
  lottery: DraftLotteryEntry[];
  entries: DraftPickSlot[];
}

export type ExampleIndex = Record<string, Record<string, number[]>>;

// 정산 절차 대조용 경로다. 원구단마다 순위를 무작위로 부여하고 플레이인을 치른다.
// 사용자의 경기 상태, 저장 난수나 구단별 실제 강도를 읽지 않는다.
export function pickPath(run: number): PickYear[] {
  const teams = seedLedger(
    (data.teams as unknown as Team[]).map((t) => ({ ...t, players: [], picks: { ...t.picks } })),
    2027
  );
  const years: PickYear[] = [];
  for (let year = 2027; year <= 2033; year++) {
    const classSeed = ['example', run, year].join('/');
    const order = teams
      .map((t) => ({ t, key: roll(classSeed + '/rank/' + t.id) }))
      .sort((a, b) => a.key - b.key);
    // 26~40승과 42~56승은 합계 1,230승이다. 동률이 없도록 고정한다.
    order.forEach(({ t }, i) => {
      t.wins = 26 + i + Number(i >= 15);
      t.losses = 82 - t.wins;
    });
    const playin = initializePlayoffs(teams, year + '-04-15', classSeed);
    for (const game of playin.series) {
      game.winnerId = roll(classSeed + '/' + game.id) < 0.5 ? game.highSeedId : game.lowSeedId;
    }
    const { lottery, pickSlots } = runDraftLottery(teams, year, [{ classSeed } as DraftProspect], playin);
    if (!lottery || lottery.length !== 16) throw new Error(year + '년 추첨 대상 누락');
    years.push({ year, lottery, entries: pickSlots });
    // 추가 거래와 2차 에이프런 재초과를 가정하지 않는다.
    closeLedger(teams, year, pickSlots, data.cba as CBAConfig, []);
  }
  return years;
}
