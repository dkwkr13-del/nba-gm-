import { MinutePlanner } from './MinutePlanner';
import { Sliders, Star } from 'lucide-react';
import { getLoadManagementLabel } from '../engine/medicalEngine';
import { useGameStore } from '../store/gameStore';
import type { TeamTactics } from '../types/game';
import { getOvrTier } from '../utils/format';

const OFFENSE_OPTIONS: { id: TeamTactics['offense']; name: string; desc: string }[] = [
  { id: 'balanced', name: '균형 공격', desc: '선수별 슛 성향과 주 득점 구역을 따릅니다.' },
  { id: 'pace_space', name: '페이스 & 스페이스', desc: '외곽 기회를 빨리 만듭니다. 낮은 확률의 3점과 패스 실수가 늘 수 있습니다.' },
  { id: 'motion', name: '모션 공격', desc: '패스로 오픈 슛을 만듭니다. 코트 위 다섯 명의 패스 능력과 체력이 중요합니다.' },
  { id: 'paint_attack', name: '페인트 공략', desc: '골밑과 자유투 기회가 늘어납니다. 수비가 모이면 마무리가 어려워집니다.' },
];

const DEFENSE_OPTIONS: { id: TeamTactics['defense']; name: string; desc: string }[] = [
  { id: 'man', name: '기본 맨투맨', desc: '개인 수비 능력을 살려 각자 한 명씩 맡습니다.' },
  { id: 'switch_all', name: '전원 스위치', desc: '외곽 슛을 견제합니다. 골밑에 작은 수비수가 남으면 실점과 파울 위험이 커집니다.' },
  { id: 'drop', name: '드롭 수비', desc: '체력이 남은 골밑 수비수가 림을 지킵니다. 중거리와 3점 공간을 내줘 슈터가 많은 팀에 취약합니다.' },
  { id: 'press', name: '전면 압박', desc: '턴오버를 유도합니다. 지치거나 압박이 풀리면 골밑과 자유투를 내주기 쉽습니다.' },
];

const PACE_OPTIONS: { id: TeamTactics['pace']; name: string; desc: string }[] = [
  { id: 'slow', name: '느리게', desc: '체력 안배' },
  { id: 'normal', name: '보통', desc: '기본 템포' },
  { id: 'fast', name: '빠르게', desc: '속공·체력 소모' },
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
    <div className="tc-layout">
      <MinutePlanner team={team}/>
      {/* Tactical Schemes */}
      <div className="panel" id="team-tactics">
        <div className="panel-header">
          <h2 className="panel-title">
            <Sliders size={17} color="#38bdf8" />
            팀 전술
          </h2>
          <span className="badge badge-amber">HC {team.coach.name} ({team.coach.archetype})</span>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              공격 방식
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
                  id={'tc-' + opt.id}
                  aria-pressed={tactics.offense === opt.id}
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
              수비 방식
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
                  id={'tc-' + opt.id}
                  aria-pressed={tactics.defense === opt.id}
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
              공격 속도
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
                  id={'tc-' + opt.id}
                  aria-pressed={tactics.pace === opt.id}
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
