import { expect, it, vi } from 'vitest';
import league from '../../data/leagueData.json';
import type { Team } from '../../types/game';
import { profileFor, shotProfile } from '../scoutingProfiles';
import { simulateMatch } from '../matchEngine';
import { createLiveMatchSession, simLiveToEnd, liveMatchToGameResult } from '../liveMatchEngine';

const teams = league.teams as unknown as Team[];
const homeTeam = teams.find(t => t.abbr === 'BOS')!;
const awayTeam = teams.find(t => t.abbr === 'LAL')!;

it('keeps historical scouting data tied to an original player id', () => {
  const tatum = homeTeam.players.find(p => p.name === 'Jayson Tatum')!;
  expect(profileFor(tatum.id)?.tn[0]).toBe(.46);
  expect(profileFor('rookie-id')).toBeFalsy();
  for (const p of teams.flatMap(t => t.players)) {
    expect(Object.values(shotProfile(p)).every(Number.isFinite)).toBe(true);
  }
});

it('keeps unattended live and quick results identical, including overtime', () => {
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const sum = (values: number[]) => values.reduce((a,b) => a+b, 0);
  const random = vi.spyOn(Math, 'random');
  let overtime = 0;
  try {
    for (let seed = 1; seed <= 180; seed++) {
      const date = '2026-12-25';
      random.mockImplementation(rng(seed));
      const quick = simulateMatch('test', date, homeTeam, awayTeam, false);
      const session = createLiveMatchSession({ gameId: 'test', mode: 'schedule', homeTeam, awayTeam,
        date, isPreseason: false, isPlayoff: false, countsForStandings: true, userTeamId: awayTeam.id });
      const live = liveMatchToGameResult(simLiveToEnd(session, rng(seed)));
      expect(quick).toEqual(live);
      expect(quick.homeScore).not.toBe(quick.awayScore);
      if (quick.overtime) overtime++;
      for (let q = 4; q < quick.homeQuarters.length; q++) {
        expect(sum(quick.homeQuarters.slice(0,q))).toBe(sum(quick.awayQuarters.slice(0,q)));
      }
      for (const side of ['home','away'] as const) {
        const box = quick[`${side}Box`];
        const quarters = quick[`${side}Quarters`];
        expect(sum(box.map(x=>x.min))).toBe(240 + 25 * (quarters.length-4));
        expect(sum(box.map(x=>x.pts))).toBe(sum(quarters));
        expect(sum(quarters)).toBe(quick[`${side}Score`]);
      }
    }
    expect(overtime).toBeGreaterThan(0);
  } finally {
    random.mockRestore();
  }
}, 20000);
