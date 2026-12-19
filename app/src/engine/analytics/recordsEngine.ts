import type {
  GameResult,
  LeagueRecordEntry,
  LeagueRecordKey,
  LeagueRecordsState,
  RetiredJerseyEntry,
  Team,
} from '../../types/game';

const BASELINE_NBA_RECORDS: LeagueRecordEntry[] = [
  {
    key: 'single_game_pts',
    title: '단일 경기 최다 득점 (정규시즌)',
    category: 'single_game',
    value: 73,
    unitLabel: '점',
    holderName: 'Luka Doncic',
    teamAbbr: 'DAL',
    opponentAbbr: 'ATL',
    date: '2024-01-26',
    season: '2023-24',
    isUserEraRecord: false,
  },
  {
    key: 'playoff_game_pts',
    title: '플레이오프 단일 경기 최다 득점',
    category: 'playoff',
    value: 63,
    unitLabel: '점',
    holderName: 'Michael Jordan',
    teamAbbr: 'CHI',
    opponentAbbr: 'BOS',
    date: '1986-04-20',
    season: '1985-86',
    isUserEraRecord: false,
  },
  {
    key: 'single_game_3pm',
    title: '단일 경기 최다 3점슛 성공',
    category: 'single_game',
    value: 14,
    unitLabel: '개',
    holderName: 'Klay Thompson',
    teamAbbr: 'GSW',
    opponentAbbr: 'CHI',
    date: '2018-10-29',
    season: '2018-19',
    isUserEraRecord: false,
  },
  {
    key: 'single_game_reb',
    title: '단일 경기 최다 리바운드 (현대 NBA)',
    category: 'single_game',
    value: 31,
    unitLabel: '리바운드',
    holderName: 'Kevin Love',
    teamAbbr: 'MIN',
    opponentAbbr: 'NYK',
    date: '2010-11-12',
    season: '2010-11',
    isUserEraRecord: false,
  },
  {
    key: 'single_game_ast',
    title: '단일 경기 최다 어시스트 (현대 NBA)',
    category: 'single_game',
    value: 25,
    unitLabel: '어시스트',
    holderName: 'Rajon Rondo',
    teamAbbr: 'NOP',
    opponentAbbr: 'BKN',
    date: '2017-12-27',
    season: '2017-18',
    isUserEraRecord: false,
  },
  {
    key: 'single_game_blk',
    title: '단일 경기 최다 블록슛 (현대 NBA)',
    category: 'single_game',
    value: 12,
    unitLabel: '블록',
    holderName: 'Hassan Whiteside',
    teamAbbr: 'MIA',
    opponentAbbr: 'CHI',
    date: '2015-01-25',
    season: '2014-15',
    isUserEraRecord: false,
  },
  {
    key: 'single_game_stl',
    title: '단일 경기 최다 스틸 (현대 NBA)',
    category: 'single_game',
    value: 10,
    unitLabel: '스틸',
    holderName: 'Draymond Green',
    teamAbbr: 'GSW',
    opponentAbbr: 'MEM',
    date: '2017-02-10',
    season: '2016-17',
    isUserEraRecord: false,
  },
  {
    key: 'team_season_wins',
    title: '단일 시즌 팀 최다 승리',
    category: 'team_season',
    value: 73,
    unitLabel: '승',
    holderName: 'Golden State Warriors',
    teamAbbr: 'GSW',
    date: '2016-04-13',
    season: '2015-16',
    isUserEraRecord: false,
  },
];

export const SEEDED_RETIRED_JERSEYS: Omit<RetiredJerseyEntry, 'id'>[] = [
  // 1. LOS ANGELES LAKERS (LAL — 8명 · #23/#77은 현역 유지)
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 24, playerName: 'Kobe Bryant', retiredSeason: '2017-18', honorsLabel: '5× 우승 · MVP · HOF', dedicationNote: '블랙 맘바 · 레이커스 20년 원클럽 레전드' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 8, playerName: 'Kobe Bryant', retiredSeason: '2017-18', honorsLabel: '3× 우승(쓰리핏) · 81득점 · HOF', dedicationNote: '쓰리핏 왕조를 연 8번 맘바의 영광' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 32, playerName: 'Magic Johnson', retiredSeason: '1991-92', honorsLabel: '5× 우승 · 3× MVP · HOF', dedicationNote: '쇼타임 레이커스의 지휘자' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 33, playerName: 'Kareem Abdul-Jabbar', retiredSeason: '1989-90', honorsLabel: '6× 우승 · 6× MVP · HOF', dedicationNote: '불멸의 스카이훅 레전드' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 34, playerName: 'Shaquille O\'Neal', retiredSeason: '2012-13', honorsLabel: '3× 우승 · 3× FMVP · HOF', dedicationNote: '2000~2002 쓰리핏 절대 지배자 디젤' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 44, playerName: 'Jerry West', retiredSeason: '1983-84', honorsLabel: '우승 · FMVP · NBA 로고 · HOF', dedicationNote: '미스터 클러치 · 레이커스와 NBA의 상징' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 42, playerName: 'James Worthy', retiredSeason: '1995-96', honorsLabel: '3× 우승 · 1988 FMVP · HOF', dedicationNote: '빅 게임 제임스 · 쇼타임 속공의 마무리' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 16, playerName: 'Pau Gasol', retiredSeason: '2022-23', honorsLabel: '2× 우승 · 6× 올스타 · HOF', dedicationNote: '코비와 백투백 우승을 이끈 스페인 거장' },

  // 2. BOSTON CELTICS (BOS — 7명)
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 6, playerName: 'Bill Russell', retiredSeason: '1971-72', honorsLabel: '11× 우승 · 5× MVP · HOF', dedicationNote: 'NBA 전 구단 영구결번 · 우승의 상징' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 33, playerName: 'Larry Bird', retiredSeason: '1992-93', honorsLabel: '3× 우승 · 3× MVP · HOF', dedicationNote: '보스턴 셀틱스 전설의 스몰포워드' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 34, playerName: 'Paul Pierce', retiredSeason: '2017-18', honorsLabel: '우승 · 2008 FMVP · HOF', dedicationNote: '더 트루스 · 15시즌 보스턴 캡틴' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 17, playerName: 'John Havlicek', retiredSeason: '1978-79', honorsLabel: '8× 우승 · FMVP · HOF', dedicationNote: '보스턴 역대 통산 득점 1위 철인' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 14, playerName: 'Bob Cousy', retiredSeason: '1963-64', honorsLabel: '6× 우승 · MVP · HOF', dedicationNote: '하드우드의 후디니 · 어시스트 왕 8연패' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 32, playerName: 'Kevin McHale', retiredSeason: '1993-94', honorsLabel: '3× 우승 · 2× 6MOTY · HOF', dedicationNote: '역대 최고 로우포스트 풋워크 장인' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 5, playerName: 'Kevin Garnett', retiredSeason: '2021-22', honorsLabel: '우승 · DPOY · HOF', dedicationNote: '애니씽 이즈 파서블 · 2008 수비의 심장' },

  // 3. CHICAGO BULLS (CHI — 5명)
  { teamId: 'CHI', teamAbbr: 'CHI', jerseyNumber: 23, playerName: 'Michael Jordan', retiredSeason: '1994-95', honorsLabel: '6× 우승 · 6× FMVP · HOF', dedicationNote: '농구의 황제 · 시카고 2회 쓰리핏' },
  { teamId: 'CHI', teamAbbr: 'CHI', jerseyNumber: 33, playerName: 'Scottie Pippen', retiredSeason: '2005-06', honorsLabel: '6× 우승 · 7× 올스타 · HOF', dedicationNote: '불스 6회 우승의 완벽한 만능 포워드' },
  { teamId: 'CHI', teamAbbr: 'CHI', jerseyNumber: 1, playerName: 'Derrick Rose', retiredSeason: '2025-26', honorsLabel: '최연소 MVP · ROY · 3× 올스타', dedicationNote: '시카고의 아들 · NBA 역사상 최연소 MVP' },
  { teamId: 'CHI', teamAbbr: 'CHI', jerseyNumber: 4, playerName: 'Jerry Sloan', retiredSeason: '1977-78', honorsLabel: '구단 최초 영구결번 · HOF', dedicationNote: '디 오리지널 불 · 투혼의 수비 리더' },
  { teamId: 'CHI', teamAbbr: 'CHI', jerseyNumber: 10, playerName: 'Bob Love', retiredSeason: '1993-94', honorsLabel: '3× 올스타 · 2× All-NBA', dedicationNote: '1970년대 시카고 간판 스코어러' },

  // 4. GOLDEN STATE WARRIORS (GSW — 5명)
  { teamId: 'GSW', teamAbbr: 'GSW', jerseyNumber: 13, playerName: 'Wilt Chamberlain', retiredSeason: '1999-00', honorsLabel: '2× 우승 · 4× MVP · HOF', dedicationNote: '100득점 불멸의 지배자' },
  { teamId: 'GSW', teamAbbr: 'GSW', jerseyNumber: 24, playerName: 'Rick Barry', retiredSeason: '1987-88', honorsLabel: '우승 · FMVP · HOF', dedicationNote: '워리어스 1975 우승의 주역' },
  { teamId: 'GSW', teamAbbr: 'GSW', jerseyNumber: 17, playerName: 'Chris Mullin', retiredSeason: '2011-12', honorsLabel: '5× 올스타 · 드림팀 · HOF', dedicationNote: '런 TMC 시대의 왼손 명사수' },
  { teamId: 'GSW', teamAbbr: 'GSW', jerseyNumber: 42, playerName: 'Nate Thurmond', retiredSeason: '1977-78', honorsLabel: '7× 올스타 · 쿼드러플더블 · HOF', dedicationNote: '워리어스 역대 리바운드 1위 수호신' },
  { teamId: 'GSW', teamAbbr: 'GSW', jerseyNumber: 9, playerName: 'Andre Iguodala', retiredSeason: '2024-25', honorsLabel: '4× 우승 · 2015 FMVP', dedicationNote: '데스 라인업의 핵심 · 워리어스 왕조 4회 우승' },

  // 5. SAN ANTONIO SPURS (SAS — 6명)
  { teamId: 'SAS', teamAbbr: 'SAS', jerseyNumber: 21, playerName: 'Tim Duncan', retiredSeason: '2016-17', honorsLabel: '5× 우승 · 2× MVP · HOF', dedicationNote: '빅 펀더멘털 · 스퍼스 왕조의 기둥' },
  { teamId: 'SAS', teamAbbr: 'SAS', jerseyNumber: 50, playerName: 'David Robinson', retiredSeason: '2003-04', honorsLabel: '2× 우승 · MVP · DPOY · HOF', dedicationNote: '디 애드미럴 · 스퍼스 문화의 초석' },
  { teamId: 'SAS', teamAbbr: 'SAS', jerseyNumber: 20, playerName: 'Manu Ginobili', retiredSeason: '2018-19', honorsLabel: '4× 우승 · 6MOTY · HOF', dedicationNote: '유로스텝의 아이콘 · 최고의 식스맨' },
  { teamId: 'SAS', teamAbbr: 'SAS', jerseyNumber: 9, playerName: 'Tony Parker', retiredSeason: '2019-20', honorsLabel: '4× 우승 · 2007 FMVP · HOF', dedicationNote: '스퍼스 4회 우승의 번개 포인트가드' },
  { teamId: 'SAS', teamAbbr: 'SAS', jerseyNumber: 44, playerName: 'George Gervin', retiredSeason: '1987-88', honorsLabel: '4× 득점왕 · 9× 올스타 · HOF', dedicationNote: '아이스맨 · 핑거롤의 전설' },
  { teamId: 'SAS', teamAbbr: 'SAS', jerseyNumber: 32, playerName: 'Sean Elliott', retiredSeason: '2004-05', honorsLabel: '1999 우승 · 2× 올스타', dedicationNote: '메모리얼 데이 미라클의 주인공' },

  // 6. MIAMI HEAT (MIA — 5명)
  { teamId: 'MIA', teamAbbr: 'MIA', jerseyNumber: 3, playerName: 'Dwyane Wade', retiredSeason: '2019-20', honorsLabel: '3× 우승 · FMVP · HOF', dedicationNote: '히트 컬처의 창시자' },
  { teamId: 'MIA', teamAbbr: 'MIA', jerseyNumber: 33, playerName: 'Alonzo Mourning', retiredSeason: '2008-09', honorsLabel: '우승 · 2× DPOY · HOF', dedicationNote: '히트 구단 최초 영구결번 · 불굴의 센터' },
  { teamId: 'MIA', teamAbbr: 'MIA', jerseyNumber: 1, playerName: 'Chris Bosh', retiredSeason: '2018-19', honorsLabel: '2× 우승 · 11× 올스타 · HOF', dedicationNote: '빅3 우승의 스트레치 빅맨 엔진' },
  { teamId: 'MIA', teamAbbr: 'MIA', jerseyNumber: 10, playerName: 'Tim Hardaway', retiredSeason: '2009-10', honorsLabel: '5× 올스타 · All-NBA 1st · HOF', dedicationNote: '킬러 크로스오버 · 90년대 히트 야전사령관' },
  { teamId: 'MIA', teamAbbr: 'MIA', jerseyNumber: 40, playerName: 'Udonis Haslem', retiredSeason: '2023-24', honorsLabel: '3× 우승 · 20년 원클럽 캡틴', dedicationNote: '히트 역대 리바운드 1위 · 영원한 라커룸 대장' },

  // 7. PHILADELPHIA 76ERS (PHI — 6명)
  { teamId: 'PHI', teamAbbr: 'PHI', jerseyNumber: 3, playerName: 'Allen Iverson', retiredSeason: '2013-14', honorsLabel: 'MVP · 4× 득점왕 · HOF', dedicationNote: '필라델피아의 아이콘 The Answer' },
  { teamId: 'PHI', teamAbbr: 'PHI', jerseyNumber: 6, playerName: 'Julius Erving', retiredSeason: '1987-88', honorsLabel: '우승 · MVP · 11× 올스타 · HOF', dedicationNote: '닥터 J · 1983 우승과 공중 농구의 예술가' },
  { teamId: 'PHI', teamAbbr: 'PHI', jerseyNumber: 13, playerName: 'Wilt Chamberlain', retiredSeason: '1990-91', honorsLabel: '1967 우승 · 3× 필리 MVP · HOF', dedicationNote: '1967년 68승 최강 식서스의 압도적 센터' },
  { teamId: 'PHI', teamAbbr: 'PHI', jerseyNumber: 2, playerName: 'Moses Malone', retiredSeason: '2018-19', honorsLabel: '1983 우승 · FMVP · 3× MVP · HOF', dedicationNote: 'Fo-Fo-Fo 플레이오프 전설의 주역' },
  { teamId: 'PHI', teamAbbr: 'PHI', jerseyNumber: 34, playerName: 'Charles Barkley', retiredSeason: '2000-01', honorsLabel: '11× 올스타 · 드림팀 · HOF', dedicationNote: '리바운드의 마운드 · 식서스의 폭발적 파워' },
  { teamId: 'PHI', teamAbbr: 'PHI', jerseyNumber: 24, playerName: 'Bobby Jones', retiredSeason: '1986-87', honorsLabel: '1983 우승 · 8× 올디펜시브 1st · HOF', dedicationNote: '식스맨상 초대 수상자 · 수비의 교과서' },

  // 8. DETROIT PISTONS (DET — 6명)
  { teamId: 'DET', teamAbbr: 'DET', jerseyNumber: 11, playerName: 'Isiah Thomas', retiredSeason: '1995-96', honorsLabel: '2× 우승 · 1990 FMVP · HOF', dedicationNote: '배드 보이스 피스톤스 백투백 우승 리더' },
  { teamId: 'DET', teamAbbr: 'DET', jerseyNumber: 4, playerName: 'Joe Dumars', retiredSeason: '1999-00', honorsLabel: '2× 우승 · 1989 FMVP · HOF', dedicationNote: '최고의 투웨이 가드 · 단장으로 2004 우승 재현' },
  { teamId: 'DET', teamAbbr: 'DET', jerseyNumber: 3, playerName: 'Ben Wallace', retiredSeason: '2015-16', honorsLabel: '2004 우승 · 4× DPOY · HOF', dedicationNote: '언드래프트 신화 · 역사상 최강 페인트 수호신' },
  { teamId: 'DET', teamAbbr: 'DET', jerseyNumber: 1, playerName: 'Chauncey Billups', retiredSeason: '2015-16', honorsLabel: '2004 우승 · 2004 FMVP · HOF', dedicationNote: '미스터 빅샷 · 디트로이트의 침착한 해결사' },
  { teamId: 'DET', teamAbbr: 'DET', jerseyNumber: 10, playerName: 'Dennis Rodman', retiredSeason: '2010-11', honorsLabel: '2× 우승 · 2× DPOY · HOF', dedicationNote: '더 웜 · 리바운드와 허슬의 대명사' },
  { teamId: 'DET', teamAbbr: 'DET', jerseyNumber: 40, playerName: 'Bill Laimbeer', retiredSeason: '1994-95', honorsLabel: '2× 우승 · 4× 올스타', dedicationNote: '배드 보이스 시대의 터프니스 상징' },

  // 9. NEW YORK KNICKS (NYK — 6명)
  { teamId: 'NYK', teamAbbr: 'NYK', jerseyNumber: 33, playerName: 'Patrick Ewing', retiredSeason: '2002-03', honorsLabel: '11× 올스타 · HOF', dedicationNote: '매디슨 스퀘어 가든의 수호신' },
  { teamId: 'NYK', teamAbbr: 'NYK', jerseyNumber: 10, playerName: 'Walt Frazier', retiredSeason: '1979-80', honorsLabel: '2× 우승 · 7× 올스타 · HOF', dedicationNote: '클라이드 · 1970 7차전 36득점 19어시스트 신화' },
  { teamId: 'NYK', teamAbbr: 'NYK', jerseyNumber: 19, playerName: 'Willis Reed', retiredSeason: '1976-77', honorsLabel: '2× 우승 · 2× FMVP · MVP · HOF', dedicationNote: '부상 투혼으로 MSG를 울린 영원한 캡틴' },
  { teamId: 'NYK', teamAbbr: 'NYK', jerseyNumber: 22, playerName: 'Dave DeBusschere', retiredSeason: '1980-81', honorsLabel: '2× 우승 · 8× 올스타 · HOF', dedicationNote: '닉스 2회 우승의 강철 수비 포워드' },
  { teamId: 'NYK', teamAbbr: 'NYK', jerseyNumber: 15, playerName: 'Earl Monroe', retiredSeason: '1985-86', honorsLabel: '1973 우승 · 4× 올스타 · HOF', dedicationNote: '블랙 펄 · 화려한 스핀무브의 예술가' },
  { teamId: 'NYK', teamAbbr: 'NYK', jerseyNumber: 12, playerName: 'Dick Barnett', retiredSeason: '1989-90', honorsLabel: '2× 우승 · 1968 올스타 · HOF', dedicationNote: '독특한 점프슛 폼으로 빛난 닉스 우승 주역' },

  // 10. HOUSTON ROCKETS (HOU — 5명)
  { teamId: 'HOU', teamAbbr: 'HOU', jerseyNumber: 34, playerName: 'Hakeem Olajuwon', retiredSeason: '2002-03', honorsLabel: '2× 우승 · 2× FMVP · MVP · HOF', dedicationNote: '더 드림 · 드림 셰이크와 백투백 우승' },
  { teamId: 'HOU', teamAbbr: 'HOU', jerseyNumber: 11, playerName: 'Yao Ming', retiredSeason: '2016-17', honorsLabel: '8× 올스타 · 5× All-NBA · HOF', dedicationNote: '아시아 농구의 거인 · 휴스턴의 글로벌 아이콘' },
  { teamId: 'HOU', teamAbbr: 'HOU', jerseyNumber: 22, playerName: 'Clyde Drexler', retiredSeason: '1999-00', honorsLabel: '1995 우승 · 10× 올스타 · HOF', dedicationNote: '글라이드 · 대학 동료 올라주원과 1995 우승 합작' },
  { teamId: 'HOU', teamAbbr: 'HOU', jerseyNumber: 23, playerName: 'Calvin Murphy', retiredSeason: '1983-84', honorsLabel: '올스타 · 자유투 명수 · HOF', dedicationNote: '단신 슈터의 전설 · 로케츠 원클럽 맨' },
  { teamId: 'HOU', teamAbbr: 'HOU', jerseyNumber: 45, playerName: 'Rudy Tomjanovich', retiredSeason: '1981-82', honorsLabel: '5× 올스타 · 감독 2× 우승 · HOF', dedicationNote: '챔피언의 심장을 절대 과소평가하지 말라' },

  // 11. MILWAUKEE BUCKS (MIL — 5명)
  { teamId: 'MIL', teamAbbr: 'MIL', jerseyNumber: 33, playerName: 'Kareem Abdul-Jabbar', retiredSeason: '1992-93', honorsLabel: '1971 우승 · FMVP · 3× 벅스 MVP · HOF', dedicationNote: '밀워키 구단 첫 우승을 선사한 절대 센터' },
  { teamId: 'MIL', teamAbbr: 'MIL', jerseyNumber: 1, playerName: 'Oscar Robertson', retiredSeason: '1974-75', honorsLabel: '1971 우승 · 12× 올스타 · HOF', dedicationNote: '빅 O · 카림과 밀워키 1971 챔피언 합작' },
  { teamId: 'MIL', teamAbbr: 'MIL', jerseyNumber: 4, playerName: 'Sidney Moncrief', retiredSeason: '1989-90', honorsLabel: '2× 초대 DPOY · 5× 올스타 · HOF', dedicationNote: '1980년대 밀워키 수비 철학의 상징' },
  { teamId: 'MIL', teamAbbr: 'MIL', jerseyNumber: 8, playerName: 'Marques Johnson', retiredSeason: '2018-19', honorsLabel: '5× 올스타 · 포인트 포워드 원조', dedicationNote: '80년대 벅스의 폭발적 스윙맨' },
  { teamId: 'MIL', teamAbbr: 'MIL', jerseyNumber: 2, playerName: 'Junior Bridgeman', retiredSeason: '1987-88', honorsLabel: '711경기 출전 · 최정상급 식스맨', dedicationNote: '벅스 황금기 벤치의 영원한 에너지' },

  // 12. OKLAHOMA CITY THUNDER (OKC — 3명)
  { teamId: 'OKC', teamAbbr: 'OKC', jerseyNumber: 4, playerName: 'Nick Collison', retiredSeason: '2018-19', honorsLabel: '원클럽 15시즌 헌신', dedicationNote: '미스터 썬더 · 프랜차이즈 문화의 상징' },
  { teamId: 'OKC', teamAbbr: 'OKC', jerseyNumber: 32, playerName: 'Fred Brown', retiredSeason: '1986-87', honorsLabel: '1979 우승 · 올스타 · 프랜차이즈 계보', dedicationNote: '다운타운 프레디 · 1979 우승 캡틴' },
  { teamId: 'OKC', teamAbbr: 'OKC', jerseyNumber: 43, playerName: 'Jack Sikma', retiredSeason: '1992-93', honorsLabel: '1979 우승 · 7× 올스타 · HOF', dedicationNote: '시크마 무브의 창시자 · 1979 챔피언 센터' },

  // 13. DENVER NUGGETS (DEN — 5명)
  { teamId: 'DEN', teamAbbr: 'DEN', jerseyNumber: 2, playerName: 'Alex English', retiredSeason: '1992-93', honorsLabel: '8× 올스타 · 득점왕 · HOF', dedicationNote: '1980년대 최다 득점 레전드' },
  { teamId: 'DEN', teamAbbr: 'DEN', jerseyNumber: 33, playerName: 'David Thompson', retiredSeason: '1992-93', honorsLabel: '4× 올스타 · 73득점 경기 · HOF', dedicationNote: '스카이워커 · 공중 예술의 선구자' },
  { teamId: 'DEN', teamAbbr: 'DEN', jerseyNumber: 44, playerName: 'Dan Issel', retiredSeason: '1984-85', honorsLabel: '7× 올스타 · HOF', dedicationNote: '더 호스 · 덴버 골밑의 철인' },
  { teamId: 'DEN', teamAbbr: 'DEN', jerseyNumber: 12, playerName: 'Fat Lever', retiredSeason: '2017-18', honorsLabel: '2× 올스타 · 트리플더블 머신', dedicationNote: '80년대 너기츠 만능 가드의 교과서' },
  { teamId: 'DEN', teamAbbr: 'DEN', jerseyNumber: 55, playerName: 'Dikembe Mutombo', retiredSeason: '2016-17', honorsLabel: '4× DPOY · 8× 올스타 · HOF', dedicationNote: '1994 8번 시드 업셋의 주인공 · 핑거 웨이브' },

  // 14. DALLAS MAVERICKS (DAL — 4명)
  { teamId: 'DAL', teamAbbr: 'DAL', jerseyNumber: 41, playerName: 'Dirk Nowitzki', retiredSeason: '2021-22', honorsLabel: '우승 · FMVP · MVP · HOF', dedicationNote: '매버릭스 21년 원클럽 영웅' },
  { teamId: 'DAL', teamAbbr: 'DAL', jerseyNumber: 22, playerName: 'Rolando Blackman', retiredSeason: '1999-00', honorsLabel: '4× 올스타 · 구단 역대 득점 2위', dedicationNote: '80년대 댈러스 공격의 핵심 슈팅가드' },
  { teamId: 'DAL', teamAbbr: 'DAL', jerseyNumber: 15, playerName: 'Brad Davis', retiredSeason: '1992-93', honorsLabel: '구단 최초 영구결번 · 12시즌 헌신', dedicationNote: '매버릭스 창단기 야전사령관' },
  { teamId: 'DAL', teamAbbr: 'DAL', jerseyNumber: 12, playerName: 'Derek Harper', retiredSeason: '2017-18', honorsLabel: '2× 올디펜시브 · 구단 역대 어시스트 1위', dedicationNote: '댈러스 프랜차이즈 최다 스틸·어시스트 가드' },

  // 15. CLEVELAND CAVALIERS (CLE — 5명)
  { teamId: 'CLE', teamAbbr: 'CLE', jerseyNumber: 25, playerName: 'Mark Price', retiredSeason: '1999-00', honorsLabel: '4× 올스타 · 50-40-90 클럽', dedicationNote: '피클앤롤 스플릿의 창시자 · 90년대 캐브스 에이스' },
  { teamId: 'CLE', teamAbbr: 'CLE', jerseyNumber: 43, playerName: 'Brad Daugherty', retiredSeason: '1996-97', honorsLabel: '5× 올스타 · 전체 1순위 센터', dedicationNote: '클리블랜드 프론트코트 황금기의 중심' },
  { teamId: 'CLE', teamAbbr: 'CLE', jerseyNumber: 11, playerName: 'Zydrunas Ilgauskas', retiredSeason: '2013-14', honorsLabel: '2× 올스타 · 구단 역대 블록 1위', dedicationNote: '빅 Z · 클리블랜드 팬들이 가장 사랑한 센터' },
  { teamId: 'CLE', teamAbbr: 'CLE', jerseyNumber: 34, playerName: 'Austin Carr', retiredSeason: '1980-81', honorsLabel: '미스터 캐벌리어 · 1974 올스타', dedicationNote: '클리블랜드 구단 최초 영구결번 영웅' },
  { teamId: 'CLE', teamAbbr: 'CLE', jerseyNumber: 22, playerName: 'Larry Nance', retiredSeason: '1994-95', honorsLabel: '3× 올스타 · 초대 덩크왕', dedicationNote: '캐브스 공수 겸장 하이플라잉 포워드' },

  // 16. TORONTO RAPTORS (TOR — 2명)
  { teamId: 'TOR', teamAbbr: 'TOR', jerseyNumber: 15, playerName: 'Vince Carter', retiredSeason: '2024-25', honorsLabel: '구단 최초 영구결번 · 8× 올스타 · HOF', dedicationNote: '에어 캐나다 · 토론토에 농구 붐을 일으킨 전설' },
  { teamId: 'TOR', teamAbbr: 'TOR', jerseyNumber: 7, playerName: 'Kyle Lowry', retiredSeason: '2025-26', honorsLabel: '2019 우승 · 6× 올스타 · GROAT', dedicationNote: '랩터스 역사상 가장 위대한 프랜차이즈 리더' },

  // 17. PORTLAND TRAIL BLAZERS (POR — 5명)
  { teamId: 'POR', teamAbbr: 'POR', jerseyNumber: 22, playerName: 'Clyde Drexler', retiredSeason: '2000-01', honorsLabel: '10× 올스타 · 2× 파이널 · HOF', dedicationNote: '포틀랜드 역사상 최고의 슈퍼스타 클라이드 더 글라이드' },
  { teamId: 'POR', teamAbbr: 'POR', jerseyNumber: 32, playerName: 'Bill Walton', retiredSeason: '1989-90', honorsLabel: '1977 우승 · FMVP · MVP · HOF', dedicationNote: '블레이저마니아를 창조한 패싱 센터의 정점' },
  { teamId: 'POR', teamAbbr: 'POR', jerseyNumber: 30, playerName: 'Terry Porter', retiredSeason: '2008-09', honorsLabel: '2× 올스타 · 구단 역대 어시스트 1위', dedicationNote: '1990·1992 파이널 진출을 이끈 핵심 가드' },
  { teamId: 'POR', teamAbbr: 'POR', jerseyNumber: 36, playerName: 'Lloyd Neal', retiredSeason: '1978-79', honorsLabel: '1977 우승 · 올루키 1st', dedicationNote: '1977 챔피언십 로스터의 든든한 골밑 지킴이' },
  { teamId: 'POR', teamAbbr: 'POR', jerseyNumber: 14, playerName: 'Lionel Hollins', retiredSeason: '2006-07', honorsLabel: '1977 우승 · 올스타 · 올디펜시브', dedicationNote: '1977 우승 주전 가드이자 수비 핵심' },

  // 18. WASHINGTON WIZARDS (WAS — 4명)
  { teamId: 'WAS', teamAbbr: 'WAS', jerseyNumber: 41, playerName: 'Wes Unseld', retiredSeason: '1981-82', honorsLabel: '1978 우승 · FMVP · MVP · HOF', dedicationNote: '루키 시즌 MVP · 아웃렛 패스와 우승의 심장' },
  { teamId: 'WAS', teamAbbr: 'WAS', jerseyNumber: 11, playerName: 'Elvin Hayes', retiredSeason: '1981-82', honorsLabel: '1978 우승 · 12× 올스타 · HOF', dedicationNote: '더 빅 E · 워싱턴 역대 통산 득점·블록 1위' },
  { teamId: 'WAS', teamAbbr: 'WAS', jerseyNumber: 25, playerName: 'Gus Johnson', retiredSeason: '1986-87', honorsLabel: '5× 올스타 · 4× All-NBA · HOF', dedicationNote: '볼티모어 불리츠 시대의 괴력 파워포워드' },
  { teamId: 'WAS', teamAbbr: 'WAS', jerseyNumber: 10, playerName: 'Earl Monroe', retiredSeason: '2007-08', honorsLabel: 'ROY · 4× 올스타 · HOF', dedicationNote: '볼티모어의 마법사 · 화려한 드리블의 원조' },

  // 19. ATLANTA HAWKS (ATL — 5명)
  { teamId: 'ATL', teamAbbr: 'ATL', jerseyNumber: 21, playerName: 'Dominique Wilkins', retiredSeason: '2000-01', honorsLabel: '9× 올스타 · 득점왕 · HOF', dedicationNote: '휴먼 하이라이트 필름 · 호크스 역대 득점 1위' },
  { teamId: 'ATL', teamAbbr: 'ATL', jerseyNumber: 9, playerName: 'Bob Pettit', retiredSeason: '1965-66', honorsLabel: '1958 우승 · 2× MVP · HOF', dedicationNote: 'NBA 최초 MVP이자 호크스 유일 우승의 영웅' },
  { teamId: 'ATL', teamAbbr: 'ATL', jerseyNumber: 23, playerName: 'Lou Hudson', retiredSeason: '1976-77', honorsLabel: '6× 올스타 · HOF', dedicationNote: '스위트 루 · 우아한 점프슛의 대명사' },
  { teamId: 'ATL', teamAbbr: 'ATL', jerseyNumber: 55, playerName: 'Dikembe Mutombo', retiredSeason: '2015-16', honorsLabel: '호크스 2× DPOY · HOF', dedicationNote: '애틀랜타 골밑을 철벽 봉쇄한 수비왕' },
  { teamId: 'ATL', teamAbbr: 'ATL', jerseyNumber: 44, playerName: 'Pete Maravich', retiredSeason: '2016-17', honorsLabel: '5× 올스타 · 득점왕 · HOF', dedicationNote: '피스톨 피트 · 시대를 앞선 천재 패서' },

  // 20. SACRAMENTO KINGS (SAC — 5명)
  { teamId: 'SAC', teamAbbr: 'SAC', jerseyNumber: 14, playerName: 'Oscar Robertson', retiredSeason: '1970-71', honorsLabel: 'MVP · 12× 올스타 · HOF', dedicationNote: '신시내티 로열스 시절 평균 트리플더블 전설' },
  { teamId: 'SAC', teamAbbr: 'SAC', jerseyNumber: 4, playerName: 'Chris Webber', retiredSeason: '2008-09', honorsLabel: '5× 올스타 · All-NBA 1st · HOF', dedicationNote: '2000년대 초반 그레이티스트 쇼 온 코트의 에이스' },
  { teamId: 'SAC', teamAbbr: 'SAC', jerseyNumber: 16, playerName: 'Peja Stojakovic', retiredSeason: '2014-15', honorsLabel: '3× 올스타 · 2× 3점슛 콘테스트 우승', dedicationNote: '새크라멘토 외곽을 불태운 유럽 최고의 저격수' },
  { teamId: 'SAC', teamAbbr: 'SAC', jerseyNumber: 21, playerName: 'Vlade Divac', retiredSeason: '2008-09', honorsLabel: '올스타 · 패싱 빅맨 · HOF', dedicationNote: '프린스턴 오펜스의 지휘자이자 새크라멘토의 심장' },
  { teamId: 'SAC', teamAbbr: 'SAC', jerseyNumber: 2, playerName: 'Mitch Richmond', retiredSeason: '2003-04', honorsLabel: '6× 올스타 · 올스타 MVP · HOF', dedicationNote: '더 락 · 90년대 킹스를 홀로 지탱한 슈팅가드' },

  // 21. BROOKLYN NETS (BKN — 5명)
  { teamId: 'BKN', teamAbbr: 'BKN', jerseyNumber: 5, playerName: 'Jason Kidd', retiredSeason: '2013-14', honorsLabel: '2× 파이널 진출 · 10× 올스타 · HOF', dedicationNote: '네츠를 연속 파이널로 이끈 트리플더블 마에스트로' },
  { teamId: 'BKN', teamAbbr: 'BKN', jerseyNumber: 3, playerName: 'Drazen Petrovic', retiredSeason: '1993-94', honorsLabel: 'All-NBA 3rd · HOF', dedicationNote: '유럽 슈퍼스타의 길을 연 불멸의 3점 슈터' },
  { teamId: 'BKN', teamAbbr: 'BKN', jerseyNumber: 32, playerName: 'Julius Erving', retiredSeason: '1986-87', honorsLabel: '2× ABA 우승 · 3× ABA MVP · HOF', dedicationNote: '뉴욕 네츠 ABA 왕조의 영원한 전설' },
  { teamId: 'BKN', teamAbbr: 'BKN', jerseyNumber: 15, playerName: 'Vince Carter', retiredSeason: '2024-25', honorsLabel: '3× 네츠 올스타 · HOF', dedicationNote: '하프맨 하프어메이징 · 뉴저지 시절의 하이라이트 머신' },
  { teamId: 'BKN', teamAbbr: 'BKN', jerseyNumber: 52, playerName: 'Buck Williams', retiredSeason: '1998-99', honorsLabel: 'ROY · 3× 올스타 · 구단 리바운드 1위', dedicationNote: '네츠 역대 최다 리바운드·출전 경기 레전드' },

  // 22. INDIANA PACERS (IND — 4명)
  { teamId: 'IND', teamAbbr: 'IND', jerseyNumber: 31, playerName: 'Reggie Miller', retiredSeason: '2005-06', honorsLabel: '5× 올스타 · 18년 원클럽 · HOF', dedicationNote: '8.9초 8득점 킬러 밀러 · 인디애나의 영원한 상징' },
  { teamId: 'IND', teamAbbr: 'IND', jerseyNumber: 30, playerName: 'George McGinnis', retiredSeason: '1985-86', honorsLabel: '2× ABA 우승 · ABA MVP · HOF', dedicationNote: '페이서스 ABA 왕조의 압도적 파워포워드' },
  { teamId: 'IND', teamAbbr: 'IND', jerseyNumber: 34, playerName: 'Mel Daniels', retiredSeason: '1985-86', honorsLabel: '3× ABA 우승 · 2× ABA MVP · HOF', dedicationNote: '인디애나 3회 우승을 지배한 골밑의 제왕' },
  { teamId: 'IND', teamAbbr: 'IND', jerseyNumber: 35, playerName: 'Roger Brown', retiredSeason: '1985-86', honorsLabel: '3× ABA 우승 · 플레이오프 MVP · HOF', dedicationNote: '페이서스 초대 슈퍼스타 · 큰 경기의 지배자' },

  // 23. CHARLOTTE HORNETS (CHA — 2명)
  { teamId: 'CHA', teamAbbr: 'CHA', jerseyNumber: 13, playerName: 'Bobby Phills', retiredSeason: '1999-00', honorsLabel: '올디펜시브 2nd · 구단 영구 헌정', dedicationNote: '샬럿의 투혼과 품격을 기리는 영원한 13번' },
  { teamId: 'CHA', teamAbbr: 'CHA', jerseyNumber: 30, playerName: 'Dell Curry', retiredSeason: '2025-26', honorsLabel: '1994 6MOTY · 프랜차이즈 레전드', dedicationNote: '호네츠 외곽 슈팅의 원조이자 구단 대표 얼굴' },

  // 24. ORLANDO MAGIC (ORL — 2명)
  { teamId: 'ORL', teamAbbr: 'ORL', jerseyNumber: 32, playerName: 'Shaquille O\'Neal', retiredSeason: '2023-24', honorsLabel: '구단 최초 영구결번 · 1995 파이널 · HOF', dedicationNote: '올랜도에 첫 파이널 진출을 안긴 괴물 센터' },
  { teamId: 'ORL', teamAbbr: 'ORL', jerseyNumber: 25, playerName: 'Nick Anderson', retiredSeason: '2025-26', honorsLabel: '창단 첫 드래프트 지명 · 10시즌 헌신', dedicationNote: '매직 창단 역사와 함께한 원조 스윙맨' },

  // 25. MINNESOTA TIMBERWOLVES (MIN — 2명)
  { teamId: 'MIN', teamAbbr: 'MIN', jerseyNumber: 2, playerName: 'Malik Sealy', retiredSeason: '2000-01', honorsLabel: '울브스 영구 추모 헌정', dedicationNote: '미네소타 라커룸의 영원한 형제와 정신적 지주' },
  { teamId: 'MIN', teamAbbr: 'MIN', jerseyNumber: 21, playerName: 'Kevin Garnett', retiredSeason: '2025-26', honorsLabel: '2004 MVP · 10× 울브스 올스타 · HOF', dedicationNote: '더 빅 티켓 · 팀버울브스 역사상 최고의 프랜차이즈 아이콘' },

  // 26. UTAH JAZZ (UTA — 6명)
  { teamId: 'UTA', teamAbbr: 'UTA', jerseyNumber: 32, playerName: 'Karl Malone', retiredSeason: '2005-06', honorsLabel: '2× MVP · 14× 올스타 · HOF', dedicationNote: '더 메일맨 · 2회 파이널과 역대 득점 3위' },
  { teamId: 'UTA', teamAbbr: 'UTA', jerseyNumber: 12, playerName: 'John Stockton', retiredSeason: '2004-05', honorsLabel: 'NBA 역대 어시스트·스틸 1위 · HOF', dedicationNote: '19년 원클럽 포인트가드의 절대 기준' },
  { teamId: 'UTA', teamAbbr: 'UTA', jerseyNumber: 7, playerName: 'Pete Maravich', retiredSeason: '1985-86', honorsLabel: '득점왕 · 5× 올스타 · HOF', dedicationNote: '뉴올리언스 재즈 창단기의 천재 슈퍼스타' },
  { teamId: 'UTA', teamAbbr: 'UTA', jerseyNumber: 53, playerName: 'Mark Eaton', retiredSeason: '1995-96', honorsLabel: '2× DPOY · 4× 블록왕', dedicationNote: '솔트레이크시티의 거대한 블록 장벽' },
  { teamId: 'UTA', teamAbbr: 'UTA', jerseyNumber: 14, playerName: 'Jeff Hornacek', retiredSeason: '2002-03', honorsLabel: '2× 파이널 · 3점슛 콘테스트 2연패', dedicationNote: '스탁턴·말론과 백투백 파이널을 합작한 명사수' },
  { teamId: 'UTA', teamAbbr: 'UTA', jerseyNumber: 4, playerName: 'Adrian Dantley', retiredSeason: '2006-07', honorsLabel: '2× 득점왕 · 6× 올스타 · HOF', dedicationNote: '80년대 유타 공격을 책임진 포스트업의 달인' },

  // 27. LOS ANGELES CLIPPERS (LAC — 2명)
  { teamId: 'LAC', teamAbbr: 'LAC', jerseyNumber: 11, playerName: 'Bob McAdoo', retiredSeason: '2025-26', honorsLabel: '1975 MVP · 3× 득점왕 · HOF', dedicationNote: '버팔로 브레이브스·클리퍼스 프랜차이즈 최초 MVP' },
  { teamId: 'LAC', teamAbbr: 'LAC', jerseyNumber: 32, playerName: 'Blake Griffin', retiredSeason: '2025-26', honorsLabel: 'ROY · 6× 올스타 · 롭 시티 아이콘', dedicationNote: '롭 시티 시대를 열며 클리퍼스의 위상을 바꾼 슈퍼스타' },

  // 28. PHOENIX SUNS (PHX — 6명)
  { teamId: 'PHX', teamAbbr: 'PHX', jerseyNumber: 13, playerName: 'Steve Nash', retiredSeason: '2015-16', honorsLabel: '2× MVP · 8× 올스타 · HOF', dedicationNote: '7초 오펜스 SSOL 혁명을 이끈 패스의 마술사' },
  { teamId: 'PHX', teamAbbr: 'PHX', jerseyNumber: 34, playerName: 'Charles Barkley', retiredSeason: '2003-04', honorsLabel: '1993 MVP · 1993 파이널 · HOF', dedicationNote: '피닉스에 MVP와 1993 파이널 열풍을 안긴 리더' },
  { teamId: 'PHX', teamAbbr: 'PHX', jerseyNumber: 7, playerName: 'Kevin Johnson', retiredSeason: '2000-01', honorsLabel: '3× 올스타 · 5× All-NBA', dedicationNote: '폭발적 돌파로 90년대 선즈를 이끈 포인트가드' },
  { teamId: 'PHX', teamAbbr: 'PHX', jerseyNumber: 9, playerName: 'Dan Majerle', retiredSeason: '2002-03', honorsLabel: '3× 올스타 · 2× 올디펜시브', dedicationNote: '썬더 댄 · 피닉스 팬들이 열광한 3&D의 원조' },
  { teamId: 'PHX', teamAbbr: 'PHX', jerseyNumber: 32, playerName: 'Amar\'e Stoudemire', retiredSeason: '2023-24', honorsLabel: 'ROY · 6× 올스타 · 5× All-NBA', dedicationNote: '내쉬와 피클앤롤 최강 콤비를 이룬 폭발적 빅맨' },
  { teamId: 'PHX', teamAbbr: 'PHX', jerseyNumber: 24, playerName: 'Tom Chambers', retiredSeason: '1998-99', honorsLabel: '4× 올스타 · 올스타 MVP', dedicationNote: '선즈 링 오브 아너에 빛나는 80~90년대 스코어러' },

  // 29. MEMPHIS GRIZZLIES (MEM — 3명)
  { teamId: 'MEM', teamAbbr: 'MEM', jerseyNumber: 50, playerName: 'Zach Randolph', retiredSeason: '2021-22', honorsLabel: '2× 올스타 · 구단 최초 영구결번', dedicationNote: '그릿 앤 그라인드 멤피스의 심장 Z-Bo' },
  { teamId: 'MEM', teamAbbr: 'MEM', jerseyNumber: 33, playerName: 'Marc Gasol', retiredSeason: '2023-24', honorsLabel: '2013 DPOY · 3× 올스타 · All-NBA 1st', dedicationNote: '멤피스 수비와 플레이메이킹의 빅 스페인' },
  { teamId: 'MEM', teamAbbr: 'MEM', jerseyNumber: 9, playerName: 'Tony Allen', retiredSeason: '2024-25', honorsLabel: '6× 올디펜시브 · 그라인드파더', dedicationNote: '퍼스트 팀 올 디펜스 · 멤피스 투혼의 아이콘' },

  // 30. NEW ORLEANS PELICANS (NOP — 2명)
  { teamId: 'NOP', teamAbbr: 'NOP', jerseyNumber: 7, playerName: 'Pete Maravich', retiredSeason: '2002-03', honorsLabel: '뉴올리언스 농구 전설 · HOF', dedicationNote: '뉴올리언스 프로농구의 영원한 상징 피스톨 피트' },
  { teamId: 'NOP', teamAbbr: 'NOP', jerseyNumber: 30, playerName: 'David West', retiredSeason: '2025-26', honorsLabel: '2× 올스타 · 구단 역대 득점 상위', dedicationNote: '뉴올리언스 황금기 미드레인지의 정석 파워포워드' },

  // 31. SEATTLE SUPERSONICS (SEA 확장 구단 — 4명)
  { teamId: 'SEA', teamAbbr: 'SEA', jerseyNumber: 20, playerName: 'Gary Payton', retiredSeason: '2026-27', honorsLabel: 'DPOY · 9× 올스타 · HOF', dedicationNote: '더 글러브 · 시애틀의 영원한 수비왕' },
  { teamId: 'SEA', teamAbbr: 'SEA', jerseyNumber: 19, playerName: 'Lenny Wilkens', retiredSeason: '1979-80', honorsLabel: '1979 우승 감독 · 9× 올스타 · HOF', dedicationNote: '선수·감독 양 부문 명예의 전당 시애틀 전설' },
  { teamId: 'SEA', teamAbbr: 'SEA', jerseyNumber: 32, playerName: 'Fred Brown', retiredSeason: '1986-87', honorsLabel: '1979 우승 · 시애틀 프랜차이즈 캡틴', dedicationNote: '키 아레나 천장을 빛내는 시애틀 원클럽 영웅' },
  { teamId: 'SEA', teamAbbr: 'SEA', jerseyNumber: 43, playerName: 'Jack Sikma', retiredSeason: '1992-93', honorsLabel: '1979 우승 · 7× 올스타 · HOF', dedicationNote: '슈퍼소닉스 1979 우승의 주역 센터' },
];

export function createInitialLeagueRecordsState(): LeagueRecordsState {
  return {
    records: structuredClone(BASELINE_NBA_RECORDS),
    retiredJerseys: SEEDED_RETIRED_JERSEYS.map((j, idx) => ({
      ...j,
      id: `jersey-seed-${j.teamId}-${j.jerseyNumber}-${idx}`,
    })),
  };
}

/**
 * Phase 42-C: 기존 세이브(구 16명 시드)를 불러올 때 30구단 확충 시드(130명+)를 안전하게 병합.
 * 유저가 이미 동일 (teamId, jerseyNumber)에 직접 헌액한 기록은 절대 덮어쓰지 않는다.
 */
export function migrateLeagueRecordsSeededJerseys(state: LeagueRecordsState): LeagueRecordsState {
  const existingKeys = new Set(state.retiredJerseys.map((j) => `${j.teamId}:${j.jerseyNumber}`));
  const missing: RetiredJerseyEntry[] = [];
  SEEDED_RETIRED_JERSEYS.forEach((j, idx) => {
    const key = `${j.teamId}:${j.jerseyNumber}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      missing.push({
        ...j,
        id: `jersey-seed-${j.teamId}-${j.jerseyNumber}-${idx}`,
      });
    }
  });
  if (missing.length === 0) return state;
  return {
    ...state,
    retiredJerseys: [...state.retiredJerseys, ...missing],
  };
}

/**
 * Checks a completed GameResult (regular season or playoff) against all Single-Game / Playoff records
 * and updates any broken records cleanly.
 */
export function updateRecordsFromGameResult(params: {
  state: LeagueRecordsState;
  result: GameResult;
  season: string;
}): { state: LeagueRecordsState; brokenRecords: LeagueRecordEntry[] } {
  if (params.result.isPreseason) {
    return { state: params.state, brokenRecords: [] };
  }

  const nextState = structuredClone(params.state);
  const broken: LeagueRecordEntry[] = [];
  const { result, season } = params;

  const checkBox = (
    teamAbbr: string,
    oppAbbr: string,
    lines: GameResult['homeBox']
  ) => {
    for (const line of lines) {
      const checks: { key: LeagueRecordKey; val: number }[] = [
        { key: result.isPlayoff ? 'playoff_game_pts' : 'single_game_pts', val: line.pts },
        { key: 'single_game_3pm', val: line.tpm },
        { key: 'single_game_reb', val: line.reb },
        { key: 'single_game_ast', val: line.ast },
        { key: 'single_game_blk', val: line.blk },
        { key: 'single_game_stl', val: line.stl },
      ];

      for (const chk of checks) {
        const rec = nextState.records.find((r) => r.key === chk.key);
        if (!rec) continue;
        if (chk.val > rec.value) {
          rec.value = chk.val;
          rec.holderName = line.name;
          rec.teamAbbr = teamAbbr;
          rec.opponentAbbr = oppAbbr;
          rec.date = result.date;
          rec.season = season;
          rec.isUserEraRecord = true;
          broken.push({ ...rec });
        }
      }
    }
  };

  checkBox(result.homeTeamId, result.awayTeamId, result.homeBox);
  checkBox(result.awayTeamId, result.homeTeamId, result.awayBox);

  return { state: nextState, brokenRecords: broken };
}

/**
 * Checks if any team broke the Single-Season Wins record at regular season completion.
 */
export function updateTeamSeasonWinsRecord(params: {
  state: LeagueRecordsState;
  teams: Team[];
  season: string;
  date: string;
}): { state: LeagueRecordsState; broken: LeagueRecordEntry | null } {
  const nextState = structuredClone(params.state);
  const rec = nextState.records.find((r) => r.key === 'team_season_wins');
  if (!rec) return { state: nextState, broken: null };

  const bestTeam = [...params.teams].sort((a, b) => b.wins - a.wins)[0];
  if (bestTeam && bestTeam.wins > rec.value) {
    rec.value = bestTeam.wins;
    rec.holderName = bestTeam.name;
    rec.teamAbbr = bestTeam.abbr;
    rec.date = params.date;
    rec.season = params.season;
    rec.isUserEraRecord = true;
    return { state: nextState, broken: { ...rec } };
  }
  return { state: nextState, broken: null };
}

/**
 * Retires a franchise legend's jersey number (#0..#99) with duplicate protection.
 */
export function retireFranchiseJersey(params: {
  state: LeagueRecordsState;
  teamId: string;
  teamAbbr: string;
  jerseyNumber: number;
  playerName: string;
  playerId?: string;
  season: string;
  honorsLabel: string;
  dedicationNote: string;
}): { state: LeagueRecordsState; added: RetiredJerseyEntry | null; error?: string } {
  const num = Math.max(0, Math.min(99, Math.round(params.jerseyNumber)));
  const cleanName = params.playerName.trim();
  if (!cleanName) {
    return { state: params.state, added: null, error: '영구결번 선수 이름을 입력해 주세요.' };
  }
  const dup = params.state.retiredJerseys.find(
    (j) => j.teamId === params.teamId && j.jerseyNumber === num
  );
  if (dup) {
    return {
      state: params.state,
      added: null,
      error: `${params.teamAbbr}의 #${num}번은 이미 ${dup.playerName}의 영구결번으로 지정되어 있습니다.`,
    };
  }

  const entry: RetiredJerseyEntry = {
    id: `jersey-user-${params.teamId}-${num}-${Date.now()}`,
    teamId: params.teamId,
    teamAbbr: params.teamAbbr,
    jerseyNumber: num,
    playerName: cleanName,
    playerId: params.playerId,
    retiredSeason: params.season,
    honorsLabel: params.honorsLabel.trim() || '프랜차이즈 레전드',
    dedicationNote: params.dedicationNote.trim() || `${params.teamAbbr} 구단 헌신과 위대한 업적을 기리며 영구결번 지정`,
    isUserInducted: true,
  };

  return {
    state: {
      ...params.state,
      retiredJerseys: [entry, ...params.state.retiredJerseys],
    },
    added: entry,
  };
}
