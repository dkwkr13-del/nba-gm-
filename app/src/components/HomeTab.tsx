import { clubText } from './clubFeedback';
import { apronPay } from '../engine/financeBook';
import { outstandingQo } from '../engine/freeAgencyEngine';
import {NewsTicker} from './NewsTicker';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  DollarSign,
  FileText,
  Mail,
  Play,
  Sliders,
  Sparkles,
  Trophy,
  Tv,
  Wand2,
} from 'lucide-react';
import { sortConferenceStandings } from '../engine/playoffs';
import { getDaysUntilDeadline, getTradeDeadlineDate } from '../engine/tradeEngine';
import { type ActiveTab, useGameStore } from '../store/gameStore';
import { formatKoreanDate, formatMillions, getCapTier, getOvrTier } from '../utils/format';

export function HomeTab() {
  const {
    season,
    seasonStartYear,
    currentDate,
    gamePhase,
    cba,
    teams,
    freeAgents,
    userTeamId,
    schedule,
    recentResults,
    playerStats,
    playoffs,
    inbox,
    prepReviewed,
    leagueTrades,
    logs,
    setActiveTab,
    openInboxMessage,
    runAutoSeasonPrep,
    simNextUserGame,
    startLiveNextGame,
    advanceDays,
    deadlineMarket,
    setActiveBoxScore,
  } = useGameStore();

  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const stdPlayers = team.players.filter((p) => !p.isTwoWay);
  const twPlayers = team.players.filter((p) => p.isTwoWay);
  const healthyStarters = (team.starterIds ?? []).filter((id) => {
    const p = team.players.find((x) => x.id === id);
    return p && (!p.injury || p.injury.gamesOut <= 0);
  });

  const pendingActions = inbox.filter((m) => m.requiresAction);
  const unreadCount = inbox.filter((m) => !m.read).length;
  const injuredStarters = (team.starterIds ?? []).filter((id) => {
    const p = team.players.find((x) => x.id === id);
    return p?.injury && p.injury.gamesOut > 0;
  });

  // 6-step Season Prep Checklist
  const checklist: {
    id: string;
    label: string;
    detail: string;
    done: boolean;
    tab: ActiveTab;
  }[] = [
    {
      id: 'roster-size',
      label: '표준 로스터 13~15인 충족',
      detail: `현재 ${stdPlayers.length}/15명`,
      done: stdPlayers.length >= 13 && stdPlayers.length <= 15,
      tab: 'roster',
    },
    {
      id: 'starters',
      label: '건강한 스타팅 5 확정',
      detail: team.starterIds?.length === 5 ? `건강 주전 ${healthyStarters.length}/5명` : '미설정 (자동 기본값)',
      done: healthyStarters.length === 5,
      tab: 'tactics',
    },
    {
      id: 'tactics',
      label: '팀 공수 전술 시스템 설정',
      detail: team.tactics ? '커스텀/추천 적용됨' : '기본 밸런스 상태',
      done: Boolean(team.tactics),
      tab: 'tactics',
    },
    {
      id: 'tw-slots',
      label: '투웨이(TW) 슬롯 점검',
      detail: `${twPlayers.length}/3 슬롯 활용`,
      done: twPlayers.length >= 1,
      tab: 'fa',
    },
    {
      id: 'cba-check',
      label: '2026-27 CBA 캡·하드캡 확인',
      detail: `${formatMillions(team.payroll)} / ${team.hardCap ? `${team.hardCap} AP 하드캡` : '유연'}`,
      done: prepReviewed || apronPay(team) + outstandingQo(team,freeAgents) < cba.secondApron,
      tab: 'finance',
    },
    {
      id: 'owner-reply',
      label: '구단주 취임 서신 답변 완료',
      detail: pendingActions.length === 0 ? '답변 완료' : `답변 대기 ${pendingActions.length}건`,
      done: pendingActions.length === 0,
      tab: 'inbox',
    },
  ];
  const doneCount = checklist.filter((c) => c.done).length;
  const prepPct = Math.round((doneCount / checklist.length) * 100);

  // Next game
  const userGames = schedule.filter((g) => g.homeTeamId === team.id || g.awayTeamId === team.id);
  const nextGame = userGames.find((g) => !g.played) ?? null;
  const nextOpp = nextGame
    ? teams.find((t) => t.id === (nextGame.homeTeamId === team.id ? nextGame.awayTeamId : nextGame.homeTeamId))
    : null;

  const myAce = [...stdPlayers].sort((a, b) => b.ovr - a.ovr)[0];
  const oppAce = nextOpp ? [...nextOpp.players].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)[0] : null;

  // Conference standings snapshot around user team
  const confStandings = sortConferenceStandings(teams, team.conference);
  const myRankIdx = confStandings.findIndex((t) => t.id === team.id);
  const leader = confStandings[0];
  const snapshotIndices = new Set<number>([0]);
  for (let i = Math.max(0, myRankIdx - 2); i <= Math.min(confStandings.length - 1, myRankIdx + 2); i++) {
    snapshotIndices.add(i);
  }
  const standingsSnap = [...snapshotIndices].sort((a, b) => a - b).map((idx) => ({ rank: idx + 1, t: confStandings[idx] }));

  // Team Stat Leaders (season stats if games played, else ratings leaders)
  const myStats = Object.values(playerStats).filter((s) => s.teamId === team.id && s.gp > 0);
  const ptsLeader = [...myStats].sort((a, b) => b.pts / b.gp - a.pts / a.gp)[0];
  const rebLeader = [...myStats].sort((a, b) => b.reb / b.gp - a.reb / a.gp)[0];
  const astLeader = [...myStats].sort((a, b) => b.ast / b.gp - a.ast / a.gp)[0];

  const offLeader = [...stdPlayers].sort((a, b) => b.ratings.off - a.ratings.off)[0];
  const defLeader = [...stdPlayers].sort((a, b) => b.ratings.def - a.ratings.def)[0];
  const plyLeader = [...stdPlayers].sort((a, b) => b.ratings.ply - a.ratings.ply)[0];

  const cap = getCapTier(team.payroll, cba, apronPay(team) + outstandingQo(team, freeAgents));
  const capGaugePct = Math.min(100, (team.payroll / 250_000_000) * 100);
  const capColor =
    cap.tone === 'red'
      ? '#e8174b'
      : cap.tone === 'orange'
        ? '#f97316'
        : cap.tone === 'amber'
          ? '#f59e0b'
          : cap.tone === 'sky'
            ? '#38bdf8'
            : '#22c55e';

  // Urgent alerts list
  const urgentItems: { label: string; tone: 'red' | 'amber' | 'sky'; action: () => void; btnText: string }[] = [];
  if (pendingActions.length > 0) {
    urgentItems.push({
      label: `답변이 필요한 소식 ${pendingActions.length}건 (${clubText(pendingActions[0].subject)})`,
      tone: 'amber',
      action: () => openInboxMessage(pendingActions[0].id),
      btnText: '지금 답변',
    });
  }
  if (injuredStarters.length > 0) {
    urgentItems.push({
      label: `현재 스타팅 5 중 부상 결장자 ${injuredStarters.length}명 포함`,
      tone: 'red',
      action: () => setActiveTab('tactics'),
      btnText: '라인업 교체',
    });
  }
  const deadlineDays = getDaysUntilDeadline(currentDate, seasonStartYear);
  const deadlineDate = getTradeDeadlineDate(seasonStartYear);
  if (gamePhase === '정규시즌' && deadlineDays >= 0 && deadlineDays <= 7) {
    urgentItems.push({
      label: `🔥 트레이드 데드라인 D-${deadlineDays} (${deadlineDate}) — 워룸 & 셀러 패닉 활성화!`,
      tone: 'amber',
      action: () => setActiveTab('trade'),
      btnText: '워룸 입장',
    });
  }
  const activeWaiversCount = (deadlineMarket?.waiverWire ?? []).filter((w) => w.status === 'on_waivers').length;
  const availableBuyoutsCount = (deadlineMarket?.buyoutMarket ?? []).filter((b) => b.status === 'available').length;
  if (availableBuyoutsCount > 0) {
    urgentItems.push({
      label: `💼 포스트 데드라인 바이아웃 마켓 개장 — 영입 가능 베테랑 ${availableBuyoutsCount}명`,
      tone: 'sky',
      action: () => setActiveTab('trade'),
      btnText: '바이아웃 확인',
    });
  } else if (activeWaiversCount > 0) {
    urgentItems.push({
      label: `⚖️ 48시간 웨이버 와이어 공시 중 — ${activeWaiversCount}명 클레임 가능`,
      tone: 'sky',
      action: () => setActiveTab('trade'),
      btnText: '웨이버 확인',
    });
  }
  if (playoffs && playoffs.stage !== 'complete') {
    urgentItems.push({
      label: `${season} 플레이오프가 진행 중입니다!`,
      tone: 'sky',
      action: () => setActiveTab('standings'),
      btnText: '브래킷 보기',
    });
  } else if (playoffs?.stage === 'complete') {
    urgentItems.push({
      label: `시즌 종료! 차기 NBA 드래프트 로터리 & 오프시즌이 열렸습니다.`,
      tone: 'sky',
      action: () => setActiveTab('draft'),
      btnText: '오프시즌 이동',
    });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <NewsTicker/>
      {/* Urgent Decisions Bar */}
      {urgentItems.length > 0 && (
        <div className="urgent-bar" role="region" aria-label="긴급 결정 사항">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#fbbf24', fontSize: 12 }}>
            <AlertTriangle size={15} />
            긴급 결정 ({urgentItems.length})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flex: 1 }}>
            {urgentItems.map((u, idx) => (
              <div key={idx} className="urgent-pill">
                <span>{u.label}</span>
                <button className="btn btn-sm btn-primary" onClick={u.action}>
                  {u.btnText}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Season Prep Checklist Card (Preseason / Training Camp or Incomplete) */}
      {(gamePhase === '트레이닝 캠프' || gamePhase === '프리시즌' || doneCount < checklist.length) && (
        <div className="panel">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="panel-title">
                <Sparkles size={16} color="#fdb927" />
                {season} 시즌 준비 체크리스트 ({doneCount}/{checklist.length})
              </h2>
              <span className={`badge ${prepPct === 100 ? 'badge-green' : 'badge-sky'}`}>{prepPct}% 완료</span>
            </div>
            <button
              id="btn-auto-season-prep"
              className="btn btn-sm btn-sky"
              onClick={runAutoSeasonPrep}
              title="최적 스타팅 5와 감독 추천 전술을 원클릭으로 세팅합니다"
            >
              <Wand2 size={13} />
              수석 보좌관 자동 준비
            </button>
          </div>
          <div className="panel-body">
            <div className="progress-track" style={{ height: 6, marginBottom: 14 }}>
              <div className="progress-fill" style={{ width: `${prepPct}%` }} />
            </div>
            <div className="checklist-grid">
              {checklist.map((item) => (
                <button
                  key={item.id}
                  className={`checklist-item ${item.done ? 'done' : ''}`}
                  onClick={() => setActiveTab(item.tab)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {item.done ? (
                      <CheckCircle2 size={15} color="#4ade80" style={{ flexShrink: 0 }} />
                    ) : (
                      <Circle size={15} color="#64748b" style={{ flexShrink: 0 }} />
                    )}
                    <span style={{ fontWeight: 600, fontSize: 12.5 }}>{item.label}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', paddingLeft: 23 }}>{item.detail}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6-Widget Main Dashboard Grid */}
      <div className="home-grid">
        {/* Widget 1: Next Matchup */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">다음 경기 프리뷰</h3>
            {nextGame && (
              <span
                className={`badge ${
                  nextGame.isPreseason
                    ? 'badge-amber'
                    : nextGame.eventType === 'christmas'
                      ? 'event-badge-xmas'
                      : nextGame.eventType?.startsWith('nba_cup')
                        ? 'event-badge-cup'
                        : 'badge-sky'
                }`}
              >
                {nextGame.isPreseason
                  ? '프리시즌'
                  : nextGame.eventType === 'christmas'
                    ? '🎄 크리스마스'
                    : nextGame.eventType === 'opening_night'
                      ? '🌟 개막전'
                      : nextGame.eventType?.startsWith('nba_cup')
                        ? '🏆 NBA 컵'
                        : nextGame.eventType === 'mlk_day'
                          ? '🎖️ MLK 데이'
                          : '정규시즌'}{' '}
                · {formatKoreanDate(nextGame.date)}
              </span>
            )}
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {nextGame && nextOpp ? (
              <>
                <div className="matchup-box">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <div
                      className="team-monogram"
                      style={{ width: 32, height: 32, fontSize: 13, background: team.colors.primary, flexShrink: 0 }}
                    >
                      {team.abbr}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="font-display" style={{ fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {team.abbr} ({team.wins}-{team.losses})
                      </div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={`에이스: ${myAce?.name} (${myAce?.ovr})`}
                      >
                        {myAce?.name} ({myAce?.ovr})
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'center', flexShrink: 0 }}>
                    <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-muted)' }}>
                      {nextGame.homeTeamId === team.id ? 'VS' : '@'}
                    </div>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                      {nextGame.homeTeamId === team.id ? 'HOME' : 'AWAY'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, minWidth: 0 }}>
                    <div style={{ textAlign: 'right', minWidth: 0, flex: 1 }}>
                      <div className="font-display" style={{ fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {nextOpp.abbr} ({nextOpp.wins}-{nextOpp.losses})
                      </div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={`에이스: ${oppAce?.name} (${oppAce?.ovr})`}
                      >
                        {oppAce?.name} ({oppAce?.ovr})
                      </div>
                    </div>
                    <div
                      className="team-monogram"
                      style={{ width: 32, height: 32, fontSize: 13, background: nextOpp.colors.primary, flexShrink: 0 }}
                    >
                      {nextOpp.abbr}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  <button
                    id="btn-home-live-match"
                    className="btn btn-sm"
                    style={{
                      borderColor: 'rgba(253, 185, 39, 0.6)',
                      background: 'rgba(253, 185, 39, 0.16)',
                      color: '#fdb927',
                      fontWeight: 700,
                      justifyContent: 'center',
                      whiteSpace: 'nowrap',
                    }}
                    onClick={startLiveNextGame}
                  >
                    <Tv size={13} />
                    실시간 중계 지휘
                  </button>
                  <button
                    id="btn-home-sim-next"
                    className="btn btn-primary btn-sm"
                    style={{ justifyContent: 'center', whiteSpace: 'nowrap' }}
                    onClick={simNextUserGame}
                  >
                    <Play size={13} />
                    다음 경기 시뮬
                  </button>
                  <button
                    className="btn btn-sm"
                    style={{ justifyContent: 'center', whiteSpace: 'nowrap' }}
                    onClick={() => advanceDays(7)}
                  >
                    +7일 진행
                  </button>
                  <button
                    className="btn btn-sm"
                    style={{ justifyContent: 'center', whiteSpace: 'nowrap' }}
                    onClick={() => setActiveTab('tactics')}
                  >
                    <Sliders size={13} />
                    전술 점검
                  </button>
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                정규시즌 82경기가 모두 종료되었습니다. 플레이오프 또는 오프시즌 탭으로 이동하세요.
              </div>
            )}
          </div>
        </div>

        {/* Widget 2: Inbox Preview */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Mail size={16} color="#38bdf8" />
              소식함 ({unreadCount} 미열람)
            </h3>
            <button className="btn btn-sm" onClick={() => setActiveTab('inbox')}>
              전체 보기 <ArrowRight size={12} />
            </button>
          </div>
          <div className="panel-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {inbox.slice(0, 4).map((m) => (
              <button
                key={m.id}
                className={`inbox-mini-row ${!m.read ? 'unread' : ''}`}
                onClick={() => openInboxMessage(m.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  {!m.read && <span className="unread-dot" />}
                  <div style={{ minWidth: 0, textAlign: 'left' }}>
                    <div className="truncate-line" style={{ fontSize: 12.5, fontWeight: m.read ? 500 : 700 }}>
                      {clubText(m.subject)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {m.senderName} · {m.date}
                    </div>
                  </div>
                </div>
                {m.requiresAction && <span className="badge badge-amber">답변</span>}
              </button>
            ))}
          </div>
        </div>

        {/* Widget 3: Team Leaders */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Award size={16} color="#fdb927" />
              {myStats.length > 0 ? '우리 팀 시즌 리더' : '프리시즌 핵심 전력 리더'}
            </h3>
            <button className="btn btn-sm" onClick={() => setActiveTab('roster')}>
              로스터 <ArrowRight size={12} />
            </button>
          </div>
          <div className="panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {myStats.length > 0 ? (
              [
                { label: '득점 (PPG)', name: ptsLeader?.name, val: ptsLeader ? (ptsLeader.pts / ptsLeader.gp).toFixed(1) : '-' },
                { label: '리바운드 (RPG)', name: rebLeader?.name, val: rebLeader ? (rebLeader.reb / rebLeader.gp).toFixed(1) : '-' },
                { label: '어시스트 (APG)', name: astLeader?.name, val: astLeader ? (astLeader.ast / astLeader.gp).toFixed(1) : '-' },
              ].map((l) => (
                <div key={l.label} className="leader-mini-card">
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{l.label}</div>
                  <div className="font-display" style={{ fontSize: 26, fontWeight: 700, color: '#fdb927', margin: '4px 0 2px' }}>
                    {l.val}
                  </div>
                  <div className="truncate-line" style={{ fontSize: 12, fontWeight: 600 }}>
                    {l.name ?? '-'}
                  </div>
                </div>
              ))
            ) : (
              [
                { label: '최고 공격 (OFF)', name: offLeader?.name, val: offLeader?.ratings.off ?? '-' },
                { label: '최고 수비 (DEF)', name: defLeader?.name, val: defLeader?.ratings.def ?? '-' },
                { label: '최고 패스 (PLY)', name: plyLeader?.name, val: plyLeader?.ratings.ply ?? '-' },
              ].map((l) => (
                <div key={l.label} className="leader-mini-card">
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{l.label}</div>
                  <div className="font-display" style={{ fontSize: 26, fontWeight: 700, color: '#38bdf8', margin: '4px 0 2px' }}>
                    {l.val}
                  </div>
                  <div className="truncate-line" style={{ fontSize: 12, fontWeight: 600 }}>
                    {l.name ?? '-'}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Widget 4: Conference Standings Snapshot */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Trophy size={16} color="#fdb927" />
              {team.conference} 컨퍼런스 순위 (현재 {myRankIdx + 1}위)
            </h3>
            <button className="btn btn-sm" onClick={() => setActiveTab('standings')}>
              전체 순위 <ArrowRight size={12} />
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>팀</th>
                  <th>W-L</th>
                  <th>GB</th>
                  <th>OVR</th>
                </tr>
              </thead>
              <tbody>
                {standingsSnap.map(({ rank, t }) => {
                  const gb = rank === 1 ? '-' : (((leader.wins - t.wins) + (t.losses - leader.losses)) / 2).toFixed(1);
                  return (
                    <tr key={t.id} className={t.id === team.id ? 'row-selected' : ''}>
                      <td className="font-mono" style={{ color: rank <= 6 ? '#38bdf8' : rank <= 10 ? '#fbbf24' : 'var(--text-muted)' }}>
                        {rank}
                      </td>
                      <td>
                        <strong>{t.abbr}</strong> {t.id === team.id && <span className="badge badge-sky">MY</span>}
                      </td>
                      <td className="font-mono">
                        {t.wins}-{t.losses}
                      </td>
                      <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                        {gb}
                      </td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(t.teamOvr)}`}>{t.teamOvr}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Widget 5: 2026-27 CBA Finance Snapshot */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <DollarSign size={16} color="#4ade80" />
              재정 & CBA 요약
            </h3>
            <button className="btn btn-sm" onClick={() => setActiveTab('finance')}>
              재정 상세 <ArrowRight size={12} />
            </button>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>현재 총 페이롤</div>
                <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>
                  {formatMillions(team.payroll)}
                </div>
              </div>
              <span className={`badge badge-${cap.tone}`}>{cap.label}</span>
            </div>
            <div className="rating-bar-bg" style={{ height: 10 }}>
              <div className="rating-bar-fill" style={{ width: `${capGaugePct}%`, background: capColor }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
              <span>캡 {formatMillions(cba.salaryCap)}</span>
              <span>1st AP {formatMillions(cba.firstApron)}</span>
              <span>2nd AP {formatMillions(cba.secondApron)}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
              {cap.detail} · 데드캡 {formatMillions(team.deadCap)} · 2027 1R: <strong>{team.picks.firstRound['2027'] ?? 'Own 1R'}</strong>
            </div>
          </div>
        </div>

        {/* Widget 6: Recent Games & Logs */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">최근 경기 & 구단 동향</h3>
            <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {currentDate}
            </span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recentResults.slice(0, 3).map((r) => {
              const userIsHome = r.homeTeamId === team.id;
              const won = (userIsHome && r.homeScore > r.awayScore) || (!userIsHome && r.awayScore > r.homeScore);
              return (
                <div
                  key={r.gameId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '7px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-elevated)',
                    fontSize: 12.5,
                  }}
                >
                  <div>
                    <span className={`badge ${won ? 'badge-green' : 'badge-red'}`} style={{ marginRight: 6 }}>
                      {won ? 'W' : 'L'}
                    </span>
                    <strong>
                      {r.awayTeamId} {r.awayScore} - {r.homeScore} {r.homeTeamId}
                    </strong>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>{r.date}</span>
                  </div>
                  <button className="btn btn-sm" onClick={() => setActiveBoxScore(r)}>
                    <FileText size={12} />
                    박스
                  </button>
                </div>
              );
            })}

            {recentResults.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>
                아직 경기 기록이 없습니다. 상단 [다음 경기] 버튼으로 프리시즌을 시작하세요.
              </div>
            )}

            {leagueTrades.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(253, 185, 39, 0.08)',
                  border: '1px solid rgba(253, 185, 39, 0.28)',
                  fontSize: 12,
                }}
              >
                <div className="truncate-line" style={{ minWidth: 0 }}>
                  <span className="badge badge-amber" style={{ marginRight: 6 }}>
                    {leagueTrades[0].isMultiTeam ? `${leagueTrades[0].teams.length}팀 빅딜` : '리그 트레이드'}
                  </span>
                  <strong>{leagueTrades[0].headline}</strong>
                </div>
                <button className="btn btn-sm" style={{ flexShrink: 0 }} onClick={() => setActiveTab('trade')}>
                  히스토리
                </button>
              </div>
            )}

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {logs.slice(0, 3).map((l) => (
                <div key={l.id} className="truncate-line" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  <span className="font-mono" style={{ color: 'var(--text-muted)', marginRight: 6 }}>
                    {l.date}
                  </span>
                  {clubText(l.message)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
