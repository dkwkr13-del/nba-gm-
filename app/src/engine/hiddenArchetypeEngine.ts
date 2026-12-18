import type {
  FreeAgent,
  HiddenArchetypeTrigger,
  InboxMessage,
  Player,
  PlayerHiddenArchetype,
  Team,
} from '../types/game';
import { ensurePlayer2KProfile } from './badgeEngine';

/**
 * 히든 아키타입 엔진 (룰_선수시스템 §29-D · §95-E · §96-D).
 *
 * - HD-01~14: 스카우팅으로 절대 발견 불가. 선수 고유(이름 해시 + 히든 프로필) 잠재 보유.
 * - 조건(플레이오프 · 클러치 · 홈/원정 · 라이벌 · 전국 중계 · 트레이드 직후 · 계약해 · 부상 복귀 · 케미스트리)
 *   충족 시 효과가 '발동'되며, 누적 발동 횟수가 공개 기준에 도달하면 GM 에게만 공개된다.
 * - HD 다중 보유 최대 2개 · 충돌 시 더 강한 효과만 적용 (합산 금지, §96-D).
 */

export type HiddenArchetypeCode =
  | 'HD-01'
  | 'HD-02'
  | 'HD-03'
  | 'HD-04'
  | 'HD-05'
  | 'HD-06'
  | 'HD-07'
  | 'HD-08'
  | 'HD-09'
  | 'HD-10'
  | 'HD-11'
  | 'HD-12'
  | 'HD-13'
  | 'HD-14';

export interface HiddenArchetypeDef {
  code: HiddenArchetypeCode;
  nameEn: string;
  nameKo: string;
  trigger: string;
  effect: string;
  /** 이 횟수만큼 발동되면 GM 에게 공개 (§95-E 발동 신호) */
  revealAfter: number;
  /** 경기 내 효과인지, 성장/메디컬(비경기) 효과인지 */
  scope: 'game' | 'team' | 'progression' | 'medical';
}

export const HIDDEN_ARCHETYPE_CATALOG: HiddenArchetypeDef[] = [
  { code: 'HD-01', nameEn: 'Silent Assassin', nameKo: '사일런트 어새신', trigger: '플레이오프 경기 (미디어 노출 낮은 선수)', effect: 'PO 전 능력치 +8 · 클러치 슈팅 상승', revealAfter: 3, scope: 'game' },
  { code: 'HD-02', nameEn: 'Chaos Gremlin', nameKo: '카오스 그렘린', trigger: '상대 로테이션에 슈퍼스타(OVR 90+) 존재', effect: '에이스 봉쇄 DEF +12', revealAfter: 3, scope: 'game' },
  { code: 'HD-03', nameEn: 'The Virus', nameKo: '더 바이러스', trigger: '팀 케미스트리 90+', effect: '팀 전체 공격 효율 상승', revealAfter: 5, scope: 'team' },
  { code: 'HD-04', nameEn: 'Locker Room Cancer', nameKo: '라커룸 캔서', trigger: '팀 케미스트리 30 이하', effect: '팀 전체 공수 추가 하락', revealAfter: 5, scope: 'team' },
  { code: 'HD-05', nameEn: 'Late Bloomer', nameKo: '레이트 블루머', trigger: '26세 이후 특정 오프시즌', effect: '1회성 OVR 급성장 (+4~6)', revealAfter: 1, scope: 'progression' },
  { code: 'HD-06', nameEn: 'One-Year Wonder', nameKo: '원이어 원더', trigger: '계약 만료(계약해) 시즌', effect: '계약해 전 능력치 +10 · 이후 반동 하락', revealAfter: 10, scope: 'game' },
  { code: 'HD-07', nameEn: 'Playoff Ghost', nameKo: '플레이오프 고스트', trigger: '플레이오프 경기', effect: 'PO 전 능력치 -8', revealAfter: 3, scope: 'game' },
  { code: 'HD-08', nameEn: 'Iron Man', nameKo: '아이언맨', trigger: '부상 복귀 · 시즌 상시', effect: '부상 확률 -30% · 피로 누적 절반 · 복귀 즉시 정상 컨디션', revealAfter: 1, scope: 'medical' },
  { code: 'HD-09', nameEn: 'The Weatherman', nameKo: '웨더맨', trigger: '홈/원정', effect: '홈 +6 / 원정 -6', revealAfter: 12, scope: 'game' },
  { code: 'HD-10', nameEn: 'Chemistry Catalyst', nameKo: '케미스트리 촉매', trigger: '팀 케미스트리 50 이하', effect: '팀 분위기 반전 · 케미 페널티 상쇄', revealAfter: 5, scope: 'team' },
  { code: 'HD-11', nameEn: 'Rivalry Igniter', nameKo: '라이벌 점화자', trigger: '지정 라이벌 팀 상대', effect: '전 능력치 +5 (PO +3 추가)', revealAfter: 3, scope: 'game' },
  { code: 'HD-12', nameEn: 'Big Game Hunter', nameKo: '빅게임 헌터', trigger: '전국 중계 · 플레이오프', effect: '빅게임 +6 / 일반 경기 -2', revealAfter: 5, scope: 'game' },
  { code: 'HD-13', nameEn: 'Mentor Catalyst', nameKo: '멘토 촉매자', trigger: '베테랑(30+) 멘토 — 오프시즌', effect: '팀 25세 이하 성장 가속', revealAfter: 1, scope: 'progression' },
  { code: 'HD-14', nameEn: 'Trade Deadline Surge', nameKo: '트레이드 서지', trigger: '트레이드 이적 직후 15경기', effect: '[70%] +8 허니문 / [30%] -5 적응 실패', revealAfter: 10, scope: 'game' },
];

export const HIDDEN_ARCHETYPE_BY_CODE: Record<string, HiddenArchetypeDef> = Object.fromEntries(
  HIDDEN_ARCHETYPE_CATALOG.map((d) => [d.code, d])
);

function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** 서로 함께 보유할 수 없는 조합 */
const CONFLICTS: [HiddenArchetypeCode, HiddenArchetypeCode][] = [
  ['HD-01', 'HD-07'],
  ['HD-12', 'HD-07'],
  ['HD-03', 'HD-04'],
  ['HD-04', 'HD-10'],
];

/** 잠재 HD 보유 확률 (리그 약 22% 1개 · 약 4% 2개) */
export const HD_HOLD_PROB = 0.22;
export const HD_SECOND_PROB = 0.18;

type HdSubject = Pick<Player, 'id' | 'name' | 'pos' | 'age' | 'ovr' | 'ratings'> &
  Partial<Pick<Player, 'subRatings' | 'badges' | 'hiddenProfile' | 'hiddenArchetypes'>>;

const latentCache = new WeakMap<object, PlayerHiddenArchetype[]>();

/**
 * 선수의 잠재 히든 아키타입 (저장값 우선, 없으면 이름 해시 + 히든 프로필로 결정론적 산출).
 * 이름 기반이므로 FA·트레이드로 ID 가 바뀌어도 동일 선수는 동일 HD 를 유지한다.
 */
export function getLatentHiddenArchetypes(player: HdSubject | FreeAgent): PlayerHiddenArchetype[] {
  if (player.hiddenArchetypes) return player.hiddenArchetypes;
  const cached = latentCache.get(player);
  if (cached) return cached;

  const { subRatings: s, hiddenProfile: h } = ensurePlayer2KProfile(player as Player);
  const key = player.name || player.id;
  const out: PlayerHiddenArchetype[] = [];
  if (hash01(`${key}|hd-hold`) < HD_HOLD_PROB) {
    const iq = (s.shotIQ + s.passIQ + s.helpDefIQ) / 3;
    const pool: [HiddenArchetypeCode, number][] = [
      ['HD-01', h.clutch >= 80 && player.ovr <= 86 ? 3 : 0],
      ['HD-02', Math.max(s.perimeterDef, s.steal) >= 76 && player.ovr <= 85 ? 3 : 0],
      ['HD-03', s.passIQ >= 76 ? 2 : 0],
      ['HD-04', h.workEthic <= 74 ? 2 : 0],
      ['HD-05', player.age <= 25 && h.workEthic >= 84 && player.ovr <= 80 ? 3 : 0],
      ['HD-06', player.ovr <= 82 ? 2 : 0],
      ['HD-07', h.clutch <= 68 && player.ovr >= 76 ? 2 : 0],
      ['HD-08', h.durability >= 85 ? 3 : 0],
      ['HD-09', 2],
      ['HD-10', iq >= 72 && player.age >= 26 ? 2 : 0],
      ['HD-11', 2],
      ['HD-12', h.clutch >= 76 ? 2 : 0],
      ['HD-13', player.age >= 29 && iq >= 72 ? 3 : 0],
      ['HD-14', 2],
    ];
    const pick = (salt: string, exclude: HiddenArchetypeCode[]): HiddenArchetypeCode | null => {
      const cand = pool.filter(
        ([c, w]) =>
          w > 0 &&
          !exclude.includes(c) &&
          !CONFLICTS.some(([a, b]) => (a === c && exclude.includes(b)) || (b === c && exclude.includes(a)))
      );
      const total = cand.reduce((acc, [, w]) => acc + w, 0);
      if (total <= 0) return null;
      let r = hash01(`${key}|${salt}`) * total;
      for (const [c, w] of cand) {
        r -= w;
        if (r < 0) return c;
      }
      return cand[cand.length - 1][0];
    };
    const first = pick('hd-a', []);
    if (first) {
      out.push(mkLatent(first, key));
      if (hash01(`${key}|hd-second`) < HD_SECOND_PROB) {
        const second = pick('hd-b', [first]);
        if (second) out.push(mkLatent(second, key));
      }
    }
  }
  latentCache.set(player, out);
  return out;
}

function mkLatent(code: HiddenArchetypeCode, key: string): PlayerHiddenArchetype {
  const base: PlayerHiddenArchetype = { code, revealed: false, activations: 0 };
  if (code === 'HD-14') base.variant = hash01(`${key}|hd14`) < 0.7 ? 'surge' : 'slump';
  return base;
}

export function hasHiddenArchetype(player: HdSubject | FreeAgent, code: HiddenArchetypeCode): boolean {
  return getLatentHiddenArchetypes(player).some((h) => h.code === code);
}

/** UI 표시용: 공개된(발동 확인) HD 만 반환 — 미공개 HD 는 어떤 화면에도 노출하지 않음 */
export function getRevealedHiddenArchetypes(player: HdSubject | FreeAgent): PlayerHiddenArchetype[] {
  return (player.hiddenArchetypes ?? []).filter((h) => h.revealed);
}

// ─────────────────────────────────────────────────────────────────────────────
// 경기 컨텍스트 & 효과
// ─────────────────────────────────────────────────────────────────────────────

export interface HiddenGameContext {
  gameId: string;
  date: string;
  isPlayoff: boolean;
  isHome: boolean;
  isNationalTv: boolean;
  team: Team;
  opponent: Team;
  opponentHasSuperstar: boolean;
}

/** 전국 중계(ESPN/TNT Prime Time) 판정: 이벤트 경기 + 정규시즌 약 1/7 결정론적 선정 */
export function isNationalTvGame(gameId: string, eventType?: string, isPlayoff = false): boolean {
  if (isPlayoff) return true;
  if (
    eventType === 'christmas' ||
    eventType === 'opening_night' ||
    eventType === 'mlk_day' ||
    eventType === 'nba_cup_qf' ||
    eventType === 'nba_cup_sf' ||
    eventType === 'nba_cup_final'
  ) {
    return true;
  }
  if (eventType === 'preseason') return false;
  return hash01(`tv|${gameId}`) < 0.14;
}

/** HD-11: 선수별 지정 라이벌 = 같은 디비전 상대 중 이름 해시로 고정된 1~2팀 */
export function isDesignatedRival(player: HdSubject, team: Team, opponent: Team): boolean {
  if (!team.division || team.division !== opponent.division) return false;
  return hash01(`${player.name}|rival|${opponent.id}`) < 0.4;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

/** HD-14: 최근 트레이드 이적 후 경과 일수 (약 2일 = 1경기) */
function daysSinceTradeJoin(player: Player, date: string): number | null {
  const last = (player.contractHistory ?? []).find((h) => h.type === 'trade' || h.type === 'sign_and_trade');
  if (!last) return null;
  const d = daysBetween(last.date, date);
  return d >= 0 ? d : null;
}

export interface HiddenEdge {
  off: number;
  def: number;
  /** 클러치(접전 4쿼터) 슈팅 가산 — 라이브 엔진용 */
  clutch: number;
  trigger: HiddenArchetypeTrigger | null;
}

const NO_EDGE: HiddenEdge = { off: 0, def: 0, clutch: 0, trigger: null };

/**
 * 한 선수의 경기 컨텍스트별 HD 효과 (능력치 포인트).
 * 여러 HD 가 동시에 조건을 만족하면 절대값이 가장 큰 효과 1개만 적용 (§96-D 합산 금지).
 */
export function computeHiddenArchetypeEdge(player: Player, ctx: HiddenGameContext): HiddenEdge {
  // 레거시 목(mock) 선수(2K 프로필 없음)는 HD 미적용 — 기존 회귀 테스트 보존
  if (!player.subRatings && !player.hiddenArchetypes) return NO_EDGE;
  const latent = getLatentHiddenArchetypes(player);
  if (latent.length === 0) return NO_EDGE;
  let best: HiddenEdge = NO_EDGE;
  let bestMag = 0;
  const consider = (code: string, off: number, def: number, context: string, clutch = 0, record = true) => {
    const mag = Math.max(Math.abs(off), Math.abs(def));
    if (mag > bestMag) {
      bestMag = mag;
      best = {
        off,
        def,
        clutch,
        trigger: record
          ? { playerId: player.id, playerName: player.name, teamId: ctx.team.id, code, context, delta: off !== 0 ? off : def }
          : null,
      };
    }
  };

  for (const h of latent) {
    switch (h.code) {
      case 'HD-01':
        if (ctx.isPlayoff) consider('HD-01', 8, 8, '플레이오프 클러치', 0.04);
        break;
      case 'HD-02':
        if (ctx.opponentHasSuperstar) consider('HD-02', 0, 12, '상대 에이스 봉쇄');
        break;
      case 'HD-06':
        if (player.isExpiring && !ctx.isPlayoff) consider('HD-06', 10, 10, '계약해 시즌');
        break;
      case 'HD-07':
        if (ctx.isPlayoff) consider('HD-07', -8, -8, '플레이오프 부진', -0.04);
        break;
      case 'HD-09':
        consider('HD-09', ctx.isHome ? 6 : -6, ctx.isHome ? 6 : -6, ctx.isHome ? '홈 경기' : '원정 경기');
        break;
      case 'HD-11':
        if (isDesignatedRival(player, ctx.team, ctx.opponent)) {
          const v = ctx.isPlayoff ? 8 : 5;
          consider('HD-11', v, v, `라이벌 ${ctx.opponent.abbr} 상대`);
        }
        break;
      case 'HD-12':
        if (ctx.isNationalTv) consider('HD-12', 6, 6, ctx.isPlayoff ? '플레이오프 빅게임' : '전국 중계 빅게임', 0.03);
        else if (!ctx.isPlayoff) consider('HD-12', -2, -2, '일반 경기 집중력 저하', 0, false);
        break;
      case 'HD-14': {
        const d = daysSinceTradeJoin(player, ctx.date);
        if (d !== null && d <= 30) {
          if (h.variant === 'slump') {
            if (d <= 20) consider('HD-14', -5, -5, '이적 직후 적응 실패');
          } else {
            consider('HD-14', 8, 8, '이적 직후 허니문');
          }
        }
        break;
      }
      default:
        break;
    }
  }
  return best;
}

/** 팀 단위 HD (케미스트리형): 팀 전력 보정 + 발동 기록 */
export function computeTeamHiddenChemistryEdge(
  team: Team,
  rotation: Player[]
): { off: number; def: number; triggers: HiddenArchetypeTrigger[] } {
  const chem = team.chemistry;
  if (chem === undefined) return { off: 0, def: 0, triggers: [] };
  let off = 0;
  let def = 0;
  const triggers: HiddenArchetypeTrigger[] = [];
  const seen = new Set<string>();
  for (const p of rotation.slice(0, 10)) {
    if (!p.subRatings && !p.hiddenArchetypes) continue;
    for (const h of getLatentHiddenArchetypes(p)) {
      if (seen.has(h.code)) continue; // 같은 HD 중복 합산 금지
      if (h.code === 'HD-03' && chem >= 90) {
        off += 1.5;
        seen.add(h.code);
        triggers.push({ playerId: p.id, playerName: p.name, teamId: team.id, code: 'HD-03', context: `케미스트리 ${chem}`, delta: 3 });
      } else if (h.code === 'HD-04' && chem <= 30) {
        off -= 2.5;
        def -= 2.5;
        seen.add(h.code);
        triggers.push({ playerId: p.id, playerName: p.name, teamId: team.id, code: 'HD-04', context: `케미스트리 ${chem}`, delta: -5 });
      } else if (h.code === 'HD-10' && chem <= 50) {
        off += 1.0;
        def += 1.0;
        seen.add(h.code);
        triggers.push({ playerId: p.id, playerName: p.name, teamId: team.id, code: 'HD-10', context: `케미스트리 ${chem}`, delta: 2 });
      }
    }
  }
  return { off, def, triggers };
}

// ─────────────────────────────────────────────────────────────────────────────
// 발동 누적 & 공개 (스토어에서 호출)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 선수 객체(가변)에 HD 발동 1회를 기록한다. 처음으로 공개 기준을 넘으면 true 반환.
 */
export function recordHiddenActivation(player: Player, code: string, date: string): boolean {
  const list = (player.hiddenArchetypes ?? getLatentHiddenArchetypes(player)).map((h) => ({ ...h }));
  const entry = list.find((h) => h.code === code);
  if (!entry) return false;
  entry.activations += 1;
  if (!entry.firstActivatedDate) entry.firstActivatedDate = date;
  let revealedNow = false;
  const def = HIDDEN_ARCHETYPE_BY_CODE[code];
  if (!entry.revealed && def && entry.activations >= def.revealAfter) {
    entry.revealed = true;
    entry.revealedDate = date;
    revealedNow = true;
  }
  player.hiddenArchetypes = list;
  return revealedNow;
}

export function buildHiddenRevealInbox(player: Player, teamAbbr: string, code: string, date: string, context: string): InboxMessage {
  const def = HIDDEN_ARCHETYPE_BY_CODE[code];
  return {
    id: `msg-hd-${player.id}-${code}-${date}`,
    date,
    category: 'scouting' as InboxMessage['category'],
    senderName: '분석 코디네이터',
    senderRole: 'Hidden Trait Analysis',
    subject: `[히든 아키타입 발동] ${player.name} — ${code} ${def?.nameKo ?? ''}`,
    body:
      `${teamAbbr} ${player.name} 선수에게서 스카우팅 리포트에 없던 숨은 기질이 반복 확인되었습니다.\n\n` +
      `• 발동 조건: ${def?.trigger ?? context} (최근: ${context})\n` +
      `• 효과: ${def?.effect ?? ''}\n` +
      `• 이 정보는 GM 전용입니다. 팬·미디어·타 구단 스카우팅에는 표시되지 않습니다.`,
    read: false,
    requiresAction: false,
    targetPlayerId: player.id,
    quickLinkTab: 'roster',
    quickLinkLabel: '선수 프로필 확인',
  };
}

/**
 * 경기 결과의 HD 발동 기록을 팀 선수들에게 반영 (가변 업데이트).
 * 유저 팀 선수의 HD 가 처음 공개될 때만 인박스를 생성한다.
 */
export function applyHiddenTriggersInPlace(
  teams: Team[],
  triggers: HiddenArchetypeTrigger[] | undefined,
  date: string,
  userTeamId: string | null
): InboxMessage[] {
  if (!triggers || triggers.length === 0) return [];
  const inbox: InboxMessage[] = [];
  const teamById = new Map(teams.map((t) => [t.id, t]));
  for (const tr of triggers) {
    const team = teamById.get(tr.teamId);
    const player = team?.players.find((p) => p.id === tr.playerId);
    if (!team || !player) continue;
    const revealed = recordHiddenActivation(player, tr.code, date);
    if (revealed && team.id === userTeamId) {
      inbox.push(buildHiddenRevealInbox(player, team.abbr, tr.code, date, tr.context));
    }
  }
  return inbox;
}

/** 불변 버전: 트리거가 있는 팀/선수만 복제해 새 배열 반환 */
export function applyHiddenTriggersImmutable(
  teams: Team[],
  triggers: HiddenArchetypeTrigger[] | undefined,
  date: string,
  userTeamId: string | null
): { teams: Team[]; inbox: InboxMessage[] } {
  if (!triggers || triggers.length === 0) return { teams, inbox: [] };
  const touched = new Set(triggers.map((t) => t.teamId));
  const nextTeams = teams.map((t) => (touched.has(t.id) ? { ...t, players: t.players.map((p) => ({ ...p })) } : t));
  const inbox = applyHiddenTriggersInPlace(nextTeams, triggers, date, userTeamId);
  return { teams: nextTeams, inbox };
}
