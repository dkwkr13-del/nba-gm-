import { useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookOpen,
  Flame,
  Lock,
  PlusCircle,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  computeDynastyLegacyProfile,
} from '../../state/facades/analyticsFacade';
import { useGameStore } from '../../state/gameStore';

interface RetiredJerseysPanelProps {
  initialTeamFilterId?: string | null;
  onJumpToFranchiseHistory?: () => void;
}

export function RetiredJerseysPanel({
  initialTeamFilterId,
  onJumpToFranchiseHistory,
}: RetiredJerseysPanelProps) {
  const {
    teams,
    userTeamId,
    seasonHistory,
    leagueRecords,
    hallOfFame,
    gmCareer,
    retireJerseyForUserTeam,
    openJerseyCeremony,
  } = useGameStore();

  const [scope, setScope] = useState<'team' | 'all'>(() =>
    initialTeamFilterId ? 'team' : 'team'
  );
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    () => initialTeamFilterId ?? userTeamId ?? teams[0]?.id ?? 'LAL'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [spotlightId, setSpotlightId] = useState<string | null>(null);

  // Form state for retiring a new jersey for user's franchise
  const [jerseyNumber, setJerseyNumber] = useState('23');
  const [jerseyPlayerName, setJerseyPlayerName] = useState('');
  const [jerseyHonors, setJerseyHonors] = useState('프랜차이즈 아이콘 · 올스타');
  const [jerseyNote, setJerseyNote] = useState('구단의 역사를 함께 빛낸 위대한 헌신에 경의를 표합니다.');

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const sortedTeams = useMemo(
    () => [...teams].sort((a, b) => a.abbr.localeCompare(b.abbr)),
    [teams]
  );

  const userTeam = userTeamId ? teamMap.get(userTeamId) ?? null : null;
  const activeTeam = teamMap.get(selectedTeamId) ?? userTeam ?? teams[0] ?? null;

  const teamRetiredList = useMemo(
    () =>
      (leagueRecords?.retiredJerseys ?? []).filter(
        (j) => activeTeam && j.teamId === activeTeam.id
      ),
    [leagueRecords, activeTeam]
  );

  const teamRetiredCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const j of leagueRecords?.retiredJerseys ?? []) {
      map.set(j.teamId, (map.get(j.teamId) ?? 0) + 1);
    }
    return map;
  }, [leagueRecords]);

  const retiredNumberMap = useMemo(() => {
    const map = new Map<number, (typeof teamRetiredList)[number]>();
    for (const j of teamRetiredList) {
      map.set(j.jerseyNumber, j);
    }
    return map;
  }, [teamRetiredList]);

  const activeRosterNumberMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of activeTeam?.players ?? []) {
      if (typeof p.jerseyNumber === 'number') {
        map.set(p.jerseyNumber, p.name);
      }
    }
    return map;
  }, [activeTeam]);

  const visibleJerseys = useMemo(() => {
    const base =
      scope === 'team' && activeTeam
        ? leagueRecords.retiredJerseys.filter((j) => j.teamId === activeTeam.id)
        : leagueRecords.retiredJerseys;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (j) =>
        j.playerName.toLowerCase().includes(q) ||
        j.teamAbbr.toLowerCase().includes(q) ||
        String(j.jerseyNumber) === q ||
        j.honorsLabel.toLowerCase().includes(q)
    );
  }, [scope, activeTeam, leagueRecords.retiredJerseys, searchQuery]);

  const spotlightJersey = useMemo(() => {
    if (spotlightId) {
      const found = leagueRecords.retiredJerseys.find((j) => j.id === spotlightId);
      if (found) return found;
    }
    return visibleJerseys[0] ?? teamRetiredList[0] ?? null;
  }, [spotlightId, leagueRecords.retiredJerseys, visibleJerseys, teamRetiredList]);

  const legacyProfile = useMemo(
    () =>
      computeDynastyLegacyProfile({
        userTeam,
        seasonHistory,
        leagueRecords,
        hallOfFame,
        gmCareer,
      }),
    [userTeam, seasonHistory, leagueRecords, hallOfFame, gmCareer]
  );

  const primaryColor = activeTeam?.colors.primary ?? '#fdb927';

  return (
    <div id="retired-jerseys-studio" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Header & Scope Controls */}
      <div
        className="panel"
        style={{
          borderColor: 'rgba(253, 185, 39, 0.48)',
          background: `linear-gradient(135deg, rgba(15,23,42,0.98) 0%, ${primaryColor}28 54%, rgba(56,189,248,0.1) 100%)`,
        }}
      >
        <div
          className="panel-body"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <BookmarkCheck size={18} color="#fdb927" />
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#fff' }}>
                구단 영구결번 래프터 &amp; 헌액실 (RETIRED JERSEYS HALL)
              </h2>
              <span className="badge badge-amber font-mono">
                {scope === 'team' && activeTeam
                  ? `${activeTeam.abbr} ${teamRetiredList.length}명`
                  : `전 NBA ${leagueRecords.retiredJerseys.length}명`}
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#cbd5e1' }}>
              구단 아레나 천장에 영구 봉인된 등번호(0~99)를 열람하고, 신규 영구결번 헌액과 천장 게양 세리머니를 즉시 거행합니다.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <button
              id="btn-jersey-scope-mine"
              type="button"
              className={`btn btn-sm ${scope === 'team' ? 'btn-primary' : ''}`}
              onClick={() => {
                setScope('team');
                if (userTeamId) setSelectedTeamId(userTeamId);
              }}
            >
              우리 구단 ({userTeam?.abbr ?? 'MY'})
            </button>
            <button
              id="btn-jersey-scope-all"
              type="button"
              className={`btn btn-sm ${scope === 'all' ? 'btn-primary' : ''}`}
              onClick={() => setScope('all')}
            >
              전 NBA 구단 ({leagueRecords.retiredJerseys.length})
            </button>

            <select
              id="select-retired-jersey-team"
              value={activeTeam?.id ?? ''}
              onChange={(e) => {
                setSelectedTeamId(e.target.value);
                setScope('team');
                setSpotlightId(null);
              }}
              style={{
                background: '#0a0e1a',
                color: '#f8fafc',
                border: '1px solid rgba(148,163,184,0.38)',
                borderRadius: 7,
                padding: '5px 9px',
                fontSize: 12,
              }}
            >
              {sortedTeams.map((t) => (
                <option key={t.id} value={t.id} style={{ background: '#0a0e1a', color: '#f8fafc' }}>
                  {t.abbr} — {t.name} ({teamRetiredCountMap.get(t.id) ?? 0}명)
                </option>
              ))}
            </select>

            <div style={{ position: 'relative' }}>
              <Search
                size={13}
                color="#94a3b8"
                style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                id="input-retired-jersey-search"
                type="text"
                className="search-input"
                style={{ paddingLeft: 28, width: 170, fontSize: 12 }}
                placeholder="선수명 · 번호 검색..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {onJumpToFranchiseHistory && (
              <button
                id="btn-rj-jump-franchise-history"
                type="button"
                className="btn btn-sm"
                style={{
                  borderColor: 'rgba(253,185,39,0.48)',
                  color: '#fde68a',
                }}
                onClick={onJumpToFranchiseHistory}
              >
                <BookOpen size={12} /> 📖 구단역사 보기 →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Rafters Gallery + Spotlight & 0~99 Lock Map */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 0.85fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* LEFT: Retired Jersey Cards Grid */}
        <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between' }}>
            <h3 className="panel-title">
              <Star size={15} color="#fdb927" />
              아레나 천장 영구결번 배너 ({visibleJerseys.length}명)
            </h3>
            <span className="badge badge-sky">클릭하여 스포트라이트 / 세리머니 재현</span>
          </div>
          <div className="panel-body">
            {visibleJerseys.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '28px 16px',
                  background: 'rgba(10,14,26,0.75)',
                  borderRadius: 10,
                  color: '#94a3b8',
                  fontSize: 12.5,
                }}
              >
                조건에 맞는 영구결번 기록이 없습니다. 아래에서 프랜차이즈 레전드의 등번호를 헌액하거나 &apos;전 NBA 구단&apos;을 선택해 보세요.
              </div>
            ) : (
              <div
                id="retired-jerseys-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 11,
                }}
              >
                {visibleJerseys.map((j) => {
                  const t = teamMap.get(j.teamId);
                  const cardPrimary = t?.colors.primary ?? '#334155';
                  const isFocused = spotlightJersey?.id === j.id;
                  return (
                    <div
                      key={j.id}
                      id={`retired-jersey-card-${j.teamAbbr}-${j.jerseyNumber}`}
                      onClick={() => setSpotlightId(j.id)}
                      style={{
                        cursor: 'pointer',
                        padding: '13px 13px 11px',
                        borderRadius: 11,
                        background: isFocused
                          ? `linear-gradient(155deg, ${cardPrimary}55, rgba(15,23,42,0.97))`
                          : 'linear-gradient(160deg, rgba(15, 23, 42, 0.94), rgba(30, 41, 59, 0.82))',
                        border: isFocused
                          ? '1.5px solid #fdb927'
                          : j.isUserInducted
                            ? '1.5px solid rgba(253, 185, 39, 0.7)'
                            : '1px solid rgba(148,163,184,0.22)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span
                          className="team-monogram"
                          style={{ width: 28, height: 22, fontSize: 10, background: cardPrimary }}
                        >
                          {j.teamAbbr}
                        </span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {j.isUserInducted && (
                            <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                              GM 헌액
                            </span>
                          )}
                          <span className="badge badge-muted font-mono" style={{ fontSize: 9.5 }}>
                            {j.retiredSeason}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 9, marginTop: 2 }}>
                        <span
                          className="font-display"
                          style={{
                            fontSize: 32,
                            fontWeight: 900,
                            lineHeight: 1,
                            color: '#fdb927',
                          }}
                        >
                          #{j.jerseyNumber}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 14, color: '#f8fafc' }}>{j.playerName}</div>
                          <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>{j.honorsLabel}</div>
                        </div>
                      </div>

                      <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.4 }}>{j.dedicationNote}</div>

                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{
                          marginTop: 'auto',
                          justifyContent: 'center',
                          fontSize: 11,
                          borderColor: 'rgba(56,189,248,0.45)',
                          color: '#7dd3fc',
                          background: 'rgba(56,189,248,0.1)',
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openJerseyCeremony(j.id);
                        }}
                      >
                        <Flame size={11} /> 🎉 천장 게양식 재현
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Spotlight Ceremony Box + 0~99 Retired Jersey Number Lock Map */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {spotlightJersey && (
            <div
              id="retired-jersey-spotlight"
              className="panel"
              style={{
                borderColor: 'rgba(253,185,39,0.5)',
                background: 'linear-gradient(155deg, rgba(15,23,42,0.98), rgba(253,185,39,0.1))',
              }}
            >
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fdb927', letterSpacing: '0.09em' }}>
                  JERSEY RETIREMENT SPOTLIGHT
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="font-mono" style={{ fontSize: 34, fontWeight: 900, color: '#fdb927' }}>
                    #{spotlightJersey.jerseyNumber}
                  </span>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 900, color: '#fff' }}>
                      {spotlightJersey.playerName}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: 700 }}>
                      {spotlightJersey.honorsLabel}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  {spotlightJersey.teamAbbr} · 공식 헌정 시즌 {spotlightJersey.retiredSeason}
                </div>
                <p style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.5, margin: '2px 0 4px' }}>
                  &ldquo;{spotlightJersey.dedicationNote}&rdquo;
                </p>
                <button
                  id="btn-rj-spotlight-ceremony"
                  type="button"
                  className="btn btn-sm btn-primary"
                  style={{
                    justifyContent: 'center',
                    background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                    borderColor: '#7dd3fc',
                    color: '#0a0e1a',
                    fontWeight: 800,
                  }}
                  onClick={() => openJerseyCeremony(spotlightJersey.id)}
                >
                  <Sparkles size={13} /> 🎉 영구결번 천장 게양 세리머니 열기
                </button>
              </div>
            </div>
          )}

          {/* 0~99 Jersey Number Lock Map for Active Team */}
          {activeTeam && (
            <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
              <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <h3 className="panel-title">
                  <Lock size={14} color="#38bdf8" />
                  {activeTeam.abbr} 영구결번 번호판 맵 (0~99)
                </h3>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span className="badge badge-amber font-mono">
                    봉인 {teamRetiredList.length}개
                  </span>
                  <span className="badge badge-sky font-mono" title="신인 드래프트 · FA · 트레이드 영입 시 영구결번 및 #6 자동 제외">
                    충돌방지 ON
                  </span>
                </div>
              </div>
              <div className="panel-body">
                <div
                  id="retired-jersey-number-grid"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
                    gap: 4,
                  }}
                >
                  {Array.from({ length: 100 }, (_, num) => {
                    const entry = retiredNumberMap.get(num);
                    const isLeagueRetired = !entry && num === 6;
                    const activePlayerName = !entry && !isLeagueRetired ? activeRosterNumberMap.get(num) : undefined;
                    const titleText = entry
                      ? `#${num} ${entry.playerName} (${entry.retiredSeason} 구단 영구결번 · 클릭하여 확인)`
                      : isLeagueRetired
                        ? '#6 Bill Russell (NBA 전 구단 영구결번 · 신인/FA 자동 배정 제외)'
                        : activePlayerName
                          ? `#${num} ${activePlayerName} 현역 착용 중 (신규 헌액 클릭 시 자동 채움)`
                          : `#${num} 사용 가능 (클릭 시 아래 헌액 폼 번호 자동 입력)`;
                    return (
                      <button
                        key={num}
                        type="button"
                        title={titleText}
                        onClick={() => {
                          if (entry) {
                            setSpotlightId(entry.id);
                          } else if (!isLeagueRetired) {
                            setJerseyNumber(String(num));
                          }
                        }}
                        className="font-mono"
                        style={{
                          cursor: isLeagueRetired ? 'not-allowed' : 'pointer',
                          padding: '4px 0',
                          borderRadius: 5,
                          fontSize: 10.5,
                          fontWeight: entry || isLeagueRetired ? 900 : activePlayerName ? 700 : 600,
                          background: entry
                            ? 'linear-gradient(135deg, rgba(253,185,39,0.34), rgba(217,119,6,0.28))'
                            : isLeagueRetired
                              ? 'linear-gradient(135deg, rgba(56,189,248,0.28), rgba(2,132,199,0.24))'
                              : activePlayerName
                                ? 'rgba(74, 222, 128, 0.14)'
                                : 'rgba(15,23,42,0.7)',
                          border: entry
                            ? '1px solid #fdb927'
                            : isLeagueRetired
                              ? '1px solid #38bdf8'
                              : activePlayerName
                                ? '1px solid rgba(74, 222, 128, 0.55)'
                                : '1px solid rgba(148,163,184,0.14)',
                          color: entry
                            ? '#fef08a'
                            : isLeagueRetired
                              ? '#bae6fd'
                              : activePlayerName
                                ? '#86efac'
                                : '#64748b',
                        }}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: 10,
                    flexWrap: 'wrap',
                    fontSize: 10.5,
                    color: '#94a3b8',
                    marginTop: 8,
                    alignItems: 'center',
                  }}
                >
                  <span><strong style={{ color: '#fde68a' }}>■ 금색</strong>: 구단 영구결번</span>
                  <span><strong style={{ color: '#7dd3fc' }}>■ 하늘색 #6</strong>: NBA 전 구단 봉인</span>
                  <span><strong style={{ color: '#86efac' }}>■ 녹색</strong>: 현역 로스터 착용 ({activeRosterNumberMap.size}명)</span>
                </div>
                <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>
                  신인 드래프트 · FA · 트레이드 영입 시 영구결번과 #6, 현역 중복 번호는 자동으로 제외 배정됩니다.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 1-Click Recommended Franchise Legend Candidates */}
      {userTeam && legacyProfile.jerseyCandidates.length > 0 && (
        <div
          id="retired-jersey-candidates-box"
          className="panel"
          style={{ borderColor: 'rgba(56,189,248,0.35)' }}
        >
          <div className="panel-header" style={{ justifyContent: 'space-between' }}>
            <h3 className="panel-title">
              <Sparkles size={15} color="#38bdf8" />
              {userTeam.name} 프랜차이즈 영구결번 추천 후보 (1클릭 헌액 &amp; 즉시 세리머니)
            </h3>
            <span className="badge badge-sky">자동 스캔</span>
          </div>
          <div
            className="panel-body"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 10,
            }}
          >
            {legacyProfile.jerseyCandidates.map((cand, idx) => (
              <div
                key={cand.playerId}
                style={{
                  padding: '10px 12px',
                  borderRadius: 9,
                  background: 'rgba(15,23,42,0.88)',
                  border: '1px solid rgba(148,163,184,0.22)',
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
                  id={`btn-rj-quick-retire-${idx}`}
                  type="button"
                  className="btn btn-sm"
                  style={{
                    borderColor: 'rgba(253,185,39,0.55)',
                    color: '#fef08a',
                    background: 'rgba(253,185,39,0.14)',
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

      {/* Custom Jersey Retirement Induction Form */}
      {userTeam && (
        <div
          id="jersey-retirement-form"
          className="panel"
          style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}
        >
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong style={{ fontSize: 13.5, color: '#fdb927', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <PlusCircle size={15} />
                {userTeam.name} ({userTeam.abbr}) 신규 영구결번 직접 헌액식 진행
              </strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>로스터 빠른 입력:</span>
                {[...userTeam.players]
                  .filter((p) => !p.isTwoWay)
                  .sort((a, b) => b.ovr - a.ovr)
                  .slice(0, 3)
                  .map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setJerseyPlayerName(p.name);
                        setJerseyNumber(String(idx === 0 ? 77 : idx === 1 ? 23 : 15));
                        setJerseyHonors(`OVR ${p.ovr} · ${userTeam.abbr} 프랜차이즈 스타`);
                        setJerseyNote(`${userTeam.name} 시대를 이끈 핵심 레전드 영구결번 헌액`);
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '95px minmax(150px, 1fr) minmax(170px, 1fr) minmax(200px, 1.4fr) auto',
                gap: 8,
                alignItems: 'end',
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                  등번호 (0~99)
                </label>
                <input
                  id="input-jersey-number"
                  type="number"
                  min={0}
                  max={99}
                  className="search-input font-mono"
                  style={{ width: '100%' }}
                  value={jerseyNumber}
                  onChange={(e) => setJerseyNumber(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                  선수 이름
                </label>
                <input
                  id="input-jersey-player"
                  type="text"
                  className="search-input"
                  style={{ width: '100%' }}
                  placeholder="예: LeBron James"
                  value={jerseyPlayerName}
                  onChange={(e) => setJerseyPlayerName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                  주요 업적
                </label>
                <input
                  id="input-jersey-honors"
                  type="text"
                  className="search-input"
                  style={{ width: '100%' }}
                  value={jerseyHonors}
                  onChange={(e) => setJerseyHonors(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                  헌정 문구
                </label>
                <input
                  id="input-jersey-note"
                  type="text"
                  className="search-input"
                  style={{ width: '100%' }}
                  value={jerseyNote}
                  onChange={(e) => setJerseyNote(e.target.value)}
                />
              </div>
              <button
                id="btn-retire-jersey"
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const ok = await retireJerseyForUserTeam({
                    jerseyNumber: Number(jerseyNumber),
                    playerName: jerseyPlayerName,
                    honorsLabel: jerseyHonors,
                    dedicationNote: jerseyNote,
                  });
                  if (ok) {
                    setJerseyPlayerName('');
                  }
                }}
              >
                영구결번 헌액
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
