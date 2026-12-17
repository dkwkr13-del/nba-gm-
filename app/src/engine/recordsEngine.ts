import type {
  GameResult,
  LeagueRecordEntry,
  LeagueRecordKey,
  LeagueRecordsState,
  RetiredJerseyEntry,
  Team,
} from '../types/game';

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

const SEEDED_RETIRED_JERSEYS: Omit<RetiredJerseyEntry, 'id'>[] = [
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 24, playerName: 'Kobe Bryant', retiredSeason: '2017-18', honorsLabel: '5× 우승 · MVP · HOF', dedicationNote: '블랙 맘바 · 레이커스 20년 원클럽 레전드' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 32, playerName: 'Magic Johnson', retiredSeason: '1991-92', honorsLabel: '5× 우승 · 3× MVP · HOF', dedicationNote: '쇼타임 레이커스의 지휘자' },
  { teamId: 'LAL', teamAbbr: 'LAL', jerseyNumber: 33, playerName: 'Kareem Abdul-Jabbar', retiredSeason: '1989-90', honorsLabel: '6× 우승 · 6× MVP · HOF', dedicationNote: '불멸의 스카이훅 레전드' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 6, playerName: 'Bill Russell', retiredSeason: '1971-72', honorsLabel: '11× 우승 · 5× MVP · HOF', dedicationNote: 'NBA 전 구단 영구결번 · 우승의 상징' },
  { teamId: 'BOS', teamAbbr: 'BOS', jerseyNumber: 33, playerName: 'Larry Bird', retiredSeason: '1992-93', honorsLabel: '3× 우승 · 3× MVP · HOF', dedicationNote: '보스턴 셀틱스 전설의 스몰포워드' },
  { teamId: 'CHI', teamAbbr: 'CHI', jerseyNumber: 23, playerName: 'Michael Jordan', retiredSeason: '1994-95', honorsLabel: '6× 우승 · 6× FMVP · HOF', dedicationNote: '농구의 황제 · 시카고 2회 쓰리핏' },
  { teamId: 'GSW', teamAbbr: 'GSW', jerseyNumber: 13, playerName: 'Wilt Chamberlain', retiredSeason: '1999-00', honorsLabel: '2× 우승 · 4× MVP · HOF', dedicationNote: '100득점 불멸의 지배자' },
  { teamId: 'GSW', teamAbbr: 'GSW', jerseyNumber: 24, playerName: 'Rick Barry', retiredSeason: '1987-88', honorsLabel: '우승 · FMVP · HOF', dedicationNote: '워리어스 1975 우승의 주역' },
  { teamId: 'MIA', teamAbbr: 'MIA', jerseyNumber: 3, playerName: 'Dwyane Wade', retiredSeason: '2019-20', honorsLabel: '3× 우승 · FMVP · HOF', dedicationNote: '히트 컬처의 창시자' },
  { teamId: 'SAS', teamAbbr: 'SAS', jerseyNumber: 21, playerName: 'Tim Duncan', retiredSeason: '2016-17', honorsLabel: '5× 우승 · 2× MVP · HOF', dedicationNote: '빅 펀더멘털 · 스퍼스 왕조의 기둥' },
  { teamId: 'DAL', teamAbbr: 'DAL', jerseyNumber: 41, playerName: 'Dirk Nowitzki', retiredSeason: '2021-22', honorsLabel: '우승 · FMVP · MVP · HOF', dedicationNote: '매버릭스 21년 원클럽 영웅' },
  { teamId: 'NYK', teamAbbr: 'NYK', jerseyNumber: 33, playerName: 'Patrick Ewing', retiredSeason: '2002-03', honorsLabel: '11× 올스타 · HOF', dedicationNote: '매디슨 스퀘어 가든의 수호신' },
  { teamId: 'DEN', teamAbbr: 'DEN', jerseyNumber: 2, playerName: 'Alex English', retiredSeason: '1992-93', honorsLabel: '8× 올스타 · 득점왕 · HOF', dedicationNote: '1980년대 최다 득점 레전드' },
  { teamId: 'PHI', teamAbbr: 'PHI', jerseyNumber: 3, playerName: 'Allen Iverson', retiredSeason: '2013-14', honorsLabel: 'MVP · 4× 득점왕 · HOF', dedicationNote: '필라델피아의 아이콘 The Answer' },
  { teamId: 'OKC', teamAbbr: 'OKC', jerseyNumber: 4, playerName: 'Nick Collison', retiredSeason: '2018-19', honorsLabel: '원클럽 15시즌 헌신', dedicationNote: '미스터 썬더 · 프랜차이즈 문화의 상징' },
  { teamId: 'SEA', teamAbbr: 'SEA', jerseyNumber: 20, playerName: 'Gary Payton', retiredSeason: '2026-27', honorsLabel: 'DPOY · 9× 올스타 · HOF', dedicationNote: '더 글러브 · 시애틀의 영원한 수비왕' },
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
