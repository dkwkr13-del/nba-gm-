import type { FreeAgencyState } from '../types/game';
import {
  finalizeFaSigningOnState,
  validateFaContractOffer,
  type FaOfferValidationResult,
} from './freeAgencyEngine';

type DirectOffer = Parameters<typeof validateFaContractOffer>[0];

export function validateDirectOffer(
  params: DirectOffer,
  market?: FreeAgencyState | null
): FaOfferValidationResult {
  const { team, fa, cba } = params;
  if (!market) return validateFaContractOffer(params);

  const commitments = market.offers.filter(
    (o) => o.status === 'verbal_agreed' || o.status === 'offer_sheet_rfa'
  );
  if (commitments.some((o) => o.faId === fa.id)) {
    return {
      valid: false,
      reasons: ['이미 구두 합의 또는 오퍼시트 매칭이 진행 중입니다.'],
      triggersHardCap: null,
    };
  }
  const current = validateFaContractOffer(params);
  if (!current.valid) return current;

  // 구두 합의 발효 후 상대가 매칭을 포기하는 경우까지 자리·예외 사용액을 검산한다.
  // 실제 체결 절차가 반환한 팀과 예외 장부만 읽고 저장, 소식 발행, 선수 의향 평가는 하지 않는다.
  const prior = commitments
    .filter((o) => o.teamId === team.id)
    .sort(
      (a, b) =>
        Number(a.status === 'offer_sheet_rfa') - Number(b.status === 'offer_sheet_rfa') ||
        (a.rfaMatchDeadline ?? '').localeCompare(b.rfaMatchDeadline ?? '')
    );
  if (!prior.length) return current;
  let projected = { teams: [team], freeAgents: params.freeAgents, freeAgency: market };
  for (const offer of prior) {
    const next = finalizeFaSigningOnState({
      ...projected,
      offer,
      cba,
      date: offer.rfaMatchDeadline ?? market.moratoriumEndDate,
    });
    if (!next.rejected)
      projected = { teams: next.teams, freeAgents: next.freeAgents, freeAgency: next.freeAgency };
  }
  const checked = validateFaContractOffer({
    ...params,
    team: projected.teams[0],
    freeAgents: projected.freeAgents,
    usage: projected.freeAgency.teamExceptions[team.id] ?? params.usage,
  });
  return {
    ...checked,
    reasons: checked.reasons.map((reason) => '구두 합의·매칭 대기분 반영 후 ' + reason),
  };
}
