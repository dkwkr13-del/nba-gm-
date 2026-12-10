import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Briefcase,
  Calendar,
  DollarSign,
  Globe,
  GraduationCap,
  Home,
  Layers,
  Mail,
  Sliders,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { ArchiveTab } from './components/ArchiveTab';
import { BoxScoreModal } from './components/BoxScoreModal';
import { FinanceTab } from './components/FinanceTab';
import { FreeAgentsTab } from './components/FreeAgentsTab';
import { FrontOfficeTab } from './components/FrontOfficeTab';
import { HomeTab } from './components/HomeTab';
import { InboxTab } from './components/InboxTab';
import { LeagueTab } from './components/LeagueTab';
import { LiveMatchModal } from './components/LiveMatchModal';
import { NarrativeModal } from './components/NarrativeModal';
import { OffseasonTab } from './components/OffseasonTab';
import { PicksTab } from './components/PicksTab';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { RosterTab } from './components/RosterTab';
import { SaveLoadModal } from './components/SaveLoadModal';
import { ScheduleTab } from './components/ScheduleTab';
import { StandingsTab } from './components/StandingsTab';
import { TacticsTab } from './components/TacticsTab';
import { TeamSelect } from './components/TeamSelect';
import { TopBar } from './components/TopBar';
import { TradeTab } from './components/TradeTab';
import { type ActiveTab, useGameStore } from './store/gameStore';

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
    ],
  },
  {
    title: '선수단 & 경기',
    items: [
      { id: 'schedule', label: '일정 & 경기', icon: Calendar },
      { id: 'roster', label: '로스터', icon: Users },
      { id: 'tactics', label: '전술 & 로테이션', icon: Sliders },
    ],
  },
  {
    title: '영입 & 자산',
    items: [
      { id: 'trade', label: '트레이드', icon: ArrowLeftRight },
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
      { id: 'archive', label: '어워드 & 명예의 전당', icon: Award },
      { id: 'league', label: '리그 현황', icon: Globe },
      { id: 'office', label: '프런트 오피스', icon: Briefcase },
    ],
  },
];

const ALL_TABS = NAV_GROUPS.flatMap((g) => g.items);

export default function App() {
  const {
    userTeamId,
    activeTab,
    setActiveTab,
    inbox,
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

  const unreadCount = inbox.filter((m) => !m.read).length;
  const actionCount = inbox.filter((m) => m.requiresAction).length;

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
        <TeamSelect onOpenLoadModal={() => setShowSaveModal(true)} />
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
                    </button>
                  ))}
                </div>
              ))}
            </aside>

            <main className="main-content">
              {activeTab === 'home' && <HomeTab />}
              {activeTab === 'inbox' && <InboxTab />}
              {activeTab === 'schedule' && <ScheduleTab />}
              {activeTab === 'standings' && <StandingsTab />}
              {activeTab === 'roster' && <RosterTab />}
              {activeTab === 'trade' && <TradeTab />}
              {activeTab === 'tactics' && <TacticsTab />}
              {activeTab === 'finance' && <FinanceTab />}
              {activeTab === 'picks' && <PicksTab />}
              {activeTab === 'draft' && <OffseasonTab />}
              {activeTab === 'fa' && <FreeAgentsTab />}
              {activeTab === 'league' && <LeagueTab />}
              {activeTab === 'archive' && <ArchiveTab />}
              {activeTab === 'office' && <FrontOfficeTab />}
            </main>
          </div>
        </div>
      )}

      {showSaveModal && <SaveLoadModal onClose={() => setShowSaveModal(false)} />}
      {liveMatch && <LiveMatchModal />}
      {activeBoxScore && <BoxScoreModal result={activeBoxScore} onClose={() => setActiveBoxScore(null)} />}
      {profilePlayerId && (
        <PlayerProfileModal playerId={profilePlayerId} onClose={() => openPlayerProfile(null)} />
      )}
      {activeEvent && <NarrativeModal event={activeEvent} />}

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
