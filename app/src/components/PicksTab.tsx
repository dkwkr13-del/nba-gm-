import { Layers, ShieldAlert } from 'lucide-react';
import { getTeamCbaHistory } from '../engine/cbaRulesEngine';
import { PICK_PROTECTION_META } from '../engine/pickProtectionEngine';
import { useGameStore } from '../store/gameStore';

function classifyPick(text: string): { label: string; tone: 'green' | 'sky' | 'amber' | 'red' } {
  const low = text.toLowerCase();
  if (low.includes('30순위 강등')) return { label: '#30 강등 확정', tone: 'red' };
  if (low.includes('frozen')) return { label: '동결 (2nd AP)', tone: 'red' };
  if (low.includes('forfeited')) return { label: '몰수', tone: 'red' };
  if (low.startsWith('to ') && !low.includes('+')) {
    return low.includes('보호') ? { label: '보호 조건부 송출', tone: 'amber' } : { label: '트레이드됨', tone: 'red' };
  }
  if (low.includes('swap') || low.includes('more fav') || low.includes('less fav') || low.includes('most fav')) {
    return { label: '스왑 / 복합', tone: 'amber' };
  }
  if (low.includes('+')) return { label: '복수 보유', tone: 'sky' };
  return { label: '자팀 보유', tone: 'green' };
}

export function PicksTab() {
  const { teams, userTeamId, seasonStartYear } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const years = Array.from({ length: 7 }, (_, i) => String(seasonStartYear + 1 + i));
  const nextDraftYear = years[0];
  const cbaHistory = getTeamCbaHistory(team);
  const frozenPicks = cbaHistory.frozenFirstRoundPicks ?? [];

  // 이 구단이 관련된 모든 구조화된 픽 보호·스왑 의무 (송출 + 수령)
  const teamObligations = teams.flatMap((t) =>
    (t.picks.obligations ?? []).filter(
      (o) => o.originTeamId === team.id || o.recipientTeamId === team.id
    )
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="panel" id="picks-portfolio-panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2 className="panel-title">
            <Layers size={17} color="#fdb927" />
            {team.name} — {years[0]}~{years[years.length - 1]} 드래프트 픽 자산
          </h2>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            스텝이언 룰 · 2nd Apron 7년 픽 동결/강등 · 2028+ 픽 보호 &amp; 스왑 일반화 적용
          </span>
        </div>
        <div className="panel-body">
          {frozenPicks.length > 0 && (
            <div
              style={{
                marginBottom: 14,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(232, 23, 75, 0.12)',
                border: '1px solid rgba(232, 23, 75, 0.35)',
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                fontSize: 12,
              }}
            >
              <ShieldAlert size={15} color="#fb7185" style={{ flexShrink: 0 }} />
              <span>
                <strong style={{ color: '#fb7185' }}>2nd Apron 동결 픽 추적 중:</strong>{' '}
                {frozenPicks
                  .map(
                    (f) =>
                      `${f.year}년 1R (${f.movedToEndOfFirstRound ? '5년 중 3회 초과 → #30 강등 확정' : `${f.frozenAtSeason}-${String(f.frozenAtSeason + 1).slice(2)} 동결 · 4년 중 3회 미만 유지 시 해제`})`
                  )
                  .join(' · ')}
              </span>
            </div>
          )}

          <div className="picks-grid">
            {years.map((yr) => {
              const p1 = team.picks.firstRound[yr] ?? 'Own 1R';
              const p2 = team.picks.secondRound[yr] ?? 'Own 2R';
              const c1 = classifyPick(p1);
              const c2 = classifyPick(p2);
              return (
                <div key={yr} className="pick-year-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="pick-year-title">{yr} NBA DRAFT</div>
                    {yr === nextDraftYear && <span className="badge badge-sky">다음 드래프트</span>}
                  </div>

                  <div className="pick-round-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span className="pick-round-label">1ST ROUND</span>
                      <span className={`badge badge-${c1.tone}`}>{c1.label}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.45 }}>{p1}</div>
                  </div>

                  <div className="pick-round-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span className="pick-round-label">2ND ROUND</span>
                      <span className={`badge badge-${c2.tone}`}>{c2.label}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{p2}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Phase 25: Active Structured Protections & Swaps Registry */}
      <div className="panel" id="picks-obligations-panel">
        <div className="panel-header">
          <h3 className="panel-title">트레이드 체결 보호 픽 · 픽 스왑 권리 원장 ({teamObligations.length}건)</h3>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            드래프트 로터리 당일 보호 발동·차년도 이월·2R 전환·스왑 행사가 자동 정산됩니다.
          </span>
        </div>
        <div className="panel-body">
          {teamObligations.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              아직 게임 내 트레이드로 체결된 2028+ 보호 픽 또는 스왑 권리가 없습니다. 트레이드 머신에서 1라운드 픽 선택 후 보호 조건(Top-4/Top-10/로터리)이나 픽 스왑 권리를 설정해 보세요.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {teamObligations.map((ob) => {
                const isIncoming = ob.recipientTeamId === team.id;
                const protMeta = PICK_PROTECTION_META[ob.protection];
                return (
                  <div
                    key={ob.id}
                    className="pick-round-box"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className={`badge ${isIncoming ? 'badge-green' : 'badge-amber'}`}>
                        {isIncoming ? '수령 권리' : '송출 의무'}
                      </span>
                      <strong className="font-mono" style={{ fontSize: 12.5 }}>
                        {ob.year} {ob.round} ({ob.originTeamId} → {ob.recipientTeamId})
                      </strong>
                      <span className="badge badge-sky">
                        {ob.kind === 'swap' ? '픽 스왑 권리' : protMeta.label}
                      </span>
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {ob.note ?? protMeta.rolloverDesc}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
