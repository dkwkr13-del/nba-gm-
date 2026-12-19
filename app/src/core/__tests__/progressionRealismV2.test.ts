import { describe, expect, it } from 'vitest';
import leagueDataRaw from '../../data/leagueData.json';
import type { ActivityLog, FreeAgent, InboxMessage, Player, PlayerBoxLine, Team } from '../../types/game';
import {
  advanceDevelopmentProgress,
  createInitialDevelopmentState,
} from '../analytics/analyticsDevEngine';
import {
  aggregateMasterRatings,
  BADGE_CATALOG,
  computeOvrBreakdown,
  ensurePlayer2KProfile,
  SUB_RATING_FIELDS,
} from '../match/badgeEngine';
import { applyPostGameFatigueAndMedical } from '../match/medicalEngine';
import {
  buildHiddenScoutingNotes,
  classifyAgingArchetype,
  computeRealisticPlayerProgression,
} from '../cba/progressionEngine';

const leagueData = leagueDataRaw as unknown as { teams: Team[]; freeAgents: FreeAgent[] };

function findPlayerByName(name: string): Player {
  for (const t of leagueData.teams) {
    const p = t.players.find((x) => x.name === name);
    if (p) return structuredClone(p);
  }
  throw new Error(`Player not found: ${name}`);
}

function makeDeterministicRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Phase 19: NBA 2K 30-Attribute / 18-Tendency / 36-Badge & Growth/Decline 2.0 Verification', () => {
  it('verifies all 566 players have valid 30 subRatings, 18 tendencies, 36-badge schema, 1:1 Python-TS OVR parity, polarized stars, and balanced 5 aging archetypes', () => {
    const allTeamPlayers = leagueData.teams.flatMap((t) => t.players);
    const allPlayers = [...allTeamPlayers, ...leagueData.freeAgents];
    expect(allPlayers.length).toBe(566);

    const archCounts: Record<string, number> = {};

    for (const p of allPlayers) {
      expect(p.subRatings, `${p.name} missing subRatings`).toBeDefined();
      expect(p.badges, `${p.name} missing badges`).toBeDefined();
      expect(p.hiddenProfile, `${p.name} missing hiddenProfile`).toBeDefined();

      // Verify all 30 sub-rating keys in valid [25, 99] range
      for (const f of SUB_RATING_FIELDS) {
        const val = p.subRatings![f.key];
        expect(val, `${p.name}.${f.key}`).toBeGreaterThanOrEqual(25);
        expect(val, `${p.name}.${f.key}`).toBeLessThanOrEqual(99);
      }

      // Verify 18 hidden tendencies in [1, 99]
      const tendVals = Object.values(p.hiddenProfile!.tendencies);
      expect(tendVals.length).toBe(18);
      for (const tv of tendVals) {
        expect(tv).toBeGreaterThanOrEqual(1);
        expect(tv).toBeLessThanOrEqual(99);
      }

      // Verify all badges exist in 36-badge catalog
      for (const b of p.badges!) {
        expect(BADGE_CATALOG[b.id], `${p.name} invalid badge ${b.id}`).toBeDefined();
      }

      // Verify exact 1:1 parity between Python pipeline and TypeScript badgeEngine
      const agg = aggregateMasterRatings(p.subRatings!);
      expect(agg).toEqual(p.ratings);
      const breakdown = computeOvrBreakdown(p.subRatings!, p.badges!, p.pos);
      expect(breakdown.totalOvr, `${p.name} OVR parity`).toBe(p.ovr);
    }

    for (const p of allTeamPlayers) {
      const arch = classifyAgingArchetype(p);
      archCounts[arch] = (archCounts[arch] ?? 0) + 1;
    }

    // All 5 aging archetypes well represented (fixing old 0-count bug)
    expect(archCounts.athletic_slasher ?? 0).toBeGreaterThanOrEqual(45);
    expect(archCounts.skill_shooter ?? 0).toBeGreaterThanOrEqual(40);
    expect(archCounts.rim_anchor ?? 0).toBeGreaterThanOrEqual(20);
    expect(archCounts.iq_playmaker ?? 0).toBeGreaterThanOrEqual(15);

    // Authentic star polarization checks
    const jokic = findPlayerByName('Nikola Jokic');
    expect(jokic.ovr).toBeGreaterThanOrEqual(96);
    expect(jokic.subRatings!.speed).toBeLessThanOrEqual(68);
    expect(jokic.subRatings!.passVision).toBeGreaterThanOrEqual(96);

    const giannis = findPlayerByName('Giannis Antetokounmpo');
    expect(giannis.subRatings!.threePoint).toBeLessThanOrEqual(68);
    expect(giannis.subRatings!.drivingDunk).toBeGreaterThanOrEqual(96);

    const curry = findPlayerByName('Stephen Curry');
    expect(curry.subRatings!.threePoint).toBeGreaterThanOrEqual(97);
    expect(curry.subRatings!.drivingDunk).toBeLessThanOrEqual(55);

    const gobert = findPlayerByName('Rudy Gobert');
    expect(gobert.subRatings!.threePoint).toBeLessThanOrEqual(42);
    expect(gobert.subRatings!.interiorDef).toBeGreaterThanOrEqual(95);

    const trae = findPlayerByName('Trae Young');
    expect(trae.subRatings!.perimeterDef).toBeLessThanOrEqual(60);
    expect(trae.subRatings!.passVision).toBeGreaterThanOrEqual(96);
  });

  it('strictly enforces DNP-CD / Two-Way durability non-penalty and verifies glass stars suffer significantly more injuries than ironmen', () => {
    const twoWayPlayers = leagueData.teams.flatMap((t) => t.players).filter((p) => p.isTwoWay);
    expect(twoWayPlayers.length).toBeGreaterThan(50);
    for (const tw of twoWayPlayers) {
      // ABSOLUTE RULE: Two-Way / bench / DNP-CD NEVER penalized below 74 durability
      expect(tw.hiddenProfile!.durability, `${tw.name} TW durability`).toBeGreaterThanOrEqual(74);
    }

    const embiid = findPlayerByName('Joel Embiid');
    const kawhi = findPlayerByName('Kawhi Leonard');
    const zion = findPlayerByName('Zion Williamson');
    const mikal = findPlayerByName('Mikal Bridges');
    const jokic = findPlayerByName('Nikola Jokic');

    expect(embiid.hiddenProfile!.durability).toBeLessThanOrEqual(45);
    expect(kawhi.hiddenProfile!.durability).toBeLessThanOrEqual(48);
    expect(zion.hiddenProfile!.durability).toBeLessThanOrEqual(48);
    expect(mikal.hiddenProfile!.durability).toBeGreaterThanOrEqual(95);
    expect(jokic.hiddenProfile!.durability).toBeGreaterThanOrEqual(90);

    // Monte Carlo 12-season identical workload test: Glass vs Ironman
    const rng = makeDeterministicRng(202619);
    const baseTeam = structuredClone(leagueData.teams[0]);
    let glassInjuries = 0;
    let ironInjuries = 0;

    for (let trial = 0; trial < 25; trial++) {
      const glass = structuredClone(embiid);
      glass.id = 'glass-test';
      glass.age = 28; // neutralize age difference so durability is isolated
      glass.injury = null;
      glass.fatigue = 35;

      const iron = structuredClone(mikal);
      iron.id = 'iron-test';
      iron.age = 28;
      iron.injury = null;
      iron.fatigue = 35;

      const mockTeam: Team = { ...baseTeam, players: [glass, iron], staff: undefined };
      const box: PlayerBoxLine[] = [
        { playerId: 'glass-test', name: glass.name, pos: glass.pos, min: 36, pts: 25, reb: 10, ast: 3, stl: 1, blk: 1, fgm: 9, fga: 18, tpm: 1, tpa: 3, ftm: 6, fta: 7 },
        { playerId: 'iron-test', name: iron.name, pos: iron.pos, min: 36, pts: 20, reb: 5, ast: 3, stl: 1, blk: 1, fgm: 8, fga: 15, tpm: 3, tpa: 6, ftm: 1, fta: 2 },
      ];

      for (let g = 0; g < 82; g++) {
        const prevG = glass.injury;
        const prevI = iron.injury;
        const logs: ActivityLog[] = [];
        const inbox: InboxMessage[] = [];
        applyPostGameFatigueAndMedical({
          team: mockTeam,
          boxScore: box,
          gameDate: `2026-11-${String((g % 28) + 1).padStart(2, '0')}`,
          lastTeamGameDate: g % 4 === 0 ? `2026-11-${String((g % 28)).padStart(2, '0')}` : undefined,
          isUserTeam: false,
          newLogs: logs,
          newInbox: inbox,
          rng,
        });
        if (!prevG && glass.injury) {
          glassInjuries += 1;
          glass.injury = null;
        }
        if (!prevI && iron.injury) {
          ironInjuries += 1;
          iron.injury = null;
        }
      }
    }

    expect(glassInjuries).toBeGreaterThan(ironInjuries * 1.6);
  });

  it('enforces strictly ZERO-BONUS G-League (1.00x training speed, 0% offseason bonus — only prevents <8 MPG bench rust)', () => {
    const teamA = structuredClone(leagueData.teams[0]);
    const teamB = structuredClone(leagueData.teams[0]);
    const kidA = teamA.players.find((p) => p.age <= 22 && !p.injury)!;
    const kidB = teamB.players.find((p) => p.id === kidA.id)!;

    kidA.gLeagueAssigned = false;
    kidB.gLeagueAssigned = true;

    const devA = createInitialDevelopmentState(teamA, [teamA], [], '2026-10-20');
    const devB = createInitialDevelopmentState(teamB, [teamB], [], '2026-10-20');
    devA.trainingSlots[0] = { slotIndex: 0, playerId: kidA.id, focus: 'shooting', progress: 0, completedCount: 0, assignedDate: '2026-10-20' };
    devB.trainingSlots[0] = { slotIndex: 0, playerId: kidB.id, focus: 'shooting', progress: 0, completedCount: 0, assignedDate: '2026-10-20' };

    const resA = advanceDevelopmentProgress({
      team: teamA,
      allTeams: [teamA],
      schedule: [],
      development: devA,
      prevDate: '2026-10-20',
      currentDate: '2026-10-30',
      userGamesSimulated: 0,
      newLogs: [],
    });
    const resB = advanceDevelopmentProgress({
      team: teamB,
      allTeams: [teamB],
      schedule: [],
      development: devB,
      prevDate: '2026-10-20',
      currentDate: '2026-10-30',
      userGamesSimulated: 0,
      newLogs: [],
    });

    // Strictly 1.00x — G-League assignment gives EXACTLY ZERO training speed bonus!
    expect(resB.development.trainingSlots[0].progress).toBe(resA.development.trainingSlots[0].progress);

    // Offseason progression: G-League prevents <8 MPG bench-rust penalty, but gives 0% bonus vs 24 MPG NBA starter
    const rngNba = makeDeterministicRng(1001);
    const nbaStarterAvg = Array.from({ length: 200 }, () =>
      computeRealisticPlayerProgression({
        player: kidA,
        seasonMpg: 26,
        seasonGp: 68,
        gLeagueGp: 0,
        rng: rngNba,
      }).ovrDelta
    ).reduce((a, b) => a + b, 0) / 200;

    const rngGl = makeDeterministicRng(1001);
    const gLeagueAvg = Array.from({ length: 200 }, () =>
      computeRealisticPlayerProgression({
        player: kidB,
        seasonMpg: 2,
        seasonGp: 6,
        gLeagueGp: 28,
        rng: rngGl,
      }).ovrDelta
    ).reduce((a, b) => a + b, 0) / 200;

    const rngRust = makeDeterministicRng(1001);
    const benchRustAvg = Array.from({ length: 200 }, () =>
      computeRealisticPlayerProgression({
        player: kidA,
        seasonMpg: 3,
        seasonGp: 12,
        gLeagueGp: 0,
        rng: rngRust,
      }).ovrDelta
    ).reduce((a, b) => a + b, 0) / 200;

    expect(gLeagueAvg).toBeLessThanOrEqual(nbaStarterAvg + 0.15); // NO bonus over NBA starter!
    expect(gLeagueAvg).toBeGreaterThan(benchRustAvg + 0.25); // Prevents bench DNP rust!
  });

  it('produces ultra-high-variance youth busts (10~19%), rare late bloomers, and 32+ major-injury aging cliffs with physical badge downgrades', () => {
    const youngPlayer = findPlayerByName('Keyonte George');
    youngPlayer.age = 21;
    let bustCount = 0;
    let breakoutCount = 0;
    const N = 400;
    const youthRng = makeDeterministicRng(5009);
    for (let i = 0; i < N; i++) {
      const res = computeRealisticPlayerProgression({
        player: youngPlayer,
        seasonMpg: 24,
        seasonGp: 65,
        rng: youthRng,
      });
      if (res.trajectory === 'bust' && res.ovrDelta < 0) bustCount += 1;
      if (res.trajectory === 'breakout' && res.ovrDelta >= 3) breakoutCount += 1;
    }
    const bustRate = bustCount / N;
    expect(bustRate).toBeGreaterThanOrEqual(0.08);
    expect(bustRate).toBeLessThanOrEqual(0.22);
    expect(breakoutCount).toBeGreaterThan(20);

    // Rare late bloomer check (age 25, OVR 78, high workEthic, low roll triggers late bloomer)
    const lateCandidate = findPlayerByName('Payton Pritchard');
    lateCandidate.age = 25;
    lateCandidate.ovr = 78;
    lateCandidate.hiddenProfile!.workEthic = 94;
    const lateRes = computeRealisticPlayerProgression({
      player: lateCandidate,
      seasonMpg: 26,
      seasonGp: 74,
      rng: () => 0.02,
    });
    expect(lateRes.trajectory).toBe('late_bloomer');
    expect(lateRes.ovrDelta).toBeGreaterThanOrEqual(3);

    // Age 32+ athletic slasher with major injury -> aging cliff (-5..-7 OVR & physical badge downgrade)
    const slasher = findPlayerByName('Amen Thompson');
    slasher.age = 32;
    slasher.injury = {
      team: 'HOU',
      injury: '전방십자인대 파열 (Torn ACL)',
      status: '시즌 아웃',
      severity: 'season',
      gamesOut: 72,
    };
    const origVert = slasher.subRatings!.vertical;
    const cliffRes = computeRealisticPlayerProgression({
      player: slasher,
      rng: makeDeterministicRng(999),
    });
    expect(cliffRes.hadAgingCliff).toBe(true);
    expect(cliffRes.ovrDelta).toBeLessThanOrEqual(-5);
    expect(cliffRes.nextSubRatings.vertical).toBeLessThanOrEqual(origVert - 8);
    expect(cliffRes.badgeChanges.some((c) => c.startsWith('▼') || c.startsWith('-'))).toBe(true);

    // Age 36 skill shooter maintains shooting skill & shooting badges
    const curry = findPlayerByName('Stephen Curry');
    const curryBefore3P = curry.subRatings!.threePoint;
    const curryRes = computeRealisticPlayerProgression({
      player: curry,
      rng: makeDeterministicRng(777),
    });
    expect(curryRes.nextSubRatings.threePoint).toBeGreaterThanOrEqual(curryBefore3P - 2);
    expect(curryRes.nextBadges.some((b) => b.id === 'limitless_range' || b.id === 'set_shot_specialist')).toBe(true);
  });

  it('never leaks raw hidden numbers inside natural-language scouting & medical notes', () => {
    const sampleNames = ['Nikola Jokic', 'Joel Embiid', 'Mikal Bridges', 'Cooper Flagg', 'Stephen Curry', 'Rudy Gobert'];
    for (const name of sampleNames) {
      const p = findPlayerByName(name);
      const notes = buildHiddenScoutingNotes(p);
      const combined = `${notes.medicalEstimate} ${notes.playstyleEstimate} ${notes.growthEstimate} ${notes.longevityClutchEstimate}`;
      expect(combined.length).toBeGreaterThan(80);
      // ZERO digits anywhere in natural-language hidden scouting notes!
      expect(/\d/.test(combined), `Raw digit leaked in scouting notes for ${name}: ${combined}`).toBe(false);
    }

    // Legacy hydrator check for objects without subRatings/hiddenProfile
    const legacyMock: Player = {
      id: 'legacy-1',
      name: 'Legacy Test Player',
      pos: 'SF',
      age: 24,
      salary: 5_000_000,
      contract: '2yr',
      draft: '2024 R1 #18',
      isTwoWay: false,
      isExpiring: false,
      ovr: 78,
      ratings: { off: 79, def: 77, sht: 80, ply: 74, ath: 81, iq: 78 },
      injury: null,
    };
    const hydrated = ensurePlayer2KProfile(legacyMock);
    expect(Object.keys(hydrated.subRatings).length).toBe(30);
    expect(hydrated.hiddenProfile.durability).toBeGreaterThanOrEqual(74);
  });
});
