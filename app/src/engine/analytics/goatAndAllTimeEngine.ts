import type {
  ActivityLog,
  CareerRecordCategory,
  InboxMessage,
  InsiderSocialPost,
  LeagueRecordsState,
  MilestoneOvertakeCategory,
  MilestoneOvertakeEvent,
  NewsArticle,
  PlayerCareerStats,
  PlayerPlayoffStats,
  PlayerSeasonStats,
  PlayoffRecordCategory,
  SeasonAwards,
  Team,
} from '../../types/game';
import type { NewsGenerationBundle } from '../ai/newsEngine';

export interface PlayoffLegendBaseline {
  poGp: number;
  poPts: number;
  poReb: number;
  poAst: number;
  poStl: number;
  poBlk: number;
  poTpm: number;
  po40PtGames: number;
  finals40PtGames: number;
}

export interface AllTimeLegendBaseline {
  id: string;
  name: string;
  pos: string;
  primaryTeamAbbr: string;
  eraLabel: string;
  isRetiredLegend: boolean;
  gp: number;
  seasons: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tpm: number;
  rings: number;
  fmvps: number;
  mvps: number;
  dpoys: number;
  allNba1: number;
  allNba23: number;
  allStars: number;
  peakOvr: number;
}

export interface GoatScoreBreakdown {
  total: number;
  ringsScore: number;
  awardsScore: number;
  statsScore: number;
  peakScore: number;
}

export interface GoatRankingEntry {
  id: string;
  name: string;
  pos: string;
  teamAbbr: string;
  eraLabel: string;
  isActive: boolean;
  isRetiredLegend: boolean;
  isUserTeam: boolean;
  isSaveGenerated: boolean;
  rank: number;
  baselineRank: number | null;
  rankDelta: number; // positive = climbed up!
  goatScore: number;
  breakdown: GoatScoreBreakdown;
  gp: number;
  seasons: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tpm: number;
  rings: number;
  fmvps: number;
  mvps: number;
  dpoys: number;
  allNba1: number;
  allNba23: number;
  allStars: number;
  virtualEraPtsGain: number;
  virtualEraRingsGain: number;
  virtualEraMvpsGain: number;
  nextTargetName: string | null;
  nextTargetGap: number | null;
}

export interface AllTimeStatLeaderEntry {
  id: string;
  name: string;
  pos: string;
  teamAbbr: string;
  eraLabel: string;
  isActive: boolean;
  isUserTeam: boolean;
  rank: number;
  baselineRank: number | null;
  rankDelta: number;
  value: number;
  baselineValue: number;
  virtualEraGain: number;
  nextTargetName: string | null;
  nextTargetGap: number | null;
}

export interface ImminentMilestoneWatch {
  id: string;
  scope?: 'regular' | 'playoff';
  category: MilestoneOvertakeCategory;
  categoryLabel: string;
  unitLabel: string;
  playerName: string;
  teamAbbr: string;
  isUserTeam: boolean;
  currentRank: number;
  targetRank: number;
  targetName: string;
  currentValue: number;
  targetValue: number;
  remaining: number;
}

export interface AllTimeLeaderboardSnapshot {
  goatRankings: GoatRankingEntry[];
  statLeaderboards: Record<CareerRecordCategory, AllTimeStatLeaderEntry[]>;
  imminentMilestones: ImminentMilestoneWatch[];
  /** Phase 45: 플레이오프 전용 8개 부문 역대 통산 순위표 (정규시즌과 완전 분리) */
  playoffLeaderboards: Record<PlayoffRecordCategory, AllTimeStatLeaderEntry[]>;
  /** Phase 45: 플레이오프 역전 임박 마일스톤 레이더 */
  playoffImminentMilestones: ImminentMilestoneWatch[];
}

export const CAREER_RECORD_META: Record<
  CareerRecordCategory,
  { label: string; shortLabel: string; unitLabel: string; icon: string }
> = {
  pts: { label: '통산 득점 (PTS)', shortLabel: '득점', unitLabel: '득점', icon: '🔥' },
  reb: { label: '통산 리바운드 (REB)', shortLabel: '리바운드', unitLabel: '리바운드', icon: '💪' },
  ast: { label: '통산 어시스트 (AST)', shortLabel: '어시스트', unitLabel: '어시스트', icon: '🎯' },
  tpm: { label: '통산 3점슛 성공 (3PM)', shortLabel: '3점슛', unitLabel: '개', icon: '☄️' },
  stl: { label: '통산 스틸 (STL)', shortLabel: '스틸', unitLabel: '스틸', icon: '⚡' },
  blk: { label: '통산 블록 (BLK)', shortLabel: '블록', unitLabel: '블록', icon: '🛡️' },
  rings: { label: '파이널 우승 (Rings)', shortLabel: '우승', unitLabel: '회', icon: '🏆' },
  mvps: { label: '정규시즌 MVP', shortLabel: 'MVP', unitLabel: '회', icon: '👑' },
  fmvps: { label: '파이널 MVP (FMVP)', shortLabel: 'FMVP', unitLabel: '회', icon: '💍' },
};

export const PLAYOFF_RECORD_META: Record<
  PlayoffRecordCategory,
  { label: string; shortLabel: string; unitLabel: string; icon: string }
> = {
  po_pts: { label: '플레이오프 통산 득점 (PO PTS)', shortLabel: 'PO 득점', unitLabel: '득점', icon: '🔥' },
  po_reb: { label: '플레이오프 통산 리바운드 (PO REB)', shortLabel: 'PO 리바운드', unitLabel: '리바운드', icon: '💪' },
  po_ast: { label: '플레이오프 통산 어시스트 (PO AST)', shortLabel: 'PO 어시스트', unitLabel: '어시스트', icon: '🎯' },
  po_tpm: { label: '플레이오프 통산 3점슛 (PO 3PM)', shortLabel: 'PO 3점슛', unitLabel: '개', icon: '☄️' },
  finals_40pt: { label: '파이널 40+점 경기 (Finals 40+)', shortLabel: 'Finals 40+', unitLabel: '회', icon: '👑' },
  po_40pt: { label: '플레이오프 40+점 경기 (PO 40+)', shortLabel: 'PO 40+', unitLabel: '회', icon: '💥' },
  po_stl: { label: '플레이오프 통산 스틸 (PO STL)', shortLabel: 'PO 스틸', unitLabel: '스틸', icon: '⚡' },
  po_blk: { label: '플레이오프 통산 블록 (PO BLK)', shortLabel: 'PO 블록', unitLabel: '블록', icon: '🛡️' },
};

export const PLAYOFF_RECORD_CATEGORIES: PlayoffRecordCategory[] = [
  'po_pts',
  'po_reb',
  'po_ast',
  'po_tpm',
  'finals_40pt',
  'po_40pt',
  'po_stl',
  'po_blk',
];

/**
 * 2026-27 시즌 개막 기준 NBA 역대 전설(은퇴) + 현역 슈퍼스타 실제 통산 누적 베이스라인 DB
 * 현역 선수들은 이 실제 베이스라인 위에 가상시즌(playerStats + careerStats)이 실시간 합산되어
 * 역대 레전드들의 통산기록과 GOAT 순위를 자연스럽게 추격·역전한다.
 */
export const ALL_TIME_LEGENDS_DB: AllTimeLegendBaseline[] = [
  // ---- 은퇴 레전드 (34명) ----
  {
    id: 'legend-mj', name: 'Michael Jordan', pos: 'SG', primaryTeamAbbr: 'CHI', eraLabel: '1984~2003',
    isRetiredLegend: true, gp: 1072, seasons: 15, pts: 32292, reb: 6672, ast: 5633, stl: 2514, blk: 893, tpm: 581,
    rings: 6, fmvps: 6, mvps: 5, dpoys: 1, allNba1: 10, allNba23: 1, allStars: 14, peakOvr: 99,
  },
  {
    id: 'legend-kareem', name: 'Kareem Abdul-Jabbar', pos: 'C', primaryTeamAbbr: 'LAL', eraLabel: '1969~1989',
    isRetiredLegend: true, gp: 1560, seasons: 20, pts: 38387, reb: 17440, ast: 5660, stl: 1160, blk: 3189, tpm: 1,
    rings: 6, fmvps: 2, mvps: 6, dpoys: 0, allNba1: 10, allNba23: 5, allStars: 19, peakOvr: 99,
  },
  {
    id: 'legend-russell', name: 'Bill Russell', pos: 'C', primaryTeamAbbr: 'BOS', eraLabel: '1956~1969',
    isRetiredLegend: true, gp: 963, seasons: 13, pts: 14522, reb: 21620, ast: 4100, stl: 900, blk: 3100, tpm: 0,
    rings: 11, fmvps: 0, mvps: 5, dpoys: 0, allNba1: 3, allNba23: 8, allStars: 12, peakOvr: 98,
  },
  {
    id: 'legend-magic', name: 'Magic Johnson', pos: 'PG', primaryTeamAbbr: 'LAL', eraLabel: '1979~1996',
    isRetiredLegend: true, gp: 906, seasons: 13, pts: 17707, reb: 6559, ast: 10141, stl: 1724, blk: 374, tpm: 325,
    rings: 5, fmvps: 3, mvps: 3, dpoys: 0, allNba1: 9, allNba23: 1, allStars: 12, peakOvr: 98,
  },
  {
    id: 'legend-duncan', name: 'Tim Duncan', pos: 'PF', primaryTeamAbbr: 'SAS', eraLabel: '1997~2016',
    isRetiredLegend: true, gp: 1392, seasons: 19, pts: 26496, reb: 15091, ast: 4225, stl: 1025, blk: 3020, tpm: 30,
    rings: 5, fmvps: 3, mvps: 2, dpoys: 0, allNba1: 10, allNba23: 5, allStars: 15, peakOvr: 98,
  },
  {
    id: 'legend-bird', name: 'Larry Bird', pos: 'SF', primaryTeamAbbr: 'BOS', eraLabel: '1979~1992',
    isRetiredLegend: true, gp: 897, seasons: 13, pts: 21791, reb: 8974, ast: 5695, stl: 1556, blk: 755, tpm: 649,
    rings: 3, fmvps: 2, mvps: 3, dpoys: 0, allNba1: 9, allNba23: 1, allStars: 12, peakOvr: 98,
  },
  {
    id: 'legend-wilt', name: 'Wilt Chamberlain', pos: 'C', primaryTeamAbbr: 'GSW', eraLabel: '1959~1973',
    isRetiredLegend: true, gp: 1045, seasons: 14, pts: 31419, reb: 23924, ast: 4643, stl: 950, blk: 3000, tpm: 0,
    rings: 2, fmvps: 1, mvps: 4, dpoys: 0, allNba1: 7, allNba23: 3, allStars: 13, peakOvr: 99,
  },
  {
    id: 'legend-shaq', name: 'Shaquille O\'Neal', pos: 'C', primaryTeamAbbr: 'LAL', eraLabel: '1992~2011',
    isRetiredLegend: true, gp: 1207, seasons: 19, pts: 28596, reb: 13099, ast: 3026, stl: 739, blk: 2732, tpm: 1,
    rings: 4, fmvps: 3, mvps: 1, dpoys: 0, allNba1: 8, allNba23: 6, allStars: 15, peakOvr: 98,
  },
  {
    id: 'legend-kobe', name: 'Kobe Bryant', pos: 'SG', primaryTeamAbbr: 'LAL', eraLabel: '1996~2016',
    isRetiredLegend: true, gp: 1346, seasons: 20, pts: 33643, reb: 7047, ast: 6306, stl: 1944, blk: 640, tpm: 1827,
    rings: 5, fmvps: 2, mvps: 1, dpoys: 0, allNba1: 11, allNba23: 4, allStars: 18, peakOvr: 98,
  },
  {
    id: 'legend-hakeem', name: 'Hakeem Olajuwon', pos: 'C', primaryTeamAbbr: 'HOU', eraLabel: '1984~2002',
    isRetiredLegend: true, gp: 1238, seasons: 18, pts: 26946, reb: 13748, ast: 3058, stl: 2162, blk: 3830, tpm: 25,
    rings: 2, fmvps: 2, mvps: 1, dpoys: 2, allNba1: 6, allNba23: 6, allStars: 12, peakOvr: 97,
  },
  {
    id: 'legend-oscar', name: 'Oscar Robertson', pos: 'PG', primaryTeamAbbr: 'SAC', eraLabel: '1960~1974',
    isRetiredLegend: true, gp: 1040, seasons: 14, pts: 26710, reb: 7804, ast: 9887, stl: 1400, blk: 300, tpm: 0,
    rings: 1, fmvps: 0, mvps: 1, dpoys: 0, allNba1: 9, allNba23: 2, allStars: 12, peakOvr: 96,
  },
  {
    id: 'legend-west', name: 'Jerry West', pos: 'SG', primaryTeamAbbr: 'LAL', eraLabel: '1960~1974',
    isRetiredLegend: true, gp: 932, seasons: 14, pts: 25192, reb: 5366, ast: 6238, stl: 1500, blk: 350, tpm: 0,
    rings: 1, fmvps: 1, mvps: 0, dpoys: 0, allNba1: 10, allNba23: 2, allStars: 14, peakOvr: 96,
  },
  {
    id: 'legend-kmalone', name: 'Karl Malone', pos: 'PF', primaryTeamAbbr: 'UTA', eraLabel: '1985~2004',
    isRetiredLegend: true, gp: 1476, seasons: 19, pts: 36928, reb: 14968, ast: 5248, stl: 2085, blk: 1145, tpm: 85,
    rings: 0, fmvps: 0, mvps: 2, dpoys: 0, allNba1: 11, allNba23: 3, allStars: 14, peakOvr: 96,
  },
  {
    id: 'legend-moses', name: 'Moses Malone', pos: 'C', primaryTeamAbbr: 'PHI', eraLabel: '1976~1995',
    isRetiredLegend: true, gp: 1329, seasons: 19, pts: 27409, reb: 16212, ast: 1796, stl: 1089, blk: 1733, tpm: 8,
    rings: 1, fmvps: 1, mvps: 3, dpoys: 0, allNba1: 4, allNba23: 4, allStars: 12, peakOvr: 96,
  },
  {
    id: 'legend-dirk', name: 'Dirk Nowitzki', pos: 'PF', primaryTeamAbbr: 'DAL', eraLabel: '1998~2019',
    isRetiredLegend: true, gp: 1522, seasons: 21, pts: 31560, reb: 11489, ast: 3651, stl: 1210, blk: 1281, tpm: 1982,
    rings: 1, fmvps: 1, mvps: 1, dpoys: 0, allNba1: 4, allNba23: 8, allStars: 14, peakOvr: 96,
  },
  {
    id: 'legend-kg', name: 'Kevin Garnett', pos: 'PF', primaryTeamAbbr: 'MIN', eraLabel: '1995~2016',
    isRetiredLegend: true, gp: 1462, seasons: 21, pts: 26071, reb: 14662, ast: 5445, stl: 1859, blk: 2037, tpm: 174,
    rings: 1, fmvps: 0, mvps: 1, dpoys: 1, allNba1: 4, allNba23: 5, allStars: 15, peakOvr: 96,
  },
  {
    id: 'legend-drj', name: 'Julius Erving', pos: 'SF', primaryTeamAbbr: 'PHI', eraLabel: '1976~1987',
    isRetiredLegend: true, gp: 836, seasons: 11, pts: 18364, reb: 5601, ast: 3224, stl: 1508, blk: 1293, tpm: 46,
    rings: 1, fmvps: 0, mvps: 1, dpoys: 0, allNba1: 5, allNba23: 2, allStars: 11, peakOvr: 96,
  },
  {
    id: 'legend-wade', name: 'Dwyane Wade', pos: 'SG', primaryTeamAbbr: 'MIA', eraLabel: '2003~2019',
    isRetiredLegend: true, gp: 1054, seasons: 16, pts: 23165, reb: 4933, ast: 5701, stl: 1620, blk: 885, tpm: 549,
    rings: 3, fmvps: 1, mvps: 0, dpoys: 0, allNba1: 2, allNba23: 6, allStars: 13, peakOvr: 96,
  },
  {
    id: 'legend-drob', name: 'David Robinson', pos: 'C', primaryTeamAbbr: 'SAS', eraLabel: '1989~2003',
    isRetiredLegend: true, gp: 987, seasons: 14, pts: 20790, reb: 10497, ast: 2441, stl: 1388, blk: 2954, tpm: 25,
    rings: 2, fmvps: 0, mvps: 1, dpoys: 1, allNba1: 4, allNba23: 6, allStars: 10, peakOvr: 96,
  },
  {
    id: 'legend-barkley', name: 'Charles Barkley', pos: 'PF', primaryTeamAbbr: 'PHX', eraLabel: '1984~2000',
    isRetiredLegend: true, gp: 1073, seasons: 16, pts: 23757, reb: 12546, ast: 4215, stl: 1648, blk: 888, tpm: 538,
    rings: 0, fmvps: 0, mvps: 1, dpoys: 0, allNba1: 5, allNba23: 6, allStars: 11, peakOvr: 96,
  },
  {
    id: 'legend-stockton', name: 'John Stockton', pos: 'PG', primaryTeamAbbr: 'UTA', eraLabel: '1984~2003',
    isRetiredLegend: true, gp: 1504, seasons: 19, pts: 19711, reb: 4051, ast: 15806, stl: 3265, blk: 315, tpm: 845,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 2, allNba23: 9, allStars: 10, peakOvr: 94,
  },
  {
    id: 'legend-pippen', name: 'Scottie Pippen', pos: 'SF', primaryTeamAbbr: 'CHI', eraLabel: '1987~2004',
    isRetiredLegend: true, gp: 1178, seasons: 17, pts: 18940, reb: 7494, ast: 6135, stl: 2307, blk: 947, tpm: 978,
    rings: 6, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 3, allNba23: 4, allStars: 7, peakOvr: 94,
  },
  {
    id: 'legend-isiah', name: 'Isiah Thomas', pos: 'PG', primaryTeamAbbr: 'DET', eraLabel: '1981~1994',
    isRetiredLegend: true, gp: 979, seasons: 13, pts: 18822, reb: 3478, ast: 9061, stl: 1861, blk: 249, tpm: 398,
    rings: 2, fmvps: 1, mvps: 0, dpoys: 0, allNba1: 3, allNba23: 2, allStars: 12, peakOvr: 95,
  },
  {
    id: 'legend-havlicek', name: 'John Havlicek', pos: 'SF', primaryTeamAbbr: 'BOS', eraLabel: '1962~1978',
    isRetiredLegend: true, gp: 1270, seasons: 16, pts: 26395, reb: 8007, ast: 6114, stl: 1200, blk: 300, tpm: 0,
    rings: 8, fmvps: 1, mvps: 0, dpoys: 0, allNba1: 4, allNba23: 7, allStars: 13, peakOvr: 94,
  },
  {
    id: 'legend-ai', name: 'Allen Iverson', pos: 'SG', primaryTeamAbbr: 'PHI', eraLabel: '1996~2010',
    isRetiredLegend: true, gp: 914, seasons: 14, pts: 24368, reb: 3394, ast: 5624, stl: 1983, blk: 164, tpm: 1059,
    rings: 0, fmvps: 0, mvps: 1, dpoys: 0, allNba1: 3, allNba23: 4, allStars: 11, peakOvr: 95,
  },
  {
    id: 'legend-nash', name: 'Steve Nash', pos: 'PG', primaryTeamAbbr: 'PHX', eraLabel: '1996~2014',
    isRetiredLegend: true, gp: 1217, seasons: 18, pts: 17387, reb: 3642, ast: 10335, stl: 899, blk: 102, tpm: 1685,
    rings: 0, fmvps: 0, mvps: 2, dpoys: 0, allNba1: 3, allNba23: 4, allStars: 8, peakOvr: 94,
  },
  {
    id: 'legend-kidd', name: 'Jason Kidd', pos: 'PG', primaryTeamAbbr: 'BKN', eraLabel: '1994~2013',
    isRetiredLegend: true, gp: 1391, seasons: 19, pts: 17529, reb: 8725, ast: 12091, stl: 2684, blk: 450, tpm: 1988,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 5, allNba23: 1, allStars: 10, peakOvr: 94,
  },
  {
    id: 'legend-cp3', name: 'Chris Paul', pos: 'PG', primaryTeamAbbr: 'LAC', eraLabel: '2005~2026',
    isRetiredLegend: true, gp: 1365, seasons: 21, pts: 23060, reb: 6012, ast: 12540, stl: 2728, blk: 190, tpm: 1870,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 4, allNba23: 7, allStars: 12, peakOvr: 95,
  },
  {
    id: 'legend-westbrook', name: 'Russell Westbrook', pos: 'PG', primaryTeamAbbr: 'OKC', eraLabel: '2008~2026',
    isRetiredLegend: true, gp: 1245, seasons: 18, pts: 26280, reb: 8740, ast: 10025, stl: 1975, blk: 390, tpm: 1360,
    rings: 0, fmvps: 0, mvps: 1, dpoys: 0, allNba1: 2, allNba23: 7, allStars: 9, peakOvr: 95,
  },
  {
    id: 'legend-melo', name: 'Carmelo Anthony', pos: 'SF', primaryTeamAbbr: 'NYK', eraLabel: '2003~2022',
    isRetiredLegend: true, gp: 1260, seasons: 19, pts: 28289, reb: 7808, ast: 3422, stl: 1223, blk: 644, tpm: 1731,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 6, allStars: 10, peakOvr: 94,
  },
  {
    id: 'legend-hayes', name: 'Elvin Hayes', pos: 'PF', primaryTeamAbbr: 'WAS', eraLabel: '1968~1984',
    isRetiredLegend: true, gp: 1303, seasons: 16, pts: 27313, reb: 16279, ast: 2398, stl: 864, blk: 1771, tpm: 5,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 3, allNba23: 3, allStars: 12, peakOvr: 94,
  },
  {
    id: 'legend-parish', name: 'Robert Parish', pos: 'C', primaryTeamAbbr: 'BOS', eraLabel: '1976~1997',
    isRetiredLegend: true, gp: 1611, seasons: 21, pts: 23334, reb: 14715, ast: 2180, stl: 1219, blk: 2361, tpm: 0,
    rings: 4, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 2, allStars: 9, peakOvr: 91,
  },
  {
    id: 'legend-dwight', name: 'Dwight Howard', pos: 'C', primaryTeamAbbr: 'ORL', eraLabel: '2004~2022',
    isRetiredLegend: true, gp: 1242, seasons: 18, pts: 19485, reb: 14627, ast: 1673, stl: 1081, blk: 2228, tpm: 22,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 3, allNba1: 5, allNba23: 3, allStars: 8, peakOvr: 95,
  },
  {
    id: 'legend-mutombo', name: 'Dikembe Mutombo', pos: 'C', primaryTeamAbbr: 'DEN', eraLabel: '1991~2009',
    isRetiredLegend: true, gp: 1196, seasons: 18, pts: 11729, reb: 12359, ast: 1240, stl: 494, blk: 3289, tpm: 0,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 4, allNba1: 0, allNba23: 3, allStars: 8, peakOvr: 92,
  },
  {
    id: 'legend-eaton', name: 'Mark Eaton', pos: 'C', primaryTeamAbbr: 'UTA', eraLabel: '1982~1993',
    isRetiredLegend: true, gp: 875, seasons: 11, pts: 5216, reb: 6939, ast: 840, stl: 368, blk: 3064, tpm: 0,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 2, allNba1: 0, allNba23: 0, allStars: 1, peakOvr: 88,
  },
  {
    id: 'legend-ewing', name: 'Patrick Ewing', pos: 'C', primaryTeamAbbr: 'NYK', eraLabel: '1985~2002',
    isRetiredLegend: true, gp: 1183, seasons: 17, pts: 24815, reb: 11607, ast: 2215, stl: 1136, blk: 2894, tpm: 19,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 1, allNba23: 6, allStars: 11, peakOvr: 94,
  },
  {
    id: 'legend-rayallen', name: 'Ray Allen', pos: 'SG', primaryTeamAbbr: 'BOS', eraLabel: '1996~2014',
    isRetiredLegend: true, gp: 1300, seasons: 18, pts: 24505, reb: 5272, ast: 4361, stl: 1451, blk: 244, tpm: 2973,
    rings: 2, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 2, allStars: 10, peakOvr: 92,
  },
  {
    id: 'legend-reggie', name: 'Reggie Miller', pos: 'SG', primaryTeamAbbr: 'IND', eraLabel: '1987~2005',
    isRetiredLegend: true, gp: 1389, seasons: 18, pts: 25279, reb: 4182, ast: 4141, stl: 1505, blk: 299, tpm: 2560,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 3, allStars: 5, peakOvr: 92,
  },
  {
    id: 'legend-payton', name: 'Gary Payton', pos: 'PG', primaryTeamAbbr: 'SEA', eraLabel: '1990~2007',
    isRetiredLegend: true, gp: 1335, seasons: 17, pts: 21813, reb: 5269, ast: 8966, stl: 2445, blk: 285, tpm: 1132,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 1, allNba1: 2, allNba23: 7, allStars: 9, peakOvr: 94,
  },
  {
    id: 'legend-wilkins', name: 'Dominique Wilkins', pos: 'SF', primaryTeamAbbr: 'ATL', eraLabel: '1982~1999',
    isRetiredLegend: true, gp: 1074, seasons: 15, pts: 26668, reb: 7169, ast: 2677, stl: 1378, blk: 642, tpm: 711,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 1, allNba23: 6, allStars: 9, peakOvr: 94,
  },
  {
    id: 'legend-pierce', name: 'Paul Pierce', pos: 'SF', primaryTeamAbbr: 'BOS', eraLabel: '1998~2017',
    isRetiredLegend: true, gp: 1343, seasons: 19, pts: 26397, reb: 7527, ast: 4708, stl: 1752, blk: 745, tpm: 2143,
    rings: 1, fmvps: 1, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 4, allStars: 10, peakOvr: 93,
  },
  {
    id: 'legend-markjackson', name: 'Mark Jackson', pos: 'PG', primaryTeamAbbr: 'IND', eraLabel: '1987~2004',
    isRetiredLegend: true, gp: 1296, seasons: 17, pts: 12489, reb: 4963, ast: 10334, stl: 1608, blk: 117, tpm: 734,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 0, allStars: 1, peakOvr: 87,
  },

  // ---- 2026-27 개막 시점 현역 슈퍼스타 실제 통산 베이스라인 (24명) ----
  {
    id: 'active-lebron', name: 'LeBron James', pos: 'SF', primaryTeamAbbr: 'PHI', eraLabel: '2003~현재',
    isRetiredLegend: false, gp: 1598, seasons: 23, pts: 42510, reb: 11920, ast: 11910, stl: 2395, blk: 1168, tpm: 2610,
    rings: 4, fmvps: 4, mvps: 4, dpoys: 0, allNba1: 13, allNba23: 8, allStars: 22, peakOvr: 99,
  },
  {
    id: 'active-curry', name: 'Stephen Curry', pos: 'PG', primaryTeamAbbr: 'GSW', eraLabel: '2009~현재',
    isRetiredLegend: false, gp: 1068, seasons: 17, pts: 26310, reb: 5015, ast: 6780, stl: 1585, blk: 268, tpm: 4185,
    rings: 4, fmvps: 1, mvps: 2, dpoys: 0, allNba1: 4, allNba23: 7, allStars: 12, peakOvr: 98,
  },
  {
    id: 'active-kd', name: 'Kevin Durant', pos: 'PF', primaryTeamAbbr: 'HOU', eraLabel: '2007~현재',
    isRetiredLegend: false, gp: 1148, seasons: 18, pts: 31325, reb: 7940, ast: 5015, stl: 1220, blk: 1310, tpm: 2245,
    rings: 2, fmvps: 2, mvps: 1, dpoys: 0, allNba1: 6, allNba23: 6, allStars: 16, peakOvr: 97,
  },
  {
    id: 'active-jokic', name: 'Nikola Jokic', pos: 'C', primaryTeamAbbr: 'DEN', eraLabel: '2015~현재',
    isRetiredLegend: false, gp: 796, seasons: 11, pts: 17680, reb: 8820, ast: 5940, stl: 1020, blk: 585, tpm: 880,
    rings: 1, fmvps: 1, mvps: 3, dpoys: 0, allNba1: 6, allNba23: 2, allStars: 8, peakOvr: 98,
  },
  {
    id: 'active-giannis', name: 'Giannis Antetokounmpo', pos: 'PF', primaryTeamAbbr: 'MIA', eraLabel: '2013~현재',
    isRetiredLegend: false, gp: 902, seasons: 13, pts: 21780, reb: 9020, ast: 4540, stl: 1025, blk: 1125, tpm: 560,
    rings: 1, fmvps: 1, mvps: 2, dpoys: 1, allNba1: 8, allNba23: 2, allStars: 10, peakOvr: 98,
  },
  {
    id: 'active-harden', name: 'James Harden', pos: 'SG', primaryTeamAbbr: 'CLE', eraLabel: '2009~현재',
    isRetiredLegend: false, gp: 1195, seasons: 17, pts: 28190, reb: 6760, ast: 8690, stl: 1805, blk: 655, tpm: 3240,
    rings: 0, fmvps: 0, mvps: 1, dpoys: 0, allNba1: 6, allNba23: 2, allStars: 11, peakOvr: 96,
  },
  {
    id: 'active-kawhi', name: 'Kawhi Leonard', pos: 'SF', primaryTeamAbbr: 'TOR', eraLabel: '2011~현재',
    isRetiredLegend: false, gp: 775, seasons: 14, pts: 15680, reb: 4920, ast: 2390, stl: 1340, blk: 490, tpm: 1295,
    rings: 2, fmvps: 2, mvps: 0, dpoys: 2, allNba1: 3, allNba23: 3, allStars: 6, peakOvr: 96,
  },
  {
    id: 'active-ad', name: 'Anthony Davis', pos: 'PF', primaryTeamAbbr: 'WAS', eraLabel: '2012~현재',
    isRetiredLegend: false, gp: 835, seasons: 14, pts: 20280, reb: 9060, ast: 2180, stl: 1105, blk: 1945, tpm: 370,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 4, allNba23: 1, allStars: 10, peakOvr: 96,
  },
  {
    id: 'active-luka', name: 'Luka Doncic', pos: 'PG', primaryTeamAbbr: 'LAL', eraLabel: '2018~현재',
    isRetiredLegend: false, gp: 522, seasons: 8, pts: 15020, reb: 4540, ast: 4320, stl: 665, blk: 245, tpm: 1580,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 6, allNba23: 0, allStars: 6, peakOvr: 97,
  },
  {
    id: 'active-sga', name: 'Shai Gilgeous-Alexander', pos: 'PG', primaryTeamAbbr: 'OKC', eraLabel: '2018~현재',
    isRetiredLegend: false, gp: 526, seasons: 8, pts: 13180, reb: 2560, ast: 2790, stl: 790, blk: 445, tpm: 685,
    rings: 1, fmvps: 1, mvps: 1, dpoys: 0, allNba1: 4, allNba23: 0, allStars: 4, peakOvr: 97,
  },
  {
    id: 'active-tatum', name: 'Jayson Tatum', pos: 'SF', primaryTeamAbbr: 'BOS', eraLabel: '2017~현재',
    isRetiredLegend: false, gp: 642, seasons: 9, pts: 15380, reb: 4780, ast: 2560, stl: 710, blk: 435, tpm: 1715,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 5, allNba23: 1, allStars: 7, peakOvr: 95,
  },
  {
    id: 'active-embiid', name: 'Joel Embiid', pos: 'C', primaryTeamAbbr: 'PHI', eraLabel: '2016~현재',
    isRetiredLegend: false, gp: 495, seasons: 10, pts: 13680, reb: 5420, ast: 1840, stl: 445, blk: 815, tpm: 590,
    rings: 0, fmvps: 0, mvps: 1, dpoys: 0, allNba1: 1, allNba23: 4, allStars: 7, peakOvr: 96,
  },
  {
    id: 'active-lillard', name: 'Damian Lillard', pos: 'PG', primaryTeamAbbr: 'POR', eraLabel: '2012~현재',
    isRetiredLegend: false, gp: 955, seasons: 14, pts: 23980, reb: 4120, ast: 6490, stl: 925, blk: 295, tpm: 2912,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 1, allNba23: 6, allStars: 9, peakOvr: 94,
  },
  {
    id: 'active-klay', name: 'Klay Thompson', pos: 'SG', primaryTeamAbbr: 'MIA', eraLabel: '2011~현재',
    isRetiredLegend: false, gp: 915, seasons: 13, pts: 17420, reb: 3250, ast: 2120, stl: 790, blk: 495, tpm: 2775,
    rings: 4, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 2, allStars: 5, peakOvr: 92,
  },
  {
    id: 'active-derozan', name: 'DeMar DeRozan', pos: 'SF', primaryTeamAbbr: 'DEN', eraLabel: '2009~현재',
    isRetiredLegend: false, gp: 1235, seasons: 17, pts: 25960, reb: 5490, ast: 5040, stl: 1245, blk: 410, tpm: 695,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 3, allStars: 6, peakOvr: 90,
  },
  {
    id: 'active-pg13', name: 'Paul George', pos: 'SF', primaryTeamAbbr: 'BOS', eraLabel: '2010~현재',
    isRetiredLegend: false, gp: 960, seasons: 16, pts: 19620, reb: 6040, ast: 3620, stl: 1620, blk: 430, tpm: 2425,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 1, allNba23: 5, allStars: 9, peakOvr: 93,
  },
  {
    id: 'active-kyrie', name: 'Kyrie Irving', pos: 'PG', primaryTeamAbbr: 'DAL', eraLabel: '2011~현재',
    isRetiredLegend: false, gp: 825, seasons: 15, pts: 19450, reb: 3340, ast: 4680, stl: 1095, blk: 350, tpm: 1945,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 3, allStars: 9, peakOvr: 93,
  },
  {
    id: 'active-butler', name: 'Jimmy Butler', pos: 'SF', primaryTeamAbbr: 'GSW', eraLabel: '2011~현재',
    isRetiredLegend: false, gp: 912, seasons: 15, pts: 16780, reb: 4860, ast: 3980, stl: 1475, blk: 410, tpm: 725,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 5, allStars: 6, peakOvr: 93,
  },
  {
    id: 'active-draymond', name: 'Draymond Green', pos: 'PF', primaryTeamAbbr: 'GSW', eraLabel: '2012~현재',
    isRetiredLegend: false, gp: 925, seasons: 14, pts: 8080, reb: 6420, ast: 5210, stl: 1265, blk: 945, tpm: 720,
    rings: 4, fmvps: 0, mvps: 0, dpoys: 1, allNba1: 0, allNba23: 2, allStars: 4, peakOvr: 89,
  },
  {
    id: 'active-gobert', name: 'Rudy Gobert', pos: 'C', primaryTeamAbbr: 'MIN', eraLabel: '2013~현재',
    isRetiredLegend: false, gp: 890, seasons: 13, pts: 11260, reb: 10420, ast: 1210, stl: 620, blk: 1865, tpm: 0,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 4, allNba1: 0, allNba23: 4, allStars: 3, peakOvr: 89,
  },
  {
    id: 'active-blopez', name: 'Brook Lopez', pos: 'C', primaryTeamAbbr: 'LAC', eraLabel: '2008~현재',
    isRetiredLegend: false, gp: 1145, seasons: 18, pts: 18120, reb: 7020, ast: 1650, stl: 660, blk: 2145, tpm: 1135,
    rings: 1, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 0, allNba23: 0, allStars: 1, peakOvr: 87,
  },
  {
    id: 'active-booker', name: 'Devin Booker', pos: 'SG', primaryTeamAbbr: 'PHX', eraLabel: '2015~현재',
    isRetiredLegend: false, gp: 726, seasons: 11, pts: 17750, reb: 2940, ast: 3780, stl: 620, blk: 225, tpm: 1525,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 1, allNba23: 1, allStars: 4, peakOvr: 93,
  },
  {
    id: 'active-ant', name: 'Anthony Edwards', pos: 'SG', primaryTeamAbbr: 'MIN', eraLabel: '2020~현재',
    isRetiredLegend: false, gp: 448, seasons: 6, pts: 10940, reb: 2420, ast: 1920, stl: 605, blk: 265, tpm: 1245,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 0, allNba1: 1, allNba23: 2, allStars: 4, peakOvr: 95,
  },
  {
    id: 'active-wemby', name: 'Victor Wembanyama', pos: 'C', primaryTeamAbbr: 'SAS', eraLabel: '2023~현재',
    isRetiredLegend: false, gp: 205, seasons: 3, pts: 4860, reb: 2240, ast: 790, stl: 255, blk: 785, tpm: 495,
    rings: 0, fmvps: 0, mvps: 0, dpoys: 1, allNba1: 1, allNba23: 1, allStars: 2, peakOvr: 96,
  },
];

/**
 * 2026-27 시즌 개막 기준 NBA 역대 전설(은퇴 34명) + 현역 슈퍼스타(24명) 공식 플레이오프 통산 베이스라인
 * (정규시즌 통산기록과 완전 분리 집계 · 플레이인 토너먼트 제외 · Finals 40+점 경기 포함)
 */
export const ALL_TIME_PLAYOFF_BASELINES: Record<string, PlayoffLegendBaseline> = {
  // ---- 은퇴 레전드 (34명) ----
  'Michael Jordan': { poGp: 179, poPts: 5987, poReb: 1152, poAst: 1022, poStl: 376, poBlk: 158, poTpm: 148, po40PtGames: 38, finals40PtGames: 6 },
  'Kareem Abdul-Jabbar': { poGp: 237, poPts: 5762, poReb: 2481, poAst: 767, poStl: 189, poBlk: 476, poTpm: 0, po40PtGames: 15, finals40PtGames: 3 },
  'Bill Russell': { poGp: 165, poPts: 2673, poReb: 4104, poAst: 770, poStl: 160, poBlk: 520, poTpm: 0, po40PtGames: 0, finals40PtGames: 0 },
  'Magic Johnson': { poGp: 190, poPts: 3701, poReb: 1465, poAst: 2346, poStl: 358, poBlk: 64, poTpm: 51, po40PtGames: 4, finals40PtGames: 2 },
  'Tim Duncan': { poGp: 251, poPts: 5172, poReb: 2859, poAst: 764, poStl: 168, poBlk: 568, poTpm: 5, po40PtGames: 4, finals40PtGames: 0 },
  'Larry Bird': { poGp: 164, poPts: 3897, poReb: 1683, poAst: 1062, poStl: 296, poBlk: 145, poTpm: 80, po40PtGames: 6, finals40PtGames: 0 },
  'Wilt Chamberlain': { poGp: 160, poPts: 3607, poReb: 3913, poAst: 673, poStl: 130, poBlk: 430, poTpm: 0, po40PtGames: 13, finals40PtGames: 2 },
  'Shaquille O\'Neal': { poGp: 216, poPts: 5250, poReb: 2508, poAst: 582, poStl: 117, poBlk: 459, poTpm: 0, po40PtGames: 12, finals40PtGames: 5 },
  'Kobe Bryant': { poGp: 220, poPts: 5640, poReb: 1119, poAst: 1040, poStl: 310, poBlk: 144, poTpm: 292, po40PtGames: 13, finals40PtGames: 2 },
  'Hakeem Olajuwon': { poGp: 145, poPts: 3755, poReb: 1621, poAst: 458, poStl: 245, poBlk: 472, poTpm: 4, po40PtGames: 11, finals40PtGames: 1 },
  'Oscar Robertson': { poGp: 86, poPts: 1910, poReb: 578, poAst: 769, poStl: 110, poBlk: 22, poTpm: 0, po40PtGames: 4, finals40PtGames: 0 },
  'Jerry West': { poGp: 153, poPts: 4457, poReb: 855, poAst: 970, poStl: 225, poBlk: 55, poTpm: 0, po40PtGames: 20, finals40PtGames: 10 },
  'Karl Malone': { poGp: 193, poPts: 4761, poReb: 2062, poAst: 610, poStl: 258, poBlk: 135, poTpm: 6, po40PtGames: 9, finals40PtGames: 0 },
  'Moses Malone': { poGp: 94, poPts: 2077, poReb: 1295, poAst: 136, poStl: 79, poBlk: 148, poTpm: 0, po40PtGames: 2, finals40PtGames: 0 },
  'Dirk Nowitzki': { poGp: 145, poPts: 3663, poReb: 1446, poAst: 360, poStl: 149, poBlk: 122, poTpm: 149, po40PtGames: 7, finals40PtGames: 0 },
  'Kevin Garnett': { poGp: 143, poPts: 2601, poReb: 1534, poAst: 471, poStl: 178, poBlk: 186, poTpm: 15, po40PtGames: 0, finals40PtGames: 0 },
  'Julius Erving': { poGp: 141, poPts: 3088, poReb: 994, poAst: 594, poStl: 235, poBlk: 239, poTpm: 12, po40PtGames: 3, finals40PtGames: 1 },
  'Dwyane Wade': { poGp: 177, poPts: 3954, poReb: 924, poAst: 870, poStl: 273, poBlk: 175, poTpm: 103, po40PtGames: 7, finals40PtGames: 2 },
  'David Robinson': { poGp: 123, poPts: 2221, poReb: 1301, poAst: 282, poStl: 152, poBlk: 312, poTpm: 1, po40PtGames: 1, finals40PtGames: 0 },
  'Charles Barkley': { poGp: 123, poPts: 2833, poReb: 1582, poAst: 482, poStl: 193, poBlk: 108, poTpm: 58, po40PtGames: 8, finals40PtGames: 2 },
  'John Stockton': { poGp: 182, poPts: 2436, poReb: 605, poAst: 1839, poStl: 338, poBlk: 49, poTpm: 102, po40PtGames: 0, finals40PtGames: 0 },
  'Scottie Pippen': { poGp: 208, poPts: 3642, poReb: 1583, poAst: 1048, poStl: 395, poBlk: 185, poTpm: 200, po40PtGames: 0, finals40PtGames: 0 },
  'Isiah Thomas': { poGp: 111, poPts: 2261, poReb: 524, poAst: 987, poStl: 234, poBlk: 40, poTpm: 67, po40PtGames: 1, finals40PtGames: 1 },
  'John Havlicek': { poGp: 172, poPts: 3776, poReb: 1186, poAst: 825, poStl: 145, poBlk: 35, poTpm: 0, po40PtGames: 4, finals40PtGames: 1 },
  'Allen Iverson': { poGp: 71, poPts: 2111, poReb: 268, poAst: 424, poStl: 146, poBlk: 16, poTpm: 94, po40PtGames: 10, finals40PtGames: 1 },
  'Steve Nash': { poGp: 120, poPts: 2072, poReb: 416, poAst: 1061, poStl: 73, poBlk: 12, poTpm: 178, po40PtGames: 1, finals40PtGames: 0 },
  'Jason Kidd': { poGp: 158, poPts: 2043, poReb: 1054, poAst: 1263, poStl: 302, poBlk: 52, poTpm: 236, po40PtGames: 0, finals40PtGames: 0 },
  'Chris Paul': { poGp: 149, poPts: 2981, poReb: 733, poAst: 1233, poStl: 287, poBlk: 22, poTpm: 244, po40PtGames: 2, finals40PtGames: 0 },
  'Russell Westbrook': { poGp: 132, poPts: 3045, poReb: 912, poAst: 908, poStl: 218, poBlk: 42, poTpm: 168, po40PtGames: 6, finals40PtGames: 1 },
  'Carmelo Anthony': { poGp: 83, poPts: 1914, poReb: 557, poAst: 207, poStl: 97, poBlk: 31, poTpm: 97, po40PtGames: 4, finals40PtGames: 0 },
  'Elvin Hayes': { poGp: 96, poPts: 2194, poReb: 1244, poAst: 186, poStl: 97, poBlk: 222, poTpm: 0, po40PtGames: 3, finals40PtGames: 0 },
  'Robert Parish': { poGp: 184, poPts: 2820, poReb: 1765, poAst: 234, poStl: 144, poBlk: 309, poTpm: 0, po40PtGames: 0, finals40PtGames: 0 },
  'Dwight Howard': { poGp: 125, poPts: 1912, poReb: 1473, poAst: 153, poStl: 97, poBlk: 248, poTpm: 1, po40PtGames: 2, finals40PtGames: 0 },
  'Dikembe Mutombo': { poGp: 101, poPts: 924, poReb: 958, poAst: 80, poStl: 43, poBlk: 251, poTpm: 0, po40PtGames: 0, finals40PtGames: 0 },
  'Mark Eaton': { poGp: 74, poPts: 429, poReb: 590, poAst: 63, poStl: 30, poBlk: 210, poTpm: 0, po40PtGames: 0, finals40PtGames: 0 },
  'Patrick Ewing': { poGp: 139, poPts: 2813, poReb: 1435, poAst: 274, poStl: 126, poBlk: 303, poTpm: 4, po40PtGames: 2, finals40PtGames: 0 },
  'Ray Allen': { poGp: 171, poPts: 2749, poReb: 653, poAst: 451, poStl: 168, poBlk: 46, poTpm: 385, po40PtGames: 3, finals40PtGames: 0 },
  'Reggie Miller': { poGp: 144, poPts: 2972, poReb: 418, poAst: 361, poStl: 147, poBlk: 30, poTpm: 320, po40PtGames: 3, finals40PtGames: 0 },
  'Gary Payton': { poGp: 154, poPts: 2158, poReb: 566, poAst: 811, poStl: 216, poBlk: 34, poTpm: 134, po40PtGames: 0, finals40PtGames: 0 },
  'Dominique Wilkins': { poGp: 56, poPts: 1421, poReb: 365, poAst: 145, poStl: 74, poBlk: 32, poTpm: 28, po40PtGames: 3, finals40PtGames: 0 },
  'Paul Pierce': { poGp: 170, poPts: 3180, poReb: 986, poAst: 580, poStl: 201, poBlk: 95, poTpm: 276, po40PtGames: 4, finals40PtGames: 0 },
  'Mark Jackson': { poGp: 131, poPts: 1184, poReb: 472, poAst: 905, poStl: 136, poBlk: 12, poTpm: 95, po40PtGames: 0, finals40PtGames: 0 },

  // ---- 2026-27 개막 시점 현역 슈퍼스타 실제 플레이오프 통산 베이스라인 (24명) ----
  'LeBron James': { poGp: 292, poPts: 8162, poReb: 2583, poAst: 2067, poStl: 483, poBlk: 275, poTpm: 470, po40PtGames: 29, finals40PtGames: 8 },
  'Stephen Curry': { poGp: 154, poPts: 4148, poReb: 812, poAst: 942, poStl: 236, poBlk: 52, poTpm: 632, po40PtGames: 8, finals40PtGames: 2 },
  'Kevin Durant': { poGp: 170, poPts: 4985, poReb: 1328, poAst: 716, poStl: 173, poBlk: 204, poTpm: 366, po40PtGames: 14, finals40PtGames: 2 },
  'Nikola Jokic': { poGp: 94, poPts: 2595, poReb: 1164, poAst: 728, poStl: 116, poBlk: 88, poTpm: 158, po40PtGames: 8, finals40PtGames: 1 },
  'Giannis Antetokounmpo': { poGp: 88, poPts: 2345, poReb: 1068, poAst: 465, poStl: 92, poBlk: 118, poTpm: 64, po40PtGames: 8, finals40PtGames: 3 },
  'James Harden': { poGp: 173, poPts: 3895, poReb: 958, poAst: 1118, poStl: 278, poBlk: 104, poTpm: 438, po40PtGames: 11, finals40PtGames: 0 },
  'Kawhi Leonard': { poGp: 146, poPts: 3140, poReb: 1138, poAst: 422, poStl: 258, poBlk: 102, poTpm: 258, po40PtGames: 9, finals40PtGames: 0 },
  'Anthony Davis': { poGp: 66, poPts: 1720, poReb: 785, poAst: 184, poStl: 86, poBlk: 148, poTpm: 34, po40PtGames: 4, finals40PtGames: 0 },
  'Luka Doncic': { poGp: 58, poPts: 1795, poReb: 545, poAst: 468, poStl: 96, poBlk: 28, poTpm: 196, po40PtGames: 9, finals40PtGames: 0 },
  'Shai Gilgeous-Alexander': { poGp: 46, poPts: 1320, poReb: 268, poAst: 274, poStl: 78, poBlk: 46, poTpm: 68, po40PtGames: 4, finals40PtGames: 1 },
  'Jayson Tatum': { poGp: 122, poPts: 2980, poReb: 1020, poAst: 585, poStl: 142, poBlk: 108, poTpm: 306, po40PtGames: 6, finals40PtGames: 0 },
  'Joel Embiid': { poGp: 64, poPts: 1595, poReb: 695, poAst: 204, poStl: 56, poBlk: 106, poTpm: 72, po40PtGames: 3, finals40PtGames: 0 },
  'Damian Lillard': { poGp: 68, poPts: 1785, poReb: 305, poAst: 416, poStl: 78, poBlk: 22, poTpm: 214, po40PtGames: 4, finals40PtGames: 0 },
  'Klay Thompson': { poGp: 158, poPts: 3032, poReb: 632, poAst: 345, poStl: 142, poBlk: 79, poTpm: 501, po40PtGames: 2, finals40PtGames: 0 },
  'DeMar DeRozan': { poGp: 63, poPts: 1375, poReb: 295, poAst: 235, poStl: 68, poBlk: 18, poTpm: 28, po40PtGames: 1, finals40PtGames: 0 },
  'Paul George': { poGp: 114, poPts: 2425, poReb: 855, poAst: 465, poStl: 178, poBlk: 58, poTpm: 282, po40PtGames: 3, finals40PtGames: 0 },
  'Kyrie Irving': { poGp: 96, poPts: 2210, poReb: 360, poAst: 468, poStl: 126, poBlk: 52, poTpm: 226, po40PtGames: 3, finals40PtGames: 1 },
  'Jimmy Butler': { poGp: 128, poPts: 2745, poReb: 792, poAst: 585, poStl: 214, poBlk: 72, poTpm: 118, po40PtGames: 8, finals40PtGames: 2 },
  'Draymond Green': { poGp: 164, poPts: 1875, poReb: 1442, poAst: 1012, poStl: 256, poBlk: 224, poTpm: 164, po40PtGames: 0, finals40PtGames: 0 },
  'Rudy Gobert': { poGp: 74, poPts: 965, poReb: 795, poAst: 86, poStl: 52, poBlk: 142, poTpm: 0, po40PtGames: 0, finals40PtGames: 0 },
  'Brook Lopez': { poGp: 88, poPts: 1020, poReb: 465, poAst: 105, poStl: 52, poBlk: 138, poTpm: 112, po40PtGames: 0, finals40PtGames: 0 },
  'Devin Booker': { poGp: 47, poPts: 1315, poReb: 224, poAst: 248, poStl: 58, poBlk: 22, poTpm: 104, po40PtGames: 8, finals40PtGames: 2 },
  'Anthony Edwards': { poGp: 42, poPts: 1165, poReb: 268, poAst: 224, poStl: 64, poBlk: 34, poTpm: 132, po40PtGames: 5, finals40PtGames: 0 },
  'Victor Wembanyama': { poGp: 12, poPts: 318, poReb: 146, poAst: 52, poStl: 18, poBlk: 54, poTpm: 28, po40PtGames: 1, finals40PtGames: 0 },
};

const ZERO_PO_BASELINE: PlayoffLegendBaseline = {
  poGp: 0,
  poPts: 0,
  poReb: 0,
  poAst: 0,
  poStl: 0,
  poBlk: 0,
  poTpm: 0,
  po40PtGames: 0,
  finals40PtGames: 0,
};

export function computeGoatScore(input: {
  rings: number;
  fmvps: number;
  mvps: number;
  dpoys: number;
  allNba1: number;
  allNba23: number;
  allStars: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tpm: number;
  peakOvr: number;
}): GoatScoreBreakdown {
  const ringsScore = Number((input.rings * 15 + input.fmvps * 17).toFixed(1));
  const awardsScore = Number(
    (
      input.mvps * 16 +
      input.dpoys * 8 +
      input.allNba1 * 5.2 +
      input.allNba23 * 2.2 +
      input.allStars * 1.6
    ).toFixed(1)
  );
  const statsScore = Number(
    (
      (input.pts / 1000) * 1.3 +
      (input.reb / 1000) * 0.7 +
      (input.ast / 1000) * 1.2 +
      (input.stl / 500) * 0.8 +
      (input.blk / 500) * 0.7 +
      (input.tpm / 500) * 0.65
    ).toFixed(1)
  );
  const peakScore = Number((Math.max(0, input.peakOvr - 80) * 1.4).toFixed(1));
  const total = Number((ringsScore + awardsScore + statsScore + peakScore).toFixed(1));
  return { total, ringsScore, awardsScore, statsScore, peakScore };
}

function getStatFieldValue(
  item: {
    pts: number;
    reb: number;
    ast: number;
    stl: number;
    blk: number;
    tpm: number;
    rings: number;
    mvps: number;
    fmvps: number;
  },
  cat: CareerRecordCategory
): number {
  return item[cat];
}

function getPlayoffStatFieldValue(item: PlayoffLegendBaseline, cat: PlayoffRecordCategory): number {
  switch (cat) {
    case 'po_pts': return item.poPts;
    case 'po_reb': return item.poReb;
    case 'po_ast': return item.poAst;
    case 'po_tpm': return item.poTpm;
    case 'po_stl': return item.poStl;
    case 'po_blk': return item.poBlk;
    case 'po_40pt': return item.po40PtGames;
    case 'finals_40pt': return item.finals40PtGames;
  }
}

interface MergedCandidate extends PlayoffLegendBaseline {
  id: string;
  name: string;
  pos: string;
  teamAbbr: string;
  eraLabel: string;
  isActive: boolean;
  isRetiredLegend: boolean;
  isUserTeam: boolean;
  isSaveGenerated: boolean;
  gp: number;
  seasons: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tpm: number;
  rings: number;
  fmvps: number;
  mvps: number;
  dpoys: number;
  allNba1: number;
  allNba23: number;
  allStars: number;
  peakOvr: number;
  baselinePts: number;
  baselineReb: number;
  baselineAst: number;
  baselineStl: number;
  baselineBlk: number;
  baselineTpm: number;
  baselineRings: number;
  baselineMvps: number;
  baselineFmvps: number;
  baselineGoatScore: number;
  baselinePo: PlayoffLegendBaseline;
}

const BASELINE_RANK_CACHE = (() => {
  const withScore = ALL_TIME_LEGENDS_DB.map((b) => ({
    name: b.name,
    goat: computeGoatScore(b).total,
    b,
  }));
  const goatOrder = [...withScore].sort((a, b) => b.goat - a.goat);
  const goatRanks = new Map<string, number>();
  goatOrder.forEach((x, idx) => goatRanks.set(x.name, idx + 1));

  const statRanks = {} as Record<CareerRecordCategory, Map<string, number>>;
  const categories: CareerRecordCategory[] = ['pts', 'reb', 'ast', 'tpm', 'stl', 'blk', 'rings', 'mvps', 'fmvps'];
  for (const cat of categories) {
    const ordered = [...ALL_TIME_LEGENDS_DB].sort(
      (a, b) => getStatFieldValue(b, cat) - getStatFieldValue(a, cat)
    );
    const map = new Map<string, number>();
    ordered.forEach((x, idx) => map.set(x.name, idx + 1));
    statRanks[cat] = map;
  }

  const playoffRanks = {} as Record<PlayoffRecordCategory, Map<string, number>>;
  for (const cat of PLAYOFF_RECORD_CATEGORIES) {
    const ordered = [...ALL_TIME_LEGENDS_DB]
      .filter((x) => getPlayoffStatFieldValue(ALL_TIME_PLAYOFF_BASELINES[x.name] ?? ZERO_PO_BASELINE, cat) > 0)
      .sort((a, b) => {
        const poA = ALL_TIME_PLAYOFF_BASELINES[a.name] ?? ZERO_PO_BASELINE;
        const poB = ALL_TIME_PLAYOFF_BASELINES[b.name] ?? ZERO_PO_BASELINE;
        const diff = getPlayoffStatFieldValue(poB, cat) - getPlayoffStatFieldValue(poA, cat);
        if (diff !== 0) return diff;
        return poB.poPts - poA.poPts;
      });
    const map = new Map<string, number>();
    ordered.forEach((x, idx) => map.set(x.name, idx + 1));
    playoffRanks[cat] = map;
  }

  return { goatRanks, statRanks, playoffRanks };
})();

/**
 * Merges real-world NBA All-Time Legends + Active 2026-27 baselines + accumulated virtual seasons (`careerStats`)
 * + current live season (`playerStats` + `currentAwards`) + separate official Playoff stats (`playoffStats`)
 * into unified GOAT Top 30, 9-category Regular Season Leaderboards, and 8-category Playoff Leaderboards.
 */
export function buildAllTimeCareerLeaderboardSnapshot(params: {
  teams: Team[];
  userTeamId: string | null;
  careerStats: Record<string, PlayerCareerStats>;
  playerStats: Record<string, PlayerSeasonStats>;
  playoffStats?: Record<string, PlayerPlayoffStats> | null;
  currentAwards?: SeasonAwards | null;
  seasonStartYear?: number;
}): AllTimeLeaderboardSnapshot {
  const { teams, userTeamId, careerStats, playerStats, playoffStats, currentAwards } = params;
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  // Active players lookup by normalized name
  const activeByName = new Map<string, { player: Team['players'][number]; team: Team }>();
  for (const t of teams) {
    for (const p of t.players) {
      activeByName.set(p.name.toLowerCase(), { player: p, team: t });
    }
  }

  // Career stats lookup by normalized name (aggregate virtual seasons already archived)
  const careerByName = new Map<string, PlayerCareerStats>();
  for (const cs of Object.values(careerStats)) {
    careerByName.set(cs.name.toLowerCase(), cs);
  }

  // Current live regular season stats lookup by normalized name
  const liveByName = new Map<string, PlayerSeasonStats>();
  for (const ps of Object.values(playerStats)) {
    liveByName.set(ps.name.toLowerCase(), ps);
  }

  // Current live playoff stats lookup by normalized name
  const livePoByName = new Map<string, PlayerPlayoffStats>();
  if (playoffStats) {
    for (const po of Object.values(playoffStats)) {
      livePoByName.set(po.name.toLowerCase(), po);
    }
  }

  // Check if currentAwards were finalized (not yet rolled into careerStats until playoffs complete)
  const awardBonusByName = new Map<
    string,
    { mvps: number; dpoys: number; allNba1: number; allNba23: number }
  >();
  if (currentAwards) {
    const bump = (name: string | undefined, key: 'mvps' | 'dpoys' | 'allNba1' | 'allNba23') => {
      if (!name) return;
      const k = name.toLowerCase();
      const cur = awardBonusByName.get(k) ?? { mvps: 0, dpoys: 0, allNba1: 0, allNba23: 0 };
      cur[key] += 1;
      awardBonusByName.set(k, cur);
    };
    bump(currentAwards.mvp?.name, 'mvps');
    bump(currentAwards.dpoy?.name, 'dpoys');
    for (const a of currentAwards.allNbaFirst ?? []) bump(a.name, 'allNba1');
    for (const a of currentAwards.allNbaSecond ?? []) bump(a.name, 'allNba23');
    for (const a of currentAwards.allNbaThird ?? []) bump(a.name, 'allNba23');
  }

  const merged: MergedCandidate[] = [];
  const seenNames = new Set<string>();

  // 1) All baseline legends & active 2026-27 stars
  for (const base of ALL_TIME_LEGENDS_DB) {
    const key = base.name.toLowerCase();
    seenNames.add(key);

    const activeHit = activeByName.get(key);
    const cs = careerByName.get(key);
    const live = liveByName.get(key);
    const livePo = livePoByName.get(key);
    const basePo = ALL_TIME_PLAYOFF_BASELINES[base.name] ?? ZERO_PO_BASELINE;

    const virtPts = (cs?.pts ?? 0) + (live?.pts ?? 0);
    const virtReb = (cs?.reb ?? 0) + (live?.reb ?? 0);
    const virtAst = (cs?.ast ?? 0) + (live?.ast ?? 0);
    const virtStl = (cs?.stl ?? 0) + (live?.stl ?? 0);
    const virtBlk = (cs?.blk ?? 0) + (live?.blk ?? 0);
    const virtTpm = (cs?.tpm ?? 0) + (live?.tpm ?? 0);
    const virtGp = (cs?.gp ?? 0) + (live?.gp ?? 0);
    const virtSeasons = (cs?.seasons ?? 0) + (live && live.gp > 0 ? 1 : 0);

    const virtPoGp = (cs?.poGp ?? 0) + (livePo?.gp ?? 0);
    const virtPoPts = (cs?.poPts ?? 0) + (livePo?.pts ?? 0);
    const virtPoReb = (cs?.poReb ?? 0) + (livePo?.reb ?? 0);
    const virtPoAst = (cs?.poAst ?? 0) + (livePo?.ast ?? 0);
    const virtPoStl = (cs?.poStl ?? 0) + (livePo?.stl ?? 0);
    const virtPoBlk = (cs?.poBlk ?? 0) + (livePo?.blk ?? 0);
    const virtPoTpm = (cs?.poTpm ?? 0) + (livePo?.tpm ?? 0);
    const virtPo40 = (cs?.po40PtGames ?? 0) + (livePo?.games40Plus ?? 0);
    const virtFinals40 = (cs?.finals40PtGames ?? 0) + (livePo?.finals40Plus ?? 0);

    const ab = live && live.gp > 0 ? awardBonusByName.get(key) : undefined;
    const rings = base.rings + (cs?.championships ?? 0);
    const fmvps = base.fmvps + (cs?.finalsMvps ?? 0);
    const mvps = base.mvps + (cs?.mvps ?? 0) + (ab?.mvps ?? 0);
    const dpoys = base.dpoys + (cs?.dpoys ?? 0) + (ab?.dpoys ?? 0);
    const allNba1 = base.allNba1 + (cs?.allNbaFirst ?? 0) + (ab?.allNba1 ?? 0);
    const allNba23 = base.allNba23 + (cs?.allNbaSecond ?? 0) + (cs?.allNbaThird ?? 0) + (ab?.allNba23 ?? 0);
    const allStars = base.allStars + (cs?.allStarSelections ?? 0);
    const peakOvr = Math.max(base.peakOvr, activeHit?.player.ovr ?? base.peakOvr);

    const teamAbbr =
      activeHit?.team.abbr ??
      (cs?.lastTeamId ? teamMap.get(cs.lastTeamId)?.abbr : undefined) ??
      base.primaryTeamAbbr;
    const isActive = !base.isRetiredLegend && (Boolean(activeHit) || !cs?.retiredSeason);
    const isUserTeam = Boolean(activeHit && userTeamId && activeHit.team.id === userTeamId);

    merged.push({
      id: activeHit?.player.id ?? cs?.playerId ?? base.id,
      name: base.name,
      pos: activeHit?.player.pos ?? base.pos,
      teamAbbr,
      eraLabel: cs?.retiredSeason ? `${base.eraLabel.split('~')[0]}~${cs.retiredSeason}` : base.eraLabel,
      isActive,
      isRetiredLegend: base.isRetiredLegend,
      isUserTeam,
      isSaveGenerated: false,
      gp: base.gp + virtGp,
      seasons: base.seasons + virtSeasons,
      pts: base.pts + virtPts,
      reb: base.reb + virtReb,
      ast: base.ast + virtAst,
      stl: base.stl + virtStl,
      blk: base.blk + virtBlk,
      tpm: base.tpm + virtTpm,
      rings,
      fmvps,
      mvps,
      dpoys,
      allNba1,
      allNba23,
      allStars,
      peakOvr,
      baselinePts: base.pts,
      baselineReb: base.reb,
      baselineAst: base.ast,
      baselineStl: base.stl,
      baselineBlk: base.blk,
      baselineTpm: base.tpm,
      baselineRings: base.rings,
      baselineMvps: base.mvps,
      baselineFmvps: base.fmvps,
      baselineGoatScore: computeGoatScore(base).total,
      poGp: basePo.poGp + virtPoGp,
      poPts: basePo.poPts + virtPoPts,
      poReb: basePo.poReb + virtPoReb,
      poAst: basePo.poAst + virtPoAst,
      poStl: basePo.poStl + virtPoStl,
      poBlk: basePo.poBlk + virtPoBlk,
      poTpm: basePo.poTpm + virtPoTpm,
      po40PtGames: basePo.po40PtGames + virtPo40,
      finals40PtGames: basePo.finals40PtGames + virtFinals40,
      baselinePo: basePo,
    });
  }

  // 2) Add rising active players & save-generated draftees who accumulate significant regular or playoff totals
  const extraNames = new Set<string>();
  for (const cs of Object.values(careerStats)) {
    const k = cs.name.toLowerCase();
    if (!seenNames.has(k)) extraNames.add(k);
  }
  for (const ps of Object.values(playerStats)) {
    const k = ps.name.toLowerCase();
    if (!seenNames.has(k) && ps.pts >= 400) extraNames.add(k);
  }
  if (playoffStats) {
    for (const po of Object.values(playoffStats)) {
      const k = po.name.toLowerCase();
      if (!seenNames.has(k) && (po.pts >= 100 || po.games40Plus > 0 || po.finals40Plus > 0)) {
        extraNames.add(k);
      }
    }
  }

  for (const key of extraNames) {
    const cs = careerByName.get(key);
    const live = liveByName.get(key);
    const livePo = livePoByName.get(key);
    const activeHit = activeByName.get(key);
    const pts = (cs?.pts ?? 0) + (live?.pts ?? 0);
    const reb = (cs?.reb ?? 0) + (live?.reb ?? 0);
    const ast = (cs?.ast ?? 0) + (live?.ast ?? 0);
    const stl = (cs?.stl ?? 0) + (live?.stl ?? 0);
    const blk = (cs?.blk ?? 0) + (live?.blk ?? 0);
    const tpm = (cs?.tpm ?? 0) + (live?.tpm ?? 0);
    const poGp = (cs?.poGp ?? 0) + (livePo?.gp ?? 0);
    const poPts = (cs?.poPts ?? 0) + (livePo?.pts ?? 0);
    const poReb = (cs?.poReb ?? 0) + (livePo?.reb ?? 0);
    const poAst = (cs?.poAst ?? 0) + (livePo?.ast ?? 0);
    const poStl = (cs?.poStl ?? 0) + (livePo?.stl ?? 0);
    const poBlk = (cs?.poBlk ?? 0) + (livePo?.blk ?? 0);
    const poTpm = (cs?.poTpm ?? 0) + (livePo?.tpm ?? 0);
    const po40PtGames = (cs?.po40PtGames ?? 0) + (livePo?.games40Plus ?? 0);
    const finals40PtGames = (cs?.finals40PtGames ?? 0) + (livePo?.finals40Plus ?? 0);
    const rings = cs?.championships ?? 0;
    const fmvps = cs?.finalsMvps ?? 0;
    const ab = live && live.gp > 0 ? awardBonusByName.get(key) : undefined;
    const mvps = (cs?.mvps ?? 0) + (ab?.mvps ?? 0);
    const dpoys = (cs?.dpoys ?? 0) + (ab?.dpoys ?? 0);
    const allNba1 = (cs?.allNbaFirst ?? 0) + (ab?.allNba1 ?? 0);
    const allNba23 = (cs?.allNbaSecond ?? 0) + (cs?.allNbaThird ?? 0) + (ab?.allNba23 ?? 0);
    const allStars = cs?.allStarSelections ?? 0;

    if (
      pts < 1200 &&
      rings === 0 &&
      mvps === 0 &&
      blk < 200 &&
      tpm < 250 &&
      poPts < 200 &&
      po40PtGames === 0 &&
      finals40PtGames === 0
    ) {
      continue;
    }

    const name = activeHit?.player.name ?? cs?.name ?? live?.name ?? livePo?.name ?? key;
    const teamAbbr =
      activeHit?.team.abbr ??
      (cs?.lastTeamId ? teamMap.get(cs.lastTeamId)?.abbr : undefined) ??
      (live?.teamId ? teamMap.get(live.teamId)?.abbr : undefined) ??
      (livePo?.teamId ? teamMap.get(livePo.teamId)?.abbr : undefined) ??
      'NBA';

    merged.push({
      id: activeHit?.player.id ?? cs?.playerId ?? live?.playerId ?? livePo?.playerId ?? `save-${key}`,
      name,
      pos: activeHit?.player.pos ?? cs?.pos ?? live?.pos ?? livePo?.pos ?? 'F',
      teamAbbr,
      eraLabel: cs?.retiredSeason ? `가상시대~${cs.retiredSeason}` : '2026~현재 (가상시대)',
      isActive: Boolean(activeHit) && !cs?.retiredSeason,
      isRetiredLegend: false,
      isUserTeam: Boolean(activeHit && userTeamId && activeHit.team.id === userTeamId),
      isSaveGenerated: true,
      gp: (cs?.gp ?? 0) + (live?.gp ?? 0),
      seasons: (cs?.seasons ?? 0) + (live && live.gp > 0 ? 1 : 0),
      pts,
      reb,
      ast,
      stl,
      blk,
      tpm,
      rings,
      fmvps,
      mvps,
      dpoys,
      allNba1,
      allNba23,
      allStars,
      peakOvr: activeHit?.player.ovr ?? 86,
      baselinePts: 0,
      baselineReb: 0,
      baselineAst: 0,
      baselineStl: 0,
      baselineBlk: 0,
      baselineTpm: 0,
      baselineRings: 0,
      baselineMvps: 0,
      baselineFmvps: 0,
      baselineGoatScore: 0,
      poGp,
      poPts,
      poReb,
      poAst,
      poStl,
      poBlk,
      poTpm,
      po40PtGames,
      finals40PtGames,
      baselinePo: ZERO_PO_BASELINE,
    });
  }

  // ---- Build GOAT Rankings Top 30 ----
  const goatScored = merged
    .map((m) => ({
      m,
      breakdown: computeGoatScore(m),
    }))
    .sort((a, b) => {
      if (b.breakdown.total !== a.breakdown.total) return b.breakdown.total - a.breakdown.total;
      if (b.m.rings !== a.m.rings) return b.m.rings - a.m.rings;
      return b.m.pts - a.m.pts;
    });

  const goatRankings: GoatRankingEntry[] = goatScored.slice(0, 30).map((item, idx) => {
    const rank = idx + 1;
    const baseRank = BASELINE_RANK_CACHE.goatRanks.get(item.m.name) ?? null;
    const rankDelta = baseRank !== null ? baseRank - rank : 0;
    const above = idx > 0 ? goatScored[idx - 1] : null;
    return {
      id: item.m.id,
      name: item.m.name,
      pos: item.m.pos,
      teamAbbr: item.m.teamAbbr,
      eraLabel: item.m.eraLabel,
      isActive: item.m.isActive,
      isRetiredLegend: item.m.isRetiredLegend,
      isUserTeam: item.m.isUserTeam,
      isSaveGenerated: item.m.isSaveGenerated,
      rank,
      baselineRank: baseRank,
      rankDelta,
      goatScore: item.breakdown.total,
      breakdown: item.breakdown,
      gp: item.m.gp,
      seasons: item.m.seasons,
      pts: item.m.pts,
      reb: item.m.reb,
      ast: item.m.ast,
      stl: item.m.stl,
      blk: item.m.blk,
      tpm: item.m.tpm,
      rings: item.m.rings,
      fmvps: item.m.fmvps,
      mvps: item.m.mvps,
      dpoys: item.m.dpoys,
      allNba1: item.m.allNba1,
      allNba23: item.m.allNba23,
      allStars: item.m.allStars,
      virtualEraPtsGain: Math.max(0, item.m.pts - item.m.baselinePts),
      virtualEraRingsGain: Math.max(0, item.m.rings - item.m.baselineRings),
      virtualEraMvpsGain: Math.max(0, item.m.mvps - item.m.baselineMvps),
      nextTargetName: above ? above.m.name : null,
      nextTargetGap: above ? Number(Math.max(0.1, above.breakdown.total - item.breakdown.total).toFixed(1)) : null,
    };
  });

  // ---- Build 9-Category Regular Season All-Time Career Stat Leaderboards (Top 20 each) ----
  const categories: CareerRecordCategory[] = ['pts', 'reb', 'ast', 'tpm', 'stl', 'blk', 'rings', 'mvps', 'fmvps'];
  const statLeaderboards = {} as Record<CareerRecordCategory, AllTimeStatLeaderEntry[]>;

  const getBaselineField = (m: MergedCandidate, cat: CareerRecordCategory): number => {
    switch (cat) {
      case 'pts': return m.baselinePts;
      case 'reb': return m.baselineReb;
      case 'ast': return m.baselineAst;
      case 'stl': return m.baselineStl;
      case 'blk': return m.baselineBlk;
      case 'tpm': return m.baselineTpm;
      case 'rings': return m.baselineRings;
      case 'mvps': return m.baselineMvps;
      case 'fmvps': return m.baselineFmvps;
    }
  };

  for (const cat of categories) {
    const ordered = [...merged]
      .filter((m) => getStatFieldValue(m, cat) > 0)
      .sort((a, b) => {
        const diff = getStatFieldValue(b, cat) - getStatFieldValue(a, cat);
        if (diff !== 0) return diff;
        return b.pts - a.pts;
      });

    statLeaderboards[cat] = ordered.slice(0, 20).map((m, idx) => {
      const rank = idx + 1;
      const baseRank = BASELINE_RANK_CACHE.statRanks[cat].get(m.name) ?? null;
      const rankDelta = baseRank !== null ? baseRank - rank : 0;
      const val = getStatFieldValue(m, cat);
      const baseVal = getBaselineField(m, cat);
      const above = idx > 0 ? ordered[idx - 1] : null;
      const aboveVal = above ? getStatFieldValue(above, cat) : null;
      return {
        id: m.id,
        name: m.name,
        pos: m.pos,
        teamAbbr: m.teamAbbr,
        eraLabel: m.eraLabel,
        isActive: m.isActive,
        isUserTeam: m.isUserTeam,
        rank,
        baselineRank: baseRank,
        rankDelta,
        value: val,
        baselineValue: baseVal,
        virtualEraGain: Math.max(0, val - baseVal),
        nextTargetName: above ? above.name : null,
        nextTargetGap: aboveVal !== null ? Math.max(1, aboveVal - val + 1) : null,
      };
    });
  }

  // ---- Build 8-Category Playoff All-Time Career Stat Leaderboards (Top 20 each, separated from Regular Season!) ----
  const playoffLeaderboards = {} as Record<PlayoffRecordCategory, AllTimeStatLeaderEntry[]>;
  for (const cat of PLAYOFF_RECORD_CATEGORIES) {
    const ordered = [...merged]
      .filter((m) => getPlayoffStatFieldValue(m, cat) > 0)
      .sort((a, b) => {
        const diff = getPlayoffStatFieldValue(b, cat) - getPlayoffStatFieldValue(a, cat);
        if (diff !== 0) return diff;
        return b.poPts - a.poPts;
      });

    playoffLeaderboards[cat] = ordered.slice(0, 20).map((m, idx) => {
      const rank = idx + 1;
      const baseRank = BASELINE_RANK_CACHE.playoffRanks[cat].get(m.name) ?? null;
      const rankDelta = baseRank !== null ? baseRank - rank : 0;
      const val = getPlayoffStatFieldValue(m, cat);
      const baseVal = getPlayoffStatFieldValue(m.baselinePo, cat);
      const above = idx > 0 ? ordered[idx - 1] : null;
      const aboveVal = above ? getPlayoffStatFieldValue(above, cat) : null;
      return {
        id: m.id,
        name: m.name,
        pos: m.pos,
        teamAbbr: m.teamAbbr,
        eraLabel: m.eraLabel,
        isActive: m.isActive,
        isUserTeam: m.isUserTeam,
        rank,
        baselineRank: baseRank,
        rankDelta,
        value: val,
        baselineValue: baseVal,
        virtualEraGain: Math.max(0, val - baseVal),
        nextTargetName: above ? above.name : null,
        nextTargetGap: aboveVal !== null ? Math.max(1, aboveVal - val + 1) : null,
      };
    });
  }

  // ---- Build Regular Season Imminent Milestones Watch ----
  const watchList: ImminentMilestoneWatch[] = [];
  const statWatchThresholds: Partial<Record<CareerRecordCategory, number>> = {
    pts: 1200,
    reb: 600,
    ast: 500,
    tpm: 160,
    stl: 140,
    blk: 140,
  };

  for (const g of goatRankings) {
    if (!g.isActive || g.rank <= 1 || g.rank > 18 || !g.nextTargetName || g.nextTargetGap === null) continue;
    if (g.nextTargetGap <= 28) {
      watchList.push({
        id: `watch-goat-${g.name}`,
        scope: 'regular',
        category: 'goat',
        categoryLabel: 'NBA GOAT 순위',
        unitLabel: '점',
        playerName: g.name,
        teamAbbr: g.teamAbbr,
        isUserTeam: g.isUserTeam,
        currentRank: g.rank,
        targetRank: g.rank - 1,
        targetName: g.nextTargetName,
        currentValue: g.goatScore,
        targetValue: Number((g.goatScore + g.nextTargetGap).toFixed(1)),
        remaining: g.nextTargetGap,
      });
    }
  }

  for (const cat of ['pts', 'ast', 'tpm', 'stl', 'blk', 'reb'] as CareerRecordCategory[]) {
    const threshold = statWatchThresholds[cat] ?? 500;
    const meta = CAREER_RECORD_META[cat];
    for (const row of statLeaderboards[cat]) {
      if (!row.isActive || row.rank <= 1 || row.rank > 16 || !row.nextTargetName || row.nextTargetGap === null) continue;
      if (row.nextTargetGap <= threshold) {
        watchList.push({
          id: `watch-${cat}-${row.name}`,
          scope: 'regular',
          category: cat,
          categoryLabel: meta.label,
          unitLabel: meta.unitLabel,
          playerName: row.name,
          teamAbbr: row.teamAbbr,
          isUserTeam: row.isUserTeam,
          currentRank: row.rank,
          targetRank: row.rank - 1,
          targetName: row.nextTargetName,
          currentValue: row.value,
          targetValue: row.value + row.nextTargetGap - 1,
          remaining: row.nextTargetGap,
        });
      }
    }
  }

  watchList.sort((a, b) => {
    const normA = a.category === 'goat' ? a.remaining * 35 : a.remaining / Math.max(1, statWatchThresholds[a.category as CareerRecordCategory] ?? 500);
    const normB = b.category === 'goat' ? b.remaining * 35 : b.remaining / Math.max(1, statWatchThresholds[b.category as CareerRecordCategory] ?? 500);
    return normA - normB;
  });

  // ---- Build Playoff Imminent Milestones Watch ----
  const poWatchList: ImminentMilestoneWatch[] = [];
  const poWatchThresholds: Record<PlayoffRecordCategory, number> = {
    po_pts: 360,
    po_reb: 160,
    po_ast: 140,
    po_tpm: 45,
    finals_40pt: 3,
    po_40pt: 3,
    po_stl: 35,
    po_blk: 35,
  };

  for (const cat of PLAYOFF_RECORD_CATEGORIES) {
    const threshold = poWatchThresholds[cat];
    const meta = PLAYOFF_RECORD_META[cat];
    for (const row of playoffLeaderboards[cat]) {
      if (!row.isActive || row.rank <= 1 || row.rank > 16 || !row.nextTargetName || row.nextTargetGap === null) continue;
      if (row.nextTargetGap <= threshold) {
        poWatchList.push({
          id: `watch-po-${cat}-${row.name}`,
          scope: 'playoff',
          category: cat,
          categoryLabel: meta.label,
          unitLabel: meta.unitLabel,
          playerName: row.name,
          teamAbbr: row.teamAbbr,
          isUserTeam: row.isUserTeam,
          currentRank: row.rank,
          targetRank: row.rank - 1,
          targetName: row.nextTargetName,
          currentValue: row.value,
          targetValue: row.value + row.nextTargetGap - 1,
          remaining: row.nextTargetGap,
        });
      }
    }
  }

  poWatchList.sort((a, b) => {
    const normA = a.remaining / Math.max(1, poWatchThresholds[a.category as PlayoffRecordCategory] ?? 100);
    const normB = b.remaining / Math.max(1, poWatchThresholds[b.category as PlayoffRecordCategory] ?? 100);
    return normA - normB;
  });

  return {
    goatRankings,
    statLeaderboards,
    imminentMilestones: watchList.slice(0, 8),
    playoffLeaderboards,
    playoffImminentMilestones: poWatchList.slice(0, 8),
  };
}

/**
 * Compares live accumulated standings against baseline rankings and already-recorded overtake keys,
 * detects every newly achieved GOAT & All-Time Career Stat overtake, and generates full Korean
 * NBA Breaking News articles, social posts, inbox milestone alerts, and activity logs!
 */
export function detectMilestoneOvertakesAndNews(params: {
  teams: Team[];
  userTeamId: string | null;
  careerStats: Record<string, PlayerCareerStats>;
  playerStats: Record<string, PlayerSeasonStats>;
  playoffStats?: Record<string, PlayerPlayoffStats> | null;
  seriesLabel?: string;
  currentAwards?: SeasonAwards | null;
  leagueRecords: LeagueRecordsState;
  season: string;
  date: string;
}): {
  leagueRecords: LeagueRecordsState;
  newOvertakes: MilestoneOvertakeEvent[];
  newsBundle: NewsGenerationBundle;
  logs: ActivityLog[];
} {
  const {
    teams,
    userTeamId,
    careerStats,
    playerStats,
    playoffStats,
    seriesLabel,
    currentAwards,
    leagueRecords,
    season,
    date,
  } = params;
  const snapshot = buildAllTimeCareerLeaderboardSnapshot({
    teams,
    userTeamId,
    careerStats,
    playerStats,
    playoffStats,
    currentAwards,
  });

  const recordedSet = new Set<string>(leagueRecords.recordedOvertakeKeys ?? []);
  const newOvertakes: MilestoneOvertakeEvent[] = [];
  const articles: NewsArticle[] = [];
  const socialPosts: InsiderSocialPost[] = [];
  const inboxMessages: InboxMessage[] = [];
  const logs: ActivityLog[] = [];

  const registerOvertake = (ev: Omit<MilestoneOvertakeEvent, 'id' | 'articleId'>, isUserTeam: boolean) => {
    if (recordedSet.has(ev.key)) return;
    recordedSet.add(ev.key);

    const articleId = `news-milestone-${ev.category}-${ev.overtakerName.replace(/\s+/g, '-').toLowerCase()}-r${ev.newRank}-${date}`;
    const fullEvent: MilestoneOvertakeEvent = {
      ...ev,
      id: `ov-${ev.category}-${Date.now()}-${newOvertakes.length}`,
      articleId,
    };
    newOvertakes.push(fullEvent);

    const isGoat = ev.category === 'goat';
    const isPlayoff = ev.scope === 'playoff';
    const isFinals40 = ev.category === 'finals_40pt';
    const isTop1 = ev.newRank === 1;
    const isTop10 = ev.newRank <= 10;
    const formattedNewVal = isGoat ? `${ev.newValue.toFixed(1)}점` : `${ev.newValue.toLocaleString()}${ev.unitLabel}`;
    const formattedOldVal = isGoat ? `${ev.overtakenValue.toFixed(1)}점` : `${ev.overtakenValue.toLocaleString()}${ev.unitLabel}`;

    const hasBatchim = (str: string): boolean => {
      const trimmed = str.replace(/[)\]'".,!?\s]+$/g, '');
      if (!trimmed) return false;
      const ch = trimmed.charCodeAt(trimmed.length - 1);
      if (ch >= 0xac00 && ch <= 0xd7a3) {
        return (ch - 0xac00) % 28 !== 0;
      }
      const lastChar = trimmed[trimmed.length - 1].toLowerCase();
      return ['l', 'm', 'n', 'r', 'k', 't', 'd', 'g', 'p', 'b', 'c', 'x'].includes(lastChar);
    };
    const eulReul = (word: string) => `${word}${hasBatchim(word) ? '을' : '를'}`;
    const iGa = (word: string) => `${word}${hasBatchim(word) ? '이' : '가'}`;

    const outlet = isPlayoff
      ? isFinals40 || isTop1
        ? 'ESPN · NBA 플레이오프 역사 특보'
        : 'The Athletic · 포스트시즌 마일스톤'
      : isGoat || isTop1
        ? 'ESPN · NBA 역사 특보'
        : 'The Athletic · NBA 마일스톤';
    const author = isGoat || isTop1 || isFinals40 ? 'Zach Lowe & Brian Windhorst' : 'Shams Charania (마일스톤 특보)';
    const stageTag = ev.seriesLabel ? ` [${ev.seriesLabel}]` : isPlayoff ? ' [플레이오프]' : '';

    const subheadline = isGoat
      ? `${ev.overtakerName}(${ev.overtakerTeamAbbr}), 가상시즌 활약 누적 끝에 ${ev.overtakenName} 제치고 역대 GOAT ${ev.newRank}위 도약!`
      : isPlayoff
        ? `${ev.overtakerName}(${ev.overtakerTeamAbbr})${stageTag}, ${ev.categoryLabel} 통산 ${formattedNewVal} 기록으로 ${ev.overtakenName}(${formattedOldVal}) 추월!`
        : `${ev.overtakerName}(${ev.overtakerTeamAbbr}), 통산 ${formattedNewVal} 달성으로 전설 ${ev.overtakenName}(${formattedOldVal}) 추월`;

    const body = isGoat
      ? `${date} (${season} 시즌) — NBA 역사의 판도가 다시 쓰였다.\n\n` +
        `${ev.overtakerTeamAbbr} 소속 ${ev.overtakerName} 선수가 가상시즌 누적 스탯과 수상·우승 업적을 바탕으로 통합 GOAT 지수 ${eulReul(formattedNewVal)} 기록하며, 전설 ${ev.overtakenName}(${formattedOldVal})을 넘어 NBA 역대 GOAT 순위 ${ev.newRank}위에 공식 등극했다.\n\n` +
        `${isTop1 ? '마침내 NBA 농구 역사상 최고의 선수(GOAT #1) 왕좌가 교체되는 순간이다. 전 세계 농구 팬들과 미디어가 이 역사적인 대관식을 집중 조명하고 있다.' : `이제 ${ev.overtakerName}의 시선은 역대 ${ev.newRank - 1}위 자리를 향하고 있으며, 향후 플레이오프와 커리어 누적에 따라 더 높은 왕좌를 노릴 전망이다.`}`
      : isPlayoff
        ? `${date} (${season} 포스트시즌${ev.seriesLabel ? ` · ${ev.seriesLabel}` : ''}) — 가장 압박감이 거센 봄 농구 무대에서 NBA 플레이오프 역사가 다시 쓰였다.\n\n` +
          `${ev.overtakerTeamAbbr}의 ${ev.overtakerName} 선수가 ${ev.categoryLabel} 부문에서 통산 ${eulReul(formattedNewVal)} 달성하며, 전설 ${ev.overtakenName}(${formattedOldVal})을 넘어 NBA 플레이오프 역대 ${ev.newRank}위에 공식 등극했다.\n\n` +
          `${isFinals40 ? 'NBA 파이널 무대에서 40득점 이상을 폭발시키는 것은 극소수 슈퍼스타에게만 허락된 전설적 업적이다.' : isTop1 ? '플레이오프 역대 단독 1위라는 불멸의 포스트시즌 금자탑을 세웠다.' : `남은 시리즈 경기 결과에 따라 역대 ${ev.newRank - 1}위 자리까지 이번 봄 안에 넘볼 기세다.`}`
        : `${date} (${season} 시즌) — 위대한 NBA 역대 통산기록 마일스톤이 새로 쓰였다.\n\n` +
          `${ev.overtakerTeamAbbr}의 ${ev.overtakerName} 선수가 ${ev.categoryLabel} 부문에서 통산 ${eulReul(formattedNewVal)} 돌파하며, 역대 전설 ${ev.overtakenName}(${formattedOldVal})을 넘어 NBA 역대 ${ev.newRank}위로 올라섰다.\n\n` +
          `가상시즌 매 경기 꾸준히 스탯을 쌓아 올린 결실이며, ${isTop1 ? 'NBA 역대 단독 1위라는 불멸의 금자탑을 세웠다.' : `이제 역대 ${ev.newRank - 1}위 추격을 향한 새로운 카운트다운이 시작되었다.`}`;

    const panelQuote1 = isGoat
      ? `"${iGa(ev.overtakerName)} 결국 ${ev.overtakenName}의 위상을 넘어 역대 GOAT ${ev.newRank}위까지 올라섰습니다. 이제 논쟁의 차원이 완전히 달라졌습니다!"`
      : isPlayoff
        ? `"정규시즌이 아니라 플레이오프입니다! ${iGa(ev.overtakerName)} 가장 큰 무대에서 ${ev.overtakenName}의 ${eulReul(formattedOldVal)} 넘어섰다는 건 진짜 슈퍼스타의 증명입니다!"`
        : `"${ev.overtakenName}의 ${formattedOldVal} 기록은 영원할 줄 알았는데, ${iGa(ev.overtakerName)} 결국 해냈습니다. 역사적인 밤입니다."`;

    const panelQuote2 = isPlayoff
      ? `포스트시즌 수비 강도가 극대화되는 7전 4선승제 환경에서 ${ev.overtakerName}의 ${ev.categoryLabel} 역대 ${ev.newRank}위 도약은 커리어 레거시를 한 단계 격상시키는 지표입니다.`
      : `가상시즌 누적 데이터와 효율성을 종합하면 ${ev.overtakerName}의 ${ev.newRank}위 등극은 철저히 실력으로 증명된 결과입니다.`;

    articles.push({
      id: articleId,
      date,
      season,
      category: 'breaking',
      importance: isGoat || isTop1 || isTop10 || isFinals40 ? 'headline' : 'major',
      outlet,
      author,
      headline: ev.headline,
      subheadline,
      body,
      teamIds: ev.overtakerTeamAbbr ? [ev.overtakerTeamAbbr] : [],
      playerIds: [ev.overtakerId],
      tags: [
        isPlayoff ? 'PO 마일스톤' : '마일스톤',
        isGoat ? 'GOAT 역전' : ev.categoryLabel,
        ev.overtakerTeamAbbr,
        ev.overtakerName,
      ],
      panelComments: [
        {
          panelistName: 'Stephen A. Smith',
          showName: 'First Take',
          stance: 'hot_take',
          quote: panelQuote1,
        },
        {
          panelistName: 'Zach Lowe',
          showName: 'The Lowe Post',
          stance: 'analytical',
          quote: panelQuote2,
        },
      ],
      fanReactions: [
        {
          id: `fan-ms-${articleId}-1`,
          handle: `@NBAHistory_KR`,
          teamAbbr: ev.overtakerTeamAbbr,
          sentiment: 'hype',
          text: isPlayoff
            ? `${ev.overtakerName} 플레이오프에서 ${ev.overtakenName} 추월!! 큰 경기 체질 미쳤다 🔥🏆`
            : `${ev.overtakerName} 드디어 ${ev.overtakenName} 추월!! 라이브로 역사 쓰이는 걸 보네 🔥👑`,
          likes: 1420 + (isTop1 || isFinals40 ? 4800 : isTop10 ? 1350 : 350),
        },
        {
          id: `fan-ms-${articleId}-2`,
          handle: `@HoopsDebate247`,
          sentiment: 'shocked',
          text: `${ev.categoryLabel} 역대 ${ev.newRank}위 실화냐... 다음 순위까지도 얼마 안 남았다!`,
          likes: 640 + (isGoat || isPlayoff ? 1800 : 200),
        },
      ],
      read: false,
    });

    socialPosts.push({
      id: `soc-ms-${articleId}`,
      date,
      authorName: 'NBA History',
      handle: '@NBAHistory',
      verified: true,
      tag: 'STATS',
      text: `${ev.headline} (${ev.overtakerName}: ${formattedNewVal} vs ${ev.overtakenName}: ${formattedOldVal}) ${isPlayoff ? '#NBA플레이오프 #PO마일스톤' : '#NBA마일스톤 #GOAT'}`,
      teamIds: ev.overtakerTeamAbbr ? [ev.overtakerTeamAbbr] : [],
      playerIds: [ev.overtakerId],
      likes: 8400 + (isTop1 || isFinals40 ? 26000 : isGoat ? 12000 : 3000),
      reposts: 2100 + (isTop1 || isFinals40 ? 8500 : isGoat ? 3500 : 750),
      replies: [
        {
          id: `rep-ms-${articleId}-1`,
          handle: '@NBAFansKR',
          teamAbbr: ev.overtakerTeamAbbr,
          sentiment: 'hype',
          text: `${ev.overtakerName} 결국 ${ev.overtakenName}을 넘었네!! 역사적인 순간 🔥👑`,
          likes: 640 + (isTop1 ? 2400 : isGoat || isPlayoff ? 1100 : 180),
        },
      ],
    });

    if (isUserTeam || isGoat || isTop1 || isTop10 || isFinals40) {
      inboxMessages.push({
        id: `inbox-ms-${articleId}`,
        date,
        category: 'media',
        senderName: outlet,
        senderRole: isPlayoff ? 'NBA 플레이오프 마일스톤 속보' : 'NBA 역사 마일스톤 속보',
        subject: ev.headline,
        body: `${subheadline}\n\n• 달성 부문: ${ev.categoryLabel} (역대 ${ev.newRank}위)\n• 신기록 수치: ${formattedNewVal}\n• 추월한 레전드: ${ev.overtakenName} (${formattedOldVal})\n\n어워드 & 명예의 전당 → [👑 GOAT & 역대 통산기록] 탭과 NBA 뉴스룸에서 상세 기사를 확인하세요.`,
        read: false,
        requiresAction: false,
        quickLinkTab: 'news',
        quickLinkLabel: '📰 속보 기사 읽기',
      });
    }

    logs.push({
      id: `log-ms-${articleId}`,
      date,
      type: 'system',
      message: ev.headline,
    });
  };

  // 1) Detect GOAT Top 25 Overtakes (regular/career scope)
  for (let i = 0; i < Math.min(25, snapshot.goatRankings.length); i += 1) {
    const entry = snapshot.goatRankings[i];
    if (entry.isRetiredLegend) continue;
    const hasVirtualProgress =
      entry.virtualEraPtsGain > 0 || entry.virtualEraRingsGain > 0 || entry.virtualEraMvpsGain > 0;
    if (!hasVirtualProgress) continue;

    const baseRank = entry.baselineRank;
    const improved = baseRank === null ? entry.rank <= 25 : entry.rank < baseRank;
    if (!improved) continue;

    const passed = snapshot.goatRankings[i + 1];
    if (!passed) continue;

    const headline =
      entry.rank === 1
        ? `👑 [역사적 GOAT #1 등극!] ${entry.name}(${entry.teamAbbr}), ${passed.name} 제치고 NBA 역대 최고 선수 1위 왕좌 차지!`
        : `👑 [NBA GOAT 순위 역전] ${entry.name}(${entry.teamAbbr}), ${passed.name} 제치고 역대 GOAT ${entry.rank}위 도약!`;

    registerOvertake(
      {
        key: `goat:${entry.name}:rank:${entry.rank}:over:${passed.name}`,
        date,
        season,
        scope: 'regular',
        category: 'goat',
        categoryLabel: 'NBA 역대 GOAT 순위',
        overtakerId: entry.id,
        overtakerName: entry.name,
        overtakerTeamAbbr: entry.teamAbbr,
        overtakenName: passed.name,
        newRank: entry.rank,
        previousRank: baseRank,
        newValue: entry.goatScore,
        overtakenValue: passed.goatScore,
        unitLabel: '점',
        headline,
      },
      entry.isUserTeam
    );
  }

  // 2) Detect 9-Category Regular Season All-Time Career Record Overtakes (Top 20)
  const statCats: CareerRecordCategory[] = ['pts', 'reb', 'ast', 'tpm', 'stl', 'blk', 'rings', 'mvps', 'fmvps'];
  for (const cat of statCats) {
    const list = snapshot.statLeaderboards[cat];
    const meta = CAREER_RECORD_META[cat];
    const maxRankTrack = cat === 'rings' || cat === 'mvps' || cat === 'fmvps' ? 12 : 20;

    for (let i = 0; i < Math.min(maxRankTrack, list.length); i += 1) {
      const entry = list[i];
      if (!entry.isActive && entry.virtualEraGain <= 0) continue;
      if (entry.virtualEraGain <= 0) continue;

      const baseRank = entry.baselineRank;
      const improved = baseRank === null ? entry.rank <= maxRankTrack : entry.rank < baseRank;
      if (!improved) continue;

      const passed = list[i + 1];
      if (!passed) continue;
      if (entry.value <= passed.value) continue;

      const headline =
        entry.rank === 1
          ? `🚨 [${meta.label} 역대 1위 등극!] ${entry.name}(${entry.teamAbbr}), ${passed.name}(${passed.value.toLocaleString()}${meta.unitLabel}) 제치고 NBA 신기록!`
          : `🚨 [역대 ${meta.shortLabel} 역전] ${entry.name}(${entry.teamAbbr}), ${passed.name}(${passed.value.toLocaleString()}${meta.unitLabel}) 제치고 역대 ${entry.rank}위 등극!`;

      registerOvertake(
        {
          key: `${cat}:${entry.name}:over:${passed.name}`,
          date,
          season,
          scope: 'regular',
          category: cat,
          categoryLabel: meta.label,
          overtakerId: entry.id,
          overtakerName: entry.name,
          overtakerTeamAbbr: entry.teamAbbr,
          overtakenName: passed.name,
          newRank: entry.rank,
          previousRank: baseRank,
          newValue: entry.value,
          overtakenValue: passed.value,
          unitLabel: meta.unitLabel,
          headline,
        },
        entry.isUserTeam
      );
    }
  }

  // 3) Phase 45: Detect 8-Category Official Playoff All-Time Record Overtakes & Finals 40+ Point Explosions!
  for (const cat of PLAYOFF_RECORD_CATEGORIES) {
    const list = snapshot.playoffLeaderboards[cat];
    const meta = PLAYOFF_RECORD_META[cat];
    const maxRankTrack = cat === 'finals_40pt' ? 14 : 20;

    for (let i = 0; i < Math.min(maxRankTrack, list.length); i += 1) {
      const entry = list[i];
      if (entry.virtualEraGain <= 0) continue;

      const baseRank = entry.baselineRank;
      const improved = baseRank === null ? entry.rank <= maxRankTrack : entry.rank < baseRank;
      const passed = list[i + 1];

      if (improved && passed && entry.value > passed.value) {
        const headline =
          entry.rank === 1
            ? `🔥 [${meta.label} 역대 1위!] ${entry.name}(${entry.teamAbbr}), ${passed.name}(${passed.value.toLocaleString()}${meta.unitLabel}) 제치고 PO 신기록!`
            : `🔥 [PO 역대 ${meta.shortLabel} 역전] ${entry.name}(${entry.teamAbbr}), ${passed.name}(${passed.value.toLocaleString()}${meta.unitLabel}) 제치고 PO 역대 ${entry.rank}위!`;

        registerOvertake(
          {
            key: `${cat}:${entry.name}:over:${passed.name}`,
            date,
            season,
            scope: 'playoff',
            seriesLabel,
            category: cat,
            categoryLabel: meta.label,
            overtakerId: entry.id,
            overtakerName: entry.name,
            overtakerTeamAbbr: entry.teamAbbr,
            overtakenName: passed.name,
            newRank: entry.rank,
            previousRank: baseRank,
            newValue: entry.value,
            overtakenValue: passed.value,
            unitLabel: meta.unitLabel,
            headline,
          },
          entry.isUserTeam
        );
      } else if (cat === 'finals_40pt' && entry.value > entry.baselineValue) {
        // Dedicated Finals 40+ point explosion breaking news even on ties or extending #1!
        const refTarget = passed ?? list[0];
        const headline = `👑 [파이널 40+점 역사적 폭발!] ${entry.name}(${entry.teamAbbr}), 통산 ${entry.value}번째 NBA 파이널 40득점 경기 달성 (역대 ${entry.rank}위)!`;
        registerOvertake(
          {
            key: `finals_40pt:${entry.name}:milestone:${entry.value}`,
            date,
            season,
            scope: 'playoff',
            seriesLabel: seriesLabel ?? 'NBA FINALS',
            category: 'finals_40pt',
            categoryLabel: meta.label,
            overtakerId: entry.id,
            overtakerName: entry.name,
            overtakerTeamAbbr: entry.teamAbbr,
            overtakenName: refTarget && refTarget.name !== entry.name ? refTarget.name : '역대 파이널 전설',
            newRank: entry.rank,
            previousRank: baseRank,
            newValue: entry.value,
            overtakenValue: refTarget && refTarget.name !== entry.name ? refTarget.value : Math.max(0, entry.value - 1),
            unitLabel: meta.unitLabel,
            headline,
          },
          entry.isUserTeam
        );
      }
    }
  }

  const nextRecords: LeagueRecordsState =
    newOvertakes.length > 0
      ? {
          ...leagueRecords,
          milestoneOvertakes: [...newOvertakes, ...(leagueRecords.milestoneOvertakes ?? [])].slice(0, 180),
          recordedOvertakeKeys: Array.from(recordedSet).slice(-800),
        }
      : leagueRecords;

  return {
    leagueRecords: nextRecords,
    newOvertakes,
    newsBundle: {
      articles,
      socialPosts,
      inboxMessages,
    },
    logs,
  };
}
