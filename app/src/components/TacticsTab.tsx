import { Sliders, Star } from 'lucide-react';
import { getLoadManagementLabel } from '../engine/medicalEngine';
import { useGameStore } from '../store/gameStore';
import type { TeamTactics } from '../types/game';
import { getOvrTier } from '../utils/format';

const OFFENSE_OPTIONS: { id: TeamTactics['offense']; name: string; desc: string }[] = [
  { id: 'balanced', name: '밸런스 오펜스 (Balanced)', desc: '안정적인 하프코트 균형 공격 (보정 없음)' },
  { id: 'pace_space', name: '페이스 & 스페이스 (Pace & Space)', desc: '공격 +1.4, 템포 ↑ / 수비 -0.7' },
  { id: 'motion', name: '모션 오펜스 (Motion)', desc: '볼 무브먼트 중심, 공격 +0.9, 수비 +0.2' },
  { id: 'paint_attack', name: '페인트 어택 (Paint Attack)', desc: '림 공략 극대화, 공격 +1.0, 템포 ↓' },
];

const DEFENSE_OPTIONS: { id: TeamTactics['defense']; name: string; desc: string }[] = [
  { id: 'man', name: '기본 맨투맨 (Man-to-Man)', desc: '표준 대인 수비 (보정 없음)' },
  { id: 'switch_all', name: '스위치 올 (Switch Everything)', desc: '외곽 스위치 수비, 수비 +1.2' },
  { id: 'drop', name: '드롭 커버리지 (Drop Coverage)', desc: '림 프로텍팅 집중, 수비 +0.8, 템포 ↓' },
  { id: 'press', name: '풀코트 프레스 (Full-Court Press)', desc: '강한 압박, 수비 +1.5, 템포 ↑ / 공격 -0.5' },
];

const PACE_OPTIONS: { id: TeamTactics['pace']; name: string; desc: string }[] = [
  { id: 'slow', name: '느림 (Slow)', desc: '하프코트 지공 (-3.0 포제션)' },
  { id: 'normal', name: '보통 (Normal)', desc: '리그 평균 템포' },
  { id: 'fast', name: '빠름 (Fast)', desc: '속공·전환 공격 극대화 (+3.0 포제션)' },
];

export function TacticsTab() {
  const { teams, userTeamId, updateTactics, toggleStarter } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const tactics: TeamTactics = team.tactics ?? { offense: 'balanced', defense: 'man', pace: 'normal' };
  const standardPlayers = [...team.players]
    .filter((p) => !p.isTwoWay)
    .sort((a, b) => b.ovr - a.ovr);

  const starterIds =
    team.starterIds && team.starterIds.length > 0
      ? team.starterIds
      : standardPlayers.slice(0, 5).map((p) => p.id);

  const starters = standardPlayers.filter((p) => starterIds.includes(p.id));
  const startersAvgOvr =
    starters.length > 0 ? (starters.reduce((a, p) => a + p.ovr, 0) / starters.length).toFixed(1) : '-';

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(340px, 0.82fr) minmax(0, 1.48fr)', gap: 18, alignItems: 'start' }}>
      {/* Tactical Schemes */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Sliders size={17} color="#38bdf8" />
            팀 전술 설정 (경기 엔진 실시간 반영)
          </h2>
          <span className="badge badge-amber">HC {team.coach.name} ({team.coach.archetype})</span>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              공격 시스템 (OFFENSIVE SCHEME)
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {OFFENSE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  className="pick-round-box"
                  style={{
                    textAlign: 'left',
                    borderColor: tactics.offense === opt.id ? 'var(--accent-red)' : 'var(--border-subtle)',
                    background: tactics.offense === opt.id ? 'rgba(232, 23, 75, 0.12)' : 'var(--bg-elevated)',
                  }}
                  onClick={() => updateTactics({ ...tactics, offense: opt.id })}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{opt.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              수비 시스템 (DEFENSIVE SCHEME)
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {DEFENSE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  className="pick-round-box"
                  style={{
                    textAlign: 'left',
                    borderColor: tactics.defense === opt.id ? 'var(--accent-sky)' : 'var(--border-subtle)',
                    background: tactics.defense === opt.id ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-elevated)',
                  }}
                  onClick={() => updateTactics({ ...tactics, defense: opt.id })}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{opt.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              경기 템포 (PACE)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {PACE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  className="pick-round-box"
                  style={{
                    textAlign: 'center',
                    borderColor: tactics.pace === opt.id ? 'var(--accent-gold)' : 'var(--border-subtle)',
                    background: tactics.pace === opt.id ? 'rgba(253, 185, 39, 0.14)' : 'var(--bg-elevated)',
                  }}
                  onClick={() => updateTactics({ ...tactics, pace: opt.id })}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{opt.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Starting 5 Rotation Manager */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Star size={17} color="#fdb927" />
            스타팅 5 라인업 관리 ({starters.length} / 5)
          </h2>
          <span className="badge badge-sky">스타팅 평균 OVR {startersAvgOvr}</span>
        </div>
        <div className="table-wrap">
          <table className="data-table tactics-rot-table">
            <thead>
              <tr>
                <th>역할</th>
                <th>선수명</th>
                <th>POS</th>
                <th>OVR</th>
                <th>피로도</th>
                <th>상태 / 관리</th>
                <th>전환</th>
              </tr>
            </thead>
            <tbody>
              {standardPlayers.map((p) => {
                const isStarter = starterIds.includes(p.id);
                const fat = Math.round(p.fatigue ?? 0);
                const fatColor = fat >= 75 ? '#e8174b' : fat >= 48 ? '#fdb927' : '#4ade80';
                const plan = p.loadManagement ?? 'normal';
                return (
                  <tr key={p.id} className={isStarter ? 'row-selected' : ''}>
                    <td>
                      <span className={`badge ${isStarter ? 'badge-amber' : 'badge-muted'}`}>
                        {isStarter ? '주전' : '벤치'}
                      </span>
                    </td>
                    <td>
                      <strong style={{ whiteSpace: 'nowrap' }}>{p.name}</strong>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{p.pos}</td>
                    <td>
                      <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <div className="rating-bar-bg" style={{ width: 30, height: 6 }}>
                          <div className="rating-bar-fill" style={{ width: `${Math.max(4, fat)}%`, background: fatColor }} />
                        </div>
                        <span className="font-mono" style={{ fontSize: 11, color: fatColor, fontWeight: 700 }}>
                          {fat}%
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {p.injury ? (
                          <span className="badge badge-red">결장 {p.injury.gamesOut}G</span>
                        ) : plan !== 'normal' ? (
                          <span className="badge badge-sky">{getLoadManagementLabel(plan)}</span>
                        ) : (p.minuteCapGames ?? 0) > 0 ? (
                          <span className="badge badge-amber">복귀 24분 ({p.minuteCapGames}G)</span>
                        ) : (
                          <span className="badge badge-green">가용</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <button
                        className={`btn btn-sm ${isStarter ? '' : 'btn-sky'}`}
                        style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}
                        onClick={() => toggleStarter(p.id)}
                      >
                        {isStarter ? '벤치로' : '주전'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
