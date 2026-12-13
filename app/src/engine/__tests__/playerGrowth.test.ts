import { computeInjuryRiskProfile } from '../medicalEngine';
import { describe, expect, it } from 'vitest';
import data from '../../data/leagueData.json';
import type { Player, Team, PlayerSeasonStats } from '../../types/game';
import { detailFor, roleMorale, groups, keys, preparePlayer, seasonGrowth, targets, trainDetails } from '../playerGrowth';
import { generateFutureDraftClass, prospectToPlayer, rolloverToNextSeason } from '../offseasonEngine';
import { shotProfile } from '../scoutingProfiles';
import { profileFor } from '../realProfiles';
import { advanceDevelopmentProgress, createInitialDevelopmentState } from '../analyticsDevEngine';

const teams = (data.teams as unknown as Team[]).map(t => ({ ...t, wins: 0, losses: 0, last10: [] as Team["last10"] }));
const bos = teams.find(t => t.abbr === 'BOS')!;
const player = (age = 20) => preparePlayer({ ...structuredClone(bos.players[0]), age, ovr: 72 }, 'sample');

describe('player development', () => {
  it('maps all 30 skills once, including legacy saves and players without source data', () => {
    expect(keys).toHaveLength(30);
    expect(groups.flatMap(g => g.keys).sort()).toEqual([...keys].sort());
    expect(new Set(Object.values(targets).flat())).toEqual(new Set(keys));
    for (const p of teams.flatMap(t => t.players)) {
      const profile = detailFor(p);
      expect(keys.every(k => profile.skills[k] >= 25 && profile.skills[k] <= 99)).toBe(true);
      expect(preparePlayer(p).developmentProfile).toEqual(profile);
    }
    expect(profileFor(bos.players[0].id)?.at).toHaveLength(30);
    expect(detailFor({ ...bos.players[0], id: 'generated' }).skills).not.toEqual(detailFor(bos.players[0]).skills);
  });

  it('keeps hidden traits stable across saves and separates new careers', () => {
    const p = player();
    expect(detailFor(p).hidden).not.toEqual(detailFor(bos.players[0], 'other').hidden);
    const loaded = JSON.parse(JSON.stringify(p)) as Player;
    expect(preparePlayer(loaded, 'other')).toEqual(p);
    expect(seasonGrowth(loaded, 2027)).toEqual(seasonGrowth(p, 2027));
  });

  it('trains only the chosen details, affects the live shot, and limits annual OVR gains', () => {
    const p = player();
    const old = structuredClone(detailFor(p));
    const before = shotProfile(p);
    trainDetails(p, 'shooting', '2026-10-29', '슈팅');
    const d = detailFor(p);
    expect(d.history[0].changes.map(([k])=>k).sort()).toEqual([...targets.shooting].sort());
    expect(d.skills.three).toBe(old.skills.three + 2);
    expect(d.baseline).toEqual(old.skills);
    expect(shotProfile(p).p3).toBeGreaterThan(before.p3);
    expect(shotProfile(p).paint).toBe(before.paint);
    for (let i=0; i<30; i++) trainDetails(p, 'shooting', '2026-11-29', '슈팅');
    expect(p.ovr).toBe(80);
    expect(detailFor(p).history).toHaveLength(24);
    expect(detailFor(p).skills.three).toBe(99);
  });

  it('keeps progress consistent for daily and weekly training', () => {
    const start = createInitialDevelopmentState(bos, teams, [], '2026-10-01');
    const advance = (team: Team, dev: typeof start, a: number, b: number) =>
      advanceDevelopmentProgress({ team, development: dev, allTeams: teams, schedule: [], userGamesSimulated: 0,
        prevDate: '2026-10-0'+a, currentDate: '2026-10-0'+b, newLogs: [] });
    let daily = advance(bos, start, 1, 2);
    for (let i=2; i<8; i++) daily = advance(daily.team, daily.development, i, i+1);
    expect(daily.development.trainingSlots).toEqual(advance(bos,start,1,8).development.trainingSlots);
  });

  it('uses minutes, injury and upside for youth and loses athleticism faster in veterans', () => {
    const p = player();
    detailFor(p).hidden.peak = 95;
    const stats = (mpg: number) => ({ gp: 70, min: 70*mpg } as PlayerSeasonStats);
    const high = seasonGrowth(p, 2027, stats(32));
    expect(high.ovr).toBeGreaterThan(seasonGrowth(p, 2027, stats(8)).ovr);
    p.injury = { injury:'test', team:'BOS', status:'out', severity:'season', gamesOut:60 };
    expect(seasonGrowth(p, 2027, stats(32)).ovr).toBeLessThan(high.ovr);
    p.injury = null;
    detailFor(p).hidden.peak = 72;
    expect(seasonGrowth(p, 2027, stats(32)).ovr).toBeLessThan(high.ovr);
    const vet = player(38);
    const old = detailFor(vet).skills;
    const next = seasonGrowth(vet, 2027);
    expect(next.ovr).toBeLessThan(vet.ovr);
    expect(old.spd-next.developmentProfile.skills.spd).toBeGreaterThan(old.biq-next.developmentProfile.skills.biq);
  });

  it('skips the pre-debut July and carries development through expiring contracts', () => {
    const rookie = prospectToPlayer(generateFutureDraftClass(2027)[0], 'BOS', 1, 2027, 12e6);
    const expiring = { ...player(), isExpiring:true };
    const year = rolloverToNextSeason([{...bos, players:[rookie,expiring]}], [], data.cba, 2027);
    expect(year.teams[0].players[0]).toEqual(rookie);
    expect(year.freeAgents[0].developmentProfile?.origin).toBe(expiring.id);
    expect(year.freeAgents[0].developmentProfile?.history[0]).toMatchObject({event:'시즌 결산',date:'2027-06-30'});
    const second = rolloverToNextSeason(year.teams, year.freeAgents, year.cba, 2028);
    expect(second.teams[0].players[0].rookieMeta?.yearsPro).toBe(1);
    expect(second.teams[0].players[0].age).toBe(rookie.age+1);
  });
});

it('migrates trained clutch without exposing the old skill or changing the other 29', () => {
  const p = player();
  const d = detailFor(p);
  const { seed, peak, work, patience, impact } = d.hidden;
  const old = { ...d, hidden: { seed, peak, work, patience, impact },
    skills: { ...d.skills, clutch:91 }, baseline: { ...d.baseline, clutch:89 },
    history: [{date:'2026-12-01',event:'훈련',from:70,to:71,changes:[['clutch',2],['biq',1]]}] };
  Reflect.deleteProperty(old.skills,'transition');
  Reflect.deleteProperty(old.baseline,'transition');
  const next = preparePlayer(JSON.parse(JSON.stringify({...p,developmentProfile:old})));
  expect(shotProfile(next).clutch).toBe(91);
  const result = detailFor(next);
  expect(result.skills).toEqual(d.skills);
  expect(result.history[0].changes).toEqual([['biq',1]]);
  expect(detailFor(JSON.parse(JSON.stringify(next)))).toEqual(result);
});

it('uses player-specific personality, consistency and durability in gameplay', () => {
  const p = player();
  p.fatigue = 70;
  const q = structuredClone(p);
  Object.assign(detailFor(p).hidden,{loyalty:1,ego:0,patience:1,winning:1,consistency:1,durability:1});
  Object.assign(detailFor(q).hidden,{loyalty:0,ego:1,patience:0,winning:0,consistency:0,durability:0});
  expect(roleMorale(p,0,true)).toBeGreaterThan(roleMorale(q,0,true));
  expect(roleMorale(p,3,false)).toBeGreaterThan(roleMorale(q,3,false));
  expect(computeInjuryRiskProfile(p).riskPct).toBeLessThan(computeInjuryRiskProfile(q).riskPct);
  expect(Math.abs(shotProfile(p,'2026-12-12').form)).toBeLessThan(Math.abs(shotProfile(q,'2026-12-12').form));
  expect(shotProfile(p,'2026-12-12').form).not.toEqual(shotProfile(p,'2026-12-14').form);
});
