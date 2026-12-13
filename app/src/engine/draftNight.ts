import { clubWantsStash, eligibleForStash, insistsOnStash } from './draftStash';
import type {
  CBAConfig,
  DraftContractType,
  DraftProspect,
  FreeAgent,
  OffseasonState,
  Player,
  ScoutingState,
  Team,
} from '../types/game';
import { generateAiTradeDownOffers } from './draftTradeEngine';
import { gradeBoard, publicRank, medicalNames, profileOf } from './draftIntel';
import { selectionFor } from './draftSelection';
import { getRookieScaleSalary, getSecondRoundSalary, prospectToPlayer } from './offseasonEngine';
import {bookRelease} from './financeBook';
import { computeTeamOvr } from '../utils/format';
import { detailFor } from './playerGrowth';
import { formatCeilingEstimate } from './scoutingEngine';

interface DraftState {
  teams: Team[];
  userTeamId: string | null;
  cba: CBAConfig;
  currentDate: string;
  scouting: ScoutingState | null;
}

export function releasedPlayer(p: Player, team: Team, year: number, cba: CBAConfig): FreeAgent {
  return {
    id: 'fa-' + year + '-draft-' + p.id,
    name: p.name,
    age: p.age,
    pos: p.pos,
    draft: p.draft,
    askingSalary: cba.vetMinCapHit,
    careerId:p.id,
    serviceRecord:p.serviceRecord,serviceYears:p.serviceRecord?.total??p.rookieMeta?.yearsPro,
    expectedDeal: 'Vet Min',
    note: team.abbr + ' 드래프트 로스터 조정',
    ovr: p.ovr,
    ratings: p.ratings,
    developmentProfile: detailFor(p),
    rookieMeta: p.rookieMeta,
    gLeagueStats:p.gLeagueStats,
    injuryHistory: p.injuryHistory,
    injury:p.injury,availability:p.availability,recovery:p.recovery,rebound:p.rebound,
    contractHistory: p.contractHistory,
  };
}

// 기존 정원 초과분까지 반영한다. 직접 지명은 필요한 인원을 정확히 골라야 확정된다.
export function makeDraftSpace(
  team: Team,
  twoWay: boolean,
  year: number,
  cba: CBAConfig,
  manualIds?: string | string[]
) {
  const group = team.players.filter((p) => !!p.isTwoWay === twoWay);
  const required = Math.max(0, group.length + 1 - (twoWay ? 3 : 15));
  const retention = (p: Player) =>
    p.ovr +
    ((p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear) === year
      ? 35
      : p.rookieMeta?.draftYear === year - 1 && !twoWay
        ? 6
        : 0) -
    (p.isExpiring ? 5 : 0);
  const ids = typeof manualIds === 'string' ? (manualIds ? [manualIds] : []) : manualIds;
  const cuts = ids
    ? group.filter((p) => ids.includes(p.id))
    : group.sort((a, b) => retention(a) - retention(b)).slice(0, required);
  if (cuts.length !== required || (ids && ids.length !== required)) return;
  const out = new Set(cuts.map((p) => p.id));
  team.players = team.players.filter((p) => !out.has(p.id));
  team.starterIds = team.starterIds?.filter((id) => !out.has(id));
  for (const p of cuts) {
    if (p.isTwoWay) continue;
    bookRelease(team,p,year-1,'드래프트 방출',false,0,year+'-06-25');
  }
  return cuts.map((p) => releasedPlayer(p, team, year, cba));
}

// 드래프트데이 §6.1. 기대 순위와의 차이는 첫 기분만 바꾸며 능력치나 성장 상한은 바꾸지 않는다.
function arrivalReaction(rookie: Player, p: DraftProspect, s: ScoutingState | null, ourTeam: boolean) {
  const rep = s?.reports[p.id],
    meta = rookie.rookieMeta!;
  const c = rep?.combine;
  const expected = publicRank(p, rep);
  // 미지명 계약의 내부 표기 61은 지명 순위가 아니다.
  const diff = meta.draftPick > 60 ? 0 : expected - meta.draftPick;
  const h = detailFor(rookie).hidden;
  const value =
    diff >= 5
      ? 10 + Math.round(h.winning * 10)
      : diff <= -8
        ? -15 - Math.round(h.ego * 10)
        : diff <= -3
          ? -5 - Math.round(h.ego * 5)
          : 0;
  const relationship = ourTeam
    ? rep?.workoutStatus === 'completed'
      ? 3
      : rep?.cold
        ? -5
        : 0
    : s?.aiWorkouts?.[p.id]?.includes(rookie.contractHistory?.[0]?.teamAbbr ?? '')
      ? 3
      : 0;
  rookie.morale = Math.max(35, Math.min(99, 74 + value + relationship));
  meta.arrival =
    meta.draftPick > 60
      ? '투웨이 계약으로 프로 무대에 도전합니다.'
      : value > 0
        ? '예상보다 일찍 이름이 불려 자신감을 얻었습니다.'
        : value <= -15
          ? '예상보다 크게 밀려 실망했습니다. 입단 면담에서 역할을 조율하세요.'
          : value < 0
            ? '기대보다 차례가 늦어져 아쉬워합니다.'
            : '예상한 지명 구간에 안착했습니다.';
  if (c && c.attendance !== 'outside' && c.attendance !== 'absent') {
    meta.combineSummary = [
      c.score !== undefined ? c.score + '점' : '부분 참가',
      c.makes !== undefined ? '슈팅 ' + c.makes + '/15' : '',
      c.skills ? '패스 ' + c.skills.passing + '/10' : '',
      medicalNames[c.medical],
    ]
      .filter(Boolean)
      .join(' · ');
  }
}

export function applyRecruitInfo(rookie: Player, p: DraftProspect, s: ScoutingState, date: string) {
  const rep = s.reports[p.id];
  const { projection, potential } = gradeBoard(p, rep, date);
  const meta = rookie.rookieMeta!;
  meta.evaluation = projection;
  meta.initialEstimate = meta.currentEstimate = formatCeilingEstimate(potential, rep?.stage === 'workout');
  arrivalReaction(rookie, p, s, true);
  return projection;
}

export type DraftAction =
  | 'one'
  | 'round'
  | 'remaining'
  | 'untilUser'
  | { prospectId: string; contractType?: DraftContractType; waiveId?: string | string[] };

// 소유권과 계약을 매번 다시 확인한다. 일괄 진행도 한 장씩 같은 규칙으로 처리한다.
export function runPicks(state: DraftState, off: OffseasonState, action: DraftAction) {
  if (off.stage !== 'draft') return;
  const { userTeamId, cba, scouting, currentDate } = state;
  const teams = structuredClone(state.teams);
  const byId = new Map(teams.map((t) => [t.id, t]));
  const next = {
    ...off,
    selections: [...off.selections],
    activeTradeOffers: [] as OffseasonState['activeTradeOffers'],
  };
  const released: FreeAgent[] = [];
  const logs: string[] = [];
  const firstCount=off.pickSlots.filter(sl=>sl.round===1).length;
  const stop=action==='round'&&off.currentPickIdx<firstCount?firstCount:off.pickSlots.length;
  const manual = typeof action === 'object';
  while (next.currentPickIdx < stop) {
    const slot = next.pickSlots[next.currentPickIdx];
    const team = byId.get(slot?.ownerTeamId);
    if (!team || !next.availableProspects.length) return;
    const mine = team.id === userTeamId;
    if (mine && action === 'untilUser') break;
    if (manual && !mine) return;
    const { pickNumber, round, originalTeamId } = slot;
    const { prospect, reason } = manual
      ? { prospect: next.availableProspects.find((p) => p.id === action.prospectId), reason: '단장 직접 지명' }
      : selectionFor(team, next.availableProspects, pickNumber, scouting ?? undefined, mine);
    if (!prospect) return;
    const tw = team.players.filter((p) => p.isTwoWay);
    const std = team.players.filter((p) => !p.isTwoWay);
    const declared = insistsOnStash(prospect);
    if (manual && action.contractType === 'stash' && !eligibleForStash(prospect)) return;
    const stash =
      declared || (manual ? action.contractType === 'stash' : !mine && clubWantsStash(prospect, pickNumber));
    if (stash && manual && action.waiveId?.length) return;
    const contractType = stash
      ? 'stash'
      : round === 1
        ? 'rookie_scale_1r'
        : manual
          ? (action.contractType ?? 'second_round_std')
          : tw.length < 3 && (std.length >= 15 || pickNumber >= 43)
            ? 'two_way'
            : 'second_round_std';
    if (
      !stash &&
      manual &&
      action.contractType &&
      (round === 1) !== (action.contractType === 'rookie_scale_1r')
    )
      return;
    const isTw = contractType === 'two_way';
    const salary = stash
      ? 0
      : isTw
        ? cba.twoWaySalary
        : round === 1
          ? getRookieScaleSalary(pickNumber, cba.salaryCap / 164_961_000)
          : getSecondRoundSalary(pickNumber, cba);
    const cuts = stash
      ? []
      : makeDraftSpace(team, isTw, off.draftYear, cba, manual ? (action.waiveId ?? []) : undefined);
    if (!cuts) return;
    released.push(...cuts);
    const releaseNote = stash
      ? declared
        ? ' · 선수 해외 잔류 선언'
        : ' · 해외 지명권 보유'
      : cuts.length
        ? ' · ' + cuts.map((p) => p.name).join(', ') + ' 방출'
        : '';
    const rank = publicRank(prospect, scouting?.reports[prospect.id]);
    const boardRank = (scouting?.bigBoardIds.indexOf(prospect.id) ?? -1) + 1 || undefined;
    let projection, arrival;
    if (contractType === 'stash') {
      if (mine && scouting)
        projection = gradeBoard(prospect, scouting.reports[prospect.id], currentDate).projection;
      const right = {
        prospect: { ...prospect, developmentProfile: structuredClone(profileOf(prospect)) },
        year: off.draftYear,
        pick: pickNumber,
        playerDecision: declared,
        projection,
        reports: [],
      };
      (team.draftRights ??= []).push(right);
      arrival =
        (declared ? '선수가 해외 잔류를 선언했습니다.' : '구단이 해외 잔류를 선택했습니다.') +
        ' ' +
        (off.draftYear + 3) +
        '년 드래프트까지 합류 가능합니다.';
    } else {
      const rookie = prospectToPlayer(prospect, team.abbr, pickNumber, off.draftYear, salary, contractType);
      projection = mine && scouting ? applyRecruitInfo(rookie, prospect, scouting, currentDate) : undefined;
      if (!projection) arrivalReaction(rookie, prospect, scouting, false);
      arrival = mine ? rookie.rookieMeta?.arrival : undefined;
      team.players.push(rookie);
      team.payroll = team.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, team.deadCap);
      team.teamOvr = computeTeamOvr(team.players);
    }
    next.availableProspects = next.availableProspects.filter((p) => p.id !== prospect.id);
    next.selections.push({
      pickNumber,
      round,
      teamId: team.id,
      originalTeamId,
      prospect,
      salary,
      contractType,
      reason,
      publicRank: rank,
      boardRank,
      projection,
      arrival,
    });
    logs.push(
      '[' +
        round +
        'R #' +
        pickNumber +
        '] ' +
        team.abbr +
        ' · ' +
        prospect.name +
        ' (' +
        prospect.pos +
        ') · ' +
        reason +
        releaseNote
    );
    next.currentPickIdx++;
    if (manual || action === 'one') break;
  }
  if (!logs.length) return;
  if (next.currentPickIdx === next.pickSlots.length) next.stage = 'udfa_tw';
  else if (userTeamId && next.pickSlots[next.currentPickIdx].ownerTeamId === userTeamId) {
    next.activeTradeOffers = generateAiTradeDownOffers({
      teams,
      userTeamId,
      offseason: next,
      cba,
      seasonStartYear: off.draftYear - 1,
    });
  }
  return { teams, offseason: next, logs, released };
}
