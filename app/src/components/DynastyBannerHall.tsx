import { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Crown,
  Flame,
  Landmark,
  ScrollText,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { computeDynastyLegacyProfile } from '../engine/dynastyCeremonyEngine';
import { useGameStore } from '../store/gameStore';
import { formatMillions } from '../utils/format';

export function DynastyBannerHall() {
  const {
    season,
    teams,
    userTeamId,
    business,
    gmCareer,
    seasonHistory,
    leagueRecords,
    hallOfFame,
    nbaCup,
    setActiveTab,
    openRingCeremony,
    openJerseyCeremony,
    openHofCeremony,
    retireJerseyForUserTeam,
  } = useGameStore();

  const userTeam = useMemo(
    () => teams.find((t) => t.id === userTeamId) ?? teams[0],
    [teams, userTeamId]
  );

  const userChampionships = useMemo(
    () => seasonHistory.filter((h) => h.championId === userTeamId),
    [seasonHistory, userTeamId]
  );

  const userCupTitles = useMemo(
    () => seasonHistory.filter((h) => h.cupChampionId === userTeamId),
    [seasonHistory, userTeamId]
  );

  const userRetired = useMemo(
    () => (leagueRecords?.retiredJerseys ?? []).filter((j) => j.teamId === userTeamId),
    [leagueRecords, userTeamId]
  );

  const userRings = useMemo(
    () => (leagueRecords?.championshipRings ?? []).filter((r) => r.teamId === userTeamId),
    [leagueRecords, userTeamId]
  );

  const ceremonyLog = useMemo(
    () => (leagueRecords?.ceremonyLog ?? []).filter((c) => c.teamId === userTeamId),
    [leagueRecords, userTeamId]
  );

  const legacyProfile = useMemo(
    () =>
      computeDynastyLegacyProfile({
        userTeam: userTeam ?? null,
        seasonHistory,
        leagueRecords,
        hallOfFame,
        gmCareer,
      }),
    [userTeam, seasonHistory, leagueRecords, hallOfFame, gmCareer]
  );

  const [ceremonyJerseyId, setCeremonyJerseyId] = useState<string | null>(
    userRetired[0]?.id ?? null
  );
  const spotlightJersey =
    userRetired.find((j) => j.id === ceremonyJerseyId) ?? userRetired[0] ?? null;

  const primaryColor = userTeam?.colors.primary ?? '#fdb927';
  const legacyPct = Math.min(100, Math.round((legacyProfile.legacyScore / 1000) * 100));

  return (
    <div id="dynasty-banner-hall" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Phase 40-D Top Hero: Dynasty Legacy Meter & Ceremony Command Bar */}
      <div
        id="dynasty-legacy-header"
        className="card"
        style={{
          background: `linear-gradient(135deg, rgba(17,24,39,0.98) 0%, ${primaryColor}26 52%, rgba(253,185,39,0.12) 100%)`,
          borderColor: 'rgba(253, 185, 39, 0.52)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Crown size={18} color="#fdb927" />
              <span style={{ fontSize: 16, fontWeight: 900, color: '#fff' }}>
                {userTeam?.name ?? '구단'} 다이너스티 명예의 전당 &amp; 세리머니 홀
              </span>
              <span className="badge badge-amber" style={{ fontWeight: 800 }}>
                Phase 40-D · {legacyProfile.tierLabel}
              </span>
              <span className="badge badge-sky font-mono">
                레거시 {legacyProfile.legacyScore} / 1,000pt
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#cbd5e1' }}>
              통산 우승 반지 <strong style={{ color: '#fdb927' }}>{legacyProfile.totalTitleCount}개</strong> (역대{' '}
              {legacyProfile.historicalTitleCount} + 재임 {legacyProfile.userEraRings}) · 영구결번{' '}
              <strong>{legacyProfile.retiredJerseyCount}명</strong> · 세리머니 개최{' '}
              <strong>{legacyProfile.ceremonyCount}회</strong>
              {business && (
                <>
                  {' '}
                  · 구단 현금{' '}
                  <strong id="dynasty-cash-pill" className="font-mono" style={{ color: '#4ade80' }}>
                    {formatMillions(business.cashReserve)}
                  </strong>{' '}
                  · 팬 만족도 <strong className="font-mono">{business.fanSatisfaction}%</strong>
                </>
              )}
            </div>
            {/* Legacy Gauge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 460 }}>
              <div
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 99,
                  background: 'rgba(148,163,184,0.2)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${legacyPct}%`,
                    height: '100%',
                    borderRadius: 99,
                    background: `linear-gradient(90deg, ${legacyProfile.tierColor}, #fdb927)`,
                  }}
                />
              </div>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>
                {legacyProfile.nextTierGap > 0
                  ? `다음 등급: ${legacyProfile.nextTierLabel} (-${legacyProfile.nextTierGap}pt)`
                  : '최고 왕조 등급 달성!'}
              </span>
            </div>
          </div>

          {/* 3 Direct Ceremony Launch Buttons */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="btn-dynasty-open-ring-ceremony"
              type="button"
              className="btn btn-sm btn-primary"
              style={{
                background: 'linear-gradient(90deg, #d97706, #fdb927)',
                borderColor: '#fde68a',
                color: '#0a0e1a',
                fontWeight: 900,
              }}
              onClick={() => openRingCeremony(userRings[0]?.id)}
            >
              <Trophy size={13} /> 💍 우승 반지 수여식 개최
            </button>
            {spotlightJersey && (
              <button
                id="btn-dynasty-open-jersey-ceremony"
                type="button"
                className="btn btn-sm"
                style={{
                  background: 'rgba(56,189,248,0.16)',
                  borderColor: 'rgba(56,189,248,0.55)',
                  color: '#7dd3fc',
                  fontWeight: 800,
                }}
                onClick={() => openJerseyCeremony(spotlightJersey.id)}
              >
                <Star size={13} /> 👕 영구결번 세리머니
              </button>
            )}
            <button
              id="btn-dynasty-open-hof-ceremony"
              type="button"
              className="btn btn-sm"
              style={{
                background: 'rgba(16,185,129,0.16)',
                borderColor: 'rgba(16,185,129,0.52)',
                color: '#4ade80',
                fontWeight: 800,
              }}
              onClick={() => openHofCeremony()}
            >
              <Landmark size={13} /> 🏛️ 명예의 전당 헌액식
            </button>
          </div>
        </div>
      </div>

      {/* Section 1: Arena Rafters & Championship Ring Vault */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(180deg, rgba(17,24,39,0.98) 0%, rgba(10,14,26,0.98) 100%)',
          borderColor: 'rgba(253, 185, 39, 0.35)',
        }}
      >
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#fdb927' }}>
              <Trophy size={16} />
              아레나 천장 우승 배너 &amp; 챔피언십 링 볼트 (CHAMPIONSHIP RAFTERS &amp; RING VAULT)
            </span>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              파이널 우승 시 커스텀 다이아몬드 반지가 자동 주조되며, 개막전 천장 배너 게양식과 단장 연설 보너스를 수령할 수 있습니다.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="badge badge-amber">재임 우승 {userChampionships.length}회</span>
            <span className="badge badge-sky">
              NBA 컵 우승 {userCupTitles.length + (nbaCup?.championId === userTeamId ? 1 : 0)}회
            </span>
            <span className="badge badge-green">보유 반지 아티팩트 {userRings.length}개</span>
          </div>
        </div>

        {/* Hanging Rafters Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(168px, 1fr))',
            gap: 14,
            padding: '10px 4px',
          }}
        >
          {userChampionships.map((ch) => {
            const matchedRing = userRings.find((r) => r.season === ch.season);
            return (
              <div
                key={`banner-${ch.season}`}
                style={{
                  position: 'relative',
                  padding: '16px 12px 18px',
                  borderRadius: '6px 6px 26px 26px',
                  background: `linear-gradient(180deg, ${primaryColor}dd 0%, #111827 100%)`,
                  border: '2px solid #fdb927',
                  textAlign: 'center',
                  boxShadow: '0 10px 24px rgba(0,0,0,0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', color: '#fef08a' }}>
                  NBA CHAMPIONS
                </div>
                <Trophy size={26} color="#fdb927" style={{ margin: '4px auto' }} />
                <div className="font-display" style={{ fontSize: 22, fontWeight: 900, color: '#ffffff' }}>
                  {ch.season}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#fde68a' }}>{userTeam?.abbr}</div>
                <div style={{ fontSize: 10, color: '#e2e8f0' }}>FMVP: {ch.finalsMvp?.name ?? '-'}</div>
                <div style={{ fontSize: 9.5, color: '#cbd5e1' }}>vs {ch.runnerUpName}</div>
                {matchedRing && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{
                      marginTop: 6,
                      padding: '3px 8px',
                      fontSize: 10,
                      borderColor: '#fde68a',
                      color: '#fef08a',
                      background: 'rgba(10,14,26,0.7)',
                    }}
                    onClick={() => openRingCeremony(matchedRing.id)}
                  >
                    {matchedRing.bannerRaised ? '💍 반지 다시보기' : '💍 링 수여식 개최'}
                  </button>
                )}
              </div>
            );
          })}

          {/* Commemorative Ring Artifact Cards (if raised via Ring Night) */}
          {userRings
            .filter((r) => !userChampionships.some((ch) => ch.season === r.season))
            .map((r) => (
              <div
                key={r.id}
                style={{
                  padding: '15px 12px 18px',
                  borderRadius: '6px 6px 26px 26px',
                  background: `linear-gradient(180deg, ${primaryColor}aa 0%, #0f172a 100%)`,
                  border: '2px solid #fdb927',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <div style={{ fontSize: 9.5, fontWeight: 800, color: '#fef08a', letterSpacing: '0.1em' }}>
                  RING #{r.ringNumber} · {r.caratCount}CT
                </div>
                <Crown size={24} color="#fdb927" />
                <div className="font-display" style={{ fontSize: 18, fontWeight: 900, color: '#fff' }}>
                  {r.season}
                </div>
                <div style={{ fontSize: 10.5, color: '#fde68a', fontWeight: 700 }}>
                  {r.bannerRaised ? '✅ 천장 배너 게양 완료' : '링 세리머니 대기'}
                </div>
                <div style={{ fontSize: 10, color: '#cbd5e1' }}>MVP: {r.finalsMvpName}</div>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '3px 8px', fontSize: 10, marginTop: 4 }}
                  onClick={() => openRingCeremony(r.id)}
                >
                  💍 세리머니 재현
                </button>
              </div>
            ))}

          {/* Current Season Active Challenge Slot */}
          <div
            style={{
              padding: '16px 12px 22px',
              borderRadius: '6px 6px 26px 26px',
              background: 'rgba(15, 23, 42, 0.72)',
              border: '2px dashed rgba(253, 185, 39, 0.45)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Sparkles size={22} color="#fdb927" />
            <div className="font-display" style={{ fontSize: 18, fontWeight: 800, color: '#f8fafc' }}>
              {season}
            </div>
            <div style={{ fontSize: 11, color: '#fdb927', fontWeight: 700 }}>우승 배너 도전 중</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              현재 {userTeam?.wins ?? 0}승 {userTeam?.losses ?? 0}패
            </div>
          </div>

          {/* NBA Cup Banner if won */}
          {(nbaCup?.championId === userTeamId || userCupTitles.length > 0) && (
            <div
              style={{
                padding: '16px 12px 22px',
                borderRadius: '6px 6px 26px 26px',
                background: 'linear-gradient(180deg, rgba(56,189,248,0.45) 0%, #0f172a 100%)',
                border: '2px solid #38bdf8',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.1em', color: '#7dd3fc' }}>
                EMIRATES NBA CUP
              </div>
              <Award size={24} color="#38bdf8" style={{ margin: '8px auto 6px' }} />
              <div className="font-display" style={{ fontSize: 18, fontWeight: 900, color: '#ffffff' }}>
                {nbaCup?.championId === userTeamId ? season : userCupTitles[0]?.season}
              </div>
              <div style={{ fontSize: 10.5, color: '#e0f2fe', marginTop: 4 }}>인시즌 컵 챔피언</div>
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Retired Jersey Rafters, Ceremony Spotlight & 1-Click Candidate Induction */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Star size={15} color="#38bdf8" />
            영구결번 래프터 &amp; 세리머니 헌정관 ({userTeam?.abbr} · {userRetired.length}명)
          </span>
          <button type="button" className="btn btn-sm" onClick={() => setActiveTab('news')}>
            NBA 뉴스룸 특집 보기 →
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {userRetired.length === 0 ? (
            <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>
              아직 {userTeam?.name}의 영구결번 헌정 기록이 없습니다. 아래 추천 레전드 또는 [영구결번 &amp; 역대 신기록실]에서 첫 영구결번 세리머니를 열어 보세요!
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 330px', gap: 14, alignItems: 'start' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))', gap: 10 }}>
                {userRetired.map((j) => {
                  const selected = spotlightJersey?.id === j.id;
                  return (
                    <button
                      key={j.id}
                      id={`btn-dynasty-jersey-tile-${j.jerseyNumber}`}
                      type="button"
                      onClick={() => setCeremonyJerseyId(j.id)}
                      style={{
                        padding: '12px 8px',
                        borderRadius: 10,
                        background: selected
                          ? `linear-gradient(180deg, ${primaryColor}55 0%, #0f172a 100%)`
                          : '#0b1220',
                        border: selected ? '1.5px solid #fdb927' : '1px solid var(--border-subtle)',
                        textAlign: 'center',
                        cursor: 'pointer',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div className="font-mono" style={{ fontSize: 26, fontWeight: 900, color: '#fdb927', lineHeight: 1.1 }}>
                        #{j.jerseyNumber}
                      </div>
                      <div style={{ fontWeight: 800, fontSize: 12, marginTop: 4 }}>{j.playerName}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                        헌정 {j.retiredSeason}
                      </div>
                    </button>
                  );
                })}
              </div>

              {spotlightJersey && (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: 'rgba(15, 23, 42, 0.88)',
                    border: '1px solid rgba(253, 185, 39, 0.44)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fdb927', letterSpacing: '0.08em' }}>
                    JERSEY RETIREMENT CEREMONY
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 900, color: '#fff' }}>
                    #{spotlightJersey.jerseyNumber} {spotlightJersey.playerName}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: 700 }}>
                    {spotlightJersey.honorsLabel}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {spotlightJersey.teamAbbr} · 헌정 시즌 {spotlightJersey.retiredSeason}
                  </div>
                  <p style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.5, margin: 0 }}>
                    &ldquo;{spotlightJersey.dedicationNote}&rdquo;
                  </p>
                  <button
                    id="btn-dynasty-replay-jersey-ceremony"
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{
                      marginTop: 4,
                      justifyContent: 'center',
                      background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                      borderColor: '#7dd3fc',
                      color: '#0a0e1a',
                      fontWeight: 800,
                    }}
                    onClick={() => openJerseyCeremony(spotlightJersey.id)}
                  >
                    <Flame size={13} /> 🎉 영구결번 천장 게양식 개최
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 1-Click Recommended Franchise Jersey Retirement Candidates */}
          {legacyProfile.jerseyCandidates.length > 0 && (
            <div
              id="dynasty-jersey-candidates-box"
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: 'rgba(10,14,26,0.78)',
                border: '1px solid rgba(56,189,248,0.28)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 800, color: '#7dd3fc' }}>
                ✨ 프랜차이즈 영구결번 추천 후보 — 1클릭 등번호 영구 헌액 &amp; 즉시 세리머니 개최
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
                {legacyProfile.jerseyCandidates.map((cand, idx) => (
                  <div
                    key={cand.playerId}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: 'rgba(15,23,42,0.88)',
                      border: '1px solid rgba(148,163,184,0.2)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                        <span className="font-mono" style={{ color: '#fdb927', marginRight: 5 }}>
                          #{cand.suggestedNumber}
                        </span>
                        {cand.playerName}
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                        {cand.pos} · {cand.age}세 · OVR {cand.ovr}
                      </div>
                    </div>
                    <button
                      id={`btn-dynasty-quick-retire-${idx}`}
                      type="button"
                      className="btn btn-sm"
                      style={{
                        borderColor: 'rgba(253,185,39,0.55)',
                        color: '#fef08a',
                        background: 'rgba(253,185,39,0.12)',
                        fontWeight: 800,
                      }}
                      onClick={() => {
                        void retireJerseyForUserTeam({
                          jerseyNumber: cand.suggestedNumber,
                          playerName: cand.playerName,
                          playerId: cand.playerId,
                          honorsLabel: cand.honorsLabel,
                          dedicationNote: cand.dedicationNote,
                        });
                      }}
                    >
                      헌액 &amp; 세리머니
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Official Dynasty Ceremony Chronicle Log */}
      <div id="dynasty-ceremony-log-panel" className="card" style={{ borderColor: 'rgba(16,185,129,0.38)' }}>
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#4ade80' }}>
            <ScrollText size={15} />
            다이너스티 공식 세리머니 연대기 ({ceremonyLog.length}건)
          </span>
          <span className="badge badge-green">반지 수여식 · 영구결번 · HOF 헌액 기록</span>
        </div>

        {ceremonyLog.length === 0 ? (
          <div style={{ fontSize: 12, color: '#94a3b8', padding: '6px 2px' }}>
            아직 완료된 세리머니 기록이 없습니다. 상단의{' '}
            <strong style={{ color: '#fdb927' }}>💍 우승 반지 수여식</strong>,{' '}
            <strong style={{ color: '#7dd3fc' }}>👕 영구결번 세리머니</strong>, 또는{' '}
            <strong style={{ color: '#4ade80' }}>🏛️ 명예의 전당 헌액식</strong>을 개최해 첫 다이너스티 역사를 기록해 보세요!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {ceremonyLog.slice(0, 8).map((rec) => (
              <div
                key={rec.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '9px 12px',
                  borderRadius: 9,
                  background: 'rgba(15,23,42,0.82)',
                  border: '1px solid rgba(16,185,129,0.34)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge badge-amber" style={{ fontWeight: 800 }}>
                    <CheckCircle2 size={11} style={{ marginRight: 3 }} />
                    {rec.type === 'ring_night'
                      ? '반지 수여식'
                      : rec.type === 'jersey_retirement'
                        ? '영구결번'
                        : 'HOF 헌액식'}
                  </span>
                  <strong style={{ color: '#fff', fontSize: 13 }}>{rec.honoreeName}</strong>
                  <span className="badge badge-sky">{rec.speechLabel}</span>
                  <span style={{ fontSize: 11.5, color: '#4ade80' }}>{rec.rewardSummary}</span>
                </div>
                <span className="font-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                  {rec.season} · {rec.date}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 4: Multi-Season Franchise Timeline */}
      <div className="card">
        <div className="card-header">
          <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={15} color="#4ade80" />
            다시즌 왕조 타임라인 ({seasonHistory.length + 1}개 시즌)
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Active Current Season Node */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '110px 1fr auto',
              gap: 12,
              alignItems: 'center',
              padding: '11px 14px',
              borderRadius: 9,
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
            }}
          >
            <div>
              <span className="badge badge-sky">진행 중</span>
              <div className="font-mono" style={{ fontWeight: 800, fontSize: 14, marginTop: 4 }}>{season}</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                {userTeam?.name} ({userTeam?.wins ?? 0}승 {userTeam?.losses ?? 0}패 · 팀 OVR {userTeam?.teamOvr ?? '-'})
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                플레이오프 우승 반지 및 다이너스티 왕조 구축 시즌 진행 중
              </div>
            </div>
            <span className="badge badge-amber">LIVE SEASON</span>
          </div>

          {/* Completed Seasons */}
          {seasonHistory.map((h) => {
            const isUserChamp = h.championId === userTeamId;
            return (
              <div
                key={`tl-${h.season}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '110px 1fr auto',
                  gap: 12,
                  alignItems: 'center',
                  padding: '11px 14px',
                  borderRadius: 9,
                  background: isUserChamp ? 'rgba(253, 185, 39, 0.10)' : '#0b1220',
                  border: isUserChamp
                    ? '1px solid rgba(253, 185, 39, 0.5)'
                    : '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <span className={`badge ${isUserChamp ? 'badge-amber' : 'badge-muted'}`}>
                    {isUserChamp ? '🏆 우승' : `시드 #${h.userConfRank || '-'}`}
                  </span>
                  <div className="font-mono" style={{ fontWeight: 800, fontSize: 14, marginTop: 4 }}>{h.season}</div>
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    NBA 챔피언: {h.championName} (Finals MVP: {h.finalsMvp?.name ?? '-'})
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    내 구단 성적: {h.userRecord} · 정규시즌 MVP: {h.awards?.mvp?.name ?? '-'}
                    {h.cupChampionName ? ` · NBA 컵 우승: ${h.cupChampionName}` : ''}
                  </div>
                </div>
                <div className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  트레이드 {h.tradeCount}건
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
