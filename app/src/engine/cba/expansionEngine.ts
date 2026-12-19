import type {
  CBAConfig,
  ContractionMode,
  ContractionSummary,
  ExpansionDraftPick,
  ExpansionDraftState,
  ExpansionFranchiseBlueprint,
  FreeAgent,
  LeagueRealignmentMove,
  Player,
  Team,
} from '../../types/game';
import { computeTeamOvr, formatMillionsShort } from '../../utils/format';

export const MIN_LEAGUE_TEAMS = 20;
export const MAX_LEAGUE_TEAMS = 36;

export const EXPANSION_FRANCHISE_PRESETS: ExpansionFranchiseBlueprint[] = [
  {
    id: 'SEA',
    abbr: 'SEA',
    name: '시애틀 슈퍼소닉스',
    city: 'Seattle',
    nickname: 'SuperSonics',
    conference: 'West',
    division: 'Northwest',
    colors: { primary: '#00653A', secondary: '#FFC200' },
    arena: 'Climate Pledge Arena',
    marketLabel: '대형 마켓 (태평양 북서부)',
    gmName: '네이트 맥밀런 II',
    coachName: '게리 페이튼 시니어',
    description: '1979년 우승의 전통을 잇는 시애틀의 귀환. 열광적인 홈 팬덤과 높은 수익성을 갖춘 서부 대표 확장 후보입니다.',
    isPreset: true,
  },
  {
    id: 'LVA',
    abbr: 'LVA',
    name: '라스베이거스 아웃로스',
    city: 'Las Vegas',
    nickname: 'Outlaws',
    conference: 'West',
    division: 'Pacific',
    colors: { primary: '#C8102E', secondary: '#D4AF37' },
    arena: 'T-Mobile Arena',
    marketLabel: '글로벌 엔터테인먼트 마켓',
    gmName: '마커스 벨라지오',
    coachName: '베키 해먼',
    description: 'NBA 컵 파이널과 서머리그의 성지 라스베이거스 신생 구단. 스타 FA 영입 매력도가 매우 높습니다.',
    isPreset: true,
  },
  {
    id: 'VAN',
    abbr: 'VAN',
    name: '밴쿠버 그리즐리스',
    city: 'Vancouver',
    nickname: 'Grizzlies',
    conference: 'West',
    division: 'Northwest',
    colors: { primary: '#00B2A9', secondary: '#E43C40' },
    arena: 'Rogers Arena',
    marketLabel: '캐나다 서부 마켓',
    gmName: '라이언 케슬러',
    coachName: '조르디 페르난데스 II',
    description: '캐나다 제2의 NBA 프랜차이즈 부활. 시애틀과 태평양 북서부 라이벌리를 형성합니다.',
    isPreset: true,
  },
  {
    id: 'KCK',
    abbr: 'KCK',
    name: '캔자스시티 킹스',
    city: 'Kansas City',
    nickname: 'Kings',
    conference: 'East',
    division: 'Central',
    colors: { primary: '#1D428A', secondary: '#C8102E' },
    arena: 'T-Mobile Center',
    marketLabel: '중서부 전통 농구 마켓',
    gmName: '데릭 존슨',
    coachName: '빌 셀프',
    description: 'NBA 준비 완료 아레나를 보유한 중서부 핵심 도시. 동부 컨퍼런스 균형을 맞추기에 이상적입니다.',
    isPreset: true,
  },
  {
    id: 'MEX',
    abbr: 'MEX',
    name: '멕시코시티 카피타네스',
    city: 'Mexico City',
    nickname: 'Capitanes',
    conference: 'West',
    division: 'Southwest',
    colors: { primary: '#0C2340', secondary: '#FDB927' },
    arena: 'Arena CDMX',
    marketLabel: '라틴아메리카 초대형 마켓',
    gmName: '카를로스 멘데스',
    coachName: '라몬 디아스',
    description: '해발 2,240m 고지대 홈 어드밴티지와 2,000만 광역 팬덤을 보유한 NBA 최초의 멕시코 구단입니다.',
    isPreset: true,
  },
  {
    id: 'LOU',
    abbr: 'LOU',
    name: '루이빌 커널스',
    city: 'Louisville',
    nickname: 'Colonels',
    conference: 'East',
    division: 'Central',
    colors: { primary: '#BA0C2F', secondary: '#FDB927' },
    arena: 'KFC Yum! Center',
    marketLabel: '켄터키 농구 열성 마켓',
    gmName: '아티스 길모어 Jr.',
    coachName: '릭 피티노 II',
    description: 'ABA 챔피언의 역사를 되살리는 켄터키 대표 구단. 대학 농구의 성지에서 뜨거운 열기를 자랑합니다.',
    isPreset: true,
  },
];

// Geographic priority for conference realignment
const WEST_TO_EAST_PRIORITY = ['MIN', 'MEM', 'NOP', 'OKC', 'DAL', 'HOU', 'SAS', 'DEN', 'UTA'];
const EAST_TO_WEST_PRIORITY = ['MIL', 'CHI', 'IND', 'CLE', 'DET', 'ATL', 'TOR', 'ORL', 'MIA'];

export interface CustomFranchiseInput {
  name: string;
  abbr: string;
  city: string;
  conference: 'East' | 'West';
  division?: string;
  primaryColor: string;
  secondaryColor: string;
  arena?: string;
  gmName?: string;
  coachName?: string;
}

export function buildCustomFranchiseBlueprint(
  input: CustomFranchiseInput,
  existingIds: Set<string>
): ExpansionFranchiseBlueprint {
  const rawAbbr = input.abbr
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);
  let abbr = rawAbbr.length >= 2 ? rawAbbr : 'EXP';
  let suffix = 1;
  while (existingIds.has(abbr)) {
    abbr = `${abbr.slice(0, 2)}${suffix++}`;
  }

  const division =
    input.division ||
    (input.conference === 'East' ? 'Central' : 'Pacific');

  return {
    id: abbr,
    abbr,
    name: input.name.trim() || `${input.city.trim() || '신생'} 프랜차이즈`,
    city: input.city.trim() || abbr,
    nickname: input.name.trim().split(' ').slice(-1)[0] || abbr,
    conference: input.conference,
    division,
    colors: {
      primary: input.primaryColor || '#0ea5e9',
      secondary: input.secondaryColor || '#fdb927',
    },
    arena: input.arena?.trim() || `${input.city.trim() || abbr} Arena`,
    marketLabel: '사용자 커스텀 신생 마켓',
    gmName: input.gmName?.trim() || `${abbr} 초대 단장`,
    coachName: input.coachName?.trim() || `${abbr} 초대 감독`,
    description: '커미셔너가 직접 창단한 커스텀 NBA 확장 프랜차이즈입니다.',
    isPreset: false,
  };
}

/**
 * Computes balanced East/West conference realignment moves when adding or removing franchises.
 * Guarantees |East - West| <= 1 whenever possible.
 */
export function computeConferenceRealignment(
  existingTeams: Team[],
  addingFranchises: ExpansionFranchiseBlueprint[],
  removingTeamIds: string[] = [],
  preferredShiftTeamId?: string | null
): LeagueRealignmentMove[] {
  const removeSet = new Set(removingTeamIds);
  const remaining = existingTeams.filter((t) => !removeSet.has(t.id));

  let eastCount =
    remaining.filter((t) => t.conference === 'East').length +
    addingFranchises.filter((f) => f.conference === 'East').length;
  let westCount =
    remaining.filter((t) => t.conference === 'West').length +
    addingFranchises.filter((f) => f.conference === 'West').length;

  const moves: LeagueRealignmentMove[] = [];
  const movedIds = new Set<string>();

  // Shift West -> East when West exceeds East by 2 or more
  while (westCount - eastCount >= 2) {
    const westCandidates = remaining.filter((t) => t.conference === 'West' && !movedIds.has(t.id));
    if (westCandidates.length === 0) break;

    let chosen: Team | undefined;
    if (preferredShiftTeamId && !movedIds.has(preferredShiftTeamId)) {
      chosen = westCandidates.find((t) => t.id === preferredShiftTeamId);
    }
    if (!chosen) {
      for (const abbr of WEST_TO_EAST_PRIORITY) {
        const found = westCandidates.find((t) => t.id === abbr);
        if (found) {
          chosen = found;
          break;
        }
      }
    }
    if (!chosen) chosen = westCandidates[0];

    movedIds.add(chosen.id);
    const toDiv = chosen.id === 'MEM' || chosen.id === 'NOP' ? 'Southeast' : 'Central';
    moves.push({
      teamId: chosen.id,
      teamAbbr: chosen.abbr,
      teamName: chosen.name,
      fromConference: 'West',
      toConference: 'East',
      fromDivision: chosen.division,
      toDivision: toDiv,
    });
    westCount -= 1;
    eastCount += 1;
  }

  // Shift East -> West when East exceeds West by 2 or more
  while (eastCount - westCount >= 2) {
    const eastCandidates = remaining.filter((t) => t.conference === 'East' && !movedIds.has(t.id));
    if (eastCandidates.length === 0) break;

    let chosen: Team | undefined;
    if (preferredShiftTeamId && !movedIds.has(preferredShiftTeamId)) {
      chosen = eastCandidates.find((t) => t.id === preferredShiftTeamId);
    }
    if (!chosen) {
      for (const abbr of EAST_TO_WEST_PRIORITY) {
        const found = eastCandidates.find((t) => t.id === abbr);
        if (found) {
          chosen = found;
          break;
        }
      }
    }
    if (!chosen) chosen = eastCandidates[0];

    movedIds.add(chosen.id);
    const toDiv = chosen.id === 'ATL' || chosen.id === 'ORL' || chosen.id === 'MIA' ? 'Southwest' : 'Northwest';
    moves.push({
      teamId: chosen.id,
      teamAbbr: chosen.abbr,
      teamName: chosen.name,
      fromConference: 'East',
      toConference: 'West',
      fromDivision: chosen.division,
      toDivision: toDiv,
    });
    eastCount -= 1;
    westCount += 1;
  }

  return moves;
}

/**
 * Evaluates a player's protection priority for AI teams (max 8 standard players).
 * Protects franchise stars, high-upside youth (<= 24), and team-friendly deals,
 * while exposing bloated aging contracts and deep bench veterans.
 */
function scorePlayerProtectionValue(p: Player): number {
  let score = p.ovr * 2.4;
  // Youth upside bonus
  if (p.age <= 21) score += 22;
  else if (p.age <= 23) score += 16;
  else if (p.age <= 25) score += 9;
  else if (p.age >= 33) score -= (p.age - 32) * 5.5;

  // Star floor protection (never expose >= 84 OVR franchise core)
  if (p.ovr >= 88) score += 45;
  else if (p.ovr >= 84) score += 28;
  else if (p.ovr >= 80) score += 12;

  // Contract efficiency (bad overpaid vets are more likely to be exposed)
  const expectedSalM = Math.max(2, (p.ovr - 68) * 2.2);
  const actualSalM = p.salary / 1_000_000;
  if (actualSalM > expectedSalM + 10 && p.ovr < 84) {
    score -= (actualSalM - expectedSalM) * 0.9;
  } else if (actualSalM < expectedSalM - 4 && p.age <= 26) {
    score += 7;
  }

  if (p.isExpiring && p.ovr < 80) score -= 5;
  return score;
}

export function computeAiProtectionList(team: Team, maxProtected = 8): string[] {
  const standardPlayers = team.players.filter((p) => !p.isTwoWay);
  return [...standardPlayers]
    .sort((a, b) => scorePlayerProtectionValue(b) - scorePlayerProtectionValue(a) || b.ovr - a.ovr)
    .slice(0, Math.min(maxProtected, standardPlayers.length))
    .map((p) => p.id);
}

/**
 * Initializes the interactive Expansion Draft state.
 */
export function createExpansionDraftState(params: {
  existingTeams: Team[];
  newFranchises: ExpansionFranchiseBlueprint[];
  realignmentMoves: LeagueRealignmentMove[];
  takeOverTeamId?: string | null;
  maxProtectedPerTeam?: number;
  picksPerExpansionTeam?: number;
}): ExpansionDraftState {
  const maxProtected = params.maxProtectedPerTeam ?? 8;
  const picksPerTeam = params.picksPerExpansionTeam ?? 14;

  const protectionLists: Record<string, string[]> = {};
  const lossesByTeamId: Record<string, number> = {};

  for (const t of params.existingTeams) {
    protectionLists[t.id] = computeAiProtectionList(t, maxProtected);
    lossesByTeamId[t.id] = 0;
  }

  // Alternating / snake order across rounds
  const draftOrder: string[] = [];
  for (let r = 0; r < picksPerTeam; r++) {
    const order =
      r % 2 === 0
        ? params.newFranchises.map((f) => f.id)
        : [...params.newFranchises].reverse().map((f) => f.id);
    draftOrder.push(...order);
  }

  const totalPicks = draftOrder.length;
  // Standard NBA rule: with 30 teams and 2 expansion teams (28 picks), max 1 player lost per team
  const maxLossesPerExistingTeam = Math.max(
    1,
    Math.ceil(totalPicks / Math.max(1, params.existingTeams.length))
  );

  return {
    stage: 'protect',
    newFranchises: params.newFranchises,
    realignmentMoves: params.realignmentMoves,
    takeOverTeamId: params.takeOverTeamId ?? null,
    protectionLists,
    maxProtectedPerTeam: maxProtected,
    picksPerExpansionTeam: picksPerTeam,
    maxLossesPerExistingTeam,
    draftOrder,
    currentPickIdx: 0,
    selections: [],
    lossesByTeamId,
  };
}

export interface ExposedExpansionCandidate {
  player: Player;
  fromTeamId: string;
  fromTeamAbbr: string;
  fromTeamName: string;
}

/**
 * Returns all currently selectable unprotected players in the Expansion Draft.
 */
export function getAvailableExpansionPool(
  existingTeams: Team[],
  draftState: ExpansionDraftState
): ExposedExpansionCandidate[] {
  const draftedIds = new Set(draftState.selections.map((s) => s.playerId));
  const pool: ExposedExpansionCandidate[] = [];

  for (const t of existingTeams) {
    const losses = draftState.lossesByTeamId[t.id] ?? 0;
    if (losses >= draftState.maxLossesPerExistingTeam) continue;

    const protectedSet = new Set(draftState.protectionLists[t.id] ?? []);
    for (const p of t.players) {
      if (p.isTwoWay) continue;
      if (protectedSet.has(p.id)) continue;
      if (draftedIds.has(p.id)) continue;
      pool.push({
        player: p,
        fromTeamId: t.id,
        fromTeamAbbr: t.abbr,
        fromTeamName: t.name,
      });
    }
  }

  return pool.sort(
    (a, b) => b.player.ovr - a.player.ovr || a.player.age - b.player.age || a.player.salary - b.player.salary
  );
}

/**
 * AI expansion GM selection logic:
 * Balances positional depth, youth upside, and Expansion Year-1 cap efficiency.
 */
export function chooseAiExpansionPick(
  expansionTeamId: string,
  draftState: ExpansionDraftState,
  pool: ExposedExpansionCandidate[],
  cba: CBAConfig
): ExposedExpansionCandidate | null {
  if (pool.length === 0) return null;

  const myPicks = draftState.selections.filter((s) => s.expansionTeamId === expansionTeamId);
  const currentPayroll = myPicks.reduce((s, p) => s + p.salary, 0);
  const capTarget = cba.salaryCap * 0.85; // Expansion teams stay disciplined near cap

  const posCounts: Record<string, number> = { PG: 0, SG: 0, SF: 0, PF: 0, C: 0 };
  for (const pick of myPicks) {
    for (const k of ['PG', 'SG', 'SF', 'PF', 'C']) {
      if (pick.pos.includes(k)) posCounts[k] += 1;
    }
  }

  let best = pool[0];
  let bestScore = -Infinity;

  for (const cand of pool.slice(0, 60)) {
    const p = cand.player;
    let score = p.ovr * 2.1;

    // Youth & upside preference for new franchise
    if (p.age <= 23) score += 11;
    else if (p.age <= 26) score += 6;
    else if (p.age >= 32) score -= (p.age - 31) * 3.5;

    // Positional need balance
    const primaryPos = p.pos.split('/')[0].trim();
    const count = posCounts[primaryPos] ?? 2;
    if (count === 0) score += 10;
    else if (count === 1) score += 5;
    else if (count >= 4) score -= 9;

    // Cap discipline
    const projected = currentPayroll + p.salary;
    if (projected > cba.luxuryTax && p.ovr < 82) {
      score -= 18;
    } else if (projected > capTarget && p.salary > 18_000_000 && p.ovr < 80) {
      score -= 10;
    } else if (p.salary <= 8_000_000 && p.ovr >= 74) {
      score += 5;
    }

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

/**
 * Executes one pick in the Expansion Draft (pure state transition).
 */
export function executeExpansionDraftPick(
  existingTeams: Team[],
  draftState: ExpansionDraftState,
  playerId: string
): ExpansionDraftState {
  if (draftState.stage !== 'draft') return draftState;
  const expansionTeamId = draftState.draftOrder[draftState.currentPickIdx];
  if (!expansionTeamId) {
    return { ...draftState, stage: 'complete' };
  }

  const pool = getAvailableExpansionPool(existingTeams, draftState);
  const chosen = pool.find((c) => c.player.id === playerId);
  if (!chosen) return draftState;

  const franchise = draftState.newFranchises.find((f) => f.id === expansionTeamId);
  const pickNumber = draftState.currentPickIdx + 1;
  const round = Math.floor(draftState.currentPickIdx / Math.max(1, draftState.newFranchises.length)) + 1;

  const pickRecord: ExpansionDraftPick = {
    pickNumber,
    round,
    expansionTeamId,
    expansionTeamAbbr: franchise?.abbr ?? expansionTeamId,
    fromTeamId: chosen.fromTeamId,
    fromTeamAbbr: chosen.fromTeamAbbr,
    playerId: chosen.player.id,
    playerName: chosen.player.name,
    pos: chosen.player.pos,
    age: chosen.player.age,
    ovr: chosen.player.ovr,
    salary: chosen.player.salary,
  };

  const nextLosses = {
    ...draftState.lossesByTeamId,
    [chosen.fromTeamId]: (draftState.lossesByTeamId[chosen.fromTeamId] ?? 0) + 1,
  };
  const nextPickIdx = draftState.currentPickIdx + 1;
  const nextState: ExpansionDraftState = {
    ...draftState,
    currentPickIdx: nextPickIdx,
    selections: [...draftState.selections, pickRecord],
    lossesByTeamId: nextLosses,
  };

  const remainingPool = getAvailableExpansionPool(existingTeams, nextState);
  if (nextPickIdx >= nextState.draftOrder.length || remainingPool.length === 0) {
    nextState.stage = 'complete';
  }

  return nextState;
}

function recalcPayroll(team: Team): number {
  return (
    team.players.filter((p) => !p.isTwoWay).reduce((s, p) => s + p.salary, 0) +
    (team.deadCap ?? 0)
  );
}

/**
 * Finalizes the completed Expansion Draft:
 * - Removes drafted players from existing teams & updates payroll/OVR
 * - Creates full Team objects for each expansion franchise (roster, picks, tactics, GM/coach)
 * - Applies conference/division realignment moves
 */
export function finalizeLeagueExpansion(params: {
  existingTeams: Team[];
  draftState: ExpansionDraftState;
  cba: CBAConfig;
  season: string;
  currentDate: string;
}): { teams: Team[]; createdTeamIds: string[] } {
  const nextTeams = structuredClone(params.existingTeams);
  const startYear = parseInt(params.season.slice(0, 4), 10) || 2026;

  // 1. Apply conference realignment moves to existing teams
  for (const move of params.draftState.realignmentMoves) {
    const t = nextTeams.find((tm) => tm.id === move.teamId);
    if (t) {
      t.conference = move.toConference;
      t.division = move.toDivision;
    }
  }

  // 2. Collect drafted players per expansion team and remove from existing teams
  const draftedByExpansion: Record<string, Player[]> = {};
  for (const f of params.draftState.newFranchises) {
    draftedByExpansion[f.id] = [];
  }

  for (const sel of params.draftState.selections) {
    const srcTeam = nextTeams.find((t) => t.id === sel.fromTeamId);
    if (!srcTeam) continue;
    const idx = srcTeam.players.findIndex((p) => p.id === sel.playerId);
    if (idx < 0) continue;
    const [player] = srcTeam.players.splice(idx, 1);

    player.contractHistory = [
      {
        season: params.season,
        date: params.currentDate,
        teamAbbr: sel.expansionTeamAbbr,
        type: 'trade',
        summary: `[확장 드래프트 #${sel.pickNumber}] ${sel.fromTeamAbbr} → ${sel.expansionTeamAbbr} (${formatMillionsShort(player.salary)})`,
        annualSalary: player.salary,
      },
      ...(player.contractHistory ?? []),
    ];
    if (draftedByExpansion[sel.expansionTeamId]) {
      draftedByExpansion[sel.expansionTeamId].push(player);
    }
  }

  // Recalculate existing teams' payroll, OVR, and starterIds
  for (const t of nextTeams) {
    t.payroll = recalcPayroll(t);
    t.teamOvr = computeTeamOvr(t.players);
    if (t.starterIds) {
      const validIds = new Set(t.players.map((p) => p.id));
      t.starterIds = t.starterIds.filter((id) => validIds.has(id));
      if (t.starterIds.length < 5) {
        const extras = [...t.players]
          .filter((p) => !p.isTwoWay && !t.starterIds!.includes(p.id))
          .sort((a, b) => b.ovr - a.ovr)
          .slice(0, 5 - t.starterIds.length)
          .map((p) => p.id);
        t.starterIds = [...t.starterIds, ...extras];
      }
    }
  }

  // 3. Construct full Team objects for each expansion franchise
  const createdTeamIds: string[] = [];
  for (const f of params.draftState.newFranchises) {
    const roster = draftedByExpansion[f.id] ?? [];
    const payroll = roster.reduce((s, p) => s + p.salary, 0);
    const firstRound: Record<string, string> = {};
    const secondRound: Record<string, string> = {};
    for (let y = startYear + 1; y <= startYear + 7; y++) {
      firstRound[String(y)] = 'Own';
      secondRound[String(y)] = 'Own';
    }

    const starterIds = [...roster]
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 5)
      .map((p) => p.id);

    const newTeam: Team = {
      id: f.id,
      name: f.name,
      abbr: f.abbr,
      conference: f.conference,
      division: f.division,
      colors: { ...f.colors },
      payroll,
      deadCap: 0,
      deadCapNote: '',
      statusNote: `확장 창단 구단 (${f.arena})`,
      hardCap: null,
      note: f.description,
      teamOvr: computeTeamOvr(roster),
      gm: {
        name: f.gmName,
        direction: '신생 구단 육성 & 캡 유연성 확보',
        financeStyle: '유연한 캡 스페이스 운용',
        tradeStance: '드래프트 자산·젊은 코어 수집',
      },
      coach: {
        name: f.coachName,
        archetype: '신생 구단 문화 구축형',
        note: `${f.name} 초대 감독 (${f.arena})`,
        hotSeat: 10,
        rating: 80,
        salary: 6_500_000,
        yearsLeft: 4,
      },
      players: roster,
      picks: { firstRound, secondRound },
      tactics: { offense: 'pace_space', defense: 'switch_all', pace: 'fast' },
      starterIds,
      wins: 0,
      losses: 0,
      homeWins: 0,
      homeLosses: 0,
      awayWins: 0,
      awayLosses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      streak: 0,
      last10: [],
      chemistry: 76,
    };

    nextTeams.push(newTeam);
    createdTeamIds.push(newTeam.id);
  }

  return { teams: nextTeams, createdTeamIds };
}

/**
 * Contracts (dissolves) 1 or more franchises from the league (down to MIN_LEAGUE_TEAMS = 20):
 * - Disperses players either via reverse-standings Dispersal Draft or FA pool release
 * - Auto-realigns East/West conferences to stay balanced
 */
export function executeLeagueContraction(params: {
  teams: Team[];
  freeAgents: FreeAgent[];
  removeTeamIds: string[];
  mode: ContractionMode;
  season: string;
  currentDate: string;
}): { teams: Team[]; freeAgents: FreeAgent[]; summary: ContractionSummary } {
  const removeSet = new Set(params.removeTeamIds);
  const toRemove = params.teams.filter((t) => removeSet.has(t.id));
  if (toRemove.length === 0 || params.teams.length - toRemove.length < MIN_LEAGUE_TEAMS) {
    return {
      teams: params.teams,
      freeAgents: params.freeAgents,
      summary: {
        removedTeamIds: [],
        removedTeamNames: [],
        mode: params.mode,
        movedPlayersCount: 0,
        realignmentMoves: [],
        dispersalPicks: [],
      },
    };
  }

  const nextTeams = structuredClone(params.teams.filter((t) => !removeSet.has(t.id)));
  const nextFas = structuredClone(params.freeAgents);

  // Compute & apply realignment
  const realignmentMoves = computeConferenceRealignment(params.teams, [], params.removeTeamIds);
  for (const move of realignmentMoves) {
    const t = nextTeams.find((tm) => tm.id === move.teamId);
    if (t) {
      t.conference = move.toConference;
      t.division = move.toDivision;
    }
  }

  // Collect all players from contracted teams, sorted by OVR desc
  const pool: { player: Player; fromAbbr: string }[] = [];
  for (const rt of toRemove) {
    for (const p of rt.players) {
      pool.push({ player: structuredClone(p), fromAbbr: rt.abbr });
    }
  }
  pool.sort((a, b) => b.player.ovr - a.player.ovr || a.player.age - b.player.age);

  const dispersalPicks: ContractionSummary['dispersalPicks'] = [];

  if (params.mode === 'dispersal_draft') {
    // Reverse standings / OVR order (weakest teams pick first)
    const draftOrder = [...nextTeams].sort((a, b) => {
      const pctA = a.wins / Math.max(1, a.wins + a.losses);
      const pctB = b.wins / Math.max(1, b.wins + b.losses);
      if (pctA !== pctB) return pctA - pctB;
      return a.teamOvr - b.teamOvr;
    });

    let cursor = 0;
    for (const item of pool) {
      // Find next team with < 16 standard roster spots
      let placed = false;
      for (let attempt = 0; attempt < draftOrder.length; attempt++) {
        const dest = draftOrder[(cursor + attempt) % draftOrder.length];
        const stdCount = dest.players.filter((p) => !p.isTwoWay).length;
        if (stdCount < 16) {
          item.player.contractHistory = [
            {
              season: params.season,
              date: params.currentDate,
              teamAbbr: dest.abbr,
              type: 'trade',
              summary: `[해산 드래프트] ${item.fromAbbr} 해산 → ${dest.abbr} 지명`,
              annualSalary: item.player.salary,
            },
            ...(item.player.contractHistory ?? []),
          ];
          dest.players.push(item.player);
          dispersalPicks.push({
            toTeamId: dest.id,
            toTeamAbbr: dest.abbr,
            fromTeamAbbr: item.fromAbbr,
            playerName: item.player.name,
            pos: item.player.pos,
            ovr: item.player.ovr,
          });
          cursor = (cursor + attempt + 1) % draftOrder.length;
          placed = true;
          break;
        }
      }
      if (!placed) {
        nextFas.push({
          id: item.player.id,
          name: item.player.name,
          pos: item.player.pos,
          age: item.player.age,
          expectedDeal: '1yr 베테랑 미니멈',
          askingSalary: Math.max(2_200_000, Math.round(item.player.salary * 0.75)),
          draft: item.player.draft,
          note: `${item.fromAbbr} 구단 축소 해산으로 FA 전환`,
          ovr: item.player.ovr,
          ratings: { ...item.player.ratings },
        });
      }
    }
  } else {
    // Release all players into FA pool
    for (const item of pool) {
      nextFas.push({
        id: item.player.id,
        name: item.player.name,
        pos: item.player.pos,
        age: item.player.age,
        expectedDeal: item.player.ovr >= 82 ? '다년 주전 계약' : '단기 로테이션 계약',
        askingSalary: Math.max(2_200_000, Math.round(item.player.salary * 0.85)),
        draft: item.player.draft,
        note: `${item.fromAbbr} 구단 축소 해산으로 FA 시장 합류`,
        ovr: item.player.ovr,
        ratings: { ...item.player.ratings },
      });
    }
  }

  for (const t of nextTeams) {
    t.payroll = recalcPayroll(t);
    t.teamOvr = computeTeamOvr(t.players);
  }

  return {
    teams: nextTeams,
    freeAgents: nextFas.sort((a, b) => b.ovr - a.ovr),
    summary: {
      removedTeamIds: toRemove.map((t) => t.id),
      removedTeamNames: toRemove.map((t) => `${t.name} (${t.abbr})`),
      mode: params.mode,
      movedPlayersCount: pool.length,
      realignmentMoves,
      dispersalPicks,
    },
  };
}
