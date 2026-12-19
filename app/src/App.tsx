import { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Briefcase,
  Calendar,
  DollarSign,
  Dumbbell,
  Globe,
  GraduationCap,
  Home,
  Layers,
  Mail,
  MessageSquare,
  Newspaper,
  Sliders,
  Star,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { TeamSelect } from './components/shared/TeamSelect';
import { TopBar } from './components/shared/TopBar';
import { type ActiveTab, useGameStore } from './store/gameStore';

// Tab-level & modal-level code splitting for fast initial load
const HomeTab = lazy(() => import('./components/shared/HomeTab').then((m) => ({ default: m.HomeTab })));
const InboxTab = lazy(() => import('./components/ai/InboxTab').then((m) => ({ default: m.InboxTab })));
const NewsTab = lazy(() => import('./components/ai/NewsTab').then((m) => ({ default: m.NewsTab })));
const LockerRoomTab = lazy(() => import('./components/ai/LockerRoomTab').then((m) => ({ default: m.LockerRoomTab })));
const ScheduleTab = lazy(() => import('./components/match/ScheduleTab').then((m) => ({ default: m.ScheduleTab })));
const AllStarTab = lazy(() => import('./components/match/AllStarTab').then((m) => ({ default: m.AllStarTab })));
const DevelopmentTab = lazy(() => import('./components/cba/DevelopmentTab').then((m) => ({ default: m.DevelopmentTab })));
const StandingsTab = lazy(() => import('./components/match/StandingsTab').then((m) => ({ default: m.StandingsTab })));
const RosterTab = lazy(() => import('./components/cba/RosterTab').then((m) => ({ default: m.RosterTab })));
const TradeTab = lazy(() => import('./components/cba/TradeTab').then((m) => ({ default: m.TradeTab })));
const TacticsTab = lazy(() => import('./components/match/TacticsTab').then((m) => ({ default: m.TacticsTab })));
const FinanceTab = lazy(() => import('./components/cba/FinanceTab').then((m) => ({ default: m.FinanceTab })));
const PicksTab = lazy(() => import('./components/cba/PicksTab').then((m) => ({ default: m.PicksTab })));
const OffseasonTab = lazy(() => import('./components/cba/OffseasonTab').then((m) => ({ default: m.OffseasonTab })));
const FreeAgentsTab = lazy(() => import('./components/cba/FreeAgentsTab').then((m) => ({ default: m.FreeAgentsTab })));
const LeagueTab = lazy(() => import('./components/analytics/LeagueTab').then((m) => ({ default: m.LeagueTab })));
const ArchiveTab = lazy(() => import('./components/analytics/ArchiveTab').then((m) => ({ default: m.ArchiveTab })));
const FrontOfficeTab = lazy(() => import('./components/ai/FrontOfficeTab').then((m) => ({ default: m.FrontOfficeTab })));

const BoxScoreModal = lazy(() => import('./components/match/BoxScoreModal').then((m) => ({ default: m.BoxScoreModal })));
const LiveMatchModal = lazy(() => import('./components/match/LiveMatchModal').then((m) => ({ default: m.LiveMatchModal })));
const NarrativeModal = lazy(() => import('./components/ai/NarrativeModal').then((m) => ({ default: m.NarrativeModal })));
const PlayerProfileModal = lazy(() =>
  import('./components/cba/PlayerProfileModal').then((m) => ({ default: m.PlayerProfileModal }))
);
const SaveLoadModal = lazy(() => import('./components/shared/SaveLoadModal').then((m) => ({ default: m.SaveLoadModal })));
const ExpansionCenterModal = lazy(() =>
  import('./components/cba/ExpansionCenterModal').then((m) => ({ default: m.ExpansionCenterModal }))
);
const GmCareerReviewModal = lazy(() =>
  import('./components/ai/GmCareerReviewModal').then((m) => ({ default: m.GmCareerReviewModal }))
);
const DialogueRoomModal = lazy(() =>
  import('./components/ai/DialogueRoomModal').then((m) => ({ default: m.DialogueRoomModal }))
);
const DynastyCeremonyModal = lazy(() =>
  import('./components/analytics/DynastyCeremonyModal').then((m) => ({ default: m.DynastyCeremonyModal }))
);

function TabLoadingFallback() {
  return (
    <div className="panel" style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
      <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent-sky)' }}>
        NBA GM DESK LOADING...
      </div>
      <div style={{ fontSize: 12, marginTop: 6, color: 'var(--text-muted)' }}>
        화면 모듈을 불러오는 중입니다.
      </div>
    </div>
  );
}

interface NavGroup {
  title: string;
  items: { id: ActiveTab; label: string; icon: typeof Users }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: '프런트 데스크',
    items: [
      { id: 'home', label: '홈 대시보드', icon: Home },
      { id: 'inbox', label: '소식함', icon: Mail },
      { id: 'news', label: 'NBA 뉴스룸', icon: Newspaper },
      { id: 'locker', label: '라커룸 & 미디어', icon: MessageSquare },
    ],
  },
  {
    title: '선수단 & 경기',
    items: [
      { id: 'schedule', label: '일정 & 경기', icon: Calendar },
      { id: 'allstar', label: '올스타 위켄드', icon: Star },
      { id: 'roster', label: '로스터', icon: Users },
      { id: 'dev', label: 'G-리그 & 육성', icon: Dumbbell },
      { id: 'tactics', label: '전술 & 로테이션', icon: Sliders },
    ],
  },
  {
    title: '영입 & 자산',
    items: [
      { id: 'trade', label: '트레이드 & 바이아웃', icon: ArrowLeftRight },
      { id: 'fa', label: 'FA 시장', icon: UserPlus },
      { id: 'finance', label: '재정 & CBA', icon: DollarSign },
      { id: 'picks', label: '드래프트 픽', icon: Layers },
      { id: 'draft', label: '드래프트 & 오프시즌', icon: GraduationCap },
    ],
  },
  {
    title: '리그 & 구단',
    items: [
      { id: 'standings', label: '순위 & 플레이오프', icon: Trophy },
      { id: 'league', label: '파워랭킹 & 분석', icon: Globe },
      { id: 'archive', label: '어워드 & 명예의 전당', icon: Award },
      { id: 'office', label: '프런트 오피스', icon: Briefcase },
    ],
  },
];

const ALL_TABS = NAV_GROUPS.flatMap((g) => g.items);

export default function App() {
  const {
    userTeamId,
    teams,
    activeTab,
    setActiveTab,
    inbox,
    newsFeed,
    lockerRoom,
    deadlineMarket,
    deadlineCountdown,
    boardOfGovernors,
    openTradeDeadlineWarRoom,
    openBogOfficeEventCenter,
    refreshSaveMetas,
    profilePlayerId,
    openPlayerProfile,
    activeBoxScore,
    setActiveBoxScore,
    liveMatch,
    activeEvent,
    activeDialogue,
    activeCeremony,
    expansionModalOpen,
    careerReviewModalOpen,
    toast,
    clearToast,
  } = useGameStore();
  const [saveModalTab, setSaveModalTab] = useState<'saves' | 'settings' | 'godmode' | null>(null);

  const unreadCount = inbox.filter((m) => !m.read).length;
  const actionCount = inbox.filter((m) => m.requiresAction).length;
  const unreadNewsCount = newsFeed.articles.filter((a) => !a.read).length;
  const userTeam = teams.find((t) => t.id === userTeamId);
  const unhappyCount =
    userTeam?.players.filter(
      (p) => p.roleSatisfaction === 'unhappy' || p.roleSatisfaction === 'trade_request'
    ).length ?? 0;
  const lockerAlertCount = (lockerRoom?.activePressConference ? 1 : 0) + unhappyCount;
  const d2AlertActive = Boolean(deadlineCountdown?.autoTriggeredAtD2 && deadlineCountdown.hoursRemaining > 0);
  const openOfficeEvents = (boardOfGovernors?.officeEvents ?? []).filter((e) => e.status === 'open');
  const pendingOfficeEvent = openOfficeEvents.find((e) => e.userVote === null) ?? null;
  const tradeMarketAlertCount =
    inbox.filter((m) => m.tradeOffer && m.tradeOffer.status === 'pending').length +
    (deadlineMarket?.waiverWire.filter((w) => w.status === 'on_waivers').length ?? 0) +
    (deadlineMarket?.buyoutMarket.filter((b) => b.status === 'available').length ?? 0) +
    (d2AlertActive ? 1 : 0);

  useEffect(() => {
    refreshSaveMetas();
  }, [refreshSaveMetas]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clearToast(), 3200);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  return (
    <>
      {!userTeamId ? (
        <TeamSelect onOpenLoadModal={() => setSaveModalTab('saves')} />
      ) : (
        <div className="app-shell">
          <TopBar
            onOpenSaveModal={() => setSaveModalTab('saves')}
            onOpenSettingsModal={() => setSaveModalTab('settings')}
            onOpenGodModeModal={() => setSaveModalTab('godmode')}
          />

          {/* Compact Mobile/Narrow Tab Bar */}
          <nav className="tabbar-wrap mobile-only-nav" aria-label="Compact Navigation">
            <div className="tabbar">
              {ALL_TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  className={`tab-item ${activeTab === id ? 'active' : ''}`}
                  onClick={() => setActiveTab(id)}
                >
                  <Icon size={14} />
                  {label}
                  {id === 'inbox' && unreadCount > 0 && (
                    <span className={`badge ${actionCount > 0 ? 'badge-amber' : 'badge-sky'}`} style={{ padding: '0 5px', fontSize: 10 }}>
                      {unreadCount}
                    </span>
                  )}
                  {id === 'news' && unreadNewsCount > 0 && (
                    <span className="badge badge-sky" style={{ padding: '0 5px', fontSize: 10 }}>
                      {unreadNewsCount}
                    </span>
                  )}
                  {id === 'locker' && lockerAlertCount > 0 && (
                    <span className="badge badge-amber" style={{ padding: '0 5px', fontSize: 10 }}>
                      {lockerAlertCount}
                    </span>
                  )}
                  {id === 'trade' && tradeMarketAlertCount > 0 && (
                    <span className="badge badge-red" style={{ padding: '0 5px', fontSize: 10 }}>
                      {tradeMarketAlertCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </nav>

          {/* Desktop FM-Style Sidebar + Workspace */}
          <div className="workspace-shell">
            <aside className="sidebar" aria-label="Sidebar Navigation">
              {NAV_GROUPS.map((group) => (
                <div key={group.title} className="sidebar-group">
                  <div className="sidebar-group-title">{group.title}</div>
                  {group.items.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      id={`tab-${id}`}
                      className={`sidebar-item ${activeTab === id ? 'active' : ''}`}
                      onClick={() => setActiveTab(id)}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                        <Icon size={15} />
                        {label}
                      </span>
                      {id === 'inbox' && unreadCount > 0 && (
                        <span
                          className={`badge ${actionCount > 0 ? 'badge-amber' : 'badge-sky'}`}
                          style={{ padding: '1px 6px', fontSize: 10 }}
                        >
                          {unreadCount}
                        </span>
                      )}
                      {id === 'news' && unreadNewsCount > 0 && (
                        <span
                          className="badge badge-sky"
                          style={{ padding: '1px 6px', fontSize: 10 }}
                        >
                          {unreadNewsCount}
                        </span>
                      )}
                      {id === 'locker' && lockerAlertCount > 0 && (
                        <span
                          className={`badge ${lockerRoom?.activePressConference ? 'badge-red' : 'badge-amber'}`}
                          style={{ padding: '1px 6px', fontSize: 10 }}
                        >
                          {lockerAlertCount}
                        </span>
                      )}
                      {id === 'trade' && tradeMarketAlertCount > 0 && (
                        <span
                          className="badge badge-red"
                          style={{ padding: '1px 6px', fontSize: 10 }}
                        >
                          {tradeMarketAlertCount}
                        </span>
                      )}
                      {id === 'office' && openOfficeEvents.length > 0 && (
                        <span
                          className="badge badge-amber"
                          style={{ padding: '1px 6px', fontSize: 10 }}
                        >
                          {openOfficeEvents.length}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              ))}
            </aside>

            <main className="main-content">
              {d2AlertActive && activeTab !== 'trade' && deadlineCountdown && (
                <div
                  id="global-deadline-d2-banner"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 14,
                    padding: '10px 16px',
                    borderRadius: 12,
                    background:
                      'linear-gradient(90deg, rgba(232,23,75,0.24), rgba(245,158,11,0.14), rgba(15,23,42,0.94))',
                    border: '1px solid rgba(232,23,75,0.58)',
                    boxShadow: '0 8px 24px rgba(232,23,75,0.16)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="badge badge-red" style={{ fontWeight: 800 }}>
                      🚨 2월 트레이드 데드라인 D-2 자동 경보
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                      잔여 {deadlineCountdown.hoursRemaining}시간 · 시장 과열도 {deadlineCountdown.marketTemperature}° (
                      {deadlineCountdown.marketHeatLabel})
                    </span>
                    <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                      실시간 3파전 입찰전 워룸이 자동 가동·세이브 동기화 중입니다.
                    </span>
                  </div>
                  <button
                    id="btn-global-jump-d2-warroom"
                    className="btn btn-primary btn-sm"
                    style={{ background: '#e8174b', borderColor: '#fb7185' }}
                    onClick={() => openTradeDeadlineWarRoom()}
                  >
                    D-Day 48시간 워룸 입장 →
                  </button>
                </div>
              )}
              {pendingOfficeEvent && activeTab !== 'office' && (
                <div
                  id="global-office-event-vote-banner"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 14,
                    padding: '10px 16px',
                    borderRadius: 12,
                    background:
                      'linear-gradient(90deg, rgba(253,185,39,0.2), rgba(56,189,248,0.14), rgba(15,23,42,0.95))',
                    border: '1px solid rgba(253,185,39,0.56)',
                    boxShadow: '0 8px 24px rgba(253,185,39,0.14)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="badge badge-amber" style={{ fontWeight: 800 }}>
                      🏛️ NBA 사무국 긴급 이벤트 투표 ({openOfficeEvents.length}건)
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                      {pendingOfficeEvent.title}
                    </span>
                    <span className="badge badge-sky font-mono">
                      기준 {pendingOfficeEvent.threshold}/{pendingOfficeEvent.totalTeams}표 · 마감 {pendingOfficeEvent.deadlineDate}
                    </span>
                  </div>
                  <button
                    id="btn-global-jump-office-vote"
                    className="btn btn-primary btn-sm"
                    style={{
                      background: 'linear-gradient(90deg, #d97706, #fdb927)',
                      borderColor: '#fde68a',
                      color: '#0a0e1a',
                      fontWeight: 800,
                    }}
                    onClick={() => openBogOfficeEventCenter()}
                  >
                    사무국 투표장 입장 →
                  </button>
                </div>
              )}
              <Suspense fallback={<TabLoadingFallback />}>
                {activeTab === 'home' && <HomeTab />}
                {activeTab === 'inbox' && <InboxTab />}
                {activeTab === 'news' && <NewsTab />}
                {activeTab === 'locker' && <LockerRoomTab />}
                {activeTab === 'schedule' && <ScheduleTab />}
                {activeTab === 'allstar' && <AllStarTab />}
                {activeTab === 'standings' && <StandingsTab />}
                {activeTab === 'roster' && <RosterTab />}
                {activeTab === 'dev' && <DevelopmentTab />}
                {activeTab === 'trade' && <TradeTab />}
                {activeTab === 'tactics' && <TacticsTab />}
                {activeTab === 'finance' && <FinanceTab />}
                {activeTab === 'picks' && <PicksTab />}
                {activeTab === 'draft' && <OffseasonTab />}
                {activeTab === 'fa' && <FreeAgentsTab />}
                {activeTab === 'league' && <LeagueTab />}
                {activeTab === 'archive' && <ArchiveTab />}
                {activeTab === 'office' && <FrontOfficeTab />}
              </Suspense>
            </main>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {saveModalTab && <SaveLoadModal initialTab={saveModalTab} onClose={() => setSaveModalTab(null)} />}
        {expansionModalOpen && <ExpansionCenterModal />}
        {careerReviewModalOpen && <GmCareerReviewModal />}
        {liveMatch && <LiveMatchModal />}
        {activeBoxScore && <BoxScoreModal result={activeBoxScore} onClose={() => setActiveBoxScore(null)} />}
        {profilePlayerId && (
          <PlayerProfileModal playerId={profilePlayerId} onClose={() => openPlayerProfile(null)} />
        )}
        {activeEvent && <NarrativeModal event={activeEvent} />}
        {activeDialogue && <DialogueRoomModal />}
        {activeCeremony && <DynastyCeremonyModal key={activeCeremony.id} />}
      </Suspense>

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
