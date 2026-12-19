import { useMemo, useState } from 'react';
import { BarChart3, Layers, ShieldCheck, TrendingUp, Users } from 'lucide-react';
import {
  computePlayerAdvancedStats,
  computeTeamLineupAnalytics,
} from '../engine/advancedAnalyticsEngine';
import { computeLeagueHealthSnapshot } from '../engine/leagueBalanceAuditEngine';
import { ARCHETYPE_AUDIT_RANGES, computeArchetypeDistributionSnapshot } from '../engine/archetypeAuditEngine';
import { useGameStore } from '../store/gameStore';
import { formatMillionsShort } from '../utils/format';
import { FiveSeasonHealthAuditConsole } from './FiveSeasonHealthAuditConsole';

type AdvancedSortKey = 'bpm' | 'vorp' | 'per' | 'tsPct' | 'usgPct' | 'netImpact';

export function LineupAnalyticsPanel() {
  const {
    season,
    seasonStartYear,
    teams,
    freeAgents,
    currentDate,
    cba,
    upcomingDraftClass,
    userTeamId,
    playerStats,
    openPlayerProfile,
  } = useGameStore();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(userTeamId ?? teams[0]?.id ?? 'LAL');
  const [sortBy, setSortBy] = useState<AdvancedSortKey>('bpm');

  const leagueHealth = useMemo(
    () =>
      computeLeagueHealthSnapshot({
        season,
        seasonStartYear,
        teams,
        cba,
        upcomingDraftClass,
        playerStats,
      }),
    [season, seasonStartYear, teams, cba, upcomingDraftClass, playerStats]
  );

  const archAudit = useMemo(
    () => computeArchetypeDistributionSnapshot({ season, teams, freeAgents, currentDate }),
    [season, teams, freeAgents, currentDate]
  );

  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? teams[0],
    [teams, selectedTeamId]
  );

  const lineups = useMemo(
    () => (selectedTeam ? computeTeamLineupAnalytics(selectedTeam) : []),
    [selectedTeam]
  );

  const leagueAdvancedLeaders = useMemo(() => {
    const rows = teams.flatMap((t) =>
      t.players
        .filter((p) => !p.isTwoWay)
        .map((p) => ({
          team: t,
          player: p,
          adv: computePlayerAdvancedStats(p, playerStats[p.id], t.id),
        }))
    );
    return rows
      .sort((a, b) => b.adv[sortBy] - a.adv[sortBy])
      .slice(0, 20);
  }, [teams, playerStats, sortBy]);

  return (
    <div id="lineup-sabermetrics-lab" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Phase 44 (P0-1): 5-Season Integrated Health, CBA Inflation & 65G Awards Audit Console */}
      <FiveSeasonHealthAuditConsole />

      {/* Section 0: Live League Economy & Balance Health Audit (Phase 17) */}
      <div className="card" id="league-health-audit-card" style={{ borderColor: 'rgba(74, 222, 128, 0.3)' }}>
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#4ade80' }}>
              <ShieldCheck size={15} />
              리그 경제 · 샐러리캡 · 인재 피라미드 건전성 감사 ({season})
            </span>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              다시즌 장기 플레이 시 연봉 인플레이션·2차 에이프런 고착·슈퍼스타 과잉·드래프트 포지션 편향을 실시간 감시합니다.
            </div>
          </div>
          <span
            className={`badge ${leagueHealth.healthScore >= 90 ? 'badge-green' : leagueHealth.healthScore >= 75 ? 'badge-amber' : 'badge-red'}`}
            style={{ fontSize: 12, fontWeight: 800, padding: '4px 10px' }}
          >
            건전성 지수 {leagueHealth.healthScore} / 100
          </span>
        </div>

        <div
          className="font-mono"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
            gap: 8,
            fontSize: 11.5,
          }}
        >
          <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>평균 페이롤 / 캡</div>
            <div style={{ fontWeight: 800, color: '#38bdf8', marginTop: 2 }}>
              {formatMillionsShort(leagueHealth.avgPayroll)} ({leagueHealth.avgPayrollToCapPct}%)
            </div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>1차 / 2차 에이프런</div>
            <div style={{ fontWeight: 800, color: '#fdb927', marginTop: 2 }}>
              {leagueHealth.firstApronCount}팀 / {leagueHealth.secondApronCount}팀
            </div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>평균 OVR · 연령</div>
            <div style={{ fontWeight: 800, color: '#f8fafc', marginTop: 2 }}>
              {leagueHealth.avgLeagueOvr} · {leagueHealth.avgAge}세
            </div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>90+ / 85+ 스타</div>
            <div style={{ fontWeight: 800, color: '#4ade80', marginTop: 2 }}>
              {leagueHealth.superstars90Plus}명 / {leagueHealth.stars85Plus}명
            </div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>로스터 인원 범위</div>
            <div style={{ fontWeight: 800, color: '#e2e8f0', marginTop: 2 }}>
              {leagueHealth.minRosterSize} ~ {leagueHealth.maxRosterSize}명
            </div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>차기 드래프트 분포</div>
            <div style={{ fontWeight: 700, color: '#cbd5e1', marginTop: 2, fontSize: 10.5 }}>
              PG {leagueHealth.draftPosDistribution.PG} · SG {leagueHealth.draftPosDistribution.SG} · SF {leagueHealth.draftPosDistribution.SF} · PF {leagueHealth.draftPosDistribution.PF} · C {leagueHealth.draftPosDistribution.C}
            </div>
          </div>
        </div>
      </div>

      {/* Section 0-B: Archetype Ecosystem Audit (Phase 24) */}
      <div className="card" id="archetype-ecosystem-audit-card" style={{ borderColor: 'rgba(232, 23, 75, 0.3)' }}>
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#fb7185' }}>
              <Layers size={15} />
              아키타입 생태계 감사 ({season})
            </span>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              SS·AS 티어 비율, 볼호그 비율, 단일 아키타입 쏠림, 드래프트 붐/버스트를 현실 NBA 기준 범위와 비교합니다.
            </div>
          </div>
          <span
            className={`badge ${archAudit.warnings.length === 0 ? 'badge-green' : 'badge-amber'}`}
            style={{ fontSize: 12, fontWeight: 800, padding: '4px 10px' }}
          >
            {archAudit.warnings.length === 0 ? '현실 범위 정상' : `경고 ${archAudit.warnings.length}건`}
          </span>
        </div>
        <div className="font-mono" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, fontSize: 11.5 }}>
          {[
            { label: 'SS 슈퍼스타', value: `${archAudit.tierCounts.SS}명 (${(archAudit.ssRate * 100).toFixed(1)}%)`, range: ARCHETYPE_AUDIT_RANGES.ssRate, color: '#fdb927' },
            { label: 'AS 올스타', value: `${archAudit.tierCounts.AS}명 (${(archAudit.asRate * 100).toFixed(1)}%)`, range: ARCHETYPE_AUDIT_RANGES.asRate, color: '#38bdf8' },
            { label: '볼호그 RP-16', value: `${archAudit.ballHogCount}명 (${(archAudit.ballHogRate * 100).toFixed(1)}%)`, range: ARCHETYPE_AUDIT_RANGES.ballHogRate, color: '#fb7185' },
            { label: `최빈 ${archAudit.topCode}`, value: `${(archAudit.topCodeShare * 100).toFixed(1)}%`, range: ARCHETYPE_AUDIT_RANGES.topCodeShare, color: '#e2e8f0' },
            { label: '아키타입 다양성', value: `${archAudit.distinctCodes}종`, range: null, color: '#4ade80' },
            {
              label: '드래프트 붐 / 버스트',
              value:
                archAudit.draftRetro.evaluated > 0
                  ? `${(archAudit.draftRetro.boomRate * 100).toFixed(0)}% / ${(archAudit.draftRetro.bustRate * 100).toFixed(0)}%`
                  : '집계 대기 (3년 차부터)',
              range: null,
              color: '#cbd5e1',
            },
          ].map((k) => {
            const fmtBound = (v: number) => {
              const p = Math.round(v * 1000) / 10;
              return Number.isInteger(p) ? String(p) : p.toFixed(1);
            };
            return (
              <div key={k.label} style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{k.label}</div>
                <div style={{ fontWeight: 800, color: k.color, marginTop: 2 }}>{k.value}</div>
                {k.range && (
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    기준 {fmtBound(k.range[0])}~{fmtBound(k.range[1])}%
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {archAudit.warnings.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: 16, fontSize: 11.5, color: '#fdb927' }}>
            {archAudit.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 8 }}>
          드래프트 붐/버스트는 게임 내 지명 클래스(2027~)의 3년 차 이상만 집계 · 10시즌 시드 고정 시뮬레이션 회귀 테스트로 범위 유지를 검증합니다.
        </div>
      </div>

      {/* Section 1: 5-Man Lineup Net Rating Comparison */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Users size={15} color="#38bdf8" />
              5인 라인업 조합별 NET RTG · 스페이싱 · 수비 분석실
            </span>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              주전·클러치·스몰볼 5-Out·세컨드 유닛의 100포제션당 공격/수비/순효율(NET RTG)을 비교합니다.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>분석 구단:</span>
            <select
              id="select-lineup-analytics-team"
              className="scouting-select"
              value={selectedTeam?.id ?? ''}
              onChange={(e) => setSelectedTeamId(e.target.value)}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.abbr} — {t.name} ({t.wins}승 {t.losses}패 · OVR {t.teamOvr})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          {lineups.map((unit) => {
            const netColor = unit.netRtg >= 5 ? '#4ade80' : unit.netRtg >= 0 ? '#38bdf8' : '#fb7185';
            return (
              <div
                key={unit.id}
                id={`lineup-unit-card-${unit.id}`}
                style={{
                  padding: 13,
                  borderRadius: 10,
                  background: '#0b1220',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--text-primary)' }}>{unit.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{unit.subtitle}</div>
                  </div>
                  <span
                    className="badge"
                    style={{
                      background: `${netColor}20`,
                      border: `1px solid ${netColor}88`,
                      color: netColor,
                      fontWeight: 800,
                      fontSize: 12,
                    }}
                  >
                    NET {unit.netRtg >= 0 ? '+' : ''}{unit.netRtg.toFixed(1)}
                  </span>
                </div>

                {/* 5 Players Pills */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {unit.players.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 7px', fontSize: 11, background: 'rgba(30, 41, 59, 0.7)' }}
                      onClick={() => openPlayerProfile(p.id)}
                    >
                      <span style={{ color: '#38bdf8', fontWeight: 700 }}>{p.pos.split('/')[0]}</span>
                      <span>{p.name}</span>
                      <span className="font-mono" style={{ color: '#fdb927', fontSize: 10 }}>{p.ovr}</span>
                    </button>
                  ))}
                </div>

                {/* Ratings Bar Row */}
                <div
                  className="font-mono"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 6,
                    fontSize: 11,
                    textAlign: 'center',
                  }}
                >
                  <div style={{ background: 'rgba(15, 23, 42, 0.85)', borderRadius: 6, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>OFF RTG</div>
                    <div style={{ fontWeight: 800, color: '#4ade80' }}>{unit.offRtg.toFixed(1)}</div>
                  </div>
                  <div style={{ background: 'rgba(15, 23, 42, 0.85)', borderRadius: 6, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>DEF RTG</div>
                    <div style={{ fontWeight: 800, color: '#fb7185' }}>{unit.defRtg.toFixed(1)}</div>
                  </div>
                  <div style={{ background: 'rgba(15, 23, 42, 0.85)', borderRadius: 6, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>스페이싱</div>
                    <div style={{ fontWeight: 800, color: '#38bdf8' }}>{unit.spacingScore}</div>
                  </div>
                  <div style={{ background: 'rgba(15, 23, 42, 0.85)', borderRadius: 6, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>림 수비</div>
                    <div style={{ fontWeight: 800, color: '#fdb927' }}>{unit.rimDefScore}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Layers size={11} color="#38bdf8" /> {unit.strengthTag}
                  </span>
                  <span className="font-mono">평균 OVR {unit.avgOvr} · PACE {unit.pace}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: League Sabermetrics Leaderboard */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <BarChart3 size={15} color="#fdb927" />
            리그 고급 세이버메트릭스 리더보드 (TOP 20)
          </span>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {(
              [
                ['bpm', 'BPM'],
                ['vorp', 'VORP'],
                ['per', 'PER'],
                ['tsPct', 'TS%'],
                ['usgPct', 'USG%'],
                ['netImpact', 'NET'],
              ] as [AdvancedSortKey, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                id={`btn-adv-sort-${k}`}
                type="button"
                className={`btn btn-sm ${sortBy === k ? 'btn-primary' : ''}`}
                style={{ padding: '3px 9px', fontSize: 11 }}
                onClick={() => setSortBy(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table font-mono" id="sabermetrics-leaders-table">
            <thead>
              <tr>
                <th>#</th>
                <th>선수 (클릭 시 샷 차트)</th>
                <th>팀</th>
                <th>PPG</th>
                <th>TS%</th>
                <th>eFG%</th>
                <th>USG%</th>
                <th>PER</th>
                <th>BPM</th>
                <th>VORP</th>
                <th>NET</th>
              </tr>
            </thead>
            <tbody>
              {leagueAdvancedLeaders.map(({ team, player, adv }, idx) => (
                <tr key={player.id}>
                  <td>{idx + 1}</td>
                  <td style={{ fontFamily: 'inherit' }}>
                    <button
                      type="button"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        fontWeight: 700,
                        color: '#f8fafc',
                        textAlign: 'left',
                      }}
                      onClick={() => openPlayerProfile(player.id)}
                    >
                      {player.name}{' '}
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>({player.pos})</span>
                    </button>
                  </td>
                  <td>
                    <span className="badge badge-muted">{team.abbr}</span>
                  </td>
                  <td>{adv.ppg.toFixed(1)}</td>
                  <td style={{ color: adv.tsPct >= 61 ? '#4ade80' : '#e2e8f0', fontWeight: 700 }}>
                    {adv.tsPct.toFixed(1)}%
                  </td>
                  <td>{adv.efgPct.toFixed(1)}%</td>
                  <td>{adv.usgPct.toFixed(1)}%</td>
                  <td style={{ color: '#fdb927', fontWeight: 700 }}>{adv.per.toFixed(1)}</td>
                  <td style={{ color: adv.bpm >= 4 ? '#4ade80' : '#38bdf8', fontWeight: 800 }}>
                    {adv.bpm >= 0 ? '+' : ''}{adv.bpm.toFixed(1)}
                  </td>
                  <td>{adv.vorp.toFixed(1)}</td>
                  <td style={{ color: adv.netImpact >= 8 ? '#4ade80' : '#38bdf8' }}>
                    <TrendingUp size={11} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                    {adv.netImpact >= 0 ? '+' : ''}{adv.netImpact.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
