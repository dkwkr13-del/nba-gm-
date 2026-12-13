import { apronPay } from '../engine/financeBook';
import { TradeNote } from './TradeAvailability';
import { tradeNote } from './tradeNote';
import { RelationsPanel, TradeConversation } from './TradeConversation';
import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  History,
  RotateCcw,
  Send,
  ShieldAlert,
  Store,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { signerLabel } from '../engine/tradeTenure';
import { generateTradeBlock } from '../engine/aiTradeEngine';
import {
  getDaysUntilDeadline,
  getTeamLiveStance,
  getTradablePicks,
  getTradeDeadlineDate,
  isDeadlinePanicWindow,
  type LiveTradeStance,
  validateMultiTeamTradeCBA,
} from '../engine/tradeEngine';
import { useGameStore } from '../store/gameStore';
import type { IncomingTradeOffer, MultiTeamTradeProposal, Team } from '../types/game';
import { formatMillions, formatMoney, getCapTier, getOvrTier } from '../utils/format';
import { BuyoutMarketPanel, WaiverWirePanel, WarRoomPanel } from './DeadlineWarRoomPanels';

type TradeSubTab = 'relations' | 'warroom' | 'machine' | 'waivers' | 'buyout' | 'block' | 'history';
import { PickDesigner } from './PickDesigner';
import type { Protection,PickSwap } from '../engine/pickLedger';
type TradeMode = '2team' | '3team' | '4team';
const modeFor=(size=2):TradeMode=>size===4?'4team':size===3?'3team':'2team';
const rulesFor=(offer?:MultiTeamTradeProposal)=>Object.fromEntries((offer?.pickTransfers??[]).flatMap(p=>p.assetId&&p.protection?[[p.assetId,p.protection]]:[])) as Record<string,Protection>;

function stanceMeta(stance: LiveTradeStance): { label: string; badgeClass: string } {
  if (stance === 'Buyer') return { label: 'Buyer (매수)', badgeClass: 'badge-green' };
  if (stance === 'Seller') return { label: 'Seller (매각)', badgeClass: 'badge-red' };
  return { label: 'Watcher (관망)', badgeClass: 'badge-amber' };
}

function buildRoutesFromDraft(draft: Pick<IncomingTradeOffer, 'proposal'> | null): {
  playerDest: Record<string, string>;
  pickDest: Record<string, string>;
} {
  if (!draft) return { playerDest: {}, pickDest: {} };
  const playerDest: Record<string, string> = {};
  for (const tr of draft.proposal.playerTransfers) {
    playerDest[tr.playerId] = tr.toTeamId;
  }
  const pickDest: Record<string, string> = {};
  for (const pk of draft.proposal.pickTransfers) {
    pickDest[`${pk.fromTeamId}-${pk.assetId??pk.year+"-"+pk.round}`] = pk.toTeamId;
  }
  return { playerDest, pickDest };
}

export function TradeTab() {
  const {
    teams,
    userTeamId,
    cba,
    currentDate,
    seasonStartYear,
    inbox,
    deadlineMarket,
    leagueTrades,
    jobs,
    userTradeBlockIds,
    counterOfferDraft,
    executeMultiTeamTrade, proposeTrade,
    toggleUserTradeBlock,
    shopPlayerForOffers,
    clearCounterOfferDraft,
    openPlayerProfile,
  } = useGameStore();
  const userTeam = teams.find((t) => t.id === userTeamId);
  const otherTeams = useMemo(() => teams.filter((t) => t.id !== userTeamId), [teams, userTeamId]);

  const initialRoutes = buildRoutesFromDraft(counterOfferDraft);
  const [subTab, setSubTab] = useState<TradeSubTab>(counterOfferDraft ? 'machine' : 'warroom');
  const [tradeMode, setTradeMode] = useState<TradeMode>(
    modeFor(counterOfferDraft?.proposal.teamIds.length)
  );
  const [partnerBId, setPartnerBId] = useState<string>(
    counterOfferDraft?.proposingTeamId ?? otherTeams[0]?.id ?? ''
  );
  const [partnerCId, setPartnerCId] = useState<string>(otherTeams[1]?.id ?? '');

  const [partnerDId,setPartnerDId]=useState(otherTeams[2]?.id??'');
  const [swap,setSwap]=useState<PickSwap|undefined>(counterOfferDraft?.proposal.swap);
  const [rules,setRules]=useState<Record<string,Protection>>(rulesFor(counterOfferDraft?.proposal));
  // Routing maps:
  // playerDest[playerId] = destination teamId
  // pickDest["${fromTeamId}-${year}-${round}"] = destination teamId
  const [playerDest, setPlayerDest] = useState<Record<string, string>>(initialRoutes.playerDest);
  const [pickDest, setPickDest] = useState<Record<string, string>>(initialRoutes.pickDest);
  const [appliedDraftId, setAppliedDraftId] = useState<string | null>(counterOfferDraft?.id ?? null);

  if (counterOfferDraft && counterOfferDraft.id !== appliedDraftId) {
    const routes = buildRoutesFromDraft(counterOfferDraft);
    setAppliedDraftId(counterOfferDraft.id);
    setSubTab('machine');
    setTradeMode(modeFor(counterOfferDraft.proposal.teamIds.length));
    setPartnerBId(counterOfferDraft.proposingTeamId);
    setSwap(counterOfferDraft.proposal.swap);
    setRules(rulesFor(counterOfferDraft.proposal));
    setPlayerDest(routes.playerDest);
    setPickDest(routes.pickDest);
  }

  // Filters for Trade Block & History
  const [blockFilter, setBlockFilter] = useState<'all' | 'Seller' | 'Watcher' | 'expiring'>('all');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'multi' | 'ai' | 'user' | 'mine'>('all');

  const pendingOfferCount = inbox.filter((m) => m.tradeOffer && m.tradeOffer.status === 'pending').length;
  const activeWaiverCount = (deadlineMarket?.waiverWire ?? []).filter((w) => w.status === 'on_waivers').length;
  const availableBuyoutCount = (deadlineMarket?.buyoutMarket ?? []).filter((b) => b.status === 'available').length;

  const teamsMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const stanceMap = useMemo(() => {
    const map = new Map<string, LiveTradeStance>();
    for (const t of teams) map.set(t.id, getTeamLiveStance(t, teams));
    return map;
  }, [teams]);

  const tradeBlock = useMemo(() => generateTradeBlock(teams, userTeamId, currentDate), [teams, userTeamId, currentDate]);

  if (!userTeam) return null;

  // Ensure partner B & C are valid & mutually distinct
  const safePartnerB = teamsMap.get(partnerBId) && partnerBId !== userTeam.id ? teamsMap.get(partnerBId)! : otherTeams[0];
  const fallbackC = otherTeams.find((t) => t.id !== safePartnerB?.id) ?? otherTeams[1];
  const safePartnerC =
    teamsMap.get(partnerCId) && partnerCId !== userTeam.id && partnerCId !== safePartnerB?.id
      ? teamsMap.get(partnerCId)!
      : fallbackC;

  if (!safePartnerB || !safePartnerC) return null;

  const eligibleD=otherTeams.filter(t=>![safePartnerB.id,safePartnerC.id].includes(t.id));
  const safePartnerD=eligibleD.find(t=>t.id===partnerDId)??eligibleD[0];
  const activeTeams=[userTeam,safePartnerB,safePartnerC,safePartnerD].slice(0,Number(tradeMode[0]));
  const activeIdSet = new Set(activeTeams.map((t) => t.id));

  // Build normalized MultiTeamTradeProposal from playerDest & pickDest
  const proposal: MultiTeamTradeProposal = (() => {
    const playerTransfers: MultiTeamTradeProposal['playerTransfers'] = [];
    const pickTransfers: MultiTeamTradeProposal['pickTransfers'] = [];

    for (const srcTeam of activeTeams) {
      for (const p of srcTeam.players) {
        const dst = playerDest[p.id];
        if (dst && dst !== srcTeam.id && activeIdSet.has(dst)) {
          playerTransfers.push({ playerId: p.id, fromTeamId: srcTeam.id, toTeamId: dst });
        }
      }
      const tradable = getTradablePicks(srcTeam, seasonStartYear);
      for (const pk of tradable) {
        const key = `${srcTeam.id}-${pk.assetId??pk.year+"-"+pk.round}`;
        const dst = pickDest[key];
        if (dst && dst !== srcTeam.id && activeIdSet.has(dst)) {
          pickTransfers.push({
            year: pk.year,
            round: pk.round,
            desc: pk.desc,assetId:pk.assetId,protection:pk.assetId?rules[pk.assetId]:undefined,
            fromTeamId: srcTeam.id,
            toTeamId: dst,
          });
        }
      }
    }

    return {
      teamIds: activeTeams.map((t) => t.id),
      playerTransfers,
      pickTransfers,swap,
    };
  })();

  const cbaCheck = validateMultiTeamTradeCBA(teamsMap, proposal, cba, currentDate, seasonStartYear);

  const deadlineDate = getTradeDeadlineDate(seasonStartYear);
  const daysLeft = getDaysUntilDeadline(currentDate, seasonStartYear);
  const panicWindow = isDeadlinePanicWindow(currentDate, seasonStartYear);
  const offseasonOpen = `${seasonStartYear + 1}-06-25`;
  const isClosed = currentDate > deadlineDate && currentDate < offseasonOpen;

  const totalAssetsMoved = proposal.playerTransfers.length + proposal.pickTransfers.length+(proposal.swap?.inputs.length??0);

  const clearSelections = () => {
    setPlayerDest({});
    setPickDest({});setSwap(undefined);setRules({});
  };

  const handleModeSwitch = (nextMode: TradeMode) => {
    if (nextMode === tradeMode) return;
    setTradeMode(nextMode);
    clearSelections();
  };

  const handleChangePartner = (slot:'B'|'C'|'D',nextId:string)=>{
    const prevTeam=slot==='B'?safePartnerB:slot==='C'?safePartnerC:safePartnerD;
    if(slot==='B')setPartnerBId(nextId);
    else if(slot==='C')setPartnerCId(nextId);
    else setPartnerDId(nextId);
    setSwap(undefined);
    setRules({});
    const removedPlayerIds = new Set(prevTeam.players.map((p) => p.id));
    setPlayerDest((prev) => {
      const next: Record<string, string> = {};
      for (const [pid, dst] of Object.entries(prev)) {
        if (!removedPlayerIds.has(pid) && dst !== prevTeam.id) next[pid] = dst;
      }
      return next;
    });
    setPickDest((prev) => {
      const next: Record<string, string> = {};
      for (const [k, dst] of Object.entries(prev)) {
        const fromId = k.split('-')[0];
        if (fromId !== prevTeam.id && dst !== prevTeam.id) next[k] = dst;
      }
      return next;
    });
  };

  const togglePlayerRoute = (playerId: string, toTeamId: string) => {
    setPlayerDest((prev) => {
      const next = { ...prev };
      if (next[playerId] === toTeamId) {
        delete next[playerId];
      } else {
        next[playerId] = toTeamId;
      }
      return next;
    });
  };

  const togglePickRoute = (key: string, toTeamId: string) => {
    setPickDest((prev) => {
      const next = { ...prev };
      if (next[key] === toTeamId) {
        delete next[key];
      } else {
        next[key] = toTeamId;
      }
      return next;
    });
  };

  const loadProposal = (offer: MultiTeamTradeProposal) => {
    const [b,c,d] = offer.teamIds.filter(id => id !== userTeam.id);
    setPartnerBId(b);
    if (c) setPartnerCId(c);
    if(d)setPartnerDId(d);
    setTradeMode(modeFor(offer.teamIds.length));setSwap(offer.swap);setRules(rulesFor(offer));
    const routes = buildRoutesFromDraft({proposal:offer});
    setPlayerDest(routes.playerDest);
    setPickDest(routes.pickDest);
    setSubTab('machine');
  };

  const openNegotiationFromBlock = (teamId: string, playerId?: string) => {
    setPartnerBId(teamId);
    if (teamId === safePartnerC.id) {
      const alt = otherTeams.find((t) => t.id !== teamId);
      if (alt) setPartnerCId(alt.id);
    }
    setTradeMode('2team');
    setPlayerDest(playerId ? { [playerId]: userTeam.id } : {});
    setPickDest({});setSwap(undefined);setRules({});
    setSubTab('machine');
  };

  // Group assets by directed leg (FROM -> TO) for the Flow Strip
  const flowLegs = (() => {
    const legMap = new Map<
      string,
      {
        from: Team;
        to: Team;
        players: { id: string; name: string; ovr: number; salary: number }[];
        picks: { key: string; label: string }[];
      }
    >();

    for (const tr of proposal.playerTransfers) {
      const from = teamsMap.get(tr.fromTeamId);
      const to = teamsMap.get(tr.toTeamId);
      const pl = from?.players.find((p) => p.id === tr.playerId);
      if (!from || !to || !pl) continue;
      const legKey = `${from.id}->${to.id}`;
      if (!legMap.has(legKey)) legMap.set(legKey, { from, to, players: [], picks: [] });
      legMap.get(legKey)!.players.push({ id: pl.id, name: pl.name, ovr: pl.ovr, salary: pl.salary });
    }

    for (const pk of proposal.pickTransfers) {
      const from = teamsMap.get(pk.fromTeamId);
      const to = teamsMap.get(pk.toTeamId);
      if (!from || !to) continue;
      const legKey = `${from.id}->${to.id}`;
      if (!legMap.has(legKey)) legMap.set(legKey, { from, to, players: [], picks: [] });
      legMap.get(legKey)!.picks.push({
        key: `${pk.fromTeamId}-${pk.assetId??pk.year+"-"+pk.round}`,
        label: (pk.assetId?.split(':')[0]??pk.fromTeamId)+' '+pk.year+' '+pk.round+(pk.protection?' · Top '+pk.protection.levels[0]:'') ,
      });
    }

    return [...legMap.values()];
  })();

  const buyers = otherTeams.filter((t) => stanceMap.get(t.id) === 'Buyer');
  const watchers = otherTeams.filter((t) => stanceMap.get(t.id) === 'Watcher');
  const sellers = otherTeams.filter((t) => stanceMap.get(t.id) === 'Seller');

  const filteredBlock = tradeBlock.filter((e) => {
    if (blockFilter === 'Seller') return e.stance === 'Seller';
    if (blockFilter === 'Watcher') return e.stance === 'Watcher';
    if (blockFilter === 'expiring') return e.player.isExpiring;
    return true;
  });

  const filteredHistory = leagueTrades.filter((tr) => {
    if (historyFilter === 'multi') return tr.isMultiTeam;
    if (historyFilter === 'ai') return tr.isAiGenerated;
    if (historyFilter === 'user') return tr.teams.includes(userTeam.id);
    if (historyFilter === 'mine') return !!jobs && tr.teams.some((club) => tr.gmAtTrade?.[club] === jobs.user);
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Sub-Tab Bar & Deadline Status */}
      <div className="trade-subtabs">
        <div className="trade-subtab-group">
          <button
            id="subtab-trade-warroom"
            className={`trade-subtab-btn ${subTab === 'warroom' ? 'active' : ''}`}
            onClick={() => setSubTab('warroom')}
          >
            <Flame size={14} />
            데드라인 워룸
            {pendingOfferCount > 0 && <span className="badge badge-red">{pendingOfferCount}</span>}
          </button>
          <button
            id="subtab-trade-machine"
            className={`trade-subtab-btn ${subTab === 'machine' ? 'active' : ''}`}
            onClick={() => setSubTab('machine')}
          >
            <ArrowLeftRight size={14} />
            트레이드 머신
          </button>
          <button id="subtab-trade-relations" className={`trade-subtab-btn ${subTab === 'relations' ? 'active' : ''}`}
            onClick={() => setSubTab('relations')}><Users size={14}/>구단 관계</button>
          <button
            id="subtab-trade-waivers"
            className={`trade-subtab-btn ${subTab === 'waivers' ? 'active' : ''}`}
            onClick={() => setSubTab('waivers')}
          >
            <ShieldAlert size={14} />
            웨이버 와이어
            <span className={`badge ${activeWaiverCount > 0 ? 'badge-amber' : 'badge-muted'}`}>
              {activeWaiverCount}
            </span>
          </button>
          <button
            id="subtab-trade-buyout"
            className={`trade-subtab-btn ${subTab === 'buyout' ? 'active' : ''}`}
            onClick={() => setSubTab('buyout')}
          >
            <UserCheck size={14} />
            바이아웃 마켓
            <span className={`badge ${availableBuyoutCount > 0 ? 'badge-green' : 'badge-muted'}`}>
              {availableBuyoutCount}
            </span>
          </button>
          <button
            id="subtab-trade-block"
            className={`trade-subtab-btn ${subTab === 'block' ? 'active' : ''}`}
            onClick={() => setSubTab('block')}
          >
            <Store size={14} />
            트레이드 블록
            <span className="badge badge-muted">{tradeBlock.length}</span>
          </button>
          <button
            id="subtab-trade-history"
            className={`trade-subtab-btn ${subTab === 'history' ? 'active' : ''}`}
            onClick={() => setSubTab('history')}
          >
            <History size={14} />
            히스토리
            <span className={`badge ${leagueTrades.length > 0 ? 'badge-sky' : 'badge-muted'}`}>
              {leagueTrades.length}
            </span>
          </button>
        </div>

        {/* Deadline Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isClosed ? (
            <span className="badge badge-red" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <Clock size={12} />
              트레이드 데드라인 마감 ({deadlineDate})
            </span>
          ) : panicWindow ? (
            <span className="badge badge-amber" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <Flame size={12} />
              데드라인 D-{daysLeft} ({deadlineDate}) · 셀러 패닉 윈도우
            </span>
          ) : daysLeft > 7 ? (
            <span className="badge badge-sky" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <Clock size={12} />
              데드라인 D-{daysLeft} ({deadlineDate})
            </span>
          ) : (
            <span className="badge badge-green" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <CheckCircle2 size={12} />
              오프시즌 트레이드 마켓 오픈
            </span>
          )}
        </div>
      </div>

      {/* ======================== SUB-TAB 0: TRADE DEADLINE WAR ROOM ======================== */}
      {subTab === 'warroom' && <WarRoomPanel onSwitchSubTab={(t) => setSubTab(t)} />}

      {/* ======================== SUB-TAB 0B: 48-HOUR WAIVER WIRE ======================== */}
      {subTab === 'waivers' && <WaiverWirePanel />}

      {/* ======================== SUB-TAB 0C: POST-DEADLINE BUYOUT MARKET ======================== */}
      {subTab === 'buyout' && <BuyoutMarketPanel />}

      {/* ======================== SUB-TAB 1: 2-TEAM / 3-TEAM MACHINE ======================== */}
      {subTab === 'relations' && <RelationsPanel user={userTeam} others={otherTeams} date={currentDate}
        load={loadProposal} open={openNegotiationFromBlock}/>}
      {subTab === 'machine' && (
        <>
          {counterOfferDraft && (
            <div className="urgent-bar" role="status">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                <span className="badge badge-amber">역제안 협상 중 (COUNTER OFFER)</span>
                <span style={{ fontSize: 12.5 }}>
                  <strong>
                    {counterOfferDraft.proposingTeamAbbr} GM {counterOfferDraft.proposingGmName}
                  </strong>
                  의 제안을 불러왔습니다. 조건을 수정해 제안하고 합의한 뒤 거래를 확정하세요.
                </span>
              </div>
              <button
                className="btn btn-sm"
                onClick={() => {
                  clearCounterOfferDraft();
                  clearSelections();
                }}
              >
                <X size={12} />
                역제안 취소
              </button>
            </div>
          )}

          <div className="panel pk-machine">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 className="panel-title">
                  <ArrowLeftRight size={17} color="#fdb927" />
                  2026-27 CBA 다자간 트레이드 머신
                </h2>
                <div className="dest-pill-group">
                  <button
                    id="btn-trade-mode-2"
                    className={`btn btn-sm ${tradeMode === '2team' ? 'btn-primary' : ''}`}
                    onClick={() => handleModeSwitch('2team')}
                  >
                    2팀 딜
                  </button>
                  <button
                    id="btn-trade-mode-3"
                    className={`btn btn-sm ${tradeMode === '3team' ? 'btn-primary' : ''}`}
                    onClick={() => handleModeSwitch('3team')}
                  >
                    <Users size={13} />
                    3팀 딜
                  </button>
                  <button id="btn-trade-mode-4" className={'btn btn-sm '+(tradeMode==='4team'?'btn-primary':'')} onClick={()=>handleModeSwitch('4team')}><Users size={13}/>4팀 딜</button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <select
                  id="select-trade-partner-b"
                  className="search-input"
                  style={{ minWidth: 210 }}
                  value={safePartnerB.id}
                  onChange={(e) => handleChangePartner('B', e.target.value)}
                >
                  {otherTeams.map((t) => {
                    const st = stanceMap.get(t.id) ?? 'Watcher';
                    return (
                      <option key={t.id} value={t.id}>
                        [팀 B] {t.abbr} — {t.name} ({st})
                      </option>
                    );
                  })}
                </select>

                {tradeMode !== '2team' && (
                  <select
                    id="select-trade-partner-c"
                    className="search-input"
                    style={{ minWidth: 210 }}
                    value={safePartnerC.id}
                    onChange={(e) => handleChangePartner('C', e.target.value)}
                  >
                    {otherTeams
                      .filter((t) => t.id !== safePartnerB.id)
                      .map((t) => {
                        const st = stanceMap.get(t.id) ?? 'Watcher';
                        return (
                          <option key={t.id} value={t.id}>
                            [팀 C] {t.abbr} — {t.name} ({st})
                          </option>
                        );
                      })}
                  </select>
                )}

                {tradeMode==='4team'&&<select id="select-trade-partner-d" className="search-input" value={safePartnerD.id} onChange={e=>handleChangePartner('D',e.target.value)}>{eligibleD.map(t=><option key={t.id} value={t.id}>[팀 D] {t.abbr} — {t.name}</option>)}</select>}
                {totalAssetsMoved > 0 && (
                  <button className="btn btn-sm" onClick={clearSelections} title="선택한 자산 모두 초기화">
                    <RotateCcw size={12} />
                    초기화
                  </button>
                )}
              </div>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {activeTeams.every(t=>t.picks.ledger)&&<PickDesigner teams={activeTeams} proposal={proposal} start={seasonStartYear} setSwap={setSwap} protect={(id,rule)=>setRules(prev=>{const next={...prev};if(rule)next[id]=rule;else delete next[id];return next})}/>}
              {/* Per-Team Simultaneous CBA Salary & Roster Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(auto-fit, minmax(${tradeMode !== '2team' ? 'min(230px, 100%)' : 'min(270px, 100%)'}, 1fr))`,
                  gap: 12,
                }}
              >
                {activeTeams.map((team) => {
                  const st = cbaCheck.perTeam[team.id];
                  const cap = getCapTier(team.payroll, cba, apronPay(team));
                  const liveSt = stanceMap.get(team.id) ?? 'Watcher';
                  const stInfo = stanceMeta(liveSt);
                  return (
                    <div
                      key={team.id}
                      style={{
                        background: 'var(--bg-elevated)',
                        padding: 12,
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${
                          totalAssetsMoved === 0
                            ? 'var(--border-subtle)'
                            : st?.passed
                              ? 'rgba(34, 197, 94, 0.4)'
                              : 'rgba(232, 23, 75, 0.45)'
                        }`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 22, height: 22, fontSize: 10, background: team.colors.primary }}
                          >
                            {team.abbr}
                          </span>
                          <strong style={{ fontSize: 13 }}>{team.abbr}</strong>
                          <span className={`badge badge-${cap.tone}`}>{cap.label}</span>
                        </div>
                        {team.id !== userTeam.id ? (
                          <span className={`badge ${stInfo.badgeClass}`} style={{ fontSize: 10 }}>
                            {liveSt}
                          </span>
                        ) : (
                          <span className="badge badge-sky" style={{ fontSize: 10 }}>
                            MY TEAM
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>송출 → 수령 연봉</div>
                      <div className="font-mono" style={{ fontSize: 14.5, fontWeight: 700, margin: '2px 0' }}>
                        {formatMillions(st?.outSalary ?? 0)} → {formatMillions(st?.inSalary ?? 0)}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                        <span>최대 허용: {formatMillions(st?.maxIn ?? 0)}</span>
                        <span>로스터: {st?.stdCountAfter ?? 0}/15</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                        {st && (st.matchIn!==st.inSalary || st.matchOut!==st.outSalary) &&
                          <div style={{color:'#7dd3fc'}}>매칭 인정 {formatMillions(st.matchOut??st.outSalary)} → {formatMillions(st.matchIn??st.inSalary)}</div>}
                        {!!st?.tpeUsed&&<div>사용 TPE {formatMillions(st.tpeUsed)}</div>}
                        {!!st?.tpeCreated&&<div>발생 TPE {formatMillions(st.tpeCreated)}</div>}
                        {st?.triggers&&<div>발동 예정 · {st.triggers} Apron 하드캡</div>}
                        거래 후 페이롤: <strong className="font-mono">{formatMillions(st?.postPayroll ?? team.payroll)}</strong>
                        {team.hardCap ? ` · ${team.hardCap} AP 하드캡` : ''}
                        {st && (st.postApron !== st.postPayroll || st.preApron !== st.prePayroll) && (
                          <div style={{color:'#8edaff'}}>에이프런 산입액 {formatMillions(st.preApron)} → {formatMillions(st.postApron)}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Live Asset Flow Strip */}
              {flowLegs.length > 0 && (
                <div className="trade-flow-strip">
                  {flowLegs.map((leg) => (
                    <div key={`${leg.from.id}-${leg.to.id}`} className="trade-flow-leg">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: '#fdb927' }}>
                        <span>{leg.from.abbr}</span>
                        <ArrowRight size={12} />
                        <span>{leg.to.abbr}</span>
                      </div>
                      {leg.players.map((p) => (
                        <div key={p.id} className="trade-flow-chip">
                          <span>
                            <strong>{p.name}</strong> ({p.ovr} · {formatMillions(p.salary)})
                          </span>
                          <button
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: 0, display: 'inline-flex' }}
                            onClick={() => togglePlayerRoute(p.id, leg.to.id)}
                            title="제거"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                      {leg.picks.map((pk) => (
                        <div key={pk.key} className="trade-flow-chip" style={{ borderColor: 'rgba(253, 185, 39, 0.35)' }}>
                          <span style={{ color: '#fde68a' }}>🎟 {pk.label}</span>
                          <button
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: 0, display: 'inline-flex' }}
                            onClick={() => togglePickRoute(pk.key, leg.to.id)}
                            title="제거"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* CBA Validation Banner & Propose Button */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                  {totalAssetsMoved === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {tradeMode !== '2team'
                        ? '각 구단 선수/픽 행의 목적지 버튼(→ 팀)을 눌러 다자간 트레이드 패키지를 구성하세요.'
                        : '내 팀과 상대 팀에서 선수나 드래프트 픽을 선택하여 트레이드 패키지를 구성하세요.'}
                    </div>
                  ) : cbaCheck.valid ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#4ade80', fontWeight: 600, fontSize: 13 }}>
                      <CheckCircle2 size={16} />
                      NBA CBA 검증 통과 · {activeTeams.length}개 구단 모두 충족
                    </div>
                  ) : (
                    cbaCheck.reasons.map((r, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#fb7185', fontSize: 12 }}>
                        <XCircle size={14} style={{ flexShrink: 0 }} />
                        <span>{r}</span>
                      </div>
                    ))
                  )}
                </div>

              </div>
              <TradeConversation user={userTeam} others={activeTeams.slice(1)} date={currentDate}
                load={loadProposal} proposal={proposal} valid={cbaCheck.valid}
                send={() => proposeTrade(proposal)}
                sign={async () => { if (await executeMultiTeamTrade(proposal)) clearSelections(); }} />
            </div>
          </div>

          {/* 2-Team or 3-Team Asset Selector Columns */}
          <div className={'trade-teams-grid-'+activeTeams.length}>
            {activeTeams.map((team, idx) => {
              const otherDestinations = activeTeams.filter((t) => t.id !== team.id);
              const picksAvail = getTradablePicks(team, seasonStartYear);
              const liveSt = stanceMap.get(team.id) ?? 'Watcher';
              const roleTag = idx === 0 ? '내 팀 (팀 A)' : idx === 1 ? '협상 팀 B' : idx===2?'제3팀 (팀 C)':'제4팀 (팀 D)';

              return (
                <div key={team.id} className="panel">
                  <div className="panel-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span
                        className="team-monogram"
                        style={{ width: 26, height: 26, fontSize: 11, background: team.colors.primary, flexShrink: 0 }}
                      >
                        {team.abbr}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="truncate-line" style={{ fontSize: 13.5, fontWeight: 700 }}>
                          {team.name}
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {team.wins}승 {team.losses}패 · {liveSt} · {formatMillions(team.payroll)}
                        </div>
                      </div>
                    </div>
                    <span className="badge badge-muted">{roleTag}</span>
                  </div>

                  <div className="table-wrap" style={{ maxHeight: 370, overflowY: 'auto' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>선수명</th>
                          <th>OVR</th>
                          <th>연봉</th>
                          <th style={{ textAlign: 'right' }}>{tradeMode !== '2team' ? '송출 대상' : '선택'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...team.players]
                          .filter((p) => !p.isTwoWay)
                          .sort((a, b) => b.salary - a.salary)
                          .map((p) => {
                            const destId = playerDest[p.id];
                            const isSelected = Boolean(destId && activeIdSet.has(destId));
                            const note = tradeNote(p,currentDate,cba);
                            const locked = note.blocked && !isSelected;
                            const hasNtc = p.contract.toUpperCase().includes('NTC');
                            return (
                              <tr
                                key={p.id}
                                className={isSelected ? 'row-selected' : ''}
                                style={{ cursor: locked ? 'not-allowed' : tradeMode === '2team' ? 'pointer' : 'default' }}
                                onClick={() => {
                                  if (!locked && tradeMode === '2team') {
                                    togglePlayerRoute(p.id, otherDestinations[0].id);
                                  }
                                }}
                              >
                                <td>
                                  <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                                    {p.name}{' '}
                                    {hasNtc && (
                                      <span className="badge badge-red" style={{ fontSize: 9, padding: '1px 4px' }}>
                                        NTC
                                      </span>
                                    )}
                                    {p.isExpiring && (
                                      <span className="badge badge-amber" style={{ fontSize: 9, padding: '1px 4px', marginLeft: 3 }}>
                                        EXP
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                    {p.pos} · {p.age}세
                                  </div>
                                  <TradeNote note={note} />
                                </td>
                                <td>
                                  <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                                </td>
                                <td className="font-mono" style={{ fontSize: 11.5 }}>
                                  {formatMillions(p.salary)}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  {tradeMode === '2team' ? (
                                    <input
                                      type="checkbox"
                                      disabled={locked}
                                      checked={isSelected}
                                      onChange={() => {}}
                                      aria-label={`${p.name} 선택`}
                                    />
                                  ) : (
                                    <div className="dest-pill-group">
                                      {otherDestinations.map((dst) => (
                                        <button
                                          key={dst.id}
                                          disabled={locked}
                                          className={`dest-pill ${destId === dst.id ? 'active' : ''}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            togglePlayerRoute(p.id, dst.id);
                                          }}
                                          title={`${p.name} 선수를 ${dst.abbr}로 송출`}
                                        >
                                          →{dst.abbr}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  {/* Tradable Draft Picks */}
                  <div className="panel-body" style={{ borderTop: '1px solid var(--border-subtle)', padding: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                      트레이드 가능 드래프트 픽 ({picksAvail.length}개)
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {picksAvail.map((pk) => {
                        const key = `${team.id}-${pk.assetId??pk.year+"-"+pk.round}`;
                        const destId = pickDest[key];
                        const routed = Boolean(destId && activeIdSet.has(destId));

                        if (tradeMode === '2team') {
                          return (
                            <button
                              key={key}
                              className={`btn btn-sm ${routed ? 'btn-primary' : ''}`}
                              onClick={() => togglePickRoute(key, otherDestinations[0].id)}
                              title={pk.desc}
                            >
                              {pk.year} {pk.round} {pk.assetId?.split(':')[0]}
                            </button>
                          );
                        }

                        return (
                          <div key={key} className={`pick-route-chip ${routed ? 'routed' : ''}`} title={pk.desc}>
                            <span style={{ fontWeight: 600 }}>
                              {pk.year} {pk.round} {pk.assetId?.split(':')[0]}
                            </span>
                            {otherDestinations.map((dst) => (
                              <button
                                key={dst.id}
                                className={`dest-pill ${destId === dst.id ? 'active' : ''}`}
                                style={{ padding: '1px 5px', fontSize: 10 }}
                                onClick={() => togglePickRoute(key, dst.id)}
                              >
                                {dst.abbr}
                              </button>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ======================== SUB-TAB 2: BUYERS / SELLERS & TRADE BLOCK ======================== */}
      {subTab === 'block' && (
        <>
          {/* User's Own Trade Block Management & Instant Offer Shopping */}
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h3 className="panel-title">
                <Send size={16} color="#38bdf8" />
                내 팀 트레이드 블록 관리 ({userTeam.abbr} · {userTradeBlockIds.length}명 등록 중)
              </h3>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                등록한 선수는 시즌 진행 중 AI 단장들이 소식함으로 영입 오퍼를 보내며, [오퍼 탐색]으로 즉시 제안을 받을 수 있습니다.
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[...userTeam.players]
                .filter((p) => !p.isTwoWay)
                .sort((a, b) => Number(userTradeBlockIds.includes(b.id)) - Number(userTradeBlockIds.includes(a.id)) || b.ovr - a.ovr)
                .map((p) => {
                  const onBlock = userTradeBlockIds.includes(p.id);
                  const note=tradeNote(p,currentDate,cba);
                  return (
                    <div
                      key={p.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 9px',
                        borderRadius: 'var(--radius-sm)',
                        background: onBlock ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-elevated)',
                        border: `1px solid ${onBlock ? 'rgba(56, 189, 248, 0.45)' : 'var(--border-subtle)'}`,
                        fontSize: 12,
                      }}
                    >
                      <button className="player-link" style={{ fontSize: 12 }} onClick={() => openPlayerProfile(p.id)}>
                        {p.name}
                      </button>
                      <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`} style={{ height: 20, fontSize: 11 }}>
                        {p.ovr}
                      </span>
                      <button
                        className={`dest-pill ${onBlock ? 'active' : ''}`}
                        onClick={() => toggleUserTradeBlock(p.id)}
                        title={onBlock ? '트레이드 블록 해제' : '트레이드 블록 등록'}
                      >
                        {onBlock ? '등록됨' : '+블록'}
                      </button>
                      <button
                        className="dest-pill"
                        style={{ borderColor: 'rgba(56, 189, 248, 0.5)', color: '#38bdf8' }}
                        disabled={note.blocked}
                        onClick={() => shopPlayerForOffers(p.id)}
                        title={`${p.name} 영입 오퍼를 AI 구단들에게 즉시 요청`}
                      >
                        {note.blocked ? note.text : '오퍼 탐색'}
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="market-stance-grid">
            {[
              { title: 'Buyers · 우승 도전 매수세', teams: buyers, tone: '#4ade80', badge: 'badge-green' },
              { title: 'Watchers · 관망 및 밸런스', teams: watchers, tone: '#fbbf24', badge: 'badge-amber' },
              { title: 'Sellers · 리빌딩 매각세', teams: sellers, tone: '#fb7185', badge: 'badge-red' },
            ].map((grp) => (
              <div key={grp.title} className="panel">
                <div className="panel-header">
                  <h3 className="panel-title" style={{ fontSize: 13.5, color: grp.tone }}>
                    {grp.title}
                  </h3>
                  <span className={`badge ${grp.badge}`}>{grp.teams.length}팀</span>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {grp.teams.map((t) => (
                    <button
                      key={t.id}
                      className="stance-team-pill"
                      onClick={() => openNegotiationFromBlock(t.id)}
                      title={`${t.name} (${t.wins}-${t.losses})와 트레이드 협상 열기`}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background: t.colors.primary,
                          display: 'inline-block',
                        }}
                      />
                      {t.abbr}
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {t.wins}-{t.losses}
                      </span>
                    </button>
                  ))}
                  {grp.teams.length === 0 && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>해당 스탠스 구단 없음</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h3 className="panel-title">
                <Store size={16} color="#fdb927" />
                리그 트레이드 블록 매물 리스트 ({filteredBlock.length}명)
              </h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(
                  [
                    ['all', '전체'],
                    ['Seller', 'Seller 매물'],
                    ['Watcher', 'Watcher 매물'],
                    ['expiring', '만료 계약(EXP)'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    className={`btn btn-sm ${blockFilter === key ? 'btn-primary' : ''}`}
                    onClick={() => setBlockFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>구단</th>
                    <th>선수명</th>
                    <th>POS</th>
                    <th>나이</th>
                    <th>OVR</th>
                    <th>26-27 연봉</th>
                    <th>매물 배경</th>
                    <th style={{ textAlign: 'right' }}>협상</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBlock.map((entry) => (
                    <tr key={`${entry.teamId}-${entry.player.id}`}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 22, height: 22, fontSize: 10, background: entry.teamColor }}
                          >
                            {entry.teamAbbr}
                          </span>
                          <span className={`badge ${entry.stance === 'Seller' ? 'badge-red' : 'badge-amber'}`}>
                            {entry.stance}
                          </span>
                        </div>
                      </td>
                      <td>
                        <button className="player-link" onClick={() => openPlayerProfile(entry.player.id)}>
                          {entry.player.name}
                        </button>{' '}
                        {entry.player.isExpiring && <span className="badge badge-amber">EXP</span>}
                      </td>
                      <td>{entry.player.pos}</td>
                      <td>{entry.player.age}</td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(entry.player.ovr)}`}>{entry.player.ovr}</span>
                      </td>
                      <td className="font-mono">{formatMoney(entry.player.salary)}</td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{entry.reason}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          className="btn btn-sm btn-sky"
                          onClick={() => openNegotiationFromBlock(entry.teamId, entry.player.id)}
                        >
                          협상 시작
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredBlock.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                        조건에 해당하는 트레이드 블록 매물이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ======================== SUB-TAB 3: LEAGUE TRADE HISTORY ======================== */}
      {subTab === 'history' && (
        <div className="panel" id="trade-ledger">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h3 className="panel-title">
              <History size={16} color="#38bdf8" />
              리그 공식 트레이드 히스토리 ({filteredHistory.length}건)
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  ['all', `전체 (${leagueTrades.length})`],
                  ['multi', '다자 거래'],
                  ['ai', 'AI 자율 트레이드'],
                  ['user', '현재 구단 거래'],
                  ['mine', '내가 참여한 거래'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={`btn btn-sm ${historyFilter === key ? 'btn-primary' : ''}`}
                  id={'trade-scope-' + key}
                  aria-pressed={historyFilter === key}
                  onClick={() => setHistoryFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <small style={{ color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              최근 120건을 표시합니다. 현재 소속은 {userTeam.id}입니다. 내가 참여한 거래는 이전 구단 재직 중 맡은 건도 포함합니다.
              이전 저장에서 담당자가 불분명하면 미확인으로 표시합니다.
            </small>
            {filteredHistory.length === 0 ? (
              <div
                style={{
                  padding: '28px 16px',
                  textAlign: 'center',
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 6 }}>아직 기록된 리그 트레이드가 없습니다.</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  정규시즌이 개막(10월 20일)하면 29개 AI 구단이 데드라인(2월 4일)까지 실시간 성적과 샐러리캡에 맞춰
                  자율적으로 2팀·3팀 트레이드를 진행하며, 모든 속보가 소식함과 이곳에 실시간 기록됩니다.
                </div>
              </div>
            ) : (
              filteredHistory.map((tr) => (
                <div key={tr.id} className={`trade-history-card ${tr.isMultiTeam ? 'multi' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {tr.isMultiTeam && <span className="badge badge-amber">다자 거래</span>}
                      <span className={`badge ${tr.isAiGenerated ? 'badge-sky' : 'badge-green'}`}>
                        {tr.isAiGenerated ? 'AI 자율 거래' : '협상 성사'}
                      </span>
                      <strong style={{ fontSize: 14 }}>{tr.headline}</strong>
                    </div>
                    <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {tr.season} · {tr.date}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(auto-fit, minmax(210px, 1fr))`,
                      gap: 10,
                    }}
                  >
                    {tr.summary.map((s) => {
                      const tObj = teamsMap.get(s.teamId);
                      return (
                        <div
                          key={s.teamId}
                          style={{
                            background: 'var(--bg-elevated)',
                            padding: 10,
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                            <span
                              className="team-monogram"
                              style={{
                                width: 20,
                                height: 20,
                                fontSize: 9.5,
                                background: tObj?.colors.primary ?? '#334155',
                              }}
                            >
                              {s.teamId}
                            </span>
                            <strong style={{ fontSize: 12.5 }}>{s.teamId} 영입 자산</strong>
                          </div>
                          <div data-trade-gm={s.teamId} style={{ fontSize: 12, marginBottom: 6, color: 'var(--text-secondary)', overflowWrap:'anywhere' }}>
                            거래 당시 단장 · {signerLabel(jobs,tr,s.teamId)}
                            {jobs && tr.gmAtTrade?.[s.teamId] === jobs.user && <span className="badge badge-sky" style={{marginLeft:6}}>나</span>}
                          </div>
                          <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                            {s.receivedPlayers.map((pl, idx) => (
                              <li key={`p-${idx}`} style={{ color: 'var(--text-primary)' }}>
                                {pl}
                              </li>
                            ))}
                            {s.receivedPicks.map((pk, idx) => (
                              <li key={`k-${idx}`} style={{ color: '#fde68a' }}>
                                🎟 {pk}
                              </li>
                            ))}
                            {s.receivedPlayers.length === 0 && s.receivedPicks.length === 0 && <li>없음</li>}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
