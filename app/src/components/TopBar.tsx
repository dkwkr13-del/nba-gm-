import { apronPay } from '../engine/financeBook';
import { outstandingQo } from '../engine/freeAgencyEngine';
import { TeamLogo } from './TeamLogo';
import { Calendar, FastForward, LogOut, Mail, Play, Save } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { getSeasonCalendarMeta } from '../engine/schedule';
import { addDaysIso, formatKoreanDate, formatMillionsShort, getCapTier } from '../utils/format';

interface TopBarProps {
  onOpenSaveModal: () => void;
}

export function TopBar({ onOpenSaveModal }: TopBarProps) {
  const {
    season,
    currentDate,
    gamePhase,
    playoffs, offseason, freeAgency,
    cba,
    userTeamId,
    teams,
    freeAgents,
    inbox,
    simNextUserGame,
    advanceDays,
    setActiveTab,
    returnToTeamSelect,
  } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const cap = getCapTier(team.payroll, cba, apronPay(team) + outstandingQo(team, freeAgents));
  const unreadCount = inbox.filter((m) => !m.read).length;
  const pendingCount = inbox.filter((m) => m.requiresAction).length;
  const startYear = Number(season.slice(0, 4)) || 2026;
  const {regularSeasonEndDate,tradeDeadlineDate}=getSeasonCalendarMeta(startYear);
  const shortDate=(date:string)=>Number(date.slice(5,7))+'.'+Number(date.slice(8));
  const daysFromStart = Math.max(
    0,
    Math.round(
      (new Date(currentDate + 'T12:00:00Z').getTime() - new Date(`${startYear}-10-01T12:00:00Z`).getTime()) /
        86_400_000
    )
  );
  const progressPct = Math.min(100, Math.max(3, (daysFromStart / 260) * 100));

  return (
    <header className="topbar">
      <div className="topbar-row">
        <div className="topbar-brand">
          <div
            className="team-monogram"
            style={{ width: 38, height: 38, fontSize: 16, background: team.colors.primary }}
          >
            <TeamLogo abbr={team.abbr} />
          </div>
          <div>
            <div className="topbar-team-name">{team.name}</div>
            <div className="topbar-season">
              {season} NBA · {team.conference} · {team.gm.direction}
            </div>
          </div>
        </div>

        <div className="topbar-stats">
          <div className="stat-chip">
            <Calendar size={13} color="#38bdf8" />
            <span className="font-mono">{formatKoreanDate(currentDate)}</span>
            <span className="badge badge-sky">{gamePhase}</span>
          </div>
          <div className="stat-chip">
            <span style={{ color: 'var(--text-muted)' }}>팀 OVR</span>
            <strong className="font-mono" style={{ color: 'var(--accent-gold)' }}>
              {team.teamOvr}
            </strong>
            <span style={{ color: 'var(--text-muted)' }}>|</span>
            <span className="font-mono">
              {team.wins}승 {team.losses}패
            </span>
          </div>
          <div className="stat-chip">
            <span style={{ color: 'var(--text-muted)' }}>페이롤</span>
            <strong className="font-mono">{formatMillionsShort(team.payroll)}</strong>
            <span className={`badge badge-${cap.tone}`}>{cap.label}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            id="btn-top-inbox"
            className={`btn btn-sm ${pendingCount > 0 ? 'btn-sky' : ''}`}
            onClick={() => setActiveTab('inbox')}
            title="구단 소식함 열기"
          >
            <Mail size={13} />
            소식함
            {(unreadCount > 0 || pendingCount > 0) && (
              <span className={`badge ${pendingCount > 0 ? 'badge-amber' : 'badge-sky'}`} style={{ padding: '0 6px', fontSize: 10 }}>
                {unreadCount}
              </span>
            )}
          </button>
          {playoffs || offseason || freeAgency ? <>
            <button id="btn-top-phase" className="btn btn-sm btn-primary"
              onClick={()=>setActiveTab(freeAgency?'fa':offseason || playoffs?.stage==='complete'?'draft':'standings')}>
              <Play size={13}/>{freeAgency?'FA 시장':offseason || playoffs?.stage==='complete'?'드래프트':'플레이오프'}
            </button>
            {!offseason && !freeAgency && playoffs?.stage!=='complete' &&
              <button className="btn btn-sm" onClick={()=>setActiveTab('draft')}>워크아웃</button>}
          </> : <>
          <button
            id="btn-top-next-game"
            className="btn btn-sm btn-primary"
            onClick={simNextUserGame}
            title="내 팀 다음 경기까지 시뮬레이션"
          >
            <Play size={13} />
            다음 경기
          </button>
          <button
            id="btn-top-advance-7d"
            className="btn btn-sm"
            onClick={() => advanceDays(7)}
            title="7일 일괄 시뮬레이션"
          >
            <FastForward size={13} />
            +7일
          </button>
          </>}
          <button id="btn-open-save" className="btn btn-sm" onClick={onOpenSaveModal}>
            <Save size={13} />
            세이브
          </button>
          <button
            id="btn-change-team"
            className="btn btn-sm"
            onClick={returnToTeamSelect}
            title="팀 선택 화면으로"
          >
            <LogOut size={13} />
            {import.meta.env.MODE==='tour'?'장면 선택':'팀 변경'}
          </button>
        </div>
      </div>

      <div className="season-progress-bar">
        <span>[캠프 10.1]</span>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
        <span>[프리시즌 10.6] · [개막 10.20] · [데드라인 {shortDate(tradeDeadlineDate)}] · [플레이인 {shortDate(addDaysIso(playoffs?.opening??regularSeasonEndDate,2))}]</span>
      </div>
    </header>
  );
}
