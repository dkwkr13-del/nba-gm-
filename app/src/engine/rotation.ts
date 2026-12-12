import type { Player, Team } from '../types/game';
import { getGLeagueAdaptationMultiplier } from './analyticsDevEngine';
import { computeTeamStaffSynergy } from './frontOfficeEngine';
import { shouldRestPlayerForGame } from './medicalEngine';
import { computeChemistryMatchModifier } from './narrativeEngine';

export function getAvailableRotation(team: Team, isB2B: boolean, isPlayoff: boolean): Player[] {
  const nbaActive = team.players.filter((p) => !p.gLeagueAssigned);
  const basePool = nbaActive.length >= 8 ? nbaActive : team.players;
  const available = basePool.filter((p) => !shouldRestPlayerForGame(p, isB2B, isPlayoff).resting);
  const healthyFallback = basePool.filter((p) => !p.injury || p.injury.gamesOut <= 0);
  const pool = available.length >= 8 ? available : healthyFallback.length >= 8 ? healthyFallback : basePool;
  const starterSet = new Set(team.starterIds ?? []);
  return [...pool]
    .sort((a, b) => {
      const aStart = starterSet.has(a.id) ? 0 : 1;
      const bStart = starterSet.has(b.id) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return Number(a.isTwoWay) - Number(b.isTwoWay) || b.ovr - a.ovr;
    })
    .slice(0, 10);
}

export function computeTeamStrength(team: Team, rotation: Player[], isHome: boolean): { off: number; def: number; paceDelta: number } {
  const top8 = rotation.slice(0, 8);
  const weights = [0.22, 0.18, 0.15, 0.13, 0.11, 0.08, 0.07, 0.06];
  let off = 0;
  let def = 0;
  let paceDelta = 0;
  top8.forEach((p, idx) => {
    const w = weights[idx] ?? 0.05;
    const fat = p.fatigue ?? 0;
    const fatPenalty = fat >= 85 ? 3.2 : fat >= 72 ? 1.5 : 0;
    const adaptMult = getGLeagueAdaptationMultiplier(p);
    off += Math.max(45, ((p.ratings.off * 0.55 + p.ratings.sht * 0.25 + p.ratings.ply * 0.2) * adaptMult) - fatPenalty) * w;
    def += Math.max(45, ((p.ratings.def * 0.65 + p.ratings.ath * 0.2 + p.ratings.iq * 0.15) * adaptMult) - fatPenalty) * w;
  });

  // Coach archetype micro-modifiers
  if (team.coach.archetype === 'Offensive Guru') off += 1.4;
  if (team.coach.archetype === 'Defensive Mastermind') def += 1.5;
  if (team.coach.archetype === 'Analytics Disciple') {
    off += 0.8;
    def += 0.6;
  }
  if (team.coach.archetype === 'System Coach') {
    off += 0.7;
    def += 0.7;
  }

  // Front Office coaching staff synergy (Head Coach rating + OC/DC bonuses)
  if (team.staff || team.coach.rating) {
    const syn = computeTeamStaffSynergy(team);
    off += syn.offBonus * 0.65;
    def += syn.defBonus * 0.65;
  }

  // Phase 8C: Locker-room chemistry efficiency modifier (§49)
  if (team.chemistry !== undefined) {
    const chemMod = computeChemistryMatchModifier(team);
    off += chemMod.offDelta;
    def += chemMod.defDelta;
  }

  // User tactics modifiers
  const tac = team.tactics;
  if (tac) {
    if (tac.offense === 'pace_space') {
      off += 1.4;
      def -= 0.7;
      paceDelta += 2.2;
    } else if (tac.offense === 'motion') {
      off += 0.9;
      def += 0.2;
    } else if (tac.offense === 'paint_attack') {
      off += 1.0;
      paceDelta -= 1.2;
    }

    if (tac.defense === 'switch_all') {
      def += 1.2;
    } else if (tac.defense === 'drop') {
      def += 0.8;
      paceDelta -= 1.0;
    } else if (tac.defense === 'press') {
      def += 1.5;
      off -= 0.5;
      paceDelta += 2.5;
    }

    if (tac.pace === 'fast') paceDelta += 3.0;
    if (tac.pace === 'slow') paceDelta -= 3.0;
  }

  if (isHome) {
    off += 1.4;
    def += 1.0;
  }
  return { off, def, paceDelta };
}
