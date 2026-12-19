import React, { useMemo, useState } from 'react';
import { Award, GitBranch, Sparkles, TrendingUp } from 'lucide-react';
import { buildTradeTreeLineages, type TradeTreeNode } from '../engine/tradeTreeEngine';
import { useGameStore } from '../store/gameStore';

function toneColors(tone: TradeTreeNode['tone']): { bg: string; border: string; accent: string } {
  switch (tone) {
    case 'gold':
      return { bg: 'rgba(253,185,39,0.14)', border: 'rgba(253,185,39,0.55)', accent: '#fde047' };
    case 'sky':
      return { bg: 'rgba(56,189,248,0.14)', border: 'rgba(56,189,248,0.5)', accent: '#7dd3fc' };
    case 'green':
      return { bg: 'rgba(52,211,153,0.14)', border: 'rgba(52,211,153,0.5)', accent: '#6ee7b7' };
    case 'purple':
      return { bg: 'rgba(168,85,247,0.16)', border: 'rgba(168,85,247,0.55)', accent: '#d8b4fe' };
    default:
      return { bg: 'rgba(232,23,75,0.14)', border: 'rgba(232,23,75,0.5)', accent: '#fda4af' };
  }
}

export const TradeTreePanel: React.FC = () => {
  const {
    leagueTrades,
    teams,
    playerStats,
    careerStats,
    userTeamId,
    season,
  } = useGameStore();

  const lineages = useMemo(
    () =>
      buildTradeTreeLineages({
        leagueTrades,
        teams,
        playerStats,
        careerStats,
        userTeamId: userTeamId ?? 'LAL',
        season,
      }),
    [leagueTrades, teams, playerStats, careerStats, userTeamId, season]
  );

  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const activeTree = lineages[selectedIdx] ?? lineages[0] ?? null;

  if (!activeTree) return null;

  const rootNodes = activeTree.nodes.filter((n) => n.column === 0);
  const col1Nodes = activeTree.nodes.filter((n) => n.column === 1);
  const col2Nodes = activeTree.nodes.filter((n) => n.column === 2);

  const gradeColor =
    activeTree.retroGrade === 'S' || activeTree.retroGrade === 'A+'
      ? '#4ade80'
      : activeTree.retroGrade === 'A' || activeTree.retroGrade === 'B+'
        ? '#38bdf8'
        : activeTree.retroGrade === 'B'
          ? '#fdb927'
          : '#fb7185';

  return (
    <div id="trade-tree-lineage-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* HEADER & TREE SELECTOR */}
      <div
        className="panel"
        style={{
          padding: '14px 16px',
          background: 'linear-gradient(135deg, rgba(15,23,42,0.96), rgba(30,41,59,0.78))',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <GitBranch size={17} color="#38bdf8" />
              <strong style={{ fontSize: 15, color: '#f8fafc' }}>
                다시즌 트레이드 트리 & 픽 계보 사후 평가 (Trade Tree Lineage)
              </strong>
              {activeTree.isBenchmarkExample ? (
                <span className="badge badge-amber">참고 예시 계보 · 트레이드 단행 시 자동 누적</span>
              ) : (
                <span className="badge badge-green">실제 체결 트레이드 {lineages.length}건 추적 중</span>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
              기점 트레이드에서 파생된 선수 성적(Win Shares), 연쇄 재트레이드 분기, 드래프트 픽 슬롯 기대 가치를 3단계 계보 트리로 사후 평가합니다.
            </div>
          </div>

          {lineages.length > 1 && (
            <select
              id="select-trade-tree-item"
              className="search-input"
              style={{ height: 34, fontSize: 12, maxWidth: 340 }}
              value={selectedIdx}
              onChange={(e) => setSelectedIdx(Number(e.target.value))}
            >
              {lineages.map((tr, idx) => (
                <option key={tr.id} value={idx}>
                  [{tr.retroGrade}] {tr.date} · {tr.headline}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* RETRO VERDICT HERO BANNER */}
      <div
        id="trade-tree-verdict-banner"
        className="panel"
        style={{
          padding: '14px 18px',
          borderColor: `${gradeColor}66`,
          background: `linear-gradient(135deg, ${gradeColor}18, rgba(15,23,42,0.94))`,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              className="font-display"
              style={{
                width: 54,
                height: 54,
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 26,
                fontWeight: 900,
                background: `${gradeColor}22`,
                border: `2px solid ${gradeColor}`,
                color: gradeColor,
              }}
            >
              {activeTree.retroGrade}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Award size={15} color={gradeColor} />
                <strong style={{ fontSize: 16, color: '#f8fafc' }}>
                  사후 승자 판정: {activeTree.verdictLabel}
                </strong>
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 3 }}>
                {activeTree.verdictNote}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div className="settings-card" style={{ padding: '7px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>{activeTree.userTeamAbbr} 누적 가치</div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 900, color: '#38bdf8' }}>
                +{activeTree.userWsTotal.toFixed(1)} WS
              </div>
            </div>
            <div className="settings-card" style={{ padding: '7px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>{activeTree.partnerTeamAbbr} 누적 가치</div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 900, color: '#fda4af' }}>
                +{activeTree.partnerWsTotal.toFixed(1)} WS
              </div>
            </div>
            <div className="settings-card" style={{ padding: '7px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>순 가치 손익</div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 900, color: gradeColor }}>
                {activeTree.wsNetDelta >= 0 ? `+${activeTree.wsNetDelta}` : activeTree.wsNetDelta} WS
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3-COLUMN HORIZONTAL LINEAGE FLOWCHART */}
      <div className="panel" style={{ padding: '16px 18px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(240px, 0.95fr) 34px minmax(260px, 1.1fr) 34px minmax(260px, 1.15fr)',
            gap: 8,
            alignItems: 'center',
          }}
        >
          {/* COLUMN 0: ROOT TRADE */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#fde047', letterSpacing: 0.4 }}>
              ① 기점 트레이드 (ORIGIN)
            </div>
            {rootNodes.map((n) => {
              const tc = toneColors(n.tone);
              return (
                <div
                  key={n.id}
                  style={{
                    padding: '14px 14px',
                    borderRadius: 12,
                    background: tc.bg,
                    border: `1.5px solid ${tc.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <span className="badge badge-amber" style={{ alignSelf: 'flex-start', fontSize: 10 }}>
                    {n.badge}
                  </span>
                  <div style={{ fontSize: 14, fontWeight: 900, color: '#f8fafc', lineHeight: 1.4 }}>
                    {n.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>{n.subtitle}</div>
                </div>
              );
            })}
          </div>

          {/* CONNECTOR 1 */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg width="32" height="140" viewBox="0 0 32 140">
              <path d="M 0 70 C 16 70, 14 25, 32 25" fill="none" stroke="#38bdf8" strokeWidth="2.2" />
              <path d="M 0 70 C 16 70, 14 70, 32 70" fill="none" stroke="#fdb927" strokeWidth="2.2" />
              <path d="M 0 70 C 16 70, 14 115, 32 115" fill="none" stroke="#e8174b" strokeWidth="2.2" />
            </svg>
          </div>

          {/* COLUMN 1: DIRECT ACQUIRED ASSETS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#7dd3fc', letterSpacing: 0.4 }}>
              ② 1차 이동 선수 · 드래프트 픽 자산
            </div>
            {col1Nodes.map((n) => {
              const tc = toneColors(n.tone);
              return (
                <div
                  key={n.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: tc.bg,
                    border: `1px solid ${tc.border}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: 10,
                          fontWeight: 900,
                          color: tc.accent,
                          padding: '1px 6px',
                          borderRadius: 5,
                          background: 'rgba(10,14,26,0.65)',
                        }}
                      >
                        {n.badge}
                      </span>
                      <strong style={{ fontSize: 13, color: '#f8fafc' }}>{n.title}</strong>
                    </div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>{n.subtitle}</div>
                  </div>
                  <span className="font-mono" style={{ fontSize: 12, fontWeight: 900, color: tc.accent, whiteSpace: 'nowrap' }}>
                    +{n.wsValue.toFixed(1)} WS
                  </span>
                </div>
              );
            })}
          </div>

          {/* CONNECTOR 2 */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg width="32" height="140" viewBox="0 0 32 140">
              <path d="M 0 25 L 32 25" fill="none" stroke="#34d399" strokeWidth="2" strokeDasharray="4 3" />
              <path d="M 0 70 L 32 70" fill="none" stroke="#fdb927" strokeWidth="2" strokeDasharray="4 3" />
              <path d="M 0 115 L 32 115" fill="none" stroke="#a855f7" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
          </div>

          {/* COLUMN 2: DOWNSTREAM RE-TRADES & CURRENT ASSET STATUS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#6ee7b7', letterSpacing: 0.4 }}>
              ③ 연쇄 파생 · 현재 로스터/픽 사후 가치
            </div>
            {col2Nodes.map((n) => {
              const tc = toneColors(n.tone);
              return (
                <div
                  key={n.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#0d1322',
                    border: `1px solid ${tc.border}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {n.kind === 're_trade' ? (
                        <Sparkles size={12} color="#d8b4fe" />
                      ) : (
                        <TrendingUp size={12} color={tc.accent} />
                      )}
                      <strong style={{ fontSize: 12.5, color: '#f8fafc' }}>{n.title}</strong>
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{n.subtitle}</div>
                  </div>
                  <span
                    className="badge font-mono"
                    style={{
                      background: tc.bg,
                      border: `1px solid ${tc.border}`,
                      color: tc.accent,
                      fontSize: 10.5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {n.badge}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
