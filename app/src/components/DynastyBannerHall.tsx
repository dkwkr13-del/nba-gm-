import { useMemo, useState } from 'react';
import { Award, Calendar, Crown, Sparkles, Star, Trophy } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

export function DynastyBannerHall() {
  const {
    season,
    teams,
    userTeamId,
    seasonHistory,
    leagueRecords,
    nbaCup,
    setActiveTab,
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

  const [ceremonyJerseyId, setCeremonyJerseyId] = useState<string | null>(
    userRetired[0]?.id ?? null
  );
  const spotlightJersey =
    userRetired.find((j) => j.id === ceremonyJerseyId) ?? userRetired[0] ?? null;

  const primaryColor = userTeam?.colors.primary ?? '#fdb927';

  return (
    <div id="dynasty-banner-hall" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Section 1: Arena Rafters — Championship & Cup Banners */}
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
              <Crown size={16} />
              {userTeam?.name ?? '구단'} 아레나 천장 — 왕조 우승 배너 홀 (CHAMPIONSHIP RAFTERS)
            </span>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              파이널 우승 시 래리 오브라이언 우승 배너가 헌정되며, NBA 뉴스룸 우승 특보와 자동 연동됩니다.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="badge badge-amber">파이널 우승 {userChampionships.length}회</span>
            <span className="badge badge-sky">NBA 컵 우승 {userCupTitles.length + (nbaCup?.championId === userTeamId ? 1 : 0)}회</span>
            <span className="badge badge-green">영구결번 {userRetired.length}명</span>
          </div>
        </div>

        {/* Hanging Rafters Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(158px, 1fr))',
            gap: 14,
            padding: '10px 4px',
          }}
        >
          {userChampionships.map((ch) => (
            <div
              key={`banner-${ch.season}`}
              style={{
                position: 'relative',
                padding: '16px 12px 22px',
                borderRadius: '6px 6px 26px 26px',
                background: `linear-gradient(180deg, ${primaryColor}dd 0%, #111827 100%)`,
                border: '2px solid #fdb927',
                textAlign: 'center',
                boxShadow: '0 10px 24px rgba(0,0,0,0.45)',
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', color: '#fef08a' }}>
                NBA CHAMPIONS
              </div>
              <Trophy size={26} color="#fdb927" style={{ margin: '8px auto 6px' }} />
              <div className="font-display" style={{ fontSize: 22, fontWeight: 900, color: '#ffffff' }}>
                {ch.season}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#fde68a', marginTop: 4 }}>
                {userTeam?.abbr}
              </div>
              <div style={{ fontSize: 10, color: '#e2e8f0', marginTop: 6 }}>
                FMVP: {ch.finalsMvp?.name ?? '-'}
              </div>
              <div style={{ fontSize: 9.5, color: '#cbd5e1', marginTop: 2 }}>
                vs {ch.runnerUpName}
              </div>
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

      {/* Section 2: Retired Jersey Rafters & Ceremony Spotlight */}
      <div className="card">
        <div className="card-header">
          <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Star size={15} color="#38bdf8" />
            영구결번 래프터 &amp; 세리머니 헌정관 ({userTeam?.abbr} · {userRetired.length}명)
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setActiveTab('news')}
          >
            NBA 뉴스룸 특집 보기 →
          </button>
        </div>

        {userRetired.length === 0 ? (
          <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>
            아직 {userTeam?.name}의 영구결번 헌정 기록이 없습니다. [영구결번 &amp; 역대 신기록실] 탭에서 구단 레전드의 등번호를 영구결번으로 헌정해 보세요!
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 310px', gap: 14, alignItems: 'start' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))', gap: 10 }}>
              {userRetired.map((j) => {
                const selected = spotlightJersey?.id === j.id;
                return (
                  <button
                    key={j.id}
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
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(253, 185, 39, 0.4)',
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fdb927', letterSpacing: '0.08em' }}>
                  JERSEY RETIREMENT CEREMONY
                </div>
                <div style={{ fontSize: 18, fontWeight: 900, marginTop: 4 }}>
                  #{spotlightJersey.jerseyNumber} {spotlightJersey.playerName}
                </div>
                <div style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: 700, marginTop: 4 }}>
                  {spotlightJersey.honorsLabel}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  {spotlightJersey.teamAbbr} · 헌정 시즌 {spotlightJersey.retiredSeason}
                </div>
                <p style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.55, marginTop: 10 }}>
                  "{spotlightJersey.dedicationNote}"
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 3: Multi-Season Franchise Timeline */}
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
                플레이오프 우승 및 2027 드래프트/FA 왕조 구축 시즌 진행 중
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
