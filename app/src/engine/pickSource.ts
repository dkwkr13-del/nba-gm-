import type { DraftPickSlot, Team } from '../types/game';

// 2027년은 기존 확정표를 보존한다. 2028~33년은 통합판의 연도별 표에 원본 pickDeals의
// 묶음·이월 순서를 결합한다. 모호한 분할 양도는 양쪽에 같은 자산을 주지 않는다.
const reserved: Record<number, [string, string]> = {
  2027: [
    'LAL DAL MIA SAS HOU BKN MIL NOP CLE MIN UTA OKC LAC DEN TOR',
    'BOS ORL BKN DAL GSW PHX POR NOP OKC HOU IND MIA SAS ATL LAL CHA SAC',
  ],
  2028: [
    'BOS SAS PHI LAC BKN NYK PHX WAS UTA CLE LAL ATL MIN CHA MIL POR OKC DAL MIA DEN',
    'BOS PHI NYK MIA DET DEN MIL GSW OKC IND PHX CHI CHA LAC LAL WAS',
  ],
  2029: [
    'DEN CLE MIN UTA POR MIL BOS HOU DAL PHX PHI LAC ORL MEM',
    'NYK DET MIL WAS IND ATL MIA DEN MIN ORL',
  ],
  2030: [
    'GSW DEN POR MIL MIA SAS MIN DAL CHA WAS PHX MEM UTA LAL',
    'CHA GSW MEM DEN HOU MIA UTA LAC PHX POR WAS ORL NOP CHI IND',
  ],
  2031: ['SAS SAC', 'BOS CLE ATL HOU MIA IND MEM NOP ORL GSW MIN'],
  2032: ['', 'HOU PHX MEM PHI UTA GSW NOP'],
};
export function sourceLock(year: number, round: 1 | 2, orig: string) {
  return !!reserved[year]?.[round - 1].split(' ').includes(orig);
}
// 기존 묶음 안에서 순번은 달라져도 최소 한 장을 돌려받는 구단이다.
export function sourceGuaranteed(orig: string, year: number) {
  const uncertain: Record<number, string> = {
    2027: 'LAL DAL MIA MIL CLE MIN DEN',
    2028: 'LAC PHI MIA DEN',
    2029: 'CLE MIN MIL BOS DAL PHX DEN',
    2030: 'GSW DEN',
  };
  return !uncertain[year]?.split(' ').includes(orig);
}
export function initialOwner(t: Team, year: number, round: 1 | 2) {
  const label = (round === 1 ? t.picks.firstRound : t.picks.secondRound)[year] ?? '';
  const direct = label.match(/^(?:Own )?To ([A-Z]{3})(?:\s*\(via [^)]+\))?(?:$|\s*\|?\s*\+)/i);
  if (year === 2027 && round === 1 && t.id === 'PHX') return 'HOU';
  if (year === 2027 && round === 2 && t.id === 'CHI') return 'OKC';
  if (year === 2029 && round === 1 && t.id === 'IND') return 'LAC';
  // 양수인이 둘로 적히고 배분 순서가 비어 있는 2R은 수령 목록의 첫 구단으로 단일 귀속한다.
  if (round === 2) {
    const ambiguous: Record<string, string> = {
      SAC2028: 'POR',
      MEM2029: 'BKN',
      SAC2030: 'SAS',
      NYK2030: 'ATL',
      NOP2033: 'MEM',
      WAS2033: 'MEM',
      PHX2033: 'NYK',
      TOR2033: 'LAC',
    };
    if (ambiguous[t.id + year]) return ambiguous[t.id + year];
  }
  if (round === 1 && year === 2033 && t.id === 'TOR') return 'LAC';
  return direct?.[1].toUpperCase() ?? t.id;
}
export function settleSource(slots: DraftPickSlot[], year: number, history: DraftPickSlot[]) {
  const slot = (id: string, r = 1) => slots.find((v) => v.originalTeamId === id && v.round === r);
  const rank = (id: string, r = 1) => slot(id, r)?.pickNumber ?? Infinity;
  const send = (id: string, to: string, rd = 1, note = '') => {
    const pick = slot(id, rd);
    if (!pick) return;
    pick.ownerTeamId = to;
    pick.viaNote = note || id + ' 원픽 → ' + to;
  };
  const group = (orig: string, order: string, r = 1, protect: Record<string, number> = {}) => {
    const dest = order.split(' ');
    const pool = orig.split(' ').filter((id) => {
      if (rank(id, r) > (protect[id] ?? 0)) return true;
      send(id, id, r, 'Top ' + protect[id] + ' 보호 유지');
      const index = dest.indexOf(id);
      dest.splice(index === -1 ? dest.length - 1 : index, 1);
      return false;
    });
    pool
      .sort((a, b) => rank(a, r) - rank(b, r))
      .forEach((id, i) => send(id, dest[i], r, orig + ' 중 ' + (i + 1) + '순위 → ' + dest[i]));
  };
  // 앞선 스왑으로 이미 배정된 픽에 후순위 권리를 행사한다.
  const swap = (holder: string, grant: string, prot = 0) => {
    const a = slots.find((v) => v.round === 1 && v.ownerTeamId === holder);
    const b = slots
      .filter((v) => v.round === 1 && grant.split(' ').includes(v.ownerTeamId) && v.pickNumber > prot)
      .sort((x, y) => x.pickNumber - y.pickNumber)[0];
    if (!a || !b || a.pickNumber < b.pickNumber) return;
    const other = b.ownerTeamId;
    const title = holder + ' ↔ ' + other + ' 스왑';
    send(b.originalTeamId, holder, 1, title);
    send(a.originalTeamId, other, 1, title);
  };
  const prev = (id: string, y: number) =>
    history.find((x) => x.round === 1 && x.originalTeamId === id && x.year === y)?.pickNumber;
  const protectedAt = (id: string, y: number, top: number) => (prev(id, y) ?? Infinity) <= top;
  if (year === 2028) {
    swap('SAS', 'BOS', 1);
    if (rank('LAC') >= 17) send('LAC', 'BOS');
    group('CLE UTA LAL', 'UTA LAL CLE');
    swap('ATL', 'CLE');
    swap('BKN', 'NYK PHX');
    swap('WAS', 'PHX');
    swap('POR', 'MIL');
    swap('WAS', 'MIL');
    if (rank('PHI') > 8) send('PHI', 'BKN');
    const detPool = [
      'NYK',
      ...(protectedAt('DAL', 2027, 2) ? [] : ['MIA']),
      ...(rank('DET', 2) <= 55 ? ['DET'] : []),
      rank('LAC', 2) < rank('CHA', 2) ? 'CHA' : 'LAC',
    ];
    swap('OKC', 'DAL');
    swap('CHA', 'MIN');
    if (protectedAt('MIA', 2027, 14)) send('MIA', 'CHA', 1, '2027 로터리 보호 이월');
    if (rank('BOS', 2) >= 46) send('BOS', 'NYK', 2);
    else if (rank('BOS') === 1) send('BOS', 'SAS', 2);
    if (rank('PHI') <= 8) send('PHI', 'BKN', 2);
    send('NYK', 'DET', 2);
    send('MIA', protectedAt('DAL', 2027, 2) ? 'CHA' : 'DET', 2);
    if (rank('DET', 2) > 55) send('DET', 'PHI', 2);
    if (rank('DEN', 2) > 33) send('DEN', 'WAS', 2);
    group('MIL GSW OKC', 'BOS PHI PHI', 2);
    group('CHI IND PHX', 'CHI IND NYK', 2);
    group('LAC CHA', 'CHA DET', 2);
    group('LAL WAS', 'ORL WAS', 2);
    send(detPool.sort((a, b) => rank(b, 2) - rank(a, 2))[0], 'UTA', 2, 'DET 수령 묶음 중 가장 늦은 픽');
  }
  if (year === 2029) {
    group('CLE UTA MIN', 'UTA UTA CHA', 1, { CLE: 5, MIN: 5 });
    group('BOS POR MIL', 'POR WAS POR');
    group('HOU DAL PHX', 'HOU HOU BKN');
    swap('PHI', 'LAC', 3);
    swap('MEM', 'ORL', 2);
    if (rank('ORL') <= 2) send('ORL', 'MEM', 2, '2029 ORL 1R 보호 대체');
    group('DET NYK MIL', 'DET DET CHI', 2);
    group('IND WAS', 'IND POR', 2);
    group('ATL MIA', 'CHA OKC', 2);
    send('MIN', rank('MIN') <= 5 ? 'UTA' : 'CHA', 2);
    send(
      'DEN',
      protectedAt('DEN', 2027, 5) && protectedAt('DEN', 2028, 5) && rank('DEN') <= 5 ? 'OKC' : 'CHA',
      2
    );
  }
  if (year === 2030) {
    group('MIL POR MIA', 'POR MIL MIA');
    swap('SAS', 'DAL MIN', 1);
    swap('CHA', 'MIN');
    swap('WAS', 'PHX');
    swap('MEM', 'PHX');
    swap('UTA', 'LAL');
    if (rank('GSW') > 20) send('GSW', 'MEM');
    else send('GSW', 'MEM', 2, '2030 1R 보호 대체');
    group('ORL NOP', 'ORL NOP', 2);
    group('CHI IND', 'CHI IND', 2);
    group('DEN HOU MIA', 'MEM OKC OKC', 2);
    group('UTA LAC', 'CHA UTA', 2);
    group('PHX POR WAS', 'BOS WAS PHI', 2);
    if (rank('MEM', 2) > 50) send('MEM', 'MIN', 2);
    if (rank('CHA', 2) > 55) send('CHA', 'BOS', 2);
  }
  if (year === 2031) {
    swap('SAS', 'SAC');
    group('BOS CLE', 'UTA BOS', 2);
    group('NOP ORL', 'ORL OKC', 2);
    group('MIN GSW', 'CHI DET', 2);
    if (rank('HOU', 2) > 55) {
      send('HOU', 'BOS', 2);
      send('ATL', 'OKC', 2);
    } else group('ATL HOU', 'OKC HOU', 2);
    group('IND MIA MEM', 'WAS MEM IND', 2);
  }
  if (year === 2032) {
    const best = rank('HOU', 2) < rank('PHX', 2) ? 'HOU' : 'PHX';
    send(best, 'CHI', 2);
    group((best === 'HOU' ? 'PHX' : 'HOU') + ' NOP', 'PHX NOP', 2);
    group('MEM PHI UTA', 'MEM WAS PHI', 2);
    if (rank('GSW', 2) > 50) send('GSW', 'MEM', 2);
  }
  if (year >= 2028 && year <= 2030) {
    const first = [2027, 2028, 2029].find((y) => y < year && (prev('DEN', y) ?? 0) > 5);
    const due = first ? year >= first + 2 : year <= 2029;
    if (due && rank('DEN') > 5)
      send('DEN', 'OKC', 1, 'DEN Top 5 해제 · ' + (first ? '두 번째' : '첫 번째') + ' 의무');
    else if (due) send('DEN', 'DEN', 1, 'DEN Top 5 유지 · ' + (year < 2030 ? '이월' : '보호 종료'));
  }
}
