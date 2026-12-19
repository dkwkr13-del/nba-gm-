import rawLeagueData from './leagueData.json';
import type { LeagueDataFile } from '../types/game';

const BASE_LEAGUE_DATA = rawLeagueData as unknown as LeagueDataFile;

/**
 * 데이터 계층(Data Layer) 단일 접근 저장소.
 * 시뮬레이션 엔진은 JSON 파일에 직접 의존하지 않고, 스토어·서비스 계층이
 * 이 리포지토리를 통해 불변 기본 데이터를 조회하거나 복제본을 주입한다.
 */
export function getBaseLeagueData(): LeagueDataFile {
  return BASE_LEAGUE_DATA;
}

export function cloneBaseLeagueData(): LeagueDataFile {
  return structuredClone(BASE_LEAGUE_DATA);
}

export function getLeagueDataSummary(): {
  teamCount: number;
  rosteredPlayerCount: number;
  freeAgentCount: number;
  draftProspectCount: number;
  salaryCap: number;
} {
  return {
    teamCount: BASE_LEAGUE_DATA.teams.length,
    rosteredPlayerCount: BASE_LEAGUE_DATA.teams.reduce((sum, t) => sum + t.players.length, 0),
    freeAgentCount: BASE_LEAGUE_DATA.freeAgents.length,
    draftProspectCount: BASE_LEAGUE_DATA.draft2027.length,
    salaryCap: BASE_LEAGUE_DATA.cba.salaryCap,
  };
}
