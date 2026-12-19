import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, PlayerSeasonStats, Team } from '../../types/game';
import {
  buildAwardsInboxMessage,
  computeLeagueStatLeaders,
  computeMvpRaceTop5,
  computeSeasonAwards,
  inductRetiredToHallOfFame,
  mergeSeasonIntoCareerStats,
} from '../analytics/awardsEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function buildMockSeasonData(): { teams: Team[]; stats: Record<string, PlayerSeasonStats> } {
  const teams: Team[] = structuredClone(leagueData.teams)
    .slice(0, 6)
    .map((t, idx) => ({
      ...t,
      wins: 62 - idx * 8,
      losses: 20 + idx * 8,
      homeWins: 32,
      homeLosses: 9,
      awayWins: 30 - idx * 8,
      awayLosses: 11 + idx * 8,
      pointsFor: 9400 - idx * 120,
      pointsAgainst: 8600 + idx * 140,
      streak: 3,
      last10: ['W', 'W', 'L'],
      starterIds: t.players
        .filter((p) => !p.isTwoWay)
        .sort((a, b) => b.ovr - a.ovr)
        .slice(0, 5)
        .map((p) => p.id),
    }));

  // Mark one young player as a 2026 rookie for ROY verification
  const rookieCandidate = teams[3].players.find((p) => !p.isTwoWay)!;
  rookieCandidate.draft = '2026 R1 #1';

  const stats: Record<string, PlayerSeasonStats> = {};
  for (const [tIdx, t] of teams.entries()) {
    const std = t.players.filter((p) => !p.isTwoWay);
    std.forEach((p, pIdx) => {
      const isAce = tIdx === 0 && pIdx === 0;
      const isDefender = tIdx === 1 && pIdx === 1;
      const isSixth = tIdx === 0 && !t.starterIds?.includes(p.id) && pIdx === 5;
      const isRookie = p.id === rookieCandidate.id;

      // Give injured star only 40 games (below 65-game threshold)
      const isShortSeason = tIdx === 2 && pIdx === 0;
      const gp = isShortSeason ? 40 : 76;

      let ppg = 10 + (p.ovr - 72) * 0.6;
      let rpg = 4.5;
      let apg = 3.2;
      let spg = 0.9;
      let bpg = 0.6;

      if (isAce) {
        ppg = 31.5;
        rpg = 9.2;
        apg = 8.4;
        spg = 1.6;
        bpg = 1.1;
      } else if (isDefender) {
        p.ratings.def = 97;
        ppg = 16.0;
        rpg = 12.2;
        spg = 2.4;
        bpg = 3.5;
      } else if (isSixth) {
        ppg = 20.5;
        rpg = 4.2;
        apg = 4.8;
      } else if (isRookie) {
        ppg = 21.4;
        rpg = 6.8;
        apg = 5.1;
      } else if (isShortSeason) {
        ppg = 38.0; // Huge PPG but disqualified by 65-game minimum!
        rpg = 11.0;
        apg = 9.0;
      }

      stats[p.id] = {
        playerId: p.id,
        name: p.name,
        teamId: t.id,
        pos: p.pos,
        gp,
        min: gp * (isSixth ? 27 : 33),
        pts: Math.round(ppg * gp),
        reb: Math.round(rpg * gp),
        ast: Math.round(apg * gp),
        stl: Math.round(spg * gp),
        blk: Math.round(bpg * gp),
        fgm: Math.round(ppg * gp * 0.4),
        fga: Math.round(ppg * gp * 0.78),
        tpm: Math.round(gp * (isAce ? 3.8 : 1.5)),
        tpa: Math.round(gp * 4.5),
      };
    });
  }

  return { teams, stats };
}

describe('NBA Regular-Season Awards & Stat Leaders Engine', () => {
  it('computes MVP, DPOY, ROY, 6MOY, All-NBA 1st/2nd/3rd and enforces 65-game eligibility', () => {
    const { teams, stats } = buildMockSeasonData();
    const awards = computeSeasonAwards(teams, stats, '2026-27', 2026);

    const expectedAce = teams[0].players.filter((p) => !p.isTwoWay)[0];
    const disqualifiedStar = teams[2].players.filter((p) => !p.isTwoWay)[0];
    const expectedDpoy = teams[1].players.filter((p) => !p.isTwoWay)[1];
    const expectedRoy = teams[3].players.filter((p) => !p.isTwoWay)[0];
    const expectedSixth = teams[0].players.filter((p) => !p.isTwoWay)[5];

    expect(awards.mvp?.playerId).toBe(expectedAce.id);
    expect(awards.mvp?.playerId).not.toBe(disqualifiedStar.id);
    expect(awards.dpoy?.playerId).toBe(expectedDpoy.id);
    expect(awards.roy?.playerId).toBe(expectedRoy.id);
    expect(awards.sixthMan?.playerId).toBe(expectedSixth.id);

    expect(awards.allNbaFirst).toHaveLength(5);
    expect(awards.allNbaSecond).toHaveLength(5);
    expect(awards.allNbaThird).toHaveLength(5);

    const all15Ids = [
      ...awards.allNbaFirst,
      ...awards.allNbaSecond,
      ...awards.allNbaThird,
    ].map((w) => w.playerId);
    expect(new Set(all15Ids).size).toBe(15);
    expect(all15Ids.includes(disqualifiedStar.id)).toBe(false);

    const race = computeMvpRaceTop5(teams, stats, 2026);
    expect(race).toHaveLength(5);
    expect(race[0].playerId).toBe(expectedAce.id);

    const leaders = computeLeagueStatLeaders(teams, stats, 2026);
    expect(leaders.ppg[0].playerId).toBe(expectedAce.id);
    expect(leaders.bpg[0].playerId).toBe(expectedDpoy.id);

    const mail = buildAwardsInboxMessage(awards, '2026-27', '2027-04-12');
    expect(mail.subject).toContain('2026-27');
    expect(mail.body).toContain(expectedAce.name);
    expect(mail.quickLinkTab).toBe('archive');
  });

  it('accumulates multi-season careerStats and inducts retiring legends into Hall of Fame', () => {
    const { teams, stats } = buildMockSeasonData();
    const awards = computeSeasonAwards(teams, stats, '2026-27', 2026);
    const champTeam = teams[0];
    const mvp = awards.mvp!;
    const benchRole = teams[4].players.filter((p) => !p.isTwoWay)[8];

    // Season 1 merge
    const career1 = mergeSeasonIntoCareerStats(
      {},
      stats,
      teams,
      awards,
      champTeam.id,
      { name: mvp.name, teamId: champTeam.id }
    );
    expect(career1[mvp.playerId].seasons).toBe(1);
    expect(career1[mvp.playerId].mvps).toBe(1);
    expect(career1[mvp.playerId].finalsMvps).toBe(1);
    expect(career1[mvp.playerId].championships).toBe(1);
    expect(career1[mvp.playerId].allNbaFirst).toBe(1);
    expect(career1[mvp.playerId].hofScore).toBeGreaterThan(70);

    // Season 2 merge accumulates totals
    const career2 = mergeSeasonIntoCareerStats(
      career1,
      stats,
      teams,
      awards,
      champTeam.id,
      { name: mvp.name, teamId: champTeam.id }
    );
    expect(career2[mvp.playerId].seasons).toBe(2);
    expect(career2[mvp.playerId].pts).toBe(career1[mvp.playerId].pts * 2);
    expect(career2[mvp.playerId].championships).toBe(2);

    // Retire both the MVP legend and a low-tier bench player
    const hofRes = inductRetiredToHallOfFame(
      career2,
      [
        { id: mvp.playerId, name: mvp.name, teamId: champTeam.id, ovr: 86 },
        { id: benchRole.id, name: benchRole.name, teamId: teams[4].id, ovr: 72 },
      ],
      '2027-28',
      new Set()
    );

    expect(hofRes.newInductees.some((h) => h.playerId === mvp.playerId)).toBe(true);
    expect(hofRes.newInductees.some((h) => h.playerId === benchRole.id)).toBe(false);
    expect(hofRes.careerStats[mvp.playerId].retiredSeason).toBe('2027-28');

    // Duplicate induction guard
    const hofRetry = inductRetiredToHallOfFame(
      hofRes.careerStats,
      [{ id: mvp.playerId, name: mvp.name, teamId: champTeam.id, ovr: 86 }],
      '2028-29',
      new Set(hofRes.newInductees.map((h) => h.playerId))
    );
    expect(hofRetry.newInductees).toHaveLength(0);
  });
});
