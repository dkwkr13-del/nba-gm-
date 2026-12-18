/**
 * Phase 25 · 2023~2026 NBA CBA 정밀 규정 엔진
 *
 * 포함 규정:
 *  1) 트레이드 제한: 신규 FA 12월 15일 락 · 버드권 20%+ 인상 1월 15일 락 · 트레이드 영입 후 60일 합산 금지 · 연장 6개월 락
 *  2) 리피터 사치세: 최근 4시즌 중 3시즌 이상 사치세 납부 구단에만 실제 리피터 세율 적용
 *  3) 2nd Apron 7년 뒤 1라운드 픽 자동 동결(Frozen) & 5년 중 3회 초과 시 1라운드 최하위(#30) 강등 / 4년 중 3회 미만 시 해제
 *  4) 공식 연차(YOS) 기반 맥스 연봉 (0~6년 25% · 7~9년 30% · 10년+ 35%) + 로즈 룰(30%) · 슈퍼맥스 DVPE(35%) 수상 자격 연동
 *  5) 65경기 × 20분 이상 출전 어워드 자격 규정 (15~19분 출전 최대 2경기 인정)
 */
import type {
  CBAConfig,
  FaExceptionType,
  FreeAgent,
  Player,
  PlayerAccolade,
  PlayerSeasonStats,
  PlayerTradeRestriction,
  Team,
  TeamCbaHistory,
} from '../types/game';

/** YYYY-MM-DD 문자열에 N일을 더한다 (UTC 기준, 타임존 오차 없음) */
export function addCalendarDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** 신규 FA 계약 시 2023~26 CBA 트레이드 제한 생성 (Dec 15 / Jan 15 / 3개월 중 늦은 날짜) */
export function buildFaTradeRestriction(params: {
  signedDate: string;
  seasonStartYear: number;
  exceptionUsed: FaExceptionType;
  prevSalary?: number;
  newSalary: number;
  teamOverCap: boolean;
}): PlayerTradeRestriction {
  const { signedDate, seasonStartYear, exceptionUsed, prevSalary, newSalary, teamOverCap } = params;
  const plus90 = addCalendarDays(signedDate, 90);
  const isBirdRaiseOver20 =
    teamOverCap &&
    (exceptionUsed === 'full_bird' || exceptionUsed === 'early_bird') &&
    prevSalary !== undefined &&
    prevSalary > 0 &&
    newSalary >= prevSalary * 1.2;

  if (isBirdRaiseOver20) {
    const jan15 = `${seasonStartYear + 1}-01-15`;
    const untilDate = plus90 > jan15 ? plus90 : jan15;
    return {
      kind: 'bird_jan15',
      untilDate,
      reason: `버드권 20%+ 인상 재계약 (1월 15일 룰 · ${untilDate} 이후 트레이드 가능)`,
    };
  }

  const dec15 = `${seasonStartYear}-12-15`;
  const untilDate = plus90 > dec15 ? plus90 : dec15;
  return {
    kind: 'fa_dec15',
    untilDate,
    reason: `신규 FA 계약 제한 (12월 15일 룰 · ${untilDate} 이후 트레이드 가능)`,
  };
}

/** 트레이드 영입 선수 60일 연봉 합산(Aggregation) 금지 제한 (단독 트레이드는 허용) */
export function buildAcquiredAggregationRestriction(acquiredDate: string): PlayerTradeRestriction {
  const untilDate = addCalendarDays(acquiredDate, 60);
  return {
    kind: 'recent_trade_agg',
    untilDate,
    reason: `최근 트레이드 영입 60일 합산 제한 (${untilDate}까지 2인 이상 연봉 합산 불가 · 단독 송출만 가능)`,
    aggregationOnly: true,
  };
}

/** 베테랑/루키 사전 연장 계약 체결 후 6개월(180일) 트레이드 제한 */
export function buildExtensionTradeRestriction(signedDate: string): PlayerTradeRestriction {
  const untilDate = addCalendarDays(signedDate, 180);
  return {
    kind: 'extension_6mo',
    untilDate,
    reason: `사전 연장 계약 6개월 트레이드 제한 (${untilDate} 이후 가능)`,
  };
}

/** 현재 날짜 기준으로 유효한 트레이드 제한이 남아있으면 반환, 해제됐으면 null */
export function getActiveTradeRestriction(
  player: Pick<Player, 'tradeRestriction'>,
  currentDate: string
): PlayerTradeRestriction | null {
  const r = player.tradeRestriction;
  if (!r || !r.untilDate) return null;
  return currentDate < r.untilDate ? r : null;
}

/** UI 배지용 짧은 한국어 라벨 */
export function formatTradeRestrictionBadge(r: PlayerTradeRestriction): string {
  if (r.kind === 'bird_jan15') return `1/15 락`;
  if (r.kind === 'fa_dec15') return `12/15 락`;
  if (r.kind === 'extension_6mo') return `연장 6M 락`;
  return `60일 합산금지`;
}

// ============================================================================
// 2. 리피터 사치세 (최근 4년 중 3년) & 2nd Apron 7년 뒤 1R 픽 동결 / 30순위 강등
// ============================================================================

/**
 * 2026-27 개막 시점 기준 실제 NBA 구단별 2022-23 ~ 2025-26 사치세·2nd Apron 이력.
 * leagueData.json의 실제 동결 픽(BOS/MIN/PHX 2032, CLE 2033)과 정확히 일치한다.
 */
const INITIAL_REAL_CBA_HISTORY: Record<string, TeamCbaHistory> = {
  BOS: {
    taxpayerSeasons: [2022, 2023, 2024, 2025],
    secondApronSeasons: [2024],
    frozenFirstRoundPicks: [{ year: 2032, frozenAtSeason: 2024, movedToEndOfFirstRound: false }],
  },
  PHX: {
    taxpayerSeasons: [2023, 2024, 2025],
    secondApronSeasons: [2024],
    frozenFirstRoundPicks: [{ year: 2032, frozenAtSeason: 2024, movedToEndOfFirstRound: false }],
  },
  MIN: {
    taxpayerSeasons: [2024, 2025],
    secondApronSeasons: [2024],
    frozenFirstRoundPicks: [{ year: 2032, frozenAtSeason: 2024, movedToEndOfFirstRound: false }],
  },
  CLE: {
    taxpayerSeasons: [2024, 2025],
    secondApronSeasons: [2025],
    frozenFirstRoundPicks: [{ year: 2033, frozenAtSeason: 2025, movedToEndOfFirstRound: false }],
  },
  GSW: { taxpayerSeasons: [2022, 2023, 2024, 2025], secondApronSeasons: [] },
  MIL: { taxpayerSeasons: [2022, 2023, 2024], secondApronSeasons: [2024] },
  DEN: { taxpayerSeasons: [2023, 2024, 2025], secondApronSeasons: [] },
  LAL: { taxpayerSeasons: [2023, 2024, 2025], secondApronSeasons: [] },
  LAC: { taxpayerSeasons: [2022, 2023, 2024], secondApronSeasons: [] },
  NYK: { taxpayerSeasons: [2024, 2025], secondApronSeasons: [] },
  MIA: { taxpayerSeasons: [2023, 2024], secondApronSeasons: [] },
  PHI: { taxpayerSeasons: [2023, 2024], secondApronSeasons: [] },
  DAL: { taxpayerSeasons: [2022, 2024], secondApronSeasons: [] },
  OKC: { taxpayerSeasons: [2025], secondApronSeasons: [] },
  ORL: { taxpayerSeasons: [2025], secondApronSeasons: [] },
  IND: { taxpayerSeasons: [2025], secondApronSeasons: [] },
};

export function getTeamCbaHistory(team: Pick<Team, 'id' | 'cbaHistory'>): TeamCbaHistory {
  if (team.cbaHistory) {
    return {
      taxpayerSeasons: [...team.cbaHistory.taxpayerSeasons],
      secondApronSeasons: [...team.cbaHistory.secondApronSeasons],
      frozenFirstRoundPicks: (team.cbaHistory.frozenFirstRoundPicks ?? []).map((f) => ({ ...f })),
    };
  }
  const base = INITIAL_REAL_CBA_HISTORY[team.id];
  if (base) {
    return {
      taxpayerSeasons: [...base.taxpayerSeasons],
      secondApronSeasons: [...base.secondApronSeasons],
      frozenFirstRoundPicks: (base.frozenFirstRoundPicks ?? []).map((f) => ({ ...f })),
    };
  }
  return { taxpayerSeasons: [], secondApronSeasons: [], frozenFirstRoundPicks: [] };
}

/** 최근 4개 직전 시즌([y-4 .. y-1]) 중 사치세 납부 횟수 */
export function countTaxpayerSeasonsLast4(
  team: Pick<Team, 'id' | 'cbaHistory'>,
  currentSeasonStartYear = 2026
): number {
  const hist = getTeamCbaHistory(team);
  return hist.taxpayerSeasons.filter(
    (y) => y >= currentSeasonStartYear - 4 && y <= currentSeasonStartYear - 1
  ).length;
}

/** NBA CBA 실제 리피터 사치세 판정: 최근 4개 직전 시즌 중 3시즌 이상 사치세 납부 */
export function isRepeaterTaxpayer(
  team: Pick<Team, 'id' | 'cbaHistory'>,
  currentSeasonStartYear = 2026
): boolean {
  return countTaxpayerSeasonsLast4(team, currentSeasonStartYear) >= 3;
}

/** 최근 5시즌([y-4 .. y]) 내 2nd Apron 초과 횟수 */
export function countSecondApronSeasonsLast5(
  team: Pick<Team, 'id' | 'cbaHistory'>,
  currentSeasonStartYear = 2026
): number {
  const hist = getTeamCbaHistory(team);
  return hist.secondApronSeasons.filter(
    (y) => y >= currentSeasonStartYear - 4 && y <= currentSeasonStartYear
  ).length;
}

/**
 * 시즌 종료 롤오버 시 구단의 사치세·2nd Apron 이력을 갱신하고
 * 7년 뒤 1라운드 픽 자동 동결 / 5년 중 3회 초과 시 30순위 강등 / 4년 중 3회 미만 시 해제를 처리한다.
 */
export function advanceTeamCbaHistoryOnRollover(params: {
  team: Team;
  endingSeasonStartYear: number;
  cba: CBAConfig;
}): { cbaHistory: TeamCbaHistory; firstRound: Record<string, string>; events: string[] } {
  const { team, endingSeasonStartYear, cba } = params;
  const hist = getTeamCbaHistory(team);
  const firstRound = { ...team.picks.firstRound };
  const events: string[] = [];

  const paidTax = team.payroll > cba.luxuryTax;
  const over2nd = team.payroll > cba.secondApron;

  if (paidTax && !hist.taxpayerSeasons.includes(endingSeasonStartYear)) {
    hist.taxpayerSeasons.push(endingSeasonStartYear);
  }
  if (over2nd && !hist.secondApronSeasons.includes(endingSeasonStartYear)) {
    hist.secondApronSeasons.push(endingSeasonStartYear);
  }

  const frozenList = hist.frozenFirstRoundPicks ?? [];

  // 1) 2nd Apron 초과 마감 → 7년 뒤 자팀 1라운드 픽 자동 동결
  if (over2nd) {
    const freezeYear = endingSeasonStartYear + 7;
    const yrStr = String(freezeYear);
    const curDesc = firstRound[yrStr] ?? 'Own 1R';
    if (!frozenList.some((f) => f.year === freezeYear)) {
      frozenList.push({
        year: freezeYear,
        frozenAtSeason: endingSeasonStartYear,
        movedToEndOfFirstRound: false,
      });
      if (!curDesc.toLowerCase().includes('frozen') && !curDesc.toLowerCase().startsWith('to ')) {
        firstRound[yrStr] = `${curDesc} (Frozen - 2nd Apron)`;
      }
      events.push(
        `❄️ [${team.abbr}] 2nd Apron 초과 마감 → ${freezeYear}년 1라운드 픽 트레이드 동결(Frozen)`
      );
    }
  }

  // 2) 기존 동결 픽 평가: 5시즌 중 3회 초과 → 1라운드 최하위(#30) 강등 확정 / 4시즌 중 3회 미만 → 동결 해제
  const keptFrozen: NonNullable<TeamCbaHistory['frozenFirstRoundPicks']> = [];
  for (const entry of frozenList) {
    if (entry.year <= endingSeasonStartYear) continue; // 이미 지난 드래프트 정리

    const yrStr = String(entry.year);
    const breachesInWindow = hist.secondApronSeasons.filter(
      (y) => y >= entry.frozenAtSeason && y <= Math.min(endingSeasonStartYear, entry.frozenAtSeason + 4)
    ).length;

    if (!entry.movedToEndOfFirstRound && breachesInWindow >= 3) {
      entry.movedToEndOfFirstRound = true;
      const baseDesc = (firstRound[yrStr] ?? 'Own 1R').replace(/\s*\(Frozen[^)]*\)/gi, '').trim() || 'Own 1R';
      firstRound[yrStr] = `${baseDesc} (Frozen · 30순위 강등 확정)`;
      events.push(
        `🚨 [${team.abbr}] 5년 중 3회 2nd Apron 초과 → ${entry.year}년 1라운드 픽 30순위 강등 확정!`
      );
      keptFrozen.push(entry);
    } else if (
      !entry.movedToEndOfFirstRound &&
      endingSeasonStartYear - entry.frozenAtSeason >= 4 &&
      breachesInWindow <= 2
    ) {
      // 동결 이후 4시즌 중 3시즌 이상 2nd Apron 미만 유지 → 동결 해제!
      const cleaned = (firstRound[yrStr] ?? 'Own 1R').replace(/\s*\(Frozen[^)]*\)/gi, '').trim() || 'Own 1R';
      firstRound[yrStr] = cleaned;
      events.push(`🔓 [${team.abbr}] 2nd Apron 규정 준수(4년 중 3회 미만) → ${entry.year}년 1R 픽 동결 해제`);
    } else {
      keptFrozen.push(entry);
    }
  }

  hist.frozenFirstRoundPicks = keptFrozen;
  return { cbaHistory: hist, firstRound, events };
}

// ============================================================================
// 3. 연차(YOS) · 로즈 룰(30%) · 슈퍼맥스(DVPE 35%) 자격 엔진
// ============================================================================

/** 2026-27 개막 기준 최근 3시즌(2023-24 ~ 2025-26) 실제 NBA 어워드 수상자 시드 */
const REAL_RECENT_ACCOLADES_BY_NAME: Record<string, PlayerAccolade[]> = {
  'Shai Gilgeous-Alexander': [
    { seasonStartYear: 2023, type: 'all_nba_1' },
    { seasonStartYear: 2024, type: 'mvp' },
    { seasonStartYear: 2024, type: 'all_nba_1' },
    { seasonStartYear: 2025, type: 'all_nba_1' },
  ],
  'Nikola Jokic': [
    { seasonStartYear: 2023, type: 'mvp' },
    { seasonStartYear: 2023, type: 'all_nba_1' },
    { seasonStartYear: 2024, type: 'all_nba_1' },
    { seasonStartYear: 2025, type: 'all_nba_1' },
  ],
  'Giannis Antetokounmpo': [
    { seasonStartYear: 2023, type: 'all_nba_1' },
    { seasonStartYear: 2024, type: 'all_nba_1' },
    { seasonStartYear: 2025, type: 'all_nba_1' },
  ],
  'Luka Doncic': [
    { seasonStartYear: 2023, type: 'all_nba_1' },
    { seasonStartYear: 2025, type: 'all_nba_1' },
  ],
  'Jayson Tatum': [
    { seasonStartYear: 2023, type: 'all_nba_1' },
    { seasonStartYear: 2024, type: 'all_nba_1' },
  ],
  'Anthony Edwards': [
    { seasonStartYear: 2023, type: 'all_nba_2' },
    { seasonStartYear: 2024, type: 'all_nba_2' },
    { seasonStartYear: 2025, type: 'all_nba_1' },
  ],
  'Victor Wembanyama': [
    { seasonStartYear: 2023, type: 'roy' },
    { seasonStartYear: 2025, type: 'dpoy' },
    { seasonStartYear: 2025, type: 'all_nba_1' },
  ],
  'Jalen Brunson': [
    { seasonStartYear: 2023, type: 'all_nba_2' },
    { seasonStartYear: 2024, type: 'all_nba_2' },
  ],
  'Cade Cunningham': [
    { seasonStartYear: 2024, type: 'all_nba_3' },
    { seasonStartYear: 2025, type: 'all_nba_2' },
  ],
  'Evan Mobley': [
    { seasonStartYear: 2024, type: 'dpoy' },
    { seasonStartYear: 2024, type: 'all_nba_2' },
  ],
  'Jalen Williams': [{ seasonStartYear: 2024, type: 'all_nba_3' }],
  'Tyrese Haliburton': [
    { seasonStartYear: 2023, type: 'all_nba_3' },
    { seasonStartYear: 2024, type: 'all_nba_3' },
  ],
  'Donovan Mitchell': [{ seasonStartYear: 2024, type: 'all_nba_1' }],
  'Stephen Curry': [
    { seasonStartYear: 2023, type: 'all_nba_3' },
    { seasonStartYear: 2024, type: 'all_nba_2' },
  ],
  'LeBron James': [
    { seasonStartYear: 2023, type: 'all_nba_3' },
    { seasonStartYear: 2024, type: 'all_nba_2' },
  ],
  'Anthony Davis': [{ seasonStartYear: 2023, type: 'all_nba_2' }],
  'Kevin Durant': [{ seasonStartYear: 2023, type: 'all_nba_2' }],
  'Kawhi Leonard': [{ seasonStartYear: 2023, type: 'all_nba_2' }],
  'Devin Booker': [{ seasonStartYear: 2023, type: 'all_nba_3' }],
  'Domantas Sabonis': [{ seasonStartYear: 2023, type: 'all_nba_3' }],
  'Karl-Anthony Towns': [{ seasonStartYear: 2024, type: 'all_nba_3' }],
  'Rudy Gobert': [{ seasonStartYear: 2023, type: 'dpoy' }],
  'Jaren Jackson Jr.': [{ seasonStartYear: 2024, type: 'all_nba_3' }],
  'Paolo Banchero': [{ seasonStartYear: 2025, type: 'all_nba_3' }],
  'Chet Holmgren': [{ seasonStartYear: 2025, type: 'all_nba_3' }],
};

/** 2026-27 시점에 이미 루키 계약 이후 트레이드/FA로 팀을 옮겨 DVPE 자격이 소멸된 주요 베테랑 */
const NON_HOMEGROWN_VETS_2026 = new Set<string>([
  'Luka Doncic',
  'Kevin Durant',
  'Paul George',
  'Jimmy Butler',
  'Karl-Anthony Towns',
  'Donovan Mitchell',
  'Jalen Brunson',
  'Anthony Davis',
  'Kawhi Leonard',
  'Rudy Gobert',
  'Domantas Sabonis',
  'LeBron James',
  'James Harden',
  'Kyrie Irving',
  'Damian Lillard',
]);

/** 선수의 공식 NBA 연차(Years of Service)를 산출 (0 = 루키) */
export function getPlayerYos(
  player: Pick<Player | FreeAgent, 'age' | 'draft' | 'yos' | 'rookieMeta'>,
  currentSeasonStartYear = 2026
): number {
  if (typeof player.yos === 'number' && Number.isFinite(player.yos)) {
    return Math.max(0, Math.floor(player.yos));
  }
  if (player.rookieMeta && typeof player.rookieMeta.yearsPro === 'number') {
    return Math.max(0, Math.floor(player.rookieMeta.yearsPro));
  }
  const m = (player.draft ?? '').match(/\b(199\d|20[0-4]\d)\b/);
  if (m) {
    const draftYr = Number(m[1]);
    return Math.max(0, Math.min(24, currentSeasonStartYear - draftYr));
  }
  return Math.max(0, player.age - 21);
}

/** 선수의 누적 어워드 이력 (시뮬레이션 수상 + 실제 2023-25 시드 병합) */
export function getPlayerAccolades(
  player: Pick<Player | FreeAgent, 'name' | 'accolades'>
): PlayerAccolade[] {
  const base = REAL_RECENT_ACCOLADES_BY_NAME[player.name] ?? [];
  const dynamic = player.accolades ?? [];
  const seen = new Set<string>();
  const merged: PlayerAccolade[] = [];
  for (const a of [...base, ...dynamic]) {
    const key = `${a.seasonStartYear}:${a.type}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(a);
    }
  }
  return merged;
}

/**
 * NBA CBA 슈퍼맥스(DVPE 35%) / 로즈 룰(지정 루키 30%) 수상 요건 충족 여부:
 *  - 최근 3시즌 중 MVP 1회 이상, OR
 *  - 직전 시즌 All-NBA / DPOY 수상, OR
 *  - 최근 3시즌 중 2시즌 이상 All-NBA / DPOY 수상
 */
export function hasSupermaxOrRoseCriteria(
  player: Pick<Player | FreeAgent, 'name' | 'accolades'>,
  currentSeasonStartYear = 2026
): { qualified: boolean; reason: string | null } {
  const list = getPlayerAccolades(player);
  const recent = list.filter(
    (a) => a.seasonStartYear >= currentSeasonStartYear - 3 && a.seasonStartYear <= currentSeasonStartYear
  );
  if (recent.length === 0) return { qualified: false, reason: null };

  const mvp = recent.find((a) => a.type === 'mvp');
  if (mvp) {
    return { qualified: true, reason: `${mvp.seasonStartYear}-${String(mvp.seasonStartYear + 1).slice(2)} MVP 수상` };
  }

  const qualifyingAwards = recent.filter(
    (a) => a.type === 'dpoy' || a.type === 'all_nba_1' || a.type === 'all_nba_2' || a.type === 'all_nba_3'
  );
  const lastSeasonHit = qualifyingAwards.find(
    (a) => a.seasonStartYear === currentSeasonStartYear || a.seasonStartYear === currentSeasonStartYear - 1
  );
  if (lastSeasonHit) {
    const lbl = lastSeasonHit.type === 'dpoy' ? 'DPOY' : `All-NBA ${lastSeasonHit.type.slice(-1)}팀`;
    return {
      qualified: true,
      reason: `직전 시즌 ${lbl} 수상 (${lastSeasonHit.seasonStartYear}-${String(lastSeasonHit.seasonStartYear + 1).slice(2)})`,
    };
  }

  const distinctYears = new Set(qualifyingAwards.map((a) => a.seasonStartYear));
  if (distinctYears.size >= 2) {
    return { qualified: true, reason: `최근 3시즌 중 ${distinctYears.size}회 All-NBA/DPOY 수상` };
  }

  return { qualified: false, reason: null };
}

/** 해당 구단이 선수의 드래프트 원소속(또는 루키 계약 중 영입 구단)인지 판정 (DVPE 필수 조건) */
export function isHomegrownDvpeTeam(
  player: Pick<Player | FreeAgent, 'name' | 'dvpeEligibleTeamId'> & { contractHistory?: Player['contractHistory'] },
  teamId?: string | null
): boolean {
  if (!teamId) return false;
  if (player.dvpeEligibleTeamId !== undefined) {
    return player.dvpeEligibleTeamId === teamId;
  }
  if (NON_HOMEGROWN_VETS_2026.has(player.name)) return false;
  // 시뮬레이션 도중 베테랑 상태로 트레이드 이적했다면 DVPE 자격 소멸
  const tradedInGame = (player.contractHistory ?? []).some((h) => h.type === 'trade');
  return !tradedInGame;
}

export type MaxSalaryTierKind = '25_std' | '30_rose' | '30_std' | '35_supermax' | '35_vet';

export interface PlayerMaxSalaryEvaluation {
  yos: number;
  maxCapPct: 0.25 | 0.30 | 0.35;
  maxSalary: number;
  tier: MaxSalaryTierKind;
  label: string;
  supermaxEligible: boolean;
  roseRuleEligible: boolean;
  criteriaReason: string | null;
}

/**
 * NBA 공식 연차(YOS) + 어워드 수상 기반 맥스 연봉 상한 산출 (25% / 30% / 35%).
 */
export function evaluatePlayerMaxTier(params: {
  player: Pick<Player | FreeAgent, 'name' | 'age' | 'draft' | 'yos' | 'rookieMeta' | 'accolades' | 'dvpeEligibleTeamId'> & {
    contractHistory?: Player['contractHistory'];
  };
  cba: CBAConfig;
  currentSeasonStartYear?: number;
  teamId?: string | null;
  /** 연장 시작 연도처럼 미래 시점 연차로 평가할 때 사용 */
  yosOverride?: number;
  /** 원소속 재계약/연장 여부 (true일 때만 DVPE 35% 슈퍼맥스 허용) */
  isResigningWithCurrentTeam?: boolean;
}): PlayerMaxSalaryEvaluation {
  const {
    player,
    cba,
    currentSeasonStartYear = 2026,
    teamId = null,
    yosOverride,
    isResigningWithCurrentTeam = false,
  } = params;
  const yos = yosOverride ?? getPlayerYos(player, currentSeasonStartYear);
  const criteria = hasSupermaxOrRoseCriteria(player, currentSeasonStartYear);
  const homegrown = isResigningWithCurrentTeam && isHomegrownDvpeTeam(player, teamId);

  if (yos >= 10) {
    return {
      yos,
      maxCapPct: 0.35,
      maxSalary: Math.round(cba.salaryCap * 0.35),
      tier: '35_vet',
      label: `10년차+ 베테랑 맥스 (35% · ${yos}년차)`,
      supermaxEligible: false,
      roseRuleEligible: false,
      criteriaReason: null,
    };
  }

  if (yos >= 7) {
    if (criteria.qualified && homegrown) {
      return {
        yos,
        maxCapPct: 0.35,
        maxSalary: Math.round(cba.salaryCap * 0.35),
        tier: '35_supermax',
        label: `슈퍼맥스 DVPE (35% · ${yos}년차)`,
        supermaxEligible: true,
        roseRuleEligible: false,
        criteriaReason: criteria.reason,
      };
    }
    return {
      yos,
      maxCapPct: 0.30,
      maxSalary: Math.round(cba.salaryCap * 0.30),
      tier: '30_std',
      label: `7~9년차 베테랑 맥스 (30% · ${yos}년차)`,
      supermaxEligible: false,
      roseRuleEligible: false,
      criteriaReason: criteria.qualified && !homegrown ? '타 구단 이적/FA — DVPE 35% 미적용 (30% 상한)' : null,
    };
  }

  // 0~6 YOS: 기본 25%, 로즈 룰 충족 시 30%
  if (yos >= 3 && criteria.qualified) {
    return {
      yos,
      maxCapPct: 0.30,
      maxSalary: Math.round(cba.salaryCap * 0.30),
      tier: '30_rose',
      label: `로즈 룰 지정 루키 맥스 (30% · ${yos}년차)`,
      supermaxEligible: false,
      roseRuleEligible: true,
      criteriaReason: criteria.reason,
    };
  }

  return {
    yos,
    maxCapPct: 0.25,
    maxSalary: Math.round(cba.salaryCap * 0.25),
    tier: '25_std',
    label: `0~6년차 표준 맥스 (25% · ${yos}년차)`,
    supermaxEligible: false,
    roseRuleEligible: false,
    criteriaReason: null,
  };
}

// ============================================================================
// 4. 65경기 × 20분 이상 어워드 자격 규정
// ============================================================================

/** 20분 이상 출전 경기 + (15~19분 출전 경기 최대 2경기) */
export function getQualifyingAwardGames(stat: PlayerSeasonStats): number {
  if (typeof stat.games20PlusMin === 'number') {
    return stat.games20PlusMin + Math.min(2, stat.games15to19Min ?? 0);
  }
  // 구버전 세이브·목(mock) 데이터 호환: 평균 20분 이상이면 gp 그대로, 미만이면 비례 축소
  const mpg = stat.min / Math.max(1, stat.gp);
  if (mpg >= 20) return stat.gp;
  return Math.floor(stat.gp * (mpg / 20));
}

/**
 * 65경기 규정 최소 인정 경기수:
 *  - 정규시즌 완주(팀 최대 경기수 78+): 정확히 65경기
 *  - 시즌 진행 중: 65 / 82 비율로 비례 환산
 */
export function getMinQualifyingAwardGames(maxTeamGp: number): number {
  if (maxTeamGp >= 78) return 65;
  if (maxTeamGp >= 55) return Math.min(65, Math.floor((maxTeamGp * 65) / 82));
  return Math.max(1, Math.floor(maxTeamGp * 0.6));
}
