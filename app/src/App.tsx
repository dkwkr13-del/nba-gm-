import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Briefcase,
  Calendar,
  DollarSign,
  Globe,
  GraduationCap,
  Layers,
  Sliders,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { BoxScoreModal } from './components/BoxScoreModal';
import { FinanceTab } from './components/FinanceTab';
import { FreeAgentsTab } from './components/FreeAgentsTab';
import { FrontOfficeTab } from './components/FrontOfficeTab';
import { LeagueTab } from './components/LeagueTab';
import { NarrativeModal } from './components/NarrativeModal';
import { OffseasonTab } from './components/OffseasonTab';
import { PicksTab } from './components/PicksTab';
import { RosterTab } from './components/RosterTab';
import { SaveLoadModal } from './components/SaveLoadModal';
import { ScheduleTab } from './components/ScheduleTab';
import { StandingsTab } from './components/StandingsTab';
import { TacticsTab } from './components/TacticsTab';
import { TeamSelect } from './components/TeamSelect';
import { TopBar } from './components/TopBar';
import { TradeTab } from './components/TradeTab';
import { type ActiveTab, useGameStore } from './store/gameStore';

const TABS: { id: ActiveTab; label: string; icon: typeof Users }[] = [
  { id: 'schedule', label: '일정 & 경기', icon: Calendar },
  { id: 'standings', label: '순위 & 플레이오프', icon: Trophy },
  { id: 'roster', label: '로스터', icon: Users },
  { id: 'trade', label: '트레이드', icon: ArrowLeftRight },
  { id: 'tactics', label: '전술 & 로테이션', icon: Sliders },
  { id: 'finance', label: '재정 & CBA', icon: DollarSign },
  { id: 'picks', label: '드래프트 픽', icon: Layers },
  { id: 'draft', label: '드래프트 & 오프시즌', icon: GraduationCap },
  { id: 'fa', label: 'FA 시장', icon: UserPlus },
  { id: 'league', label: '리그 현황', icon: Globe },
  { id: 'office', label: '프런트 오피스', icon: Briefcase },
];

export default function App() {
  const {
    userTeamId,
    activeTab,
    setActiveTab,
    refreshSaveMetas,
    activeBoxScore,
    setActiveBoxScore,
    activeEvent,
    toast,
    clearToast,
  } = useGameStore();
  const [showSaveModal, setShowSaveModal] = useState(false);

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
          <nav className="tabbar-wrap" aria-label="Main Navigation">
            <div className="tabbar">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  id={`tab-${id}`}
                  className={`tab-item ${activeTab === id ? 'active' : ''}`}
                  onClick={() => setActiveTab(id)}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>
          </nav>
          <main className="main-content">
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
            {activeTab === 'office' && <FrontOfficeTab />}
          </main>
        </div>
      )}

      {showSaveModal && <SaveLoadModal onClose={() => setShowSaveModal(false)} />}
      {activeBoxScore && <BoxScoreModal result={activeBoxScore} onClose={() => setActiveBoxScore(null)} />}
      {activeEvent && <NarrativeModal event={activeEvent} />}

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
