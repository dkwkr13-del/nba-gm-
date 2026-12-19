import { useMemo, useState } from 'react';
import { applyQuickFilters } from '../engine/playerFilterEngine';
import { PlayerQuickFilterBar } from './PlayerQuickFilterBar';
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FastForward,
  FileSignature,
  Flame,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Unlock,
  UserPlus,
} from 'lucide-react';
import {
  buildFaPriorityProfile,
  computeContractTotalValue,
  computeFaMarketSalary,
  computeTeamCapSheet,
  createEmptyExceptionUsage,
  evaluateFaOfferInterest,
  evaluateSignAndTradeAI,
  FA_ROLE_PROMISE_META,
  getExceptionCeilingForFa,
  getExceptionLabel,
  getPlayerMaxSalary,
  getRecommendedRolePromiseForFa,
  validateFaContractOffer,
  validateSignAndTrade,
} from '../engine/freeAgencyEngine';
import { canSignTenDayContract, getActiveDpe } from '../engine/cbaRulesEngine';
import { evaluateOwnerLuxuryTaxGate } from '../engine/frontOfficeEngine';
import { getTradablePicks } from '../engine/tradeEngine';
import { useGameStore } from '../store/gameStore';
import type {
  ContractOptionType,
  FaExceptionType,
  FaRolePromise,
  FreeAgent,
  SignAndTradeProposal,
} from '../types/game';
import { formatMillions, formatMoney, getOvrTier } from '../utils/format';

type FaCenterTab = 'market' | 'capholds' | 'myoffers' | 'signings';
type MarketFilter = 'all' | 'rfa' | 'ufa' | 'bird' | 'snt';
type BuilderMode = 'direct' | 'snt';

const ALL_EXCEPTIONS: FaExceptionType[] = [
  'full_bird',
  'early_bird',
  'non_bird',
  'cap_space',
  'non_tax_mle',
  'bae',
  'room_mle',
  'tax_mle',
  'vet_min',
  'two_way',
];

function pickDefaultException(
  fa: FreeAgent,
  teamId: string,
  sheet: ReturnType<typeof computeTeamCapSheet>,
  cba: Parameters<typeof getExceptionCeilingForFa>[3]
): FaExceptionType {
  const ordered: FaExceptionType[] =
    fa.prevTeamId === teamId && !fa.renounced
      ? ['full_bird', 'early_bird', 'non_bird', 'cap_space', 'non_tax_mle', 'tax_mle', 'room_mle', 'bae', 'vet_min']
      : ['cap_space', 'non_tax_mle', 'room_mle', 'tax_mle', 'bae', 'vet_min', 'two_way'];

  const ask = fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba);
  for (const exc of ordered) {
    const c = getExceptionCeilingForFa(exc, fa, sheet, cba);
    if (c.allowed && c.maxSalary >= Math.min(ask, cba.vetMinCapHit)) {
      if (exc === 'vet_min' || c.maxSalary >= ask * 0.65) return exc;
    }
  }
  return 'vet_min';
}

export function FreeAgentsTab() {
  const {
    freeAgents,
    freeAgency,
    faNegotiations,
    frontOffice,
    cba,
    teams,
    userTeamId,
    currentDate,
    leagueSettings,
    season,
    seasonStartYear,
    advanceFaDays,
    advanceFaToMoratoriumLift,
    submitFaOffer,
    submitSignAndTrade,
    requestOwnerBudgetException,
    negotiateFaRound,
    resetFaNegotiation,
    renounceCapHold,
    toggleOwnRfaQo,
    decideRfaMatch,
    finishFreeAgencyAndStartSeason,
    signFreeAgentWithDpe,
    signTenDayFreeAgent,
    openNegotiationDialogue,
  } = useGameStore();

  const [activeSubTab, setActiveSubTab] = useState<FaCenterTab>('market');
  const [posFilter, setPosFilter] = useState<'ALL' | 'PG' | 'SG' | 'SF' | 'PF' | 'C'>('ALL');
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('all');
  const [query, setQuery] = useState('');
  const [quickFilters, setQuickFilters] = useState<string[]>([]);
  const [selectedFaId, setSelectedFaId] = useState<string | null>(null);
  const [builderMode, setBuilderMode] = useState<BuilderMode>('direct');

  // Direct Offer Builder controls
  const [selectedException, setSelectedException] = useState<FaExceptionType>('vet_min');
  const [offerYears, setOfferYears] = useState<number>(2);
  const [offerSalary, setOfferSalary] = useState<number>(cba.vetMinCapHit);
  const [offerOption, setOfferOption] = useState<ContractOptionType>('none');
  const [offerNtc, setOfferNtc] = useState<boolean>(false);
  const [offerRolePromise, setOfferRolePromise] = useState<FaRolePromise>('rotation');

  // Sign-and-Trade Builder controls
  const [sntYears, setSntYears] = useState<number>(3);
  const [sntSalary, setSntSalary] = useState<number>(cba.nonTaxMle);
  const [sntOption, setSntOption] = useState<ContractOptionType>('none');
  const [sntSendPlayerIds, setSntSendPlayerIds] = useState<string[]>([]);
  const [sntSendPickKeys, setSntSendPickKeys] = useState<string[]>([]);

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const userTeam = userTeamId ? teamMap.get(userTeamId) ?? null : null;
  const userUsage = useMemo(
    () => (userTeamId && freeAgency?.teamExceptions[userTeamId]) || createEmptyExceptionUsage(),
    [userTeamId, freeAgency]
  );

  const capSheet = useMemo(() => {
    if (!userTeam) return null;
    return computeTeamCapSheet(userTeam, freeAgents, cba, userUsage);
  }, [userTeam, freeAgents, cba, userUsage]);

  const ownExpiringFAs = useMemo(
    () =>
      freeAgents
        .filter((f) => f.prevTeamId === userTeamId)
        .sort((a, b) => (b.capHold ?? 0) - (a.capHold ?? 0) || b.ovr - a.ovr),
    [freeAgents, userTeamId]
  );

  // Urgent Incoming RFA Offer Sheets targeting USER's own RFAs
  const urgentOwnRfaSheets = useMemo(() => {
    if (!freeAgency || !userTeamId) return [];
    return freeAgency.offers.filter((o) => {
      if (o.status !== 'offer_sheet_rfa' || o.teamId === userTeamId) return false;
      const fa = freeAgents.find((f) => f.id === o.faId);
      return Boolean(fa && fa.prevTeamId === userTeamId);
    });
  }, [freeAgency, freeAgents, userTeamId]);

  const myActiveOffers = useMemo(() => {
    if (!freeAgency || !userTeamId) return [];
    return freeAgency.offers.filter((o) => o.teamId === userTeamId);
  }, [freeAgency, userTeamId]);

  // Highest competing offer map by faId
  const topRivalOfferByFa = useMemo(() => {
    const map = new Map<string, (typeof myActiveOffers)[number]>();
    if (!freeAgency) return map;
    for (const o of freeAgency.offers) {
      if (o.teamId === userTeamId || o.status === 'declined') continue;
      const cur = map.get(o.faId);
      if (!cur || o.totalValue > cur.totalValue) map.set(o.faId, o);
    }
    return map;
  }, [freeAgency, userTeamId]);

  const filteredFAs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return freeAgents
      .filter((fa) => (posFilter === 'ALL' ? true : fa.pos.toUpperCase().includes(posFilter)))
      .filter((fa) => {
        if (marketFilter === 'rfa') return Boolean(fa.isRfa);
        if (marketFilter === 'ufa') return !fa.isRfa;
        if (marketFilter === 'bird') return fa.prevTeamId === userTeamId && !fa.renounced;
        if (marketFilter === 'snt') {
          return Boolean(fa.prevTeamId && fa.prevTeamId !== userTeamId && !fa.renounced);
        }
        return true;
      })
      .filter(
        (fa) =>
          !q ||
          fa.name.toLowerCase().includes(q) ||
          fa.note.toLowerCase().includes(q) ||
          (fa.prevTeamId ?? '').toLowerCase().includes(q)
      )
      .filter((fa) => applyQuickFilters([fa], quickFilters).length > 0)
      .sort((a, b) => b.ovr - a.ovr || b.askingSalary - a.askingSalary);
  }, [freeAgents, posFilter, marketFilter, query, userTeamId, quickFilters]);

  const selectedFa: FreeAgent | null = useMemo(() => {
    if (selectedFaId) {
      const exact = freeAgents.find((f) => f.id === selectedFaId);
      if (exact) return exact;
    }
    return filteredFAs[0] ?? freeAgents[0] ?? null;
  }, [selectedFaId, freeAgents, filteredFAs]);

  const handleSelectFa = (fa: FreeAgent) => {
    setSelectedFaId(fa.id);
    setBuilderMode('direct');
    setSntSendPlayerIds([]);
    setSntSendPickKeys([]);
    setOfferOption('none');
    setOfferNtc(false);
    setOfferRolePromise(getRecommendedRolePromiseForFa(fa));
    if (userTeam && capSheet) {
      const defExc = pickDefaultException(fa, userTeam.id, capSheet, cba);
      const ceil = getExceptionCeilingForFa(defExc, fa, capSheet, cba);
      const ask = fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba);
      const clampSal =
        defExc === 'two_way'
          ? cba.twoWaySalary
          : Math.max(cba.vetMinCapHit, Math.min(ceil.maxSalary || cba.vetMinCapHit, ask));
      setSelectedException(defExc);
      setOfferYears(Math.min(ceil.maxYears, fa.isRfa ? Math.max(2, Math.min(4, ceil.maxYears)) : Math.min(3, ceil.maxYears)));
      setOfferSalary(clampSal);
      setSntYears(3);
      setSntSalary(Math.max(cba.vetMinCapHit, Math.min(getPlayerMaxSalary(fa, cba), ask)));
    }
  };

  const handleSelectException = (exc: FaExceptionType) => {
    setSelectedException(exc);
    if (!selectedFa || !capSheet) return;
    const ceil = getExceptionCeilingForFa(exc, selectedFa, capSheet, cba);
    if (exc === 'two_way') {
      setOfferYears(2);
      setOfferSalary(cba.twoWaySalary);
      setOfferOption('none');
      setOfferNtc(false);
    } else {
      const clampedYrs = Math.max(1, Math.min(ceil.maxYears, offerYears));
      const clampedSal = Math.max(
        cba.vetMinCapHit,
        Math.min(ceil.maxSalary || cba.vetMinCapHit, offerSalary)
      );
      setOfferYears(clampedYrs);
      setOfferSalary(clampedSal);
    }
  };

  // Derived clamped values during render (zero useEffect setState)
  const excCeiling = useMemo(() => {
    if (!selectedFa || !capSheet) return null;
    return getExceptionCeilingForFa(selectedException, selectedFa, capSheet, cba);
  }, [selectedFa, capSheet, selectedException, cba]);

  const effectiveYears = excCeiling ? Math.max(1, Math.min(excCeiling.maxYears, offerYears)) : offerYears;
  const effectiveMinSal = selectedException === 'two_way' ? cba.twoWaySalary : cba.vetMinCapHit;
  const effectiveMaxSal =
    selectedException === 'two_way'
      ? cba.twoWaySalary
      : Math.max(cba.vetMinCapHit, excCeiling?.maxSalary ?? cba.vetMinCapHit);
  const effectiveSalary = Math.max(effectiveMinSal, Math.min(effectiveMaxSal, offerSalary));
  const effectiveRaisePct = excCeiling?.raisePct ?? 0.05;
  const effectiveTotalValue =
    selectedException === 'two_way'
      ? cba.twoWaySalary * effectiveYears
      : computeContractTotalValue(effectiveSalary, effectiveYears, effectiveRaisePct);

  const directValidation = useMemo(() => {
    if (!userTeam || !selectedFa) return null;
    return validateFaContractOffer({
      team: userTeam,
      fa: selectedFa,
      years: effectiveYears,
      firstYearSalary: effectiveSalary,
      option: offerOption,
      hasNtc: offerNtc,
      exceptionUsed: selectedException,
      freeAgents,
      cba,
      usage: userUsage,
    });
  }, [userTeam, selectedFa, effectiveYears, effectiveSalary, offerOption, offerNtc, selectedException, freeAgents, cba, userUsage]);

  const directInterest = useMemo(() => {
    if (!userTeam || !selectedFa) return null;
    return evaluateFaOfferInterest({
      fa: selectedFa,
      team: userTeam,
      years: effectiveYears,
      firstYearSalary: effectiveSalary,
      annualRaisePct: effectiveRaisePct,
      option: offerOption,
      hasNtc: offerNtc,
      competingOffers: freeAgency?.offers ?? [],
      cba,
    });
  }, [userTeam, selectedFa, effectiveYears, effectiveSalary, effectiveRaisePct, offerOption, offerNtc, freeAgency, cba]);

  // Phase 30: Multi-round FA Negotiation Session + Owner Luxury Tax Gate
  const activeNegotiation = selectedFa ? (faNegotiations[selectedFa.id] ?? null) : null;
  const isNegotiationAgreed = activeNegotiation?.status === 'agreed';
  const isNegotiationWalkedAway =
    activeNegotiation?.status === 'walked_away' &&
    Boolean(activeNegotiation.cooldownUntilDate && currentDate < activeNegotiation.cooldownUntilDate);

  const directProjectedPayroll = userTeam
    ? userTeam.payroll + (selectedException === 'two_way' ? 0 : effectiveSalary)
    : 0;
  const directOwnerGate = useMemo(() => {
    if (!userTeam || !selectedFa) return null;
    return evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll: directProjectedPayroll,
      context: 'fa',
      frontOffice,
      cba,
      seasonStartYear,
      dealLabel: `${selectedFa.name} FA 계약`,
    });
  }, [userTeam, selectedFa, frontOffice, cba, seasonStartYear, directProjectedPayroll]);

  // Sign-and-Trade live validation & AI evaluation
  const canOpenSntForSelected = Boolean(
    freeAgency &&
      selectedFa &&
      userTeamId &&
      selectedFa.prevTeamId &&
      selectedFa.prevTeamId !== userTeamId &&
      !selectedFa.renounced
  );
  const effectiveBuilderMode: BuilderMode =
    builderMode === 'snt' && canOpenSntForSelected ? 'snt' : 'direct';

  const userTradablePicks = useMemo(
    () => (userTeam ? getTradablePicks(userTeam, seasonStartYear) : []),
    [userTeam, seasonStartYear]
  );

  const sntProposal: SignAndTradeProposal | null = useMemo(() => {
    if (!canOpenSntForSelected || !selectedFa || !userTeamId || !selectedFa.prevTeamId) return null;
    return {
      faId: selectedFa.id,
      receivingTeamId: userTeamId,
      originTeamId: selectedFa.prevTeamId,
      years: sntYears,
      firstYearSalary: sntSalary,
      option: sntOption,
      sendPlayerIds: sntSendPlayerIds,
      sendPicks: userTradablePicks.filter((p) => sntSendPickKeys.includes(`${p.year}-${p.round}`)),
    };
  }, [canOpenSntForSelected, selectedFa, userTeamId, sntYears, sntSalary, sntOption, sntSendPlayerIds, userTradablePicks, sntSendPickKeys]);

  const sntValidation = useMemo(() => {
    if (!freeAgency || !sntProposal) return null;
    return validateSignAndTrade({
      teams,
      freeAgents,
      freeAgency,
      proposal: sntProposal,
      cba,
      seasonStartYear,
    });
  }, [teams, freeAgents, freeAgency, sntProposal, cba, seasonStartYear]);

  const sntAiEval = useMemo(() => {
    if (!freeAgency || !sntProposal) return null;
    return evaluateSignAndTradeAI({
      teams,
      freeAgents,
      freeAgency,
      proposal: sntProposal,
      cba,
      seasonStartYear,
    });
  }, [teams, freeAgents, freeAgency, sntProposal, cba, seasonStartYear]);

  const sntSendOutPayroll = useMemo(() => {
    if (!userTeam) return 0;
    return userTeam.players
      .filter((p) => sntSendPlayerIds.includes(p.id))
      .reduce((s, p) => s + p.salary, 0);
  }, [userTeam, sntSendPlayerIds]);

  const sntProjectedPayroll = userTeam ? Math.max(0, userTeam.payroll - sntSendOutPayroll + sntSalary) : 0;
  const sntOwnerGate = useMemo(() => {
    if (!userTeam || !selectedFa || !sntProposal) return null;
    return evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll: sntProjectedPayroll,
      context: 'snt',
      frontOffice,
      cba,
      seasonStartYear,
      dealLabel: `${selectedFa.name} S&T 영입`,
    });
  }, [userTeam, selectedFa, sntProposal, frontOffice, cba, seasonStartYear, sntProjectedPayroll]);

  const handleApplyCounterAsk = () => {
    if (!directInterest?.counterAsk || !excCeiling) return;
    setOfferYears(Math.min(excCeiling.maxYears, directInterest.counterAsk.years));
    setOfferSalary(
      Math.max(cba.vetMinCapHit, Math.min(effectiveMaxSal, directInterest.counterAsk.firstYearSalary))
    );
    setOfferOption(directInterest.counterAsk.option);
  };

  const handleNegotiateRound = () => {
    if (!selectedFa) return;
    negotiateFaRound(selectedFa.id, {
      years: effectiveYears,
      firstYearSalary: effectiveSalary,
      option: offerOption,
      hasNtc: offerNtc,
      rolePromise: offerRolePromise,
      exceptionUsed: selectedException,
    });
  };

  const activeNegCounter =
    activeNegotiation && activeNegotiation.turns.length > 0
      ? (activeNegotiation.turns[activeNegotiation.turns.length - 1].counterProposal ?? null)
      : null;

  const handleApplyNegotiationCounter = () => {
    if (!activeNegCounter || !excCeiling) return;
    setOfferYears(Math.max(1, Math.min(excCeiling.maxYears, activeNegCounter.years)));
    setOfferSalary(Math.max(effectiveMinSal, Math.min(effectiveMaxSal, activeNegCounter.firstYearSalary)));
    setOfferOption(activeNegCounter.option);
    setOfferRolePromise(activeNegCounter.rolePromise);
  };

  const handleSubmitDirect = async () => {
    if (!selectedFa) return;
    if (leagueSettings.quickAutoNegotiation) {
      await submitFaOffer({
        faId: selectedFa.id,
        years: effectiveYears,
        firstYearSalary: effectiveSalary,
        option: offerOption,
        hasNtc: offerNtc,
        exceptionUsed: selectedException,
        rolePromise: offerRolePromise,
      });
    } else {
      openNegotiationDialogue({
        domain: 'fa_negotiation',
        faId: selectedFa.id,
        years: effectiveYears,
        firstYearSalary: effectiveSalary,
        option: offerOption,
        hasNtc: offerNtc,
        rolePromise: offerRolePromise,
        exceptionUsed: selectedException,
      });
    }
  };

  const handleSubmitSnt = async () => {
    if (!sntProposal) return;
    if (leagueSettings.quickAutoNegotiation) {
      const ok = await submitSignAndTrade(sntProposal);
      if (ok) {
        setSntSendPlayerIds([]);
        setSntSendPickKeys([]);
        setBuilderMode('direct');
      }
    } else {
      openNegotiationDialogue({
        domain: 'sign_and_trade',
        proposal: sntProposal,
      });
    }
  };

  if (!userTeam || !capSheet) return null;

  // Gauge percentages relative to 2nd Apron * 1.1
  const gaugeMax = cba.secondApron * 1.12;
  const committedPct = Math.min(100, (capSheet.committedPayroll / gaugeMax) * 100);
  const holdsPct = Math.min(100 - committedPct, (capSheet.capHoldsTotal / gaugeMax) * 100);
  const committedToneClass =
    capSheet.apronStatus === 'first_apron' || capSheet.apronStatus === 'second_apron'
      ? 'over-apron'
      : capSheet.apronStatus === 'luxury_tax'
        ? 'over-tax'
        : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Header: July Free Agency Calendar + Live CBA Cap/Apron Gauge */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <UserPlus size={18} color="#38bdf8" />
              {freeAgency
                ? `${freeAgency.offseasonYear} 7월 오프시즌 FA 협상 · RFA · 사인앤트레이드 센터`
                : `${season} 시즌 FA 협상 & 예외조항 센터`}
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>
                로스터: 표준 <strong>{capSheet.stdCount}/15</strong> · 투웨이 <strong>{capSheet.twCount}/3</strong>
              </span>
              {userTeam.hardCap && (
                <span className="badge badge-red">
                  <Lock size={10} /> {userTeam.hardCap === '1st' ? '1st Apron' : '2nd Apron'} 하드캡 잠금 중
                </span>
              )}
              {freeAgency && (
                <span className={`badge ${freeAgency.isMoratorium ? 'badge-amber' : 'badge-green'}`}>
                  <Calendar size={10} /> {freeAgency.currentDate} ·{' '}
                  {freeAgency.isMoratorium
                    ? '모라토리엄 (구두 합의 기간 · 7/6 발효)'
                    : '공식 FA 시장 (즉시 발효 · RFA 48h)'}
                </span>
              )}
            </div>
          </div>

          {freeAgency && (
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                id="btn-fa-day-1"
                type="button"
                className="btn btn-sm"
                disabled={freeAgency.currentDate >= freeAgency.closingDate}
                onClick={() => advanceFaDays(1)}
              >
                <Clock size={13} />
                +1일 진행
              </button>
              {freeAgency.isMoratorium && (
                <button
                  id="btn-fa-moratorium-lift"
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={advanceFaToMoratoriumLift}
                >
                  <Unlock size={13} />
                  7/6 모라토리엄 해제까지
                </button>
              )}
              <button
                id="btn-fa-day-5"
                type="button"
                className="btn btn-sm"
                disabled={freeAgency.currentDate >= freeAgency.closingDate}
                onClick={() => advanceFaDays(5)}
              >
                <FastForward size={13} />
                +5일 진행
              </button>
              <button
                id="btn-fa-finish"
                type="button"
                className="btn btn-sm btn-primary"
                onClick={finishFreeAgencyAndStartSeason}
              >
                <RefreshCw size={13} />
                FA 마감 & {season} 시즌 개막!
              </button>
            </div>
          )}
        </div>

        <div className="panel-body cba-gauge-wrap">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12 }}>
            <span>
              확정 페이롤 <strong className="font-mono">{formatMillions(capSheet.committedPayroll)}</strong>
              {capSheet.capHoldsTotal > 0 && (
                <>
                  {' '}+ 캡 홀드 <strong className="font-mono" style={{ color: '#fdb927' }}>{formatMillions(capSheet.capHoldsTotal)}</strong>{' '}
                  = 총 캡 차지 <strong className="font-mono">{formatMillions(capSheet.capChargeTotal)}</strong>
                </>
              )}
            </span>
            <span style={{ color: capSheet.capSpace > 0 ? '#4ade80' : 'var(--text-muted)' }}>
              가용 캡 공간:{' '}
              <strong className="font-mono">
                {capSheet.capSpace > 0 ? formatMillions(capSheet.capSpace) : '$0.0M (오버캡)'}
              </strong>{' '}
              · 1st Apron 여유{' '}
              <strong className="font-mono">{formatMillions(capSheet.roomUnderFirstApron)}</strong>
            </span>
          </div>

          <div className="cba-gauge-track">
            <div className={`cba-gauge-committed ${committedToneClass}`} style={{ width: `${committedPct}%` }} />
            {holdsPct > 0 && <div className="cba-gauge-holds" style={{ width: `${holdsPct}%` }} />}
          </div>

          <div className="cba-threshold-row">
            <div className="cba-threshold-box">
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>샐러리캡 (Cap)</div>
              <div className="font-mono" style={{ fontSize: 13, fontWeight: 700, color: '#38bdf8' }}>
                {formatMillions(cba.salaryCap)}
              </div>
            </div>
            <div className="cba-threshold-box">
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>사치세 (Luxury Tax)</div>
              <div className="font-mono" style={{ fontSize: 13, fontWeight: 700, color: '#fdb927' }}>
                {formatMillions(cba.luxuryTax)}
              </div>
            </div>
            <div className="cba-threshold-box">
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>1st Apron (NTMLE/BAE/S&T)</div>
              <div className="font-mono" style={{ fontSize: 13, fontWeight: 700, color: '#fb923c' }}>
                {formatMillions(cba.firstApron)}
              </div>
            </div>
            <div className="cba-threshold-box">
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>2nd Apron (TMLE 상한)</div>
              <div className="font-mono" style={{ fontSize: 13, fontWeight: 700, color: '#fb7185' }}>
                {formatMillions(cba.secondApron)}
              </div>
            </div>
          </div>

          {/* Available Exceptions Summary Strip */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 11.5 }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>보유 예외조항:</span>
            {capSheet.capSpace >= cba.vetMinCapHit && (
              <span className="badge badge-green font-mono">Cap Space {formatMillions(capSheet.capSpace)}</span>
            )}
            <span className={`badge font-mono ${capSheet.canUseNonTaxMle ? 'badge-sky' : 'badge-muted'}`}>
              NTMLE {capSheet.canUseNonTaxMle ? formatMillions(capSheet.nonTaxMleRemaining) : '불가'}
            </span>
            <span className={`badge font-mono ${capSheet.canUseBae ? 'badge-sky' : 'badge-muted'}`}>
              BAE {capSheet.canUseBae ? formatMillions(cba.bae) : '불가'}
            </span>
            <span className={`badge font-mono ${capSheet.canUseRoomMle ? 'badge-green' : 'badge-muted'}`}>
              Room MLE {capSheet.canUseRoomMle ? formatMillions(capSheet.roomMleRemaining) : '해당없음'}
            </span>
            <span className={`badge font-mono ${capSheet.canUseTaxMle ? 'badge-amber' : 'badge-muted'}`}>
              Tax MLE {capSheet.canUseTaxMle ? formatMillions(capSheet.taxMleRemaining) : '불가'}
            </span>
            <span className={`badge ${capSheet.canAcquireSnt ? 'badge-amber' : 'badge-muted'}`}>
              S&T 영입 {capSheet.canAcquireSnt ? '가능 (1st HC)' : '1st Apron 초과 불가'}
            </span>
            <span className="badge badge-muted font-mono">Vet Min {formatMillions(cba.vetMinCapHit)}</span>
          </div>
        </div>
      </div>

      {/* URGENT: User-Owned RFA 48-Hour Offer Sheet Matching Alert */}
      {urgentOwnRfaSheets.length > 0 && (
        <div className="rfa-urgent-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 800, color: '#fda4af' }}>
            <AlertTriangle size={17} color="#e8174b" />
            🚨 긴급 · 자팀 RFA 오퍼시트 48시간 매칭 결정 ({urgentOwnRfaSheets.length}건)
          </div>
          {urgentOwnRfaSheets.map((off) => {
            const fa = freeAgents.find((f) => f.id === off.faId);
            if (!fa) return null;
            return (
              <div key={off.id} className="rfa-offer-row">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 14 }}>{fa.name}</strong>
                    <span className="badge badge-muted">{fa.pos}</span>
                    <span className={`ovr-pill ovr-${getOvrTier(fa.ovr)}`}>{fa.ovr}</span>
                    <span className="badge badge-red">
                      {off.teamAbbr} 오퍼시트: {off.years}년 {formatMillions(off.totalValue)} (첫해{' '}
                      {formatMillions(off.firstYearSalary)})
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#fde68a', marginTop: 3 }}>
                    ⏰ 48시간 매칭 마감일: {off.rfaMatchDeadline} · 매칭 시 버드권으로 샐러리캡 초과 재계약 가능
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 7 }}>
                  <button
                    id={`btn-match-rfa-${off.id}`}
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => decideRfaMatch(off.id, true)}
                  >
                    오퍼시트 매칭 (잔류)
                  </button>
                  <button
                    id={`btn-decline-rfa-${off.id}`}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => decideRfaMatch(off.id, false)}
                  >
                    매칭 포기 ({off.teamAbbr} 이적)
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-Tabs Navigation */}
      <div className="trade-subtabs">
        <div className="trade-subtab-group">
          <button
            id="btn-fa-tab-market"
            type="button"
            className={`trade-subtab-btn ${activeSubTab === 'market' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('market')}
          >
            <DollarSign size={14} />
            FA 협상 시장 ({freeAgents.length})
          </button>
          <button
            id="btn-fa-tab-capholds"
            type="button"
            className={`trade-subtab-btn ${activeSubTab === 'capholds' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('capholds')}
          >
            <Unlock size={14} />
            자팀 캡 홀드 & QO 관리 ({ownExpiringFAs.length})
          </button>
          {freeAgency && (
            <>
              <button
                id="btn-fa-tab-myoffers"
                type="button"
                className={`trade-subtab-btn ${activeSubTab === 'myoffers' ? 'active' : ''}`}
                onClick={() => setActiveSubTab('myoffers')}
              >
                <FileSignature size={14} />
                내 오퍼 · 구두 합의 ({myActiveOffers.length})
              </button>
              <button
                id="btn-fa-tab-signings"
                type="button"
                className={`trade-subtab-btn ${activeSubTab === 'signings' ? 'active' : ''}`}
                onClick={() => setActiveSubTab('signings')}
              >
                <Sparkles size={14} />
                리그 계약 현황 ({freeAgency.completedSignings.length})
              </button>
            </>
          )}
        </div>
      </div>

      {/* SUB-TAB 1: FA MARKET & DUAL NEGOTIATION BUILDER */}
      {activeSubTab === 'market' && (
        <div className="fa-workspace">
          {/* LEFT: Filterable FA Market Table */}
          <div className="panel">
            <div className="scouting-filter-bar">
              <div style={{ position: 'relative', flex: 1, minWidth: 160, display: 'flex', alignItems: 'center' }}>
                <Search size={13} color="#64748b" style={{ position: 'absolute', left: 9, pointerEvents: 'none' }} />
                <input
                  id="input-fa-search"
                  className="scouting-search-input"
                  style={{ paddingLeft: 28, width: '100%' }}
                  placeholder="선수명·원소속팀 검색..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <select
                aria-label="FA 유형 필터"
                className="scouting-select"
                value={marketFilter}
                onChange={(e) => setMarketFilter(e.target.value as MarketFilter)}
              >
                <option value="all">전체 FA ({freeAgents.length})</option>
                <option value="rfa">RFA (제한적 FA)</option>
                <option value="ufa">UFA (완전 FA)</option>
                <option value="bird">자팀 버드권 보유</option>
                <option value="snt">S&T 추진 가능</option>
              </select>
              <select
                aria-label="포지션 필터"
                className="scouting-select"
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value as typeof posFilter)}
              >
                <option value="ALL">전체 포지션</option>
                <option value="PG">PG</option>
                <option value="SG">SG</option>
                <option value="SF">SF</option>
                <option value="PF">PF</option>
                <option value="C">C</option>
              </select>
            </div>

            <PlayerQuickFilterBar
              idPrefix="fa"
              pool={freeAgents}
              active={quickFilters}
              onChange={setQuickFilters}
              matchedCount={filteredFAs.length}
            />

            <div className="table-wrap" style={{ maxHeight: 620, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>선수 / 원소속</th>
                    <th>POS</th>
                    <th>AGE</th>
                    <th>OVR</th>
                    <th>시장 요구 / 성향</th>
                    <th>경쟁 오퍼</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFAs.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                        조건에 맞는 FA 선수가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    filteredFAs.map((fa) => {
                      const isSel = selectedFa?.id === fa.id;
                      const rival = topRivalOfferByFa.get(fa.id);
                      const myOff = freeAgency?.offers.find(
                        (o) => o.faId === fa.id && o.teamId === userTeamId
                      );
                      const prio =
                        fa.priorities ??
                        buildFaPriorityProfile(fa.id, fa.ovr, fa.age, Boolean(fa.prevTeamId));
                      const ask = fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba);

                      return (
                        <tr
                          key={fa.id}
                          className={isSel ? 'row-selected' : ''}
                          style={{ cursor: 'pointer' }}
                          onClick={() => handleSelectFa(fa)}
                        >
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                              <strong>{fa.name}</strong>
                              {fa.isRfa ? (
                                <span className="badge badge-red" style={{ fontSize: 9.5 }}>
                                  RFA
                                </span>
                              ) : (
                                <span className="badge badge-muted" style={{ fontSize: 9.5 }}>
                                  UFA
                                </span>
                              )}
                              {fa.prevTeamId === userTeamId && !fa.renounced && (
                                <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                                  자팀 버드
                                </span>
                              )}
                              {myOff?.status === 'verbal_agreed' && (
                                <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                                  구두합의
                                </span>
                              )}
                              {myOff?.status === 'offer_sheet_rfa' && (
                                <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                                  48h 대기
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {fa.prevTeamId ? `전 소속 ${fa.prevTeamId}` : '미소속 FA'} · {fa.draft}
                            </div>
                          </td>
                          <td>
                            <span className="badge badge-muted">{fa.pos}</span>
                          </td>
                          <td className="font-mono">{fa.age}</td>
                          <td>
                            <span className={`ovr-pill ovr-${getOvrTier(fa.ovr)}`}>{fa.ovr}</span>
                          </td>
                          <td style={{ fontSize: 11.5 }}>
                            <div className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
                              연 {formatMillions(ask)}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{prio.label}</div>
                          </td>
                          <td style={{ fontSize: 11 }}>
                            {rival ? (
                              <span className="badge badge-sky font-mono" style={{ fontSize: 10 }}>
                                {rival.teamAbbr} {rival.years}yr {formatMillions(rival.totalValue)}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>경쟁 오퍼 없음</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT: Interactive Contract Offer Builder + Integrated S&T Builder */}
          {selectedFa && (
            <div className="panel" style={{ position: 'sticky', top: 96 }}>
              <div className="panel-header" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 9 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <h3 className="panel-title" style={{ fontSize: 19 }}>
                        {selectedFa.name}
                      </h3>
                      <span className={`ovr-pill ovr-${getOvrTier(selectedFa.ovr)}`}>
                        OVR {selectedFa.ovr}
                      </span>
                      <span className={`badge ${selectedFa.isRfa ? 'badge-red' : 'badge-sky'}`}>
                        {selectedFa.isRfa ? `RFA (${selectedFa.prevTeamId} 매칭권)` : 'UFA'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      {selectedFa.pos} · {selectedFa.age}세 ·{' '}
                      {selectedFa.prevTeamId ? `전 소속 ${selectedFa.prevTeamId}` : '자유계약'} · 성향:{' '}
                      <strong style={{ color: '#fde68a' }}>
                        {(
                          selectedFa.priorities ??
                          buildFaPriorityProfile(selectedFa.id, selectedFa.ovr, selectedFa.age, Boolean(selectedFa.prevTeamId))
                        ).label}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Direct Negotiation vs Integrated Sign-and-Trade Switch */}
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    id="btn-mode-direct"
                    type="button"
                    className={`btn btn-sm ${effectiveBuilderMode === 'direct' ? 'btn-primary' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => setBuilderMode('direct')}
                  >
                    <FileSignature size={13} />
                    직접 계약 협상
                  </button>
                  <button
                    id="btn-mode-snt"
                    type="button"
                    className={`btn btn-sm ${effectiveBuilderMode === 'snt' ? 'btn-primary' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    disabled={!canOpenSntForSelected}
                    onClick={() => setBuilderMode('snt')}
                  >
                    <ArrowLeftRight size={13} />
                    사인앤트레이드 (S&T)
                  </button>
                </div>
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Competing Rival Top Offer Callout */}
                {directInterest?.topCompetingOffer && (
                  <div
                    style={{
                      padding: '8px 11px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(56, 189, 248, 0.1)',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      fontSize: 12,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Flame size={14} color="#38bdf8" />
                      최고 경쟁 오퍼: <strong>{directInterest.topCompetingOffer.teamAbbr}</strong>
                    </span>
                    <strong className="font-mono" style={{ color: '#bae6fd' }}>
                      {directInterest.topCompetingOffer.years}년{' '}
                      {formatMillions(directInterest.topCompetingOffer.totalValue)} (첫해{' '}
                      {formatMillions(directInterest.topCompetingOffer.firstYearSalary)})
                    </strong>
                  </div>
                )}

                {effectiveBuilderMode === 'direct' ? (
                  <>
                    {/* Exception Selector */}
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        1. 적용할 CBA 계약 수단 (예외조항)
                      </div>
                      <div className="exception-pill-row">
                        {ALL_EXCEPTIONS.map((exc) => {
                          if (
                            (exc === 'full_bird' || exc === 'early_bird' || exc === 'non_bird') &&
                            selectedFa.prevTeamId !== userTeam.id
                          ) {
                            return null;
                          }
                          const ceil = getExceptionCeilingForFa(exc, selectedFa, capSheet, cba);
                          const isHc = ceil.hardCapTrigger !== null;
                          return (
                            <button
                              key={exc}
                              type="button"
                              disabled={!ceil.allowed}
                              className={`exception-chip ${selectedException === exc ? 'active' : ''} ${isHc ? 'hardcap-warn' : ''}`}
                              onClick={() => handleSelectException(exc)}
                              title={ceil.reason ?? getExceptionLabel(exc)}
                            >
                              {getExceptionLabel(exc)}
                              {ceil.allowed && exc !== 'two_way' && ` (최대 ${formatMillions(ceil.maxSalary)})`}
                              {isHc && ` · ${ceil.hardCapTrigger} HC`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Contract Years & First-Year Salary Sliders */}
                    <div
                      style={{
                        background: 'var(--bg-elevated)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                        <span>
                          계약 기간: <strong>{effectiveYears}년</strong>{' '}
                          <span style={{ color: 'var(--text-muted)' }}>
                            (연 +{Math.round(effectiveRaisePct * 100)}% 인상)
                          </span>
                        </span>
                        <span className="font-mono" style={{ color: '#fdb927', fontWeight: 800, fontSize: 13.5 }}>
                          총액 {formatMillions(effectiveTotalValue)}
                        </span>
                      </div>
                      <input
                        aria-label="계약 기간"
                        type="range"
                        min={1}
                        max={excCeiling?.maxYears ?? 4}
                        step={1}
                        value={effectiveYears}
                        onChange={(e) => setOfferYears(Number(e.target.value))}
                      />

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                        <span>첫해 연봉 (Starting Salary)</span>
                        <strong className="font-mono" style={{ color: '#38bdf8' }}>
                          {formatMoney(effectiveSalary)}
                        </strong>
                      </div>
                      <input
                        aria-label="첫해 연봉"
                        type="range"
                        min={effectiveMinSal}
                        max={effectiveMaxSal}
                        step={Math.max(100_000, Math.round((effectiveMaxSal - effectiveMinSal) / 40))}
                        disabled={effectiveMinSal >= effectiveMaxSal}
                        value={effectiveSalary}
                        onChange={(e) => setOfferSalary(Number(e.target.value))}
                      />

                      {/* PO / TO / NTC Options */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {(['none', 'PO', 'TO'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              className={`btn btn-sm ${offerOption === opt ? 'btn-primary' : ''}`}
                              style={{ fontSize: 11 }}
                              onClick={() => setOfferOption(opt)}
                            >
                              {opt === 'none' ? '옵션 없음' : opt === 'PO' ? '플레이어 옵션 (PO)' : '팀 옵션 (TO)'}
                            </button>
                          ))}
                        </div>
                        {selectedFa.prevTeamId === userTeam.id && selectedFa.age >= 26 && (
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={offerNtc}
                              onChange={(e) => setOfferNtc(e.target.checked)}
                            />
                            트레이드 거부권 (NTC)
                          </label>
                        )}
                      </div>

                      {/* Phase 30: Role Promise Selector */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                          <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>역할 약속 (Role Promise)</span>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            권장: {FA_ROLE_PROMISE_META[getRecommendedRolePromiseForFa(selectedFa)].label}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {(['starter', 'sixth_man', 'rotation', 'mentor'] as FaRolePromise[]).map((roleKey) => {
                            const meta = FA_ROLE_PROMISE_META[roleKey];
                            return (
                              <button
                                key={roleKey}
                                id={`btn-role-promise-${roleKey}`}
                                type="button"
                                className={`btn btn-sm ${offerRolePromise === roleKey ? 'btn-sky' : ''}`}
                                style={{ fontSize: 11 }}
                                title={meta.desc}
                                onClick={() => setOfferRolePromise(roleKey)}
                              >
                                {meta.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Phase 30: Multi-Round Interactive FA Negotiation Dialog */}
                    <div
                      id="fa-negotiation-dialog"
                      style={{
                        background: 'rgba(15, 23, 42, 0.85)',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${
                          isNegotiationAgreed
                            ? 'rgba(74, 222, 128, 0.55)'
                            : isNegotiationWalkedAway
                              ? 'rgba(232, 23, 75, 0.55)'
                              : 'rgba(56, 189, 248, 0.35)'
                        }`,
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 6 }}>
                          🤝 다중 라운드 에이전트 협상 테이블
                        </span>
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                          <span className="badge badge-sky font-mono" style={{ fontSize: 10.5 }}>
                            라운드 {activeNegotiation?.round ?? 0}/{activeNegotiation?.maxRounds ?? 4}
                          </span>
                          <span
                            className={`badge ${
                              (activeNegotiation?.patience ?? 100) >= 60
                                ? 'badge-green'
                                : (activeNegotiation?.patience ?? 100) >= 30
                                  ? 'badge-amber'
                                  : 'badge-red'
                            } font-mono`}
                            style={{ fontSize: 10.5 }}
                          >
                            인내심 {activeNegotiation?.patience ?? 100}%
                          </span>
                          {activeNegotiation && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ fontSize: 10, padding: '2px 6px' }}
                              onClick={() => resetFaNegotiation(selectedFa.id)}
                              title="협상 기록 초기화"
                            >
                              초기화
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Agent Patience Meter */}
                      <div className="rating-bar-bg" style={{ height: 6 }}>
                        <div
                          className="rating-bar-fill"
                          style={{
                            width: `${activeNegotiation?.patience ?? 100}%`,
                            background:
                              (activeNegotiation?.patience ?? 100) >= 60
                                ? '#4ade80'
                                : (activeNegotiation?.patience ?? 100) >= 30
                                  ? '#fdb927'
                                  : '#e8174b',
                          }}
                        />
                      </div>

                      {/* Breakdown & Turn History */}
                      {activeNegotiation && activeNegotiation.turns.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 170, overflowY: 'auto' }}>
                          {(() => {
                            const lastTurn = activeNegotiation.turns[activeNegotiation.turns.length - 1];
                            return (
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                                  금액 {lastTurn.breakdown.money}
                                </span>
                                <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                                  기간 {lastTurn.breakdown.years}
                                </span>
                                <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                                  옵션 {lastTurn.breakdown.option}
                                </span>
                                <span className="badge badge-sky font-mono" style={{ fontSize: 10 }}>
                                  역할 {lastTurn.breakdown.role}
                                </span>
                                <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                                  팀 매력 {lastTurn.breakdown.team}
                                </span>
                              </div>
                            );
                          })()}
                          {activeNegotiation.turns.map((turn) => (
                            <div
                              key={turn.round}
                              style={{
                                padding: '7px 9px',
                                borderRadius: 6,
                                background:
                                  turn.status === 'accepted'
                                    ? 'rgba(34, 197, 94, 0.12)'
                                    : turn.status === 'walked_away'
                                      ? 'rgba(232, 23, 75, 0.12)'
                                      : 'var(--bg-elevated)',
                                border: `1px solid ${
                                  turn.status === 'accepted'
                                    ? 'rgba(74, 222, 128, 0.4)'
                                    : turn.status === 'walked_away'
                                      ? 'rgba(232, 23, 75, 0.45)'
                                      : 'var(--border-subtle)'
                                }`,
                                fontSize: 11.5,
                                lineHeight: 1.45,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: 10.5, marginBottom: 3 }}>
                                <span>
                                  R{turn.round} 제안: {turn.offer.years}년 {formatMillions(turn.offer.firstYearSalary)} ·{' '}
                                  {turn.offer.option === 'none' ? '옵션없음' : turn.offer.option} ·{' '}
                                  {FA_ROLE_PROMISE_META[turn.offer.rolePromise].label}
                                </span>
                                <strong className="font-mono" style={{ color: turn.interestScore >= 72 ? '#4ade80' : '#fdb927' }}>
                                  관심도 {turn.interestScore}%
                                </strong>
                              </div>
                              <div style={{ color: 'var(--text-primary)' }}>{turn.agentMessage}</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                          금액 · 기간 · 옵션 · 역할 약속을 조정한 뒤 <strong>[에이전트 협상 라운드 제안]</strong>을 눌러
                          에이전트의 역제안과 반응을 확인하세요. (최대 4라운드 · 관심도 72% 이상 시 구두 합의 완료)
                        </div>
                      )}

                      {/* Negotiation Action Row */}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          id="btn-fa-negotiate-round"
                          type="button"
                          className="btn btn-sm btn-sky"
                          style={{ flex: 1, justifyContent: 'center', fontWeight: 700 }}
                          disabled={!directValidation?.valid || isNegotiationAgreed || isNegotiationWalkedAway}
                          onClick={handleNegotiateRound}
                        >
                          🤝 에이전트 협상 라운드 제안 ({(activeNegotiation?.round ?? 0) + 1}/{activeNegotiation?.maxRounds ?? 4})
                        </button>
                        {activeNegCounter && !isNegotiationAgreed && !isNegotiationWalkedAway && (
                          <button
                            id="btn-fa-apply-counter"
                            type="button"
                            className="btn btn-sm"
                            style={{
                              borderColor: 'rgba(253, 185, 39, 0.6)',
                              background: 'rgba(253, 185, 39, 0.14)',
                              color: '#fde68a',
                              fontWeight: 600,
                            }}
                            onClick={handleApplyNegotiationCounter}
                          >
                            ✨ 에이전트 역제안 적용 ({activeNegCounter.years}년{' '}
                            {formatMillions(activeNegCounter.firstYearSalary)} ·{' '}
                            {FA_ROLE_PROMISE_META[activeNegCounter.rolePromise].label})
                          </button>
                        )}
                      </div>
                      {isNegotiationWalkedAway && activeNegotiation?.cooldownUntilDate && (
                        <div style={{ fontSize: 11, color: '#fda4af' }}>
                          ❌ 에이전트 협상 결렬 — {activeNegotiation.cooldownUntilDate}까지 쿨다운 (초기화 또는 날짜 진행 후 재협상 가능)
                        </div>
                      )}
                    </div>

                    {/* Player Interest Meter & Agent Counter-Ask */}
                    {directInterest && (
                      <div
                        style={{
                          background: 'var(--bg-elevated)',
                          borderRadius: 'var(--radius-sm)',
                          border: `1px solid ${directInterest.verdict === 'accept_ready' || isNegotiationAgreed ? 'rgba(74, 222, 128, 0.45)' : 'var(--border-subtle)'}`,
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                          <span style={{ fontWeight: 700 }}>실시간 계약 매력도 (Live Interest)</span>
                          <strong
                            className="font-mono"
                            style={{
                              fontSize: 13.5,
                              color:
                                directInterest.interestScore >= 74 || isNegotiationAgreed
                                  ? '#4ade80'
                                  : directInterest.interestScore >= 60
                                    ? '#fdb927'
                                    : '#fb7185',
                            }}
                          >
                            {isNegotiationAgreed ? '합의 완료' : `${directInterest.interestScore}%`}
                          </strong>
                        </div>
                        <div className="rating-bar-bg" style={{ height: 6 }}>
                          <div
                            className="rating-bar-fill"
                            style={{
                              width: `${isNegotiationAgreed ? 100 : directInterest.interestScore}%`,
                              background:
                                directInterest.interestScore >= 74 || isNegotiationAgreed
                                  ? '#4ade80'
                                  : directInterest.interestScore >= 60
                                    ? '#fdb927'
                                    : '#e8174b',
                            }}
                          />
                        </div>
                        {directInterest.counterAsk && !activeNegCounter && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ alignSelf: 'flex-start', borderColor: 'rgba(253, 185, 39, 0.5)', color: '#fde68a' }}
                            onClick={handleApplyCounterAsk}
                          >
                            시장 요구 조건 바로 맞추기 ({directInterest.counterAsk.years}년{' '}
                            {formatMillions(directInterest.counterAsk.firstYearSalary)} · PO)
                          </button>
                        )}
                      </div>
                    )}

                    {/* Phase 30: Owner Luxury Tax & Payroll Approval Gate (Direct FA) */}
                    {directOwnerGate?.requiresApproval && (
                      <div
                        id="fa-owner-budget-gate"
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(232, 23, 75, 0.12)',
                          border: '1px solid rgba(232, 23, 75, 0.5)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          fontSize: 11.5,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <strong style={{ color: '#fda4af', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <ShieldAlert size={14} color="#e8174b" />
                            구단주 사치세 예산 승인 필요 ({directOwnerGate.policy.ownerName})
                          </strong>
                          <span className="badge badge-red font-mono" style={{ fontSize: 10.5 }}>
                            사치세 +{formatMillions(directOwnerGate.luxuryTaxDelta)}
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)', lineHeight: 1.45 }}>{directOwnerGate.reason}</div>
                        <button
                          id="btn-fa-request-owner-approval"
                          type="button"
                          className="btn btn-sm"
                          style={{
                            alignSelf: 'flex-start',
                            borderColor: 'rgba(253, 185, 39, 0.7)',
                            background: 'rgba(253, 185, 39, 0.16)',
                            color: '#fde68a',
                            fontWeight: 700,
                          }}
                          onClick={() => {
                            const dealLabel = `${selectedFa.name} FA 계약`;
                            if (leagueSettings.quickAutoNegotiation) {
                              void requestOwnerBudgetException(directProjectedPayroll, 'fa', dealLabel);
                            } else {
                              openNegotiationDialogue({
                                domain: 'owner_budget',
                                projectedPayroll: directProjectedPayroll,
                                context: 'fa',
                                dealLabel,
                              });
                            }
                          }}
                        >
                          {leagueSettings.quickAutoNegotiation
                            ? `💼 구단주 사치세 예산 승인 요청 (승인율 ${directOwnerGate.approvalChancePct}%)`
                            : `💬 구단주 사치세 예산 면담 입장 (기본 승인율 ${directOwnerGate.approvalChancePct}%)`}
                        </button>
                      </div>
                    )}

                    {/* CBA Validation & Hard Cap Warning */}
                    {directValidation && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {directValidation.triggersHardCap && directValidation.valid && (
                          <div style={{ fontSize: 11.5, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <AlertTriangle size={13} />
                            이 예외조항 사용 시 이번 시즌{' '}
                            <strong>{directValidation.triggersHardCap === '1st' ? '1st Apron' : '2nd Apron'} 하드캡</strong>이 자동 발동됩니다.
                          </div>
                        )}
                        {!directValidation.valid &&
                          directValidation.reasons.map((r, i) => (
                            <div key={i} style={{ fontSize: 11.5, color: '#fda4af', display: 'flex', alignItems: 'center', gap: 5 }}>
                              <ShieldAlert size={13} />
                              <span>{r}</span>
                            </div>
                          ))}
                      </div>
                    )}

                    <button
                      id="btn-submit-fa-offer"
                      type="button"
                      className="btn btn-primary"
                      style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13.5 }}
                      disabled={
                        !directValidation?.valid ||
                        Boolean(directOwnerGate?.requiresApproval) ||
                        (Boolean(leagueSettings.quickAutoNegotiation) && isNegotiationWalkedAway)
                      }
                      onClick={handleSubmitDirect}
                    >
                      <FileSignature size={15} />
                      {directOwnerGate?.requiresApproval
                        ? '구단주 사치세 예산 승인 필요'
                        : !leagueSettings.quickAutoNegotiation
                          ? `💬 에이전트 계약 협상실 입장 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`
                          : isNegotiationAgreed
                            ? `✍️ 합의 계약서 공식 서명 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`
                            : selectedFa.isRfa && selectedFa.prevTeamId !== userTeam.id && !selectedFa.renounced
                              ? `RFA 오퍼시트 제출 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`
                              : freeAgency?.isMoratorium
                                ? `모라토리엄 구두 합의 제안 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`
                                : `공식 계약 체결 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`}
                    </button>

                    {/* Phase 27: 시즌 중 10일 단기/하드십 계약 & 부상 예외조항(DPE) 긴급 영입 */}
                    {!freeAgency && (() => {
                      const tdCheck = canSignTenDayContract({
                        team: userTeam,
                        faName: selectedFa.name,
                        currentDate,
                        seasonStartYear,
                        cba,
                      });
                      const dpeState = getActiveDpe({
                        team: userTeam,
                        cba,
                        currentDate,
                        enforceSecondApron: leagueSettings.enforceSecondApron,
                        incomingSalary: Math.max(
                          cba.vetMinCapHit,
                          Math.min(selectedFa.askingSalary || cba.vetMinCapHit, userTeam.disabledPlayerException?.amount ?? 0)
                        ),
                      });
                      const canUseDpeHere =
                        Boolean(dpeState.dpe && dpeState.usable) &&
                        userTeam.players.filter((p) => !p.isTwoWay).length < 15;
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              id="btn-sign-tenday-fa"
                              type="button"
                              className={`btn btn-sm ${tdCheck.eligible ? 'btn-sky' : ''}`}
                              style={{ flex: 1, justifyContent: 'center' }}
                              disabled={!tdCheck.eligible}
                              title={tdCheck.reason ?? `${tdCheck.isHardship ? '하드십 긴급 ' : ''}${tdCheck.nextStint}차 10일 단기 계약`}
                              onClick={() => signTenDayFreeAgent(selectedFa.id)}
                            >
                              <Clock size={13} />
                              {tdCheck.isHardship && tdCheck.eligible
                                ? `하드십 긴급 10일 (${tdCheck.nextStint}차 · ${formatMoney(tdCheck.proratedSalary)})`
                                : `10일 단기 계약 (${tdCheck.nextStint}차 · ${formatMoney(tdCheck.proratedSalary)})`}
                            </button>
                            {dpeState.dpe && (
                              <button
                                id="btn-sign-dpe-fa"
                                type="button"
                                className="btn btn-sm"
                                style={{
                                  flex: 1,
                                  justifyContent: 'center',
                                  borderColor: canUseDpeHere ? 'rgba(253, 185, 39, 0.55)' : undefined,
                                  background: canUseDpeHere ? 'rgba(253, 185, 39, 0.14)' : undefined,
                                  color: canUseDpeHere ? '#fde68a' : undefined,
                                }}
                                disabled={!canUseDpeHere}
                                title={dpeState.reason ?? `DPE(${formatMillions(dpeState.dpe.amount)}) 1년 긴급 영입`}
                                onClick={() => signFreeAgentWithDpe(selectedFa.id)}
                              >
                                <Sparkles size={13} />
                                DPE 1년 영입 ({formatMillions(dpeState.dpe.amount)})
                              </button>
                            )}
                          </div>
                          {!tdCheck.eligible && tdCheck.reason && (
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              ℹ️ 10일 계약 안내: {tdCheck.reason}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  /* MODE 2: INTEGRATED SIGN-AND-TRADE (S&T) BUILDER WITH BYC 50% & 1ST APRON HARD CAP */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 6,
                        background: 'rgba(253, 185, 39, 0.1)',
                        border: '1px solid rgba(253, 185, 39, 0.35)',
                        fontSize: 11.5,
                        color: '#fde68a',
                        lineHeight: 1.5,
                      }}
                    >
                      <strong>사인앤트레이드 (원소속 {selectedFa.prevTeamId} 협조):</strong> 3~4년 계약 체결 후 즉시 이적합니다. 성사 시 우리 구단에{' '}
                      <strong>1st Apron({formatMillions(cba.firstApron)}) 하드캡</strong>이 자동 발동됩니다.
                      {sntValidation?.bycApplied && (
                        <div style={{ marginTop: 3, color: '#38bdf8' }}>
                          ⚖️ <strong>BYC 50% 규칙 적용 중</strong> — {selectedFa.prevTeamId} 송출 매칭 인정액:{' '}
                          {formatMillions(sntValidation.originOutgoingCredit)}
                        </div>
                      )}
                    </div>

                    {/* Step 1: S&T Contract Terms */}
                    <div
                      style={{
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        padding: 10,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                        <span>S&T 기간 (NBA 규정 3~4년)</span>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {[3, 4].map((y) => (
                            <button
                              key={y}
                              type="button"
                              className={`btn btn-sm ${sntYears === y ? 'btn-primary' : ''}`}
                              onClick={() => setSntYears(y)}
                            >
                              {y}년
                            </button>
                          ))}
                          <button
                            type="button"
                            className={`btn btn-sm ${sntOption === 'PO' ? 'btn-primary' : ''}`}
                            onClick={() => setSntOption(sntOption === 'PO' ? 'none' : 'PO')}
                          >
                            PO
                          </button>
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span>첫해 연봉</span>
                        <strong className="font-mono" style={{ color: '#fdb927' }}>
                          {formatMoney(sntSalary)} (총{' '}
                          {formatMillions(computeContractTotalValue(sntSalary, sntYears, 0.05))})
                        </strong>
                      </div>
                      <input
                        aria-label="S&T 첫해 연봉"
                        type="range"
                        min={cba.vetMinCapHit}
                        max={getPlayerMaxSalary(selectedFa, cba)}
                        step={250_000}
                        value={sntSalary}
                        onChange={(e) => setSntSalary(Number(e.target.value))}
                      />
                    </div>

                    {/* Step 2: Outgoing Compensation Players + Picks */}
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
                        원소속 구단({selectedFa.prevTeamId})에 보낼 연봉 매칭 선수 선택
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 135, overflowY: 'auto' }}>
                        {userTeam.players
                          .filter((p) => !p.isTwoWay)
                          .sort((a, b) => b.salary - a.salary)
                          .map((pl) => {
                            const checked = sntSendPlayerIds.includes(pl.id);
                            return (
                              <label key={pl.id} className={`draft-asset-row ${checked ? 'selected' : ''}`}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setSntSendPlayerIds(
                                        checked
                                          ? sntSendPlayerIds.filter((id) => id !== pl.id)
                                          : [...sntSendPlayerIds, pl.id]
                                      )
                                    }
                                  />
                                  <strong>{pl.name}</strong>
                                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                    {pl.pos} · OVR {pl.ovr}
                                  </span>
                                </span>
                                <span className="font-mono" style={{ fontSize: 11 }}>
                                  {formatMillions(pl.salary)}
                                </span>
                              </label>
                            );
                          })}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
                        보상 드래프트 픽 선택 (선택)
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {userTradablePicks.slice(0, 8).map((pk) => {
                          const key = `${pk.year}-${pk.round}`;
                          const checked = sntSendPickKeys.includes(key);
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`exception-chip ${checked ? 'active' : ''}`}
                              onClick={() =>
                                setSntSendPickKeys(
                                  checked
                                    ? sntSendPickKeys.filter((k) => k !== key)
                                    : [...sntSendPickKeys, key]
                                )
                              }
                            >
                              {pk.year} {pk.round}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Step 3: Live 3-Way S&T Evaluation */}
                    {sntValidation && sntAiEval && (
                      <div
                        style={{
                          background: 'var(--bg-elevated)',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-subtle)',
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          fontSize: 11.5,
                        }}
                      >
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <span className={`badge ${sntValidation.valid ? 'badge-green' : 'badge-red'}`}>
                            {sntValidation.valid ? '✅ CBA·BYC 적합' : '❌ CBA 위반'}
                          </span>
                          <span className={`badge ${sntAiEval.playerAccepted ? 'badge-green' : 'badge-amber'}`}>
                            선수 관심도 {sntAiEval.playerInterest}%
                          </span>
                          <span className={`badge ${sntAiEval.originAccepted ? 'badge-green' : 'badge-amber'}`}>
                            {selectedFa.prevTeamId} 단장 {sntAiEval.originAccepted ? '승인' : '보상 부족'}
                          </span>
                        </div>
                        {!sntValidation.valid &&
                          sntValidation.reasons.map((r, i) => (
                            <div key={i} style={{ color: '#fda4af' }}>
                              • {r}
                            </div>
                          ))}
                        <div style={{ color: 'var(--text-secondary)' }}>{sntAiEval.originComment}</div>
                      </div>
                    )}

                    {/* Phase 30: Owner Luxury Tax Gate (Sign-and-Trade) */}
                    {sntOwnerGate?.requiresApproval && (
                      <div
                        id="snt-owner-budget-gate"
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(232, 23, 75, 0.12)',
                          border: '1px solid rgba(232, 23, 75, 0.5)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          fontSize: 11.5,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ color: '#fda4af', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <ShieldAlert size={14} color="#e8174b" />
                            구단주 사치세 예산 승인 필요 (S&amp;T · {sntOwnerGate.policy.ownerName})
                          </strong>
                          <span className="badge badge-red font-mono" style={{ fontSize: 10.5 }}>
                            사치세 +{formatMillions(sntOwnerGate.luxuryTaxDelta)}
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)', lineHeight: 1.45 }}>{sntOwnerGate.reason}</div>
                        <button
                          id="btn-snt-request-owner-approval"
                          type="button"
                          className="btn btn-sm"
                          style={{
                            alignSelf: 'flex-start',
                            borderColor: 'rgba(253, 185, 39, 0.7)',
                            background: 'rgba(253, 185, 39, 0.16)',
                            color: '#fde68a',
                            fontWeight: 700,
                          }}
                          onClick={() => {
                            const dealLabel = `${selectedFa.name} S&T 영입`;
                            if (leagueSettings.quickAutoNegotiation) {
                              void requestOwnerBudgetException(sntProjectedPayroll, 'snt', dealLabel);
                            } else {
                              openNegotiationDialogue({
                                domain: 'owner_budget',
                                projectedPayroll: sntProjectedPayroll,
                                context: 'snt',
                                dealLabel,
                              });
                            }
                          }}
                        >
                          {leagueSettings.quickAutoNegotiation
                            ? `💼 구단주 사치세 예산 승인 요청 (승인율 ${sntOwnerGate.approvalChancePct}%)`
                            : `💬 구단주 사치세 예산 면담 입장 (기본 승인율 ${sntOwnerGate.approvalChancePct}%)`}
                        </button>
                      </div>
                    )}

                    <button
                      id="btn-submit-snt"
                      type="button"
                      className="btn btn-primary"
                      style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13.5 }}
                      disabled={
                        !sntValidation?.valid ||
                        Boolean(sntOwnerGate?.requiresApproval) ||
                        (Boolean(leagueSettings.quickAutoNegotiation) &&
                          (!sntAiEval?.playerAccepted || !sntAiEval?.originAccepted))
                      }
                      onClick={handleSubmitSnt}
                    >
                      <ArrowLeftRight size={15} />
                      {sntOwnerGate?.requiresApproval
                        ? '구단주 사치세 예산 승인 필요 (S&T)'
                        : leagueSettings.quickAutoNegotiation
                          ? '사인앤트레이드 공식 실행 (1st Apron 하드캡 적용)'
                          : '💬 사인앤트레이드 3자 협상실 입장 (1st Apron · BYC)'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: TEAM CAP HOLDS, BIRD RIGHTS RENOUNCE & RFA QO */}
      {activeSubTab === 'capholds' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                <Unlock size={16} color="#fdb927" />
                자팀 만료 FA 캡 홀드 · 버드권 포기(Renounce) · RFA QO 관리
              </h3>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                현재 적용 중인 자팀 캡 홀드 총액:{' '}
                <strong className="font-mono" style={{ color: '#fdb927' }}>
                  {formatMillions(capSheet.capHoldsTotal)}
                </strong>{' '}
                · 버드권을 포기하면 즉시 샐러리캡 공간이 열리지만, 캡 초과 재계약 권한이 사라집니다.
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>선수</th>
                  <th>OVR</th>
                  <th>신분 / 버드권</th>
                  <th>직전 연봉</th>
                  <th>캡 홀드 (Cap Hold)</th>
                  <th>관리 액션</th>
                </tr>
              </thead>
              <tbody>
                {ownExpiringFAs.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                      현재 자팀 소속 만료 FA(캡 홀드 대상)가 없습니다.
                    </td>
                  </tr>
                ) : (
                  ownExpiringFAs.map((fa) => (
                    <tr key={fa.id}>
                      <td>
                        <strong>{fa.name}</strong>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {fa.pos} · {fa.age}세 · {fa.draft}
                        </div>
                      </td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(fa.ovr)}`}>{fa.ovr}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {fa.renounced ? (
                            <span className="badge badge-muted">버드권 포기됨 (UFA)</span>
                          ) : (
                            <>
                              <span className={`badge ${fa.isRfa ? 'badge-red' : 'badge-sky'}`}>
                                {fa.isRfa ? 'RFA (QO 부여)' : 'UFA'}
                              </span>
                              <span className="badge badge-amber">
                                {fa.birdRights === 'full_bird'
                                  ? 'Full Bird'
                                  : fa.birdRights === 'early_bird'
                                    ? 'Early Bird'
                                    : 'Non-Bird'}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="font-mono">{formatMoney(fa.prevSalary ?? 0)}</td>
                      <td className="font-mono" style={{ fontWeight: 700, color: fa.renounced ? 'var(--text-muted)' : '#fdb927' }}>
                        {fa.renounced ? '$0 (해제됨)' : formatMoney(fa.capHold ?? 0)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {!fa.renounced && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => {
                                  handleSelectFa(fa);
                                  setActiveSubTab('market');
                                }}
                              >
                                버드권 재계약 협상
                              </button>
                              {fa.qoSalary && (
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => toggleOwnRfaQo(fa.id)}
                                >
                                  {fa.qoExtended ? 'QO 철회 (UFA 전환)' : 'QO 재부여 (RFA)'}
                                </button>
                              )}
                              <button
                                id={`btn-renounce-${fa.id}`}
                                type="button"
                                className="btn btn-sm"
                                style={{ borderColor: 'rgba(232, 23, 75, 0.45)', color: '#fda4af' }}
                                onClick={() => renounceCapHold(fa.id)}
                              >
                                버드권 포기 (Renounce)
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: USER ACTIVE OFFERS / MORATORIUM VERBAL AGREEMENTS */}
      {activeSubTab === 'myoffers' && freeAgency && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">내 구단 진행 중 오퍼 · 모라토리엄 구두 합의 ({myActiveOffers.length}건)</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>대상 선수</th>
                  <th>제안 조건</th>
                  <th>적용 수단</th>
                  <th>상태</th>
                  <th>비고</th>
                </tr>
              </thead>
              <tbody>
                {myActiveOffers.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                      진행 중인 오퍼나 구두 합의가 없습니다.
                    </td>
                  </tr>
                ) : (
                  myActiveOffers.map((off) => {
                    const fa = freeAgents.find((f) => f.id === off.faId);
                    return (
                      <tr key={off.id}>
                        <td>
                          <strong>{fa?.name ?? off.faId}</strong>{' '}
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            ({fa?.pos ?? '-'})
                          </span>
                        </td>
                        <td className="font-mono">
                          {off.years}년 {formatMillions(off.totalValue)} (첫해 {formatMillions(off.firstYearSalary)})
                          {off.option !== 'none' ? ` · ${off.option}` : ''}
                        </td>
                        <td>
                          <span className="badge badge-muted">{getExceptionLabel(off.exceptionUsed)}</span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              off.status === 'verbal_agreed'
                                ? 'badge-green'
                                : off.status === 'offer_sheet_rfa'
                                  ? 'badge-amber'
                                  : 'badge-sky'
                            }`}
                          >
                            {off.status === 'verbal_agreed'
                              ? '구두 합의 (7/6 발효)'
                              : off.status === 'offer_sheet_rfa'
                                ? `RFA 48h 대기 (~${off.rfaMatchDeadline})`
                                : '검토 중'}
                          </span>
                        </td>
                        <td style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          관심도 {off.interestScore}% · 제출 {off.submittedDate}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: LEAGUE COMPLETED SIGNINGS */}
      {activeSubTab === 'signings' && freeAgency && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <CheckCircle2 size={16} color="#4ade80" />
              {freeAgency.offseasonYear} 7월 리그 공식 계약 현황 ({freeAgency.completedSignings.length}건)
            </h3>
          </div>
          <div className="table-wrap" style={{ maxHeight: 540, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>일자</th>
                  <th>계약 구단</th>
                  <th>선수</th>
                  <th>계약 조건</th>
                  <th>유형</th>
                </tr>
              </thead>
              <tbody>
                {freeAgency.completedSignings.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                      아직 공식 발효된 계약이 없습니다. (7월 6일 모라토리엄 해제 시 구두 합의가 일괄 발효됩니다.)
                    </td>
                  </tr>
                ) : (
                  freeAgency.completedSignings.map((sg) => {
                    const t = teamMap.get(sg.teamId);
                    return (
                      <tr key={sg.id} className={sg.teamId === userTeamId ? 'row-selected' : ''}>
                        <td className="font-mono" style={{ fontSize: 11.5 }}>
                          {sg.date}
                        </td>
                        <td>
                          <span
                            className="team-monogram"
                            style={{ width: 26, height: 22, fontSize: 10, background: t?.colors.primary ?? '#334155' }}
                          >
                            {sg.teamAbbr}
                          </span>
                        </td>
                        <td>
                          <strong>{sg.faName}</strong>{' '}
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            ({sg.pos}, OVR {sg.ovr})
                          </span>
                        </td>
                        <td className="font-mono" style={{ fontSize: 12 }}>
                          {sg.years}년 {formatMillions(sg.totalValue)} (첫해 {formatMillions(sg.firstYearSalary)})
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 5 }}>
                            {sg.wasSignAndTrade && <span className="badge badge-amber">S&T</span>}
                            {sg.wasRfaMatch && <span className="badge badge-red">RFA 매칭</span>}
                            <span className="badge badge-muted">{getExceptionLabel(sg.exceptionUsed)}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
