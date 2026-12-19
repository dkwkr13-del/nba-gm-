import type {
  CBAConfig,
  CommissionerPlayerEdit,
  CustomProspectDraftInput,
  DraftProspect,
  FreeAgent,
  Player,
  PlayerRatings,
  Team,
} from '../../types/game';
import { computeTeamOvr, formatMillionsShort } from '../../utils/format';
import { ensurePlayer2KProfile, evaluateBadges } from '../match/badgeEngine';

export function computeOvrFromRatings(r: PlayerRatings): number {
  const weighted = r.off * 0.22 + r.def * 0.18 + r.sht * 0.18 + r.ply * 0.14 + r.ath * 0.14 + r.iq * 0.14;
  return Math.max(55, Math.min(99, Math.round(weighted)));
}

function normalizeContractWithNtc(contract: string, hasNtc: boolean): string {
  const cleaned = contract.replace(/\s*\(?\bNTC\b\)?/gi, '').replace(/\s{2,}/g, ' ').trim();
  if (!hasNtc) return cleaned || '1yr';
  return cleaned ? `${cleaned} (NTC)` : '1yr (NTC)';
}

function recalcTeamPayroll(team: Team): number {
  const activePayroll = team.players.filter((p) => !p.isTwoWay).reduce((sum, p) => sum + p.salary, 0);
  return Math.max(0, activePayroll + (team.deadCap ?? 0));
}

/**
 * Pure Commissioner God Mode player editor:
 * Updates ratings, OVR, salary, contract (including NTC), injury/fatigue, hidden profile, and optionally transfers player to another team.
 */
export function applyCommissionerPlayerEdit(params: {
  teams: Team[];
  playerId: string;
  edit: CommissionerPlayerEdit;
  season: string;
  currentDate: string;
}): { teams: Team[]; updatedPlayer: Player | null; fromTeamAbbr: string; toTeamAbbr: string; movedTeam: boolean } {
  const nextTeams = structuredClone(params.teams);
  let srcTeam: Team | null = null;
  let playerIdx = -1;

  for (const t of nextTeams) {
    const idx = t.players.findIndex((p) => p.id === params.playerId);
    if (idx >= 0) {
      srcTeam = t;
      playerIdx = idx;
      break;
    }
  }
  if (!srcTeam || playerIdx < 0) {
    return { teams: nextTeams, updatedPlayer: null, fromTeamAbbr: '', toTeamAbbr: '', movedTeam: false };
  }

  const orig = srcTeam.players[playerIdx];
  const destTeam = nextTeams.find((t) => t.id === params.edit.teamId) ?? srcTeam;
  const movedTeam = destTeam.id !== srcTeam.id;

  const clampR = (v: number) => Math.max(40, Math.min(99, Math.round(v)));
  const ratings: PlayerRatings = {
    off: clampR(params.edit.ratings.off),
    def: clampR(params.edit.ratings.def),
    sht: clampR(params.edit.ratings.sht),
    ply: clampR(params.edit.ratings.ply),
    ath: clampR(params.edit.ratings.ath),
    iq: clampR(params.edit.ratings.iq),
  };

  const salary = Math.max(580_000, Math.min(85_000_000, Math.round(params.edit.salary)));
  const contract = normalizeContractWithNtc(params.edit.contract, params.edit.hasNtc);

  let nextInjury = orig.injury;
  if (params.edit.clearInjury) {
    nextInjury = null;
  } else if (params.edit.customInjury) {
    const gamesOut = Math.max(1, Math.min(82, Math.round(params.edit.customInjury.gamesOut)));
    nextInjury = {
      team: destTeam.abbr,
      injury: params.edit.customInjury.injury.trim() || '커미셔너 지정 부상',
      status:
        params.edit.customInjury.severity === 'season'
          ? `시즌 아웃 (Out for ${params.season})`
          : `${gamesOut}경기 결장 예정 · 표준 재활`,
      severity: params.edit.customInjury.severity,
      gamesOut,
      baseGamesOut: gamesOut,
      rehabProtocol: 'standard',
      reinjuryRiskBonus: 0,
    };
  }

  const base2K = ensurePlayer2KProfile(orig);
  const hpPatch = params.edit.hiddenProfile;
  const nextHiddenProfile = hpPatch
    ? {
        ...base2K.hiddenProfile,
        durability:
          hpPatch.durability !== undefined
            ? Math.max(35, Math.min(99, Math.round(hpPatch.durability)))
            : base2K.hiddenProfile.durability,
        injuryProneArea: hpPatch.injuryProneArea ?? base2K.hiddenProfile.injuryProneArea,
        potential:
          hpPatch.potential !== undefined
            ? Math.max(60, Math.min(99, Math.round(hpPatch.potential)))
            : base2K.hiddenProfile.potential,
        workEthic:
          hpPatch.workEthic !== undefined
            ? Math.max(45, Math.min(99, Math.round(hpPatch.workEthic)))
            : base2K.hiddenProfile.workEthic,
        peakAge:
          hpPatch.peakAge !== undefined
            ? Math.max(24, Math.min(33, Math.round(hpPatch.peakAge)))
            : base2K.hiddenProfile.peakAge,
        declineSlope:
          hpPatch.declineSlope !== undefined
            ? Math.max(0.6, Math.min(1.8, Number(hpPatch.declineSlope.toFixed(2))))
            : base2K.hiddenProfile.declineSlope,
        clutch:
          hpPatch.clutch !== undefined
            ? Math.max(40, Math.min(99, Math.round(hpPatch.clutch)))
            : base2K.hiddenProfile.clutch,
      }
    : orig.hiddenProfile;

  const nextPos = params.edit.pos.trim() || orig.pos;
  const nextBadges =
    hpPatch && orig.subRatings && nextHiddenProfile
      ? evaluateBadges(orig.subRatings, nextHiddenProfile.tendencies, nextHiddenProfile, nextPos)
      : orig.badges;

  const updated: Player = {
    ...orig,
    name: params.edit.name.trim() || orig.name,
    pos: nextPos,
    age: Math.max(18, Math.min(46, Math.round(params.edit.age))),
    ovr: Math.max(55, Math.min(99, Math.round(params.edit.ovr))),
    ratings,
    badges: nextBadges,
    hiddenProfile: nextHiddenProfile,
    salary,
    contract,
    isExpiring: params.edit.isExpiring,
    isTwoWay: params.edit.isTwoWay,
    fatigue: Math.max(0, Math.min(100, Math.round(params.edit.fatigue))),
    injury: nextInjury,
  };

  if (movedTeam) {
    updated.contractHistory = [
      {
        season: params.season,
        date: params.currentDate,
        teamAbbr: destTeam.abbr,
        type: 'trade',
        summary: `[God Mode 이적] ${srcTeam.abbr} → ${destTeam.abbr} (${formatMillionsShort(salary)} · ${contract})`,
        annualSalary: salary,
      },
      ...(updated.contractHistory ?? []),
    ];
    srcTeam.players.splice(playerIdx, 1);
    if (srcTeam.starterIds) {
      srcTeam.starterIds = srcTeam.starterIds.filter((id) => id !== updated.id);
    }
    destTeam.players.push(updated);
    srcTeam.payroll = recalcTeamPayroll(srcTeam);
    srcTeam.teamOvr = computeTeamOvr(srcTeam.players);
    destTeam.payroll = recalcTeamPayroll(destTeam);
    destTeam.teamOvr = computeTeamOvr(destTeam.players);
  } else {
    srcTeam.players[playerIdx] = updated;
    srcTeam.payroll = recalcTeamPayroll(srcTeam);
    srcTeam.teamOvr = computeTeamOvr(srcTeam.players);
  }

  return {
    teams: nextTeams,
    updatedPlayer: updated,
    fromTeamAbbr: srcTeam.abbr,
    toTeamAbbr: destTeam.abbr,
    movedTeam,
  };
}

export const CUSTOM_PROSPECT_TEMPLATES: Record<
  'korean_pg' | 'unicorn_c' | 'two_way_wing',
  Omit<CustomProspectDraftInput, 'destination' | 'targetTeamId' | 'targetDraftRank'>
> = {
  korean_pg: {
    name: '김태윤 (Taeyoon Kim)',
    pos: 'PG',
    age: 19,
    origin: '대한민국 · KBL / 연세대',
    measurements: '6\'4" · 윙스팬 6\'8" · 194 lbs',
    archetype: '엘리트 딥 3PT 플레이메이커',
    potentialLabel: 'Generational',
    summary: '초장거리 풀업 3점과 픽앤롤 시야를 겸비한 아시아 역대급 프랜차이즈 가드 유망주.',
    ovr: 82,
    potential: 96,
    ratings: { off: 85, def: 77, sht: 91, ply: 89, ath: 81, iq: 88 },
  },
  unicorn_c: {
    name: '빅터 노비츠키 (Viktor Novitzki)',
    pos: 'C',
    age: 19,
    origin: '독일 · 유로리그 (ALBA)',
    measurements: '7\'4" · 윙스팬 7\'10" · 232 lbs',
    archetype: '세대교체 림 프로텍터 스트레치 빅',
    potentialLabel: 'Generational',
    summary: '압도적 윙스팬으로 림을 봉쇄하면서 외곽 3점슛과 드리블 돌파까지 구사하는 유니콘 센터.',
    ovr: 83,
    potential: 97,
    ratings: { off: 82, def: 90, sht: 84, ply: 76, ath: 85, iq: 84 },
  },
  two_way_wing: {
    name: '마커스 스털링 (Marcus Sterling)',
    pos: 'SF',
    age: 20,
    origin: '미국 · Duke (NCAA)',
    measurements: '6\'8" · 윙스팬 7\'1" · 220 lbs',
    archetype: '투웨이 락다운 슬래셔 윙',
    potentialLabel: 'All-NBA',
    summary: '1~4번 전 포지션 스위치 수비와 폭발적인 트랜지션 덩크를 겸비한 즉시전력 윙.',
    ovr: 80,
    potential: 93,
    ratings: { off: 80, def: 87, sht: 79, ply: 74, ath: 90, iq: 80 },
  },
};

export function createCustomProspectObject(input: CustomProspectDraftInput, idSuffix?: string): DraftProspect {
  const clampR = (v: number) => Math.max(45, Math.min(99, Math.round(v)));
  const ratings: PlayerRatings = {
    off: clampR(input.ratings.off),
    def: clampR(input.ratings.def),
    sht: clampR(input.ratings.sht),
    ply: clampR(input.ratings.ply),
    ath: clampR(input.ratings.ath),
    iq: clampR(input.ratings.iq),
  };
  const ovr = Math.max(60, Math.min(96, Math.round(input.ovr)));
  const potential = Math.max(ovr, Math.min(99, Math.round(input.potential)));

  return {
    id: `custom-prospect-${idSuffix ?? Date.now()}`,
    rank: Math.max(1, Math.round(input.targetDraftRank ?? 1)),
    name: input.name.trim() || '커스텀 유망주',
    pos: input.pos.trim() || 'SF',
    age: Math.max(18, Math.min(25, Math.round(input.age))),
    measurements: input.measurements.trim() || '6\'6" · 윙스팬 6\'10" · 210 lbs',
    origin: input.origin.trim() || '커스텀 아카데미',
    archetype: input.archetype.trim() || '올라운드 투웨이 유망주',
    potentialLabel: input.potentialLabel.trim() || 'All-Star',
    summary: input.summary.trim() || '커미셔너 God Mode에서 직접 생성된 커스텀 유망주입니다.',
    ovr,
    potential,
    ratings,
  };
}

export function insertCustomProspectIntoDraftClass(
  draftClass: DraftProspect[],
  prospect: DraftProspect,
  targetRank = 1
): DraftProspect[] {
  const next = structuredClone(draftClass);
  const insertIdx = Math.max(0, Math.min(next.length, Math.round(targetRank) - 1));
  next.splice(insertIdx, 0, prospect);
  return next.map((p, idx) => ({ ...p, rank: idx + 1 }));
}

export function customProspectToFreeAgent(prospect: DraftProspect, draftYear: number): FreeAgent {
  const askingSalary = Math.max(2_500_000, Math.round((prospect.ovr - 66) * 1_650_000));
  return {
    id: `fa-${prospect.id}`,
    name: prospect.name,
    pos: prospect.pos,
    age: prospect.age,
    expectedDeal: `3yr / ${formatMillionsShort(askingSalary * 3)}`,
    askingSalary,
    draft: `${draftYear} Custom FA`,
    note: `${prospect.archetype} · ${prospect.summary}`,
    ovr: prospect.ovr,
    ratings: { ...prospect.ratings },
    birdRights: 'none',
    capHold: 0,
  };
}

/**
 * Pure Commissioner CBA Cap & Apron editor.
 * Guarantees strict ascending order: salaryFloor < salaryCap < luxuryTax < firstApron < secondApron.
 */
export function applyCommissionerCbaEdit(
  cba: CBAConfig,
  patch: Partial<Pick<CBAConfig, 'salaryCap' | 'luxuryTax' | 'firstApron' | 'secondApron'>>
): CBAConfig {
  const salaryCap = Math.max(100_000_000, Math.min(350_000_000, Math.round(patch.salaryCap ?? cba.salaryCap)));
  const salaryFloor = Math.round(salaryCap * 0.9);
  const luxuryTax = Math.max(salaryCap + 10_000_000, Math.round(patch.luxuryTax ?? cba.luxuryTax));
  const firstApron = Math.max(luxuryTax + 5_000_000, Math.round(patch.firstApron ?? cba.firstApron));
  const secondApron = Math.max(firstApron + 5_000_000, Math.round(patch.secondApron ?? cba.secondApron));

  const scale = salaryCap / Math.max(1, cba.salaryCap);
  return {
    ...cba,
    salaryFloor,
    salaryCap,
    luxuryTax,
    firstApron,
    secondApron,
    nonTaxMle: Math.round(cba.nonTaxMle * scale),
    taxMle: Math.round(cba.taxMle * scale),
    roomMle: Math.round(cba.roomMle * scale),
    bae: Math.round(cba.bae * scale),
  };
}

export function healAllPlayersOnTeam(teams: Team[], teamId: string): { teams: Team[]; healedCount: number } {
  const next = structuredClone(teams);
  const team = next.find((t) => t.id === teamId);
  if (!team) return { teams: next, healedCount: 0 };
  let healedCount = 0;
  for (const p of team.players) {
    if (p.injury) {
      p.injury = null;
      healedCount += 1;
    }
    p.fatigue = 0;
    p.minuteCapGames = 0;
  }
  return { teams: next, healedCount };
}
