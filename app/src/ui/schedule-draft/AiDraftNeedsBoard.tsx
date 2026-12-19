import { useMemo, useState } from 'react';
import { AlertTriangle, BrainCircuit, ShieldAlert, Sparkles, Target } from 'lucide-react';
import {
  buildAiMockDraftBoard,
  evaluateTeamDraftProfile,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';

export function AiDraftNeedsBoard() {
  const { teams, userTeamId, offseason, upcomingDraftClass, scouting, seasonStartYear } = useGameStore();
  const [boardLimit, setBoardLimit] = useState<14 | 30>(14);

  const draftYear = offseason?.draftYear ?? seasonStartYear + 1;
  const activeProspects = offseason ? offseason.availableProspects : upcomingDraftClass;

  const userTeam = useMemo(
    () => teams.find((t) => t.id === userTeamId) ?? null,
    [teams, userTeamId]
  );

  const userProfile = useMemo(
    () => (userTeam ? evaluateTeamDraftProfile(userTeam) : null),
    [userTeam]
  );

  const mockBoard = useMemo(
    () =>
      buildAiMockDraftBoard({
        teams,
        prospects: activeProspects,
        pickSlots: offseason?.pickSlots,
        userTeamId,
        bigBoardIds: scouting?.bigBoardIds ?? [],
        limit: boardLimit,
      }),
    [teams, activeProspects, offseason?.pickSlots, userTeamId, scouting?.bigBoardIds, boardLimit]
  );

  const threatList = useMemo(
    () => mockBoard.filter((m) => m.threatToUserBigBoard || m.tradeUpThreatNote),
    [mockBoard]
  );

  const stanceBadge = (stance: 'rebuilding' | 'contender' | 'balanced') => {
    if (stance === 'rebuilding') return { cls: 'badge-sky', text: '리빌딩 (BPA)' };
    if (stance === 'contender') return { cls: 'badge-amber', text: '컨텐더 (니즈)' };
    return { cls: 'badge-muted', text: '균형형' };
  };

  return (
    <div id="draft-ai-bpa-needs-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Team Stance & Threat Summary Strip */}
      <div
        className="panel"
        style={{
          borderTop: '3px solid #38bdf8',
          background: 'linear-gradient(155deg, rgba(56, 189, 248, 0.08), rgba(15, 23, 42, 0.94))',
        }}
      >
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 className="panel-title">
              <BrainCircuit size={18} color="#38bdf8" />
              {draftYear} AI 구단 상황별 BPA · 포지션 니즈 모의 드래프트 &amp; 트레이드-업 위협 레이더
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              리빌딩 구단(BPA/실링 72% · 니즈 16%) vs 컨텐더 구단(포지션 니즈 36% · 즉시전력 26%) AI 지명 알고리즘 실시간 투영
            </div>
          </div>
          <div className="filter-group">
            <button
              id="btn-ai-mock-14"
              type="button"
              className={`filter-btn ${boardLimit === 14 ? 'active' : ''}`}
              style={{ height: 28, padding: '0 10px', fontSize: 11.5 }}
              onClick={() => setBoardLimit(14)}
            >
              로터리 Top 14
            </button>
            <button
              id="btn-ai-mock-30"
              type="button"
              className={`filter-btn ${boardLimit === 30 ? 'active' : ''}`}
              style={{ height: 28, padding: '0 10px', fontSize: 11.5 }}
              onClick={() => setBoardLimit(30)}
            >
              1라운드 전체 30순위
            </button>
          </div>
        </div>

        <div
          className="panel-body"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 12,
          }}
        >
          {userProfile && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#7dd3fc' }}>
                  <Target size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  우리 구단 ({userProfile.teamAbbr}) 드래프트 스탠스
                </span>
                <span className={`badge ${stanceBadge(userProfile.stance).cls}`} style={{ fontSize: 10 }}>
                  {userProfile.stanceLabel}
                </span>
              </div>
              <div className="font-mono" style={{ fontSize: 12, color: 'var(--text-primary)', marginTop: 4 }}>
                BPA {userProfile.bpaWeightPct}% · 니즈 {userProfile.needWeightPct}% · 즉시전력 {userProfile.readinessWeightPct}%
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>최우선 포지션 니즈:</span>
                {userProfile.topNeeds.map((pos) => (
                  <span key={pos} className="badge badge-amber font-mono" style={{ fontSize: 10.5 }}>
                    {pos} (보유 {userProfile.posDepth[pos].count}명 · 최고 OVR {userProfile.posDepth[pos].bestOvr})
                  </span>
                ))}
              </div>
            </div>
          )}

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(15, 23, 42, 0.85)',
              border: threatList.length > 0 ? '1px solid rgba(232, 23, 75, 0.38)' : '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#fb7185' }}>
                <ShieldAlert size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                라이벌 선점 · 트레이드-업 위협 레이더
              </span>
              <span className={`badge font-mono ${threatList.length > 0 ? 'badge-red' : 'badge-green'}`}>
                감지 {threatList.length}건
              </span>
            </div>
            {threatList.length === 0 ? (
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                현재 관심 빅보드 타겟에 대한 즉각적인 상위 선점 위협이 낮습니다. 유망주에 ★ 빅보드를 추가하면 자동 추적됩니다.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                {threatList.slice(0, 3).map((t) => (
                  <div key={`${t.pickNumber}-${t.ownerTeamId}`} style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    <strong className="font-mono" style={{ color: '#fdb927' }}>#{t.pickNumber} {t.ownerTeamAbbr}</strong>:{' '}
                    {t.tradeUpThreatNote}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AI Mock Draft Board Table */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h3 className="panel-title" style={{ fontSize: 14.5 }}>
            <Sparkles size={15} color="#fdb927" />
            AI 단장 상황별 예상 지명 보드 (Top {mockBoard.length})
          </h3>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            ※ 숨김 잠재력(POT) 수치 비공개 원칙 준수 · 구단 기조 및 포지션 결손 기반 확률 추정
          </span>
        </div>

        <div className="table-wrap">
          <table id="ai-mock-draft-table" className="data-table">
            <thead>
              <tr>
                <th>픽</th>
                <th>지명 구단</th>
                <th>구단 스탠스 (BPA / 니즈)</th>
                <th>핵심 니즈</th>
                <th>AI 예상 지명 유망주</th>
                <th>확률</th>
                <th>AI 지명 논리 &amp; 위협 경보</th>
              </tr>
            </thead>
            <tbody>
              {mockBoard.map((row) => {
                const sb = stanceBadge(row.stance);
                return (
                  <tr key={`${row.pickNumber}-${row.ownerTeamId}`} className={row.isUserPick ? 'row-selected' : ''}>
                    <td className="font-mono" style={{ fontWeight: 800, color: row.pickNumber <= 4 ? '#fdb927' : 'var(--text-primary)' }}>
                      #{row.pickNumber}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong style={{ whiteSpace: 'nowrap' }}>{row.ownerTeamAbbr}</strong>
                        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {row.ownerTeamName}
                        </span>
                        {row.isUserPick && (
                          <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                            MY PICK
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className={`badge ${sb.cls}`} style={{ fontSize: 10 }}>
                          {sb.text}
                        </span>
                        <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {row.bpaWeightPct}/{row.needWeightPct}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {row.topNeeds.map((pos) => (
                          <span key={pos} className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                            {pos}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ color: row.threatToUserBigBoard ? '#fb7185' : '#f8fafc' }}>
                          {row.predictedProspectName}
                        </strong>
                        <span className="badge badge-muted" style={{ fontSize: 10 }}>
                          {row.predictedPos}
                        </span>
                        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{row.predictedArchetype}</span>
                      </div>
                    </td>
                    <td
                      className="font-mono"
                      style={{
                        fontWeight: 700,
                        color: row.confidencePct >= 72 ? '#4ade80' : row.confidencePct >= 58 ? '#38bdf8' : '#fdb927',
                      }}
                    >
                      {row.confidencePct}%
                    </td>
                    <td style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      <div>{row.rationale}</div>
                      {row.tradeUpThreatNote && (
                        <div style={{ color: '#fb7185', fontSize: 11, marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <AlertTriangle size={11} />
                          {row.tradeUpThreatNote}
                        </div>
                      )}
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
