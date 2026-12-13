import type { DraftPickSlot, Team } from '../types/game';

// 2027년은 기존 확정표를 보존한다. 2028~33년은 통합판의 연도별 표에 원본 pickDeals의
// 묶음·이월 순서를 결합한다. 모호한 분할 양도는 양쪽에 같은 자산을 주지 않는다.
const reserved: Record<number, [string, string]> = {
  2027: [
    'LAL DAL MIA SAS HOU BKN MIL NOP CLE MIN UTA OKC LAC DEN TOR',
    'BOS ORL BKN DAL GSW PHX POR NOP OKC HOU IND MIA SAS ATL LAL CHA SAC PHI',
  ],
  2028: [
    'BOS SAS PHI LAC BKN NYK PHX WAS UTA CLE LAL ATL MIN CHA MIL POR OKC DAL MIA DEN',
    'BOS PHI NYK MIA DET DEN MIL GSW OKC IND PHX CHI CHA LAC LAL WAS',
  ],
  2029: [
    'DEN CLE MIN UTA POR MIL BOS HOU DAL PHX PHI LAC ORL MEM CHA',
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
    2027: 'LAL DAL MIA SAS MIL CLE MIN DEN',
    2028: 'LAC PHI MIA DEN',
    2029: 'CLE MIN MIL BOS DAL PHX DEN',
    2030: 'GSW DEN',
  };
  return !uncertain[year]?.split(' ').includes(orig);
}
// NBA의 2026-09-02 발표는 2029~2033년 각 한 장이다. 첫해에는 IND에서 받은 원픽이다.
export function forfeitedAtStart(orig: string, year: number, round: 1 | 2) {
  return round === 1 && (year === 2029 ? orig === 'IND' : orig === 'LAC' && year >= 2030 && year <= 2033);
}
export function initialOwner(t: Team, year: number, round: 1 | 2) {
  const label = (round === 1 ? t.picks.firstRound : t.picks.secondRound)[year] ?? '';
  const direct = label.match(/^(?:Own )?To ([A-Z]{3})(?:\s*\(via [^)]+\))?(?:$|\s*\|?\s*\+)/i);
  if (year === 2027 && round === 1 && t.id === 'PHX') return 'HOU';
  if (year === 2027 && round === 2 && t.id === 'CHI') return 'OKC';
  if (year === 2029 && round === 1 && t.id === 'IND') return 'LAC';
  // 양수인이 둘로 적힌 초기 목록에 연도별 원픽과 후속 거래 내역을 대조했다.
  if (round === 2) {
    const recipients: Record<string, string> = {
      SAC2028: 'POR',
      MEM2029: 'BKN',
      SAC2030: 'SAS',
      NYK2030: 'ATL',
      TOR2031: 'MEM',
      NOP2033: 'PHX',
      WAS2033: 'MEM',
      PHX2033: 'NYK',
      TOR2033: 'LAC',
    };
    if (recipients[t.id + year]) return recipients[t.id + year];
  }
  if (round === 1 && year === 2033 && t.id === 'TOR') return 'LAC';
  return direct?.[1].toUpperCase() ?? t.id;
}
export function settleSource(
  slots: DraftPickSlot[],
  year: number,
  history: DraftPickSlot[],
  revision?: 11 | 12
) {
  const reviewed = revision === 11 || revision === 12;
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
  const sort = (origins: string[], r = 1) => origins.sort((a, b) => rank(a, r) - rank(b, r));
  if (year === 2027 && reviewed) {
    if (revision === 12 && rank('SAS') > 16) {
      send('SAC', 'SAC', 2, 'SAS 17~30순위 OKC 양도 · SAC 자체 픽 유지');
    }
    // PHI가 보유한 3장의 중간 순번. 7월 28일 LAC를 거쳐 8월 20일 WAS로 이관.
    const three = ['PHI', sort(['GSW', 'PHX'], 2)[0], sort(['HOU', 'IND', 'MIA', 'OKC'], 2)[0]];
    send(sort(three, 2)[1], 'WAS', 2, 'PHI 보유 3장 중 두 번째 · LAC 경유 WAS');
  }
  if (year === 2028) {
    swap('SAS', 'BOS', 1);
    if (reviewed) {
      // LAC 원픽은 PHI 소유다. SAS 선행 교환 후 BOS에 남은 한 장과만 비교한다.
      if (rank('LAC') > 16) send('LAC', 'BOS', 1, 'LAC 17~30순위 · PHI 경유 BOS');
      else {
        send('LAC', 'PHI', 1, 'LAC 1~16순위 · PHI 보유 후 BOS 스왑 대상');
        const current = slots.find((s) => s.round === 1 && s.ownerTeamId === 'BOS')!;
        const next = rank('PHI') <= 8 && rank('PHI') < rank('LAC') ? 'PHI' : 'LAC';
        if (current && rank(next) < current.pickNumber) {
          send(next, 'BOS', 1, 'BOS · SAS 정산 후 PHI 보유 최선픽과 교환');
          send(current.originalTeamId, 'PHI', 1, 'BOS 스왑 잔여분');
        }
      }
      const [best, worse] = sort(['CLE', 'UTA']);
      group(best + ' LAL', 'UTA LAL');
      group(worse + ' ATL', 'ATL CLE');
      if (revision === 12 && rank('PHI') > 8) {
        // PHX는 PHI·BKN·PHX의 최후 순번을 갖는다. BKN은 PHI로 NYK와 교환할 수 없다.
        const pool = sort(['BKN', 'PHX', 'PHI']);
        const suns = pool.pop()!;
        const tradable = pool[1] === 'PHI' ? 0 : 1;
        send(pool[1 - tradable], 'BKN', 1, 'BKN 선행 배분 · NYK와 교환하지 않는 한 장');
        group(pool[tradable] + ' NYK', 'BKN NYK');
        group(suns + ' WAS', 'WAS PHX');
      } else {
        const [nets, suns] = sort(['BKN', 'PHX']);
        group(nets + ' NYK', 'BKN NYK');
        group(suns + ' WAS', 'WAS PHX');
      }
    } else {
      if (rank('LAC') >= 17) send('LAC', 'BOS');
      group('CLE UTA LAL', 'UTA LAL CLE');
      swap('ATL', 'CLE');
      swap('BKN', 'NYK PHX');
      swap('WAS', 'PHX');
    }
    swap('POR', 'MIL');
    swap('WAS', 'MIL');
    if (revision !== 12 && rank('PHI') > 8) send('PHI', 'BKN');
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
    if (reviewed) {
      const [better, worse] = sort(['IND', 'PHX'], 2);
      group(better + ' CHI', 'CHI IND', 2);
      send(worse, 'NYK', 2);
    } else group('CHI IND PHX', 'CHI IND NYK', 2);
    group('LAC CHA', 'CHA DET', 2);
    group('LAL WAS', 'ORL WAS', 2);
    send(detPool.sort((a, b) => rank(b, 2) - rank(a, 2))[0], 'UTA', 2, 'DET 수령 묶음 중 가장 늦은 픽');
  }
  if (year === 2029) {
    if (reviewed) {
      // CLE는 무보호다. MIN의 1~5순위 보호 및 CHA 스왑을 처리한 뒤 PHX에 한 장만 배분한다.
      const protectedMin = rank('MIN') <= 5;
      const pool = sort(protectedMin ? ['CLE', 'UTA'] : ['CLE', 'UTA', 'MIN']);
      const last = pool.pop()!;
      for (const id of pool) send(id, 'UTA', 1, 'UTA 수령 · CLE/UTA/MIN 상위 순번');
      const hornets = sort(['CHA', last]);
      if (protectedMin && rank('MIN') < rank(hornets[1])) {
        send(hornets[1], 'MIN', 1, 'MIN 보호 · CHA 교환 잔여분');
        hornets[1] = 'MIN';
        sort(hornets);
      }
      send(hornets[0], 'CHA', 1, 'CHA 보유분 · MIN 보호 및 선행 스왑 정산');
      send(hornets[1], 'PHX', 1, 'CHA에서 PHX로 이관된 하위 순번');
    } else group('CLE UTA MIN', 'UTA UTA CHA', 1, { CLE: 5, MIN: 5 });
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
    if (reviewed) {
      group('MIL POR', 'POR MIL');
      swap('MIL', 'MIA');
      group('SAS DAL', 'SAS DAL');
      swap('SAS', 'MIN', 1);
      if (rank('MIN') > 3) swap('CHA', 'MIN');
    } else {
      group('MIL POR MIA', 'POR MIL MIA');
      swap('SAS', 'DAL MIN', 1);
      swap('CHA', 'MIN');
    }
    swap('WAS', 'PHX');
    swap('MEM', 'PHX');
    swap('UTA', 'LAL');
    if (rank('GSW') > 20) send('GSW', 'MEM');
    else send('GSW', 'MEM', 2, '2030 1R 보호 대체');
    group('ORL NOP', 'ORL NOP', 2);
    group('CHI IND', 'CHI IND', 2);
    group('DEN HOU MIA', 'MEM OKC OKC', 2);
    group('UTA LAC', 'CHA UTA', 2);
    if (reviewed) {
      const [more, less] = sort(['PHX', 'POR'], 2);
      send(less, 'WAS', 2);
      group(more + ' WAS', 'BOS PHI', 2);
    } else group('PHX POR WAS', 'BOS WAS PHI', 2);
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
    if (reviewed) {
      const [more, less] = sort(['IND', 'MIA'], 2);
      send(more, 'WAS', 2);
      group(less + ' MEM', 'MEM IND', 2);
    } else group('IND MIA MEM', 'WAS MEM IND', 2);
  }
  if (year === 2032) {
    const best = rank('HOU', 2) < rank('PHX', 2) ? 'HOU' : 'PHX';
    send(best, 'CHI', 2);
    const suns = best === 'HOU' ? 'PHX' : 'HOU';
    if (reviewed) {
      // MEM은 PHI와 교환한 다음 WAS가 가진 UTA 원픽, 마지막으로 NOP와 비교한다.
      const [more, philly] = sort(['MEM', 'PHI'], 2);
      const [better, washington] = sort([more, 'UTA'], 2);
      const [memphis, pelicans] = sort([better, 'NOP'], 2);
      send(philly, 'PHI', 2, 'MEM/PHI 잔여픽');
      send(washington, 'WAS', 2, 'UTA 원픽과 MEM 선행 스왑의 잔여분');
      send(memphis, 'MEM', 2, 'MEM/PHI/UTA/NOP 중 최선픽');
      group(suns + ' ' + pelicans, 'PHX NOP', 2);
    } else {
      group(suns + ' NOP', 'PHX NOP', 2);
      group('MEM PHI UTA', 'MEM WAS PHI', 2);
    }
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
