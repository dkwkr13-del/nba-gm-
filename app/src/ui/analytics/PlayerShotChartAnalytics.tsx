import { useMemo } from 'react';
import { BarChart3, Target } from 'lucide-react';
import { computePlayerShotChartMetrics as computePlayerAdvancedStats } from '../../state/facades/analyticsFacade';
import type { Player, PlayerSeasonStats } from '../../types/game';

interface PlayerShotChartAnalyticsProps {
  player: Player;
  seasonStat: PlayerSeasonStats | undefined;
  teamId: string;
}

export function PlayerShotChartAnalytics({
  player,
  seasonStat,
  teamId,
}: PlayerShotChartAnalyticsProps) {
  const metrics = useMemo(
    () => computePlayerAdvancedStats(player, seasonStat, teamId),
    [player, seasonStat, teamId]
  );

  const heatFill = (deltaPct: number) => {
    if (deltaPct >= 3.0) return 'rgba(74, 222, 128, 0.34)';
    if (deltaPct >= -1.5) return 'rgba(253, 185, 39, 0.25)';
    return 'rgba(232, 23, 75, 0.30)';
  };

  const deltaColor = (deltaPct: number) =>
    deltaPct >= 2.0 ? '#4ade80' : deltaPct <= -2.0 ? '#fb7185' : '#fdb927';

  const zRim = metrics.zones[0];
  const zMid = metrics.zones[1];
  const zCorner3 = metrics.zones[2];
  const zWing3 = metrics.zones[3];

  return (
    <div
      id="player-shotchart-analytics"
      style={{
        marginTop: 14,
        padding: 14,
        borderRadius: 10,
        background: 'rgba(15, 23, 42, 0.72)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
          <Target size={14} color="#fdb927" />
          시즌 구역별 샷 차트 &amp; 고급 세이버메트릭스
        </span>
        <span className="badge badge-sky" style={{ fontSize: 10 }}>
          {metrics.gp > 0 ? `${metrics.gp}경기 누적 실측` : '프리시즌 능력치 예측치'}
        </span>
      </div>

      {/* 6 Sabermetric KPI Cards */}
      <div
        className="font-mono"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
          gap: 6,
          marginBottom: 12,
        }}
      >
        {[
          { label: 'TS%', val: `${metrics.tsPct.toFixed(1)}%`, color: metrics.tsPct >= 60 ? '#4ade80' : metrics.tsPct >= 55 ? '#fdb927' : '#fb7185' },
          { label: 'eFG%', val: `${metrics.efgPct.toFixed(1)}%`, color: '#38bdf8' },
          { label: 'USG%', val: `${metrics.usgPct.toFixed(1)}%`, color: '#e2e8f0' },
          { label: 'PER', val: metrics.per.toFixed(1), color: metrics.per >= 20 ? '#4ade80' : metrics.per >= 15 ? '#fdb927' : '#94a3b8' },
          { label: 'BPM', val: `${metrics.bpm >= 0 ? '+' : ''}${metrics.bpm.toFixed(1)}`, color: metrics.bpm >= 3 ? '#4ade80' : metrics.bpm >= 0 ? '#38bdf8' : '#fb7185' },
          { label: 'VORP', val: metrics.vorp.toFixed(1), color: metrics.vorp >= 2.5 ? '#fdb927' : '#cbd5e1' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            style={{
              padding: '7px 6px',
              borderRadius: 7,
              background: '#0b1220',
              border: '1px solid var(--border-subtle)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginBottom: 2 }}>{kpi.label}</div>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: kpi.color }}>{kpi.val}</div>
          </div>
        ))}
      </div>

      {/* Half-Court Zone Heatmap + Zone Efficiency Table */}
      <div style={{ display: 'grid', gridTemplateColumns: '230px 1fr', gap: 12, alignItems: 'center' }}>
        <svg viewBox="0 0 260 206" style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="선수 시즌 샷 차트">
          <rect x="4" y="4" width="252" height="198" rx="8" fill="#0b1220" stroke="#26334d" strokeWidth="1.4" />
          {/* Wing/Top 3PT */}
          <path d="M 8 74 A 116 104 0 0 0 252 74 L 252 200 L 8 200 Z" fill={heatFill(zWing3.deltaPct)} />
          {/* Corner 3PT */}
          <rect x="6" y="6" width="20" height="62" fill={heatFill(zCorner3.deltaPct)} />
          <rect x="234" y="6" width="20" height="62" fill={heatFill(zCorner3.deltaPct)} />
          {/* Midrange */}
          <path d="M 28 6 L 232 6 L 232 66 A 106 96 0 0 1 28 66 Z" fill={heatFill(zMid.deltaPct)} />
          {/* Paint */}
          <rect x="92" y="6" width="76" height="84" fill={heatFill(zRim.deltaPct)} stroke="#334155" strokeWidth="1.2" />
          <circle cx="130" cy="90" r="24" fill="none" stroke="#334155" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="26" y1="6" x2="26" y2="56" stroke="#475569" strokeWidth="1.3" />
          <line x1="234" y1="6" x2="234" y2="56" stroke="#475569" strokeWidth="1.3" />
          <path d="M 26 56 A 108 100 0 0 0 234 56" fill="none" stroke="#475569" strokeWidth="1.3" />
          <line x1="116" y1="15" x2="144" y2="15" stroke="#94a3b8" strokeWidth="2" />
          <circle cx="130" cy="21" r="4.5" fill="none" stroke="#f97316" strokeWidth="1.8" />

          <text x="130" y="48" textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="800">
            림 {zRim.pct.toFixed(1)}%
          </text>
          <text x="130" y="60" textAnchor="middle" fill={deltaColor(zRim.deltaPct)} fontSize="8" fontWeight="700">
            ({zRim.deltaPct >= 0 ? '+' : ''}{zRim.deltaPct.toFixed(1)}%)
          </text>
          <text x="130" y="114" textAnchor="middle" fill="#f8fafc" fontSize="8.8" fontWeight="700">
            미드 {zMid.pct.toFixed(1)}%
          </text>
          <text x="48" y="34" textAnchor="middle" fill="#f8fafc" fontSize="8" fontWeight="700">
            코너3 {zCorner3.pct.toFixed(1)}%
          </text>
          <text x="130" y="178" textAnchor="middle" fill="#f8fafc" fontSize="9.2" fontWeight="800">
            윙/탑 3점 {zWing3.pct.toFixed(1)}% ({zWing3.deltaPct >= 0 ? '+' : ''}{zWing3.deltaPct.toFixed(1)}%)
          </text>
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {metrics.zones.map((z) => (
            <div
              key={z.zone}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 9px',
                borderRadius: 7,
                background: '#0b1220',
                border: '1px solid var(--border-subtle)',
                fontSize: 11.5,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{z.label}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  비중 {z.sharePct}% · 리그 평균 {z.leagueAvgPct}%
                </div>
              </div>
              <div className="font-mono" style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, color: '#f8fafc' }}>
                  {z.pct.toFixed(1)}% <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>({z.fgm}/{z.fga})</span>
                </div>
                <div style={{ fontSize: 10, fontWeight: 700, color: deltaColor(z.deltaPct) }}>
                  vs AVG {z.deltaPct >= 0 ? '+' : ''}{z.deltaPct.toFixed(1)}%
                </div>
              </div>
            </div>
          ))}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '5px 9px',
              borderRadius: 6,
              background: 'rgba(56, 189, 248, 0.08)',
              fontSize: 11,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }}>
              <BarChart3 size={12} color="#38bdf8" /> 개인 추정 ORtg / DRtg
            </span>
            <span className="font-mono" style={{ fontWeight: 700 }}>
              <span style={{ color: '#4ade80' }}>{metrics.offRtgEst}</span>
              <span style={{ color: '#64748b' }}> / </span>
              <span style={{ color: '#fb7185' }}>{metrics.defRtgEst}</span>
              <span style={{ color: '#38bdf8', marginLeft: 6 }}>
                (NET {metrics.netImpact >= 0 ? '+' : ''}{metrics.netImpact})
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
