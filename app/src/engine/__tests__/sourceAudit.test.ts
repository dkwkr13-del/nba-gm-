import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import snapshot from '../../../audit/allocations.json';
import { pickNote } from '../pickNotes';
import { precedingLotteries } from '../lottery321';
import { sourceBook, contractEvidence, pickEvidence, openingPicks } from '../sourceAudit';
import { openingPlayer } from '../contractRecord';
import { seedLedger, ledgerOf, marketable, ledgerSlots } from '../pickLedger';
import type { Team } from '../../types/game';

const opening = () => structuredClone(data.teams) as unknown as Team[];
const player = (id: string) =>
  opening()
    .flatMap((t) => t.players)
    .find((p) => p.id === id)!;
describe('자료의 기준일, 금액, 선수 식별', () => {
  it('개막 30팀의 모든 선수와 7년의 원픽을 한 번씩 분류하고 출처와 날짜를 남긴다', () => {
    expect(Object.keys(sourceBook.contracts).sort()).toEqual(
      data.teams
        .flatMap((t) => t.players.map((p) => p.id))
        .concat(['ind-quenton-jackson', 'sac-dylan-cardwell', 'was-tristan-vukcevic'])
        .sort()
    );
    expect(Object.keys(sourceBook.picks)).toHaveLength(420);
    expect(Object.keys(sourceBook.sources).length).toBeGreaterThanOrEqual(39);
    for (const source of Object.values(sourceBook.sources)) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(source.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(source.date).toMatch(/^2026-12-/);
    }
    for (const t of data.teams)
      for (let y = 2027; y <= 2033; y++)
        for (const r of [1, 2] as const) {
          const a = pickEvidence(t.id, y, r);
          expect(a?.source).toBe('draft' + y);
        }
    expect(pickEvidence('BOS', 2034, 1)).toBeUndefined();
  });
  it('공개 자료의 기본급, 캡 산입액, 보장액, 확정일, 선수 옵션을 분리한다', () => {
    const white = contractEvidence('bos-derrick-white')!;
    expect(white.rows[0]).toMatchObject({
      cap: 30348000,
      base: 28458000,
      guaranteed: 28458000,
      incentive: 1890000,
    });
    expect(white.rows.at(-1)?.option).toBe('player');
    const hugo = contractEvidence('bos-hugo-gonzalez')!;
    expect(hugo.rows[1]).toMatchObject({ decision: '2026-10-30', option: 'team' });
    expect(openingPlayer(player('bos-hugo-gonzalez')).rookieOptions?.some((v) => v.year === 2027)).toBe(true);
    expect(sourceBook.cba.salaryCap).toBe(data.cba.salaryCap);
    expect(sourceBook.cba.secondApron).toBe(data.cba.secondApron);
  });
  it('7명은 만료 시점과 연도별 표를 함께 맞추고 선수 식별자와 키욘테의 연장 보장액을 유지한다', () => {
    const terms: Record<string, number> = {
      'tor-scottie-barnes': 2030,
      'tor-jakob-poeltl': 2030,
      'was-khris-middleton': 2029,
      'uta-keyonte-george': 2032,
      'gsw-brandin-podziemski': 2032,
      'hou-amen-thompson': 2032,
      'sas-victor-wembanyama': 2032,
    };
    for (const [id, end] of Object.entries(terms)) {
      const p = openingPlayer(player(id));
      expect(p.id).toBe(id);
      expect(p.contractEndYear).toBe(end);
      expect(p.contract).toContain('2026-' + String(end).slice(-2));
      expect(p.salarySchedule!.at(-1)?.year).toBe(end - 1);
      expect(contractEvidence(id)?.action).toBe('correction');
      if (id === 'uta-keyonte-george')
        expect(p.salarySchedule!.slice(1).reduce((sum, v) => sum + v.guaranteed, 0)).toBe(155000000);
    }
  });
  it('12월 11일 이동은 구단 차이로 표시하고 12월 5일과 일치하는 기존 소속을 유지한다', () => {
    expect(contractEvidence('bkn-michael-porter-jr')).toMatchObject({
      team: 'BKN',
      listed: 'NOP',
      status: 'moved',
    });
    expect(player('bkn-michael-porter-jr').id).toBe('bkn-michael-porter-jr');
    expect(contractEvidence('rookie-2029')).toBeUndefined();
  });
});
describe('지명권 확인', () => {
  it('별도 상세표의 93개 단독 양도 중 기준일 차이와 후속 양도를 제외하고 재현한다', () => {
    expect(Object.values(sourceBook.details.single)).toHaveLength(93);
    const mismatch = Object.entries(sourceBook.details.single)
      .filter(([key, owner]) => (snapshot.owners as Record<string, string[]>)[key].join() !== owner)
      .map(([key]) => key)
      .sort();
    expect(mismatch).toEqual(['BKN:2028:2', 'TOR:2031:2']);
    expect(sourceBook.lottery.previous).toEqual(precedingLotteries);
    expect(sourceBook.lottery.balls).toEqual([
      [3, 2],
      [7, 3],
      [4, 2],
      [2, 1],
    ]);
    expect(sourceBook.details.incoming).toBe(205);
    expect(sourceBook.details.outgoing).toBe(204);
  });
  it('추첨 후 정산하는 원픽에는 모두 한글 조건을 붙이고 출처 링크를 확인한다', () => {
    const missing: string[] = [];
    for (const row of openingPicks.filter((a) => a.lock)) {
      const note = pickNote(row.id);
      if (!note || !/[가-힣]/.test(note.rule)) missing.push(row.id);
    }
    expect(missing).toEqual([]);
  });
  it('공개 요약과 정산 표본의 차이마다 적용한 조건이나 시점을 명시한다', () => {
    expect(snapshot.draws).toBe(2048);
    const owners: Record<string, string[]> = snapshot.owners;
    expect(Object.keys(owners)).toHaveLength(420);
    const unexplained: string[] = [];
    for (const row of openingPicks) {
      const ids = row.ref.status === 'lost' ? [] : row.ref.clubs;
      const rule = pickNote(row.id);
      for (const id of rule?.sources ?? []) expect(sourceBook.sources[id], id).toBeDefined();
      if (
        [...ids].sort().join() !== owners[row.id].join() &&
        !rule &&
        (!row.ref.latest || row.ref.latest <= '2026-12-05')
      )
        unexplained.push(row.id);
    }
    expect(unexplained).toEqual([]);
  });
  it('2029 인디애나 원픽은 박탈하고 LAC 자체 픽과 토론토 경유 픽은 보존한다', () => {
    const teams = seedLedger(opening(), 2027);
    const assets = teams.flatMap((t) => ledgerOf(t).assets);
    const lost = assets.filter((a) => a.forfeit);
    expect(lost.map((a) => a.id).sort()).toEqual([
      'IND:2029:1',
      'LAC:2030:1',
      'LAC:2031:1',
      'LAC:2032:1',
      'LAC:2033:1',
    ]);
    expect(lost.every((a) => !marketable(a))).toBe(true);
    for (let year = 2029; year <= 2033; year++) {
      const slots = ledgerSlots(
        teams.flatMap((t, i) =>
          [1, 2].map((r) => ({
            year,
            pickNumber: 30 * (r - 1) + i + 1,
            round: r as 1 | 2,
            ownerTeamId: t.id,
            originalTeamId: t.id,
          }))
        ),
        teams,
        year
      );
      expect(slots).toHaveLength(59);
      expect(slots.some((v) => v.originalTeamId === 'IND' && v.round === 1)).toBe(year !== 2029);
      expect(slots.some((v) => v.originalTeamId === 'LAC' && v.round === 1)).toBe(year === 2029);
    }
  });
});
import { resolve2027DraftPickOwnership } from '../draftOrder';
import { closeLedger } from '../pickLedger';
import type { DraftPickSlot, CBAConfig } from '../../types/game';
const order = (prefix: string) => {
  const first = prefix.split(' ').filter(Boolean);
  return [...first, ...data.teams.map((t) => t.id).filter((t) => !first.includes(t))];
};
function draw(year: number, round1: string, round2 = '', teams = seedLedger(opening(), 2027)) {
  const rows =
    year === 2027
      ? resolve2027DraftPickOwnership(order(round1), order(round2))
      : [1, 2].flatMap((r) =>
          order(r === 1 ? round1 : round2).map(
            (id, i): DraftPickSlot => ({
              originalTeamId: id,
              ownerTeamId: id,
              round: r as 1 | 2,
              pickNumber: i + 1 + (r - 1) * 30,
            })
          )
        );
  const results = ledgerSlots(rows, teams, year);
  const who = (id: string, r = 1) =>
    results.find((v) => v.originalTeamId === id && v.round === r)?.ownerTeamId;
  return { who, results };
}
describe('거래 원문에 적힌 우선순위', () => {
  it('2027 SAS가 16순위까지면 두 2라운드가 OKC에 가고 17순위부터는 SAC가 모두 갖는다', () => {
    const prefix = order('').filter((k) => k !== 'SAS');
    for (const [n, owner] of [
      [16, 'OKC'],
      [17, 'SAC'],
    ] as const) {
      const first = [...prefix.slice(0, n - 1), 'SAS'].join(' ');
      const { who } = draw(2027, first);
      expect(who('SAS')).toBe(n === 16 ? 'SAC' : 'OKC');
      expect([who('CHA', 2), who('SAC', 2)]).toEqual([owner, owner]);
      if (n === 17) {
        const earlier = seedLedger(opening(), 2027);
        earlier.forEach((t) => (ledgerOf(t).revision = 11));
        expect(draw(2027, first, '', earlier).who('SAC', 2)).toBe('CHA');
      }
    }
  });
  it('2028 PHI 양도 여부와 NYK 우선순위 예외를 모든 네 구단 순열에서 검증한다', () => {
    const orders = (ids: string[]): string[][] =>
      ids.length <= 1
        ? [ids]
        : ids.flatMap((id) => orders(ids.filter((j) => j !== id)).map((order) => [id, ...order]));
    const teams = seedLedger(opening(), 2027);
    const early = 'CLE CHI DAL DET ORL MEM ATL TOR ';
    let exceptions = 0;
    for (const ids of orders(['PHI', 'NYK', 'BKN', 'PHX'])) {
      const { who } = draw(2028, early + ids.join(' ') + ' WAS POR MIL', '', teams);
      const special = ids[2] === 'PHI' && ids.indexOf('NYK') < 2;
      exceptions += Number(special);
      const expected = special ? [ids[0], ids[2]] : ids.slice(0, 2);
      expect(
        ids.filter((id) => who(id) === 'BKN'),
        ids.join(' ')
      ).toEqual(expected);
      const remaining = ids.filter((id) => id !== 'NYK').at(-1)!;
      expect(who(remaining)).toBe('WAS');
      const last = ids.find((id) => !expected.includes(id) && id !== remaining)!;
      expect(last).not.toBe('PHI');
      expect(who(last)).toBe('NYK');
      expect(who('WAS')).toBe('PHX');
    }
    expect(exceptions).toBe(4);
    const safe = draw(2028, 'PHI BKN PHX NYK WAS POR MIL', '', teams);
    expect(['BKN', 'PHX', 'NYK'].map((id) => safe.who(id))).toEqual(['BKN', 'WAS', 'NYK']);
    expect(safe.who('PHI', 2)).toBe('BKN');
    const relay = draw(2028, early + 'NYK PHX BKN MIL POR PHI WAS', '', teams);
    expect(['NYK', 'PHX', 'BKN', 'MIL', 'POR', 'PHI', 'WAS'].map((id) => relay.who(id))).toEqual([
      'BKN',
      'BKN',
      'NYK',
      'POR',
      'WAS',
      'MIL',
      'PHX',
    ]);
  });
  it('2027 PHI가 받은 두 묶음의 최선픽과 자체 픽 중 두 번째 순번 하나만 WAS에 준다', () => {
    for (const trio of [
      'PHI GSW HOU',
      'PHI HOU GSW',
      'GSW PHI HOU',
      'GSW HOU PHI',
      'HOU PHI GSW',
      'HOU GSW PHI',
    ]) {
      const ids = trio.split(' ');
      const { who } = draw(2027, '', trio);
      expect(
        ids.map((k) => who(k, 2)),
        trio
      ).toEqual(['PHI', 'WAS', 'PHI']);
    }
    const { who } = draw(2027, '', 'MIA PHX PHI');
    expect(who('PHX', 2)).toBe('WAS');
    expect(who('MIA', 2)).toBe('PHI');
    expect(who('GSW', 2)).toBe('WAS');
    const teams = seedLedger(opening(), 2027);
    expect(
      marketable(ledgerOf(teams.find((t) => t.id === 'PHI')!).assets.find((a) => a.id === 'PHI:2027:2')!)
    ).toBe(false);
  });
  it('2028 LAC 상위 16이면 PHI가 가진 권리와 보스턴·샌안토니오 교환 잔여분을 비교한다', () => {
    const { who } = draw(2028, 'PHI SAS LAC BOS');
    expect(['PHI', 'SAS', 'LAC', 'BOS'].map((id) => who(id))).toEqual(['BOS', 'SAS', 'PHI', 'PHI']);
    const protectedBoston = draw(2028, 'BOS LAC SAS PHI');
    expect(protectedBoston.who('BOS')).toBe('BOS');
    expect(protectedBoston.who('LAC')).toBe('PHI');
    const other = draw(2028, 'LAC SAS BOS CLE MIA NYK DET IND PHI');
    expect(other.who('LAC')).toBe('BOS');
    expect(other.who('BOS')).toBe('PHI');
    const low = draw(2028, 'BOS SAS');
    expect(low.who('LAC')).toBe('BOS');
    const net = draw(2028, 'UTA CLE LAL ATL');
    expect(net.who('LAL')).toBe('LAL');
    expect(net.who('CLE')).toBe('ATL');
  });
  it('2029 CLE는 1순위여도 비보호이고 PHX는 선행 배분 뒤 CHA가 가진 두 장 중 후순위만 받는다', () => {
    const a = draw(2029, 'CLE UTA BOS MIN CHA');
    expect(['CLE', 'UTA', 'MIN', 'CHA'].map((id) => a.who(id))).toEqual(['UTA', 'CHA', 'PHX', 'MIN']);
    expect(a.who('MIN', 2)).toBe('UTA');
    const b = draw(2029, 'CHA MIN UTA CLE');
    expect(['CHA', 'MIN', 'UTA', 'CLE'].map((id) => b.who(id))).toEqual(['CHA', 'PHX', 'UTA', 'MIN']);
    const c = draw(2029, 'CHA UTA CLE DET BOS MIN');
    expect(['CHA', 'MIN', 'UTA', 'CLE'].map((id) => c.who(id))).toEqual(['CHA', 'PHX', 'UTA', 'UTA']);
    expect(c.who('MIN', 2)).toBe('CHA');
  });
  it('2030 MIN 1순위는 양쪽에서 보호되고 2~3순위는 CHA만, 4순위부터 두 교환을 순서대로 적용한다', () => {
    const a = draw(2030, 'MIN DAL SAS CHA');
    expect(['MIN', 'DAL', 'SAS', 'CHA'].map((id) => a.who(id))).toEqual(['MIN', 'SAS', 'DAL', 'CHA']);
    const b = draw(2030, 'ATL MIN SAS CHA DAL');
    expect(['MIN', 'SAS', 'CHA', 'DAL'].map((id) => b.who(id))).toEqual(['SAS', 'MIN', 'CHA', 'DAL']);
    const c = draw(2030, 'ATL BOS BKN MIN DAL SAS CHA');
    expect(['MIN', 'DAL', 'SAS', 'CHA'].map((id) => c.who(id))).toEqual(['SAS', 'CHA', 'DAL', 'MIN']);
  });
  it('DEN 두 의무의 16가지 보호 조합에서 3차 양도와 연속 연도 양도가 없다', () => {
    for (let path = 0; path < 16; path++) {
      const teams = seedLedger(opening(), 2027);
      const given: number[] = [];
      for (let i = 0; i < 4; i++) {
        const year = 2027 + i;
        const safe = (path & (1 << i)) !== 0;
        const first = safe ? 'DEN' : 'BOS ATL CHI WAS ORL DEN';
        const { results, who } = draw(year, first, '', teams);
        if (who('DEN') !== 'DEN') given.push(year);
        closeLedger(teams, year, results, data.cba as CBAConfig);
      }
      const expected: number[] = [];
      for (let i = 0; i < 4; i++) {
        if (
          path & (1 << i) ||
          (!expected.length && i === 3) ||
          (expected.length && i + 2027 <= expected[0] + 1) ||
          expected.length === 2
        )
          continue;
        expected.push(i + 2027);
      }
      expect(given, '보호 마스크 ' + path).toEqual(expected);
    }
  });
  it('2030~2032의 묶음은 각 선행 스왑의 남은 픽만 사용한다', () => {
    const a = draw(2030, 'POR MIL MIA', 'PHX WAS POR');
    expect(['PHX', 'WAS', 'POR'].map((id) => a.who(id, 2))).toEqual(['BOS', 'PHI', 'WAS']);
    const b = draw(2031, '', 'MEM IND MIA');
    expect(['MEM', 'IND', 'MIA', 'TOR'].map((id) => b.who(id, 2))).toEqual(['MEM', 'WAS', 'IND', 'MEM']);
    const c = draw(2032, '', 'NOP UTA HOU PHX PHI MEM');
    expect(['NOP', 'UTA', 'HOU', 'PHX', 'PHI', 'MEM'].map((id) => c.who(id, 2))).toEqual([
      'MEM',
      'PHX',
      'CHI',
      'NOP',
      'WAS',
      'PHI',
    ]);
    const d = draw(2033, '', '');
    expect(d.who('NOP', 2)).toBe('PHX');
  });
  it('조건 변경 이전의 세이브에서는 기존 소유권을 유지한다', () => {
    const teams = seedLedger(opening(), 2027);
    for (const team of teams) delete ledgerOf(team).revision;
    const old = draw(2028, 'PHI SAS LAC BOS', '', teams);
    expect(old.who('LAC')).toBe('LAC');
    expect(old.who('PHI')).toBe('PHI');
  });
});
