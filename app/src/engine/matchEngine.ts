import type { GameResult, Team } from '../types/game';
import { createLiveMatchSession, liveMatchToGameResult, simLiveToEnd } from './liveMatchEngine';

// Quick simulation follows exactly the same possessions as unattended live play.
export function simulateMatch(
  gameId: string,
  date: string,
  homeTeam: Team,
  awayTeam: Team,
  isPreseason: boolean,
  isPlayoff = false,
  roundLabel?: string,
  matchOpts?: {
    homeB2B?: boolean;
    awayB2B?: boolean;
    eventType?: GameResult['eventType'];
    eventLabel?: string;
  }
): GameResult {
  const game = createLiveMatchSession({
    gameId, date, homeTeam, awayTeam, isPreseason, isPlayoff, roundLabel,
    mode: isPlayoff ? 'playoff' : 'schedule',
    countsForStandings: !isPreseason && !isPlayoff,
    userTeamId: homeTeam.id, ...matchOpts,
  });
  return liveMatchToGameResult(simLiveToEnd(game));
}
