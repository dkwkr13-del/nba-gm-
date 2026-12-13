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
  Newspaper,
  MessageSquare,
  Sliders,
  Star,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { inactive } from './engine/employment';
import { TeamSelect } from './components/TeamSelect';
import { SeasonProgress } from './components/SeasonProgress';
import { TopBar } from './components/TopBar';
import { type ActiveTab, useGameStore } from './store/gameStore';
import { watchSlots } from './store/saveLoad';
import { replaceSlot } from './store/saveFile';

// Tab-level & modal-level code splitting for fast initial load
const HomeTab = lazy(() => import('./components/HomeTab').then((m) => ({ default: m.HomeTab })));
const InboxTab = lazy(() => import('./components/InboxTab').then((m) => ({ default: m.InboxTab })));
const LockerRoomTab = lazy(() => import('./components/LockerRoomTab').then((m) => ({ default: m.LockerRoomTab })));
const ScheduleTab = lazy(() => import('./components/ScheduleTab').then((m) => ({ default: m.ScheduleTab })));
const AllStarTab = lazy(() => import('./components/AllStarTab').then((m) => ({ default: m.AllStarTab })));
const DevelopmentTab = lazy(() => import('./components/DevelopmentTab').then((m) => ({ default: m.DevelopmentTab })));
const StandingsTab = lazy(() => import('./components/StandingsTab').then((m) => ({ default: m.StandingsTab })));
const RosterTab = lazy(() => import('./components/RosterTab').then((m) => ({ default: m.RosterTab })));
const NewsDesk = lazy(() => import('./components/NewsDesk').then(m=>({default:m.NewsDesk})));
const TradeTab = lazy(() => import('./components/TradeTab').then((m) => ({ default: m.TradeTab })));
const TacticsTab = lazy(() => import('./components/TacticsTab').then((m) => ({ default: m.TacticsTab })));
const FinanceTab = lazy(() => import('./components/FinanceTab').then((m) => ({ default: m.FinanceTab })));
const PicksTab = lazy(() => import('./components/PicksTab').then((m) => ({ default: m.PicksTab })));
const OffseasonTab = lazy(() => import('./components/OffseasonTab').then((m) => ({ default: m.OffseasonTab })));
const FreeAgentsTab = lazy(() => import('./components/FreeAgentsTab').then((m) => ({ default: m.FreeAgentsTab })));
const LeagueTab = lazy(() => import('./components/LeagueTab').then((m) => ({ default: m.LeagueTab })));
const ArchiveTab = lazy(() => import('./components/ArchiveTab').then((m) => ({ default: m.ArchiveTab })));
const TourStart = import.meta.env.MODE === 'tour' ? lazy(() => import('./components/TourStart')) : null;
const CareerWaiting = lazy(() => import('./components/CareerDesk').then(m=>({default:m.CareerWaiting})));
const FrontOfficeTab = lazy(() => import('./components/FrontOfficeTab').then((m) => ({ default: m.FrontOfficeTab })));

const BoxScoreModal = lazy(() => import('./components/BoxScoreModal').then((m) => ({ default: m.BoxScoreModal })));
const LiveMatchModal = lazy(() => import('./components/LiveMatchModal').then((m) => ({ default: m.LiveMatchModal })));
const NarrativeModal = lazy(() => import('./components/NarrativeModal').then((m) => ({ default: m.NarrativeModal })));
const PlayerProfileModal = lazy(() =>
  import('./components/PlayerProfileModal').then((m) => ({ default: m.PlayerProfileModal }))
);
const SaveLoadModal = lazy(() => import('./components/SaveLoadModal').then((m) => ({ default: m.SaveLoadModal })));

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
      { id: 'news', label: '뉴스·정보망', icon: Newspaper },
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
    jobs,
    newsArrival,
    teams,
    activeTab,
    setActiveTab,
    inbox,
    lockerRoom,
    deadlineMarket,
    refreshSaveMetas,
    profilePlayerId,
    openPlayerProfile,
    activeBoxScore,
    setActiveBoxScore,
    liveMatch,
    activeEvent,
    toast,
    clearToast,
  } = useGameStore();
  const [showSaveModal, setShowSaveModal] = useState(false);
  // 기사를 눌러 들어온 동안만 유지한다. 저장 복원이나 다음 일반 FA 방문에 승계하지 않는다.
  const [marketStory, setMarketStory] = useState<string>();
  if (marketStory && activeTab !== 'fa') setMarketStory(undefined);

  const unreadCount = inbox.filter((m) => !m.read).length;
  const actionCount = inbox.filter((m) => m.requiresAction).length;
  const userTeam = teams.find((t) => t.id === userTeamId);
  const unhappyCount =
    userTeam?.players.filter(
      (p) => p.roleSatisfaction === 'unhappy' || p.roleSatisfaction === 'trade_request'
    ).length ?? 0;
  const lockerAlertCount = (lockerRoom?.activePressConference ? 1 : 0) + unhappyCount;
  const tradeMarketAlertCount =
    inbox.filter((m) => m.tradeOffer && m.tradeOffer.status === 'pending').length +
    (deadlineMarket?.waiverWire.filter((w) => w.status === 'on_waivers').length ?? 0) +
    (deadlineMarket?.buyoutMarket.filter((b) => b.status === 'available').length ?? 0);

  useEffect(() => {
    void refreshSaveMetas();
    return watchSlots((id, meta) => {
      useGameStore.setState((state) => ({ saveMetas: replaceSlot(state.saveMetas, id, meta) }));
    });
  }, [refreshSaveMetas]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clearToast(), 3200);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  return (
    <>
      {!userTeamId ? (
        TourStart ? <Suspense fallback={<TabLoadingFallback />}>
          <TourStart onOpenLoadModal={() => setShowSaveModal(true)} />
        </Suspense> : <TeamSelect onOpenLoadModal={() => setShowSaveModal(true)} />
      ) : inactive({jobs}) ? (
        <Suspense fallback={<TabLoadingFallback />}><CareerWaiting onSave={()=>setShowSaveModal(true)}/></Suspense>
      ) : (
        <div className="app-shell">
          <TopBar onOpenSaveModal={() => setShowSaveModal(true)} />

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
                    </button>
                  ))}
                </div>
              ))}
            </aside>

            <main className="main-content">
              <Suspense fallback={<TabLoadingFallback />}>
                {activeTab === 'home' && <HomeTab />}
                {activeTab === 'inbox' && <InboxTab />}
                {activeTab === 'news' && <NewsDesk key={newsArrival} openMarket={(id) => {
                  setActiveTab('fa');
                  setMarketStory(id);
                }} />}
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
                {activeTab === 'fa' && <FreeAgentsTab storyId={marketStory} />}
                {activeTab === 'league' && <LeagueTab />}
                {activeTab === 'archive' && <ArchiveTab />}
                {activeTab === 'office' && <FrontOfficeTab />}
              </Suspense>
            </main>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {showSaveModal && <SaveLoadModal onClose={() => setShowSaveModal(false)} />}
        {liveMatch && <LiveMatchModal />}
        {activeBoxScore && <BoxScoreModal result={activeBoxScore} onClose={() => setActiveBoxScore(null)} />}
        {profilePlayerId && (
          <PlayerProfileModal playerId={profilePlayerId} onClose={() => openPlayerProfile(null)} />
        )}
        {activeEvent && <NarrativeModal event={activeEvent} />}
      </Suspense>

      <SeasonProgress />
      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
