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
  ActivityLog,
  CBAConfig,
  ContractYearEntry,
  DisabledPlayerException,
  FaExceptionType,
  FreeAgent,
  InboxMessage,
  Player,
  PlayerAccolade,
  PlayerSeasonStats,
  PlayerTradeRestriction,
  StretchedDeadCapEntry,
  Team,
  TeamCbaHistory,
  TenDayContractInfo,
  TradedPlayerException,
} from '../../types/game';
import { computeTeamOvr } from '../../utils/format';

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
export function getMinQualifyingAwardGames(maxTeamGp: number, fullSeasonMinGames = 65): number {
  if (fullSeasonMinGames <= 0) return 0;
  const target = Math.max(40, Math.min(76, Math.round(fullSeasonMinGames)));
  if (maxTeamGp >= 78) return target;
  if (maxTeamGp >= 55) return Math.min(target, Math.floor((maxTeamGp * target) / 82));
  return Math.max(1, Math.floor(maxTeamGp * (target / 82) * 0.78));
}

// ============================================================================
// 5. Phase 26 · 트레이드 예외조항 (TPE · Traded Player Exception · 1년 유효)
// ============================================================================

/** 두 YYYY-MM-DD 날짜 사이 일수 (toDate - fromDate, UTC 기준) */
export function getDaysUntilDate(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const t1 = Date.UTC(y1 || 2026, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2 || 2026, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / 86_400_000);
}

/**
 * 2026-27 개막 시점 주요 NBA 구단의 보유 트레이드 예외조항(TPE) 시드.
 * - 직전 시즌(2025-26) 생성 TPE는 1st Apron 초과 구단에서 사용 제한(2023~26 CBA).
 * - 당해 리그연도(2026-07-01 이후) 생성 TPE는 2nd Apron 미만 구단에서 사용 가능.
 */
const INITIAL_REAL_TPES_2026: Record<string, TradedPlayerException[]> = {
  OKC: [
    {
      id: 'tpe-init-okc-2026',
      amount: 8_200_000,
      originalAmount: 8_200_000,
      createdDate: '2026-07-06',
      expiresDate: '2027-07-06',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
      note: '2026-27 리그연도 생성 (2nd Apron 미만 사용 가능)',
    },
    {
      id: 'tpe-init-okc-2025',
      amount: 5_100_000,
      originalAmount: 5_100_000,
      createdDate: '2026-02-05',
      expiresDate: '2027-02-05',
      createdSeasonStartYear: 2025,
      sourcePlayerName: '25-26 데드라인 차액',
      note: '직전 시즌 생성 (1st Apron 초과 시 사용 제한)',
    },
  ],
  BOS: [
    {
      id: 'tpe-init-bos-2026',
      amount: 7_600_000,
      originalAmount: 7_600_000,
      createdDate: '2026-07-08',
      expiresDate: '2027-07-08',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  LAL: [
    {
      id: 'tpe-init-lal-2026',
      amount: 6_400_000,
      originalAmount: 6_400_000,
      createdDate: '2026-07-07',
      expiresDate: '2027-07-07',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  DEN: [
    {
      id: 'tpe-init-den-2026',
      amount: 9_200_000,
      originalAmount: 9_200_000,
      createdDate: '2026-07-06',
      expiresDate: '2027-07-06',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  DAL: [
    {
      id: 'tpe-init-dal-2026',
      amount: 10_500_000,
      originalAmount: 10_500_000,
      createdDate: '2026-07-09',
      expiresDate: '2027-07-09',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  NYK: [
    {
      id: 'tpe-init-nyk-2026',
      amount: 6_800_000,
      originalAmount: 6_800_000,
      createdDate: '2026-07-10',
      expiresDate: '2027-07-10',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  GSW: [
    {
      id: 'tpe-init-gsw-2026',
      amount: 8_100_000,
      originalAmount: 8_100_000,
      createdDate: '2026-07-06',
      expiresDate: '2027-07-06',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  SAS: [
    {
      id: 'tpe-init-sas-2026',
      amount: 11_400_000,
      originalAmount: 11_400_000,
      createdDate: '2026-07-06',
      expiresDate: '2027-07-06',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  MIA: [
    {
      id: 'tpe-init-mia-2026',
      amount: 7_200_000,
      originalAmount: 7_200_000,
      createdDate: '2026-07-08',
      expiresDate: '2027-07-08',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  PHI: [
    {
      id: 'tpe-init-phi-2026',
      amount: 6_100_000,
      originalAmount: 6_100_000,
      createdDate: '2026-07-07',
      expiresDate: '2027-07-07',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  HOU: [
    {
      id: 'tpe-init-hou-2026',
      amount: 8_900_000,
      originalAmount: 8_900_000,
      createdDate: '2026-07-06',
      expiresDate: '2027-07-06',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
  ORL: [
    {
      id: 'tpe-init-orl-2026',
      amount: 5_800_000,
      originalAmount: 5_800_000,
      createdDate: '2026-07-07',
      expiresDate: '2027-07-07',
      createdSeasonStartYear: 2026,
      sourcePlayerName: '오프시즌 트레이드 차액',
    },
  ],
};

/** 구단의 현재 유효한(미만료 · 잔여 $250K 이상) TPE 목록 반환 */
export function getActiveTeamTpes(
  team: Pick<Team, 'id' | 'tradeExceptions'>,
  currentDate: string
): TradedPlayerException[] {
  const source =
    team.tradeExceptions !== undefined
      ? team.tradeExceptions
      : (INITIAL_REAL_TPES_2026[team.id] ?? []);
  return source
    .filter((t) => t.amount >= 250_000 && currentDate < t.expiresDate)
    .map((t) => ({ ...t }))
    .sort((a, b) => a.expiresDate.localeCompare(b.expiresDate));
}

export interface TpeUsabilityCheck {
  usable: boolean;
  reason?: string;
}

/**
 * 2023~26 NBA CBA 기준 특정 TPE 사용 가능 여부 판정:
 * - 만료일 경과 시 불가
 * - 2nd Apron 초과 구단은 모든 TPE 사용 불가
 * - 1st Apron 초과 구단은 직전 시즌(createdSeasonStartYear < currentSeasonStartYear) TPE 사용 불가
 */
export function canTeamUseTpe(params: {
  team: Pick<Team, 'payroll' | 'hardCap'>;
  tpe: TradedPlayerException;
  cba: CBAConfig;
  currentDate: string;
  currentSeasonStartYear: number;
  enforceSecondApron?: boolean;
  incomingSalary?: number;
}): TpeUsabilityCheck {
  const {
    team,
    tpe,
    cba,
    currentDate,
    currentSeasonStartYear,
    enforceSecondApron = true,
    incomingSalary = 0,
  } = params;

  if (currentDate >= tpe.expiresDate) {
    return { usable: false, reason: `TPE 만료 (${tpe.expiresDate})` };
  }
  if (enforceSecondApron && team.payroll >= cba.secondApron) {
    return { usable: false, reason: '2nd Apron 초과 구단은 TPE 사용 불가' };
  }
  const isPriorYearTpe = tpe.createdSeasonStartYear < currentSeasonStartYear;
  if (isPriorYearTpe && team.payroll >= cba.firstApron) {
    return { usable: false, reason: '1st Apron 초과 구단은 직전 시즌 TPE 사용 불가 (2023 CBA)' };
  }

  if (incomingSalary > 0) {
    if (incomingSalary > tpe.amount + 250_000) {
      return { usable: false, reason: '영입 연봉이 TPE 잔여 한도(+$250K)를 초과' };
    }
    const postPayroll = team.payroll + incomingSalary;
    if (isPriorYearTpe && postPayroll > cba.firstApron) {
      return { usable: false, reason: '직전 시즌 TPE 사용 시 1st Apron을 초과할 수 없음' };
    }
    if (enforceSecondApron && postPayroll > cba.secondApron) {
      return { usable: false, reason: 'TPE 흡수로 2nd Apron을 초과할 수 없음' };
    }
    if (team.hardCap === '1st' && postPayroll > cba.firstApron) {
      return { usable: false, reason: '1st Apron 하드캡 초과 불가' };
    }
    if (enforceSecondApron && team.hardCap === '2nd' && postPayroll > cba.secondApron) {
      return { usable: false, reason: '2nd Apron 하드캡 초과 불가' };
    }
  }

  return { usable: true };
}

/**
 * 영입 연봉을 타 선수 연봉 합산 없이 단독 흡수할 수 있는 최적(만료 임박·최소 충족) TPE 탐색.
 * NBA CBA상 TPE는 송출 선수 연봉과 합산(Aggregation)할 수 없다.
 */
export function findBestTpeForAbsorption(params: {
  team: Pick<Team, 'id' | 'payroll' | 'hardCap' | 'tradeExceptions'>;
  incomingSalary: number;
  outgoingSalary: number;
  cba: CBAConfig;
  currentDate: string;
  currentSeasonStartYear: number;
  enforceSecondApron?: boolean;
}): TradedPlayerException | null {
  const {
    team,
    incomingSalary,
    outgoingSalary,
    cba,
    currentDate,
    currentSeasonStartYear,
    enforceSecondApron = true,
  } = params;
  if (incomingSalary <= 0) return null;

  // 순수 영입(송출 선수 0명) 또는 비동시 분할 거래(incomingSalary 전체를 단일 TPE로 완전 흡수 가능할 때만 허용 — 연봉 합산 금지!)
  const active = getActiveTeamTpes(team, currentDate);
  const netTeamForCheck = {
    payroll: team.payroll - outgoingSalary,
    hardCap: team.hardCap,
  };
  const candidates = active.filter((tpe) => {
    const chk = canTeamUseTpe({
      team: netTeamForCheck,
      tpe,
      cba,
      currentDate,
      currentSeasonStartYear,
      enforceSecondApron,
      incomingSalary,
    });
    // 현재 팀 상태도 2nd Apron/1st Apron 제한 준수해야 함
    const curChk = canTeamUseTpe({
      team,
      tpe,
      cba,
      currentDate,
      currentSeasonStartYear,
      enforceSecondApron,
    });
    return chk.usable && curChk.usable;
  });

  if (candidates.length === 0) return null;
  // 한도에 가장 근접하고 만료가 빠른 TPE 우선 소진
  return candidates.sort((a, b) => a.amount - b.amount || a.expiresDate.localeCompare(b.expiresDate))[0];
}

/**
 * 오버캡 구단이 트레이드에서 송출 연봉 > 영입 연봉(차액 $1M 이상)을 기록할 때 1년 유효 TPE 생성.
 */
export function createTradeException(params: {
  teamId: string;
  amount: number;
  createdDate: string;
  seasonStartYear: number;
  sourcePlayerName: string;
}): TradedPlayerException {
  const cleanAmt = Math.round(params.amount);
  return {
    id: `tpe-${params.teamId}-${params.createdDate}-${Math.floor(Math.random() * 100_000)}`,
    amount: cleanAmt,
    originalAmount: cleanAmt,
    createdDate: params.createdDate,
    expiresDate: addCalendarDays(params.createdDate, 365),
    createdSeasonStartYear: params.seasonStartYear,
    sourcePlayerName: params.sourcePlayerName,
    note: `${params.sourcePlayerName} 트레이드 차액 생성 (1년 유효)`,
  };
}

/** TPE 사용 후 잔여액 차감 ($250K 미만 잔액은 자동 소멸) */
export function consumeTpeList(
  tpes: TradedPlayerException[],
  tpeId: string,
  usedAmount: number
): TradedPlayerException[] {
  const next: TradedPlayerException[] = [];
  for (const t of tpes) {
    if (t.id !== tpeId) {
      next.push(t);
      continue;
    }
    const remaining = Math.max(0, t.amount - usedAmount);
    if (remaining >= 250_000) {
      next.push({ ...t, amount: remaining });
    }
  }
  return next;
}

/** 캘린더 진행 시 만료된 TPE를 정리하고 사용자 구단 만료 로그 반환 */
export function pruneExpiredTpesOnTeams(
  teams: Team[],
  currentDate: string,
  userTeamId: string | null
): { teams: Team[]; logs: ActivityLog[] } {
  const logs: ActivityLog[] = [];
  let changed = false;

  const nextTeams = teams.map((t) => {
    const rawList =
      t.tradeExceptions !== undefined
        ? t.tradeExceptions
        : (INITIAL_REAL_TPES_2026[t.id] ?? []);
    if (rawList.length === 0) return t;

    const expired = rawList.filter((e) => currentDate >= e.expiresDate);
    if (expired.length === 0) return t;

    changed = true;
    const kept = rawList.filter((e) => currentDate < e.expiresDate);
    if (t.id === userTeamId) {
      for (const ex of expired) {
        logs.push({
          id: `log-tpe-exp-${ex.id}-${currentDate}`,
          date: currentDate,
          type: 'system',
          message: `⌛ [${t.abbr} TPE 만료] $${(ex.amount / 1_000_000).toFixed(2)}M 트레이드 예외조항 (${ex.sourcePlayerName})이 1년 기한(${ex.expiresDate}) 도달로 소멸했습니다.`,
        });
      }
    }
    return { ...t, tradeExceptions: kept };
  });

  return { teams: changed ? nextTeams : teams, logs };
}

// ============================================================================
// 6. Phase 26 · 투웨이(Two-Way) 정규시즌 50경기 출전 상한
// ============================================================================

export const TWO_WAY_REGULAR_SEASON_LIMIT = 50;

/** 투웨이 선수의 현재 시즌 NBA 정규시즌 출전 경기 수 */
export function getTwoWayGamesPlayed(
  player: Pick<Player, 'id' | 'isTwoWay' | 'twoWayGamesPlayed'>,
  statsMap?: Record<string, PlayerSeasonStats>
): number {
  if (!player.isTwoWay) return 0;
  const fromField = player.twoWayGamesPlayed ?? 0;
  const fromStats = statsMap?.[player.id]?.gp ?? 0;
  return Math.min(TWO_WAY_REGULAR_SEASON_LIMIT, Math.max(fromField, fromStats));
}

/** 투웨이 선수가 정규시즌 경기에 추가 출전 가능한지(50경기 미만) 판정 */
export function isTwoWayRegularSeasonEligible(
  player: Pick<Player, 'isTwoWay' | 'twoWayGamesPlayed'>
): boolean {
  if (!player.isTwoWay) return true;
  return (player.twoWayGamesPlayed ?? 0) < TWO_WAY_REGULAR_SEASON_LIMIT;
}

// ============================================================================
// 7. Phase 26 · 1월 10일 비보장 계약 보장 마감 (Jan 10 Guarantee Deadline)
// ============================================================================

export function getGuaranteeDeadlineDate(seasonStartYear: number): string {
  return `${seasonStartYear + 1}-01-10`;
}

/**
 * 선수가 현재 날짜 기준으로 '1월 10일 전 비보장/부분보장 계약' 상태인지 판정한다.
 * - 1월 10일(YYYY-01-10) 이후에는 모든 정규 계약이 전액 보장 확정되므로 false.
 * - 명시적 player.isNonGuaranteed 가 있으면 그 값을 우선 적용.
 * - 미지정 초기 로스터는 실제 NBA 기준(비루키스케일 1년 만기 미니멈/말단 벤치 계약)으로 결정론적 판정.
 */
export function isPlayerNonGuaranteed(
  player: Pick<Player, 'isTwoWay' | 'isExpiring' | 'salary' | 'contract' | 'ovr' | 'isNonGuaranteed'>,
  currentDate: string,
  seasonStartYear: number,
  cba: CBAConfig
): boolean {
  if (player.isTwoWay) return false;
  const deadline = getGuaranteeDeadlineDate(seasonStartYear);
  if (currentDate >= deadline) return false;

  if (typeof player.isNonGuaranteed === 'boolean') {
    return player.isNonGuaranteed;
  }

  const c = (player.contract ?? '').toUpperCase();
  if (
    c.includes('RS') ||
    c.includes('R1') ||
    c.includes('MAX') ||
    c.includes('NTC') ||
    c.includes('PO') ||
    c.includes('TO') ||
    c.includes('EXT')
  ) {
    return false;
  }

  const isOneYearOrExp = player.isExpiring || c.includes('1YR') || c.includes('EXP');
  if (!isOneYearOrExp) return false;

  const vetMinCutoff = Math.round(cba.vetMinCapHit * 1.35);
  if (player.salary <= vetMinCutoff && player.ovr <= 76) return true;
  if (player.isExpiring && player.salary <= 5_500_000 && player.ovr <= 72) return true;
  return false;
}

export interface WaiveDeadCapQuote {
  deadCap: number;
  capSaved: number;
  isNonGuaranteedWaive: boolean;
  guaranteeDeadline: string;
  daysUntilDeadline: number;
  note: string;
}

/**
 * 선수를 현재 날짜에 웨이브(방출)할 때 발생하는 실제 데드캡과 캡 절감액을 산출한다.
 * - 투웨이: 데드캡 $0
 * - 1월 10일 이전 비보장 계약: 경과 일수 비례 일할(또는 명시적 guaranteedAmount)만 데드캡, 잔여 연봉 전액 캡 절감!
 * - 1월 10일 이후 또는 보장 계약: 연봉 100% 데드캡
 */
export function computeWaiveDeadCap(
  player: Pick<Player, 'isTwoWay' | 'isExpiring' | 'salary' | 'contract' | 'ovr' | 'isNonGuaranteed' | 'guaranteedAmount'>,
  currentDate: string,
  seasonStartYear: number,
  cba: CBAConfig
): WaiveDeadCapQuote {
  const guaranteeDeadline = getGuaranteeDeadlineDate(seasonStartYear);
  const daysUntilDeadline = getDaysUntilDate(currentDate, guaranteeDeadline);

  if (player.isTwoWay) {
    return {
      deadCap: 0,
      capSaved: 0,
      isNonGuaranteedWaive: false,
      guaranteeDeadline,
      daysUntilDeadline,
      note: '투웨이 계약 (데드캡 $0)',
    };
  }

  if (isPlayerNonGuaranteed(player, currentDate, seasonStartYear, cba)) {
    const seasonStart = `${seasonStartYear}-10-20`;
    const seasonEnd = `${seasonStartYear + 1}-04-14`;
    const totalDays = Math.max(1, getDaysUntilDate(seasonStart, seasonEnd));
    const elapsedDays = Math.max(0, getDaysUntilDate(seasonStart, currentDate));
    const proratedRatio = Math.max(0.15, Math.min(0.55, elapsedDays / totalDays));
    const deadCap =
      typeof player.guaranteedAmount === 'number'
        ? Math.min(player.salary, Math.max(0, Math.round(player.guaranteedAmount)))
        : Math.round(player.salary * proratedRatio);
    const capSaved = Math.max(0, player.salary - deadCap);
    return {
      deadCap,
      capSaved,
      isNonGuaranteedWaive: true,
      guaranteeDeadline,
      daysUntilDeadline,
      note: `1/10 비보장 조기 웨이브 (일할 ${Math.round((deadCap / Math.max(1, player.salary)) * 100)}% 데드캡 · $${(capSaved / 1_000_000).toFixed(2)}M 절감)`,
    };
  }

  return {
    deadCap: player.salary,
    capSaved: 0,
    isNonGuaranteedWaive: false,
    guaranteeDeadline,
    daysUntilDeadline,
    note: '전액 보장 계약 (연봉 100% 데드캡)',
  };
}

/**
 * 캘린더 시뮬레이션 도중 1월 5일(D-5 예고) 및 1월 10일(전액 보장 확정)을 처리한다.
 */
export function processJan10GuaranteeDeadline(params: {
  teams: Team[];
  prevDate: string;
  nextDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
  userTeamId: string | null;
  jan10NoticeSent?: boolean;
  jan10LockedDone?: boolean;
}): {
  teams: Team[];
  logs: ActivityLog[];
  inboxMessages: InboxMessage[];
  jan10NoticeSent: boolean;
  jan10LockedDone: boolean;
} {
  const { teams, prevDate, nextDate, seasonStartYear, cba, userTeamId } = params;
  const noticeDate = `${seasonStartYear + 1}-01-05`;
  const guaranteeDate = getGuaranteeDeadlineDate(seasonStartYear);

  let jan10NoticeSent = Boolean(params.jan10NoticeSent);
  let jan10LockedDone = Boolean(params.jan10LockedDone);
  const logs: ActivityLog[] = [];
  const inboxMessages: InboxMessage[] = [];
  let outTeams = teams;

  // 1) D-5 예고 알림 (1월 5일 통과 시)
  if (!jan10NoticeSent && prevDate < noticeDate && nextDate >= noticeDate && nextDate < guaranteeDate) {
    jan10NoticeSent = true;
    const userTeam = teams.find((t) => t.id === userTeamId);
    const userNg = (userTeam?.players ?? []).filter((p) =>
      isPlayerNonGuaranteed(p, nextDate, seasonStartYear, cba)
    );
    if (userTeam && userNg.length > 0) {
      const lines = userNg.map((p) => {
        const q = computeWaiveDeadCap(p, nextDate, seasonStartYear, cba);
        return `• ${p.name} (${p.pos} · OVR ${p.ovr} · 연봉 $${(p.salary / 1_000_000).toFixed(2)}M → 지금 웨이브 시 $${(q.capSaved / 1_000_000).toFixed(2)}M 절감)`;
      });
      inboxMessages.push({
        id: `msg-jan10-warn-${seasonStartYear}`,
        date: nextDate,
        category: 'scouting',
        senderName: 'NBA 샐러리캡 & 계약 관리팀',
        senderRole: 'Capologist Briefing',
        subject: `⏰ [D-5] 1월 10일 비보장 계약 전액 보장 마감 임박 (${userNg.length}명)`,
        body:
          `NBA CBA 규정에 따라 ${guaranteeDate}(1월 10일)이 지나면 로스터의 모든 비보장 계약이 잔여 시즌 전액 보장으로 전환됩니다.\n\n` +
          `▶ ${userTeam.abbr} 비보장 대상 선수:\n${lines.join('\n')}\n\n` +
          `사치세/에이프런 절감이 필요하다면 1월 10일 전에 [로스터] 또는 [재정 & CBA] 탭에서 웨이브를 결정하세요.`,
        read: false,
        requiresAction: false,
        quickLinkTab: 'finance',
        quickLinkLabel: 'CBA 계약 마감 센터 이동',
      });
    }
  }

  // 2) 1월 10일 도달 → 리그 전체 잔여 비보장 계약 일괄 전액 보장 확정
  if (!jan10LockedDone && prevDate < guaranteeDate && nextDate >= guaranteeDate) {
    jan10LockedDone = true;
    const lockedUserNames: string[] = [];
    let totalLocked = 0;

    outTeams = teams.map((t) => {
      let teamChanged = false;
      const nextPlayers = t.players.map((p) => {
        if (isPlayerNonGuaranteed(p, prevDate < guaranteeDate ? prevDate : `${seasonStartYear + 1}-01-09`, seasonStartYear, cba)) {
          teamChanged = true;
          totalLocked += 1;
          if (t.id === userTeamId) {
            lockedUserNames.push(`${p.name} ($${(p.salary / 1_000_000).toFixed(2)}M)`);
          }
          return {
            ...p,
            isNonGuaranteed: false,
            guaranteedAmount: p.salary,
            guaranteeDeadlineDate: guaranteeDate,
          };
        }
        return p;
      });
      return teamChanged ? { ...t, players: nextPlayers } : t;
    });

    if (totalLocked > 0) {
      logs.push({
        id: `log-jan10-lock-${seasonStartYear}`,
        date: guaranteeDate,
        type: 'system',
        message: `🔒 [CBA 1월 10일 마감] 리그 전체 비보장 계약 ${totalLocked}건이 잔여 시즌 전액 보장 계약으로 확정되었습니다.${lockedUserNames.length > 0 ? ` (우리 팀: ${lockedUserNames.join(', ')})` : ''}`,
      });
    }
    if (lockedUserNames.length > 0) {
      inboxMessages.push({
        id: `msg-jan10-locked-${seasonStartYear}`,
        date: guaranteeDate,
        category: 'media',
        senderName: 'NBA 리그 사무국 (CBA)',
        senderRole: 'League Office',
        subject: `🔒 [1월 10일 보장 확정] ${lockedUserNames.length}명 전액 보장 전환 완료`,
        body:
          `${guaranteeDate} NBA 계약 보장 마감 시한이 통과되어 아래 선수들의 잔여 시즌 연봉이 100% 보장 계약으로 확정되었습니다.\n\n` +
          `• ${lockedUserNames.join('\n• ')}\n\n` +
          `이제부터 해당 선수를 웨이브할 경우 연봉 전액이 데드캡으로 산입됩니다.`,
        read: false,
        requiresAction: false,
        quickLinkTab: 'finance',
        quickLinkLabel: '재정 & CBA 확인',
      });
    }
  }

  return { teams: outTeams, logs, inboxMessages, jan10NoticeSent, jan10LockedDone };
}

// ============================================================================
// 8. Phase 27 · 부상 예외조항 (Disabled Player Exception — DPE)
// ============================================================================

export const DPE_MIN_GAMES_OUT = 42;

/** NBA 공식 DPE 신청 마감일 (매년 1월 15일) */
export function getDpeApplicationDeadlineDate(seasonStartYear: number): string {
  return `${seasonStartYear + 1}-01-15`;
}

/** NBA 공식 DPE 사용 만료일 (매년 3월 10일) */
export function getDpeExpirationDate(seasonStartYear: number): string {
  return `${seasonStartYear + 1}-03-10`;
}

/** DPE 발급 예상 금액: 부상 선수 연봉의 50% 또는 Non-Taxpayer MLE 중 적은 금액 */
export function computeDpeAmount(injuredPlayerSalary: number, cba: CBAConfig): number {
  return Math.min(Math.round(injuredPlayerSalary * 0.5), cba.nonTaxMle);
}

/**
 * 구단의 현재 활성(미사용·미만료) DPE 상태 및 2023~26 CBA 에이프런 사용 가능 여부를 판정한다.
 * - 3월 10일 이후 자동 만료
 * - 2nd Apron 초과 구단은 2023 CBA 기준 DPE 사용 제한
 */
export function getActiveDpe(params: {
  team: Pick<Team, 'payroll' | 'hardCap' | 'disabledPlayerException'>;
  cba: CBAConfig;
  currentDate: string;
  enforceSecondApron?: boolean;
  incomingSalary?: number;
}): {
  dpe: DisabledPlayerException | null;
  usable: boolean;
  daysLeft: number;
  reason?: string;
} {
  const { team, cba, currentDate, enforceSecondApron = true, incomingSalary = 0 } = params;
  const dpe = team.disabledPlayerException ?? null;
  if (!dpe || dpe.used || currentDate >= dpe.expiresDate) {
    return { dpe: null, usable: false, daysLeft: 0 };
  }

  const daysLeft = Math.max(0, getDaysUntilDate(currentDate, dpe.expiresDate));

  if (enforceSecondApron && team.payroll >= cba.secondApron) {
    return {
      dpe,
      usable: false,
      daysLeft,
      reason: '2nd Apron 초과 구단은 2023 CBA 규정상 DPE를 사용할 수 없습니다.',
    };
  }

  if (incomingSalary > 0) {
    if (incomingSalary > dpe.amount + 100_000) {
      return {
        dpe,
        usable: false,
        daysLeft,
        reason: `영입 연봉($${(incomingSalary / 1_000_000).toFixed(2)}M)이 DPE 한도(+$100K)를 초과합니다.`,
      };
    }
    const postPayroll = team.payroll + incomingSalary;
    if (enforceSecondApron && postPayroll > cba.secondApron) {
      return {
        dpe,
        usable: false,
        daysLeft,
        reason: 'DPE 영입으로 2nd Apron을 초과할 수 없습니다.',
      };
    }
    if (team.hardCap === '1st' && postPayroll > cba.firstApron) {
      return {
        dpe,
        usable: false,
        daysLeft,
        reason: '1st Apron 하드캡을 초과할 수 없습니다.',
      };
    }
    if (enforceSecondApron && team.hardCap === '2nd' && postPayroll > cba.secondApron) {
      return {
        dpe,
        usable: false,
        daysLeft,
        reason: '2nd Apron 하드캡을 초과할 수 없습니다.',
      };
    }
  }

  return { dpe, usable: true, daysLeft };
}

export interface DpeCandidatePlayer {
  player: Player;
  projectedAmount: number;
  eligible: boolean;
  reason?: string;
}

/**
 * 구단 로스터 내 DPE 심사 신청 가능한 시즌 아웃급 장기 부상자(42G+ 결장)를 조회한다.
 */
export function getDpeEligibleInjuredPlayers(params: {
  team: Team;
  currentDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
  enforceSecondApron?: boolean;
}): {
  applicationDeadline: string;
  expirationDate: string;
  applicationOpen: boolean;
  candidates: DpeCandidatePlayer[];
} {
  const { team, currentDate, seasonStartYear, cba, enforceSecondApron = true } = params;
  const applicationDeadline = getDpeApplicationDeadlineDate(seasonStartYear);
  const expirationDate = getDpeExpirationDate(seasonStartYear);
  const applicationOpen = currentDate <= applicationDeadline;
  const alreadyHasSeasonDpe = Boolean(
    team.disabledPlayerException && team.disabledPlayerException.seasonStartYear === seasonStartYear
  );

  const injuredStd = team.players
    .filter((p) => !p.isTwoWay && !p.tenDayContract && p.injury && p.injury.gamesOut > 0)
    .sort((a, b) => (b.injury?.gamesOut ?? 0) - (a.injury?.gamesOut ?? 0));

  const candidates: DpeCandidatePlayer[] = injuredStd.map((p) => {
    const gamesOut = p.injury?.gamesOut ?? 0;
    const isSeasonEnding =
      p.injury?.severity === 'season' ||
      gamesOut >= DPE_MIN_GAMES_OUT ||
      (p.injury?.injury ?? '').includes('시즌');
    const projectedAmount = computeDpeAmount(p.salary, cba);
    if (alreadyHasSeasonDpe) {
      return { player: p, projectedAmount, eligible: false, reason: '이번 시즌 DPE가 이미 발급/사용되었습니다.' };
    }
    if (!applicationOpen) {
      return { player: p, projectedAmount, eligible: false, reason: `DPE 신청 마감(${applicationDeadline}) 경과` };
    }
    if (enforceSecondApron && team.payroll >= cba.secondApron) {
      return { player: p, projectedAmount, eligible: false, reason: '2nd Apron 초과 구단 신청 제한' };
    }
    if (!isSeasonEnding) {
      return {
        player: p,
        projectedAmount,
        eligible: false,
        reason: `시즌 아웃 판정 필요 (현재 ${gamesOut}G 결장 · 기준 ${DPE_MIN_GAMES_OUT}G 이상)`,
      };
    }
    return { player: p, projectedAmount, eligible: true };
  });

  return { applicationDeadline, expirationDate, applicationOpen, candidates };
}

/**
 * NBA 독립 의료진 DPE 심사를 실행해 승인된 DisabledPlayerException 객체를 생성한다.
 */
export function evaluateDpeApplication(params: {
  team: Team;
  injuredPlayerId: string;
  currentDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
  enforceSecondApron?: boolean;
}): {
  approved: boolean;
  dpe?: DisabledPlayerException;
  reason?: string;
} {
  const { team, injuredPlayerId, currentDate, seasonStartYear, cba, enforceSecondApron = true } = params;
  const scan = getDpeEligibleInjuredPlayers({
    team,
    currentDate,
    seasonStartYear,
    cba,
    enforceSecondApron,
  });
  const target = scan.candidates.find((c) => c.player.id === injuredPlayerId);
  if (!target) {
    return { approved: false, reason: '해당 부상 선수를 로스터에서 찾을 수 없습니다.' };
  }
  if (!target.eligible) {
    return { approved: false, reason: target.reason ?? 'DPE 발급 요건을 충족하지 못했습니다.' };
  }

  const dpe: DisabledPlayerException = {
    id: `dpe-${team.id}-${seasonStartYear}-${target.player.id}`,
    injuredPlayerId: target.player.id,
    injuredPlayerName: target.player.name,
    injuredPlayerSalary: target.player.salary,
    amount: target.projectedAmount,
    grantedDate: currentDate,
    expiresDate: scan.expirationDate,
    seasonStartYear,
    used: false,
  };
  return { approved: true, dpe };
}

/**
 * 3월 10일 경과 시 미사용 DPE를 자동 만료 처리한다.
 */
export function pruneExpiredDpeOnTeams(
  teams: Team[],
  currentDate: string,
  userTeamId: string | null
): { teams: Team[]; logs: ActivityLog[] } {
  const logs: ActivityLog[] = [];
  let changed = false;

  const nextTeams = teams.map((t) => {
    const dpe = t.disabledPlayerException;
    if (!dpe || dpe.used || currentDate < dpe.expiresDate) return t;
    changed = true;
    if (t.id === userTeamId) {
      logs.push({
        id: `log-dpe-exp-${dpe.id}-${currentDate}`,
        date: currentDate,
        type: 'system',
        message: `⏰ [CBA DPE 만료] ${dpe.injuredPlayerName} 부상 예외조항($${(dpe.amount / 1_000_000).toFixed(2)}M)이 3월 10일 시한 도래로 자동 소멸되었습니다.`,
      });
    }
    return { ...t, disabledPlayerException: { ...dpe, used: true } };
  });

  return { teams: changed ? nextTeams : teams, logs };
}

// ============================================================================
// 9. Phase 27 · 하드십 예외조항 (Hardship Exception — 16~17인 긴급 임시 슬롯)
// ============================================================================

export const HARDSHIP_MIN_INJURED_STANDARD = 4;

export interface HardshipStatus {
  active: boolean;
  injuredStandardCount: number;
  injuredNames: string[];
  extraSlots: number; // 0, 1, or 2
  standardCount: number;
  maxStandardRoster: number; // 15 + extraSlots
  currentHardshipPlayers: Player[];
  availableHardshipSlots: number;
  note: string;
}

/**
 * 실제 NBA CBA 하드십 예외조항(Hardship Exception):
 * 표준 로스터(10일 계약 제외 정규 선수) 중 3경기 이상 결장 부상자가 4명 이상 발생하면
 * 16인(4명 부상) ~ 최대 17인(5명+ 부상) 긴급 임시 로스터 슬롯이 개방된다.
 */
export function getTeamHardshipStatus(team: Team): HardshipStatus {
  const stdAll = team.players.filter((p) => !p.isTwoWay);
  const coreStd = stdAll.filter((p) => !p.tenDayContract?.isHardship);
  const injuredCore = coreStd.filter((p) => Boolean(p.injury && p.injury.gamesOut >= 3));
  const injuredStandardCount = injuredCore.length;
  const active = injuredStandardCount >= HARDSHIP_MIN_INJURED_STANDARD;
  const extraSlots = active ? Math.min(2, injuredStandardCount - 3) : 0;
  const maxStandardRoster = 15 + extraSlots;
  const currentHardshipPlayers = stdAll.filter((p) => Boolean(p.tenDayContract?.isHardship));
  const availableHardshipSlots = active ? Math.max(0, maxStandardRoster - stdAll.length) : 0;

  const note = active
    ? `부상자 ${injuredStandardCount}명 발생 — ${maxStandardRoster}인 임시 로스터 슬롯 개방 중 (1월 5일 전에도 긴급 10일 계약 가능)`
    : `발동 기준: 표준 로스터 3G+ 결장 부상자 4명 이상 (현재 ${injuredStandardCount}/4명)`;

  return {
    active,
    injuredStandardCount,
    injuredNames: injuredCore.map((p) => `${p.name} (${p.injury?.gamesOut ?? 0}G)`),
    extraSlots,
    standardCount: stdAll.length,
    maxStandardRoster,
    currentHardshipPlayers,
    availableHardshipSlots,
    note,
  };
}

// ============================================================================
// 10. Phase 27 · 10일 단기 계약 (10-Day Contract · 최대 2회 / 정규 전환)
// ============================================================================

export function getTenDayOpenDate(seasonStartYear: number): string {
  return `${seasonStartYear + 1}-01-05`;
}

export function getTenDayCloseDate(seasonStartYear: number): string {
  return `${seasonStartYear + 1}-04-04`;
}

/** 10일 단기 계약 1회분 일할 베테랑 미니멈 급여 (10 / 170 시즌 일수) */
export function computeTenDaySalary(cba: CBAConfig): number {
  return Math.round((cba.vetMinCapHit * 10) / 170);
}

/** 10일 계약 선수를 잔여 시즌 정규 계약으로 전환할 때의 일할 베테랑 미니멈 연봉 */
export function computeRestOfSeasonVetMin(
  currentDate: string,
  seasonStartYear: number,
  cba: CBAConfig
): number {
  const seasonStart = `${seasonStartYear}-10-20`;
  const seasonEnd = `${seasonStartYear + 1}-04-14`;
  const totalDays = Math.max(1, getDaysUntilDate(seasonStart, seasonEnd));
  const remDays = Math.max(10, getDaysUntilDate(currentDate, seasonEnd));
  const ratio = Math.max(0.15, Math.min(1.0, remDays / totalDays));
  return Math.round(cba.vetMinCapHit * ratio);
}

/** 선수 고유 10일 계약 이력 키 (방출 후 재영입 시에도 동일 선수 2회 상한 유지) */
export function getTenDayPlayerKey(name: string): string {
  return name.trim().toLowerCase();
}

export interface TenDayEligibilityCheck {
  eligible: boolean;
  isHardship: boolean;
  nextStint: 1 | 2;
  stintsUsed: number;
  proratedSalary: number;
  expiresDate: string;
  reason?: string;
}

/**
 * 구단이 특정 FA 선수와 10일 단기 계약(또는 하드십 긴급 10일 계약)을 체결할 수 있는지 검증한다.
 */
export function canSignTenDayContract(params: {
  team: Team;
  faName: string;
  currentDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
}): TenDayEligibilityCheck {
  const { team, faName, currentDate, seasonStartYear, cba } = params;
  const openDate = getTenDayOpenDate(seasonStartYear);
  const closeDate = getTenDayCloseDate(seasonStartYear);
  const hardship = getTeamHardshipStatus(team);
  const proratedSalary = computeTenDaySalary(cba);
  const expiresDate = addCalendarDays(currentDate, 10);

  const key = getTenDayPlayerKey(faName);
  const stintsUsed = team.tenDayHistory?.[key] ?? 0;
  const nextStint = (Math.min(2, stintsUsed + 1) as 1 | 2);

  const stdCount = team.players.filter((p) => !p.isTwoWay).length;
  const isHardship = hardship.active && (currentDate < openDate || stdCount >= 15);

  if (stintsUsed >= 2) {
    return {
      eligible: false,
      isHardship,
      nextStint: 2,
      stintsUsed,
      proratedSalary,
      expiresDate,
      reason: '동일 구단 10일 계약 2회 한도 소진 — 3차 10일 불가, 잔여 시즌 정규 계약 영입 필수',
    };
  }

  if (currentDate > closeDate) {
    return {
      eligible: false,
      isHardship: false,
      nextStint,
      stintsUsed,
      proratedSalary,
      expiresDate,
      reason: `정규시즌 막판(${closeDate} 이후)에는 10일 계약을 신규 체결할 수 없습니다.`,
    };
  }

  if (currentDate < openDate && !hardship.active) {
    return {
      eligible: false,
      isHardship: false,
      nextStint,
      stintsUsed,
      proratedSalary,
      expiresDate,
      reason: `일반 10일 계약은 ${openDate}(1월 5일) 오픈 (부상자 4명+ 하드십 발동 시 조기 체결 가능)`,
    };
  }

  const allowedRosterMax = hardship.active ? hardship.maxStandardRoster : 15;
  if (stdCount >= allowedRosterMax) {
    return {
      eligible: false,
      isHardship,
      nextStint,
      stintsUsed,
      proratedSalary,
      expiresDate,
      reason: hardship.active
        ? `하드십 임시 로스터 상한(${allowedRosterMax}인)에 도달했습니다.`
        : '표준 로스터(15인) 만석 — 선수를 웨이브하거나 부상자 4명+ 하드십 발동 시 체결 가능',
    };
  }

  // 하드캡 초과 체크 (일반 10일 계약만 하드캡 산입, 하드십 긴급 계약은 최소 예외 허용)
  const postPayroll = team.payroll + (isHardship ? 0 : proratedSalary);
  if (!isHardship && team.hardCap === '1st' && postPayroll > cba.firstApron) {
    return {
      eligible: false,
      isHardship,
      nextStint,
      stintsUsed,
      proratedSalary,
      expiresDate,
      reason: '1st Apron 하드캡 여유가 부족합니다.',
    };
  }
  if (!isHardship && team.hardCap === '2nd' && postPayroll > cba.secondApron) {
    return {
      eligible: false,
      isHardship,
      nextStint,
      stintsUsed,
      proratedSalary,
      expiresDate,
      reason: '2nd Apron 하드캡 여유가 부족합니다.',
    };
  }

  return {
    eligible: true,
    isHardship,
    nextStint,
    stintsUsed,
    proratedSalary,
    expiresDate,
  };
}

/**
 * 캘린더 시뮬레이션 도중 만료된 10일 계약(또는 부상자 복귀로 해제된 하드십 10일 계약)을
 * 자동 종료하고 FA 풀로 복귀시키며, 사용자 구단에는 인박스/로그 알림을 발행한다.
 */
export function processExpiredTenDayContracts(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  currentDate: string;
  cba: CBAConfig;
  userTeamId: string | null;
}): {
  teams: Team[];
  freeAgents: FreeAgent[];
  logs: ActivityLog[];
  inboxMessages: InboxMessage[];
} {
  const { teams, freeAgents, currentDate, cba, userTeamId } = params;
  const logs: ActivityLog[] = [];
  const inboxMessages: InboxMessage[] = [];
  const returnedFAs: FreeAgent[] = [];
  let anyChanged = false;

  const nextTeams = teams.map((team) => {
    const tenDayPlayers = team.players.filter((p) => Boolean(p.tenDayContract));
    if (tenDayPlayers.length === 0) return team;

    const hardship = getTeamHardshipStatus(team);
    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    let excessHardshipToRelease = Math.max(0, stdCount - hardship.maxStandardRoster);

    const expiredList: { player: Player; reason: string }[] = [];
    const expiredIds = new Set<string>();

    for (const p of tenDayPlayers) {
      const td = p.tenDayContract!;
      if (currentDate >= td.expiresDate) {
        expiredIds.add(p.id);
        expiredList.push({ player: p, reason: `${td.stintNumber}차 10일 계약 만료` });
      } else if (td.isHardship && excessHardshipToRelease > 0) {
        expiredIds.add(p.id);
        excessHardshipToRelease -= 1;
        expiredList.push({ player: p, reason: '부상자 복귀로 하드십 임시 슬롯 종료' });
      }
    }

    if (expiredIds.size === 0) return team;
    anyChanged = true;

    const nextPlayers = team.players.filter((p) => !expiredIds.has(p.id));
    const nextStarterIds = team.starterIds ? team.starterIds.filter((id) => !expiredIds.has(id)) : undefined;

    for (const item of expiredList) {
      const p = item.player;
      const td: TenDayContractInfo = p.tenDayContract!;
      returnedFAs.push({
        id: `fa-10d-ret-${Date.now()}-${p.id}`,
        name: p.name,
        pos: p.pos,
        age: p.age,
        expectedDeal: 'Vet Min',
        askingSalary: cba.vetMinCapHit,
        draft: p.draft,
        note: `${team.abbr} ${td.stintNumber}차 10일 계약 종료`,
        ovr: p.ovr,
        ratings: p.ratings,
        subRatings: p.subRatings,
        badges: p.badges,
        hiddenProfile: p.hiddenProfile,
        archetypeState: p.archetypeState,
        hiddenArchetypes: p.hiddenArchetypes,
      });

      if (team.id === userTeamId) {
        const nextActionHint =
          td.stintNumber === 1
            ? 'FA 시장 또는 CBA 긴급 로스터 센터에서 [2차 10일 재계약] 또는 [잔여 시즌 정규 계약]을 체결할 수 있습니다.'
            : '동일 구단 10일 계약 2회 상한을 모두 사용했으므로, 재영입하려면 반드시 [잔여 시즌 정규 계약]을 제시해야 합니다.';
        logs.push({
          id: `log-10d-exp-${p.id}-${currentDate}`,
          date: currentDate,
          type: 'system',
          message: `📋 [${item.reason}] ${p.name} (${p.pos} · OVR ${p.ovr}) 선수가 FA 풀로 복귀했습니다.`,
        });
        inboxMessages.push({
          id: `msg-10d-exp-${p.id}-${currentDate}`,
          date: currentDate,
          category: 'scouting',
          senderName: '프론트오피스 계약 관리팀',
          senderRole: '10-Day Contract Desk',
          subject: `📋 ${p.name} ${item.reason} 안내`,
          body:
            `${p.name} (${p.pos} · OVR ${p.ovr}) 선수의 ${item.reason} 처리가 완료되어 FA 시장으로 복귀했습니다.\n\n` +
            `▶ 계약 이력: ${td.signedDate} ~ ${td.expiresDate} (${td.isHardship ? '하드십 긴급 10일' : `${td.stintNumber}차 10일 계약`})\n` +
            `▶ 후속 조치: ${nextActionHint}`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'finance',
          quickLinkLabel: 'CBA 긴급 로스터 센터 이동',
        });
      }
    }

    return {
      ...team,
      players: nextPlayers,
      starterIds: nextStarterIds,
    };
  });

  if (!anyChanged) {
    return { teams, freeAgents, logs, inboxMessages };
  }

  return {
    teams: nextTeams,
    freeAgents: [...returnedFAs, ...freeAgents],
    logs,
    inboxMessages,
  };
}

// ============================================================================
// 11. Phase 28 · AI 구단 자율 10일/하드십 긴급 영입 & DPE 신청·활용 엔진
// ============================================================================

export interface AiEmergencyRosterEvent {
  id: string;
  type: 'dpe_granted' | 'dpe_signed' | 'hardship_10day' | 'regular_10day';
  teamId: string;
  teamAbbr: string;
  teamName: string;
  playerName: string;
  playerPos: string;
  playerOvr: number;
  salary: number;
  detail: string;
  date: string;
}

function posOverlapScore(faPos: string, neededPositions: string[]): number {
  if (neededPositions.length === 0) return 0;
  const faTokens = faPos.toUpperCase().split(/[\s/-]+/).filter(Boolean);
  for (const np of neededPositions) {
    const nTokens = np.toUpperCase().split(/[\s/-]+/).filter(Boolean);
    if (faTokens.some((tok) => nTokens.includes(tok))) return 3.5;
  }
  return 0;
}

/**
 * 29개 AI 구단이 시즌 중 자율적으로:
 *  1) 시즌 아웃급 장기 부상 발생 시 1월 15일 전 NBA 사무국에 DPE 신청·발급
 *  2) 컨텐더/플레이오프권 AI 구단이 3월 10일 전 활성 DPE로 즉시 전력 FA 1년 계약 영입
 *  3) 4명+ 장기 부상 시 하드십(16~17인, 1월 5일 전에도 허용) 또는 1월 5일 이후 로스터 공백 시
 *     일반 10일 단기 계약으로 포지션 보강 (동일 선수 2회 상한 · 만료 자동 회수 완벽 연동)
 * 사용자 구단(userTeamId)은 절대 자동 변경하지 않는다.
 */
export function processAiEmergencyRosterMoves(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  currentDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
  userTeamId: string | null;
  enforceSecondApron?: boolean;
  maxSigningsPerTick?: number;
}): {
  teams: Team[];
  freeAgents: FreeAgent[];
  logs: ActivityLog[];
  events: AiEmergencyRosterEvent[];
} {
  const {
    teams,
    freeAgents,
    currentDate,
    seasonStartYear,
    cba,
    userTeamId,
    enforceSecondApron = true,
    maxSigningsPerTick = 2,
  } = params;

  const seasonOpen = `${seasonStartYear}-10-20`;
  const regularClose = `${seasonStartYear + 1}-04-10`;
  if (currentDate < seasonOpen || currentDate > regularClose) {
    return { teams, freeAgents, logs: [], events: [] };
  }

  const tenDayOpen = getTenDayOpenDate(seasonStartYear);
  const tenDayClose = getTenDayCloseDate(seasonStartYear);
  const logs: ActivityLog[] = [];
  const events: AiEmergencyRosterEvent[] = [];

  let anyChanged = false;
  const workingTeams = teams.map((t) => t);
  const workingFAs = [...freeAgents];
  let signingsDone = 0;

  // 1) AI DPE 신청 (1월 15일 이전, 시즌 아웃 부상자 보유 2nd Apron 미만 구단)
  for (let i = 0; i < workingTeams.length; i++) {
    const team = workingTeams[i];
    if (team.id === userTeamId) continue;

    const scan = getDpeEligibleInjuredPlayers({
      team,
      currentDate,
      seasonStartYear,
      cba,
      enforceSecondApron,
    });
    if (!scan.applicationOpen) continue;

    const bestCandidate = scan.candidates
      .filter((c) => c.eligible && c.projectedAmount >= cba.vetMinCapHit)
      .sort((a, b) => b.projectedAmount - a.projectedAmount)[0];
    if (!bestCandidate) continue;

    const app = evaluateDpeApplication({
      team,
      injuredPlayerId: bestCandidate.player.id,
      currentDate,
      seasonStartYear,
      cba,
      enforceSecondApron,
    });
    if (!app.approved || !app.dpe) continue;

    anyChanged = true;
    workingTeams[i] = {
      ...team,
      disabledPlayerException: app.dpe,
    };
    const amtLabel = `$${(app.dpe.amount / 1_000_000).toFixed(2)}M`;
    logs.push({
      id: `log-ai-dpe-grant-${team.id}-${currentDate}`,
      date: currentDate,
      type: 'system',
      message: `🏥 [AI DPE 승인] ${team.abbr}, ${bestCandidate.player.name} 시즌 아웃 부상으로 ${amtLabel} 부상 예외조항 발급 (만료 ${app.dpe.expiresDate})`,
    });
    events.push({
      id: `ev-ai-dpe-grant-${team.id}-${bestCandidate.player.id}-${currentDate}`,
      type: 'dpe_granted',
      teamId: team.id,
      teamAbbr: team.abbr,
      teamName: team.name,
      playerName: bestCandidate.player.name,
      playerPos: bestCandidate.player.pos,
      playerOvr: bestCandidate.player.ovr,
      salary: app.dpe.amount,
      detail: `${bestCandidate.player.name} 시즌 아웃으로 ${amtLabel} DPE 승인 (${app.dpe.expiresDate}까지 사용 가능)`,
      date: currentDate,
    });
  }

  // 2) AI DPE 활용 FA 1년 계약 영입 (3월 10일 이전 · 컨텐더/플레이오프 경쟁 구단 우선)
  for (let i = 0; i < workingTeams.length && signingsDone < maxSigningsPerTick; i++) {
    const team = workingTeams[i];
    if (team.id === userTeamId) continue;

    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    if (stdCount >= 15) continue;

    const dpeCheck = getActiveDpe({
      team,
      cba,
      currentDate,
      enforceSecondApron,
    });
    if (!dpeCheck.dpe || !dpeCheck.usable) continue;

    const gp = (team.wins ?? 0) + (team.losses ?? 0);
    const winPct = gp > 0 ? (team.wins ?? 0) / gp : 0.5;
    const isContending =
      team.gm.direction.includes('Contender') ||
      team.gm.direction.includes('Playoff') ||
      winPct >= 0.44 ||
      stdCount <= 13;
    if (!isContending) continue;

    const injuredDpePlayer = team.players.find((p) => p.id === dpeCheck.dpe!.injuredPlayerId);
    const neededPos = injuredDpePlayer ? [injuredDpePlayer.pos] : [];

    // DPE 한도 내 영입 가능한 최상위 즉시전력 FA 선택
    let bestFaIdx = -1;
    let bestScore = -1;
    let bestSalary = 0;

    for (let j = 0; j < workingFAs.length; j++) {
      const fa = workingFAs[j];
      if (fa.ovr < 73) continue;
      if (fa.askingSalary > dpeCheck.dpe.amount + 100_000) continue;
      const signSalary = Math.min(dpeCheck.dpe.amount, Math.max(cba.vetMinCapHit, fa.askingSalary));
      const salCheck = getActiveDpe({
        team,
        cba,
        currentDate,
        enforceSecondApron,
        incomingSalary: signSalary,
      });
      if (!salCheck.usable) continue;

      const score = fa.ovr + posOverlapScore(fa.pos, neededPos) - (fa.age >= 35 ? 1.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestFaIdx = j;
        bestSalary = signSalary;
      }
    }

    if (bestFaIdx < 0) continue;

    const chosen = workingFAs.splice(bestFaIdx, 1)[0];
    const newPlayer: Player = {
      id: `p-ai-dpe-${team.id}-${chosen.id}-${currentDate}`,
      name: chosen.name,
      pos: chosen.pos,
      age: chosen.age,
      yos: chosen.yos ?? Math.max(1, chosen.age - 20),
      salary: bestSalary,
      contract: '1yr (DPE)',
      draft: chosen.draft,
      isTwoWay: false,
      isExpiring: true,
      ovr: chosen.ovr,
      ratings: structuredClone(chosen.ratings),
      subRatings: chosen.subRatings ? structuredClone(chosen.subRatings) : undefined,
      badges: chosen.badges ? structuredClone(chosen.badges) : undefined,
      hiddenProfile: chosen.hiddenProfile ? structuredClone(chosen.hiddenProfile) : undefined,
      injury: null,
      rookieMeta: chosen.rookieMeta ? structuredClone(chosen.rookieMeta) : undefined,
      archetypeState: chosen.archetypeState ? structuredClone(chosen.archetypeState) : undefined,
      hiddenArchetypes: chosen.hiddenArchetypes ? structuredClone(chosen.hiddenArchetypes) : undefined,
      tradeRestriction: buildFaTradeRestriction({
        signedDate: currentDate,
        seasonStartYear,
        exceptionUsed: 'non_tax_mle',
        newSalary: bestSalary,
        teamOverCap: team.payroll >= cba.salaryCap,
      }),
    };

    const nextPlayers = [...team.players, newPlayer];
    const nextPayroll = nextPlayers.filter((p) => !p.isTwoWay).reduce((s, p) => s + p.salary, 0);
    anyChanged = true;
    signingsDone += 1;
    workingTeams[i] = {
      ...team,
      players: nextPlayers,
      payroll: nextPayroll,
      teamOvr: computeTeamOvr(nextPlayers),
      disabledPlayerException: { ...dpeCheck.dpe, used: true },
    };

    const salLabel = `$${(bestSalary / 1_000_000).toFixed(2)}M`;
    logs.push({
      id: `log-ai-dpe-sign-${team.id}-${chosen.id}-${currentDate}`,
      date: currentDate,
      type: 'signing',
      message: `🩺 [AI DPE 영입] ${team.abbr}, 부상 예외조항(${salLabel})으로 ${chosen.name} (${chosen.pos} · OVR ${chosen.ovr}) 1년 계약 체결`,
    });
    events.push({
      id: `ev-ai-dpe-sign-${team.id}-${chosen.id}-${currentDate}`,
      type: 'dpe_signed',
      teamId: team.id,
      teamAbbr: team.abbr,
      teamName: team.name,
      playerName: chosen.name,
      playerPos: chosen.pos,
      playerOvr: chosen.ovr,
      salary: bestSalary,
      detail: `${dpeCheck.dpe.injuredPlayerName} 대체 자원으로 DPE ${salLabel} 1년 계약 영입`,
      date: currentDate,
    });
  }

  // 3) AI 하드십(16~17인 · 1월 5일 전에도 허용) & 일반 10일 단기 계약 긴급 영입
  for (let i = 0; i < workingTeams.length && signingsDone < maxSigningsPerTick; i++) {
    const team = workingTeams[i];
    if (team.id === userTeamId) continue;

    const hardship = getTeamHardshipStatus(team);
    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    const injuredStd = team.players.filter((p) => !p.isTwoWay && p.injury && p.injury.gamesOut >= 2);

    const needsHardship = hardship.active && hardship.availableHardshipSlots > 0;
    const needsRegular10Day =
      !needsHardship &&
      currentDate >= tenDayOpen &&
      currentDate <= tenDayClose &&
      stdCount < 15 &&
      (injuredStd.length >= 2 || stdCount <= 13);

    if (!needsHardship && !needsRegular10Day) continue;

    const neededPos = injuredStd.map((p) => p.pos);
    let bestFaIdx = -1;
    let bestScore = -1;
    let bestCheck: TenDayEligibilityCheck | null = null;

    for (let j = 0; j < workingFAs.length; j++) {
      const fa = workingFAs[j];
      // 스타급 FA는 10일 계약 대상에서 제외해 NBA 현실성 유지
      if (fa.ovr > 80 || fa.askingSalary > cba.nonTaxMle * 1.15) continue;
      const chk = canSignTenDayContract({
        team,
        faName: fa.name,
        currentDate,
        seasonStartYear,
        cba,
      });
      if (!chk.eligible) continue;

      const score = fa.ovr + posOverlapScore(fa.pos, neededPos) - (fa.age >= 36 ? 2 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestFaIdx = j;
        bestCheck = chk;
      }
    }

    if (bestFaIdx < 0 || !bestCheck) continue;

    const chosen = workingFAs.splice(bestFaIdx, 1)[0];
    const tdInfo: TenDayContractInfo = {
      signedDate: currentDate,
      expiresDate: bestCheck.expiresDate,
      stintNumber: bestCheck.nextStint,
      isHardship: bestCheck.isHardship,
      proratedSalary: bestCheck.proratedSalary,
      gamesPlayedOnDeal: 0,
    };
    const newPlayer: Player = {
      id: `p-ai-10d-${team.id}-${chosen.id}-${currentDate}`,
      name: chosen.name,
      pos: chosen.pos,
      age: chosen.age,
      yos: chosen.yos ?? Math.max(1, chosen.age - 20),
      salary: bestCheck.proratedSalary,
      contract: bestCheck.isHardship ? '하드십 10일' : `${bestCheck.nextStint}차 10일`,
      draft: chosen.draft,
      isTwoWay: false,
      isExpiring: true,
      ovr: chosen.ovr,
      ratings: structuredClone(chosen.ratings),
      subRatings: chosen.subRatings ? structuredClone(chosen.subRatings) : undefined,
      badges: chosen.badges ? structuredClone(chosen.badges) : undefined,
      hiddenProfile: chosen.hiddenProfile ? structuredClone(chosen.hiddenProfile) : undefined,
      injury: null,
      rookieMeta: chosen.rookieMeta ? structuredClone(chosen.rookieMeta) : undefined,
      archetypeState: chosen.archetypeState ? structuredClone(chosen.archetypeState) : undefined,
      hiddenArchetypes: chosen.hiddenArchetypes ? structuredClone(chosen.hiddenArchetypes) : undefined,
      tenDayContract: tdInfo,
    };

    const nextPlayers = [...team.players, newPlayer];
    const nextHistory = {
      ...(team.tenDayHistory ?? {}),
      [getTenDayPlayerKey(chosen.name)]: bestCheck.nextStint,
    };
    const nextPayroll = bestCheck.isHardship
      ? team.payroll
      : team.payroll + bestCheck.proratedSalary;

    anyChanged = true;
    signingsDone += 1;
    workingTeams[i] = {
      ...team,
      players: nextPlayers,
      payroll: nextPayroll,
      teamOvr: computeTeamOvr(nextPlayers),
      tenDayHistory: nextHistory,
    };

    const label = bestCheck.isHardship
      ? `하드십 긴급 10일 계약 (${nextPlayers.filter((p) => !p.isTwoWay).length}인 임시 로스터)`
      : `${bestCheck.nextStint}차 10일 단기 계약`;
    logs.push({
      id: `log-ai-10d-${team.id}-${chosen.id}-${currentDate}`,
      date: currentDate,
      type: 'signing',
      message: `🚑 [AI ${bestCheck.isHardship ? '하드십' : '10일 계약'}] ${team.abbr}, ${chosen.name} (${chosen.pos} · OVR ${chosen.ovr}) ${label} 체결 (~${bestCheck.expiresDate})`,
    });
    events.push({
      id: `ev-ai-10d-${team.id}-${chosen.id}-${currentDate}`,
      type: bestCheck.isHardship ? 'hardship_10day' : 'regular_10day',
      teamId: team.id,
      teamAbbr: team.abbr,
      teamName: team.name,
      playerName: chosen.name,
      playerPos: chosen.pos,
      playerOvr: chosen.ovr,
      salary: bestCheck.proratedSalary,
      detail: `${label} (만료 ${bestCheck.expiresDate} · 부상 공백 ${injuredStd.length}명 보강)`,
      date: currentDate,
    });
  }

  return {
    teams: anyChanged ? workingTeams : teams,
    freeAgents: anyChanged ? workingFAs : freeAgents,
    logs,
    events,
  };
}

// ============================================================================
// 12. Phase 29 · CBA 정밀 제약 4종 (스트레치 · 트레이드 키커 · 포이즌 필 · 트레이드 현금)
// ============================================================================

/** 스트레치 프로비전 잔여 보장 연수 추정 (contractYears 우선, 없으면 contract 문자열 파싱) */
function estimateGuaranteedRemainingSchedule(
  player: Pick<Player, 'salary' | 'contract' | 'isExpiring' | 'isTwoWay' | 'contractYears'>,
  seasonStartYear: number,
  explicitSchedule?: ContractYearEntry[]
): { years: number; totalGuaranteed: number } {
  const sched = explicitSchedule ?? player.contractYears;
  if (sched && sched.length > 0) {
    const active = sched.filter(
      (e) =>
        e.seasonStartYear >= seasonStartYear &&
        (e.status === 'guaranteed' || e.status === 'PO') &&
        e.salary > 0
    );
    if (active.length > 0) {
      return {
        years: active.length,
        totalGuaranteed: active.reduce((sum, e) => sum + e.salary, 0),
      };
    }
  }

  if (player.isExpiring) {
    return { years: 1, totalGuaranteed: player.salary };
  }

  const raw = player.contract ?? '';
  let totalYears = 1;
  // 예: 2026-30, 2026-28 등 연도 범위
  const spanMatch = raw.match(/(20\d{2})-(\d{2})/);
  if (spanMatch) {
    const endTwo = Number(spanMatch[2]);
    const endFull = 2000 + endTwo;
    const rem = Math.max(1, endFull - seasonStartYear);
    totalYears = Math.min(5, rem);
  } else {
    const yrMatch = raw.match(/(\d)\s*yr/i);
    if (yrMatch) {
      totalYears = Math.max(1, Math.min(5, Number(yrMatch[1])));
    }
  }

  // TO(팀 옵션) 포함 시 마지막 TO 연도는 보장 제외
  const hasTo = /\bTO\b/i.test(raw);
  const guaranteedYears = hasTo && totalYears >= 2 ? totalYears - 1 : totalYears;
  let totalGuaranteed = 0;
  for (let i = 0; i < guaranteedYears; i++) {
    totalGuaranteed += Math.round(player.salary * Math.pow(1.05, i));
  }
  return { years: guaranteedYears, totalGuaranteed };
}

export interface StretchProvisionQuote {
  eligible: boolean;
  reason?: string;
  remainingYears: number;
  totalRemainingGuaranteed: number;
  stretchYears: number; // (remainingYears * 2 + 1)
  annualDeadCap: number;
  immediateCapRelief: number;
  startSeasonYear: number;
  endSeasonYear: number;
  /** NBA CBA: 스트레치 누적 연간 데드캡이 샐러리캡의 15% 초과 여부 */
  exceeds15PctRule: boolean;
  projectedTotalStretchedAnnual: number;
  stretchCapLimit15Pct: number;
}

/** 구단의 특정 시즌 활성 스트레치 데드캡 총액 및 항목 조회 */
export function getTeamStretchedDeadCapForYear(
  team: Pick<Team, 'stretchedDeadCap'>,
  seasonStartYear: number
): { total: number; entries: StretchedDeadCapEntry[] } {
  const entries = (team.stretchedDeadCap ?? []).filter(
    (e) => seasonStartYear >= e.startSeasonYear && seasonStartYear <= e.endSeasonYear
  );
  const total = entries.reduce((sum, e) => sum + e.annualAmount, 0);
  return { total, entries };
}

/**
 * NBA CBA 스트레치 프로비전 (Stretch Provision) 견적 산출:
 * - 잔여 보장 연봉 총액을 (잔여 보장 연수 × 2 + 1)년으로 균등 분할
 * - 예: 잔여 2년 $40M → 5년간 매년 $8M 데드캡 (올해 즉시 캡 절감 = 현재 연봉 - 연간 데드캡)
 * - NBA CBA 15% 룰: 구단 전체 스트레치 데드캡 연간 합계는 샐러리캡의 15%를 초과할 수 없음
 */
export function computeStretchProvisionQuote(params: {
  team: Pick<Team, 'payroll' | 'deadCap' | 'stretchedDeadCap'>;
  player: Player;
  currentDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
  explicitSchedule?: ContractYearEntry[];
}): StretchProvisionQuote {
  const { team, player, currentDate, seasonStartYear, cba, explicitSchedule } = params;
  const stretchCapLimit15Pct = Math.round(cba.salaryCap * 0.15);
  const existingAnnual = getTeamStretchedDeadCapForYear(team, seasonStartYear).total;

  if (player.isTwoWay || player.tenDayContract) {
    return {
      eligible: false,
      reason: '투웨이 및 10일 계약은 스트레치 프로비전 대상이 아닙니다.',
      remainingYears: 0,
      totalRemainingGuaranteed: 0,
      stretchYears: 0,
      annualDeadCap: 0,
      immediateCapRelief: 0,
      startSeasonYear: seasonStartYear,
      endSeasonYear: seasonStartYear,
      exceeds15PctRule: false,
      projectedTotalStretchedAnnual: existingAnnual,
      stretchCapLimit15Pct,
    };
  }

  const normalWaive = computeWaiveDeadCap(player, currentDate, seasonStartYear, cba);
  if (normalWaive.isNonGuaranteedWaive) {
    return {
      eligible: false,
      reason: '1/10 전 비보장 계약은 일반 웨이브로 즉시 캡 절감이 가능해 스트레치가 불필요합니다.',
      remainingYears: 1,
      totalRemainingGuaranteed: normalWaive.deadCap,
      stretchYears: 3,
      annualDeadCap: Math.round(normalWaive.deadCap / 3),
      immediateCapRelief: normalWaive.capSaved,
      startSeasonYear: seasonStartYear,
      endSeasonYear: seasonStartYear + 2,
      exceeds15PctRule: false,
      projectedTotalStretchedAnnual: existingAnnual,
      stretchCapLimit15Pct,
    };
  }

  const { years: remainingYears, totalGuaranteed: totalRemainingGuaranteed } =
    estimateGuaranteedRemainingSchedule(player, seasonStartYear, explicitSchedule);
  const stretchYears = remainingYears * 2 + 1;
  const annualDeadCap = Math.round(totalRemainingGuaranteed / stretchYears);
  const immediateCapRelief = Math.max(0, player.salary - annualDeadCap);
  const projectedTotalStretchedAnnual = existingAnnual + annualDeadCap;
  const exceeds15PctRule = projectedTotalStretchedAnnual > stretchCapLimit15Pct;

  if (exceeds15PctRule) {
    return {
      eligible: false,
      reason: `NBA CBA 15% 룰 초과: 스트레치 연간 데드캡 합계($${(projectedTotalStretchedAnnual / 1_000_000).toFixed(2)}M)가 샐러리캡 15% 한도($${(stretchCapLimit15Pct / 1_000_000).toFixed(2)}M)를 초과합니다.`,
      remainingYears,
      totalRemainingGuaranteed,
      stretchYears,
      annualDeadCap,
      immediateCapRelief,
      startSeasonYear: seasonStartYear,
      endSeasonYear: seasonStartYear + stretchYears - 1,
      exceeds15PctRule: true,
      projectedTotalStretchedAnnual,
      stretchCapLimit15Pct,
    };
  }

  return {
    eligible: true,
    remainingYears,
    totalRemainingGuaranteed,
    stretchYears,
    annualDeadCap,
    immediateCapRelief,
    startSeasonYear: seasonStartYear,
    endSeasonYear: seasonStartYear + stretchYears - 1,
    exceeds15PctRule: false,
    projectedTotalStretchedAnnual,
    stretchCapLimit15Pct,
  };
}

/** 스트레치 프로비전 방출을 구단 로스터·페이롤·다년도 데드캡에 적용 */
export function applyStretchWaiveToTeam(params: {
  team: Team;
  playerId: string;
  currentDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
  explicitSchedule?: ContractYearEntry[];
}): {
  ok: boolean;
  team: Team;
  quote: StretchProvisionQuote;
  entry?: StretchedDeadCapEntry;
  player?: Player;
  reason?: string;
} {
  const { team, playerId, currentDate, seasonStartYear, cba, explicitSchedule } = params;
  const player = team.players.find((p) => p.id === playerId);
  if (!player) {
    return {
      ok: false,
      team,
      quote: {
        eligible: false,
        reason: '해당 선수를 로스터에서 찾을 수 없습니다.',
        remainingYears: 0,
        totalRemainingGuaranteed: 0,
        stretchYears: 0,
        annualDeadCap: 0,
        immediateCapRelief: 0,
        startSeasonYear: seasonStartYear,
        endSeasonYear: seasonStartYear,
        exceeds15PctRule: false,
        projectedTotalStretchedAnnual: getTeamStretchedDeadCapForYear(team, seasonStartYear).total,
        stretchCapLimit15Pct: Math.round(cba.salaryCap * 0.15),
      },
      reason: '해당 선수를 로스터에서 찾을 수 없습니다.',
    };
  }

  const quote = computeStretchProvisionQuote({
    team,
    player,
    currentDate,
    seasonStartYear,
    cba,
    explicitSchedule,
  });
  if (!quote.eligible) {
    return { ok: false, team, quote, player, reason: quote.reason };
  }

  const entry: StretchedDeadCapEntry = {
    id: `stretch-${team.id}-${player.id}-${seasonStartYear}`,
    playerId: player.id,
    playerName: player.name,
    waivedDate: currentDate,
    startSeasonYear: quote.startSeasonYear,
    endSeasonYear: quote.endSeasonYear,
    annualAmount: quote.annualDeadCap,
    totalRemaining: quote.totalRemainingGuaranteed,
    stretchYears: quote.stretchYears,
  };

  const nextPlayers = team.players.filter((p) => p.id !== playerId);
  const nextStarterIds = team.starterIds ? team.starterIds.filter((id) => id !== playerId) : undefined;
  const nextPayroll = Math.max(0, team.payroll - player.salary + quote.annualDeadCap);
  const nextDeadCap = team.deadCap + quote.annualDeadCap;
  const stretchTag = `${player.name} 스트레치 ($${(quote.annualDeadCap / 1_000_000).toFixed(2)}M × ${quote.stretchYears}년)`;
  const nextDeadNote =
    team.deadCapNote === '없음' || !team.deadCapNote
      ? stretchTag
      : `${team.deadCapNote}, ${stretchTag}`;

  const nextTeam: Team = {
    ...team,
    players: nextPlayers,
    starterIds: nextStarterIds,
    payroll: nextPayroll,
    deadCap: nextDeadCap,
    deadCapNote: nextDeadNote,
    stretchedDeadCap: [...(team.stretchedDeadCap ?? []), entry],
    teamOvr: computeTeamOvr(nextPlayers),
  };

  return { ok: true, team: nextTeam, quote, entry, player };
}

/** 시즌 롤오버 시 잔여 기간이 남은 스트레치 데드캡을 차기 시즌으로 이월 */
export function carryOverStretchedDeadCapOnRollover(
  team: Pick<Team, 'stretchedDeadCap'>,
  nextYearStart: number
): {
  entries: StretchedDeadCapEntry[];
  deadCap: number;
  deadCapNote: string;
} {
  const active = (team.stretchedDeadCap ?? []).filter((e) => e.endSeasonYear >= nextYearStart);
  if (active.length === 0) {
    return { entries: [], deadCap: 0, deadCapNote: '없음' };
  }
  const deadCap = active.reduce((s, e) => s + e.annualAmount, 0);
  const deadCapNote = active
    .map(
      (e) =>
        `${e.playerName} 스트레치 ($${(e.annualAmount / 1_000_000).toFixed(2)}M · ~${e.endSeasonYear}-${String((e.endSeasonYear + 1) % 100).padStart(2, '0')})`
    )
    .join(', ');
  return { entries: active, deadCap, deadCapNote };
}

// ---------- 12B. 트레이드 키커 (Trade Kicker · 최대 15% · 맥시멈 상한) ----------

export interface TradeKickerInfo {
  hasKicker: boolean;
  kickerPct: number;
  rawBonus: number;
  effectiveBonus: number;
  adjustedSalary: number;
  maxSalaryCap: number;
  cappedByMax: boolean;
}

/**
 * 선수의 트레이드 키커(최대 15%) 보너스 금액 산출.
 * - 이미 트레이드로 발동된 경우(tradeKickerTriggered === true) 중복 적용 금지
 * - 키커 가산 후 연봉이 해당 선수의 공식 YOS 맥스 연봉을 초과하면 맥스까지만 인정 (실제 NBA CBA §3)
 */
export function getPlayerTradeKickerInfo(
  player: Player,
  cba: CBAConfig,
  seasonStartYear = 2026
): TradeKickerInfo {
  if (player.isTwoWay || player.tradeKickerTriggered) {
    return {
      hasKicker: false,
      kickerPct: 0,
      rawBonus: 0,
      effectiveBonus: 0,
      adjustedSalary: player.salary,
      maxSalaryCap: player.salary,
      cappedByMax: false,
    };
  }

  let pct = 0;
  if (typeof player.tradeKickerPct === 'number' && player.tradeKickerPct > 0) {
    pct = Math.min(15, player.tradeKickerPct);
  } else {
    const m = (player.contract ?? '').match(/\bTK\s*(\d+(?:\.\d+)?)%/i);
    if (m) pct = Math.min(15, Number(m[1]));
  }

  if (pct <= 0) {
    return {
      hasKicker: false,
      kickerPct: 0,
      rawBonus: 0,
      effectiveBonus: 0,
      adjustedSalary: player.salary,
      maxSalaryCap: player.salary,
      cappedByMax: false,
    };
  }

  const maxTier = evaluatePlayerMaxTier({
    player,
    cba,
    currentSeasonStartYear: seasonStartYear,
  });
  // 현재 연봉이 이미 슈퍼맥스/구 계약 맥스라면 그 이상으로 늘어나지 않음
  const maxSalaryCap = Math.max(player.salary, maxTier.maxSalary);
  const rawBonus = Math.round(player.salary * (pct / 100));
  const headroom = Math.max(0, maxSalaryCap - player.salary);
  const effectiveBonus = Math.min(rawBonus, headroom);

  return {
    hasKicker: true,
    kickerPct: pct,
    rawBonus,
    effectiveBonus,
    adjustedSalary: player.salary + effectiveBonus,
    maxSalaryCap,
    cappedByMax: rawBonus > effectiveBonus,
  };
}

// ---------- 12C. 포이즌 필 (Poison Pill Provision · 루키 연장 발신/수신 비대칭 매칭) ----------

export interface PoisonPillEvaluation {
  active: boolean;
  outgoingMatchingSalary: number;
  incomingMatchingSalary: number;
  mismatchDelta: number;
  note?: string;
}

/**
 * NBA CBA 포이즌 필 (Poison Pill Provision):
 * 루키 스케일 마지막 해에 연장 계약을 체결한 선수를 7월 1일 이전에 트레이드할 때,
 * - 발신팀(Outgoing): 현재 시즌 루키 스케일 연봉 기준 매칭
 * - 수신팀(Incoming): (현재 연봉 + 연장 계약 총액) / (1 + 연장 연수) 평균 연봉 기준 매칭
 */
export function getPlayerPoisonPillInfo(
  player: Player,
  cba: CBAConfig,
  seasonStartYear = 2026
): PoisonPillEvaluation {
  if (player.isTwoWay) {
    return {
      active: false,
      outgoingMatchingSalary: player.salary,
      incomingMatchingSalary: player.salary,
      mismatchDelta: 0,
    };
  }

  // 1) 명시적 poisonPill 메타데이터 (인게임 루키 연장 체결 시 자동 부여)
  if (player.poisonPill && player.poisonPill.seasonStartYear === seasonStartYear) {
    const outSal = player.poisonPill.outgoingSalary;
    const inSal = Math.max(outSal, player.poisonPill.incomingSalary);
    if (inSal > outSal + 500_000) {
      return {
        active: true,
        outgoingMatchingSalary: outSal,
        incomingMatchingSalary: inSal,
        mismatchDelta: inSal - outSal,
        note: `포이즌 필: 발신 $${(outSal / 1_000_000).toFixed(2)}M vs 수신 매칭 $${(inSal / 1_000_000).toFixed(2)}M (${player.poisonPill.extensionYears}년 연장 평균)`,
      };
    }
  }

  // 2) 초기 2026-27 로스터의 2023 드래프트 1R 루키 연장 계약자 자동 판별
  //    (4년차 루키 스케일 연봉 진행 중 + 2027년부터 대형 연장 발효 예정)
  const rookieClassYear = seasonStartYear - 3; // 2026-27 → 2023 R1
  const isFourthYearR1 = (player.draft ?? '').includes(`${rookieClassYear} R1`);
  const hasExtTag = /\bext\b/i.test(player.contract ?? '');
  if (isFourthYearR1 && hasExtTag && player.salary <= 22_000_000) {
    const isMaxExt = /\bmax\s+ext\b/i.test(player.contract ?? '');
    const extYearsMatch = (player.contract ?? '').match(/(\d)\s*yr[^)]*ext/i);
    const extYears = extYearsMatch ? Math.max(3, Math.min(5, Number(extYearsMatch[1]))) : isMaxExt ? 5 : 4;
    const maxStart = Math.round(cba.salaryCap * (player.ovr >= 90 ? 0.30 : 0.25));
    const estExtFirstYear = isMaxExt
      ? maxStart
      : Math.max(
          Math.round(player.salary * 2.2),
          Math.min(maxStart, Math.round(cba.salaryCap * (player.ovr >= 83 ? 0.22 : player.ovr >= 78 ? 0.16 : 0.12)))
        );
    let extTotal = 0;
    for (let i = 0; i < extYears; i++) {
      extTotal += Math.round(estExtFirstYear * Math.pow(1.08, i));
    }
    const avgIncoming = Math.round((player.salary + extTotal) / (1 + extYears));
    if (avgIncoming > player.salary + 1_000_000) {
      return {
        active: true,
        outgoingMatchingSalary: player.salary,
        incomingMatchingSalary: avgIncoming,
        mismatchDelta: avgIncoming - player.salary,
        note: `포이즌 필: 발신 $${(player.salary / 1_000_000).toFixed(2)}M vs 수신 매칭 $${(avgIncoming / 1_000_000).toFixed(2)}M (${extYears}년 루키 연장 평균)`,
      };
    }
  }

  return {
    active: false,
    outgoingMatchingSalary: player.salary,
    incomingMatchingSalary: player.salary,
    mismatchDelta: 0,
  };
}

/**
 * 선수의 트레이드 시 발신팀 매칭 연봉 / 수신팀 매칭 연봉 / 실제 페이롤 증감을 통합 산출한다.
 * (포이즌 필 + 트레이드 키커를 동시에 정확히 반영)
 */
export function getPlayerTradeMatchingSalaries(
  player: Player,
  cba: CBAConfig,
  seasonStartYear = 2026
): {
  outgoingMatching: number;
  incomingMatching: number;
  actualPayrollOut: number;
  actualPayrollIn: number;
  kicker: TradeKickerInfo;
  poisonPill: PoisonPillEvaluation;
} {
  const kicker = getPlayerTradeKickerInfo(player, cba, seasonStartYear);
  const poisonPill = getPlayerPoisonPillInfo(player, cba, seasonStartYear);

  const actualPayrollOut = player.isTwoWay ? 0 : player.salary;
  const actualPayrollIn = player.isTwoWay ? 0 : player.salary + kicker.effectiveBonus;
  const outgoingMatching = player.isTwoWay ? 0 : poisonPill.outgoingMatchingSalary;
  const incomingMatching = player.isTwoWay
    ? 0
    : poisonPill.incomingMatchingSalary + kicker.effectiveBonus;

  return {
    outgoingMatching,
    incomingMatching,
    actualPayrollOut,
    actualPayrollIn,
    kicker,
    poisonPill,
  };
}

// ---------- 12D. 트레이드 현금 (Cash Considerations · $8.495M 한도 · 2nd Apron 송출 금지) ----------

export interface TeamTradeCashStatus {
  limit: number;
  sent: number;
  received: number;
  remainingSend: number;
  canSendCash: boolean;
  blockedReason?: string;
}

/** 구단의 시즌 트레이드 현금 송출 한도 및 2nd Apron 제한 상태 조회 */
export function getTeamTradeCashStatus(
  team: Pick<Team, 'payroll' | 'tradeCashSent' | 'tradeCashReceived'>,
  cba: CBAConfig,
  enforceSecondApron = true
): TeamTradeCashStatus {
  const limit = cba.tradeCashLimit;
  const sent = Math.max(0, Math.round(team.tradeCashSent ?? 0));
  const received = Math.max(0, Math.round(team.tradeCashReceived ?? 0));
  const blockedByApron = enforceSecondApron && team.payroll >= cba.secondApron;
  const remainingSend = blockedByApron ? 0 : Math.max(0, limit - sent);

  return {
    limit,
    sent,
    received,
    remainingSend,
    canSendCash: !blockedByApron && remainingSend > 0,
    blockedReason: blockedByApron
      ? '2nd Apron 초과 구단은 트레이드 현금 송출이 전면 금지됩니다 (2023 CBA)'
      : remainingSend <= 0
        ? `시즌 트레이드 현금 한도($${(limit / 1_000_000).toFixed(2)}M)를 모두 소진했습니다.`
        : undefined,
  };
}




