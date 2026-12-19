import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, PlayerSeasonStats, Team } from '../../types/game';
import {
  computePlayerAdvancedStats,
  computeTeamLineupAnalytics,
} from '../analytics/advancedAnalyticsEngine';
import {
  generateDraftTopPickNews,
  generatePlayoffChampionNews,
} from '../ai/newsEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function getTeam(abbr: string): Team {
  const found = leagueData.teams.find((t) => t.abbr === abbr);
  if (!found) throw new Error(`Team ${abbr} not found`);
  return structuredClone(found);
}

describe('Phase 16: Sabermetrics, Shot Chart Zones, 5-Man Lineups & Playoff/Draft Newsroom', () => {
  it('computes accurate TS%, eFG%, USG%, PER, BPM, VORP and calibrated 4-zone shot breakdown from live season stats', () => {
    const lal = getTeam('LAL');
    const star = [...lal.players].sort((a, b) => b.ovr - a.ovr)[0];

    const stat: PlayerSeasonStats = {
      playerId: star.id,
      name: star.name,
      teamId: lal.id,
      pos: star.pos,
      gp: 50,
      min: 1800,
      pts: 1550,
      reb: 440,
      ast: 460,
      stl: 75,
      blk: 30,
      fgm: 510,
      fga: 1020,
      tpm: 180,
      tpa: 470,
      ftm: 350,
      fta: 420,
    };

    const adv = computePlayerAdvancedStats(star, stat, lal.id);
    expect(adv.gp).toBe(50);
    expect(adv.ppg).toBeCloseTo(31.0, 1);
    expect(adv.tsPct).toBeGreaterThan(60);
    expect(adv.efgPct).toBeGreaterThan(55);
    expect(adv.per).toBeGreaterThan(22);
    expect(adv.bpm).toBeGreaterThan(4);
    expect(adv.vorp).toBeGreaterThan(2);
    expect(adv.zones).toHaveLength(4);

    // Calibrated zone makes must match actual 2PT and 3PT totals
    const twoFgm = stat.fgm - stat.tpm;
    expect(adv.zones[0].fgm + adv.zones[1].fgm).toBe(twoFgm);
    expect(adv.zones[2].fgm + adv.zones[3].fgm).toBe(stat.tpm);
  });

  it('gracefully projects preseason Sabermetrics & shot zones when gp === 0', () => {
    const bos = getTeam('BOS');
    const p = bos.players[0];
    const adv = computePlayerAdvancedStats(p, undefined, bos.id);
    expect(adv.gp).toBe(0);
    expect(adv.tsPct).toBeGreaterThanOrEqual(45);
    expect(adv.zones).toHaveLength(4);
    expect(adv.zones.reduce((s, z) => s + z.sharePct, 0)).toBeGreaterThanOrEqual(98);
  });

  it('evaluates 4 core 5-man lineup combinations with realistic OFF/DEF/NET RTG and spacing/rim defense scores', () => {
    const okc = getTeam('OKC');
    const units = computeTeamLineupAnalytics(okc);
    expect(units).toHaveLength(4);
    expect(units.map((u) => u.id)).toEqual(['starters', 'closing', 'spacing', 'bench']);
    for (const u of units) {
      expect(u.players).toHaveLength(5);
      expect(u.offRtg).toBeGreaterThanOrEqual(96);
      expect(u.defRtg).toBeGreaterThanOrEqual(98);
      expect(u.netRtg).toBeCloseTo(u.offRtg - u.defRtg, 1);
      expect(u.spacingScore).toBeGreaterThanOrEqual(45);
      expect(u.rimDefScore).toBeGreaterThanOrEqual(42);
    }
  });

  it('generates NBA Finals Championship special Newsroom article, X post, and Archive Inbox commemoration', () => {
    const lal = getTeam('LAL');
    const bos = getTeam('BOS');
    const bundle = generatePlayoffChampionNews({
      season: '2026-27',
      date: '2027-06-18',
      champion: lal,
      runnerUp: bos,
      finalsMvpName: 'Luka Doncic',
      finalsMvpId: 'lal-luka-doncic',
      seriesScore: '4-2',
    });

    expect(bundle.articles).toHaveLength(1);
    expect(bundle.articles[0].importance).toBe('headline');
    expect(bundle.articles[0].headline).toContain('NBA 파이널 우승 특보');
    expect(bundle.articles[0].panelComments.length).toBeGreaterThanOrEqual(2);
    expect(bundle.socialPosts).toHaveLength(1);
    expect(bundle.socialPosts[0].text).toContain('Finals MVP: Luka Doncic');
    expect(bundle.inboxMessages).toHaveLength(1);
    expect(bundle.inboxMessages[0].quickLinkTab).toBe('archive');
  });

  it('generates Draft #1/#2/#3 Pick special coverage and ignores picks beyond #3', () => {
    const was = getTeam('WAS');
    const pick1 = generateDraftTopPickNews({
      season: '2026-27',
      date: '2027-06-25',
      pickNo: 1,
      team: was,
      prospectName: 'AJ Dybantsa',
      pos: 'SF/PF',
      school: 'BYU',
      ovr: 82,
      pot: 96,
    });
    expect(pick1.articles).toHaveLength(1);
    expect(pick1.articles[0].headline).toContain('전체 1순위');
    expect(pick1.socialPosts[0].text).toContain('No. 1 pick');

    const pick4 = generateDraftTopPickNews({
      season: '2026-27',
      date: '2027-06-25',
      pickNo: 4,
      team: was,
      prospectName: 'Late Lottery Guy',
      pos: 'PG',
      school: 'Duke',
      ovr: 77,
      pot: 88,
    });
    expect(pick4.articles).toHaveLength(0);
    expect(pick4.socialPosts).toHaveLength(0);
  });
});
