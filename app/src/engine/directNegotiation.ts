import type { Team, FreeAgent, CBAConfig, FaContractOffer, FreeAgencyState } from '../types/game';
import {
  validateCommitments,
  matchingOffer,
  validateFaContractOffer,
  type FaOfferValidationResult,
} from './freeAgencyEngine';

type DirectOffer = Parameters<typeof validateFaContractOffer>[0];

export function validateDirectOffer(
  params: DirectOffer,
  market?: FreeAgencyState | null
): FaOfferValidationResult {
  if (!market) return validateFaContractOffer(params);
  if (market.currentDate > market.closingDate)
    return {
      valid: false,
      reasons: ['신규 제안이 마감되어 남은 오퍼시트만 처리합니다.'],
      triggersHardCap: null,
    };
  return validateCommitments(params, market);
}

/** 새 오퍼시트가 들어온 뒤에 구단이 결정할 때는 그 직전까지의 다른 약속도 함께 확인한다. */
export function matchPreview(
  team: Team,
  fa: FreeAgent,
  offer: FaContractOffer,
  players: FreeAgent[],
  cba: CBAConfig,
  market: FreeAgencyState
) {
  if (
    offer.status !== 'offer_sheet_rfa' ||
    offer.faId !== fa.id ||
    !market.offers.some((o) => o.id === offer.id && o.status === 'offer_sheet_rfa') ||
    (offer.rfaMatchDeadline && offer.rfaMatchDeadline < market.currentDate)
  )
    return;
  return matchingOffer(team, fa, offer, players, cba, market);
}
