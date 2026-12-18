import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Binoculars,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Dices,
  FastForward,
  Flame,
  Globe,
  GraduationCap,
  Lock,
  Mail,
  RefreshCw,
  Ruler,
  Search,
  Sparkles,
  Star,
  Sun,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  analyzeDraftTierCliff,
  type DraftTradeUpPackage,
  findDraftTradeUpPackages,
  getDraftSlotTradeValue,
} from '../engine/draftTradeEngine';
import { formatPickTransferLabel } from '../engine/pickProtectionEngine';
import { getSecondRoundSalary } from '../engine/offseasonEngine';
import {
  computeProspectFogOfWar,
  createInitialScoutingState,
  estimateUserProjectedPickSlot,
  evaluateProspectMedicalProfile,
  getCombineMeasurables,
  getScoutTripDays,
} from '../engine/scoutingEngine';
import { useGameStore } from '../store/gameStore';
import type {
  DraftContractType,
  DraftFuturePickItem,
  DraftProspect,
  DraftTradeOffer,
  PlayerRatings,
  ProspectScoutReport,
  ScoutRegion,
  SkillGrade,
} from '../types/game';
import { formatMoney } from '../utils/format';
import { AiDraftNeedsBoard } from './AiDraftNeedsBoard';
import { DraftTradeModal } from './DraftTradeModal';
import { OffseasonOptionHub } from './OffseasonOptionHub';
import { SummerLeagueStashCenter } from './SummerLeagueStashCenter';

type OffseasonSubView = 'draft' | 'ai_mock_board' | 'summer_stash' | 'option_hub';
type BoardViewMode = 'consensus' | 'bigboard' | 'results';
type StatusFilter = 'all' | 'media' | 'tracking' | 'scouted' | 'workout';
type ResultsRoundFilter = 'all' | '1' | '2';

interface DraftTradeModalConfig {
  key: string;
  partnerTeamId: string;
  userGivePickNumbers: number[];
  partnerGivePickNumbers: number[];
  userFuturePicks?: DraftFuturePickItem[];
  partnerFuturePicks: DraftFuturePickItem[];
  counterOfferContext: DraftTradeOffer | null;
}

interface PendingContractDialog {
  mode: 'round2_draft' | 'udfa_tw';
  prospect: DraftProspect;
  pickNumber: number;
}

const SKILL_GRADE_LABELS: { key: keyof PlayerRatings; code: string; label: string }[] = [
  { key: 'off', code: 'OFF', label: '득점' },
  { key: 'def', code: 'DEF', label: '수비' },
  { key: 'sht', code: 'SHT', label: '슈팅' },
  { key: 'ply', code: 'PLY', label: '패스' },
  { key: 'ath', code: 'ATH', label: '운동' },
  { key: 'iq', code: 'IQ', label: 'BQ' },
];

function daysUntilIso(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.round((to - from) / 86_400_000));
}

function formatRegionLabel(region: ScoutRegion): string {
  return region === 'domestic' ? '국내·대학' : '해외·유럽';
}

function getConfidenceBadge(
  report: ProspectScoutReport | undefined,
  trackingScoutName: string | null
): { label: string; className: string } {
  if (report?.stage === 'workout') {
    return { label: '워크아웃 완료 · 확실', className: 'badge-amber' };
  }
  if (report?.stage === 'scouted') {
    return { label: '스카우팅 완료 · 높음', className: 'badge-sky' };
  }
  if (trackingScoutName) {
    return { label: `현장 관찰 중 (${trackingScoutName})`, className: 'badge-green' };
  }
  return { label: '매체 추정 · 낮음', className: 'badge-muted' };
}

function contractBadgeInfo(type: DraftContractType): { label: string; className: string } {
  if (type === 'draft_and_stash') return { label: '해외 스태시', className: 'badge-green' };
  if (type === 'two_way') return { label: 'TWO-WAY', className: 'badge-green' };
  if (type === 'second_round_std') return { label: '2R 표준', className: 'badge-sky' };
  return { label: '1R RS', className: 'badge-amber' };
}

export function OffseasonTab() {
  const {
    teams,
    userTeamId,
    cba,
    currentDate,
    playoffs,
    offseason,
    freeAgency,
    upcomingDraftClass,
    scouting,
    seasonStartYear,
    startDraftLottery,
    draftProspectForUser,
    simToNextUserDraftPick,
    simCurrentRound,
    simRestOfDraft,
    executeDraftNightTrade,
    acceptDraftTradeDownOffer,
    dismissDraftTradeDownOffer,
    counterDraftTradeDownOffer,
    signUndraftedTwoWay,
    enterFreeAgencyPhase,
    startNextSeason,
    assignScout,
    cancelScout,
    inviteToPrivateWorkout,
    toggleBigBoardProspect,
    moveBigBoardProspect,
    openPlayerProfile,
  } = useGameStore();

  const [subView, setSubView] = useState<OffseasonSubView>('draft');
  const [boardMode, setBoardMode] = useState<BoardViewMode>('consensus');
  const [stripRound, setStripRound] = useState<1 | 2>(1);
  const [resultsRoundFilter, setResultsRoundFilter] = useState<ResultsRoundFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [regionFilter, setRegionFilter] = useState<'ALL' | ScoutRegion>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedProspectId, setSelectedProspectId] = useState<string | null>(null);
  const [tradeModalCfg, setTradeModalCfg] = useState<DraftTradeModalConfig | null>(null);
  const [pendingDialog, setPendingDialog] = useState<PendingContractDialog | null>(null);
  const [chosenContract, setChosenContract] = useState<DraftContractType>('second_round_std');
  const [chosenWaiveTwId, setChosenWaiveTwId] = useState<string>('');
  const [tradeUpFinderPick, setTradeUpFinderPick] = useState<number | null>(null);

  const draftYear = offseason?.draftYear ?? seasonStartYear + 1;
  const activeScouting = useMemo(
    () => scouting ?? createInitialScoutingState(upcomingDraftClass, draftYear),
    [scouting, upcomingDraftClass, draftYear]
  );

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const userTeam = userTeamId ? teamMap.get(userTeamId) ?? null : null;
  const userStdPlayers = useMemo(() => userTeam?.players.filter((p) => !p.isTwoWay) ?? [], [userTeam]);
  const userTwoWayPlayers = useMemo(() => userTeam?.players.filter((p) => p.isTwoWay) ?? [], [userTeam]);

  const seasonFinished = playoffs?.stage === 'complete';
  const activeSlot =
    offseason && offseason.stage === 'draft'
      ? offseason.pickSlots[offseason.currentPickIdx] ?? null
      : null;
  const currentTeamId = activeSlot?.ownerTeamId ?? null;
  const isUserOnClock = offseason?.stage === 'draft' && currentTeamId === userTeamId;
  const isUdfaStage = offseason?.stage === 'udfa_tw';

  const tierCliff = useMemo(
    () => analyzeDraftTierCliff(offseason?.availableProspects ?? upcomingDraftClass),
    [offseason?.availableProspects, upcomingDraftClass]
  );

  const tradeUpPackages: DraftTradeUpPackage[] = useMemo(() => {
    if (
      !offseason ||
      offseason.stage !== 'draft' ||
      !userTeamId ||
      !activeSlot ||
      tradeUpFinderPick !== activeSlot.pickNumber
    ) {
      return [];
    }
    return findDraftTradeUpPackages({
      teams,
      userTeamId,
      offseason,
      targetPickNumber: activeSlot.pickNumber,
      cba,
      seasonStartYear,
      maxResults: 4,
    });
  }, [offseason, userTeamId, activeSlot, tradeUpFinderPick, teams, cba, seasonStartYear]);

  const userProjectedPick = useMemo(
    () => (userTeamId ? estimateUserProjectedPickSlot(userTeamId, teams, offseason) : 15),
    [userTeamId, teams, offseason]
  );

  const trackingScoutByProspect = useMemo(() => {
    const map = new Map<string, { scoutId: string; name: string; completeDate: string | null }>();
    for (const s of activeScouting.staff) {
      if (s.assignedProspectId) {
        map.set(s.assignedProspectId, { scoutId: s.id, name: s.name, completeDate: s.completeDate });
      }
    }
    return map;
  }, [activeScouting.staff]);

  const draftedSelectionMap = useMemo(() => {
    const map = new Map<string, { pickNumber: number; round: 1 | 2; teamId: string; contractType: DraftContractType }>();
    if (offseason) {
      for (const sel of offseason.selections) {
        map.set(sel.prospect.id, {
          pickNumber: sel.pickNumber,
          round: sel.round,
          teamId: sel.teamId,
          contractType: sel.contractType,
        });
      }
    }
    return map;
  }, [offseason]);

  const udfaSignedSet = useMemo(() => new Set(offseason?.udfaSignedIds ?? []), [offseason]);

  const prospectMap = useMemo(() => {
    const map = new Map<string, DraftProspect>();
    for (const p of upcomingDraftClass) map.set(p.id, p);
    if (offseason) {
      for (const p of offseason.availableProspects) map.set(p.id, p);
      for (const sel of offseason.selections) map.set(sel.prospect.id, sel.prospect);
    }
    return map;
  }, [upcomingDraftClass, offseason]);

  const baseProspectList: DraftProspect[] = useMemo(() => {
    if (boardMode === 'bigboard') {
      return activeScouting.bigBoardIds
        .map((id) => prospectMap.get(id))
        .filter((p): p is DraftProspect => Boolean(p));
    }
    return offseason ? offseason.availableProspects : upcomingDraftClass;
  }, [boardMode, activeScouting.bigBoardIds, prospectMap, offseason, upcomingDraftClass]);

  const filteredProspects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseProspectList.filter((p) => {
      if (q && !`${p.name} ${p.origin} ${p.archetype}`.toLowerCase().includes(q)) return false;
      if (posFilter !== 'ALL' && !p.pos.includes(posFilter)) return false;
      const rep = activeScouting.reports[p.id];
      const pRegion = rep?.region ?? 'domestic';
      if (regionFilter !== 'ALL' && pRegion !== regionFilter) return false;
      if (statusFilter !== 'all') {
        const isTracking = trackingScoutByProspect.has(p.id);
        if (statusFilter === 'tracking' && !isTracking) return false;
        if (statusFilter === 'media' && (rep?.stage !== 'media' || isTracking)) return false;
        if (statusFilter === 'scouted' && rep?.stage !== 'scouted') return false;
        if (statusFilter === 'workout' && rep?.stage !== 'workout') return false;
      }
      return true;
    });
  }, [baseProspectList, searchQuery, posFilter, regionFilter, statusFilter, activeScouting.reports, trackingScoutByProspect]);

  const selectedProspect: DraftProspect | null = useMemo(() => {
    if (selectedProspectId && prospectMap.has(selectedProspectId)) {
      return prospectMap.get(selectedProspectId) ?? null;
    }
    return filteredProspects[0] ?? baseProspectList[0] ?? upcomingDraftClass[0] ?? null;
  }, [selectedProspectId, prospectMap, filteredProspects, baseProspectList, upcomingDraftClass]);

  const selectedReport = selectedProspect ? activeScouting.reports[selectedProspect.id] : undefined;
  const selectedTracking = selectedProspect ? trackingScoutByProspect.get(selectedProspect.id) ?? null : null;
  const selectedDrafted = selectedProspect ? draftedSelectionMap.get(selectedProspect.id) ?? null : null;
  const selectedIsUdfaSigned = selectedProspect ? udfaSignedSet.has(selectedProspect.id) : false;
  const selectedIsStarred = selectedProspect ? activeScouting.bigBoardIds.includes(selectedProspect.id) : false;

  const combineVisibleForSelected = Boolean(
    selectedProspect && (activeScouting.combineCompleted || selectedReport?.combineEarly)
  );
  const selectedCombine = useMemo(() => {
    if (!selectedProspect || !combineVisibleForSelected) return null;
    return selectedReport?.combineEarly ?? getCombineMeasurables(selectedProspect);
  }, [selectedProspect, combineVisibleForSelected, selectedReport]);

  const scoutedTotalCount = useMemo(
    () =>
      Object.values(activeScouting.reports).filter((r) => r.stage === 'scouted' || r.stage === 'workout').length,
    [activeScouting.reports]
  );
  const workoutsRemaining = Math.max(0, activeScouting.workoutsMax - activeScouting.workoutsUsed);
  const workoutWindowOpen =
    activeScouting.combineCompleted || Boolean(offseason) || currentDate >= `${activeScouting.draftYear}-04-12`;
  const idleScouts = activeScouting.staff.filter((s) => !s.assignedProspectId);

  const effectiveBoardMode: BoardViewMode = boardMode === 'results' && !offseason ? 'consensus' : boardMode;

  const filteredSelections = useMemo(() => {
    if (!offseason) return [];
    if (resultsRoundFilter === '1') return offseason.selections.filter((s) => s.round === 1);
    if (resultsRoundFilter === '2') return offseason.selections.filter((s) => s.round === 2);
    return offseason.selections;
  }, [offseason, resultsRoundFilter]);

  const handleOpenDraftedRookieProfile = (teamId: string, pickNumber: number, draftYr: number) => {
    const t = teamMap.get(teamId);
    if (!t) return;
    const expectedId = `${t.abbr.toLowerCase()}-rookie-${draftYr}-${pickNumber}`;
    openPlayerProfile(expectedId);
  };

  const openTradeUpForSlot = (targetPickNumber: number, ownerTeamId: string) => {
    if (!offseason || !userTeamId) return;
    const curPick = offseason.currentPickIdx + 1;
    const myNextPick = offseason.pickSlots.find(
      (s) => s.ownerTeamId === userTeamId && s.pickNumber >= curPick
    );
    setTradeModalCfg({
      key: `up-${targetPickNumber}-${ownerTeamId}-${Date.now()}`,
      partnerTeamId: ownerTeamId,
      userGivePickNumbers: myNextPick ? [myNextPick.pickNumber] : [],
      partnerGivePickNumbers: [targetPickNumber],
      partnerFuturePicks: [],
      counterOfferContext: null,
    });
  };

  const openTradeDownModal = (myPickNumber: number, offer?: DraftTradeOffer) => {
    if (!offseason || !userTeamId) return;
    if (offer) {
      setTradeModalCfg({
        key: `counter-${offer.id}-${Date.now()}`,
        partnerTeamId: offer.proposingTeamId,
        userGivePickNumbers: [offer.pickNumber],
        partnerGivePickNumbers: [offer.targetPickOffered, ...offer.extraPickNumbers],
        partnerFuturePicks: offer.extraFuturePicks,
        counterOfferContext: offer,
      });
      return;
    }
    const laterSlot = offseason.pickSlots.find(
      (s) => s.pickNumber > myPickNumber && s.ownerTeamId !== userTeamId
    );
    const fallbackPartner =
      laterSlot?.ownerTeamId ?? teams.find((t) => t.id !== userTeamId)?.id ?? '';
    if (!fallbackPartner) return;
    setTradeModalCfg({
      key: `down-${myPickNumber}-${fallbackPartner}-${Date.now()}`,
      partnerTeamId: fallbackPartner,
      userGivePickNumbers: [myPickNumber],
      partnerGivePickNumbers: laterSlot ? [laterSlot.pickNumber] : [],
      partnerFuturePicks: [],
      counterOfferContext: null,
    });
  };

  const handleRequestDraftProspect = (prospect: DraftProspect) => {
    if (!offseason || !activeSlot || !isUserOnClock) return;
    if (activeSlot.round === 1) {
      void draftProspectForUser(prospect.id, 'rookie_scale_1r');
      return;
    }
    // Round 2: open Standard 2R vs Two-Way Contract choice modal
    const defaultWaive =
      userTwoWayPlayers.length >= 3
        ? [...userTwoWayPlayers].sort((a, b) => a.ovr - b.ovr)[0]?.id ?? ''
        : '';
    setChosenContract('second_round_std');
    setChosenWaiveTwId(defaultWaive);
    setPendingDialog({ mode: 'round2_draft', prospect, pickNumber: activeSlot.pickNumber });
  };

  const handleRequestUdfaTwoWay = (prospect: DraftProspect) => {
    if (!offseason || !isUdfaStage) return;
    if (userTwoWayPlayers.length < 3) {
      void signUndraftedTwoWay(prospect.id);
      return;
    }
    const defaultWaive = [...userTwoWayPlayers].sort((a, b) => a.ovr - b.ovr)[0]?.id ?? '';
    setChosenContract('two_way');
    setChosenWaiveTwId(defaultWaive);
    setPendingDialog({ mode: 'udfa_tw', prospect, pickNumber: 0 });
  };

  const handleConfirmContractDialog = async () => {
    if (!pendingDialog) return;
    if (pendingDialog.mode === 'round2_draft') {
      await draftProspectForUser(
        pendingDialog.prospect.id,
        chosenContract,
        chosenContract === 'two_way' && userTwoWayPlayers.length >= 3 ? chosenWaiveTwId : undefined
      );
    } else {
      await signUndraftedTwoWay(
        pendingDialog.prospect.id,
        userTwoWayPlayers.length >= 3 ? chosenWaiveTwId : undefined
      );
    }
    setPendingDialog(null);
  };

  const stripSlots = useMemo(() => {
    if (!offseason) return [];
    return offseason.pickSlots.filter((s) => s.round === stripRound);
  }, [offseason, stripRound]);

  const userUpcomingCount = useMemo(() => {
    if (!offseason || !userTeamId) return 0;
    return offseason.pickSlots.filter(
      (s) => s.ownerTeamId === userTeamId && s.pickNumber > offseason.currentPickIdx
    ).length;
  }, [offseason, userTeamId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Phase 28 · 오프시즌 센터 서브 뷰 전환 바 (드래프트 워룸 vs 6/29 옵션·QO 캡 시뮬레이터) */}
      <div
        id="offseason-subview-bar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          padding: '8px 12px',
          borderRadius: 'var(--radius-md)',
          background: 'rgba(17, 24, 39, 0.85)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            id="btn-subtab-draft-warroom"
            type="button"
            className={`btn btn-sm ${subView === 'draft' ? 'btn-primary' : ''}`}
            onClick={() => setSubView('draft')}
          >
            <GraduationCap size={14} />
            드래프트 워룸 · 스카우팅
            {offseason?.stage === 'draft' && (
              <span className="badge badge-amber font-mono" style={{ marginLeft: 4, fontSize: 10 }}>
                LIVE #{offseason.currentPickIdx + 1}
              </span>
            )}
          </button>
          <button
            id="btn-subtab-ai-mock-board"
            type="button"
            className={`btn btn-sm ${subView === 'ai_mock_board' ? 'btn-primary' : ''}`}
            onClick={() => setSubView('ai_mock_board')}
          >
            <BrainCircuit size={14} />
            AI 팀별 BPA · 니즈 보드
          </button>
          <button
            id="btn-subtab-summer-stash"
            type="button"
            className={`btn btn-sm ${subView === 'summer_stash' ? 'btn-primary' : ''}`}
            onClick={() => setSubView('summer_stash')}
          >
            <Sun size={14} />
            서머리그 · 루키계약 &amp; 스태시
            {((offseason?.pendingRookieScaleDeals?.some((d) => d.status === 'pending')) ||
              (userTeam?.stashedRights?.length ?? 0) > 0) && (
              <span className="badge badge-amber font-mono" style={{ marginLeft: 4, fontSize: 10 }}>
                {(offseason?.pendingRookieScaleDeals?.filter((d) => d.status === 'pending').length ?? 0) +
                  (userTeam?.stashedRights?.length ?? 0)}
              </span>
            )}
          </button>
          <button
            id="btn-subtab-option-hub"
            type="button"
            className={`btn btn-sm ${subView === 'option_hub' ? 'btn-primary' : 'btn-sky'}`}
            onClick={() => setSubView('option_hub')}
          >
            <CalendarClock size={14} />
            6/29 옵션 · QO · 캡 시뮬레이터
            {(offseason?.stage === 'udfa_tw' || offseason?.stage === 'ready_next_season') && !freeAgency && (
              <span className="badge badge-amber" style={{ marginLeft: 4, fontSize: 10 }}>
                마감 검토
              </span>
            )}
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {offseason && (offseason.draftNightTrades?.length ?? 0) > 0 && (
            <span className="badge badge-amber font-mono">
              ⚡ 드래프트 당일 트레이드 {offseason.draftNightTrades!.length}건
            </span>
          )}
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            6/24 드래프트 → 서머리그·루키계약 → 6/29 옵션·QO → 7/1 FA
          </span>
        </div>
      </div>

      {subView === 'option_hub' ? (
        <OffseasonOptionHub />
      ) : subView === 'ai_mock_board' ? (
        <AiDraftNeedsBoard />
      ) : subView === 'summer_stash' ? (
        <SummerLeagueStashCenter />
      ) : (
        <>
      {/* Offseason & Draft Control Banner */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <GraduationCap size={18} color="#fdb927" />
            {draftYear} NBA 드래프트 스카우팅 · 컴바인 & 오프시즌 센터
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              id="btn-offseason-expansion-center"
              type="button"
              className="btn btn-sm"
              style={{ borderColor: 'rgba(56, 189, 248, 0.55)', color: '#7dd3fc' }}
              onClick={() => useGameStore.getState().setExpansionModalOpen(true)}
            >
              <Globe size={13} />
              리그 확장 · 축소 ({teams.length}구단)
            </button>
            {!seasonFinished && (
              <span className="badge badge-sky">
                예상 1R 순번 #{userProjectedPick} · 프리드래프트 스카우팅 가동 중
              </span>
            )}
            {seasonFinished && !offseason && (
              <button id="btn-start-lottery" className="btn btn-primary" onClick={startDraftLottery}>
                <Dices size={14} />
                {draftYear} 드래프트 로터리 추첨 시작 (1R·2R {teams.length * 2}픽)
              </button>
            )}
            {offseason?.stage === 'draft' && (
              <>
                {!isUserOnClock && activeSlot && (
                  <>
                    <button
                      id="btn-trade-up-clock"
                      type="button"
                      className="btn"
                      style={{ borderColor: 'rgba(253, 185, 39, 0.55)', color: '#fde68a' }}
                      onClick={() => openTradeUpForSlot(activeSlot.pickNumber, activeSlot.ownerTeamId)}
                    >
                      <ArrowLeftRight size={14} />
                      #{activeSlot.pickNumber} 픽 트레이드 업 협상
                    </button>
                    <button id="btn-sim-to-user-pick" className="btn btn-primary" onClick={simToNextUserDraftPick}>
                      <FastForward size={14} />
                      내 픽까지 진행 ({userUpcomingCount}장)
                    </button>
                  </>
                )}
                <button id="btn-sim-current-round" className="btn" onClick={simCurrentRound}>
                  {activeSlot?.round === 1 ? '1라운드 일괄 진행' : '2라운드 일괄 진행'}
                </button>
                <button id="btn-sim-rest-draft" className="btn" onClick={simRestOfDraft}>
                  남은 60픽 일괄 완료
                </button>
              </>
            )}
            {(offseason?.stage === 'udfa_tw' || offseason?.stage === 'ready_next_season') && !freeAgency && (
              <>
                <button
                  id="btn-enter-july-fa"
                  className="btn btn-primary"
                  onClick={enterFreeAgencyPhase}
                >
                  <Sparkles size={14} />
                  {draftYear} 7월 1일 FA 시장 개막 (RFA · MLE · S&T)
                </button>
                <button id="btn-start-next-season" className="btn" onClick={startNextSeason}>
                  <RefreshCw size={14} />
                  FA 건너뛰고 시즌 개막
                </button>
              </>
            )}
            {freeAgency && (
              <button id="btn-go-active-fa" className="btn btn-primary" onClick={enterFreeAgencyPhase}>
                <CheckCircle2 size={14} />
                진행 중인 7월 FA 협상 센터 이동 ({freeAgency.currentDate})
              </button>
            )}
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!offseason ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {seasonFinished ? (
                <>
                  <strong style={{ color: '#4ade80' }}>시즌이 종료되었습니다!</strong> 마지막 비공개 워크아웃과 빅보드 순번을 점검한 뒤 상단{' '}
                  <strong>[{draftYear} 드래프트 로터리 추첨 시작]</strong>을 눌러 1·2라운드(60픽) 드래프트에 돌입하세요.
                </>
              ) : (
                <>
                  유망주의 <strong style={{ color: 'var(--text-primary)' }}>OVR·POT 숫자는 드래프트 전까지 비공개</strong>입니다. 구단 전담 스카우트 3명을 현장에 파견해 숨은 스틸·버스트를 판별하고,{' '}
                  <strong style={{ color: '#fdb927' }}>5월 시카고 컴바인</strong>과{' '}
                  <strong style={{ color: '#38bdf8' }}>비공개 워크아웃(최대 {activeScouting.workoutsMax}명)</strong>으로 최종 빅보드를 완성하세요.
                </>
              )}
            </div>
          ) : offseason.stage === 'draft' && activeSlot ? (
            <>
              {/* Phase 29 · 플레이인 탈락 4구단 자동 편입 드래프트 로터리 공식 보드 (룰_드래프트 §8) */}
              {offseason.lotteryBoard && offseason.lotteryBoard.length > 0 && (
                <div
                  id="draft-lottery-board"
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(11, 18, 32, 0.92)',
                    border: '1px solid rgba(56, 189, 248, 0.35)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Dices size={15} color="#fdb927" />
                      <strong style={{ fontSize: 13.5, color: '#f8fafc' }}>
                        {offseason.draftYear} NBA 드래프트 로터리 공식 추첨 보드 (14구단)
                      </strong>
                      <span className="badge badge-muted" style={{ fontSize: 10.5 }}>
                        #1~#10 비플레이오프 10구단
                      </span>
                      <span className="badge badge-sky" style={{ fontSize: 10.5 }}>
                        ⚡ #11~#14 플레이인 탈락 4구단 자동 편입
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      플레이인 승자·상위 6시드(16구단)는 #15~#30 고정 (로터리 제외)
                    </span>
                  </div>

                  {offseason.playInLotteryMiracleNote && (
                    <div
                      id="playin-lottery-miracle-banner"
                      style={{
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'linear-gradient(90deg, rgba(253,185,39,0.2), rgba(232,23,75,0.18))',
                        border: '1px solid rgba(253, 185, 39, 0.55)',
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#fde68a',
                      }}
                    >
                      {offseason.playInLotteryMiracleNote}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
                      gap: 7,
                    }}
                  >
                    {offseason.lotteryBoard.map((entry) => {
                      const isPlayIn = entry.source === 'playin_loser';
                      const isUser = entry.teamId === userTeamId;
                      const jump = entry.movedUp;
                      return (
                        <div
                          key={entry.teamId}
                          style={{
                            padding: '7px 9px',
                            borderRadius: 8,
                            background: isPlayIn
                              ? 'rgba(56, 189, 248, 0.1)'
                              : isUser
                                ? 'rgba(232, 23, 75, 0.14)'
                                : 'rgba(17, 24, 39, 0.85)',
                            border: `1px solid ${
                              isUser
                                ? 'rgba(232, 23, 75, 0.55)'
                                : isPlayIn
                                  ? 'rgba(56, 189, 248, 0.42)'
                                  : 'var(--border-subtle)'
                            }`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span
                                className={`badge font-mono ${
                                  entry.finalPick <= 4 ? 'badge-amber' : isPlayIn ? 'badge-sky' : 'badge-muted'
                                }`}
                                style={{ fontSize: 10.5, padding: '1px 6px' }}
                              >
                                최종 #{entry.finalPick}
                              </span>
                              <strong style={{ fontSize: 12.5, color: '#f8fafc' }}>{entry.teamAbbr}</strong>
                            </div>
                            <span
                              className="font-mono"
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: jump > 0 ? '#4ade80' : jump < 0 ? '#fb7185' : 'var(--text-muted)',
                              }}
                            >
                              {jump > 0 ? `▲ +${jump}` : jump < 0 ? `▼ ${jump}` : '— 유지'}
                            </span>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontSize: 10.5,
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span className="font-mono">
                              시드 #{entry.seed} · {entry.wins}-{entry.losses}
                            </span>
                            <span className="font-mono" style={{ color: '#fdb927' }}>
                              1R {entry.oddsPct.toFixed(1)}%
                            </span>
                          </div>
                          <div style={{ fontSize: 10, color: isPlayIn ? '#7dd3fc' : 'var(--text-muted)' }}>
                            {isPlayIn
                              ? `⚡ ${entry.playInExitNote ?? '플레이인 탈락 편입'}`
                              : '비플레이오프 로터리'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            <div
              style={{
                padding: 14,
                borderRadius: 'var(--radius-md)',
                background: isUserOnClock ? 'rgba(232, 23, 75, 0.14)' : 'var(--bg-elevated)',
                border: `1px solid ${isUserOnClock ? 'rgba(232, 23, 75, 0.48)' : 'var(--border-subtle)'}`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <span className={`badge ${isUserOnClock ? 'badge-red' : 'badge-sky'}`}>
                      ON THE CLOCK · {activeSlot.round}R #{activeSlot.pickNumber}
                    </span>
                    <span className="badge badge-muted font-mono">
                      픽 가치 {getDraftSlotTradeValue(activeSlot.pickNumber)}
                    </span>
                    {activeSlot.viaNote && (
                      <span className="badge badge-amber">{activeSlot.viaNote}</span>
                    )}
                    {offseason.draftTradesCount > 0 && (
                      <span className="badge badge-green">당일 트레이드 {offseason.draftTradesCount}건</span>
                    )}
                  </div>
                  <div className="font-display" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                    {teamMap.get(activeSlot.ownerTeamId)?.name} 지명 차례
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                  <div style={{ fontSize: 12.5, color: isUserOnClock ? '#fdb927' : 'var(--text-secondary)' }}>
                    {isUserOnClock
                      ? activeSlot.round === 1
                        ? '아래 빅보드에서 유망주를 바로 지명하거나 트레이드 다운을 협상하세요!'
                        : '2라운드 지명 시 [표준 2R 계약] 또는 [투웨이 계약]을 직접 선택할 수 있습니다!'
                      : '온더클락 픽으로 트레이드 업을 즉시 탐색하거나 아래 60픽 스트립에서 원하는 픽을 클릭하세요.'}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {isUserOnClock ? (
                      <button
                        id="btn-trade-down-manual"
                        type="button"
                        className="btn btn-sm"
                        style={{ borderColor: 'rgba(56, 189, 248, 0.5)', color: '#bae6fd' }}
                        onClick={() => openTradeDownModal(activeSlot.pickNumber)}
                      >
                        <ArrowLeftRight size={13} />
                        다른 구단에 #{activeSlot.pickNumber} 트레이드 다운 제안
                      </button>
                    ) : (
                      <>
                        <button
                          id="btn-find-draft-tradeup"
                          type="button"
                          className={`btn btn-sm ${tradeUpFinderPick === activeSlot.pickNumber ? 'btn-primary' : 'btn-sky'}`}
                          onClick={() =>
                            setTradeUpFinderPick((prev) =>
                              prev === activeSlot.pickNumber ? null : activeSlot.pickNumber
                            )
                          }
                        >
                          <Sparkles size={13} />
                          현재 #{activeSlot.pickNumber} 픽 트레이드업 즉시 탐색기
                        </button>
                        <button
                          id="btn-open-tradeup-modal-clock"
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openTradeUpForSlot(activeSlot.pickNumber, activeSlot.ownerTeamId)}
                        >
                          <ArrowLeftRight size={13} />
                          직접 협상
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Phase 27 · 빅보드 & 티어 절벽 레이더 (공개 빅보드 순위 기준 · 히든 잠재력 미노출) */}
              <div
                id="draft-tier-cliff-banner"
                style={{
                  marginTop: 10,
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(10, 14, 26, 0.65)',
                  border: `1px solid ${
                    tierCliff.cliffTone === 'red'
                      ? 'rgba(232, 23, 75, 0.48)'
                      : tierCliff.cliffTone === 'amber'
                        ? 'rgba(253, 185, 39, 0.42)'
                        : 'rgba(56, 189, 248, 0.32)'
                  }`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span
                    className={`badge ${
                      tierCliff.cliffTone === 'red'
                        ? 'badge-red'
                        : tierCliff.cliffTone === 'amber'
                          ? 'badge-amber'
                          : tierCliff.cliffTone === 'sky'
                            ? 'badge-sky'
                            : 'badge-muted'
                    }`}
                  >
                    {tierCliff.activeTierLabel}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: tierCliff.cliffTone === 'red' ? '#fda4af' : 'var(--text-primary)' }}>
                    {tierCliff.cliffWarning}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {tierCliff.topAvailable.slice(0, 3).map((tp) => (
                    <span
                      key={tp.id}
                      className="badge badge-muted"
                      style={{ fontSize: 10.5, padding: '2px 7px' }}
                    >
                      #{tp.rank} {tp.name} ({tp.pos} · {tp.tierTag})
                    </span>
                  ))}
                </div>
              </div>

              {/* Phase 27 · 타 구단 온더클락 트레이드업 즉시 탐색 결과 */}
              {!isUserOnClock && tradeUpFinderPick === activeSlot.pickNumber && (
                <div
                  id="draft-tradeup-finder-strip"
                  style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.1)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#fdb927' }}>
                      <Sparkles size={14} />
                      #{activeSlot.pickNumber} ({activeSlot.ownerTeamId}) 트레이드업 즉시 합의 가능 패키지 ({tradeUpPackages.length}건)
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setTradeUpFinderPick(null)}
                    >
                      닫기
                    </button>
                  </div>
                  {tradeUpPackages.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 4px' }}>
                      보유 픽 조합만으로는 #{activeSlot.pickNumber} 픽의 가치 기준을 충족하기 어렵습니다. [직접 협상]에서 현역 로테이션 선수를 포함해 트레이드업을 시도해 보세요.
                    </div>
                  ) : (
                    <div className="trade-down-offer-grid">
                      {tradeUpPackages.map((pkg) => (
                        <div key={pkg.id} className="trade-down-offer-card" style={{ borderColor: 'rgba(253, 185, 39, 0.4)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span className="badge badge-amber font-mono">
                                → #{pkg.targetPickNumber} ({pkg.partnerTeamAbbr})
                              </span>
                              {pkg.hasProtectedOrSwap && (
                                <span className="badge badge-sky" style={{ fontSize: 10 }}>
                                  🛡️ 보호·스왑
                                </span>
                              )}
                            </div>
                            <span className="badge badge-green font-mono" style={{ fontSize: 10.5 }}>
                              GM 승인 {pkg.approvalPct}%
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>내 구단 송출 패키지:</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {pkg.userGiveLabels.map((lbl, idx) => (
                              <span key={idx} className="badge badge-red font-mono" style={{ fontSize: 10.5 }}>
                                - {lbl}
                              </span>
                            ))}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                            {pkg.partnerTeamAbbr} GM {pkg.partnerGmName} 승인 기준({pkg.thresholdPct}%) 충족 · CBA/Stepien 합법
                          </div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              style={{ flex: 1, justifyContent: 'center' }}
                              onClick={async () => {
                                const ok = await executeDraftNightTrade(pkg.proposal);
                                if (ok) setTradeUpFinderPick(null);
                              }}
                            >
                              즉시 트레이드업
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ flex: 1, justifyContent: 'center' }}
                              onClick={() =>
                                setTradeModalCfg({
                                  key: `up-pkg-${pkg.id}`,
                                  partnerTeamId: pkg.partnerTeamId,
                                  userGivePickNumbers: pkg.proposal.userGivePickNumbers,
                                  partnerGivePickNumbers: pkg.proposal.partnerGivePickNumbers,
                                  userFuturePicks: pkg.proposal.userGiveFuturePicks,
                                  partnerFuturePicks: pkg.proposal.partnerGiveFuturePicks,
                                  counterOfferContext: null,
                                })
                              }
                            >
                              모달 수정
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Incoming AI Trade-Down Offers when User is On The Clock */}
              {isUserOnClock && offseason.activeTradeOffers.length > 0 && (
                <div
                  id="draft-tradedown-warroom"
                  style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.1)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#38bdf8' }}>
                    <Mail size={14} />
                    실시간 AI 단장 픽 트레이드다운 제안 도착! ({offseason.activeTradeOffers.length}건 · 내 #{activeSlot.pickNumber} 픽 매수 오퍼)
                  </div>
                  <div className="trade-down-offer-grid">
                    {offseason.activeTradeOffers.map((off) => {
                      const propTeam = teamMap.get(off.proposingTeamId);
                      const offeredChips = [
                        `${off.targetPickOffered <= 30 ? '1R' : '2R'} #${off.targetPickOffered}`,
                        ...off.extraPickNumbers.map((n) => `${n <= 30 ? '1R' : '2R'} #${n}`),
                        ...off.extraFuturePicks.map((fp) => formatPickTransferLabel(fp)),
                      ];
                      const hasProtOrSwap = off.extraFuturePicks.some(
                        (fp) => Boolean(fp.isSwap) || (Boolean(fp.protection) && fp.protection !== 'unprotected')
                      );
                      const ratioPct = Math.round(off.valueRatio * 100);
                      return (
                        <div key={off.id} className="trade-down-offer-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span
                                className="team-monogram"
                                style={{
                                  width: 26,
                                  height: 22,
                                  fontSize: 10,
                                  background: propTeam?.colors.primary ?? '#334155',
                                }}
                              >
                                {off.proposingTeamAbbr}
                              </span>
                              <strong style={{ fontSize: 12.5 }}>{off.proposingGmName} GM</strong>
                              {hasProtOrSwap && (
                                <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                                  보호·스왑
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span className="badge badge-green font-mono">
                                가치 {ratioPct}%
                              </span>
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ padding: '2px 5px' }}
                                title="오퍼 거절"
                                onClick={() => dismissDraftTradeDownOffer(off.id)}
                              >
                                <X size={11} />
                              </button>
                            </div>
                          </div>
                          <div className="rating-bar-bg" style={{ height: 5 }}>
                            <div
                              className="rating-bar-fill"
                              style={{
                                width: `${Math.min(100, Math.round((ratioPct / 120) * 100))}%`,
                                background: ratioPct >= 108 ? '#4ade80' : '#38bdf8',
                              }}
                            />
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {offeredChips.map((chip, idx) => (
                              <span key={idx} className="badge badge-amber font-mono" style={{ fontSize: 10.5 }}>
                                + {chip}
                              </span>
                            ))}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                            {off.pitch}
                          </div>
                          <div style={{ display: 'flex', gap: 5, marginTop: 'auto', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              style={{ flex: 1, justifyContent: 'center' }}
                              onClick={() => acceptDraftTradeDownOffer(off.id)}
                            >
                              즉시 수락
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-sky"
                              style={{ flex: 1, justifyContent: 'center' }}
                              disabled={Boolean(off.countered)}
                              title="AI 단장에게 미래 1R 보호 조건 완화 또는 추가 픽을 역제안합니다"
                              onClick={() => counterDraftTradeDownOffer(off.id)}
                            >
                              {off.countered ? '역제안 완료' : '🛡️ 보호 조건 역제안'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => openTradeDownModal(activeSlot.pickNumber, off)}
                            >
                              수정
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            </>
          ) : offseason.stage === 'udfa_tw' ? (
            <div
              style={{
                padding: 13,
                borderRadius: 'var(--radius-md)',
                background: 'rgba(74, 222, 128, 0.1)',
                border: '1px solid rgba(74, 222, 128, 0.38)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13 }}>
                <UserPlus size={18} color="#4ade80" />
                <div>
                  <strong style={{ color: '#86efac' }}>
                    {offseason.draftYear} NBA 1·2라운드 드래프트(60픽) 완료 — 언드래프트(UDFA) 투웨이 신인 영입 단계
                  </strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    미지명 유망주 {offseason.availableProspects.length}명 중 원하는 선수를 투웨이 계약({formatMoney(cba.twoWaySalary)}, 캡 미산입 · 현재 구단 투웨이 {userTwoWayPlayers.length}/3)으로 영입할 수 있습니다.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge badge-green font-mono">
                  UDFA 영입 완료 {offseason.udfaSignedIds.length}명
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-sky"
                  onClick={() => setSubView('option_hub')}
                >
                  <CalendarClock size={13} />
                  6/29 옵션 · QO 마감 검토 →
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, color: '#4ade80', fontWeight: 600, fontSize: 13 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} />
                {offseason.draftYear} NBA 드래프트(60픽) 및 언드래프트 신인 영입이 완료되었습니다! 6/29 옵션 마감 후 7/1 FA 시장을 개막하세요.
              </span>
              <button
                type="button"
                className="btn btn-sm btn-sky"
                onClick={() => setSubView('option_hub')}
              >
                <CalendarClock size={13} />
                6/29 옵션 · QO 캡 시뮬레이터 열기 →
              </button>
            </div>
          )}

          {/* Phase 28 · 드래프트 당일 실시간 픽 트레이드 속보 티커 (AI-to-AI & 내 구단 포함) */}
          {offseason && (offseason.draftNightTrades?.length ?? 0) > 0 && (
            <div
              id="draft-ai-trades-ticker"
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'linear-gradient(135deg, rgba(253, 185, 39, 0.1), rgba(56, 189, 248, 0.08))',
                border: '1px solid rgba(253, 185, 39, 0.42)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#fdb927' }}>
                  <Flame size={14} color="#fdb927" />
                  드래프트 나이트 실시간 픽 트레이드 속보 ({offseason.draftNightTrades!.length}건)
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  AI 구단 간 실시간 트레이드업 · 미래 보호 1R / 스왑 권리 자동 등록
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                  gap: 8,
                }}
              >
                {offseason.draftNightTrades!.slice(0, 6).map((tr) => (
                  <div
                    key={tr.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 6,
                      background: 'rgba(10, 14, 26, 0.72)',
                      border: `1px solid ${tr.isAiOnly ? 'rgba(56, 189, 248, 0.35)' : 'rgba(232, 23, 75, 0.48)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span className={`badge ${tr.isAiOnly ? 'badge-sky' : 'badge-red'} font-mono`} style={{ fontSize: 10 }}>
                        {tr.isAiOnly ? '⚡ AI 당일 트레이드' : '🔥 내 구단 트레이드'}
                      </span>
                      <span className="badge badge-amber font-mono" style={{ fontSize: 10 }}>
                        #{tr.pickNumber} 픽 이동
                      </span>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#ffffff' }}>{tr.headline}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>{tr.details}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 60-Pick Interactive Draft Order Ticker Strip */}
          {offseason && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${stripRound === 1 ? 'btn-primary' : ''}`}
                    onClick={() => setStripRound(1)}
                  >
                    1라운드 (#1~#30)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${stripRound === 2 ? 'btn-primary' : ''}`}
                    onClick={() => setStripRound(2)}
                  >
                    2라운드 (#31~#60)
                  </button>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {offseason.stage === 'draft'
                    ? '다가오는 타 구단 픽 클릭 → 즉시 트레이드 업 협상 · 내 픽 클릭 → 트레이드 다운 협상'
                    : '전체 60픽 지명 순번 및 실제 보호·스왑 반영 내역'}
                </span>
              </div>

              <div className="draft-order-strip">
                {stripSlots.map((sl) => {
                  const isDone = sl.pickNumber <= offseason.currentPickIdx;
                  const isCurrent = offseason.stage === 'draft' && sl.pickNumber === offseason.currentPickIdx + 1;
                  const isMine = sl.ownerTeamId === userTeamId;
                  const canTrade = offseason.stage === 'draft' && !isDone;
                  const ownerTeam = teamMap.get(sl.ownerTeamId);
                  const sel = offseason.selections.find((x) => x.pickNumber === sl.pickNumber);

                  return (
                    <button
                      key={sl.pickNumber}
                      type="button"
                      disabled={!canTrade}
                      className={`draft-pick-chip ${isDone ? 'done' : ''} ${isCurrent ? 'on-clock' : ''} ${isMine ? 'user-owned' : ''} ${canTrade ? 'clickable' : ''}`}
                      onClick={() => {
                        if (!canTrade) return;
                        if (isMine) openTradeDownModal(sl.pickNumber);
                        else openTradeUpForSlot(sl.pickNumber, sl.ownerTeamId);
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <span className="font-mono" style={{ fontSize: 11, fontWeight: 800, color: isCurrent ? '#fb7185' : isMine ? '#fdb927' : 'var(--text-secondary)' }}>
                          #{sl.pickNumber}
                        </span>
                        <span
                          className="team-monogram"
                          style={{
                            width: 26,
                            height: 18,
                            fontSize: 9.5,
                            background: ownerTeam?.colors.primary ?? '#334155',
                          }}
                        >
                          {sl.ownerTeamId}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 115 }}>
                        {sel ? sel.prospect.name : isCurrent ? 'ON CLOCK' : isMine ? '내 보유 픽' : `가치 ${getDraftSlotTradeValue(sl.pickNumber)}`}
                      </div>
                      <div style={{ fontSize: 9.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 115 }}>
                        {sl.viaNote ?? (sl.originalTeamId !== sl.ownerTeamId ? `from ${sl.originalTeamId}` : '자체 픽')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Club Scouting Staff & Pre-Draft Calendar Bar */}
      <div className="scout-staff-grid">
        {activeScouting.staff.map((scout) => {
          const isBusy = Boolean(scout.assignedProspectId);
          const daysLeft = scout.completeDate ? daysUntilIso(currentDate, scout.completeDate) : 0;
          return (
            <div key={scout.id} className={`scout-card ${isBusy ? 'active-trip' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {scout.region === 'domestic' ? (
                    <Binoculars size={14} color="#38bdf8" />
                  ) : (
                    <Globe size={14} color="#fdb927" />
                  )}
                  <strong style={{ fontSize: 13 }}>{scout.name}</strong>
                </div>
                <span className={`badge ${scout.region === 'domestic' ? 'badge-sky' : 'badge-amber'}`}>
                  {formatRegionLabel(scout.region)}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{scout.specialty}</div>

              {isBusy ? (
                <div
                  style={{
                    marginTop: 'auto',
                    padding: '7px 9px',
                    borderRadius: 6,
                    background: 'rgba(15, 23, 42, 0.72)',
                    border: '1px solid rgba(56, 189, 248, 0.28)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: '#38bdf8',
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                      onClick={() => scout.assignedProspectId && setSelectedProspectId(scout.assignedProspectId)}
                    >
                      {scout.assignedProspectName ?? scout.assignedProspectId} 관찰 중
                    </button>
                    <span className="badge badge-green font-mono">D-{daysLeft}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                    <span>완료 예정: {scout.completeDate}</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => cancelScout(scout.id)}
                    >
                      복귀
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    marginTop: 'auto',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 11.5,
                  }}
                >
                  <span className="badge badge-green">파견 대기 중</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {scout.region === 'domestic' ? '국내 8일 · 해외 13일' : '해외 8일 · 국내 13일'}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        {/* Combine & Private Workout Status Card */}
        <div className="scout-card combine-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
              <Ruler size={14} color="#fdb927" />
              컴바인 & 워크아웃
            </span>
            <span className={`badge ${activeScouting.combineCompleted ? 'badge-green' : 'badge-amber'}`}>
              {activeScouting.combineCompleted ? '컴바인 공개' : activeScouting.combineDate}
            </span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            {activeScouting.combineCompleted
              ? '시카고 컴바인 공식 윙스팬·수직점프·민첩성 측정치가 전체 해금되었습니다.'
              : `5월 시카고 컴바인(${activeScouting.combineDate}) 종료 시 전 유망주 공식 측정치가 공개됩니다.`}
          </div>
          <div
            style={{
              marginTop: 'auto',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 11.5,
              paddingTop: 6,
              borderTop: '1px solid rgba(253, 185, 39, 0.2)',
            }}
          >
            <span>
              워크아웃:{' '}
              <strong className="font-mono" style={{ color: workoutsRemaining > 0 ? '#fdb927' : '#fb7185' }}>
                {workoutsRemaining}/{activeScouting.workoutsMax}
              </strong>{' '}
              <span style={{ color: 'var(--text-muted)' }}>({workoutWindowOpen ? '초청 가능' : '4/12 개방'})</span>
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              관찰 <strong className="font-mono">{scoutedTotalCount}</strong> · ★{' '}
              <strong className="font-mono">{activeScouting.bigBoardIds.length}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Phase 30: Chicago Combine Risers / Fallers & Medical Red Flag Summary Panel */}
      {activeScouting.combineCompleted && (() => {
        const movers = activeScouting.combineMoversSummary;
        const riserIds = movers?.riserIds ?? [];
        const fallerIds = movers?.fallerIds ?? [];
        const redFlagIds = movers?.redFlagIds ?? [];
        if (riserIds.length === 0 && fallerIds.length === 0 && redFlagIds.length === 0) return null;

        return (
          <div
            id="combine-movers-medical-panel"
            className="panel"
            style={{ borderColor: 'rgba(253, 185, 39, 0.38)' }}
          >
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h3 className="panel-title" style={{ fontSize: 13.5 }}>
                <Ruler size={15} color="#fdb927" />
                시카고 컴바인 빅보드 변동 (Risers · Fallers) &amp; 메디컬 레드플래그 리포트
              </h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className="badge badge-green font-mono">급등주 {riserIds.length}명</span>
                <span className="badge badge-red font-mono">급락주 {fallerIds.length}명</span>
                <span className="badge badge-amber font-mono">🏥 메디컬 경고 {redFlagIds.length}명</span>
              </div>
            </div>
            <div
              className="panel-body"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                gap: 12,
              }}
            >
              {/* Risers */}
              <div style={{ background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.28)', borderRadius: 8, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#4ade80', marginBottom: 6 }}>
                  📈 컴바인 빅보드 급등주 (Risers)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {riserIds.slice(0, 5).map((pid) => {
                    const pr = prospectMap.get(pid);
                    const mv = activeScouting.reports[pid]?.combineMovement;
                    if (!pr || !mv) return null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setSelectedProspectId(pid)}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 8px',
                          borderRadius: 6,
                          background: selectedProspect?.id === pid ? 'rgba(74, 222, 128, 0.2)' : 'rgba(15, 23, 42, 0.65)',
                          border: '1px solid rgba(74, 222, 128, 0.25)',
                          color: '#f8fafc',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: 11.5,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>
                          {pr.name} <span style={{ color: 'var(--text-muted)' }}>({pr.pos})</span>
                        </span>
                        <span className="badge badge-green font-mono" style={{ fontSize: 10 }}>
                          #{mv.preCombineRank}→#{mv.postCombineRank} (▲+{mv.rankDelta})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fallers */}
              <div style={{ background: 'rgba(232, 23, 75, 0.08)', border: '1px solid rgba(232, 23, 75, 0.28)', borderRadius: 8, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fb7185', marginBottom: 6 }}>
                  📉 컴바인 빅보드 급락주 (Fallers)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {fallerIds.slice(0, 5).map((pid) => {
                    const pr = prospectMap.get(pid);
                    const mv = activeScouting.reports[pid]?.combineMovement;
                    if (!pr || !mv) return null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setSelectedProspectId(pid)}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 8px',
                          borderRadius: 6,
                          background: selectedProspect?.id === pid ? 'rgba(232, 23, 75, 0.22)' : 'rgba(15, 23, 42, 0.65)',
                          border: '1px solid rgba(232, 23, 75, 0.28)',
                          color: '#f8fafc',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: 11.5,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>
                          {pr.name} <span style={{ color: 'var(--text-muted)' }}>({pr.pos})</span>
                        </span>
                        <span className="badge badge-red font-mono" style={{ fontSize: 10 }}>
                          #{mv.preCombineRank}→#{mv.postCombineRank} (▼{mv.rankDelta})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Medical Red Flags */}
              <div style={{ background: 'rgba(253, 185, 39, 0.08)', border: '1px solid rgba(253, 185, 39, 0.32)', borderRadius: 8, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a', marginBottom: 6 }}>
                  🏥 메디컬 레드플래그 경고 (Medical Red Flags)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {redFlagIds.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>중대 메디컬 레드플래그가 발견되지 않았습니다.</div>
                  ) : (
                    redFlagIds.slice(0, 5).map((pid) => {
                      const pr = prospectMap.get(pid);
                      const med = activeScouting.reports[pid]?.medicalReport;
                      if (!pr || !med) return null;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => setSelectedProspectId(pid)}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 6,
                            padding: '5px 8px',
                            borderRadius: 6,
                            background: selectedProspect?.id === pid ? 'rgba(253, 185, 39, 0.2)' : 'rgba(15, 23, 42, 0.65)',
                            border: '1px solid rgba(232, 23, 75, 0.35)',
                            color: '#f8fafc',
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontSize: 11.5,
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>
                            {pr.name} <span style={{ color: 'var(--text-muted)' }}>#{pr.rank}</span>
                          </span>
                          <span className="badge badge-red" style={{ fontSize: 10 }}>
                            {med.bodyPart} · 위험 {med.durabilityRiskPct}%
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Main Unified Scouting Board (Left) + Detailed Prospect Dossier (Right) */}
      <div className="scouting-workspace">
        {/* LEFT PANEL: Unified Board */}
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div className="trade-subtab-group">
              <button
                id="btn-board-consensus"
                type="button"
                className={`trade-subtab-btn ${effectiveBoardMode === 'consensus' ? 'active' : ''}`}
                onClick={() => setBoardMode('consensus')}
              >
                {isUdfaStage ? '언드래프트 유망주 풀 (UDFA)' : '컨센서스 모의 드래프트'} (
                {(offseason ? offseason.availableProspects : upcomingDraftClass).length})
              </button>
              <button
                id="btn-board-bigboard"
                type="button"
                className={`trade-subtab-btn ${effectiveBoardMode === 'bigboard' ? 'active' : ''}`}
                onClick={() => setBoardMode('bigboard')}
              >
                <Star size={13} color="#fdb927" fill={effectiveBoardMode === 'bigboard' ? '#fdb927' : 'none'} />
                내 구단 빅보드 ({activeScouting.bigBoardIds.length})
              </button>
              {offseason && (
                <button
                  id="btn-board-results"
                  type="button"
                  className={`trade-subtab-btn ${effectiveBoardMode === 'results' ? 'active' : ''}`}
                  onClick={() => setBoardMode('results')}
                >
                  지명 결과 ({offseason.selections.length}/60)
                </button>
              )}
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              행 클릭 시 우측 정밀 리포트 표시
            </span>
          </div>

          {effectiveBoardMode === 'results' && offseason ? (
            <>
              <div className="scouting-filter-bar">
                <button
                  type="button"
                  className={`btn btn-sm ${resultsRoundFilter === 'all' ? 'btn-primary' : ''}`}
                  onClick={() => setResultsRoundFilter('all')}
                >
                  전체 ({offseason.selections.length}/60)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${resultsRoundFilter === '1' ? 'btn-primary' : ''}`}
                  onClick={() => setResultsRoundFilter('1')}
                >
                  1라운드 ({offseason.selections.filter((s) => s.round === 1).length}/30)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${resultsRoundFilter === '2' ? 'btn-primary' : ''}`}
                  onClick={() => setResultsRoundFilter('2')}
                >
                  2라운드 ({offseason.selections.filter((s) => s.round === 2).length}/30)
                </button>
              </div>
              <div className="table-wrap" style={{ maxHeight: 590, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>픽</th>
                      <th>지명 구단</th>
                      <th>지명 선수 (클릭 시 프로필)</th>
                      <th>계약</th>
                      <th>연봉</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSelections.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                          아직 지명 내역이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      filteredSelections.map((sel) => {
                        const t = teamMap.get(sel.teamId);
                        const cBadge = contractBadgeInfo(sel.contractType);
                        return (
                          <tr key={sel.pickNumber} className={sel.teamId === userTeamId ? 'row-selected' : ''}>
                            <td className="font-mono" style={{ fontWeight: 700 }}>
                              {sel.round}R #{sel.pickNumber}
                            </td>
                            <td>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <span
                                  className="team-monogram"
                                  style={{ width: 26, height: 22, fontSize: 10, background: t?.colors.primary ?? '#334155' }}
                                >
                                  {sel.teamId}
                                </span>
                                <span style={{ fontSize: 12 }}>
                                  {t?.abbr ?? sel.teamId}
                                  {sel.originalTeamId !== sel.teamId && (
                                    <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 4 }}>
                                      (via {sel.originalTeamId})
                                    </span>
                                  )}
                                </span>
                              </div>
                            </td>
                            <td>
                              <button
                                type="button"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  color: '#38bdf8',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                                onClick={() => handleOpenDraftedRookieProfile(sel.teamId, sel.pickNumber, offseason.draftYear)}
                              >
                                {sel.prospect.name}
                              </button>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {sel.prospect.pos} · {sel.prospect.origin}
                              </div>
                            </td>
                            <td>
                              <span className={`badge ${cBadge.className}`} style={{ fontSize: 10 }}>
                                {cBadge.label}
                              </span>
                            </td>
                            <td className="font-mono" style={{ fontSize: 12 }}>
                              {formatMoney(sel.salary)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              {/* Filters */}
              <div className="scouting-filter-bar">
                <div style={{ position: 'relative', flex: 1, minWidth: 160, display: 'flex', alignItems: 'center' }}>
                  <Search size={13} color="#64748b" style={{ position: 'absolute', left: 9, pointerEvents: 'none' }} />
                  <input
                    id="input-scout-search"
                    className="scouting-search-input"
                    style={{ paddingLeft: 28, width: '100%' }}
                    type="text"
                    placeholder="유망주 이름·대학·해외리그 검색..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <select
                  aria-label="포지션 필터"
                  className="scouting-select"
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value)}
                >
                  <option value="ALL">전체 포지션</option>
                  <option value="PG">PG</option>
                  <option value="SG">SG</option>
                  <option value="SF">SF</option>
                  <option value="PF">PF</option>
                  <option value="C">C</option>
                </select>
                <select
                  aria-label="지역 필터"
                  className="scouting-select"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value as 'ALL' | ScoutRegion)}
                >
                  <option value="ALL">전체 지역</option>
                  <option value="domestic">국내·대학</option>
                  <option value="international">해외·유럽</option>
                </select>
                <select
                  aria-label="관찰 상태 필터"
                  className="scouting-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                >
                  <option value="all">전체 상태</option>
                  <option value="media">매체 추정 (미관찰)</option>
                  <option value="tracking">현장 관찰 중</option>
                  <option value="scouted">스카우팅 완료</option>
                  <option value="workout">워크아웃 완료</option>
                </select>
              </div>

              <div className="table-wrap" style={{ maxHeight: 590, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: effectiveBoardMode === 'bigboard' ? 76 : 44 }}>
                        {effectiveBoardMode === 'bigboard' ? '순번' : '#'}
                      </th>
                      <th style={{ width: 32, textAlign: 'center' }}>★</th>
                      <th>유망주 / 출신</th>
                      <th>POS</th>
                      <th>AGE</th>
                      <th>신뢰도</th>
                      <th>스카우팅 추정 평가</th>
                      {(isUserOnClock || isUdfaStage) && <th>{isUdfaStage ? '투웨이' : '지명'}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProspects.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isUserOnClock || isUdfaStage ? 8 : 7}
                          style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}
                        >
                          {effectiveBoardMode === 'bigboard'
                            ? '내 구단 빅보드에 등록된 유망주가 없습니다. 좌측 ★ 아이콘을 눌러 타깃 유망주를 추가하세요!'
                            : '조건에 맞는 유망주가 없습니다.'}
                        </td>
                      </tr>
                    ) : (
                      filteredProspects.map((pr, idx) => {
                        const rep = activeScouting.reports[pr.id];
                        const tracking = trackingScoutByProspect.get(pr.id) ?? null;
                        const badge = getConfidenceBadge(rep, tracking?.name ?? null);
                        const isStarred = activeScouting.bigBoardIds.includes(pr.id);
                        const isSelected = selectedProspect?.id === pr.id;
                        const draftedInfo = draftedSelectionMap.get(pr.id) ?? null;
                        const isUdfaSigned = udfaSignedSet.has(pr.id);
                        const bigBoardIdx = activeScouting.bigBoardIds.indexOf(pr.id);
                        const hasDetailed = rep?.stage === 'scouted' || rep?.stage === 'workout';
                        const fogStage = rep?.stage ?? (tracking ? 'tracking' : 'media');
                        const fog =
                          rep?.fogOfWar ??
                          computeProspectFogOfWar(pr, fogStage, activeScouting.combineCompleted);
                        const mv = rep?.combineMovement;
                        const med = rep?.medicalReport;

                        return (
                          <tr
                            key={pr.id}
                            className={isSelected ? 'row-selected' : ''}
                            style={{ cursor: 'pointer' }}
                            onClick={() => setSelectedProspectId(pr.id)}
                          >
                            <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                              {effectiveBoardMode === 'bigboard' ? (
                                <div className="bigboard-order-btns" onClick={(e) => e.stopPropagation()}>
                                  <span style={{ minWidth: 20, fontWeight: 700, color: '#fdb927' }}>#{idx + 1}</span>
                                  <button
                                    type="button"
                                    className="bigboard-move-btn"
                                    title="순위 올리기"
                                    disabled={bigBoardIdx <= 0}
                                    onClick={() => moveBigBoardProspect(pr.id, 'up')}
                                  >
                                    <ArrowUp size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    className="bigboard-move-btn"
                                    title="순위 내리기"
                                    disabled={bigBoardIdx < 0 || bigBoardIdx >= activeScouting.bigBoardIds.length - 1}
                                    onClick={() => moveBigBoardProspect(pr.id, 'down')}
                                  >
                                    <ArrowDown size={10} />
                                  </button>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                                  <span>#{pr.rank}</span>
                                  {mv && mv.rankDelta !== 0 && (
                                    <span
                                      style={{
                                        fontSize: 9.5,
                                        fontWeight: 700,
                                        color: mv.rankDelta > 0 ? '#4ade80' : '#fb7185',
                                      }}
                                    >
                                      {mv.rankDelta > 0 ? `▲+${mv.rankDelta}` : `▼${mv.rankDelta}`}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                aria-label={`${pr.name} 빅보드 토글`}
                                className={`star-icon-btn ${isStarred ? 'starred' : ''}`}
                                onClick={() => toggleBigBoardProspect(pr.id)}
                              >
                                <Star size={14} fill={isStarred ? '#fdb927' : 'none'} />
                              </button>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <strong>{pr.name}</strong>
                                <span
                                  style={{
                                    fontSize: 10,
                                    padding: '1px 5px',
                                    borderRadius: 4,
                                    background:
                                      (rep?.region ?? 'domestic') === 'international'
                                        ? 'rgba(253, 185, 39, 0.14)'
                                        : 'rgba(56, 189, 248, 0.12)',
                                    color: (rep?.region ?? 'domestic') === 'international' ? '#fdb927' : '#38bdf8',
                                  }}
                                >
                                  {(rep?.region ?? 'domestic') === 'international' ? '해외' : '국내'}
                                </span>
                                {med?.revealed && med.severity === 'red_flag' && (
                                  <span className="badge badge-red" style={{ fontSize: 9.5 }}>
                                    🏥 레드플래그
                                  </span>
                                )}
                                {draftedInfo && (
                                  <span className="badge badge-red" style={{ fontSize: 9.5 }}>
                                    {draftedInfo.round}R #{draftedInfo.pickNumber} {draftedInfo.teamId} 지명
                                  </span>
                                )}
                                {isUdfaSigned && (
                                  <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                                    UDFA 영입 완료
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {pr.origin} · {pr.measurements}
                              </div>
                            </td>
                            <td>
                              <span className="badge badge-muted">{pr.pos}</span>
                            </td>
                            <td className="font-mono">{pr.age}</td>
                            <td>
                              <span className={`badge ${badge.className}`} style={{ fontSize: 10.5 }}>
                                {badge.label}
                              </span>
                            </td>
                            <td style={{ fontSize: 12 }}>
                              {hasDetailed ? (
                                <div>
                                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                                    {rep.riskTone === 'steal' && <Flame size={12} color="#4ade80" />}
                                    {rep.riskTone === 'bust' && <AlertTriangle size={12} color="#fb7185" />}
                                    {rep.trueRoleProjection}
                                  </div>
                                  <div style={{ fontSize: 11, color: rep.stage === 'workout' ? '#fdb927' : '#38bdf8' }}>
                                    추정 OVR {fog.ovrMin}~{fog.ovrMax} (신뢰 {fog.confidencePct}%) · {rep.ceilingEstimate}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div style={{ color: 'var(--text-secondary)' }}>
                                    {rep?.mediaTier ?? '매체 평가 대기'} ·{' '}
                                    <span className="font-mono" style={{ color: '#94a3b8' }}>
                                      OVR {fog.ovrMin}~{fog.ovrMax}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                    {pr.archetype} · 신뢰도 {fog.confidencePct}% (±{fog.uncertaintyBand})
                                  </div>
                                </div>
                              )}
                            </td>
                            {(isUserOnClock || isUdfaStage) && (
                              <td onClick={(e) => e.stopPropagation()}>
                                {draftedInfo || isUdfaSigned ? (
                                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>완료</span>
                                ) : isUserOnClock ? (
                                  <button
                                    id={`btn-draft-${pr.id}`}
                                    className="btn btn-sm btn-primary"
                                    onClick={() => handleRequestDraftProspect(pr)}
                                  >
                                    지명
                                  </button>
                                ) : (
                                  <button
                                    id={`btn-udfa-${pr.id}`}
                                    className="btn btn-sm"
                                    style={{ borderColor: 'rgba(74, 222, 128, 0.45)', color: '#86efac' }}
                                    onClick={() => handleRequestUdfaTwoWay(pr)}
                                  >
                                    투웨이 영입
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* RIGHT PANEL: Detailed Prospect Scouting Dossier */}
        {selectedProspect && (
          <div className="panel" style={{ position: 'sticky', top: 96 }}>
            <div className="panel-header" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <h3 className="panel-title" style={{ fontSize: 19 }}>
                      {selectedProspect.name}
                    </h3>
                    <span className="badge badge-muted">{selectedProspect.pos}</span>
                    <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {selectedProspect.age}세
                    </span>
                    <span
                      className={`badge ${
                        (selectedReport?.region ?? 'domestic') === 'international' ? 'badge-amber' : 'badge-sky'
                      }`}
                    >
                      {formatRegionLabel(selectedReport?.region ?? 'domestic')}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    {selectedProspect.origin} · 모의 드래프트 #{selectedProspect.rank} · {selectedProspect.measurements}
                  </div>
                </div>

                <button
                  id="btn-dossier-star"
                  type="button"
                  className={`btn btn-sm ${selectedIsStarred ? 'btn-primary' : ''}`}
                  onClick={() => toggleBigBoardProspect(selectedProspect.id)}
                >
                  <Star size={13} fill={selectedIsStarred ? '#fff' : 'none'} />
                  {selectedIsStarred ? '빅보드 등록됨' : '빅보드 추가'}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {(() => {
                  const b = getConfidenceBadge(selectedReport, selectedTracking?.name ?? null);
                  return <span className={`badge ${b.className}`}>{b.label}</span>;
                })()}
                {selectedReport?.combineMovement && selectedReport.combineMovement.rankDelta !== 0 && (
                  <span
                    className={`badge ${selectedReport.combineMovement.rankDelta > 0 ? 'badge-green' : 'badge-red'} font-mono`}
                    title={selectedReport.combineMovement.reason}
                  >
                    컴바인 #{selectedReport.combineMovement.preCombineRank}→#{selectedReport.combineMovement.postCombineRank} (
                    {selectedReport.combineMovement.rankDelta > 0
                      ? `▲+${selectedReport.combineMovement.rankDelta} 급등`
                      : `▼${selectedReport.combineMovement.rankDelta} 급락`}
                    )
                  </span>
                )}
                <span className="badge badge-muted" title="템플릿 등급(SS/AS/RP)과 실제 성장 상한은 별개입니다">
                  예상 스타일: {selectedProspect.archetype} · 성공 보장 아님
                </span>
                {selectedDrafted && (
                  <span className="badge badge-red">
                    {selectedDrafted.round}R #{selectedDrafted.pickNumber} {selectedDrafted.teamId} 지명 완료
                  </span>
                )}
              </div>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Phase 30: Fog of War Confidence & Estimated OVR Range Card (Never exposes exact raw OVR/POT) */}
              {(() => {
                const fogStage = selectedReport?.stage ?? (selectedTracking ? 'tracking' : 'media');
                const fog =
                  selectedReport?.fogOfWar ??
                  computeProspectFogOfWar(selectedProspect, fogStage, activeScouting.combineCompleted);
                const med =
                  selectedReport?.medicalReport ??
                  evaluateProspectMedicalProfile(
                    selectedProspect,
                    activeScouting.combineCompleted || selectedReport?.workoutStatus === 'completed'
                  );
                const mv = selectedReport?.combineMovement;

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div
                      id="dossier-fog-of-war-card"
                      style={{
                        background: 'rgba(15, 23, 42, 0.82)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        borderRadius: 'var(--radius-sm)',
                        padding: 11,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Binoculars size={13} />
                          Fog of War 스카우팅 신뢰도 · 추정 오차 범위
                        </span>
                        <span className="badge badge-sky font-mono" style={{ fontSize: 10.5 }}>
                          신뢰도 {fog.confidencePct}% · 오차 ±{fog.uncertaintyBand}
                        </span>
                      </div>
                      <div className="rating-bar-bg" style={{ height: 6 }}>
                        <div
                          className="rating-bar-fill"
                          style={{
                            width: `${fog.confidencePct}%`,
                            background: fog.confidencePct >= 85 ? '#4ade80' : fog.confidencePct >= 60 ? '#38bdf8' : '#fdb927',
                          }}
                        />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-secondary)', flexWrap: 'wrap', gap: 6 }}>
                        <span>
                          추정 현재 OVR 범위:{' '}
                          <strong className="font-mono" style={{ color: '#f8fafc' }}>
                            {fog.ovrMin} ~ {fog.ovrMax}
                          </strong>
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          실제 OVR·POT 단일 수치는 드래프트 지명 전 비공개
                        </span>
                      </div>
                      {mv && mv.rankDelta !== 0 && (
                        <div
                          style={{
                            fontSize: 11.5,
                            color: mv.rankDelta > 0 ? '#86efac' : '#fda4af',
                            paddingTop: 4,
                            borderTop: '1px solid var(--border-subtle)',
                          }}
                        >
                          {mv.rankDelta > 0 ? '📈' : '📉'} <strong>컴바인 빅보드 변동:</strong> {mv.reason}
                        </div>
                      )}
                    </div>

                    {/* Phase 30: Medical Red Flag & Durability Report Card */}
                    <div
                      id="dossier-medical-card"
                      style={{
                        background:
                          !med.revealed
                            ? 'var(--bg-elevated)'
                            : med.severity === 'red_flag'
                              ? 'rgba(232, 23, 75, 0.13)'
                              : med.severity === 'minor'
                                ? 'rgba(253, 185, 39, 0.1)'
                                : 'rgba(34, 197, 94, 0.08)',
                        border: `1px solid ${
                          !med.revealed
                            ? 'var(--border-subtle)'
                            : med.severity === 'red_flag'
                              ? 'rgba(232, 23, 75, 0.5)'
                              : med.severity === 'minor'
                                ? 'rgba(253, 185, 39, 0.4)'
                                : 'rgba(74, 222, 128, 0.35)'
                        }`,
                        borderRadius: 'var(--radius-sm)',
                        padding: 11,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc' }}>
                          🏥 메디컬 검진 &amp; 내구성 리포트
                        </span>
                        {!med.revealed ? (
                          <span className="badge badge-muted" style={{ fontSize: 10 }}>
                            🔒 미공개
                          </span>
                        ) : (
                          <span
                            className={`badge ${
                              med.severity === 'red_flag'
                                ? 'badge-red'
                                : med.severity === 'minor'
                                  ? 'badge-amber'
                                  : 'badge-green'
                            }`}
                            style={{ fontSize: 10.5 }}
                          >
                            {med.severity === 'red_flag'
                              ? `레드플래그 · 위험 ${med.durabilityRiskPct}%`
                              : med.severity === 'minor'
                                ? `경미 주의 · 위험 ${med.durabilityRiskPct}%`
                                : `정상 통과 · 위험 ${med.durabilityRiskPct}%`}
                          </span>
                        )}
                      </div>
                      {med.revealed ? (
                        <div style={{ fontSize: 11.5, color: med.severity === 'red_flag' ? '#fda4af' : 'var(--text-secondary)', lineHeight: 1.45 }}>
                          <strong>{med.label}</strong> ({med.bodyPart}) — {med.detail}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Lock size={12} />
                          5월 시카고 컴바인 공식 검진 또는 구단 비공개 워크아웃 초청 시 메디컬 레드플래그 여부가 공개됩니다.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Section A: Scouting Report (NO raw OVR/POT numbers) */}
              {selectedReport?.stage === 'scouted' || selectedReport?.stage === 'workout' ? (
                <>
                  {selectedReport.riskNote && (
                    <div
                      style={{
                        padding: '9px 11px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: 12,
                        fontWeight: 600,
                        background:
                          selectedReport.riskTone === 'steal'
                            ? 'rgba(74, 222, 128, 0.12)'
                            : selectedReport.riskTone === 'bust'
                              ? 'rgba(232, 23, 75, 0.13)'
                              : 'rgba(148, 163, 184, 0.1)',
                        border: `1px solid ${
                          selectedReport.riskTone === 'steal'
                            ? 'rgba(74, 222, 128, 0.4)'
                            : selectedReport.riskTone === 'bust'
                              ? 'rgba(232, 23, 75, 0.4)'
                              : 'var(--border-subtle)'
                        }`,
                        color:
                          selectedReport.riskTone === 'steal'
                            ? '#86efac'
                            : selectedReport.riskTone === 'bust'
                              ? '#fda4af'
                              : 'var(--text-secondary)',
                      }}
                    >
                      {selectedReport.riskNote}
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                    <div className="combine-metric-item">
                      <div className="combine-metric-label">예상 NBA 역할</div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {selectedReport.trueRoleProjection}
                      </div>
                    </div>
                    <div className="combine-metric-item">
                      <div className="combine-metric-label">현재 준비도</div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#38bdf8' }}>
                        {selectedReport.currentReadiness}
                      </div>
                    </div>
                    <div className="combine-metric-item">
                      <div className="combine-metric-label">
                        실링 추정 ({selectedReport.stage === 'workout' ? '워크아웃 정교화' : '초기 추정 범위'})
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fdb927' }}>
                        {selectedReport.ceilingEstimate}
                      </div>
                    </div>
                    <div className="combine-metric-item">
                      <div className="combine-metric-label">플로어 추정 (최소 기대치)</div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                        {selectedReport.floorEstimate}
                      </div>
                    </div>
                  </div>

                  {selectedReport.grades && (
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 7 }}>
                        6개 영역 스카우트 등급 (S · A · B · C · D)
                      </div>
                      <div className="skill-grades-grid">
                        {SKILL_GRADE_LABELS.map((item) => {
                          const grade: SkillGrade = selectedReport.grades![item.key];
                          return (
                            <div key={item.key} className="skill-grade-box">
                              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>{item.code}</span>
                              <span className={`skill-grade-pill skill-grade-${grade}`}>{grade}</span>
                              <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{item.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div
                      style={{
                        background: 'rgba(74, 222, 128, 0.06)',
                        border: '1px solid rgba(74, 222, 128, 0.22)',
                        borderRadius: 'var(--radius-sm)',
                        padding: 10,
                      }}
                    >
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#4ade80', marginBottom: 6 }}>
                        핵심 강점 (+)
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 15, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                        {(selectedReport.strengths ?? []).map((st, i) => (
                          <li key={i}>{st}</li>
                        ))}
                      </ul>
                    </div>
                    <div
                      style={{
                        background: 'rgba(232, 23, 75, 0.06)',
                        border: '1px solid rgba(232, 23, 75, 0.22)',
                        borderRadius: 'var(--radius-sm)',
                        padding: 10,
                      }}
                    >
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fb7185', marginBottom: 6 }}>
                        보완 과제 (-)
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 15, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                        {(selectedReport.weaknesses ?? []).map((wk, i) => (
                          <li key={i}>{wk}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {selectedReport.scoutName && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      보고 담당: {selectedReport.scoutName} ({selectedReport.scoutedDate}) · 최종 실링은 NBA 데뷔 후 1~3년차 성장에 따라 구체화됩니다.
                    </div>
                  )}
                </>
              ) : (
                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                      대중 매체 모의 드래프트 추정 (신뢰도 낮음)
                    </span>
                    <span className="badge badge-muted">{selectedReport?.mediaTier}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {selectedReport?.mediaBlurb}
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 7,
                      padding: '8px 10px',
                      borderRadius: 6,
                      background: 'rgba(56, 189, 248, 0.08)',
                      border: '1px dashed rgba(56, 189, 248, 0.35)',
                      fontSize: 11.5,
                      color: '#bae6fd',
                    }}
                  >
                    <Lock size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      아직 구단 스카우트가 직접 관찰하지 않았습니다. 아래에서 스카우트를 파견해야 6개 영역 등급(S~D), 실제 실링/플로어 범위, 숨은 스틸·버스트 리스크가 해금됩니다.
                    </span>
                  </div>
                </div>
              )}

              {/* Section B: Chicago Combine Measurables */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                    <Ruler size={14} color="#fdb927" />
                    시카고 드래프트 컴바인 측정치
                  </span>
                  <span className={`badge ${selectedCombine ? 'badge-green' : 'badge-muted'}`}>
                    {selectedCombine
                      ? activeScouting.combineCompleted
                        ? '공식 측정 완료'
                        : '워크아웃 조기 측정'
                      : `${activeScouting.combineDate} 공개`}
                  </span>
                </div>

                {selectedCombine ? (
                  <>
                    <div className="combine-metrics-grid">
                      <div className="combine-metric-item">
                        <div className="combine-metric-label">맨발 신장</div>
                        <div className="combine-metric-val">{selectedCombine.barefootHeight}</div>
                      </div>
                      <div className="combine-metric-item">
                        <div className="combine-metric-label">윙스팬</div>
                        <div className="combine-metric-val" style={{ color: '#fdb927' }}>
                          {selectedCombine.wingspan}
                        </div>
                      </div>
                      <div className="combine-metric-item">
                        <div className="combine-metric-label">스탠딩 리치</div>
                        <div className="combine-metric-val">{selectedCombine.standingReach}</div>
                      </div>
                      <div className="combine-metric-item">
                        <div className="combine-metric-label">최대 수직점프</div>
                        <div className="combine-metric-val" style={{ color: '#38bdf8' }}>
                          {selectedCombine.maxVertical}
                        </div>
                      </div>
                      <div className="combine-metric-item">
                        <div className="combine-metric-label">레인 민첩성</div>
                        <div className="combine-metric-val">{selectedCombine.laneAgility}</div>
                      </div>
                      <div className="combine-metric-item">
                        <div className="combine-metric-label">3/4 스프린트</div>
                        <div className="combine-metric-val">{selectedCombine.threeQuarterSprint}</div>
                      </div>
                    </div>
                    <div style={{ marginTop: 8, fontSize: 11.5, color: '#fde68a', fontWeight: 600 }}>
                      ⚡ 피지컬 총평: {selectedCombine.athleticVerdict}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Lock size={13} />
                    5월 시카고 드래프트 컴바인 종료 또는 비공개 워크아웃 진행 시 정확한 윙스팬·수직점프·민첩성 수치가 공개됩니다.
                  </div>
                )}
              </div>

              {/* Section C: Private Club Workout & Tactical Fit */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                    <ClipboardCheck size={14} color="#38bdf8" />
                    구단 비공개 워크아웃 & 전술 궁합
                  </span>
                  {selectedReport?.workoutStatus === 'completed' ? (
                    <span className="badge badge-amber">완료 ({selectedReport.workoutDate})</span>
                  ) : selectedReport?.workoutStatus === 'declined' ? (
                    <span className="badge badge-red">에이전트 거절</span>
                  ) : (
                    <span className="badge badge-muted">남은 초청 {workoutsRemaining}/{activeScouting.workoutsMax}</span>
                  )}
                </div>

                {selectedReport?.workoutStatus === 'completed' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>팀 전술 시스템 궁합도</span>
                        <strong className="font-mono" style={{ color: '#4ade80' }}>
                          {selectedReport.tacticalFitPct}%
                        </strong>
                      </div>
                      <div className="rating-bar-bg" style={{ height: 7 }}>
                        <div
                          className="rating-bar-fill"
                          style={{
                            width: `${selectedReport.tacticalFitPct ?? 75}%`,
                            background: (selectedReport.tacticalFitPct ?? 75) >= 85 ? '#4ade80' : '#38bdf8',
                          }}
                        />
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                        {selectedReport.tacticalFitNote}
                      </div>
                    </div>
                    <div className="combine-metric-item">
                      <div className="combine-metric-label">워크에식 & 1:1 인터뷰 평가</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a' }}>
                        {selectedReport.workEthicGrade}
                      </div>
                    </div>
                    <div className="combine-metric-item">
                      <div className="combine-metric-label">NBA 비교 선수 (Player Comp)</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>{selectedReport.nbaComp}</div>
                    </div>
                  </div>
                ) : selectedReport?.workoutStatus === 'declined' ? (
                  <div
                    style={{
                      padding: '9px 10px',
                      borderRadius: 6,
                      background: 'rgba(232, 23, 75, 0.12)',
                      border: '1px solid rgba(232, 23, 75, 0.35)',
                      fontSize: 12,
                      color: '#fda4af',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 7,
                    }}
                  >
                    <XCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{selectedReport.workoutDeclineReason}</span>
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    구단 훈련장 비공개 워크아웃 초청 시 <strong>워크에식 · 감독 전술 궁합(%) · NBA 비교 선수 · 정교화된 실링</strong>이 즉시 공개됩니다.
                    {selectedProspect.rank <= 6 && userProjectedPick >= 16 && (
                      <div style={{ marginTop: 6, color: '#fbbf24' }}>
                        ⚠️ 현재 예상 지명 순번(#{userProjectedPick}) 기준 Top 6 최상위 유망주는 에이전트가 워크아웃 초청을 거절할 수 있습니다. (거절 시 횟수 미차감)
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Section D: Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {selectedReport?.stage === 'media' && !selectedDrafted && !selectedIsUdfaSigned && (
                  selectedTracking ? (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '9px 11px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(56, 189, 248, 0.1)',
                        border: '1px solid rgba(56, 189, 248, 0.32)',
                        fontSize: 12,
                      }}
                    >
                      <span>
                        <CheckCircle2 size={14} color="#38bdf8" style={{ verticalAlign: 'middle', marginRight: 5 }} />
                        <strong>{selectedTracking.name}</strong> 현장 관찰 중 (완료 예정 {selectedTracking.completeDate})
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => cancelScout(selectedTracking.scoutId)}
                      >
                        파견 취소
                      </button>
                    </div>
                  ) : idleScouts.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>
                        현장 스카우트 파견 (완료 시 소식함 자동 보고)
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {idleScouts.map((sc) => {
                          const pRegion = selectedReport?.region ?? 'domestic';
                          const days = getScoutTripDays(sc.region, pRegion);
                          const isMatch = sc.region === pRegion;
                          return (
                            <button
                              key={sc.id}
                              id={`btn-dispatch-${sc.id}`}
                              type="button"
                              className={`btn btn-sm ${isMatch ? 'btn-primary' : ''}`}
                              onClick={() => assignScout(sc.id, selectedProspect.id)}
                            >
                              <Binoculars size={13} />
                              {sc.name} 파견 ({days}일{isMatch ? ' · 전문' : ' · 원정'})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: '#fbbf24' }}>
                      현재 스카우트 3명이 모두 현장 출장 중입니다. 시뮬레이션을 진행하거나 상단에서 기존 파견을 복귀시키세요.
                    </div>
                  )
                )}

                {selectedReport?.workoutStatus !== 'completed' &&
                  selectedReport?.workoutStatus !== 'declined' &&
                  !selectedDrafted &&
                  !selectedIsUdfaSigned && (
                    <button
                      id="btn-invite-workout"
                      type="button"
                      className="btn"
                      style={{
                        justifyContent: 'center',
                        borderColor: workoutWindowOpen && workoutsRemaining > 0 ? 'rgba(253, 185, 39, 0.5)' : undefined,
                        color: workoutWindowOpen && workoutsRemaining > 0 ? '#fde68a' : undefined,
                      }}
                      disabled={!workoutWindowOpen || workoutsRemaining <= 0}
                      onClick={() => inviteToPrivateWorkout(selectedProspect.id)}
                    >
                      <UserCheck size={14} />
                      {!workoutWindowOpen
                        ? `비공개 워크아웃 초청 (${activeScouting.draftYear}-04-12 이후 개방)`
                        : workoutsRemaining <= 0
                          ? `비공개 워크아웃 한도 소진 (0/${activeScouting.workoutsMax})`
                          : `비공개 워크아웃 초청하기 (남은 ${workoutsRemaining}/${activeScouting.workoutsMax}회)`}
                    </button>
                  )}

                {isUserOnClock && !selectedDrafted && activeSlot && (
                  <button
                    id="btn-dossier-draft"
                    type="button"
                    className="btn btn-primary"
                    style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13.5 }}
                    onClick={() => handleRequestDraftProspect(selectedProspect)}
                  >
                    <GraduationCap size={16} />
                    {activeSlot.round}R #{activeSlot.pickNumber} 픽으로 {selectedProspect.name} 공식 지명!
                  </button>
                )}

                {isUdfaStage && !selectedDrafted && !selectedIsUdfaSigned && (
                  <button
                    id="btn-dossier-udfa"
                    type="button"
                    className="btn btn-primary"
                    style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13.5 }}
                    onClick={() => handleRequestUdfaTwoWay(selectedProspect)}
                  >
                    <UserPlus size={16} />
                    {selectedProspect.name} 투웨이 계약(UDFA) 영입 ({userTwoWayPlayers.length}/3)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Selections Strip when Draft is Active & User is Browsing Board */}
      {offseason && offseason.selections.length > 0 && effectiveBoardMode !== 'results' && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">실시간 드래프트 지명 현황 ({offseason.selections.length} / 60)</h3>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              지명된 신인 클릭 시 다년차 실링 프로파일 확인
            </span>
          </div>
          <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>픽</th>
                  <th>팀</th>
                  <th>지명 선수</th>
                  <th>계약 형태</th>
                  <th>연봉</th>
                </tr>
              </thead>
              <tbody>
                {[...offseason.selections].reverse().map((sel) => {
                  const t = teamMap.get(sel.teamId);
                  const cBadge = contractBadgeInfo(sel.contractType);
                  return (
                    <tr key={sel.pickNumber} className={sel.teamId === userTeamId ? 'row-selected' : ''}>
                      <td className="font-mono">
                        {sel.round}R #{sel.pickNumber}
                      </td>
                      <td>
                        <span
                          className="team-monogram"
                          style={{ width: 26, height: 22, fontSize: 10, background: t?.colors.primary ?? '#334155' }}
                        >
                          {sel.teamId}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: '#38bdf8',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                          onClick={() => handleOpenDraftedRookieProfile(sel.teamId, sel.pickNumber, offseason.draftYear)}
                        >
                          {sel.prospect.name}
                        </button>{' '}
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({sel.prospect.pos})</span>
                      </td>
                      <td>
                        <span className={`badge ${cBadge.className}`} style={{ fontSize: 10 }}>
                          {cBadge.label}
                        </span>
                      </td>
                      <td className="font-mono" style={{ fontSize: 12 }}>
                        {formatMoney(sel.salary)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Draft-Day Pick Trade Up / Trade Down Modal */}
      {tradeModalCfg && (
        <DraftTradeModal
          key={tradeModalCfg.key}
          initialPartnerTeamId={tradeModalCfg.partnerTeamId}
          initialUserGivePickNumbers={tradeModalCfg.userGivePickNumbers}
          initialPartnerGivePickNumbers={tradeModalCfg.partnerGivePickNumbers}
          initialUserFuturePicks={tradeModalCfg.userFuturePicks}
          initialPartnerFuturePicks={tradeModalCfg.partnerFuturePicks}
          counterOfferContext={tradeModalCfg.counterOfferContext}
          onClose={() => setTradeModalCfg(null)}
        />
      )}

      {/* Round 2 Contract Selection / Two-Way Slot Replacement Modal */}
      {pendingDialog && (
        <div className="modal-backdrop modal-backdrop-mid" onClick={() => setPendingDialog(null)}>
          <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3 className="panel-title">
                {pendingDialog.mode === 'round2_draft'
                  ? `2라운드 #${pendingDialog.pickNumber} 지명 계약 선택 — ${pendingDialog.prospect.name}`
                  : `UDFA 투웨이 교체 방출 선택 — ${pendingDialog.prospect.name}`}
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setPendingDialog(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {pendingDialog.mode === 'round2_draft' && (
                <div className="contract-choice-grid">
                  <button
                    type="button"
                    className={`contract-choice-card ${chosenContract === 'second_round_std' ? 'active' : ''}`}
                    onClick={() => setChosenContract('second_round_std')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>표준 2R 신인 계약</strong>
                      <span className="badge badge-sky">2R Exception</span>
                    </div>
                    <div className="font-mono" style={{ fontSize: 12.5, color: '#38bdf8', fontWeight: 700 }}>
                      3년 · {formatMoney(getSecondRoundSalary(pendingDialog.pickNumber, cba))}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      표준 로스터 편입 (현재 {userStdPlayers.length}/15명). 15명 만석 시 최저 OVR 표준 선수 1명 자동 정리.
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`contract-choice-card ${chosenContract === 'two_way' ? 'active' : ''}`}
                    onClick={() => setChosenContract('two_way')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>투웨이(Two-Way) 계약</strong>
                      <span className="badge badge-green">캡 미산입</span>
                    </div>
                    <div className="font-mono" style={{ fontSize: 12.5, color: '#4ade80', fontWeight: 700 }}>
                      2년 · {formatMoney(cba.twoWaySalary)}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      샐러리캡·사치세 불산입, G리그 병행 육성 (현재 투웨이 {userTwoWayPlayers.length}/3명).
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`contract-choice-card ${chosenContract === 'draft_and_stash' ? 'active' : ''}`}
                    onClick={() => setChosenContract('draft_and_stash')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>해외 스태시 (Draft &amp; Stash)</strong>
                      <span className="badge badge-amber">캡 $0 · 권리 보관</span>
                    </div>
                    <div className="font-mono" style={{ fontSize: 12.5, color: '#fdb927', fontWeight: 700 }}>
                      해외 프로리그 임대 육성 · 캡 $0
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      NBA 로스터·샐러리캡을 차지하지 않고 해외 리그에서 성장시킨 뒤 원할 때 콜업할 수 있습니다.
                    </div>
                  </button>
                </div>
              )}

              {(chosenContract === 'two_way' || pendingDialog.mode === 'udfa_tw') && userTwoWayPlayers.length >= 3 && (
                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid rgba(253, 185, 39, 0.4)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a' }}>
                    구단 투웨이 슬롯(3/3)이 만석입니다. 방출 교체할 기존 투웨이 선수 1명을 선택하세요:
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {userTwoWayPlayers.map((twp) => (
                      <label
                        key={twp.id}
                        className={`draft-asset-row ${chosenWaiveTwId === twp.id ? 'selected' : ''}`}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <input
                            type="radio"
                            name="waive-tw"
                            checked={chosenWaiveTwId === twp.id}
                            onChange={() => setChosenWaiveTwId(twp.id)}
                          />
                          <strong>{twp.name}</strong>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {twp.pos} · {twp.age}세
                          </span>
                        </span>
                        <span className="badge badge-muted font-mono">OVR {twp.ovr}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn" onClick={() => setPendingDialog(null)}>
                  취소
                </button>
                <button
                  id="btn-confirm-contract-choice"
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    (chosenContract === 'two_way' || pendingDialog.mode === 'udfa_tw') &&
                    userTwoWayPlayers.length >= 3 &&
                    !chosenWaiveTwId
                  }
                  onClick={handleConfirmContractDialog}
                >
                  {pendingDialog.mode === 'round2_draft'
                    ? chosenContract === 'draft_and_stash'
                      ? `해외 스태시(캡 $0)로 2R #${pendingDialog.pickNumber} 지명 확정`
                      : chosenContract === 'two_way'
                        ? `투웨이 계약으로 2R #${pendingDialog.pickNumber} 지명 확정`
                        : `표준 2R 계약으로 #${pendingDialog.pickNumber} 지명 확정`
                    : `${pendingDialog.prospect.name} 투웨이 영입 확정`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
