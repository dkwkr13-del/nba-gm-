import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Briefcase,
  Crosshair,
  Flame,
  Lock,
  Radio,
  Search,
  Sparkles,
  Tag,
  Wallet,
} from 'lucide-react';
import {
  buildLeagueGmProfiles,
  buildTeamGmProfile,
  computePivotWatchlist,
  type TeamGmIntelligenceProfile,
  type TeamMarketTier,
} from '../../state/facades/aiFacade';
import { useGameStore } from '../../state/gameStore';
import type { Team } from '../../types/game';
import { formatMillions } from '../../utils/format';

function tierStyle(tier: TeamMarketTier): { badgeClass: string; border: string; accent: string } {
  switch (tier) {
    case 'contender':
      return {
        badgeClass: 'badge-amber',
        border: 'rgba(253, 185, 39, 0.45)',
        accent: '#fdb927',
      };
    case 'buyer':
      return {
        badgeClass: 'badge-sky',
        border: 'rgba(56, 189, 248, 0.4)',
        accent: '#38bdf8',
      };
    case 'seller':
      return {
        badgeClass: 'badge-red',
        border: 'rgba(232, 23, 75, 0.42)',
        accent: '#fb7185',
      };
    case 'tanking':
      return {
        badgeClass: 'badge-muted',
        border: 'rgba(168, 85, 247, 0.48)',
        accent: '#c084fc',
      };
  }
}

export function PartnerGmBriefingStrip({
  partnerTeams,
}: {
  partnerTeams: Team[];
}) {
  const { teams, cba, seasonStartYear, deadlineMarket, openPlayerProfile } = useGameStore();
  const fireSaleTeamIds = deadlineMarket?.fireSaleTeamIds;

  const profiles = useMemo(
    () => partnerTeams.map((t) => buildTeamGmProfile(t, teams, cba, seasonStartYear, fireSaleTeamIds)),
    [partnerTeams, teams, cba, seasonStartYear, fireSaleTeamIds]
  );

  if (profiles.length === 0) return null;

  return (
    <div
      id="trade-partner-gm-briefing"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: 10,
      }}
    >
      {profiles.map((p) => {
        const ts = tierStyle(p.marketTier);
        return (
          <div
            key={p.teamId}
            className="settings-card"
            style={{
              padding: '10px 12px',
              borderColor: ts.border,
              background: 'rgba(15, 23, 42, 0.78)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  className="team-monogram"
                  style={{ width: 24, height: 24, fontSize: 10, background: p.primaryColor }}
                >
                  {p.teamAbbr}
                </span>
                <strong style={{ fontSize: 12.5 }}>
                  GM {p.gmName} · <span style={{ color: ts.accent }}>{p.gmArchetypeLabel}</span>
                </strong>
              </div>
              <span className={`badge ${ts.badgeClass}`} style={{ fontSize: 10 }}>
                {p.marketTierLabel}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Win-Now</span>
                  <strong className="font-mono" style={{ color: '#fdb927' }}>{p.winNowScore}%</strong>
                </div>
                <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                  <div style={{ width: `${p.winNowScore}%`, height: '100%', background: 'linear-gradient(90deg, #f59e0b, #e8174b)' }} />
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Future Picks</span>
                  <strong className="font-mono" style={{ color: '#38bdf8' }}>{p.futurePicksScore}%</strong>
                </div>
                <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                  <div style={{ width: `${p.futurePicksScore}%`, height: '100%', background: 'linear-gradient(90deg, #38bdf8, #a855f7)' }} />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
              <span>
                <strong style={{ color: '#fb7185' }}>🔒 언터처블:</strong>{' '}
                {p.untouchables.length > 0
                  ? p.untouchables.map((u, idx) => (
                      <span key={u.id}>
                        {idx > 0 ? ', ' : ''}
                        <button
                          type="button"
                          className="player-link"
                          style={{ fontSize: 11 }}
                          onClick={() => openPlayerProfile(u.id)}
                        >
                          {u.name}
                        </button>
                      </span>
                    ))
                  : '없음 (전원 협상 가능)'}
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: '#4ade80' }}>🎯 핵심 니즈:</strong> {p.teamNeeds.slice(0, 2).join(', ')}
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: '#38bdf8' }}>💰 캡:</strong> {p.capFlexibility.label} ({p.capFlexibility.detailText})
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AiGmMarketPanel({
  onSelectTradePartner,
}: {
  onSelectTradePartner?: (teamId: string) => void;
}) {
  const {
    teams,
    userTeamId,
    cba,
    seasonStartYear,
    deadlineMarket,
    openPlayerProfile,
    openTradeWithTeam,
  } = useGameStore();

  const [tierFilter, setTierFilter] = useState<'all' | TeamMarketTier>('all');
  const [confFilter, setConfFilter] = useState<'ALL' | 'East' | 'West'>('ALL');
  const [query, setQuery] = useState('');

  const fireSaleTeamIds = useMemo(
    () => deadlineMarket?.fireSaleTeamIds ?? [],
    [deadlineMarket?.fireSaleTeamIds]
  );
  const marketShifts = useMemo(
    () => deadlineMarket?.marketShifts ?? [],
    [deadlineMarket?.marketShifts]
  );

  const { profiles, overview } = useMemo(
    () => buildLeagueGmProfiles(teams, cba, seasonStartYear, fireSaleTeamIds),
    [teams, cba, seasonStartYear, fireSaleTeamIds]
  );

  const pivotWatchlist = useMemo(
    () => computePivotWatchlist(teams, cba, userTeamId, fireSaleTeamIds),
    [teams, cba, userTeamId, fireSaleTeamIds]
  );

  const filteredProfiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (tierFilter !== 'all' && p.marketTier !== tierFilter) return false;
      if (confFilter !== 'ALL' && p.conference !== confFilter) return false;
      if (q) {
        const hay = [
          p.teamName,
          p.teamAbbr,
          p.gmName,
          p.gmArchetypeLabel,
          ...p.untouchables.map((u) => u.name),
          ...p.tradeBlockTargets.map((b) => b.player.name),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [profiles, tierFilter, confFilter, query]);

  const handleOpenTradeById = (teamId: string) => {
    if (onSelectTradePartner) {
      onSelectTradePartner(teamId);
    } else {
      openTradeWithTeam(teamId);
    }
  };

  const handleOpenTrade = (p: TeamGmIntelligenceProfile) => {
    handleOpenTradeById(p.teamId);
  };

  return (
    <div id="ai-gm-market-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Phase 13B: Mid-Season Market Shifts & Fire-Sale Alert Tracker */}
      <div
        id="market-shift-alerts-panel"
        className="panel"
        style={{
          borderColor: marketShifts.length > 0 ? 'rgba(232, 23, 75, 0.58)' : 'rgba(253, 185, 39, 0.38)',
        }}
      >
        <div
          className="panel-header"
          style={{
            flexWrap: 'wrap',
            gap: 8,
            background:
              marketShifts.length > 0
                ? 'linear-gradient(135deg, rgba(232, 23, 75, 0.16), rgba(253, 185, 39, 0.1))'
                : 'linear-gradient(135deg, rgba(253, 185, 39, 0.1), rgba(56, 189, 248, 0.08))',
          }}
        >
          <h3 className="panel-title">
            <Radio size={15} color={marketShifts.length > 0 ? '#e8174b' : '#fdb927'} />
            시즌 중 AI 구단 노선 급변 · 파이어세일 속보 레이더
            {marketShifts.length > 0 && (
              <span className="badge badge-red">{marketShifts.length}건 발생</span>
            )}
            {fireSaleTeamIds.length > 0 && (
              <span className="badge badge-amber">🔥 파이어세일 {fireSaleTeamIds.length}구단 (-7% 할인)</span>
            )}
          </h3>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            성적 급락·연패·에이스 장기 부상 발생 시 소식함 속보 + 긴급 AI 트레이드 오퍼 자동 발송
          </span>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px' }}>
          {marketShifts.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 10 }}>
              {marketShifts.slice(0, 6).map((s) => {
                const isFire = s.type === 'fire_sale' || s.type === 'injury_retool';
                const isSurge = s.type === 'buyer_surge';
                return (
                  <div
                    key={s.id}
                    className="settings-card"
                    style={{
                      padding: '10px 12px',
                      borderColor: isFire
                        ? 'rgba(232, 23, 75, 0.65)'
                        : isSurge
                          ? 'rgba(74, 222, 128, 0.5)'
                          : 'rgba(253, 185, 39, 0.45)',
                      background: 'rgba(15, 23, 42, 0.84)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={`badge ${isFire ? 'badge-red' : isSurge ? 'badge-green' : 'badge-amber'}`}>
                          {s.prevStance} → {s.newStance}
                        </span>
                        <strong style={{ fontSize: 12.5, color: '#f8fafc' }}>
                          {s.teamAbbr} · GM {s.gmName}
                        </strong>
                        {s.discountPct > 0 && (
                          <span className="badge badge-red font-mono" style={{ fontSize: 10 }}>
                            🔥 매각 할인 -{s.discountPct}%
                          </span>
                        )}
                      </div>
                      <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {s.date}
                      </span>
                    </div>

                    <div style={{ fontSize: 12, fontWeight: 700, color: isFire ? '#fda4af' : '#e2e8f0' }}>
                      {s.headline}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      배경: {s.triggerReason}
                    </div>

                    {s.featuredPlayers.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center', marginTop: 2 }}>
                        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>신규 매물:</span>
                        {s.featuredPlayers.map((fp) => (
                          <button
                            key={fp.playerId}
                            type="button"
                            className="badge badge-sky"
                            style={{ cursor: 'pointer', fontSize: 10.5, border: 'none' }}
                            onClick={() => openPlayerProfile(fp.playerId)}
                          >
                            {fp.name} ({fp.ovr} · {formatMillions(fp.salary)})
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                      <button
                        id={`btn-shift-trade-${s.teamAbbr}`}
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleOpenTradeById(s.teamId)}
                      >
                        <ArrowLeftRight size={12} />
                        {isFire ? '🔥 파이어세일 즉시 협상' : '트레이드 협상 열기'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={14} color="#fdb927" />
                <span>
                  아직 확정된 시즌 중 노선 급변 속보는 없습니다. 정규시즌 진행 중 아래 <strong>셀러 전환 위험 워치리스트</strong> 구단들이 부진·연패·에이스 부상에 빠지면 긴급 파이어세일 속보와 AI 오퍼가 소식함으로 발송됩니다.
                </span>
              </div>
              {pivotWatchlist.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8 }}>
                  {pivotWatchlist.map((w) => (
                    <div
                      key={w.teamId}
                      className="settings-card"
                      style={{
                        padding: '8px 10px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        background: 'rgba(15, 23, 42, 0.72)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 22, height: 22, fontSize: 9.5, background: w.primaryColor }}
                          >
                            {w.teamAbbr}
                          </span>
                          <strong style={{ fontSize: 12 }}>{w.teamAbbr}</strong>
                          <span className="badge badge-amber" style={{ fontSize: 9.5 }}>{w.riskLabel}</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                          {w.riskReason} · 주목: <span style={{ color: '#38bdf8' }}>{w.keyVetName} ({w.keyVetOvr})</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ flexShrink: 0 }}
                        onClick={() => handleOpenTradeById(w.teamId)}
                      >
                        타진
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Header & Market Telemetry */}
      <div className="panel" style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}>
        <div
          className="panel-header"
          style={{
            flexWrap: 'wrap',
            gap: 10,
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.14), rgba(232, 23, 75, 0.08))',
          }}
        >
          <div>
            <h2 className="panel-title">
              <Briefcase size={17} color="#38bdf8" />
              리그 {overview.totalTeams}구단 AI 단장 성향 &amp; 트레이드 시장 동향 센터
            </h2>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              각 AI 단장의 실시간 노선·언터처블·팀 니즈·캡 유연성은 트레이드 협상 AI 수락 기준에 직접 연동됩니다.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div className="settings-card" style={{ padding: '6px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>AI 단장 활동성</div>
              <div className="font-mono" style={{ fontSize: 13, fontWeight: 800, color: '#4ade80' }}>
                {overview.activityLevelLabel} ({overview.activeMarketTeams}구단)
              </div>
            </div>
            <div className="settings-card" style={{ padding: '6px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>시장 구도</div>
              <div className="font-mono" style={{ fontSize: 13, fontWeight: 800, color: '#fdb927' }}>
                매수 {overview.contenderCount + overview.buyerCount} vs 매각 {overview.sellerCount + overview.tankingCount}
              </div>
            </div>
            <div className="settings-card" style={{ padding: '6px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>트레이드 블록 매물</div>
              <div className="font-mono" style={{ fontSize: 13, fontWeight: 800, color: '#38bdf8' }}>
                {overview.tradeBlockTotal}명
              </div>
            </div>
          </div>
        </div>

        {/* Tier Filter + Conference Filter + Search */}
        <div
          className="panel-body"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            padding: '12px 14px',
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                { id: 'all', label: `전체 (${overview.totalTeams})` },
                { id: 'contender', label: `우승 도전 (${overview.contenderCount})` },
                { id: 'buyer', label: `바이어 (${overview.buyerCount})` },
                { id: 'seller', label: `셀러 (${overview.sellerCount})` },
                { id: 'tanking', label: `리빌딩/탱킹 (${overview.tankingCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                id={`gm-filter-${f.id}`}
                type="button"
                className={`btn btn-sm ${tierFilter === f.id ? 'btn-primary' : ''}`}
                onClick={() => setTierFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="filter-group">
              {(['ALL', 'East', 'West'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`filter-btn ${confFilter === c ? 'active' : ''}`}
                  style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
                  onClick={() => setConfFilter(c)}
                >
                  {c === 'ALL' ? '전체' : c === 'East' ? '동부' : '서부'}
                </button>
              ))}
            </div>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: 9, color: 'var(--text-muted)' }} />
              <input
                id="input-gm-market-search"
                className="search-input"
                style={{ paddingLeft: 28, width: 200 }}
                placeholder="구단 · 단장 · 선수명 검색..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Team AI GM Intelligence Cards Grid */}
      <div
        id="ai-gm-cards-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
          gap: 14,
        }}
      >
        {filteredProfiles.map((p) => {
          const ts = tierStyle(p.marketTier);
          const isUser = p.teamId === userTeamId;
          return (
            <div
              key={p.teamId}
              className="panel"
              style={{
                borderColor: p.isFireSale
                  ? 'rgba(232, 23, 75, 0.85)'
                  : isUser
                    ? 'rgba(56, 189, 248, 0.7)'
                    : ts.border,
                background: p.isFireSale
                  ? 'linear-gradient(180deg, rgba(45, 16, 28, 0.96), rgba(10, 14, 26, 0.98))'
                  : 'linear-gradient(180deg, rgba(17, 24, 39, 0.96), rgba(10, 14, 26, 0.98))',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Card Header */}
              <div
                style={{
                  padding: '12px 14px',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    className="team-monogram"
                    style={{ width: 34, height: 34, fontSize: 12, background: p.primaryColor, flexShrink: 0 }}
                  >
                    {p.teamAbbr}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14, color: '#f8fafc' }}>{p.teamName}</strong>
                      {isUser && <span className="badge badge-sky" style={{ fontSize: 9.5 }}>MY TEAM</span>}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {p.conference === 'East' ? '동부' : '서부'} {p.confRank}위 · {p.wins}승 {p.losses}패 · OVR {p.teamOvr} · GM {p.gmName}
                    </div>
                  </div>
                </div>
                <span className={`badge ${ts.badgeClass}`} style={{ fontSize: 10.5, flexShrink: 0 }}>
                  {p.marketTierLabel}
                </span>
              </div>

              {/* Card Body */}
              <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 11, flex: 1 }}>
                {/* Win-Now vs Future Picks Dual Bars */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                        <Flame size={11} style={{ display: 'inline', marginRight: 3, color: '#fdb927' }} />
                        Win-Now (즉시전력 선호)
                      </span>
                      <strong className="font-mono" style={{ color: '#fdb927' }}>{p.winNowScore}%</strong>
                    </div>
                    <div style={{ height: 6, borderRadius: 99, background: 'rgba(148,163,184,0.16)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${p.winNowScore}%`,
                          height: '100%',
                          background: 'linear-gradient(90deg, #fdb927, #e8174b)',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                        <Sparkles size={11} style={{ display: 'inline', marginRight: 3, color: '#38bdf8' }} />
                        Future Picks (미래 픽·유망주 중시)
                      </span>
                      <strong className="font-mono" style={{ color: '#38bdf8' }}>{p.futurePicksScore}%</strong>
                    </div>
                    <div style={{ height: 6, borderRadius: 99, background: 'rgba(148,163,184,0.16)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${p.futurePicksScore}%`,
                          height: '100%',
                          background: 'linear-gradient(90deg, #38bdf8, #a855f7)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 2x2 Structured Info Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {/* 1. Untouchables */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: 'rgba(15, 23, 42, 0.72)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#fb7185', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Lock size={11} /> 언터처블 (Untouchable)
                    </div>
                    {p.untouchables.length === 0 ? (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>없음 (전원 협상 개방)</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {p.untouchables.map((u) => (
                          <div key={u.id} style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                            <button
                              type="button"
                              className="player-link truncate-line"
                              style={{ fontSize: 11.5, fontWeight: 700, textAlign: 'left' }}
                              onClick={() => openPlayerProfile(u.id)}
                            >
                              {u.name}
                            </button>
                            <span className="font-mono" style={{ fontSize: 10.5, color: '#fdb927', flexShrink: 0 }}>
                              {u.ovr}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 2. Trade Block */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: 'rgba(15, 23, 42, 0.72)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#38bdf8', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Tag size={11} /> 트레이드 블록 (Trade Block)
                    </div>
                    {p.tradeBlockTargets.length === 0 ? (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>현 로스터 유지 기조</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {p.tradeBlockTargets.slice(0, 2).map((tb) => (
                          <div key={tb.player.id} style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                            <button
                              type="button"
                              className="player-link truncate-line"
                              style={{ fontSize: 11.5, textAlign: 'left' }}
                              onClick={() => openPlayerProfile(tb.player.id)}
                            >
                              {tb.player.name}
                            </button>
                            <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)', flexShrink: 0 }}>
                              {tb.player.ovr}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 3. Team Needs */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: 'rgba(15, 23, 42, 0.72)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#4ade80', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Crosshair size={11} /> 목표 타겟 (Team Needs)
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {p.teamNeeds.slice(0, 2).join(' · ')}
                    </div>
                  </div>

                  {/* 4. Cap Flexibility & 1R Picks */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: 'rgba(15, 23, 42, 0.72)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#fdb927', marginBottom: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Wallet size={11} /> 캡 유연성
                      </span>
                      <span className="font-mono" style={{ fontSize: 10, color: '#38bdf8' }}>
                        1R {p.capFlexibility.firstRoundPickCount}장
                      </span>
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#f8fafc' }}>
                      {p.capFlexibility.label}{' '}
                      <span style={{ fontWeight: 400, fontSize: 10.5, color: 'var(--text-muted)' }}>
                        ({p.capFlexibility.detailText})
                      </span>
                    </div>
                    <div style={{ height: 4, borderRadius: 99, background: 'rgba(148,163,184,0.18)', marginTop: 5, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${p.capFlexibility.gaugePct}%`,
                          height: '100%',
                          background:
                            p.capFlexibility.gaugePct >= 70
                              ? '#4ade80'
                              : p.capFlexibility.gaugePct >= 40
                                ? '#38bdf8'
                                : '#e8174b',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer: GM Archetype & Action */}
                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 8,
                    borderTop: '1px solid rgba(148, 163, 184, 0.14)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', minWidth: 0 }}>
                    <strong style={{ color: ts.accent }}>{p.gmArchetypeLabel}</strong>
                    <div className="truncate-line" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 1 }}>
                      {p.gmSummaryNote}
                    </div>
                  </div>
                  {!isUser && (
                    <button
                      id={`btn-gm-trade-${p.teamAbbr}`}
                      type="button"
                      className="btn btn-sm btn-sky"
                      style={{ flexShrink: 0 }}
                      onClick={() => handleOpenTrade(p)}
                    >
                      <ArrowLeftRight size={12} />
                      협상
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredProfiles.length === 0 && (
          <div className="panel" style={{ gridColumn: '1 / -1', padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
            검색 조건에 일치하는 구단이 없습니다. 필터를 초기화해 주세요.
          </div>
        )}
      </div>
    </div>
  );
}
