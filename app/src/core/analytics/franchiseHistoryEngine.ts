import type {
  HallOfFameInductee,
  LeagueRecordsState,
  LeagueTradeRecord,
  NbaCupState,
  PlayerCareerStats,
  PlayerSeasonStats,
  RetiredJerseyEntry,
  SeasonHistoryRecord,
  Team,
} from '../../types/game';

export interface FranchiseEraMilestone {
  period: string;
  title: string;
  summary: string;
  championships?: number[];
  isUserEra?: boolean;
}

export interface FranchiseHistoricalLeaderSeed {
  holder: string;
  value: number;
}

export interface FranchiseHistorySeed {
  abbr: string;
  foundedYear: number;
  relocationHistory: string;
  homeArena: string;
  historicalChampionshipYears: number[];
  confTitles: number;
  historicalWins: number;
  historicalLosses: number;
  historicalHofCount: number;
  franchiseIdentity: string;
  eras: FranchiseEraMilestone[];
  leaders: {
    pts: FranchiseHistoricalLeaderSeed;
    reb: FranchiseHistoricalLeaderSeed;
    ast: FranchiseHistoricalLeaderSeed;
    stl: FranchiseHistoricalLeaderSeed;
    blk: FranchiseHistoricalLeaderSeed;
  };
}

export interface FranchiseStatLeaderComparison {
  statKey: 'pts' | 'reb' | 'ast' | 'stl' | 'blk';
  label: string;
  unit: string;
  historicalHolder: string;
  historicalValue: number;
  userEraHolder: string | null;
  userEraValue: number;
  brokenByUserEra: boolean;
  progressPct: number;
}

export interface FranchiseSeasonLedgerRow {
  season: string;
  record: string;
  winPct: string;
  confRank: string;
  resultLabel: string;
  isChampionship: boolean;
  isCupWinner: boolean;
  tradeCount: number;
  finalsMvpName?: string;
  isLive?: boolean;
}

export interface FranchiseKeyMoment {
  id: string;
  date: string;
  season: string;
  category: 'championship' | 'trade' | 'ceremony' | 'jersey' | 'hof';
  badge: string;
  title: string;
  detail: string;
}

export interface FranchiseHistoryProfile {
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamPrimaryColor: string;
  teamSecondaryColor: string;
  conference: 'East' | 'West';
  division: string;
  isUserTeam: boolean;
  foundedYear: number;
  relocationHistory: string;
  homeArena: string;
  franchiseIdentity: string;
  historicalChampionshipYears: number[];
  userEraChampionshipSeasons: string[];
  totalChampionships: number;
  confTitles: number;
  allTimeWins: number;
  allTimeLosses: number;
  allTimeWinPct: string;
  retiredJerseyCount: number;
  retiredJerseys: RetiredJerseyEntry[];
  totalHofCount: number;
  saveHofInductees: HallOfFameInductee[];
  eras: FranchiseEraMilestone[];
  statLeaders: FranchiseStatLeaderComparison[];
  seasonLedger: FranchiseSeasonLedgerRow[];
  keyMoments: FranchiseKeyMoment[];
}

export const FRANCHISE_HISTORY_SEEDS: Record<string, FranchiseHistorySeed> = {
  BOS: {
    abbr: 'BOS',
    foundedYear: 1946,
    relocationHistory: '보스턴 셀틱스 (1946~현재 · NBA 원년 프랜차이즈)',
    homeArena: 'TD 가든 (TD Garden)',
    historicalChampionshipYears: [1957, 1959, 1960, 1961, 1962, 1963, 1964, 1965, 1966, 1968, 1969, 1974, 1976, 1981, 1984, 1986, 2008, 2024],
    confTitles: 23,
    historicalWins: 3695,
    historicalLosses: 2515,
    historicalHofCount: 41,
    franchiseIdentity: 'NBA 최다 18회 우승에 빛나는 불멸의 녹색 왕조',
    eras: [
      { period: '1957~1969', title: '빌 러셀 & 레드 아워백 11회 우승 절대 왕조', summary: '8연속 우승을 포함해 13시즌 동안 11번 파이널을 제패한 프로스포츠 역사상 최강의 수비 왕조.', championships: [1957, 1959, 1960, 1961, 1962, 1963, 1964, 1965, 1966, 1968, 1969] },
      { period: '1980~1988', title: '래리 버드 빅3 황금기', summary: '래리 버드·케빈 맥헤일·로버트 패리시 트리오가 레이커스와 NBA 부흥기를 양분하며 3회 우승.', championships: [1981, 1984, 1986] },
      { period: '2008 · 2024', title: '빅3 부활과 제이슨 테이텀·브라운 18번째 배너', summary: '피어스·가넷·앨런의 2008 우승에 이어 테이텀·브라운 듀오가 2024년 NBA 단독 최다 18회 우승 달성.', championships: [2008, 2024] },
    ],
    leaders: {
      pts: { holder: 'John Havlicek', value: 26395 },
      reb: { holder: 'Bill Russell', value: 21620 },
      ast: { holder: 'Bob Cousy', value: 6945 },
      stl: { holder: 'Paul Pierce', value: 1583 },
      blk: { holder: 'Robert Parish', value: 1703 },
    },
  },
  LAL: {
    abbr: 'LAL',
    foundedYear: 1947,
    relocationHistory: '미니애폴리스 레이커스(1947~1960) → 로스앤젤레스 레이커스(1960~현재)',
    homeArena: '크립토닷컴 아레나 (Crypto.com Arena)',
    historicalChampionshipYears: [1949, 1950, 1952, 1953, 1954, 1972, 1980, 1982, 1985, 1987, 1988, 2000, 2001, 2002, 2009, 2010, 2020],
    confTitles: 32,
    historicalWins: 3598,
    historicalLosses: 2480,
    historicalHofCount: 38,
    franchiseIdentity: '슈퍼스타 계보와 쇼타임·맘바 정신의 할리우드 왕조',
    eras: [
      { period: '1949~1954 · 1972', title: '조지 마이컨 초기 왕조 & 33연승 전설', summary: 'NBA 최초의 슈퍼스타 센터 조지 마이컨의 5회 우승과 제리 웨스트·윌트 체임벌린의 1972 우승.', championships: [1949, 1950, 1952, 1953, 1954, 1972] },
      { period: '1980~1988', title: '매직 존슨 & 카림 압둘자바 쇼타임 레이커스', summary: '화려한 속공 농구로 1980년대 5회 우승을 거머쥐며 글로벌 NBA 시대를 연 쇼타임 왕조.', championships: [1980, 1982, 1985, 1987, 1988] },
      { period: '2000~2020', title: '샤크·코비 쓰리핏, 맘바 백투백 & 2020 버블 우승', summary: '샤킬 오닐과 코비 브라이언트의 3연패, 코비-파우 가솔 2연패, 르브론 제임스의 17번째 배너까지 이어진 슈퍼스타 계보.', championships: [2000, 2001, 2002, 2009, 2010, 2020] },
    ],
    leaders: {
      pts: { holder: 'Kobe Bryant', value: 33643 },
      reb: { holder: 'Elgin Baylor', value: 11463 },
      ast: { holder: 'Magic Johnson', value: 10141 },
      stl: { holder: 'Kobe Bryant', value: 1944 },
      blk: { holder: 'Kareem Abdul-Jabbar', value: 2694 },
    },
  },
  GSW: {
    abbr: 'GSW',
    foundedYear: 1946,
    relocationHistory: '필라델피아(1946~1962) → 샌프란시스코(1962~1971) → 골든스테이트(1971~현재)',
    homeArena: '체이스 센터 (Chase Center)',
    historicalChampionshipYears: [1947, 1956, 1975, 2015, 2017, 2018, 2022],
    confTitles: 12,
    historicalWins: 3015,
    historicalLosses: 3175,
    historicalHofCount: 28,
    franchiseIdentity: '3점슛 혁명으로 현대 농구를 재정의한 베이 에어리어 왕조',
    eras: [
      { period: '1947~1975', title: '원년 초대 챔피언 · 윌트 100득점 · 릭 배리 우승', summary: 'BAA 원년 우승과 윌트 체임벌린의 전설적 득점 행진, 1975년 릭 배리의 파이널 스윕 우승.', championships: [1947, 1956, 1975] },
      { period: '2015~2019', title: '스플래시 브라더스 & 73승 현대 농구 혁명', summary: '스테픈 커리·클레이 톰슨·드레이먼드 그린·케빈 듀란트가 5년 연속 파이널 진출 및 3회 우승.', championships: [2015, 2017, 2018] },
      { period: '2022~현재', title: '커리 첫 파이널 MVP와 4번째 왕조 링', summary: '부상과 리툴링을 딛고 2022년 보스턴을 꺾으며 현대 NBA 대표 왕조임을 증명.', championships: [2022] },
    ],
    leaders: {
      pts: { holder: 'Stephen Curry', value: 25386 },
      reb: { holder: 'Nate Thurmond', value: 12771 },
      ast: { holder: 'Stephen Curry', value: 6540 },
      stl: { holder: 'Stephen Curry', value: 1553 },
      blk: { holder: 'Adonal Foyle', value: 1140 },
    },
  },
  CHI: {
    abbr: 'CHI',
    foundedYear: 1966,
    relocationHistory: '시카고 불스 (1966~현재)',
    homeArena: '유나이티드 센터 (United Center)',
    historicalChampionshipYears: [1991, 1992, 1993, 1996, 1997, 1998],
    confTitles: 6,
    historicalWins: 2425,
    historicalLosses: 2335,
    historicalHofCount: 15,
    franchiseIdentity: '마이클 조던의 2회 쓰리핏(6전 전승) 신화를 품은 바람의 도시',
    eras: [
      { period: '1991~1993', title: '마이클 조던 · 스코티 피펜 1차 쓰리핏', summary: '필 잭슨의 트라이앵글 오펜스와 조던의 절대적 클러치 지배력으로 3년 연속 NBA 정상.', championships: [1991, 1992, 1993] },
      { period: '1996~1998', title: '72승 10패 & 라스트 댄스 2차 쓰리핏', summary: '데니스 로드맨 가세 후 72승 신화와 1998 라스트 댄스로 파이널 6전 6승 무패 신화 완성.', championships: [1996, 1997, 1998] },
      { period: '2010~2015', title: '데릭 로즈 최연소 MVP 시대', summary: '시카고 토박이 가드 데릭 로즈가 22세 역대 최연소 MVP를 수상하며 동부 최강 전력 회복.' },
    ],
    leaders: {
      pts: { holder: 'Michael Jordan', value: 29277 },
      reb: { holder: 'Michael Jordan', value: 5836 },
      ast: { holder: 'Michael Jordan', value: 5012 },
      stl: { holder: 'Michael Jordan', value: 2306 },
      blk: { holder: 'Artis Gilmore', value: 1029 },
    },
  },
  SAS: {
    abbr: 'SAS',
    foundedYear: 1967,
    relocationHistory: '댈러스 채퍼럴스(ABA, 1967) → 샌안토니오 스퍼스(1973~현재)',
    homeArena: '프로스트 뱅크 센터 (Frost Bank Center)',
    historicalChampionshipYears: [1999, 2003, 2005, 2007, 2014],
    confTitles: 6,
    historicalWins: 2345,
    historicalLosses: 1625,
    historicalHofCount: 16,
    franchiseIdentity: '팀 던컨·포포비치의 20년 스몰마켓 모범 왕조와 웸반야마 신시대',
    eras: [
      { period: '1999~2007', title: '트윈 타워 & 빅3(던컨·파커·지노빌리) 4회 우승', summary: '데이비드 로빈슨과 팀 던컨에서 시작해 국제 스타 빅3로 이어진 철벽 수비·팀농구 왕조.', championships: [1999, 2003, 2005, 2007] },
      { period: '2014', title: '뷰티풀 게임(The Beautiful Game) 5번째 우승', summary: '역대 최고 수준의 볼 무브먼트와 카와이 레너드 FMVP 활약으로 마이애미 히트를 완파.', championships: [2014] },
      { period: '2023~현재', title: '빅터 웸반야마 프랜차이즈 제2왕조 서막', summary: '세기의 재능 웸반야마를 중심으로 스퍼스 차세대 왕조 재건 돌입.' },
    ],
    leaders: {
      pts: { holder: 'Tim Duncan', value: 26496 },
      reb: { holder: 'Tim Duncan', value: 15091 },
      ast: { holder: 'Tony Parker', value: 6829 },
      stl: { holder: 'Manu Ginobili', value: 1392 },
      blk: { holder: 'Tim Duncan', value: 3020 },
    },
  },
  MIA: {
    abbr: 'MIA',
    foundedYear: 1988,
    relocationHistory: '마이애미 히트 (1988~현재)',
    homeArena: '카세야 센터 (Kaseya Center)',
    historicalChampionshipYears: [2006, 2012, 2013],
    confTitles: 7,
    historicalWins: 1555,
    historicalLosses: 1410,
    historicalHofCount: 9,
    franchiseIdentity: '팻 라일리·드웨인 웨이드가 세운 강인한 히트 컬처(Heat Culture)',
    eras: [
      { period: '2006', title: '드웨인 웨이드 & 샤킬 오닐 구단 첫 우승', summary: '파이널 0-2 열세를 뒤집은 웨이드의 역사적 4연승 역전극과 구단 최초 래리 오브라이언 트로피.', championships: [2006] },
      { period: '2010~2014', title: '르브론·웨이드·보쉬 빅3 4년 연속 파이널', summary: '27연승 신화와 레이 앨런의 기적적 3점슛으로 2012·2013 백투백 우승 달성.', championships: [2012, 2013] },
      { period: '2020~2024', title: '지미 버틀러 & 스포엘스트라 언더독 파이널 2회', summary: '8번 시드 파이널 진출을 포함해 전술과 투지로 동부를 뒤흔든 히트 컬처의 정점.' },
    ],
    leaders: {
      pts: { holder: 'Dwyane Wade', value: 21556 },
      reb: { holder: 'Udonis Haslem', value: 5791 },
      ast: { holder: 'Dwyane Wade', value: 5310 },
      stl: { holder: 'Dwyane Wade', value: 1492 },
      blk: { holder: 'Alonzo Mourning', value: 1625 },
    },
  },
  PHI: {
    abbr: 'PHI',
    foundedYear: 1946,
    relocationHistory: '시러큐스 내셔널스(1946~1963) → 필라델피아 세븐티식서스(1963~현재)',
    homeArena: '웰스 파고 센터 (Wells Fargo Center)',
    historicalChampionshipYears: [1955, 1967, 1983],
    confTitles: 9,
    historicalWins: 3130,
    historicalLosses: 2910,
    historicalHofCount: 24,
    franchiseIdentity: '윌트·닥터J·아이버슨·엠비드로 이어지는 동부 전통 명가',
    eras: [
      { period: '1955 · 1967', title: '돌프 셰이스 초대 우승 & 윌트 체임벌린 68승 왕조', summary: '1967년 보스턴의 8연패를 끊고 68승으로 NBA 정상에 오른 전설의 팀.', championships: [1955, 1967] },
      { period: '1983', title: '모제스 말론 & 줄리어스 어빙 "Fo, Fo, Fo" 우승', summary: '플레이오프 12승 1패의 압도적 전적으로 레이커스를 스윕하며 우승.', championships: [1983] },
      { period: '2001 · 2018~현재', title: '앨런 아이버슨 MVP & 더 프로세스(조엘 엠비드)', summary: '아이버슨의 2001 파이널 투혼과 엠비드의 2023 MVP로 이어진 필라델피아의 자존심.' },
    ],
    leaders: {
      pts: { holder: 'Hal Greer', value: 21586 },
      reb: { holder: 'Dolph Schayes', value: 11256 },
      ast: { holder: 'Maurice Cheeks', value: 6212 },
      stl: { holder: 'Maurice Cheeks', value: 1942 },
      blk: { holder: 'Julius Erving', value: 1293 },
    },
  },
  DET: {
    abbr: 'DET',
    foundedYear: 1941,
    relocationHistory: '포트웨인 피스턴스(1941~1957) → 디트로이트 피스턴스(1957~현재)',
    homeArena: '리틀 시저스 아레나 (Little Caesars Arena)',
    historicalChampionshipYears: [1989, 1990, 2004],
    confTitles: 7,
    historicalWins: 2885,
    historicalLosses: 3210,
    historicalHofCount: 20,
    franchiseIdentity: '배드 보이스와 2004 블루칼라 수비로 증명한 철벽 팀농구',
    eras: [
      { period: '1989~1990', title: '아이재아 토마스 "배드 보이스" 백투백 우승', summary: '조던 룰과 거친 수비, 두터운 벤치로 레이커스와 포틀랜드를 제압한 백투백 왕조.', championships: [1989, 1990] },
      { period: '2004~2008', title: '천시 빌럽스·벤 월러스 2004 기적의 수비 우승', summary: '슈퍼스타 군단 레이커스를 4-1로 격파하며 "수비가 우승을 만든다"는 명제를 증명.', championships: [2004] },
      { period: '2021~현재', title: '케이드 커닝햄 중심 젊은 디트로이트 재건', summary: '피지컬과 수비 DNA를 계승하며 동부 플레이오프 복귀를 노리는 리빌딩 코어.' },
    ],
    leaders: {
      pts: { holder: 'Isiah Thomas', value: 18822 },
      reb: { holder: 'Bill Laimbeer', value: 9430 },
      ast: { holder: 'Isiah Thomas', value: 9061 },
      stl: { holder: 'Isiah Thomas', value: 1861 },
      blk: { holder: 'Ben Wallace', value: 1486 },
    },
  },
  NYK: {
    abbr: 'NYK',
    foundedYear: 1946,
    relocationHistory: '뉴욕 닉스 (1946~현재 · NBA 원년 프랜차이즈)',
    homeArena: '매디슨 스퀘어 가든 (Madison Square Garden)',
    historicalChampionshipYears: [1970, 1973],
    confTitles: 8,
    historicalWins: 3025,
    historicalLosses: 3175,
    historicalHofCount: 27,
    franchiseIdentity: '농구의 성지 매디슨 스퀘어 가든을 품은 세계 최대 마켓',
    eras: [
      { period: '1970 · 1973', title: '윌리스 리드 & 월트 프레이저의 스마트 팀농구 우승', summary: '부상 투혼의 윌리스 리드 7차전 등장 신화와 완벽한 이타적 농구로 2회 우승.', championships: [1970, 1973] },
      { period: '1990~1999', title: '패트릭 유잉 & 8번 시드 파이널 진출 시대', summary: '1994·1999 파이널 진출로 매디슨 스퀘어 가든의 열기를 최고조로 끌어올린 터프 닉스.' },
      { period: '2022~현재', title: '제일런 브런슨 부활과 50년 만의 우승 도전', summary: '브런슨 영입과 강인한 수비 정체성 회복으로 동부 최상위 컨텐더 복귀.' },
    ],
    leaders: {
      pts: { holder: 'Patrick Ewing', value: 23665 },
      reb: { holder: 'Patrick Ewing', value: 10759 },
      ast: { holder: 'Walt Frazier', value: 4791 },
      stl: { holder: 'Walt Frazier', value: 1061 },
      blk: { holder: 'Patrick Ewing', value: 2758 },
    },
  },
  HOU: {
    abbr: 'HOU',
    foundedYear: 1967,
    relocationHistory: '샌디에이고 로키츠(1967~1971) → 휴스턴 로키츠(1971~현재)',
    homeArena: '도요타 센터 (Toyota Center)',
    historicalChampionshipYears: [1994, 1995],
    confTitles: 4,
    historicalWins: 2425,
    historicalLosses: 2265,
    historicalHofCount: 14,
    franchiseIdentity: '하킴 올라주원의 "챔피언의 심장"과 현대 모리볼 3점 혁명',
    eras: [
      { period: '1994~1995', title: '하킴 올라주원 백투백 & 6번 시드 클러치 시티', summary: '드림 셰이크와 클라이드 드렉슬러의 합류로 1994·1995 2연속 파이널 제패.', championships: [1994, 1995] },
      { period: '2002~2009', title: '야오밍 & 트레이시 맥그레디 22연승 시대', summary: '글로벌 아이콘 야오밍과 T-Mac 콤비로 아시아 시장과 서부 강호 입지 확립.' },
      { period: '2013~현재', title: '제임스 하든 65승 시대 → 젊은 로켓츠 부상', summary: '하든의 역사적 득점왕 행진에 이어 셍귄·아멘 톰슨 등 차세대 코어로 재도약.' },
    ],
    leaders: {
      pts: { holder: 'Hakeem Olajuwon', value: 26511 },
      reb: { holder: 'Hakeem Olajuwon', value: 13382 },
      ast: { holder: 'James Harden', value: 4796 },
      stl: { holder: 'Hakeem Olajuwon', value: 2088 },
      blk: { holder: 'Hakeem Olajuwon', value: 3740 },
    },
  },
  MIL: {
    abbr: 'MIL',
    foundedYear: 1968,
    relocationHistory: '밀워키 벅스 (1968~현재)',
    homeArena: '파이서브 포럼 (Fiserv Forum)',
    historicalChampionshipYears: [1971, 2021],
    confTitles: 3,
    historicalWins: 2440,
    historicalLosses: 2155,
    historicalHofCount: 15,
    franchiseIdentity: '카림에서 야니스까지 50년 만에 정상에 복귀한 스몰마켓의 자부심',
    eras: [
      { period: '1971', title: '카림 압둘자바 & 오스카 로버트슨 창단 3년 만의 우승', summary: 'NBA 역사상 가장 빠른 창단 3시즌 만의 66승 파이널 제패.', championships: [1971] },
      { period: '1980~2001', title: '시드니 몬크리프 강호 시절 & 레이 앨런 빅3', summary: '1980년대 꾸준한 50승 강호 계보와 2001 동부 파이널 7차전 명승부.' },
      { period: '2018~현재', title: '야니스 아데토쿤보 2× MVP & 50년 만의 2021 우승', summary: '파이널 6차전 50득점 괴물 퍼포먼스로 밀워키에 반세기 만의 우승 배너 헌정.', championships: [2021] },
    ],
    leaders: {
      pts: { holder: 'Giannis Antetokounmpo', value: 20538 },
      reb: { holder: 'Giannis Antetokounmpo', value: 8530 },
      ast: { holder: 'Giannis Antetokounmpo', value: 4456 },
      stl: { holder: 'Quinn Buckner', value: 1042 },
      blk: { holder: 'Giannis Antetokounmpo', value: 1064 },
    },
  },
  OKC: {
    abbr: 'OKC',
    foundedYear: 1967,
    relocationHistory: '시애틀 슈퍼소닉스(1967~2008) → 오클라호마시티 썬더(2008~현재)',
    homeArena: '페이콤 센터 (Paycom Center)',
    historicalChampionshipYears: [1979, 2025],
    confTitles: 5,
    historicalWins: 2540,
    historicalLosses: 2150,
    historicalHofCount: 13,
    franchiseIdentity: '샘 프레스티 드래프트 안목과 SGA 시대로 완성한 최강 리빌딩 교과서',
    eras: [
      { period: '1979 · 1996', title: '시애틀 슈퍼소닉스 첫 우승 & 페이튼-켐프 시대', summary: '1979년 거스 윌리엄스·데니스 존슨의 우승과 1996년 게리 페이튼의 64승 파이널 진출.', championships: [1979] },
      { period: '2010~2019', title: '듀란트 · 웨스트브룩 · 하든 MVP 트리오 시대', summary: '3명의 미래 MVP를 연속 지명하며 2012 파이널 진출과 웨스트브룩 트리플더블 MVP 신화.' },
      { period: '2024~현재', title: '샤이 길저스-알렉산더(SGA) MVP & 2025 첫 OKC 우승', summary: '압도적 픽 자산과 SGA·제일런 윌리엄스·쳇 홈그렌 코어로 오클라호마시티 시대 첫 우승 달성.', championships: [2025] },
    ],
    leaders: {
      pts: { holder: 'Russell Westbrook', value: 18859 },
      reb: { holder: 'Jack Sikma', value: 7729 },
      ast: { holder: 'Gary Payton', value: 7384 },
      stl: { holder: 'Gary Payton', value: 2107 },
      blk: { holder: 'Serge Ibaka', value: 1300 },
    },
  },
  DEN: {
    abbr: 'DEN',
    foundedYear: 1967,
    relocationHistory: '덴버 로키츠(ABA, 1967) → 덴버 너기츠(1974~현재)',
    homeArena: '볼 아레나 (Ball Arena · 해발 1,609m)',
    historicalChampionshipYears: [2023],
    confTitles: 1,
    historicalWins: 2045,
    historicalLosses: 1925,
    historicalHofCount: 11,
    franchiseIdentity: '고지대 홈코트와 니콜라 요키치의 역사적 패싱 센터 왕조',
    eras: [
      { period: '1980~1994', title: '알렉스 잉글리시 고속 농구 & 무톰보 8번 시드 업셋', summary: '1980년대 최다 득점자 잉글리시와 1994년 NBA 최초 8번 시드 1R 업셋 기적.' },
      { period: '2003~2013', title: '카멜로 앤서니 서부 파이널 & 57승 시대', summary: '앤서니와 천시 빌럽스의 2009 서부 파이널 진출로 덴버 농구 부흥.' },
      { period: '2020~현재', title: '니콜라 요키치 3× MVP & 2023 구단 창단 첫 우승', summary: '2라운드 41순위 신화 요키치와 자말 머레이가 창단 47년 만에 첫 NBA 우승 배너 헌정.', championships: [2023] },
    ],
    leaders: {
      pts: { holder: 'Alex English', value: 21645 },
      reb: { holder: 'Dan Issel', value: 6630 },
      ast: { holder: 'Nikola Jokic', value: 5383 },
      stl: { holder: 'Fat Lever', value: 1167 },
      blk: { holder: 'Dikembe Mutombo', value: 1486 },
    },
  },
  DAL: {
    abbr: 'DAL',
    foundedYear: 1980,
    relocationHistory: '댈러스 매버릭스 (1980~현재)',
    homeArena: '아메리칸 에어라인스 센터 (American Airlines Center)',
    historicalChampionshipYears: [2011],
    confTitles: 3,
    historicalWins: 1845,
    historicalLosses: 1795,
    historicalHofCount: 7,
    franchiseIdentity: '덕 노비츠키 21년 원클럽 신화와 2011 위대한 우승 여정',
    eras: [
      { period: '1984~1990', title: '마크 어과이어 & 롤랜도 블랙먼 창단 초기 강호', summary: '창단 8년 만에 서부 파이널 7차전까지 진출한 댈러스 첫 전성기.' },
      { period: '2000~2019', title: '덕 노비츠키 21년 원클럽 & 2011 기적의 우승', summary: '레이커스·오클라호마·마이애미 빅3를 연파한 NBA 역사상 가장 위대한 단일 우승 여정.', championships: [2011] },
      { period: '2018~현재', title: '유럽 슈퍼스타 계보와 2024 파이널 진출', summary: '노비츠키 이후 차세대 코어와 2024 서부 우승으로 댈러스 프랜차이즈 명맥 계승.' },
    ],
    leaders: {
      pts: { holder: 'Dirk Nowitzki', value: 31560 },
      reb: { holder: 'Dirk Nowitzki', value: 11489 },
      ast: { holder: 'Derek Harper', value: 5111 },
      stl: { holder: 'Derek Harper', value: 1551 },
      blk: { holder: 'Shawn Bradley', value: 1250 },
    },
  },
  CLE: {
    abbr: 'CLE',
    foundedYear: 1970,
    relocationHistory: '클리블랜드 캐벌리어스 (1970~현재)',
    homeArena: '로켓 모기지 필드하우스 (Rocket Mortgage FieldHouse)',
    historicalChampionshipYears: [2016],
    confTitles: 5,
    historicalWins: 2110,
    historicalLosses: 2350,
    historicalHofCount: 7,
    franchiseIdentity: '2016 파이널 1-3 대역전 우승 "Cleveland, This is for you!"',
    eras: [
      { period: '1987~1994', title: '마크 프라이스 & 브래드 도허티 강호 시대', summary: '조던의 불스와 동부 패권을 다퉜던 50승 정통 팀농구 전성기.' },
      { period: '2003~2018', title: '르브론 제임스 2기 & 2016 73승 워리어스 1-3 역전 우승', summary: '더 블록과 카이리 어빙의 3점슛으로 클리블랜드에 52년 만의 프로스포츠 우승 선사.', championships: [2016] },
      { period: '2022~현재', title: '도노반 미첼 · 모블리 · 갈랜드 신흥 동부 강호', summary: '젊은 트윈타워와 엘리트 백코트 조합으로 60승권 동부 최강 전력 구축.' },
    ],
    leaders: {
      pts: { holder: 'LeBron James', value: 23119 },
      reb: { holder: 'LeBron James', value: 6190 },
      ast: { holder: 'LeBron James', value: 6228 },
      stl: { holder: 'LeBron James', value: 1376 },
      blk: { holder: 'Zydrunas Ilgauskas', value: 1269 },
    },
  },
  TOR: {
    abbr: 'TOR',
    foundedYear: 1995,
    relocationHistory: '토론토 랩터스 (1995~현재 · NBA 유일 캐나다 구단)',
    homeArena: '스코샤뱅크 아레나 (Scotiabank Arena)',
    historicalChampionshipYears: [2019],
    confTitles: 1,
    historicalWins: 1135,
    historicalLosses: 1255,
    historicalHofCount: 4,
    franchiseIdentity: '캐나다 농구 붐과 2019 "We The North" 감동의 첫 우승',
    eras: [
      { period: '1999~2004', title: '빈스 카터 "에어 캐나다" 신드롬', summary: '2000 덩크 콘테스트와 화려한 하이라이트로 캐나다 전역에 농구 열풍을 일으킨 시대.' },
      { period: '2014~2020', title: '카일 라우리·더로잔 & 2019 카와이 레너드 첫 우승', summary: '7차전 4번 튕긴 버저비터와 골든스테이트 격파로 미국 외 지역 최초 NBA 우승 달성.', championships: [2019] },
      { period: '2022~현재', title: '스코티 반즈 중심 차세대 랩터스 재편', summary: '신인왕 스코티 반즈를 축으로 윙 중심 현대 농구 코어 재건.' },
    ],
    leaders: {
      pts: { holder: 'DeMar DeRozan', value: 13296 },
      reb: { holder: 'Chris Bosh', value: 4776 },
      ast: { holder: 'Kyle Lowry', value: 4277 },
      stl: { holder: 'Kyle Lowry', value: 873 },
      blk: { holder: 'Chris Bosh', value: 600 },
    },
  },
  POR: {
    abbr: 'POR',
    foundedYear: 1970,
    relocationHistory: '포틀랜드 트레일블레이저스 (1970~현재)',
    homeArena: '모다 센터 (Moda Center)',
    historicalChampionshipYears: [1977],
    confTitles: 3,
    historicalWins: 2330,
    historicalLosses: 2130,
    historicalHofCount: 9,
    franchiseIdentity: '립 시티(Rip City)의 뜨거운 팬덤과 빌 월튼·드렉슬러·릴라드의 전설',
    eras: [
      { period: '1977', title: '빌 월튼 & 잭 램지 "블레이저매니아" 첫 우승', summary: '완벽한 팀 패싱 농구로 필라델피아를 꺾고 립 시티에 첫 우승 배너 선사.', championships: [1977] },
      { period: '1990~1992', title: '클라이드 드렉슬러 파이널 2회 진출 시대', summary: '서부 최강 공격력을 앞세워 3년 사이 2번의 NBA 파이널 무대 진출.' },
      { period: '2012~2023', title: '데미안 릴라드 "데임 타임" 클러치 전설', summary: '두 차례 시리즈 끝내기 3점 버저비터로 포틀랜드 역대 최다 득점자로 등극.' },
    ],
    leaders: {
      pts: { holder: 'Damian Lillard', value: 19376 },
      reb: { holder: 'LaMarcus Aldridge', value: 5434 },
      ast: { holder: 'Terry Porter', value: 5319 },
      stl: { holder: 'Clyde Drexler', value: 1795 },
      blk: { holder: 'Mychal Thompson', value: 768 },
    },
  },
  WAS: {
    abbr: 'WAS',
    foundedYear: 1961,
    relocationHistory: '시카고(1961) → 볼티모어(1963) → 워싱턴 불리츠(1973) → 위저즈(1997~현재)',
    homeArena: '캐피털 원 아레나 (Capital One Arena)',
    historicalChampionshipYears: [1978],
    confTitles: 4,
    historicalWins: 2295,
    historicalLosses: 2885,
    historicalHofCount: 14,
    franchiseIdentity: '웨스 언셀드·엘빈 헤이즈의 1978 우승과 수도 워싱턴의 재건 도전',
    eras: [
      { period: '1975~1979', title: '웨스 언셀드 & 엘빈 헤이즈 1978 파이널 우승', summary: '4시즌 동안 3회 파이널 진출과 1978년 시애틀 원정 7차전 승리로 우승.', championships: [1978] },
      { period: '2005~2018', title: '길버트 아레나스 "에이전트 제로" & 존 월-브래들리 빌', summary: '화끈한 클러치 득점력과 월-빌 백코트로 동부 세미파이널 단골 진출.' },
      { period: '2023~현재', title: '완전 리빌딩 & 드래프트 중심 젊은 코어 육성', summary: '장기 자산 축적을 통해 수도 프랜차이즈의 반등을 준비하는 시기.' },
    ],
    leaders: {
      pts: { holder: 'Elvin Hayes', value: 15551 },
      reb: { holder: 'Wes Unseld', value: 13769 },
      ast: { holder: 'John Wall', value: 5282 },
      stl: { holder: 'Greg Ballard', value: 762 },
      blk: { holder: 'Elvin Hayes', value: 1558 },
    },
  },
  ATL: {
    abbr: 'ATL',
    foundedYear: 1946,
    relocationHistory: '트라이시티즈(1946) → 밀워키(1951) → 세인트루이스(1955) → 애틀랜타 호크스(1968~현재)',
    homeArena: '스테이트 팜 아레나 (State Farm Arena)',
    historicalChampionshipYears: [1958],
    confTitles: 4,
    historicalWins: 2970,
    historicalLosses: 3060,
    historicalHofCount: 20,
    franchiseIdentity: '밥 페팃의 1958 우승과 도미니크 윌킨스의 공중 쇼타임',
    eras: [
      { period: '1957~1961', title: '밥 페팃 세인트루이스 호크스 1958 우승', summary: '빌 러셀의 보스턴 셀틱스를 파이널에서 꺾은 유일한 1950년대 팀.', championships: [1958] },
      { period: '1983~1994', title: '도미니크 윌킨스 "휴먼 하이라이트 필름"', summary: '폭발적 덩크와 득점왕 활약으로 애틀랜타의 상징으로 자리매김.' },
      { period: '2015 · 2021~현재', title: '60승 팀농구 & 트레이 영 동부 파이널 돌풍', summary: '2015년 60승 동부 1위와 2021년 트레이 영의 매디슨 스퀘어 가든 정복 신화.' },
    ],
    leaders: {
      pts: { holder: 'Dominique Wilkins', value: 23292 },
      reb: { holder: 'Bob Pettit', value: 12849 },
      ast: { holder: 'Trae Young', value: 4748 },
      stl: { holder: 'Mookie Blaylock', value: 1321 },
      blk: { holder: 'Tree Rollins', value: 2283 },
    },
  },
  SAC: {
    abbr: 'SAC',
    foundedYear: 1923,
    relocationHistory: '로체스터 로열스(1945) → 신시내티(1957) → 캔자스시티(1972) → 새크라멘토 킹스(1985~현재)',
    homeArena: '골든 1 센터 (Golden 1 Center)',
    historicalChampionshipYears: [1951],
    confTitles: 1,
    historicalWins: 2790,
    historicalLosses: 3290,
    historicalHofCount: 17,
    franchiseIdentity: '오스카 로버트슨·크리스 웨버 프린스턴 오펜스와 "Light The Beam!"',
    eras: [
      { period: '1951 · 1960s', title: '로체스터 로열스 우승 & 오스카 로버트슨 트리플더블', summary: '1951년 구단 최초 우승과 빅 O의 전무후무한 시즌 평균 트리플더블 대기록.', championships: [1951] },
      { period: '1999~2004', title: '크리스 웨버 · 스토야코비치 · 비비 2002 명품 패싱 농구', summary: 'NBA 역사상 가장 아름다운 프린스턴 오펜스로 서부 파이널 7차전 명승부 연출.' },
      { period: '2023~현재', title: '"Light The Beam!" 16년 만의 플레이오프 복귀', summary: '보라색 레이저 빔 세리머니와 화끈한 공격 농구로 새크라멘토 열기 부활.' },
    ],
    leaders: {
      pts: { holder: 'Oscar Robertson', value: 22009 },
      reb: { holder: 'Sam Lacey', value: 9353 },
      ast: { holder: 'Oscar Robertson', value: 7731 },
      stl: { holder: 'Sam Lacey', value: 950 },
      blk: { holder: 'Sam Lacey', value: 1098 },
    },
  },
  BKN: {
    abbr: 'BKN',
    foundedYear: 1967,
    relocationHistory: '뉴저지 아메리칸스(ABA, 1967) → 뉴욕/뉴저지 네츠 → 브루클린 네츠(2012~현재)',
    homeArena: '바클레이스 센터 (Barclays Center)',
    historicalChampionshipYears: [],
    confTitles: 2,
    historicalWins: 1690,
    historicalLosses: 2280,
    historicalHofCount: 11,
    franchiseIdentity: '닥터J ABA 2회 우승과 제이슨 키드 백투백 파이널 · 브루클린 리빌딩',
    eras: [
      { period: '1974 · 1976', title: '줄리어스 어빙 ABA 2회 우승 전설', summary: 'NBA 합병 전 닥터J의 경이로운 플레이로 ABA 2회 정상 제패.' },
      { period: '2002~2003', title: '제이슨 키드 · 빈스 카터 뉴저지 연속 파이널 진출', summary: '제이슨 키드 영입 즉시 2년 연속 동부 컨퍼런스 우승 달성.' },
      { period: '2020~현재', title: '브루클린 빅3 도전과 대규모 1R 픽 리빌딩', summary: '풍부한 드래프트 픽 자산을 기반으로 브루클린 첫 우승을 향한 전면 재편.' },
    ],
    leaders: {
      pts: { holder: 'Brook Lopez', value: 10444 },
      reb: { holder: 'Buck Williams', value: 7576 },
      ast: { holder: 'Jason Kidd', value: 4620 },
      stl: { holder: 'Jason Kidd', value: 950 },
      blk: { holder: 'Brook Lopez', value: 972 },
    },
  },
  IND: {
    abbr: 'IND',
    foundedYear: 1967,
    relocationHistory: '인디애나 페이서스 (ABA 1967 → NBA 1976~현재)',
    homeArena: '게인브리지 필드하우스 (Gainbridge Fieldhouse)',
    historicalChampionshipYears: [],
    confTitles: 2,
    historicalWins: 2010,
    historicalLosses: 1960,
    historicalHofCount: 9,
    franchiseIdentity: '농구의 고장 인디애나, 레지 밀러 타임과 할리버튼의 초고속 농구',
    eras: [
      { period: '1970~1973', title: 'ABA 최강 왕조 3회 우승', summary: '멜 대니얼스·조지 맥기니스와 함께 ABA 3회 우승을 휩쓴 농구 성지의 자부심.' },
      { period: '1994~2000', title: '레지 밀러 "밀러 타임" & 2000 파이널 진출', summary: '8.9초 8득점 기적과 2000년 첫 NBA 파이널 진출을 이끈 클러치 슈터의 전설.' },
      { period: '2013~현재', title: '폴 조지 동부 파이널 → 타이리스 할리버튼 고속 혁명', summary: '리그 최상위 페이스와 스페이싱으로 NBA 파이널 정상에 도전하는 페이서스.' },
    ],
    leaders: {
      pts: { holder: 'Reggie Miller', value: 25279 },
      reb: { holder: 'Mel Daniels', value: 7643 },
      ast: { holder: 'Reggie Miller', value: 4141 },
      stl: { holder: 'Reggie Miller', value: 1505 },
      blk: { holder: 'Jermaine ONeal', value: 1245 },
    },
  },
  CHA: {
    abbr: 'CHA',
    foundedYear: 1988,
    relocationHistory: '샬럿 호네츠(1988~2002) → 밥캐츠(2004~2014) → 샬럿 호네츠(2014~현재)',
    homeArena: '스펙트럼 센터 (Spectrum Center)',
    historicalChampionshipYears: [],
    confTitles: 0,
    historicalWins: 1205,
    historicalLosses: 1625,
    historicalHofCount: 3,
    franchiseIdentity: '래리 존슨·알론조 모닝의 90년대 열풍과 라멜로 볼 쇼타임',
    eras: [
      { period: '1992~1998', title: '래리 존슨 · 모닝 · 글렌 라이스 50승 열풍', summary: 'NBA 최고 관중 동원 기록을 세웠던 1990년대 청록색 호네츠 전성기.' },
      { period: '2014~2019', title: '켐바 워커 프랜차이즈 최다 득점자 시대', summary: '구단명 호네츠 복원과 함께 켐바 워커가 구단 통산 득점 1위 등극.' },
      { period: '2020~현재', title: '라멜로 볼 · 브랜든 밀러 젊은 백코트 재도약', summary: '화려한 패싱과 외곽 화력으로 창단 첫 컨퍼런스 파이널 도전.' },
    ],
    leaders: {
      pts: { holder: 'Kemba Walker', value: 12009 },
      reb: { holder: 'Emeka Okafor', value: 3516 },
      ast: { holder: 'Muggsy Bogues', value: 5557 },
      stl: { holder: 'Muggsy Bogues', value: 1067 },
      blk: { holder: 'Alonzo Mourning', value: 684 },
    },
  },
  ORL: {
    abbr: 'ORL',
    foundedYear: 1989,
    relocationHistory: '올랜도 매직 (1989~현재)',
    homeArena: '기아 센터 (Kia Center)',
    historicalChampionshipYears: [],
    confTitles: 2,
    historicalWins: 1375,
    historicalLosses: 1525,
    historicalHofCount: 5,
    franchiseIdentity: '샤크·페니에서 드와이트 하워드, 반케로-바그너로 이어진 빅맨 명가',
    eras: [
      { period: '1993~1996', title: '샤킬 오닐 & 페니 하더웨이 1995 파이널 돌풍', summary: '조던의 불스를 플레이오프에서 꺾고 창단 6년 만에 파이널 진출.' },
      { period: '2007~2011', title: '드와이트 하워드 3× DPOY & 2009 파이널 진출', summary: '1인사이드-4슈터 전술의 원조로 동부 최강 수비와 2009 파이널 달성.' },
      { period: '2022~현재', title: '파올로 반케로 · 프란츠 바그너 장신 수비 왕국', summary: '장신 윙 듀오와 리그 최정상급 수비 효율로 창단 첫 우승 도전.' },
    ],
    leaders: {
      pts: { holder: 'Dwight Howard', value: 11435 },
      reb: { holder: 'Dwight Howard', value: 8072 },
      ast: { holder: 'Jameer Nelson', value: 3501 },
      stl: { holder: 'Nick Anderson', value: 1004 },
      blk: { holder: 'Dwight Howard', value: 1344 },
    },
  },
  MIN: {
    abbr: 'MIN',
    foundedYear: 1989,
    relocationHistory: '미네소타 팀버울브스 (1989~현재)',
    homeArena: '타깃 센터 (Target Center)',
    historicalChampionshipYears: [],
    confTitles: 0,
    historicalWins: 1210,
    historicalLosses: 1680,
    historicalHofCount: 2,
    franchiseIdentity: '케빈 가넷 "빅 티켓"의 투혼과 앤서니 에드워즈의 새로운 시대',
    eras: [
      { period: '1997~2004', title: '케빈 가넷 MVP & 2004 서부 1번 시드', summary: '8년 연속 플레이오프와 KG의 2004 만장일치급 MVP, 구단 첫 서부 파이널 진출.' },
      { period: '2015~2023', title: '칼-앤서니 타운스 & 루디 고베어 합류', summary: '긴 암흑기를 끊고 서부 플레이오프 강호로 재진입한 과도기.' },
      { period: '2024~현재', title: '앤서니 에드워즈 연속 서부 파이널 & 창단 첫 우승 도전', summary: '차세대 미국 농구 간판 에드워즈를 앞세워 미네소타 역대 최고 전성기 개막.' },
    ],
    leaders: {
      pts: { holder: 'Kevin Garnett', value: 19201 },
      reb: { holder: 'Kevin Garnett', value: 10718 },
      ast: { holder: 'Kevin Garnett', value: 4216 },
      stl: { holder: 'Kevin Garnett', value: 1315 },
      blk: { holder: 'Kevin Garnett', value: 1590 },
    },
  },
  UTA: {
    abbr: 'UTA',
    foundedYear: 1974,
    relocationHistory: '뉴올리언스 재즈(1974~1979) → 유타 재즈(1979~현재)',
    homeArena: '델타 센터 (Delta Center)',
    historicalChampionshipYears: [],
    confTitles: 2,
    historicalWins: 2195,
    historicalLosses: 1945,
    historicalHofCount: 9,
    franchiseIdentity: '스탁턴-말론 픽앤롤 교과서와 리그 최고 수준의 꾸준한 승률 전통',
    eras: [
      { period: '1985~2003', title: '존 스탁턴 & 칼 말론 19년 연속 플레이오프', summary: 'NBA 역사상 가장 완벽한 픽앤롤 듀오와 1997·1998 연속 NBA 파이널 진출.' },
      { period: '2006~2010', title: '데론 윌리엄스 · 카를로스 부저 서부 강호 시대', summary: '제리 슬로언 감독의 플렉스 오펜스로 2007 서부 파이널 진출.' },
      { period: '2018~현재', title: '미첼-고베어 1번 시드 이후 라우리 마카넨 리빌딩', summary: '대규모 드래프트 자산을 바탕으로 솔트레이크시티 첫 우승 배너 준비.' },
    ],
    leaders: {
      pts: { holder: 'Karl Malone', value: 36374 },
      reb: { holder: 'Karl Malone', value: 14601 },
      ast: { holder: 'John Stockton', value: 15806 },
      stl: { holder: 'John Stockton', value: 3265 },
      blk: { holder: 'Mark Eaton', value: 3064 },
    },
  },
  LAC: {
    abbr: 'LAC',
    foundedYear: 1970,
    relocationHistory: '버팔로 브레이브스(1970) → 샌디에이고(1978) → LA 클리퍼스(1984~현재)',
    homeArena: '인튜이트 돔 (Intuit Dome)',
    historicalChampionshipYears: [],
    confTitles: 0,
    historicalWins: 1895,
    historicalLosses: 2565,
    historicalHofCount: 6,
    franchiseIdentity: '롭 시티(Lob City)에서 전용 구장 인튜이트 돔 시대의 첫 우승 도전',
    eras: [
      { period: '1973~1976', title: '밥 매카두 MVP & 버팔로 전성기', summary: '3연속 득점왕과 1975 MVP를 거머쥔 프랜차이즈 최초의 슈퍼스타 시대.' },
      { period: '2011~2017', title: '크리스 폴 · 블레이크 그리핀 · 디안드레 조던 "롭 시티"', summary: '6년 연속 플레이오프와 50승 행진으로 LA 클리퍼스의 체질을 완전히 바꾼 시대.' },
      { period: '2019~현재', title: '카와이 레너드 첫 서부 파이널 & 인튜이트 돔 개장', summary: '2021 창단 첫 서부 파이널 진출과 최첨단 자체 아레나 개장으로 새로운 도약.' },
    ],
    leaders: {
      pts: { holder: 'Randy Smith', value: 12735 },
      reb: { holder: 'DeAndre Jordan', value: 7988 },
      ast: { holder: 'Chris Paul', value: 4023 },
      stl: { holder: 'Randy Smith', value: 1072 },
      blk: { holder: 'DeAndre Jordan', value: 1277 },
    },
  },
  PHX: {
    abbr: 'PHX',
    foundedYear: 1968,
    relocationHistory: '피닉스 선즈 (1968~현재)',
    homeArena: '풋프린트 센터 (Footprint Center)',
    historicalChampionshipYears: [],
    confTitles: 3,
    historicalWins: 2475,
    historicalLosses: 2120,
    historicalHofCount: 12,
    franchiseIdentity: '바클리·내쉬 "7초 농구"·부커로 이어진 NBA 역대 최고 무관 명문',
    eras: [
      { period: '1976 · 1993', title: '1976 3OT 명승부 & 찰스 바클리 MVP 파이널', summary: '바클리가 1993 MVP를 수상하며 조던의 불스와 치열한 파이널 명승부 연출.' },
      { period: '2004~2010', title: '스티브 내쉬 2× MVP "7 Seconds or Less"', summary: '마이크 댄토니·내쉬·아마레 스타더마이어가 현대 초고속 농구의 원형을 제시.' },
      { period: '2021~현재', title: '데빈 부커 2021 파이널 & 64승 구단 최다승', summary: '부커를 프랜차이즈 최다 득점자로 세우며 창단 첫 우승 반지 갈증 해소 도전.' },
    ],
    leaders: {
      pts: { holder: 'Devin Booker', value: 16452 },
      reb: { holder: 'Alvan Adams', value: 6937 },
      ast: { holder: 'Steve Nash', value: 6997 },
      stl: { holder: 'Alvan Adams', value: 1289 },
      blk: { holder: 'Larry Nance', value: 940 },
    },
  },
  MEM: {
    abbr: 'MEM',
    foundedYear: 1995,
    relocationHistory: '밴쿠버 그리즐리스(1995~2001) → 멤피스 그리즐리스(2001~현재)',
    homeArena: '페덱스 포럼 (FedExForum)',
    historicalChampionshipYears: [],
    confTitles: 0,
    historicalWins: 1055,
    historicalLosses: 1335,
    historicalHofCount: 2,
    franchiseIdentity: '그릿 앤 그라인드(Grit and Grind) 투혼과 자 모란트의 공중전',
    eras: [
      { period: '2001~2007', title: '파우 가솔 멤피스 연고 이전 & 첫 플레이오프', summary: '스페인 빅맨 파우 가솔과 제리 웨스트 단장의 첫 50승·플레이오프 개척.' },
      { period: '2011~2017', title: '마크 가솔 · 랜돌프 · 콘리 · 토니 앨런 "Grit & Grind"', summary: '7년 연속 플레이오프와 2013 서부 파이널로 리그 전체가 두려워한 질식 수비 문화.' },
      { period: '2019~현재', title: '자 모란트 & 자렌 잭슨 주니어 차세대 서부 강호', summary: '폭발적 운동능력과 DPOY 림 프로텍션으로 멤피스 첫 파이널 진출 도전.' },
    ],
    leaders: {
      pts: { holder: 'Mike Conley', value: 11733 },
      reb: { holder: 'Marc Gasol', value: 5942 },
      ast: { holder: 'Mike Conley', value: 4509 },
      stl: { holder: 'Mike Conley', value: 1161 },
      blk: { holder: 'Marc Gasol', value: 1135 },
    },
  },
  NOP: {
    abbr: 'NOP',
    foundedYear: 2002,
    relocationHistory: '뉴올리언스 호네츠(2002~2013) → 뉴올리언스 펠리컨스(2013~현재)',
    homeArena: '스무디 킹 센터 (Smoothie King Center)',
    historicalChampionshipYears: [],
    confTitles: 0,
    historicalWins: 855,
    historicalLosses: 1035,
    historicalHofCount: 1,
    franchiseIdentity: '크리스 폴·앤서니 데이비스·자이언으로 이어진 뉴올리언스 천재 계보',
    eras: [
      { period: '2005~2011', title: '크리스 폴 포인트 갓 & 2008 56승 시대', summary: '허리케인 카트리나를 딛고 56승·서부 2위를 달성한 CP3 전성기.' },
      { period: '2012~2019', title: '앤서니 데이비스 & 즈루 할러데이 2018 스윕 돌풍', summary: '구단명 펠리컨스 개편과 함께 앤서니 데이비스가 구단 역대 득점·리바운드·블록 1위 석권.' },
      { period: '2019~현재', title: '자이언 윌리엄슨 시대 & 서부 다크호스', summary: '압도적 페인트 파괴력과 풍부한 윙 뎁스로 창단 첫 서부 파이널 도전.' },
    ],
    leaders: {
      pts: { holder: 'Anthony Davis', value: 11059 },
      reb: { holder: 'Anthony Davis', value: 4906 },
      ast: { holder: 'Chris Paul', value: 4228 },
      stl: { holder: 'Chris Paul', value: 1010 },
      blk: { holder: 'Anthony Davis', value: 1121 },
    },
  },
  SEA: {
    abbr: 'SEA',
    foundedYear: 1967,
    relocationHistory: '시애틀 슈퍼소닉스(1967~2008) → 32팀 익스팬션 역사적 부활(2026~)',
    homeArena: '클라이밋 플레지 아레나 (Climate Pledge Arena)',
    historicalChampionshipYears: [1979],
    confTitles: 3,
    historicalWins: 1745,
    historicalLosses: 1585,
    historicalHofCount: 10,
    franchiseIdentity: '에메랄드 시티로 화려하게 귀환한 녹색과 금빛의 슈퍼소닉스',
    eras: [
      { period: '1978~1979', title: '레니 윌켄스 & 데니스 존슨 1979 첫 우승', summary: '워싱턴 불리츠에 설욕하며 시애틀에 NBA 우승 트로피를 안긴 전설의 시즌.', championships: [1979] },
      { period: '1993~1998', title: '게리 페이튼 & 숀 켐프 "소닉 붐" 64승 시대', summary: '1996 파이널에서 72승 불스를 상대로 2승을 따낸 강렬한 공수 밸런스.' },
      { period: '2026~현재', title: '시애틀 슈퍼소닉스 NBA 익스팬션 역사적 부활', summary: '18년 만의 에메랄드 시티 복귀와 함께 새로운 녹색 왕조 건설 개시.' },
    ],
    leaders: {
      pts: { holder: 'Gary Payton', value: 18207 },
      reb: { holder: 'Jack Sikma', value: 7729 },
      ast: { holder: 'Gary Payton', value: 7384 },
      stl: { holder: 'Gary Payton', value: 2107 },
      blk: { holder: 'Nate McMillan', value: 356 },
    },
  },
  LVG: {
    abbr: 'LVG',
    foundedYear: 2026,
    relocationHistory: '라스베이거스 신생 익스팬션 구단 (2026~현재)',
    homeArena: 'T-모바일 아레나 (T-Mobile Arena)',
    historicalChampionshipYears: [],
    confTitles: 0,
    historicalWins: 0,
    historicalLosses: 0,
    historicalHofCount: 0,
    franchiseIdentity: '엔터테인먼트의 수도 라스베이거스에 탄생한 32팀 시대 신흥 프랜차이즈',
    eras: [
      { period: '2026~현재', title: '라스베이거스 NBA 익스팬션 창단 원년', summary: '익스팬션 드래프트와 글로벌 빅마켓 인프라로 첫 플레이오프와 우승 배너를 개척 중.' },
    ],
    leaders: {
      pts: { holder: '프랜차이즈 초대 기록 대기', value: 1 },
      reb: { holder: '프랜차이즈 초대 기록 대기', value: 1 },
      ast: { holder: '프랜차이즈 초대 기록 대기', value: 1 },
      stl: { holder: '프랜차이즈 초대 기록 대기', value: 1 },
      blk: { holder: '프랜차이즈 초대 기록 대기', value: 1 },
    },
  },
};

export function getFranchiseHistorySeed(team: Team): FranchiseHistorySeed {
  const key = team.abbr.toUpperCase();
  const exact = FRANCHISE_HISTORY_SEEDS[key];
  if (exact) return exact;

  // Fallback for Las Vegas / custom expansion teams
  if (key === 'LAS' || key === 'LVA' || team.name.toLowerCase().includes('vegas')) {
    return { ...FRANCHISE_HISTORY_SEEDS.LVG, abbr: team.abbr };
  }
  return {
    abbr: team.abbr,
    foundedYear: 2026,
    relocationHistory: `${team.name} (NBA 신생 프랜차이즈)`,
    homeArena: `${team.name} 홈 아레나`,
    historicalChampionshipYears: [],
    confTitles: 0,
    historicalWins: 0,
    historicalLosses: 0,
    historicalHofCount: 0,
    franchiseIdentity: `${team.name}의 새로운 NBA 프랜차이즈 역사 개척기`,
    eras: [
      {
        period: '2026~현재',
        title: `${team.name} 창단 및 초기 도약기`,
        summary: '프랜차이즈 첫 플레이오프 진출과 첫 우승 배너를 향해 역사를 써 내려가는 중입니다.',
      },
    ],
    leaders: {
      pts: { holder: '초대 기록 집계 중', value: 1 },
      reb: { holder: '초대 기록 집계 중', value: 1 },
      ast: { holder: '초대 기록 집계 중', value: 1 },
      stl: { holder: '초대 기록 집계 중', value: 1 },
      blk: { holder: '초대 기록 집계 중', value: 1 },
    },
  };
}

function parseRecordWinsLosses(recordStr: string): { w: number; l: number } {
  const m = recordStr.match(/(\d+)\s*승\s*(\d+)\s*패/);
  if (!m) return { w: 0, l: 0 };
  return { w: Number(m[1]) || 0, l: Number(m[2]) || 0 };
}

export function buildFranchiseHistoryProfile(params: {
  team: Team;
  allTeams: Team[];
  userTeamId: string | null;
  currentSeason: string;
  seasonHistory: SeasonHistoryRecord[];
  careerStats: Record<string, PlayerCareerStats>;
  playerStats: Record<string, PlayerSeasonStats>;
  leagueTrades: LeagueTradeRecord[];
  leagueRecords: LeagueRecordsState;
  hallOfFame: HallOfFameInductee[];
  nbaCup: NbaCupState | null;
}): FranchiseHistoryProfile {
  const {
    team,
    allTeams,
    userTeamId,
    currentSeason,
    seasonHistory,
    careerStats,
    playerStats,
    leagueTrades,
    leagueRecords,
    hallOfFame,
    nbaCup,
  } = params;

  const seed = getFranchiseHistorySeed(team);
  const isUserTeam = team.id === userTeamId;

  // 1) Championship lineage (Historical + Save era)
  const userEraChampRecords = seasonHistory.filter((h) => h.championId === team.id);
  const userEraChampionshipSeasons = userEraChampRecords.map((h) => h.season);
  const totalChampionships = seed.historicalChampionshipYears.length + userEraChampionshipSeasons.length;

  // 2) All-Time Wins & Losses (Historical + Completed Save Seasons if userTeam + Current Live Season)
  let saveCompletedWins = 0;
  let saveCompletedLosses = 0;
  for (const h of seasonHistory) {
    if (h.userTeamId === team.id) {
      const parsed = parseRecordWinsLosses(h.userRecord);
      saveCompletedWins += parsed.w;
      saveCompletedLosses += parsed.l;
    }
  }
  const currentSeasonAlreadyArchived = seasonHistory.some((h) => h.season === currentSeason);
  const liveWins = currentSeasonAlreadyArchived ? 0 : team.wins;
  const liveLosses = currentSeasonAlreadyArchived ? 0 : team.losses;

  const allTimeWins = seed.historicalWins + saveCompletedWins + liveWins;
  const allTimeLosses = seed.historicalLosses + saveCompletedLosses + liveLosses;
  const totalGames = allTimeWins + allTimeLosses;
  const allTimeWinPct =
    totalGames > 0 ? `${((allTimeWins / totalGames) * 100).toFixed(1)}%` : '0.0%';

  // 3) Retired Jerseys & Hall of Fame
  const retiredJerseys = (leagueRecords?.retiredJerseys ?? []).filter((j) => j.teamId === team.id);
  const saveHofInductees = hallOfFame.filter((h) => h.primaryTeamId === team.id);
  const totalHofCount = seed.historicalHofCount + saveHofInductees.length;

  // 4) Combine Save Career Stats + Live In-Progress Player Stats for this franchise
  const franchiseCareerMap = new Map<
    string,
    { name: string; pts: number; reb: number; ast: number; stl: number; blk: number }
  >();

  for (const c of Object.values(careerStats)) {
    if (c.lastTeamId !== team.id) continue;
    franchiseCareerMap.set(c.playerId, {
      name: c.name,
      pts: c.pts,
      reb: c.reb,
      ast: c.ast,
      stl: c.stl,
      blk: c.blk,
    });
  }

  if (!currentSeasonAlreadyArchived) {
    for (const s of Object.values(playerStats)) {
      if (s.teamId !== team.id || s.gp <= 0) continue;
      const existing = franchiseCareerMap.get(s.playerId);
      if (existing) {
        existing.pts += s.pts;
        existing.reb += s.reb;
        existing.ast += s.ast;
        existing.stl += s.stl;
        existing.blk += s.blk;
      } else {
        franchiseCareerMap.set(s.playerId, {
          name: s.name,
          pts: s.pts,
          reb: s.reb,
          ast: s.ast,
          stl: s.stl,
          blk: s.blk,
        });
      }
    }
  }

  const franchisePlayersAgg = Array.from(franchiseCareerMap.values());
  const statDefs: { key: 'pts' | 'reb' | 'ast' | 'stl' | 'blk'; label: string; unit: string }[] = [
    { key: 'pts', label: '통산 득점 (PTS)', unit: 'PTS' },
    { key: 'reb', label: '통산 리바운드 (REB)', unit: 'REB' },
    { key: 'ast', label: '통산 어시스트 (AST)', unit: 'AST' },
    { key: 'stl', label: '통산 스틸 (STL)', unit: 'STL' },
    { key: 'blk', label: '통산 블록 (BLK)', unit: 'BLK' },
  ];

  const statLeaders: FranchiseStatLeaderComparison[] = statDefs.map((def) => {
    const hist = seed.leaders[def.key];
    let topName: string | null = null;
    let topVal = 0;
    for (const p of franchisePlayersAgg) {
      if (p[def.key] > topVal) {
        topVal = p[def.key];
        topName = p.name;
      }
    }
    const broken = topVal > 0 && topVal > hist.value;
    const progressPct =
      hist.value > 0 ? Math.min(100, Math.round((topVal / hist.value) * 100)) : 0;
    return {
      statKey: def.key,
      label: def.label,
      unit: def.unit,
      historicalHolder: hist.holder,
      historicalValue: hist.value,
      userEraHolder: topName,
      userEraValue: topVal,
      brokenByUserEra: broken,
      progressPct,
    };
  });

  // 5) Eras Timeline (prepend live User GM Era when applicable)
  const eras: FranchiseEraMilestone[] = [...seed.eras];
  if (isUserTeam || userEraChampionshipSeasons.length > 0) {
    eras.push({
      period: '2026~현재',
      title: isUserTeam
        ? `유저 GM 다이너스티 시대 (${team.abbr})`
        : `${team.abbr} 현대 시뮬레이션 시대`,
      summary:
        userEraChampionshipSeasons.length > 0
          ? `세이브 기간 중 NBA 파이널 ${userEraChampionshipSeasons.length}회 우승(${userEraChampionshipSeasons.join(', ')})을 달성하며 새로운 황금기를 써 내려가는 중입니다.`
          : `현재 ${currentSeason} 시즌 ${team.wins}승 ${team.losses}패(팀 OVR ${team.teamOvr})로 새로운 프랜차이즈 역사를 구축 중입니다.`,
      isUserEra: true,
    });
  }

  // 6) Season-by-Season Franchise Ledger
  const confSorted = [...allTeams]
    .filter((t) => t.conference === team.conference)
    .sort((a, b) => {
      const pctA = a.wins / Math.max(1, a.wins + a.losses);
      const pctB = b.wins / Math.max(1, b.wins + b.losses);
      return pctB - pctA;
    });
  const liveConfRank = confSorted.findIndex((t) => t.id === team.id) + 1;
  const liveGp = team.wins + team.losses;
  const liveWinPct = liveGp > 0 ? `${((team.wins / liveGp) * 100).toFixed(1)}%` : '0.0%';
  const liveTradesForTeam = leagueTrades.filter(
    (tr) => tr.season === currentSeason && tr.teams.includes(team.id)
  ).length;

  const seasonLedger: FranchiseSeasonLedgerRow[] = [];
  if (!currentSeasonAlreadyArchived) {
    seasonLedger.push({
      season: currentSeason,
      record: `${team.wins}승 ${team.losses}패`,
      winPct: liveWinPct,
      confRank: `${team.conference === 'East' ? '동부' : '서부'} #${liveConfRank || '-'}`,
      resultLabel: nbaCup?.championId === team.id ? '🏆 NBA 컵 우승 · 시즌 진행 중' : '정규시즌 진행 중 (LIVE)',
      isChampionship: false,
      isCupWinner: nbaCup?.championId === team.id,
      tradeCount: liveTradesForTeam,
      isLive: true,
    });
  }

  for (const h of seasonHistory) {
    const isChamp = h.championId === team.id;
    const isRunnerUp = h.runnerUpId === team.id;
    const isCup = h.cupChampionId === team.id;
    const seasonTrades = leagueTrades.filter(
      (tr) => tr.season === h.season && tr.teams.includes(team.id)
    ).length;

    let recStr = '-';
    let pctStr = '-';
    let rankStr = '-';
    if (h.userTeamId === team.id) {
      recStr = h.userRecord;
      const parsed = parseRecordWinsLosses(h.userRecord);
      const gp = parsed.w + parsed.l;
      pctStr = gp > 0 ? `${((parsed.w / gp) * 100).toFixed(1)}%` : '-';
      rankStr = `${team.conference === 'East' ? '동부' : '서부'} #${h.userConfRank || '-'}`;
    }

    const resultLabel = isChamp
      ? `🏆 NBA 파이널 우승 (FMVP: ${h.finalsMvp?.name ?? '-'})`
      : isRunnerUp
        ? '🥈 NBA 파이널 준우승'
        : isCup
          ? '🏅 에미레이츠 NBA 컵 우승'
          : h.userTeamId === team.id
            ? h.userConfRank <= 8
              ? '플레이오프 진출'
              : '로터리 시즌'
            : '정규시즌 완료';

    seasonLedger.push({
      season: h.season,
      record: recStr,
      winPct: pctStr,
      confRank: rankStr,
      resultLabel,
      isChampionship: isChamp,
      isCupWinner: isCup,
      tradeCount: seasonTrades,
      finalsMvpName: isChamp ? h.finalsMvp?.name : undefined,
    });
  }

  // 7) Key Franchise Moments (Championships, Ceremonies, Retired Jerseys, HOF, Trades)
  const keyMoments: FranchiseKeyMoment[] = [];

  for (const ch of userEraChampRecords) {
    keyMoments.push({
      id: `km-champ-${ch.season}-${team.id}`,
      date: `${ch.seasonStartYear + 1}-06-18`,
      season: ch.season,
      category: 'championship',
      badge: '🏆 파이널 우승',
      title: `${ch.season} NBA 파이널 정상 등극 (vs ${ch.runnerUpName})`,
      detail: `Finals MVP: ${ch.finalsMvp?.name ?? '-'} · 구단 통산 우승 배너 헌정`,
    });
  }

  for (const cer of (leagueRecords?.ceremonyLog ?? []).filter((c) => c.teamId === team.id)) {
    keyMoments.push({
      id: `km-cer-${cer.id}`,
      date: cer.date,
      season: cer.season,
      category: 'ceremony',
      badge:
        cer.type === 'ring_night'
          ? '💍 반지 수여식'
          : cer.type === 'jersey_retirement'
            ? '👕 영구결번식'
            : '🏛️ HOF 헌액식',
      title: cer.title,
      detail: `${cer.speechLabel} · ${cer.rewardSummary}`,
    });
  }

  for (const j of retiredJerseys.slice(0, 8)) {
    keyMoments.push({
      id: `km-jer-${j.id}`,
      date: `${j.retiredSeason.slice(0, 4)}-11-01`,
      season: j.retiredSeason,
      category: 'jersey',
      badge: `👕 #${j.jerseyNumber} 영구결번`,
      title: `#${j.jerseyNumber} ${j.playerName} 아레나 천장 영구 헌액`,
      detail: `${j.honorsLabel} — ${j.dedicationNote}`,
    });
  }

  for (const hof of saveHofInductees) {
    keyMoments.push({
      id: `km-hof-${hof.playerId}`,
      date: `${hof.inductedSeason.slice(0, 4)}-09-01`,
      season: hof.inductedSeason,
      category: 'hof',
      badge: '🏛️ 명예의 전당',
      title: `${hof.name} 네이스미스 명예의 전당 공식 입성`,
      detail: `통산 ${hof.totalPts.toLocaleString()}득점 (${hof.careerPpg} PPG) · 우승 ${hof.championships}회 · HOF ${hof.hofScore}점`,
    });
  }

  const teamTrades = leagueTrades
    .filter((tr) => tr.teams.includes(team.id))
    .slice(0, 8);
  for (const tr of teamTrades) {
    const myLeg = tr.summary.find((s) => s.teamId === team.id);
    const otherLegs = tr.summary.filter((s) => s.teamId !== team.id);
    const recvList = [
      ...(myLeg?.receivedPlayers ?? []),
      ...(myLeg?.receivedPicks ?? []),
    ];
    const otherRecvList = otherLegs.flatMap((leg) => [
      ...leg.receivedPlayers,
      ...leg.receivedPicks,
    ]);
    const detailText = myLeg
      ? `영입: ${recvList.join(', ') || '없음'} · 상대 수령: ${otherRecvList.join(', ') || '없음'}`
      : tr.headline;
    keyMoments.push({
      id: `km-tr-${tr.id}`,
      date: tr.date,
      season: tr.season,
      category: 'trade',
      badge: !tr.isAiGenerated ? '🔁 GM 주요 트레이드' : '🔁 리그 트레이드',
      title: tr.headline,
      detail: detailText,
    });
  }

  keyMoments.sort((a, b) => b.date.localeCompare(a.date));

  return {
    teamId: team.id,
    teamAbbr: team.abbr,
    teamName: team.name,
    teamPrimaryColor: team.colors.primary,
    teamSecondaryColor: team.colors.secondary,
    conference: team.conference,
    division: team.division,
    isUserTeam,
    foundedYear: seed.foundedYear,
    relocationHistory: seed.relocationHistory,
    homeArena: seed.homeArena,
    franchiseIdentity: seed.franchiseIdentity,
    historicalChampionshipYears: seed.historicalChampionshipYears,
    userEraChampionshipSeasons,
    totalChampionships,
    confTitles: seed.confTitles + userEraChampionshipSeasons.length,
    allTimeWins,
    allTimeLosses,
    allTimeWinPct,
    retiredJerseyCount: retiredJerseys.length,
    retiredJerseys,
    totalHofCount,
    saveHofInductees,
    eras,
    statLeaders,
    seasonLedger,
    keyMoments,
  };
}
