import { useMemo, useState } from 'react';
import { useGameStore } from '../../state/gameStore';
import {
  DRAFT_RETRO_VERDICT_META,
  availableDraftRetroYears,
  buildDraftRetroReport,
  seasonStartYearOf,
  type DraftRetroGroupStat,
  type DraftRetroVerdict,
} from '../../state/facades/analyticsFacade';

type Scope = 'all' | 'mine';
type VerdictFilter = 'all' | DraftRetroVerdict;

function DiffBars({ title, stats }: { title: string; stats: DraftRetroGroupStat[] }) {
  if (stats.length === 0) return null;
  const maxAbs = Math.max(4, ...stats.map((s) => Math.abs(s.avgDiff)));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: '#bae6fd' }}>{title}</div>
      {stats.map((s) => {
        const pct = (Math.abs(s.avgDiff) / maxAbs) * 50;
        const pos = s.avgDiff >= 0;
        return (
          <div key={s.key} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 120px', alignItems: 'center', gap: 8, fontSize: 11 }}>
            <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
            <div style={{ position: 'relative', height: 12, background: 'rgba(15,23,42,0.8)', borderRadius: 6 }}>
              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: 'var(--border-subtle)' }} />
              <div
                style={{
                  position: 'absolute',
                  top: 1,
                  bottom: 1,
                  borderRadius: 5,
                  left: pos ? '50%' : `${50 - pct}%`,
                  width: `${pct}%`,
                  background: pos ? '#38bdf8' : '#e8174b',
                }}
              />
            </div>
            <span className="font-mono" style={{ color: pos ? '#38bdf8' : '#fb7185' }}>
              {pos ? '+' : ''}
              {s.avgDiff.toFixed(1)} · {s.count}명{s.booms ? ` · 붐${s.booms}` : ''}
              {s.busts ? ` · 버${s.busts}` : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Phase 23: 드래프트 붐/버스트 회고 리포트 (공개 정보만 사용 · 숨은 잠재력 비노출) */
export function DraftRetroReportCard() {
  const { teams, freeAgents, currentDate, userTeamId, openPlayerProfile } = useGameStore();
  const years = useMemo(() => availableDraftRetroYears(currentDate), [currentDate]);
  const [draftYear, setDraftYear] = useState<number>(() => seasonStartYearOf(currentDate) - 2);
  const [scope, setScope] = useState<Scope>('all');
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all');

  const report = useMemo(
    () => buildDraftRetroReport({ teams, freeAgents, draftYear, currentDate }),
    [teams, freeAgents, draftYear, currentDate]
  );
  const rows = report.rows.filter(
    (r) => (scope === 'all' || r.teamId === userTeamId) && (verdictFilter === 'all' || r.verdict === verdictFilter)
  );
  const seasonNo = report.yearsSinceDraft + 1;

  const kpis: { label: string; value: string; color: string }[] = [
    { label: '현역 생존 지명자', value: `${report.totals.count}명`, color: '#f8fafc' },
    { label: '붐 🚀', value: `${report.totals.booms}명`, color: '#fdb927' },
    { label: '버스트 ⚠', value: `${report.totals.busts}명`, color: '#e8174b' },
    {
      label: '평균 OVR 성장 (지명 시점 대비)',
      value: report.avgGrowth === null ? '— (게임 이전 지명)' : `${report.avgGrowth >= 0 ? '+' : ''}${report.avgGrowth}`,
      color: '#38bdf8',
    },
  ];

  return (
    <div id="draft-retro-report" className="panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 900, color: '#f8fafc' }}>
            📋 드래프트 붐/버스트 회고 리포트 ({seasonNo}년 차)
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            지명 순위별 기대 OVR 곡선 대비 현재 OVR로 평가 · 3년 차에 윤곽 확정 · 숨은 잠재력은 사용하지 않습니다
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select id="draft-retro-year" className="input-control" value={draftYear} onChange={(e) => setDraftYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y} 드래프트 ({seasonStartYearOf(currentDate) - y + 1}년 차)
              </option>
            ))}
          </select>
          <select className="input-control" value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
            <option value="all">리그 전체</option>
            <option value="mine">우리 구단 보유</option>
          </select>
          <select className="input-control" value={verdictFilter} onChange={(e) => setVerdictFilter(e.target.value as VerdictFilter)}>
            <option value="all">평가 전체</option>
            {(Object.keys(DRAFT_RETRO_VERDICT_META) as DraftRetroVerdict[]).map((v) => (
              <option key={v} value={v}>
                {DRAFT_RETRO_VERDICT_META[v].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
        {kpis.map((k) => (
          <div key={k.label} style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(15, 23, 42, 0.7)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{k.label}</div>
            <div className="font-mono" style={{ fontSize: 20, fontWeight: 900, color: k.color, marginTop: 2 }}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(0, 1fr)', gap: 14 }}>
        <div style={{ overflowX: 'auto', maxHeight: 420, overflowY: 'auto' }}>
          <table className="data-table" style={{ width: '100%', fontSize: 12 }}>
            <thead>
              <tr>
                <th>지명</th>
                <th>선수</th>
                <th>소속</th>
                <th>예상 스타일 → 현재</th>
                <th>지명 OVR</th>
                <th>현재 OVR</th>
                <th>기대치 대비</th>
                <th>평가</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 16 }}>
                    조건에 맞는 선수가 없습니다
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const vm = DRAFT_RETRO_VERDICT_META[r.verdict];
                return (
                  <tr key={r.playerId}>
                    <td className="font-mono">
                      {r.round}R #{r.pick}
                    </td>
                    <td>
                      <button type="button" className="player-link" style={{ fontWeight: 700 }} onClick={() => openPlayerProfile(r.playerId)}>
                        {r.name}
                      </button>
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', marginLeft: 4 }}>
                        {r.pos} · {r.age}세
                      </span>
                    </td>
                    <td style={{ color: r.teamId === userTeamId ? '#fdb927' : undefined, fontWeight: r.teamId === userTeamId ? 800 : 400 }}>{r.teamAbbr}</td>
                    <td className="font-mono" style={{ fontSize: 11 }}>
                      <span style={{ color: 'var(--text-muted)' }}>{r.draftTemplate ?? '—'}</span>
                      <span style={{ color: '#e8174b', margin: '0 4px' }}>→</span>
                      <span>{r.currentArchetype}</span>
                    </td>
                    <td className="font-mono">{r.draftOvr ?? '—'}</td>
                    <td className="font-mono" style={{ fontWeight: 800 }}>
                      {r.currentOvr}
                      {r.ovrGrowth !== null && (
                        <span style={{ fontSize: 10.5, marginLeft: 4, color: r.ovrGrowth >= 0 ? '#4ade80' : '#fb7185' }}>
                          ({r.ovrGrowth >= 0 ? '+' : ''}
                          {r.ovrGrowth})
                        </span>
                      )}
                    </td>
                    <td className="font-mono" style={{ color: r.diff >= 0 ? '#38bdf8' : '#fb7185' }}>
                      {r.diff >= 0 ? '+' : ''}
                      {r.diff.toFixed(1)}
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 3 }}>(기대 {r.expected.toFixed(0)})</span>
                    </td>
                    <td>
                      <span className={`badge ${vm.badge}`}>{vm.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <DiffBars title="지명 구간별 기대치 대비 평균" stats={report.byBand} />
          <DiffBars title="예상 스타일 템플릿 등급별 평균 (게임 내 지명자)" stats={report.byTemplateTier} />
          <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(253, 185, 39, 0.07)', border: '1px solid rgba(253, 185, 39, 0.3)' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#fdb927', marginBottom: 6 }}>리포트 주요 인사이트</div>
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
              {report.insights.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div style={{ fontSize: 11, color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
        ⚠ 템플릿 등급(SS/AS/RP)은 성공을 보장하지 않습니다 · 은퇴·해외 진출로 리그를 떠난 지명자는 집계에서 제외됩니다(생존 편향)
      </div>
    </div>
  );
}
