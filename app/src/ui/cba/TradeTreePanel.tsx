import React, { useMemo, useState } from 'react';
import { Award, GitBranch, GraduationCap, Repeat2, Sparkles, TrendingUp } from 'lucide-react';
import {
  buildTradeTreeLineages,
  type TradeTreeNode,
} from '../../state/facades/analyticsFacade';
import { useGameStore } from '../../state/gameStore';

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
    offseason,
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
        offseason,
        userTeamId: userTeamId ?? 'LAL',
        season,
      }),
    [leagueTrades, teams, playerStats, careerStats, offseason, userTeamId, season]
  );

  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const activeTree = lineages[selectedIdx] ?? lineages[0] ?? null;

  if (!activeTree) return null;

  const col0Nodes = activeTree.nodes.filter((n) => n.column === 0);
  const col1Nodes = activeTree.nodes.filter((n) => n.column === 1);
  const col2Nodes = activeTree.nodes.filter((n) => n.column === 2);
  const col3Nodes = activeTree.nodes.filter((n) => n.column === 3);

  const gradeColor =
    activeTree.retroGrade === 'S' || activeTree.retroGrade === 'A+'
      ? '#4ade80'
      : activeTree.retroGrade === 'A' || activeTree.retroGrade === 'B+'
        ? '#38bdf8'
        : activeTree.retroGrade === 'B'
          ? '#fdb927'
          : '#fb7185';

  const renderNodeCard = (n: TradeTreeNode, compact = false) => {
    const tc = toneColors(n.tone);
    return (
      <div
        key={n.id}
        style={{
          padding: compact ? '9px 10px' : '11px 12px',
          borderRadius: 10,
          background: tc.bg,
          border: `1px solid ${tc.border}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {n.badge && (
              <span
                className="font-mono"
                style={{
                  fontSize: 9.5,
                  fontWeight: 900,
                  color: tc.accent,
                  padding: '1px 5px',
                  borderRadius: 5,
                  background: 'rgba(10,14,26,0.68)',
                  whiteSpace: 'nowrap',
                }}
              >
                {n.badge}
              </span>
            )}
            <strong
              style={{
                fontSize: compact ? 12 : 12.5,
                color: '#f8fafc',
                lineHeight: 1.3,
              }}
            >
              {n.title}
            </strong>
          </div>
          <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 2, lineHeight: 1.35 }}>
            {n.subtitle}
          </div>
        </div>
        {n.wsValue > 0 && (
          <span
            className="font-mono"
            style={{
              fontSize: 11,
              fontWeight: 900,
              color: tc.accent,
              whiteSpace: 'nowrap',
            }}
          >
            +{n.wsValue.toFixed(1)} WS
          </span>
        )}
      </div>
    );
  };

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
                4-Hop 심층 트레이드 트리 & 픽 계보 사후 평가 (Trade Tree Lineage)
              </strong>
              <span id="badge-trade-tree-depth" className="badge badge-sky font-mono">
                {activeTree.hopDepth}-Hop 심층 추적
              </span>
              {activeTree.isBenchmarkExample ? (
                <span className="badge badge-amber">4-Hop 예시 계보 · 트레이드 단행 시 자동 누적</span>
              ) : (
                <span className="badge badge-green">실제 체결 트레이드 {lineages.length}건 추적 중</span>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
              기점 트레이드(Hop 1) → 1차 이동 자산(Hop 2) → 연쇄 재트레이드·드래프트 지명 루키 실명 전환(Hop 3) → 최종 파생·플레이오프 임팩트(Hop 4)를 추적합니다.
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Award size={15} color={gradeColor} />
                <strong style={{ fontSize: 16, color: '#f8fafc' }}>
                  사후 승자 판정: {activeTree.verdictLabel}
                </strong>
                <span className="badge badge-purple" style={{ fontSize: 10 }}>
                  <Repeat2 size={10} /> 연쇄 재트레이드 {activeTree.reTradeCount}건
                </span>
                <span className="badge badge-green" style={{ fontSize: 10 }}>
                  <GraduationCap size={10} /> 루키 실명 전환 {activeTree.rookieConversionsCount}건
                </span>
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

      {/* 4-COLUMN DEEP HORIZONTAL LINEAGE FLOWCHART */}
      <div className="panel" style={{ padding: '16px 16px', overflowX: 'auto' }}>
        <div
          id="trade-tree-4hop-grid"
          style={{
            display: 'grid',
            gridTemplateColumns:
              'minmax(195px, 0.85fr) 24px minmax(230px, 1fr) 24px minmax(245px, 1.08fr) 24px minmax(245px, 1.08fr)',
            gap: 6,
            alignItems: 'center',
            minWidth: 1010,
          }}
        >
          {/* HOP 1: ORIGIN TRADE */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fde047', letterSpacing: 0.4 }}>
              ① HOP 1 · 기점 트레이드
            </div>
            {col0Nodes.map((n) => {
              const tc = toneColors(n.tone);
              return (
                <div
                  key={n.id}
                  style={{
                    padding: '13px 12px',
                    borderRadius: 12,
                    background: tc.bg,
                    border: `1.5px solid ${tc.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <span className="badge badge-amber" style={{ alignSelf: 'flex-start', fontSize: 9.5 }}>
                    {n.badge}
                  </span>
                  <div style={{ fontSize: 13.5, fontWeight: 900, color: '#f8fafc', lineHeight: 1.4 }}>
                    {n.title}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1' }}>{n.subtitle}</div>
                </div>
              );
            })}
          </div>

          {/* CONNECTOR 1 -> 2 */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg width="24" height="150" viewBox="0 0 24 150">
              <path d="M 0 75 C 12 75, 10 22, 24 22" fill="none" stroke="#38bdf8" strokeWidth="2.1" />
              <path d="M 0 75 C 12 75, 10 75, 24 75" fill="none" stroke="#fdb927" strokeWidth="2.1" />
              <path d="M 0 75 C 12 75, 10 128, 24 128" fill="none" stroke="#e8174b" strokeWidth="2.1" />
            </svg>
          </div>

          {/* HOP 2: DIRECT ACQUIRED ASSETS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#7dd3fc', letterSpacing: 0.4 }}>
              ② HOP 2 · 1차 이동 선수·픽
            </div>
            {col1Nodes.map((n) => renderNodeCard(n, true))}
          </div>

          {/* CONNECTOR 2 -> 3 */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg width="24" height="150" viewBox="0 0 24 150">
              <path d="M 0 25 L 24 25" stroke="#38bdf8" strokeWidth="1.9" strokeDasharray="4 3" />
              <path d="M 0 60 L 24 60" stroke="#fdb927" strokeWidth="1.9" strokeDasharray="4 3" />
              <path d="M 0 95 L 24 95" stroke="#a855f7" strokeWidth="1.9" strokeDasharray="4 3" />
              <path d="M 0 130 L 24 130" stroke="#34d399" strokeWidth="1.9" strokeDasharray="4 3" />
            </svg>
          </div>

          {/* HOP 3: RE-TRADES & REAL DRAFTED ROOKIE CONVERSIONS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#d8b4fe', letterSpacing: 0.4 }}>
              ③ HOP 3 · 재트레이드 · 루키 실명 전환
            </div>
            {col2Nodes.map((n) => renderNodeCard(n, true))}
          </div>

          {/* CONNECTOR 3 -> 4 */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg width="24" height="150" viewBox="0 0 24 150">
              <path d="M 0 25 L 24 25" stroke="#34d399" strokeWidth="1.9" strokeDasharray="4 3" />
              <path d="M 0 60 L 24 60" stroke="#fdb927" strokeWidth="1.9" strokeDasharray="4 3" />
              <path d="M 0 95 L 24 95" stroke="#38bdf8" strokeWidth="1.9" strokeDasharray="4 3" />
              <path d="M 0 130 L 24 130" stroke="#a855f7" strokeWidth="1.9" strokeDasharray="4 3" />
            </svg>
          </div>

          {/* HOP 4: 3RD-HOP DERIVATIVES & CURRENT PLAYOFF IMPACT */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#6ee7b7', letterSpacing: 0.4 }}>
              ④ HOP 4 · 최종 파생 · 현재 임팩트
            </div>
            {col3Nodes.map((n) => renderNodeCard(n, true))}
          </div>
        </div>

        <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: '1px solid rgba(148,163,184,0.16)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 11,
            color: '#94a3b8',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Sparkles size={12} color="#fdb927" />
            드래프트가 완료되면 트레이드된 1R/2R 픽이 실제 지명된 루키 실명·OVR·Win Shares로 자동 치환됩니다.
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <TrendingUp size={12} color="#34d399" />
            연쇄 재트레이드 최대 4-Hop 깊이 추적 지원
          </span>
        </div>
      </div>
    </div>
  );
};
