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
describe(
  2027,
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
  '먼저 SAS가 BOS의 2~30순위와 교환할 수 있습니다. LAC가 17~30순위면 PHI를 거쳐 BOS가 받습니다. 1~16순위면 BOS가 남은 한 장과 PHI가 보유한 가장 이른 픽을 비교합니다. PHI 자체 픽은 1~8순위일 때만 이 비교에 남습니다. 9~30순위는 BKN·PHX와 합친 뒤 NYK 및 WAS 교환을 적용합니다.',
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
  'PHI 양도 후 BKN의 교환 순서',
  'PHI가 9~30순위면 BKN·PHX와 합칩니다. PHX는 그중 가장 늦은 순번을 갖고 WAS와 비교합니다. BKN은 나머지 중 PHI를 제외한 가장 늦은 픽으로만 NYK와 교환할 수 있습니다. 마지막으로 WAS는 MIL·POR 잔여분과 비교합니다.'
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
  'RealGM 상세표는 NOP까지 기록했습니다. 2026년 9월 8일 두 구단이 발표한 추가 거래와 연도별 거래표의 TOR 원픽을 대조해 최종 수령인을 MEM으로 정했습니다.',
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
  'SAS가 1~16순위면 SAC가 1라운드를 받고 두 2라운드는 OKC에 보냅니다. 17~30순위면 OKC가 1라운드를 받고 SAC가 자체 원픽과 CHA 원픽을 모두 갖습니다.'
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
// 같은 두 원픽을 비교하는 조건은 설명에도 먼저 선택하는 구단을 명시한다.
function pair(year: number, round: 1 | 2, a: string, b: string, first = a, next = b) {
  describe(
    year,
    round,
    a + ' ' + b,
    first + '의 우선 선택',
    a + '와 ' + b + ' 원픽 중 앞선 순번은 ' + first + '에, 나머지 한 장은 ' + next + '에 배분합니다.'
  );
}
pair(2027, 1, 'HOU', 'BKN');
describe(
  2027,
  1,
  'DAL',
  '상위 2순위 보호',
  '1~2순위면 DAL이 보유하고 3~30순위면 CHA가 받습니다. 보호되면 2028년 MIA의 2라운드 원픽도 CHA에 갑니다.'
);
for (const round of [1, 2] as const)
  describe(
    2027,
    round,
    'LAL',
    '1라운드 보호에 따른 2라운드 수령 구단',
    'LAL이 1~4순위면 1라운드를 보유하고 MEM에 2라운드를 보냅니다. 5~30순위면 MEM이 1라운드, BKN이 2라운드를 받습니다.'
  );
for (const year of [2027, 2028])
  describe(
    year,
    1,
    'MIA',
    '2027년 로터리 보호와 이월',
    'MIA가 2027년에 15~30순위면 그해 원픽을 CHA에 보냅니다. 1~14순위면 보유하고 2028년 원픽을 무보호로 CHA에 보냅니다.'
  );
describe(
  2027,
  1,
  'MIL NOP',
  '두 원픽이 모두 4순위 이내인 경우',
  '앞선 순번은 NOP가 받습니다. 나머지 픽이 1~4순위면 NOP가 두 장을 모두 갖고 5~30순위면 그 한 장은 ATL로 갑니다.'
);
describe(
  2027,
  1,
  'SAS',
  '16순위까지는 SAC, 이후는 OKC',
  'SAS 자체 원픽이 1~16순위면 SAC로, 17~30순위면 OKC로 갑니다. SAS가 받는 ATL의 1라운드와 따로 정산합니다.'
);
describe(
  2027,
  2,
  'SAS',
  '네 구단의 마지막 순번과 교환',
  'OKC·HOU·IND·MIA 중 가장 늦은 순번과 SAS 자체 픽을 비교합니다. 앞선 순번은 SAS가 갖고 나머지 한 장은 MIA가 받습니다.'
);
pair(2028, 1, 'OKC', 'DAL');
describe(
  2028,
  1,
  'MIL POR',
  'POR과 WAS의 교환 순서',
  'POR이 MIL과 자체 픽 중 앞선 픽을 받습니다. WAS는 BKN·PHX 교환을 마친 뒤 MIL에 남은 한 장과 바꿀 수 있습니다. 2026년 CHI로 보낸 지명권의 보호 의무는 종료됐습니다.',
  ['draft2026']
);
describe(
  2028,
  2,
  'BOS',
  '1라운드 1순위와 연결',
  '46~60순위면 NYK가 받고, 31~45순위는 BOS가 갖습니다. 기존 표의 SAS 대체 조건은 1라운드 1순위와 2라운드 31~45순위가 겹쳐야 합니다. 새 추첨에서 1순위 팀의 2라운드는 46순위로 고정됩니다.'
);
describe(
  2028,
  2,
  'LAC CHA',
  'CHA가 먼저 선택',
  'CHA와 LAC 중 이른 픽은 CHA로 보냅니다. 남은 한 장은 DET 수령 후보에 넣고, 그 묶음에서 가장 늦은 순번이면 UTA에 보냅니다.'
);
describe(
  2028,
  2,
  'DEN',
  '2라운드 상위 3개 순번 보호',
  '31~33순위는 DEN이 보유하고 34~60순위는 WAS에 보냅니다.'
);
pair(2028, 2, 'LAL', 'WAS', 'ORL', 'WAS');
describe(
  2028,
  2,
  'MIA',
  '전년도 DAL의 1라운드 양도 여부',
  '2027년 DAL이 1~2순위면 MIA 원픽은 CHA가 받습니다. 3~30순위면 DET 수령 후보에 넣고 그중 마지막 순번은 UTA에 보냅니다.'
);
describe(
  2028,
  2,
  'NYK',
  'DET와 UTA 사이에서 결정',
  'DET가 NYK의 원픽을 수령 후보에 넣습니다. 이 묶음 중 가장 늦은 한 장만 UTA로 갑니다.'
);
describe(
  2028,
  2,
  'PHI',
  '1라운드 보호 시 대체 양도',
  'PHI의 1라운드가 1~8순위면 2라운드를 BKN에 보냅니다. 9~30순위면 BKN은 1라운드를 받고 PHI가 2라운드를 유지합니다.'
);
describe(
  2029,
  1,
  'POR BOS MIL',
  '세 장 중 두 번째는 WAS로',
  'POR·BOS·MIL 중 가장 이른 픽과 마지막 픽을 POR이 받고 중간 순번은 WAS로 보냅니다.'
);
describe(
  2029,
  1,
  'HOU DAL PHX',
  'HOU가 먼저 두 장을 선택',
  'HOU·DAL·PHX 중 앞선 두 장은 HOU에 보내고 마지막 한 장은 BKN에 보냅니다.'
);
describe(
  2029,
  1,
  'PHI LAC',
  'LAC 자체 1라운드의 상위 3순위 보호',
  'LAC가 1~3순위면 그대로 갖습니다. 4~30순위면 PHI가 자체 픽과 비교해 앞선 순번을 선택합니다. 박탈되는 지명권은 별도로 받은 IND 원픽입니다.',
  ['nbaLac']
);
for (const round of [1, 2] as const)
  describe(
    2029,
    round,
    round === 1 ? 'MEM ORL' : 'ORL',
    'ORL 상위 2순위 보호와 대체 지급',
    'ORL이 1~2순위면 원픽을 보유하고 2라운드를 MEM에 보냅니다. 그 밖에는 MEM이 두 팀의 1라운드 중 앞선 픽을 고르고 ORL이 2라운드를 보유합니다.'
  );
pair(2029, 2, 'ATL', 'MIA', 'CHA', 'OKC');
pair(2029, 2, 'IND', 'WAS', 'IND', 'POR');
describe(
  2029,
  2,
  'DEN',
  '세 해 동안 1라운드 보호 시 OKC로',
  'DEN의 1라운드가 2027~2029년에 세 번 모두 1~5순위로 보호되면 2라운드를 OKC에 보내는 조건입니다. 새 추첨은 3년 연속 상위 5순위를 금지해, 이 경로에서는 CHA가 받습니다.'
);
describe(
  2029,
  2,
  'DET MIL NYK',
  'DET가 두 장을 먼저 선택',
  'DET·MIL·NYK 중 앞선 두 장은 DET가 받고 마지막 한 장을 CHI에 보냅니다.'
);
pair(2030, 1, 'UTA', 'LAL');
describe(
  2030,
  1,
  'MEM WAS PHX',
  'WAS의 선택 후 MEM에 교환권',
  'WAS는 PHX와 자체 픽 중 앞선 순번을 갖습니다. MEM은 남은 한 장과 자체 픽 중 앞선 순번을 갖고 나머지 한 장은 PHX가 받습니다.'
);
describe(
  2030,
  2,
  'CHA',
  '마지막 다섯 순번만 BOS로',
  'CHA가 31~55순위면 보유하고 56~60순위면 BOS에 보냅니다.'
);
describe(
  2030,
  2,
  'DEN HOU MIA',
  'MEM이 첫 번째로 선택',
  'DEN·HOU·MIA 중 앞선 한 장은 MEM이 받고 나머지 두 장은 OKC가 받습니다.'
);
pair(2030, 2, 'LAC', 'UTA', 'CHA', 'UTA');
describe(2030, 2, 'MEM', '51순위부터 MIN으로', 'MEM은 31~50순위를 보유하고 51~60순위는 MIN에 보냅니다.');
pair(2030, 2, 'ORL', 'NOP');
pair(2031, 1, 'SAS', 'SAC');
pair(2031, 2, 'BOS', 'CLE', 'UTA', 'BOS');
describe(2032, 2, 'GSW', '51순위부터 MEM으로', 'GSW는 31~50순위를 보유하고 51~60순위는 MEM에 보냅니다.');
export function pickNote(id: string) {
  return Object.hasOwn(notes, id) ? notes[id] : undefined;
}

// 거래를 해석하는 규칙과 화면에서 함께 읽을 순번을 분리한다. 앞선 양도와 연동되는 경우에만 묶는다.
const linked: string[][] = [];
function connect(...pool: [number, 1 | 2, string][]) {
  linked.push(pool.flatMap(([yr, rd, teams]) => teams.split(' ').map((t) => [t, yr, rd].join(':'))));
}
connect([2027, 1, 'LAL'], [2027, 2, 'LAL']);
connect([2027, 1, 'DEN OKC LAC TOR'], [2028, 1, 'DEN'], [2029, 1, 'DEN'], [2029, 2, 'DEN'], [2030, 1, 'DEN']);
connect([2027, 1, 'MIA'], [2028, 1, 'MIA']);
connect([2027, 1, 'SAS'], [2027, 2, 'CHA SAC']);
connect([2027, 1, 'DAL'], [2028, 2, 'MIA LAC CHA NYK DET']);
connect([2027, 2, 'OKC HOU IND MIA SAS PHI PHX GSW']);
connect([2028, 1, 'SAS BOS LAC PHI PHX BKN WAS NYK MIL POR'], [2028, 2, 'BOS PHI']);
connect([2029, 1, 'MIN CHA UTA CLE'], [2029, 2, 'MIN']);
connect([2029, 1, 'ORL MEM'], [2029, 2, 'ORL']);
connect([2030, 1, 'GSW'], [2030, 2, 'GSW']);

export function relatedPicks(id: string) {
  const links = linked.find((g) => g.includes(id));
  if (links) return links;
  const note = pickNote(id);
  return note ? Object.keys(notes).filter((k) => notes[k] === note) : [id];
}
