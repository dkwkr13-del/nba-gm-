// 개막 기준. 요약표의 보유자와 실제 정산의 순서가 달라지는 사례에 근거를 붙인다.
interface Note {
  title: string;
  rule: string;
  sources: string[];
  interpreted?: boolean;
}
const notes: Record<string, Note> = {};
function describe(
  year: number,
  round: 1 | 2,
  clubs: string,
  title: string,
  rule: string,
  sources: string[] = [],
  interpreted?: boolean
) {
  for (const team of clubs.split(' '))
    notes[[team, year, round].join(':')] = { title, rule, sources, interpreted };
}
describe(
  2027,
  2,
  'PHI GSW PHX HOU IND MIA OKC',
  'PHI 보유분 중 두 번째를 WAS로',
  'PHI 자체 픽, GSW와 PHX 중 앞선 픽, HOU·IND·MIA·OKC 중 가장 앞선 픽을 모읍니다. 이 세 장 중 가운데 순번만 LAC를 거쳐 WAS로 갑니다.',
  ['sixersTrade', 'wizardsTrade']
);
describe(
  2027,
  2,
  'ORL BOS',
  'BOS·ORL 중 후순위를 PHX로',
  '두 장 중 먼저 뽑는 팀은 UTA입니다. 나머지 한 장은 CHA를 거쳐 PHX로 갑니다.',
  ['chaTrade', 'phxTrade']
);
for (const year of [2027, 2028])
  describe(
    year,
    1,
    'POR',
    '과거 POR의 CHI 양도 의무 종료',
    '2026년 15순위가 CHI로 넘어가 이전 보호 의무는 끝났습니다. 이후의 별도 스왑만 처리합니다.',
    ['draft2026']
  );
describe(
  2028,
  1,
  'LAC PHI BOS SAS',
  'LAC 상위 16순위 보호와 보스턴 교환권',
  '먼저 SAS가 BOS의 2~30순위와 교환할 수 있습니다. LAC가 17~30순위면 PHI를 거쳐 BOS가 받습니다. 1~16순위면 BOS가 남은 한 장과 PHI가 보유한 가장 이른 픽을 비교합니다. PHI 자체 픽은 1~8순위일 때만 이 비교에 남습니다.',
  ['bosGeorge', 'phiCeltics']
);
describe(
  2028,
  1,
  'UTA CLE LAL ATL',
  '두 번에 걸친 스왑',
  'CLE와 UTA 중 앞선 픽을 LAL과 비교해 UTA가 유리한 쪽을 받습니다. ATL은 CLE와 UTA 중 나중 순번과 자체 픽을 비교합니다.'
);
describe(
  2028,
  1,
  'BKN PHX NYK WAS',
  'BKN·PHX의 순번을 먼저 비교',
  '둘 중 앞선 픽과 NYK는 BKN이 먼저 고릅니다. WAS는 나머지 BKN·PHX 픽과 교환한 뒤 MIL의 잔여분과 비교합니다.'
);
describe(
  2028,
  2,
  'IND PHX CHI',
  'IND·PHX의 후순위는 NYK로',
  'IND와 PHX 중 나중 순번은 NYK로 갑니다. CHI는 남은 한 장과 자체 픽을 비교해 앞선 픽을 가집니다.'
);
describe(
  2029,
  1,
  'CHA UTA CLE MIN',
  'MIN 상위 5순위 보호와 CHA 선행 스왑',
  'CLE는 무보호입니다. UTA가 CLE·UTA·MIN 중 앞선 두 장을 받되 MIN이 1~5순위면 CLE·UTA 중 한 장만 받습니다. 이때 CHA는 최후 순번과 MIN을 바꿀 수 있습니다. 그 뒤 CHA 보유분 두 장 중 뒤쪽을 PHX에 배분합니다.',
  ['chaWolves', 'chaTrade', 'phxTrade'],
  true
);
describe(
  2029,
  2,
  'MIN',
  '1라운드 보호 시 대체 양도',
  'MIN의 1라운드가 1~5순위로 보호되면 2라운드는 UTA, 그 밖에는 CHA가 받습니다.',
  ['minTrade']
);
describe(
  2030,
  1,
  'MIN DAL SAS CHA',
  'SAS가 고른 다음 CHA가 비교',
  'SAS와 DAL 중 더 앞선 픽을 SAS에 남깁니다. MIN이 2~30순위면 SAS가 그 픽과 교환할 수 있습니다. MIN이 4~30순위일 때만 CHA가 MIN 보유분과 교환합니다.',
  ['chaWolves', 'minTrade']
);
describe(
  2030,
  1,
  'POR MIL MIA',
  'POR·MIL 선행 교환',
  'POR이 MIL과 자체 픽 중 앞선 픽을 받습니다. MIL은 남은 한 장을 MIA와 비교해 먼저 뽑습니다.'
);
describe(
  2030,
  2,
  'POR PHX WAS',
  'PHX·POR 중 후순위는 WAS로',
  'PHX와 POR 중 나중 순번은 WAS가 받습니다. 앞선 픽과 WAS 원픽 중 먼저 뽑는 팀은 BOS, 그다음은 PHI입니다.'
);
describe(
  2031,
  2,
  'TOR',
  'TOR에서 NOP를 거쳐 MEM으로',
  '기존 양도 이후 NOP가 2026년 9월 MEM과 추가 거래했습니다.',
  ['grizzliesTrade', 'pelicansTrade']
);
describe(
  2031,
  2,
  'MEM IND MIA',
  'IND·MIA 중 앞선 픽은 WAS로',
  'MEM은 자체 픽과 남은 한 장 중 앞선 픽을 받습니다. 마지막 한 장은 IND로 돌아갑니다.'
);
describe(
  2032,
  2,
  'MEM UTA PHI NOP HOU PHX',
  'MEM이 먼저 선택한 뒤 PHX가 교환',
  'MEM은 PHI, WAS가 가진 UTA 원픽, NOP와 차례로 비교합니다. HOU·PHX 중 앞선 픽은 CHI에 갑니다. PHX는 그 잔여분과 NOP에 남은 한 장을 비교합니다.',
  ['grizzliesTrade', 'pelicansTrade', 'official']
);
describe(
  2032,
  2,
  'LAL',
  'ATL 경유 양도',
  'LAL 원픽의 경유지와 마지막 양수인을 구분합니다. 이 원픽은 OKC에 한 장만 배분합니다.',
  ['transactions']
);
describe(2033, 2, 'NOP', 'NOP에서 PHX로 양도', '두 팀의 2026년 거래를 반영해 원장에 한 번만 올립니다.', [
  'official',
]);
for (let year = 2027; year <= 2030; year++)
  describe(
    year,
    1,
    'DEN',
    '상위 5순위 보호와 두 번째 의무',
    '첫 양도 이후 최소 한 해를 건너뜁니다. 첫 번째 보호는 2029년까지, 두 번째 보호는 2030년까지 적용합니다.'
  );
describe(
  2027,
  1,
  'CLE UTA MIN',
  'UTA 상위 5순위 보호',
  'UTA가 1~5순위면 보유하고 CLE·MIN 중 빠른 쪽을 MEM, 늦은 쪽을 PHX에 배분합니다. 그 밖에는 세 장을 순서대로 MEM·UTA·PHX가 받습니다.'
);
describe(
  2027,
  1,
  'OKC LAC TOR',
  'OKC 배분 후 LAC와 TOR 비교',
  'DEN의 1~5순위 보호 여부에 따라 OKC가 먼저 한 장 또는 두 장을 받습니다. 남은 한 장과 TOR 원픽 중 빠른 쪽은 LAC, 늦은 쪽은 TOR에 갑니다.'
);
describe(2027, 2, 'ATL', '마지막 다섯 순번에만 양도', '31~55순위면 ATL에 남고 56~60순위면 DAL에 갑니다.');
describe(
  2027,
  2,
  'BKN DAL',
  'BKN과 DAL 원픽 비교',
  '두 장 중 앞선 픽은 WAS에, 뒤의 픽은 MIL에 보냅니다. 거래 경유지는 최종 수령 구단에서 제외합니다.'
);
describe(
  2027,
  2,
  'CHA SAC',
  'SAS 1라운드 순위에 연동',
  'SAS가 1~16순위면 두 원픽 모두 OKC, 17~30순위면 CHA 원픽은 SAC로, SAC 원픽은 CHA로 보냅니다. 요약표에 연동 조건이 없어 기존 게임 규칙을 유지했습니다.',
  [],
  true
);
describe(
  2027,
  2,
  'POR NOP',
  'POR과 NOP 비교 후 56순위 기준 적용',
  '앞선 쪽은 CHA가 받습니다. 나머지 한 장은 56~60순위면 HOU로 가고 그 밖에는 POR이 받습니다.'
);
describe(
  2028,
  1,
  'CHA MIN',
  'CHA의 교환권',
  'CHA는 MIN과 자체 픽을 비교해 앞선 픽을 보유합니다. MIN은 나머지 한 장을 받습니다.',
  ['chaWolves', 'minTrade']
);
describe(
  2028,
  2,
  'DET',
  'DET 보유분 중 최후 순번은 UTA로',
  'DET 자체 31~55순위, CHA·LAC 중 후순위, 전년도 DAL의 CHA 양도 시 MIA 원픽, NYK 원픽을 비교합니다. DET 자체 56~60순위는 PHI로 갑니다.'
);
describe(
  2028,
  2,
  'GSW MIL OKC',
  '세 장 중 앞선 한 장은 BOS로',
  'GSW·MIL·OKC 2라운드 중 가장 앞선 한 장은 BOS가, 남은 두 장은 PHI가 받습니다.'
);
describe(
  2028,
  2,
  'POR',
  'CHI 대체 지명권 조건 소멸',
  'POR이 2026년 15순위를 CHI에 보내 2028년 2라운드 대체 의무를 남기지 않았습니다.',
  ['draft2026']
);
describe(
  2028,
  2,
  'UTA',
  'OKC에서 SAC로 양도',
  '2026년 11월 8일 거래로 SAC가 UTA의 2028년 2라운드를 받았습니다.',
  ['okcClifford', 'sacTrade']
);
for (const rd of [1, 2] as const)
  describe(
    2030,
    rd,
    'GSW',
    'GSW 보호와 2라운드 대체',
    'GSW가 1~20순위면 1라운드를 보유하고 2라운드를 양도합니다. 21~30순위면 1라운드만 보냅니다. 게임은 후속 거래까지 반영해 MEM을 수령 구단으로 사용합니다.'
  );
describe(2030, 2, 'CHI IND', 'CHI의 교환권', 'CHI가 두 장 중 앞선 쪽을 받고 다른 한 장은 IND가 받습니다.');
describe(
  2030,
  2,
  'MIN',
  'OKC에서 SAC로 양도',
  '2026년 11월 8일 거래로 SAC가 MIN의 2030년 2라운드를 받았습니다.',
  ['okcClifford', 'sacTrade']
);
describe(
  2030,
  2,
  'PHI',
  'DAL을 거쳐 NYK로',
  '2026년 6월 24일 거래표의 최종 수령 구단을 적용했습니다. PHI가 보낸 이 원픽은 NYK로 갑니다.'
);
describe(
  2031,
  2,
  'ATL HOU',
  'HOU 56~60순위는 BOS로',
  'HOU가 마지막 다섯 순번이면 ATL 원픽만 OKC로 갑니다. 나머지 경우에는 두 장 중 앞선 쪽을 OKC, 뒤쪽을 HOU가 받습니다.'
);
describe(
  2031,
  2,
  'DET',
  'DET에서 OKC로',
  '공개 요약의 DET 표기와 2026년 7월 6일 거래 내역이 달라 후자의 수령 구단 OKC를 적용했습니다.'
);
describe(
  2031,
  2,
  'GSW MIN',
  'GSW와 MIN 비교',
  '두 장 중 먼저 지명하는 구단은 CHI입니다. DET가 남은 한 장을 받습니다.'
);
describe(
  2031,
  2,
  'ORL NOP',
  'ORL의 교환 후 OKC가 수령',
  'ORL은 NOP와 자체 픽 중 앞선 쪽을 받습니다. 늦은 쪽은 OKC에 배분합니다.'
);
describe(
  2032,
  2,
  'DAL',
  'DAL에서 NYK로',
  '공개 요약의 DAL 표기와 2026년 6월 24일 거래 내역이 달라 후자의 수령 구단 NYK를 적용했습니다.'
);
export function pickNote(id: string) {
  return Object.hasOwn(notes, id) ? notes[id] : undefined;
}
