import {qualifiesForNtc} from '../engine/contractRecord';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TradePlayer } from './TradeAvailability';
import { SignTradePreview } from './SignTradePreview';
import { SignTradeReply } from './SignTradeReply';
import { articleFreeAgent } from './articleMarket';
import { visible } from '../engine/wireModel';
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FastForward,
  FileSignature,
  Newspaper,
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
  nonTaxApron,
  createEmptyExceptionUsage,
  getExceptionCeilingForFa,
  getExceptionLabel,
  getPlayerMaxSalary,
  awaitingRevision,
  validateSignAndTrade,
} from '../engine/freeAgencyEngine';
import { matchPreview, validateDirectOffer } from '../engine/directNegotiation';
import { canAdvanceMarket, isOutsideRfa, limitedOfferSheet, receiptLabel, rfaClock, type ReceiptPeriod } from '../engine/rfaRules';
import { getTradablePicks } from '../engine/tradeEngine';
import { useGameStore } from '../store/gameStore';
import type {
  ContractOptionType,
  FaExceptionType,
  FreeAgent,
  SignAndTradeProposal,
} from '../types/game';
import { readSalary, validSalary } from '../utils/salaryInput';
import { SalaryControl } from './SalaryControl';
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

  const ask = fa.shortMarket?.ask ?? (fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba));
  for (const exc of ordered) {
    const c = getExceptionCeilingForFa(exc, fa, sheet, cba);
    if (c.allowed && c.maxSalary >= Math.min(ask, cba.vetMinCapHit)) {
      if (exc === 'vet_min' || c.maxSalary >= ask * 0.65) return exc;
    }
  }
  return 'vet_min';
}

export function FreeAgentsTab({ storyId }: { storyId?: string }) {
  const state = useGameStore();
  const {
    wire, actOnNews, currentDate,
    freeAgents,
    freeAgency,
    cba,
    teams,
    userTeamId,
    season,
    seasonStartYear,
    advanceFaDays,
    advanceFaToMoratoriumLift,
    submitFaOffer,
    submitSignAndTrade,
    renounceCapHold,
    toggleOwnRfaQo,
    decideRfaMatch,
    finishFreeAgencyAndStartSeason,
  } = state;

  const [activeSubTab, setActiveSubTab] = useState<FaCenterTab>('market');
  const [posFilter, setPosFilter] = useState<'ALL' | 'PG' | 'SG' | 'SF' | 'PF' | 'C'>('ALL');
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('all');
  const [query, setQuery] = useState('');
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const userTeam = userTeamId ? teamMap.get(userTeamId) ?? null : null;
  const userUsage = useMemo(
    () => (userTeamId && freeAgency?.teamExceptions[userTeamId]) || userTeam?.finance?.usage || createEmptyExceptionUsage(),
    [userTeamId, freeAgency,userTeam]
  );

  const capSheet = useMemo(() => {
    if (!userTeam) return null;
    return computeTeamCapSheet(userTeam, freeAgents, cba, userUsage);
  }, [userTeam, freeAgents, cba, userUsage]);

  function defaultTerms(fa: FreeAgent) {
    if (!userTeam || !capSheet) return;
    const available = fa.prevTeamId === userTeam.id
      ? computeTeamCapSheet(userTeam, freeAgents.filter(f => f.id !== fa.id), cba, userUsage)
      : capSheet;
    const exception = pickDefaultException(fa, userTeam.id, available, cba);
    const ceil = getExceptionCeilingForFa(exception, fa, available, cba);
    const ask = fa.shortMarket?.ask ?? (fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba));
    return {
      exception,
      salary: exception === 'two_way' ? cba.twoWaySalary
        : Math.max(cba.vetMinCapHit, Math.min(ceil.maxSalary || cba.vetMinCapHit, ask)),
      years: fa.shortMarket?.years ?? Math.min(ceil.maxYears, fa.isRfa ? 4 : 3),
      signAndTrade: Math.max(cba.vetMinCapHit, Math.min(getPlayerMaxSalary(fa.age, cba, fa.serviceYears), ask)),
    };
  }

  const story = storyId && wire.cards.find(c => c.id === storyId && visible(c, userTeamId));
  const [entry] = useState(() => {
    const fa = story && articleFreeAgent(story, state);
    return fa ? { id: fa.id, terms: defaultTerms(fa) } : null;
  });
  const proposal = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!entry) return;
    const frame = requestAnimationFrame(() => {
      proposal.current?.focus({ preventScroll: true });
      proposal.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [entry]);

  const [selectedFaId, setSelectedFaId] = useState<string | null>(entry?.id ?? null);
  const [builderMode, setBuilderMode] = useState<BuilderMode>(
    entry && story && story.id.startsWith('snt-reply/') ? 'snt' : 'direct'
  );

  // Direct Offer Builder controls
  const [selectedException, setSelectedException] = useState<FaExceptionType>(entry?.terms?.exception ?? 'vet_min');
  const [offerYears, setOfferYears] = useState<number>(entry?.terms?.years ?? 2);
  const [offerRaw, setOfferSalary] = useState<string | number>(entry?.terms?.salary ?? cba.vetMinCapHit);
  const [offerOption, setOfferOption] = useState<ContractOptionType>('none');
  const [ntcSelected, setOfferNtc] = useState<boolean>(false);

  // Sign-and-Trade Builder controls
  const [sntYears, setSntYears] = useState<number>(3);
  const [sntRaw, setSntSalary] = useState<string | number>(entry?.terms?.signAndTrade ?? cba.nonTaxMle);
  const offerSalary = readSalary(offerRaw);
  const sntSalary = readSalary(sntRaw);
  const [sntOption, setSntOption] = useState<ContractOptionType>('none');
  const [sntSendPlayerIds, setSntSendPlayerIds] = useState<string[]>([]);
  const [sntSendPickKeys, setSntSendPickKeys] = useState<string[]>([]);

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
    return freeAgency.offers.filter((o) => o.teamId === userTeamId && o.status !== 'declined');
  }, [freeAgency, userTeamId]);

  // 정식 매칭권자에게 전달된 RFA 문서를 제외하면 확인된 정보만 공개한다.
  const reportsByFa = useMemo(()=>{
    const map=new Map<string,string>();
    for(const c of wire.cards){
      if(!c.subject||c.topic!=='market'||c.date>currentDate||c.scope&&c.scope!==userTeamId||map.has(c.subject))continue;
      if(c.kind==='correction'||c.verdict==='확인')map.set(c.subject,c.kind==='correction'?'정정 도착':'취재 확인');
      else if(c.kind==='agent'&&c.deadline&&c.deadline>=currentDate)map.set(c.subject,'대리인 주장');
    }
    return map;
  },[wire,userTeamId,currentDate]);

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
      .sort((a, b) => b.ovr - a.ovr || b.askingSalary - a.askingSalary);
  }, [freeAgents, posFilter, marketFilter, query, userTeamId]);

  const selectedFa: FreeAgent | null = useMemo(() => {
    if (selectedFaId) {
      const exact = freeAgents.find((f) => f.id === selectedFaId);
      // 영입이 끝났을 때 작성 중인 금액을 다음 선수에게 넘기지 않는다.
      return exact ?? null;
    }
    return filteredFAs[0] ?? freeAgents[0] ?? null;
  }, [selectedFaId, freeAgents, filteredFAs]);

  const signingSheet = useMemo(() => userTeam && selectedFa?.prevTeamId === userTeam.id
    ? computeTeamCapSheet(userTeam,freeAgents.filter(f=>f.id!==selectedFa.id),cba,userUsage) : capSheet,
    [userTeam,selectedFa,freeAgents,cba,userUsage,capSheet]);

  const [received, setReceived] = useState<ReceiptPeriod>('pm');
  const handleSelectFa = (fa: FreeAgent) => {
    setReceived('pm');
    setSelectedFaId(fa.id);
    setBuilderMode('direct');
    setSntSendPlayerIds([]);
    setSntSendPickKeys([]);
    setSntOption('none');
    setOfferOption('none');
    setOfferNtc(false);
    const terms = defaultTerms(fa);
    if (terms) {
      setSelectedException(terms.exception);
      setOfferYears(terms.years);
      setOfferSalary(terms.salary);
      setSntYears(3);
      setSntSalary(terms.signAndTrade);
    }
  };

  const handleSelectException = (exc: FaExceptionType) => {
    setSelectedException(exc);
    if (!selectedFa || !signingSheet) return;
    const ceil = getExceptionCeilingForFa(exc, selectedFa, signingSheet!, cba);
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
    if (!selectedFa || !signingSheet) return null;
    return getExceptionCeilingForFa(selectedException, selectedFa, signingSheet!, cba);
  }, [selectedFa, signingSheet, selectedException, cba]);

  const effectiveYears = excCeiling ? Math.max(1, Math.min(excCeiling.maxYears, offerYears)) : offerYears;
  const offerNtc=ntcSelected && selectedException==='full_bird' && effectiveYears===5;
  const effectiveMinSal = selectedException === 'two_way' ? cba.twoWaySalary : cba.vetMinCapHit;
  const effectiveMaxSal =
    selectedException === 'two_way'
      ? cba.twoWaySalary
      : Math.max(cba.vetMinCapHit, excCeiling?.maxSalary ?? cba.vetMinCapHit);
  const effectiveSalary = Math.max(effectiveMinSal, Math.min(effectiveMaxSal, offerSalary));
  const directInput = typeof offerRaw === 'string' && effectiveMinSal < effectiveMaxSal ? offerRaw : effectiveSalary;
  const directAmountOk = validSalary(directInput, effectiveMinSal, effectiveMaxSal);
  const sntLimit = selectedFa ? getPlayerMaxSalary(selectedFa.age, cba, selectedFa.serviceYears) : 0;
  const sntAmountOk = validSalary(sntRaw, cba.vetMinCapHit, sntLimit);
  const effectiveRaisePct = excCeiling?.raisePct ?? 0.05;
  const effectiveTotalValue =
    selectedException === 'two_way'
      ? cba.twoWaySalary * effectiveYears
      : computeContractTotalValue(effectiveSalary, effectiveYears, effectiveRaisePct);

  const directTerms = useMemo(() => {
    if (!userTeam || !selectedFa) return null;
    return { team: userTeam, fa: selectedFa, exceptionUsed: selectedException, freeAgents, cba, usage: userUsage };
  }, [userTeam, selectedFa, selectedException, freeAgents, cba, userUsage]);

  const directValidation = useMemo(() => {
    if (!directTerms) return null;
    return validateDirectOffer({
      ...directTerms, years: effectiveYears, firstYearSalary: effectiveSalary, option: offerOption, hasNtc: offerNtc,
    }, freeAgency);
  }, [directTerms, effectiveYears, effectiveSalary, offerOption, offerNtc, freeAgency]);

  const activeBid = myActiveOffers.find((o) => o.faId === selectedFa?.id && awaitingRevision(o));
  const directInterest = selectedFa && wire.cards.find(c =>
    c.kind === 'direct' && c.id.startsWith('counter/') && c.scope === userTeamId &&
    c.subject === selectedFa.id && c.deadline && c.deadline >= currentDate &&
    (!freeAgency || (activeBid && c.id === 'counter/' + activeBid.id))
  );
  const counter = directInterest?.counter;
  const counterCheck = useMemo(() => {
    if (!directTerms || !counter) return null;
    const check = (exceptionUsed: FaExceptionType) => validateDirectOffer({
      ...directTerms, ...counter, exceptionUsed, hasNtc: false,
    }, freeAgency);
    const current = check(directTerms.exceptionUsed);
    const alternative = !current.valid && ALL_EXCEPTIONS.find(exc =>
      exc !== directTerms.exceptionUsed && check(exc).valid
    );
    return { ...current, alternative };
  }, [directTerms, counter, freeAgency]);

  // 계약 규정만 미리 검산한다. 선수·원소속팀의 답변은 제출 뒤에 받는다.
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
      sendPicks: userTradablePicks.filter((p) => sntSendPickKeys.includes(p.assetId??`${p.year}-${p.round}`)),
    };
  }, [canOpenSntForSelected, selectedFa, userTeamId, sntYears, sntSalary, sntOption, sntSendPlayerIds, userTradablePicks, sntSendPickKeys]);

  const sntReply = freeAgency && sntProposal && wire.cards.find(c =>
    c.kind === 'direct' && c.id.startsWith('snt-reply/') && c.scope === userTeamId &&
    c.subject === sntProposal.faId && c.teams.includes(sntProposal.originTeamId) &&
    c.date <= currentDate && c.deadline && c.deadline >= currentDate
  );
  const replyCheck = useMemo(() => {
    if (!freeAgency || !sntProposal || !sntReply?.counter) return;
    return validateSignAndTrade({
      teams, freeAgents, freeAgency, proposal: { ...sntProposal, ...sntReply.counter }, cba, seasonStartYear,
    });
  }, [teams, freeAgents, freeAgency, sntProposal, sntReply, cba, seasonStartYear]);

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

  const matchesCounter = counter && counterCheck?.valid && directAmountOk &&
    effectiveYears === counter.years && effectiveSalary === counter.firstYearSalary &&
    offerOption === counter.option && !offerNtc;
  const handleApplyCounterAsk = () => {
    if (!counter || !counterCheck?.valid) return;
    setOfferYears(counter.years);
    setOfferSalary(counter.firstYearSalary);
    setOfferOption(counter.option);
    setOfferNtc(false);
  };

  const handleSubmitDirect = async () => {
    if (!selectedFa || !directAmountOk || !directValidation?.valid) return;
    await submitFaOffer({
      faId: selectedFa.id,
      received,
      years: effectiveYears,
      firstYearSalary: effectiveSalary,
      option: offerOption,
      hasNtc: offerNtc,
      exceptionUsed: selectedException,
    });
  };

  const handleSubmitSnt = async () => {
    if (!sntProposal || !sntAmountOk || !sntValidation?.valid) return;
    const ok = await submitSignAndTrade(sntProposal);
    if (ok) {
      setSntSendPlayerIds([]);
      setSntSendPickKeys([]);
      setBuilderMode('direct');
    }
  };

  if (!userTeam || !capSheet) return null;

  const filed = myActiveOffers.find(o => o.faId === selectedFa?.id && o.status === 'offer_sheet_rfa');
  const receipt = filed ?? (freeAgency && freeAgency.currentDate <= freeAgency.closingDate && selectedFa &&
    isOutsideRfa(selectedFa, userTeam.id) && !myActiveOffers.some(o => o.faId === selectedFa.id && o.status === 'verbal_agreed')
    ? rfaClock(freeAgency, received) : undefined);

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
                    : freeAgency.currentDate > freeAgency.closingDate ? '오퍼시트 정산 기간' : '공식 FA 시장 · RFA는 접수 시각별 마감'}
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
                disabled={!canAdvanceMarket(freeAgency)}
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
                disabled={!canAdvanceMarket(freeAgency)}
                onClick={() => advanceFaDays(5)}
              >
                <FastForward size={13} />
                +5일 진행
              </button>
              <button
                id="btn-fa-finish"
                type="button"
                className="btn btn-sm btn-primary"
                onClick={()=>finishFreeAgencyAndStartSeason()}
              >
                <RefreshCw size={13} />
                FA 마감 & {season} 시즌 개막!
              </button>
              <button className="btn btn-sm" id="fa-delegate-fill" onClick={()=>finishFreeAgencyAndStartSeason(true)}>캠프 정리·충원 위임 후 개막</button>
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

          {(capSheet.apronPayroll !== capSheet.committedPayroll) && (
            <div style={{fontSize:12,color:'#b9c9df',marginTop:8}}>
              에이프런 산입액 <b>{formatMoney(capSheet.apronPayroll)}</b>
              {' · '}별도 성과 보너스 {formatMoney(capSheet.apronPayroll-capSheet.committedPayroll-capSheet.qualifyingTotal)}
              {' · '}미체결 QO {formatMoney(capSheet.qualifyingTotal)}
            </div>
          )}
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
              S&T 영입 {capSheet.canAcquireSnt ? '가능 (1st HC)' : userUsage.taxMleUsed ? '납세 MLE 사용으로 불가' : '1st Apron 초과 불가'}
            </span>
            <span className="badge badge-muted font-mono">Vet Min {formatMillions(cba.vetMinCapHit)}</span>
          </div>
        </div>
      </div>

      {/* URGENT: User-Owned RFA Offer Sheet Matching Alert */}
      {urgentOwnRfaSheets.length > 0 && (
        <div className="rfa-urgent-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 800, color: '#fda4af' }}>
            <AlertTriangle size={17} color="#e8174b" />
            자팀 RFA 오퍼시트 · 매칭 결정 ({urgentOwnRfaSheets.length}건)
          </div>
          {urgentOwnRfaSheets.map((off) => {
            const fa = freeAgents.find((f) => f.id === off.faId);
            if (!fa || !freeAgency) return null;
            const available = matchPreview(userTeam, fa, off, freeAgents, cba, freeAgency);
            return (
              <div key={off.id} className="rfa-offer-row">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 14 }}>{fa.name}</strong>
                    <span className="badge badge-muted">{fa.pos}</span>
                    <span className={`ovr-pill ovr-${getOvrTier(fa.ovr)}`}>{fa.ovr}</span>
                    <span className="badge badge-red">
                      {off.teamAbbr} 제안 · {off.years}년 {formatMillions(off.totalValue)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#fde68a', marginTop: 3 }}>
                    {receiptLabel(off.rfaReceipt)} · <b>{off.rfaMatchDeadline} 23:59 ET 마감</b>
                    {off.rfaMatchDeadline === freeAgency.currentDate && <strong className="rfa-today">
                      오늘이 마지막 날입니다. 다음 날로 넘기면 {off.teamAbbr}에 합류합니다.
                    </strong>}
                  </div>
                  <div className="rfa-conditions">
                    <div>첫해 {formatMoney(off.firstYearSalary)} · 연 {Math.round(off.annualRaisePct * 100)}% 인상 ·
                      {off.option === 'PO' ? ' 선수 옵션' : off.option === 'TO' ? ' 팀 옵션' : ' 옵션 없음'}
                    </div>
                    {available ? <>{getExceptionLabel(available.exceptionUsed)} 매칭 가능 · {freeAgency.isMoratorium ? '7월 6일 발효' : '선택 즉시 발효'}
                      <br />1년간 {off.teamAbbr} 이적 금지 · 다른 팀으로 이적 시 선수 동의 필요</>
                      : '다른 약속과 명단을 반영한 뒤 매칭 가능한 버드권·캡 공간·최저연봉 예외가 없습니다.'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                  <button
                    disabled={!available}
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

            <div className="table-wrap" style={{ maxHeight: 620, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>선수 / 원소속</th>
                    <th>POS</th>
                    <th>AGE</th>
                    <th>OVR</th>
                    <th>시장 요구 / 성향</th>
                    <th>취재 상황</th>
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
                      const rival = reportsByFa.get(fa.id);
                      const myOff = freeAgency?.offers.find(
                        (o) => o.faId === fa.id && o.teamId === userTeamId && o.status !== 'declined'
                      );
                      const prio =
                        fa.priorities ??
                        buildFaPriorityProfile(fa.id, fa.ovr, fa.age, Boolean(fa.prevTeamId));
                      const ask = fa.shortMarket?.ask ?? (fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, cba));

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
                              {fa.shortMarket && <span className="badge badge-amber">단기 {fa.shortMarket.years}년</span>}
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
                              {myOff && awaitingRevision(myOff) && (
                                <span className="badge badge-amber">재협상</span>
                              )}
                              {myOff?.status === 'verbal_agreed' && (
                                <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                                  구두합의
                                </span>
                              )}
                              {myOff?.status === 'offer_sheet_rfa' && (
                                <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                                  매칭 대기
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
                                {rival}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>미확인</span>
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
          {!selectedFa && selectedFaId && (
            <div className="panel panel-body" role="status">
              선택한 선수의 FA 협상이 끝났습니다. 목록에서 다른 선수를 선택하세요.
            </div>
          )}
          {selectedFa && (
            <div className="panel" ref={proposal} id="fa-proposal" tabIndex={-1} aria-label={selectedFa.name+' 협상'}>
              {story && entry?.id === selectedFa.id && (
                <div className="fa-story">
                  <span>현재 희망 연봉 <b>{formatMillions(selectedFa.shortMarket?.ask ?? (selectedFa.askingSalary || computeFaMarketSalary(selectedFa.ovr, selectedFa.age, cba)))}</b></span>
                  <button className="btn btn-sm" id="fa-return-news" onClick={() => actOnNews({ type: 'open', id: story.id })}>
                    <Newspaper size={14} /> {story.date.slice(5)} 기사로 돌아가기
                  </button>
                </div>
              )}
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
                      {selectedFa.shortMarket&&<div style={{color:'#81dbff',marginBottom:5}}>단기 재도전 · 옵션 없이 {selectedFa.shortMarket.years}년 · 첫해 {formatMillions(selectedFa.shortMarket.ask)} 이상 검토</div>}
                      {selectedFa.pos} · {selectedFa.age}세 · {selectedFa.serviceRecord && 'NBA '+selectedFa.serviceRecord.total+'년 / 전 소속 '+selectedFa.serviceRecord.team+'년 · '}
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
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',fontSize:12}}>
                  <span>다른 구단의 조건은 비공개 · {reportsByFa.get(selectedFa.id)??'경쟁 상황 미확인'}</span>
                  <button id="nw-contact-fa" className="btn btn-sm btn-sky" onClick={()=>actOnNews({type:'lead',id:selectedFa.id})}><Newspaper size={14}/> 대리인 문의</button>
                </div>
                {effectiveBuilderMode === 'direct' ? (
                  <>
                    {receipt && freeAgency && (
                      <section id="rfa-clock" aria-label="오퍼시트 접수와 마감">
                        <div className="rfa-due">
                          <strong><Clock size={14} /> {selectedFa.prevTeamId} 매칭 {filed ? '대기' : '기한'}</strong>
                          <b id="rfa-deadline" aria-live="polite">{receipt.rfaMatchDeadline} 23:59 ET</b>
                        </div>
                        {!filed && freeAgency.currentDate > freeAgency.moratoriumEndDate ? (
                          <div className="rfa-when" role="group" aria-label="미국 동부시간 접수 시각">
                            <span>접수 시각 · 미국 동부</span>
                            {(['am', 'pm'] as const).map(period =>
                              <button className="btn btn-sm" key={period} id={'rfa-' + period}
                                aria-pressed={received === period} onClick={() => setReceived(period)}>
                                {period === 'am' ? '정오 전' : '정오 이후'}
                              </button>)}
                          </div>
                        ) : <span>{receiptLabel(receipt.rfaReceipt)} · 미국 동부시간</span>}
                        <div>{filed ? '원소속팀이 매칭하면 잔류합니다. 결정 전까지 자리와 급여를 확보하세요.' :
                          <>옵션 제외 최소 2년 · 투웨이 불가
                            {limitedOfferSheet(selectedFa, userTeam.id) && <> · 경력 1~2년 첫해 상한 {formatMillions(cba.nonTaxMle)}</>}
                          </>}
                        </div>
                      </section>
                    )}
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
                          const ceil = getExceptionCeilingForFa(exc, selectedFa, signingSheet!, cba);
                          const limit = exc==='non_tax_mle'
                            ? nonTaxApron(userUsage.nonTaxMleUsed,offerSalary,offerYears,cba)
                            : ceil.hardCapTrigger;
                          return (
                            <button
                              key={exc}
                              data-exception={exc}
                              aria-pressed={selectedException === exc}
                              type="button"
                              disabled={!ceil.allowed}
                              className={`exception-chip ${selectedException === exc ? 'active' : ''} ${limit ? 'hardcap-warn' : ''}`}
                              onClick={() => handleSelectException(exc)}
                              title={ceil.reason ?? getExceptionLabel(exc)}
                            >
                              {getExceptionLabel(exc)}
                              {ceil.allowed && exc !== 'two_way' && ` (최대 ${formatMillions(ceil.maxSalary)})`}
                              {limit && ` · ${limit} HC`}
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
                          총액 {directAmountOk ? formatMillions(effectiveTotalValue) : '—'}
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
                        <span>첫해 연봉</span>
                        <strong className="font-mono" style={{ color: '#38bdf8' }}>
                          {directAmountOk ? formatMoney(effectiveSalary) : '입력 확인'}
                        </strong>
                      </div>
                      <SalaryControl raw={directInput} min={effectiveMinSal} max={effectiveMaxSal}
                        onChange={setOfferSalary} />

                      {/* PO / TO / NTC Options */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {(['none', 'PO', 'TO'] as const).map((opt) => (
                            <button
                              key={opt}
                              aria-pressed={offerOption === opt}
                              type="button"
                              className={`btn btn-sm ${offerOption === opt ? 'btn-primary' : ''}`}
                              style={{ fontSize: 11 }}
                              onClick={() => setOfferOption(opt)}
                            >
                              {opt === 'none' ? '옵션 없음' : opt === 'PO' ? '플레이어 옵션 (PO)' : '팀 옵션 (TO)'}
                            </button>
                          ))}
                        </div>
                        {qualifiesForNtc(selectedFa,userTeam.id) && selectedException === 'full_bird' && effectiveYears === 5 && (
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={offerNtc}
                              onChange={(e) => setOfferNtc(e.target.checked)}
                            />
                            트레이드 거부권 (NBA 8년 · 현 구단 4년 이상)
                          </label>
                        )}
                      </div>
                    </div>

                    {/* 제안 이후의 비공개 회신 */}
                    {!directInterest && !myActiveOffers.some(o => o.faId === selectedFa.id) && (
                      <div style={{fontSize:12,color:'var(--text-secondary)'}}>
                        제안 전에는 공개 희망 연봉과 선수 선호만 표시합니다. 조건을 제출하면 대리인의 답변을 받습니다.
                      </div>
                    )}
                    {directInterest && (
                      <section id="fa-counter" aria-label="대리인 회신" aria-live="polite">
                        <strong>{directInterest.source} · {directInterest.date} 회신</strong>
                        <p>{directInterest.body}</p>
                        {counter && counterCheck && (
                          <>
                            <div className="fa-counter-terms">
                              <span>{counter.years}년</span><b>{formatMoney(counter.firstYearSalary)}</b>
                              <span>{counter.option === 'PO' ? '선수 옵션' : counter.option === 'TO' ? '팀 옵션' : '옵션 없음'}</span>
                            </div>
                            <div id="fa-counter-note">
                              {matchesCounter ? (
                                <>제안서에 요청 조건을 반영했습니다. 아래에서 제안을 제출하면 선수 측이 다시 검토합니다.</>
                              ) : counterCheck.valid ? (
                                <>아래 버튼은 제안서만 수정합니다. {offerNtc && '트레이드 거부권은 제외됩니다.'}</>
                              ) : (
                                <>
                                  {counterCheck.reasons.map((r, i) => <div key={i} className="fa-limit">{r}</div>)}
                                  {counterCheck.alternative
                                    ? `대신 ${getExceptionLabel(counterCheck.alternative)} 항목을 선택하면 요청 조건을 옮길 수 있습니다.`
                                    : '현재 수단으로는 조건을 맞출 수 없습니다. 허용 범위 안에서 다른 조건을 제시하세요.'}
                                </>
                              )}
                            </div>
                            <button
                              id="btn-apply-agent"
                              className="btn btn-sm"
                              type="button"
                              aria-describedby="fa-counter-note"
                              disabled={!counterCheck.valid || !!matchesCounter}
                              onClick={handleApplyCounterAsk}
                            >
                              {matchesCounter ? '조건 반영 완료' : counterCheck.valid ? '역제안 조건 바로 맞추기' : '역제안 적용 불가'}
                            </button>
                          </>
                        )}
                      </section>
                    )}

                    {/* CBA Validation & Hard Cap Warning */}
                    {directAmountOk && directValidation && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {directValidation.triggersHardCap && directValidation.valid && (
                          <div style={{ fontSize: 11.5, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <AlertTriangle size={13} style={{ flexShrink: 0 }} />
                            <span role="note">체결 시 이번 시즌 <strong>{directValidation.triggersHardCap === '1st' ? '1차' : '2차'} 에이프런 하드캡</strong>이 적용됩니다.</span>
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
                      disabled={!directAmountOk || !directValidation?.valid}
                      onClick={handleSubmitDirect}
                    >
                      <FileSignature size={15} />
                      {selectedFa.isRfa && selectedFa.prevTeamId !== userTeam.id && !selectedFa.renounced
                        ? `RFA 오퍼시트 제출 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`
                        : freeAgency?.isMoratorium
                          ? `모라토리엄 구두 합의 제안 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`
                          : `계약 제안 (${effectiveYears}년 ${formatMillions(effectiveTotalValue)})`}
                    </button>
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
                      <strong>원소속팀 {selectedFa.prevTeamId}과 협상</strong> · 옵션을 빼고 최소 3년입니다. 4년 계약은 마지막 해에 선수 옵션을 넣을 수 있습니다.
                    </div>

                    {sntReply && sntProposal && (
                      <SignTradeReply card={sntReply} proposal={sntProposal} validAmount={sntAmountOk}
                        reasons={replyCheck?.reasons} apply={(terms) => {
                          setSntYears(terms.years);
                          setSntOption(terms.option);
                          setSntSalary(terms.firstYearSalary);
                        }} />
                    )}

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
                        <span>계약 기간</span>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {[3, 4].map((y) => (
                            <button
                              key={y}
                              type="button"
                              className={`btn btn-sm ${sntYears === y ? 'btn-primary' : ''}`}
                              aria-pressed={sntYears === y}
                              onClick={() => { setSntYears(y); if (y === 3) setSntOption('none'); }}
                            >
                              {y}년
                            </button>
                          ))}
                          <button
                            type="button"
                            className={`btn btn-sm ${sntOption === 'PO' ? 'btn-primary' : ''}`}
                            id="snt-option"
                            disabled={sntYears < 4}
                            aria-pressed={sntOption === 'PO'}
                            aria-label="4년 차 선수 옵션"
                            onClick={() => setSntOption(sntOption === 'PO' ? 'none' : 'PO')}
                          >
                            PO
                          </button>
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span>첫해 연봉</span>
                        <strong className="font-mono" style={{ color: '#fdb927' }}>
                          {sntAmountOk ? <>{formatMoney(sntSalary)} (총{' '}
                          {formatMillions(computeContractTotalValue(sntSalary, sntYears, 0.05))})</> : '입력 확인'}
                        </strong>
                      </div>
                      <SalaryControl trade raw={sntRaw} min={cba.vetMinCapHit} max={sntLimit}
                        onChange={setSntSalary} />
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
                          .map(pl=><TradePlayer key={pl.id} p={pl} date={currentDate} cba={cba}
                            selected={sntSendPlayerIds.includes(pl.id)}
                            toggle={()=>setSntSendPlayerIds(ids=>ids.includes(pl.id)?ids.filter(id=>id!==pl.id):[...ids,pl.id])} />)}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
                        보상 지명권 · {sntSendPickKeys.length}개 선택
                      </div>
                      <div className="snt-picks">
                        {userTradablePicks.map((pk) => {
                          const key = pk.assetId??`${pk.year}-${pk.round}`;
                          const checked = sntSendPickKeys.includes(key);
                          return (
                            <button
                              key={key}
                              type="button"
                              aria-pressed={checked}
                              title={pk.desc}
                              className={`exception-chip ${checked ? 'active' : ''}`}
                              onClick={() =>
                                setSntSendPickKeys(
                                  checked
                                    ? sntSendPickKeys.filter((k) => k !== key)
                                    : [...sntSendPickKeys, key]
                                )
                              }
                            >
                              {pk.year} {pk.round} {pk.assetId?.split(":")[0]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {sntAmountOk && sntValidation && selectedFa.prevTeamId && (
                      <SignTradePreview validation={sntValidation} origin={selectedFa.prevTeamId}
                        club={userTeam.id} firstApron={cba.firstApron} />
                    )}

                    <button
                      id="btn-submit-snt"
                      type="button"
                      className="btn btn-primary"
                      style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13.5 }}
                      disabled={!sntAmountOk || !sntValidation?.valid}
                      onClick={handleSubmitSnt}
                    >
                      <ArrowLeftRight size={15} />
                      사인앤트레이드 제안 · 승인 시 즉시 이적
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
                자팀 만료 FA 캡 홀드 · 버드권 포기 · RFA QO 관리
                <small style={{display:'block',fontSize:12,color:'#adc2dd',marginTop:6}}>QO를 유지하면 7월 30일 선수가 1년 보장 계약을 수락할 수 있습니다. 계약 후 다음 해에는 UFA가 됩니다.</small>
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
                              {fa.qoSalary && !fa.qoExtended && fa.note.includes('자동 QO 보류') && (
                                <small style={{color:'var(--accent-gold, #fdb927)'}}>{fa.note}</small>
                              )}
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
                                  {fa.qoExtended ? 'QO 철회 (UFA 전환)' : 'QO 제시 (RFA)'} · {formatMillions(fa.qoSalary)}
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
                                ? `매칭 마감 ${off.rfaMatchDeadline} 23:59 ET`
                                : awaitingRevision(off) ? '미합의 · 재제안 가능' : '검토 중'}
                          </span>
                        </td>
                        <td style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          제출 {off.submittedDate} · 답변은 뉴스·정보망에서 확인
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
