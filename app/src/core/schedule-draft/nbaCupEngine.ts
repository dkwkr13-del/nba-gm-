import type {
  ActivityLog,
  GameResult,
  InboxMessage,
  NbaCupGroupStanding,
  NbaCupMatchup,
  NbaCupState,
  ScheduledGame,
  Team,
} from '../../types/game';
import { drawNbaCupGroups, getSeasonCalendarMeta } from './schedule';

export function createInitialNbaCupState(
  season: string,
  groups: Record<string, string[]>,
  seasonStartYear = 2026
): NbaCupState {
  const meta = getSeasonCalendarMeta(seasonStartYear);
  const knockout: NbaCupMatchup[] = [
    {
      id: 'cup-qf-e1',
      round: 'qf',
      conference: 'East',
      label: '동부 8강 1경기 (#1 vs #4)',
      date: meta.cupQfEastDate,
      homeTeamId: null,
      awayTeamId: null,
      homeSeed: 1,
      awaySeed: 4,
      winnerId: null,
    },
    {
      id: 'cup-qf-e2',
      round: 'qf',
      conference: 'East',
      label: '동부 8강 2경기 (#2 vs #3)',
      date: meta.cupQfEastDate,
      homeTeamId: null,
      awayTeamId: null,
      homeSeed: 2,
      awaySeed: 3,
      winnerId: null,
    },
    {
      id: 'cup-qf-w1',
      round: 'qf',
      conference: 'West',
      label: '서부 8강 1경기 (#1 vs #4)',
      date: meta.cupQfWestDate,
      homeTeamId: null,
      awayTeamId: null,
      homeSeed: 1,
      awaySeed: 4,
      winnerId: null,
    },
    {
      id: 'cup-qf-w2',
      round: 'qf',
      conference: 'West',
      label: '서부 8강 2경기 (#2 vs #3)',
      date: meta.cupQfWestDate,
      homeTeamId: null,
      awayTeamId: null,
      homeSeed: 2,
      awaySeed: 3,
      winnerId: null,
    },
    {
      id: 'cup-sf-e',
      round: 'sf',
      conference: 'East',
      label: '동부 4강 · 라스베이거스',
      date: meta.cupSfDate,
      homeTeamId: null,
      awayTeamId: null,
      winnerId: null,
    },
    {
      id: 'cup-sf-w',
      round: 'sf',
      conference: 'West',
      label: '서부 4강 · 라스베이거스',
      date: meta.cupSfDate,
      homeTeamId: null,
      awayTeamId: null,
      winnerId: null,
    },
    {
      id: 'cup-final',
      round: 'final',
      conference: 'Final',
      label: 'Emirates NBA 컵 결승 · 라스베이거스',
      date: meta.cupFinalDate,
      homeTeamId: null,
      awayTeamId: null,
      winnerId: null,
    },
  ];

  return {
    season,
    stage: 'group',
    groups: structuredClone(groups),
    knockout,
    championId: null,
    runnerUpId: null,
    cupMvp: null,
  };
}

export function reconstructNbaCupFromSchedule(
  season: string,
  teams: Team[],
  schedule: ScheduledGame[],
  seasonStartYear = 2026
): NbaCupState {
  const inferredGroups: Record<string, Set<string>> = {};
  for (const g of schedule) {
    if (g.eventType === 'nba_cup_group' && g.cupGroup) {
      if (!inferredGroups[g.cupGroup]) inferredGroups[g.cupGroup] = new Set();
      inferredGroups[g.cupGroup].add(g.homeTeamId);
      inferredGroups[g.cupGroup].add(g.awayTeamId);
    }
  }
  const groupKeys = Object.keys(inferredGroups);
  const groups: Record<string, string[]> =
    groupKeys.length === 6
      ? Object.fromEntries(groupKeys.sort().map((k) => [k, [...inferredGroups[k]]]))
      : drawNbaCupGroups(teams, seasonStartYear * 100 + 55);

  return createInitialNbaCupState(season, groups, seasonStartYear);
}

function compareCupStandings(a: NbaCupGroupStanding, b: NbaCupGroupStanding): number {
  const pctA = a.gamesPlayed > 0 ? a.wins / a.gamesPlayed : 0;
  const pctB = b.gamesPlayed > 0 ? b.wins / b.gamesPlayed : 0;
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (Math.abs(pctB - pctA) > 0.0001) return pctB - pctA;
  if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
  if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
  return a.teamId.localeCompare(b.teamId);
}

/**
 * Computes official Emirates NBA Cup group standings (Wins -> Point Differential -> Points Scored).
 */
export function computeCupGroupStandings(
  cup: NbaCupState,
  schedule: ScheduledGame[]
): Record<string, NbaCupGroupStanding[]> {
  const mapByTeam = new Map<string, NbaCupGroupStanding>();
  for (const members of Object.values(cup.groups)) {
    for (const id of members) {
      mapByTeam.set(id, {
        teamId: id,
        wins: 0,
        losses: 0,
        pointDiff: 0,
        pointsFor: 0,
        gamesPlayed: 0,
      });
    }
  }

  for (const g of schedule) {
    if (g.eventType !== 'nba_cup_group' || !g.played) continue;
    if (g.homeScore === undefined || g.awayScore === undefined) continue;
    const h = mapByTeam.get(g.homeTeamId);
    const a = mapByTeam.get(g.awayTeamId);
    if (!h || !a) continue;

    h.gamesPlayed += 1;
    a.gamesPlayed += 1;
    h.pointsFor += g.homeScore;
    a.pointsFor += g.awayScore;
    h.pointDiff += g.homeScore - g.awayScore;
    a.pointDiff += g.awayScore - g.homeScore;
    if (g.homeScore > g.awayScore) {
      h.wins += 1;
      a.losses += 1;
    } else {
      a.wins += 1;
      h.losses += 1;
    }
  }

  const out: Record<string, NbaCupGroupStanding[]> = {};
  for (const [groupName, members] of Object.entries(cup.groups)) {
    out[groupName] = members
      .map((id) => mapByTeam.get(id)!)
      .filter(Boolean)
      .sort(compareCupStandings);
  }
  return out;
}

export interface CupConferenceQualifiers {
  eastSeeds: NbaCupGroupStanding[]; // 4 teams: 3 group winners (#1-#3) + 1 wild card (#4)
  westSeeds: NbaCupGroupStanding[];
  groupWinnerIds: Set<string>;
  wildCardIds: Set<string>;
}

export function computeCupQualifiers(
  cup: NbaCupState,
  schedule: ScheduledGame[]
): CupConferenceQualifiers {
  const standings = computeCupGroupStandings(cup, schedule);
  const groupWinnerIds = new Set<string>();
  const wildCardIds = new Set<string>();

  const pickConference = (conf: 'East' | 'West'): NbaCupGroupStanding[] => {
    const groupNames = [`${conf} Group A`, `${conf} Group B`, `${conf} Group C`];
    const winners: NbaCupGroupStanding[] = [];
    const runnerUps: NbaCupGroupStanding[] = [];

    for (const name of groupNames) {
      const table = standings[name] ?? [];
      if (table[0]) winners.push(table[0]);
      if (table[1]) runnerUps.push(table[1]);
    }

    winners.sort(compareCupStandings);
    runnerUps.sort(compareCupStandings);
    winners.forEach((w) => groupWinnerIds.add(w.teamId));

    const wc = runnerUps[0];
    if (wc) wildCardIds.add(wc.teamId);

    return wc ? [...winners, wc] : winners;
  };

  return {
    eastSeeds: pickConference('East'),
    westSeeds: pickConference('West'),
    groupWinnerIds,
    wildCardIds,
  };
}

function syncKnockoutScoresFromSchedule(cup: NbaCupState, schedule: ScheduledGame[]) {
  const gameMap = new Map(schedule.map((g) => [g.id, g]));
  for (const m of cup.knockout) {
    if (!m.gameId) continue;
    const g = gameMap.get(m.gameId);
    if (!g || !g.played || g.homeScore === undefined || g.awayScore === undefined) continue;
    m.homeScore = g.homeScore;
    m.awayScore = g.awayScore;
    m.winnerId = g.homeScore > g.awayScore ? g.homeTeamId : g.awayTeamId;
  }
}

/**
 * Advances Emirates NBA Cup stages automatically as scheduled Cup games complete:
 * - Group Stage (60 games) -> Quarterfinals (4 games on Dec 8-9)
 * - Quarterfinals (4 games) -> Las Vegas Semifinals (2 games on Dec 12)
 * - Semifinals (2 games) -> Las Vegas Championship Final (1 game on Dec 15)
 * - Championship Final -> Crown Champion & Cup MVP + update owner hotSeat & Inbox
 */
export function advanceNbaCupProgress(params: {
  cup: NbaCupState;
  schedule: ScheduledGame[];
  teams: Team[];
  userTeamId: string | null;
  currentDate: string;
  resultsByGameId: Map<string, GameResult>;
  newLogs: ActivityLog[];
  newInbox: InboxMessage[];
}): boolean {
  const { cup, schedule, teams, userTeamId, currentDate, resultsByGameId, newLogs, newInbox } = params;
  if (cup.stage === 'complete') return false;

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const userTeam = userTeamId ? teamMap.get(userTeamId) : null;
  let scheduleMutated = false;

  // Sync any played knockout results first
  syncKnockoutScoresFromSchedule(cup, schedule);

  // 1. Group Stage -> Quarterfinals
  if (cup.stage === 'group') {
    const groupGames = schedule.filter((g) => g.eventType === 'nba_cup_group');
    if (groupGames.length > 0 && groupGames.every((g) => g.played)) {
      const qual = computeCupQualifiers(cup, schedule);
      const qfDefs: { id: string; home: string; away: string }[] = [
        { id: 'cup-qf-e1', home: qual.eastSeeds[0].teamId, away: qual.eastSeeds[3].teamId },
        { id: 'cup-qf-e2', home: qual.eastSeeds[1].teamId, away: qual.eastSeeds[2].teamId },
        { id: 'cup-qf-w1', home: qual.westSeeds[0].teamId, away: qual.westSeeds[3].teamId },
        { id: 'cup-qf-w2', home: qual.westSeeds[1].teamId, away: qual.westSeeds[2].teamId },
      ];

      for (const def of qfDefs) {
        const slot = cup.knockout.find((k) => k.id === def.id);
        if (!slot) continue;
        slot.homeTeamId = def.home;
        slot.awayTeamId = def.away;
        slot.gameId = def.id;

        if (!schedule.some((g) => g.id === def.id)) {
          schedule.push({
            id: def.id,
            date: slot.date,
            homeTeamId: def.home,
            awayTeamId: def.away,
            isPreseason: false,
            played: false,
            eventType: 'nba_cup_qf',
            eventLabel: slot.label,
            countsForStandings: false,
          });
          scheduleMutated = true;
        }
      }

      cup.stage = 'qf';

      const allQualifiedIds = new Set([
        ...qual.eastSeeds.map((s) => s.teamId),
        ...qual.westSeeds.map((s) => s.teamId),
      ]);
      const userIn = userTeamId ? allQualifiedIds.has(userTeamId) : false;

      if (userIn && userTeam) {
        userTeam.coach.hotSeat = Math.max(0, userTeam.coach.hotSeat - 2);
      }

      newLogs.unshift({
        id: `log-cup-qf-${currentDate}`,
        date: currentDate,
        type: 'system',
        message: `🏆 Emirates NBA 컵 조별리그 종료! 동부(${qual.eastSeeds.map((s) => s.teamId).join('·')}) · 서부(${qual.westSeeds.map((s) => s.teamId).join('·')}) 8강 대진 확정`,
      });

      newInbox.unshift({
        id: `msg-cup-qf-${cup.season}`,
        date: currentDate,
        category: userIn ? 'owner' : 'media',
        senderName: userIn ? '구단주 오피스' : 'NBA 리그 사무국',
        senderRole: userIn ? 'Team Owner' : 'Emirates NBA Cup Desk',
        subject: userIn
          ? `🏆 [NBA 컵 8강 진출] ${userTeam?.name}, 녹아웃 토너먼트 합류!`
          : `🏆 [Emirates NBA 컵] 8강 녹아웃 토너먼트 대진 확정`,
        body:
          (userIn
            ? `축하합니다! ${userTeam?.name}이 조별리그를 통과해 Emirates NBA 컵 8강전에 진출했습니다. (구단주 신뢰도 상승 · 핫시트 -2)\n\n`
            : `Emirates NBA 컵 조별리그 60경기가 모두 종료되어 12월 8~9일 8강 토너먼트 대진이 확정되었습니다.\n\n`) +
          `• 동부 8강: ${qual.eastSeeds[0].teamId}(#1) vs ${qual.eastSeeds[3].teamId}(WC) / ${qual.eastSeeds[1].teamId}(#2) vs ${qual.eastSeeds[2].teamId}(#3)\n` +
          `• 서부 8강: ${qual.westSeeds[0].teamId}(#1) vs ${qual.westSeeds[3].teamId}(WC) / ${qual.westSeeds[1].teamId}(#2) vs ${qual.westSeeds[2].teamId}(#3)\n\n` +
          `[일정 & 경기 → Emirates NBA 컵] 탭에서 대진표와 조별 순위를 확인하세요.`,
        read: false,
        requiresAction: false,
        quickLinkTab: 'schedule',
        quickLinkLabel: 'NBA 컵 브래킷 보기',
      });
    }
  }

  // 2. Quarterfinals -> Semifinals (Las Vegas)
  if (cup.stage === 'qf') {
    const qfs = cup.knockout.filter((k) => k.round === 'qf');
    if (qfs.length === 4 && qfs.every((k) => k.winnerId)) {
      const e1 = cup.knockout.find((k) => k.id === 'cup-qf-e1')!;
      const e2 = cup.knockout.find((k) => k.id === 'cup-qf-e2')!;
      const w1 = cup.knockout.find((k) => k.id === 'cup-qf-w1')!;
      const w2 = cup.knockout.find((k) => k.id === 'cup-qf-w2')!;

      const sfDefs = [
        { id: 'cup-sf-e', home: e1.winnerId!, away: e2.winnerId! },
        { id: 'cup-sf-w', home: w1.winnerId!, away: w2.winnerId! },
      ];

      for (const def of sfDefs) {
        const slot = cup.knockout.find((k) => k.id === def.id);
        if (!slot) continue;
        slot.homeTeamId = def.home;
        slot.awayTeamId = def.away;
        slot.gameId = def.id;

        if (!schedule.some((g) => g.id === def.id)) {
          schedule.push({
            id: def.id,
            date: slot.date,
            homeTeamId: def.home,
            awayTeamId: def.away,
            isPreseason: false,
            played: false,
            eventType: 'nba_cup_sf',
            eventLabel: slot.label,
            countsForStandings: false,
          });
          scheduleMutated = true;
        }
      }

      cup.stage = 'sf';
      const sfTeams = new Set(sfDefs.flatMap((d) => [d.home, d.away]));
      if (userTeamId && sfTeams.has(userTeamId) && userTeam) {
        userTeam.coach.hotSeat = Math.max(0, userTeam.coach.hotSeat - 3);
        newInbox.unshift({
          id: `msg-cup-sf-${cup.season}`,
          date: currentDate,
          category: 'owner',
          senderName: '구단주 오피스',
          senderRole: 'Team Owner',
          subject: `🎰 [NBA 컵 4강 진출] ${userTeam.name}, 라스베이거스행 티켓 확보!`,
          body:
            `8강 승리를 거두고 라스베이거스 중립구장에서 열리는 Emirates NBA 컵 4강 무대에 입성했습니다! (핫시트 -3)\n\n` +
            `• 동부 4강: ${sfDefs[0].home} vs ${sfDefs[0].away}\n` +
            `• 서부 4강: ${sfDefs[1].home} vs ${sfDefs[1].away}`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'schedule',
          quickLinkLabel: 'NBA 컵 브래킷 보기',
        });
      }

      newLogs.unshift({
        id: `log-cup-sf-${currentDate}`,
        date: currentDate,
        type: 'system',
        message: `🎰 Emirates NBA 컵 라스베이거스 4강 확정: 동부 ${sfDefs[0].home} vs ${sfDefs[0].away} · 서부 ${sfDefs[1].home} vs ${sfDefs[1].away}`,
      });
    }
  }

  // 3. Semifinals -> Championship Final (Las Vegas)
  if (cup.stage === 'sf') {
    const sfE = cup.knockout.find((k) => k.id === 'cup-sf-e');
    const sfW = cup.knockout.find((k) => k.id === 'cup-sf-w');
    if (sfE?.winnerId && sfW?.winnerId) {
      const fin = cup.knockout.find((k) => k.id === 'cup-final')!;
      fin.homeTeamId = sfE.winnerId;
      fin.awayTeamId = sfW.winnerId;
      fin.gameId = 'cup-final';

      if (!schedule.some((g) => g.id === 'cup-final')) {
        schedule.push({
          id: 'cup-final',
          date: fin.date,
          homeTeamId: sfE.winnerId,
          awayTeamId: sfW.winnerId,
          isPreseason: false,
          played: false,
          eventType: 'nba_cup_final',
          eventLabel: fin.label,
          countsForStandings: false,
        });
        scheduleMutated = true;
      }

      cup.stage = 'final';
      newLogs.unshift({
        id: `log-cup-final-set-${currentDate}`,
        date: currentDate,
        type: 'system',
        message: `🏆 Emirates NBA 컵 결승전 매치업 확정! ${sfE.winnerId} vs ${sfW.winnerId} (${fin.date} 라스베이거스)`,
      });
    }
  }

  // 4. Championship Final -> Complete & Crown Champion + Cup MVP
  if (cup.stage === 'final') {
    const fin = cup.knockout.find((k) => k.id === 'cup-final');
    if (fin?.winnerId && fin.homeTeamId && fin.awayTeamId) {
      const champId = fin.winnerId;
      const runnerUpId = champId === fin.homeTeamId ? fin.awayTeamId : fin.homeTeamId;
      const champTeam = teamMap.get(champId);
      const runnerTeam = teamMap.get(runnerUpId);

      cup.championId = champId;
      cup.runnerUpId = runnerUpId;
      cup.stage = 'complete';

      // Pick Emirates NBA Cup MVP from Championship Final box score
      const finRes = resultsByGameId.get('cup-final');
      if (finRes) {
        const winBox = champId === finRes.homeTeamId ? finRes.homeBox : finRes.awayBox;
        const best = [...winBox].sort(
          (a, b) =>
            b.pts + b.reb * 1.2 + b.ast * 1.5 + b.stl * 2 + b.blk * 2 -
            (a.pts + a.reb * 1.2 + a.ast * 1.5 + a.stl * 2 + a.blk * 2)
        )[0];
        if (best) {
          cup.cupMvp = {
            playerId: best.playerId,
            name: best.name,
            teamId: champId,
            pts: best.pts,
            reb: best.reb,
            ast: best.ast,
          };
        }
      }
      if (!cup.cupMvp && champTeam && champTeam.players.length > 0) {
        const ace = [...champTeam.players].sort((a, b) => b.ovr - a.ovr)[0];
        cup.cupMvp = {
          playerId: ace.id,
          name: ace.name,
          teamId: champId,
          pts: 28,
          reb: 7,
          ast: 6,
        };
      }

      if (userTeamId === champId && userTeam) {
        userTeam.coach.hotSeat = Math.max(0, userTeam.coach.hotSeat - 8);
      }

      const mvpText = cup.cupMvp
        ? `${cup.cupMvp.name} (${cup.cupMvp.pts}점 ${cup.cupMvp.reb}리바운드 ${cup.cupMvp.ast}어시스트)`
        : '집계 완료';

      newLogs.unshift({
        id: `log-cup-champ-${currentDate}`,
        date: currentDate,
        type: 'system',
        message: `🏆 [Emirates NBA 컵 우승] ${champTeam?.name ?? champId}, ${runnerTeam?.abbr ?? runnerUpId} 꺾고 정상 등극! 컵 MVP: ${mvpText}`,
      });

      newInbox.unshift({
        id: `msg-cup-champ-${cup.season}`,
        date: currentDate,
        category: userTeamId === champId ? 'owner' : 'media',
        senderName: userTeamId === champId ? '구단주 오피스' : 'ESPN / NBA 속보',
        senderRole: userTeamId === champId ? 'Championship Bonus' : 'Emirates NBA Cup Final',
        subject:
          userTeamId === champId
            ? `🏆 [NBA 컵 우승 달성!] ${champTeam?.name}, 라스베이거스 트로피 제패!`
            : `🏆 [Emirates NBA 컵 결승] ${champTeam?.name} 우승 · 컵 MVP ${cup.cupMvp?.name ?? ''}`,
        body:
          `${champTeam?.name ?? champId}이 라스베이거스에서 열린 Emirates NBA 컵 결승전에서 ${runnerTeam?.name ?? runnerUpId}을 ` +
          `${fin.awayTeamId} ${fin.awayScore} - ${fin.homeScore} ${fin.homeTeamId}로 꺾고 트로피를 들어 올렸습니다!\n\n` +
          `• Emirates NBA 컵 MVP: ${mvpText}\n` +
          (userTeamId === champId
            ? `• 구단주 우승 보너스: 프런트 신뢰도가 크게 상승했습니다. (핫시트 -8)`
            : `• 정규시즌 82경기 순위 경쟁은 계속 이어집니다. [일정 & 경기 → Emirates NBA 컵] 탭에서 전체 결과를 확인하세요.`),
        read: false,
        requiresAction: false,
        quickLinkTab: 'schedule',
        quickLinkLabel: 'NBA 컵 결과 보기',
      });
    }
  }

  return scheduleMutated;
}
