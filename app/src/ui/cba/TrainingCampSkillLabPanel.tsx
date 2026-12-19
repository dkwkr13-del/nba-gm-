import { useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  Dumbbell,
  Flame,
  Link2,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import {
  computeStartingLineupChemistry,
  createInitialTrainingCampLabState,
  getNextBadgeTier,
  getSubRatingLabel,
  SKILL_WORKOUT_TRACK_LIST,
  SKILL_WORKOUT_TRACKS,
  type SkillWorkoutTrackId,
} from '../../state/facades/cbaFacade';
import {
  BADGE_CATALOG,
  BADGE_TIER_META,
  ensurePlayer2KProfile,
} from '../../state/facades/matchFacade';
import { useGameStore } from '../../state/gameStore';
import { getOvrTier } from '../../utils/format';

export function TrainingCampSkillLabPanel() {
  const {
    teams,
    userTeamId,
    currentDate,
    trainingCampLab,
    setSkillWorkoutSlotConfig,
    runSkillWorkoutDrill,
    setMentorPairingConfig,
    runMentorPairingDrill,
    openPlayerProfile,
  } = useGameStore();

  const team = teams.find((t) => t.id === userTeamId) ?? null;

  const labState = useMemo(() => {
    if (!team) return null;
    return trainingCampLab ?? createInitialTrainingCampLabState(team, currentDate);
  }, [trainingCampLab, team, currentDate]);

  const chemistryReport = useMemo(() => {
    if (!team) return null;
    return computeStartingLineupChemistry(team, labState);
  }, [team, labState]);

  if (!team || !labState || !chemistryReport) return null;

  const activePlayers = [...team.players]
    .filter((p) => !p.gLeagueAssigned)
    .sort((a, b) => a.age - b.age || b.ovr - a.ovr);
  const mentorCandidates = [...activePlayers].sort((a, b) => b.ovr - a.ovr || b.age - a.age);
  const menteeCandidates = [...activePlayers].sort((a, b) => a.age - b.age || b.ovr - a.ovr);

  const activeWorkoutCount = labState.workoutSlots.filter((s) => Boolean(s.playerId)).length;

  return (
    <div id="training-camp-skill-lab" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Studio Header Strip */}
      <div
        className="panel"
        style={{
          borderColor: 'rgba(56, 189, 248, 0.42)',
          background:
            'linear-gradient(135deg, rgba(17,24,39,0.96), rgba(56,189,248,0.09) 55%, rgba(16,185,129,0.08))',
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Dumbbell size={17} color="#38bdf8" />
              <span style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
                트레이닝 캠프 · 2K 스킬 워크아웃 랩 & 멘토링 케미스트리
              </span>
              <span className="badge badge-sky">Phase 38-B · LIVE</span>
              <span className="badge badge-green font-mono">
                주간 집중 드릴 크레딧: {labState.drillCredits} / 6
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              NBA 2K 30종 세부능력치·36종 뱃지를 직접 타깃 집중 훈련하고, 베테랑-루키 1:1 뱃지 전수 및 5인 주전 케미스트리(NetRtg 실전 반영)를 끌어올립니다.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-amber font-mono">
              완료 돌파 {labState.completedUpgrades.length}건
            </span>
            <span className="badge badge-green font-mono">
              실전 케미 보너스 {chemistryReport.netRtgBonus >= 0 ? '+' : ''}
              {chemistryReport.netRtgBonus.toFixed(1)} NetRtg
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Lab Grid: 2K Skill Workout Slots (Left) + Veteran-Rookie 1:1 Mentoring (Right) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.12fr) minmax(0, 0.98fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* LEFT PANEL: 3 Focused 2K Skill & Badge Workout Slots */}
        <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Flame size={15} color="#38bdf8" />
              <h2 className="panel-title">선수 전담 2K 스킬 & 뱃지 집중 훈련 (3슬롯)</h2>
            </div>
            <span className="badge badge-sky font-mono">{activeWorkoutCount} / 3 활성화</span>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {labState.workoutSlots.map((slot) => {
              const player = slot.playerId
                ? team.players.find((p) => p.id === slot.playerId) ?? null
                : null;
              const track = SKILL_WORKOUT_TRACKS[slot.trackId];
              const prof = player ? ensurePlayer2KProfile(player) : null;
              const curP = prof ? prof.subRatings[track.primarySubAttr] : 75;
              const curS = prof ? prof.subRatings[track.secondarySubAttr] : 75;
              const nextP = Math.min(99, curP + track.primaryDelta);
              const nextS = Math.min(99, curS + track.secondaryDelta);

              const existingBadge = prof?.badges.find((b) => b.id === track.targetBadgeId) ?? null;
              const nextTier = getNextBadgeTier(existingBadge?.tier ?? null, curP >= 92);
              const badgeDef = BADGE_CATALOG[track.targetBadgeId];

              return (
                <div
                  key={slot.slotIndex}
                  id={`workout-slot-card-${slot.slotIndex}`}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 11,
                    background: 'rgba(15,23,42,0.82)',
                    border: `1px solid ${track.accentColor}44`,
                    borderLeft: `3px solid ${track.accentColor}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                  }}
                >
                  {/* Header: Player & Track Pickers */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="badge badge-muted font-mono">SLOT #{slot.slotIndex + 1}</span>
                      {player && (
                        <>
                          <span className={`ovr-pill ovr-${getOvrTier(player.ovr)}`}>
                            {player.ovr}
                          </span>
                          <button
                            className="player-link"
                            style={{ fontWeight: 800, fontSize: 13.5 }}
                            onClick={() => openPlayerProfile(player.id)}
                          >
                            {player.name}
                          </button>
                          <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                            {player.pos} · {player.age}세
                          </span>
                        </>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <select
                        className="select-input"
                        style={{
                          fontSize: 11,
                          padding: '4px 7px',
                          maxWidth: 145,
                          background: '#0a0e1a',
                          color: '#f8fafc',
                          border: '1px solid rgba(148,163,184,0.34)',
                          borderRadius: 7,
                        }}
                        value={slot.playerId ?? ''}
                        onChange={(e) =>
                          setSkillWorkoutSlotConfig(
                            slot.slotIndex,
                            e.target.value || null,
                            slot.trackId
                          )
                        }
                      >
                        <option value="">-- 선수 배정 --</option>
                        {activePlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.pos}·{p.age}세·{p.ovr})
                          </option>
                        ))}
                      </select>
                      <select
                        className="select-input"
                        style={{
                          fontSize: 11,
                          padding: '4px 7px',
                          maxWidth: 135,
                          background: '#0a0e1a',
                          color: '#38bdf8',
                          border: '1px solid rgba(56,189,248,0.38)',
                          borderRadius: 7,
                          fontWeight: 700,
                        }}
                        value={slot.trackId}
                        onChange={(e) =>
                          setSkillWorkoutSlotConfig(
                            slot.slotIndex,
                            slot.playerId,
                            e.target.value as SkillWorkoutTrackId
                          )
                        }
                      >
                        {SKILL_WORKOUT_TRACK_LIST.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 2K Sub-Rating Target Bars */}
                  {player && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                          <span style={{ color: '#cbd5e1' }}>{getSubRatingLabel(track.primarySubAttr)}</span>
                          <span className="font-mono" style={{ color: '#4ade80', fontWeight: 800 }}>
                            {curP} → {nextP} (+{track.primaryDelta})
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.min(100, curP)}%`,
                              height: '100%',
                              background: 'linear-gradient(90deg, #10b981, #38bdf8)',
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                          <span style={{ color: '#cbd5e1' }}>{getSubRatingLabel(track.secondarySubAttr)}</span>
                          <span className="font-mono" style={{ color: '#38bdf8', fontWeight: 800 }}>
                            {curS} → {nextS} (+{track.secondaryDelta})
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.min(100, curS)}%`,
                              height: '100%',
                              background: 'linear-gradient(90deg, #38bdf8, #a855f7)',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Target 2K Badge Pill + Progress + Interactive Drill Button */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span
                        className="badge"
                        style={{
                          background: 'rgba(253,185,39,0.16)',
                          border: '1px solid rgba(253,185,39,0.45)',
                          color: '#fdb927',
                          fontWeight: 700,
                        }}
                      >
                        {badgeDef.icon} {badgeDef.name}:{' '}
                        {existingBadge ? BADGE_TIER_META[existingBadge.tier].label : '미보유'} →{' '}
                        {nextTier ? BADGE_TIER_META[nextTier].label : 'MAX'}
                      </span>
                      <span className="font-mono" style={{ fontSize: 11.5, color: '#94a3b8' }}>
                        진척도 <strong style={{ color: '#fff' }}>{slot.progressPct}%</strong>
                      </span>
                    </div>

                    <button
                      id={`btn-run-workout-slot-${slot.slotIndex}`}
                      className="btn btn-primary btn-sm"
                      disabled={!player || labState.drillCredits <= 0}
                      onClick={() => runSkillWorkoutDrill(slot.slotIndex)}
                    >
                      <Zap size={12} /> 집중 워크아웃 실행 (-1 크레딧)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT PANEL: Veteran-Rookie 1:1 Mentoring Pairings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
            <div className="panel-header" style={{ justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Link2 size={15} color="#fdb927" />
                <h2 className="panel-title">베테랑-루키 1:1 멘토링 페어링</h2>
              </div>
              <span className="badge badge-amber">
                뱃지 전수 · 시너지 링크 {chemistryReport.activeMentorLinks}쌍
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {labState.mentorPairings.map((pair) => {
                const mentor = pair.mentorId
                  ? team.players.find((p) => p.id === pair.mentorId) ?? null
                  : null;
                const mentee = pair.menteeId
                  ? team.players.find((p) => p.id === pair.menteeId) ?? null
                  : null;
                const badgeDef = pair.inheritedBadgeId ? BADGE_CATALOG[pair.inheritedBadgeId] : null;

                return (
                  <div
                    key={pair.slotIndex}
                    id={`mentor-pair-card-${pair.slotIndex}`}
                    style={{
                      padding: '12px 13px',
                      borderRadius: 11,
                      background: 'rgba(15,23,42,0.82)',
                      border: '1px solid rgba(253,185,39,0.28)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 9,
                    }}
                  >
                    {/* Visual Mentor ──🔗── Mentee Row */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#fdb927' }}>
                          베테랑 멘토 #{pair.slotIndex + 1}
                        </span>
                        <select
                          className="select-input"
                          style={{
                            fontSize: 11.5,
                            padding: '5px 7px',
                            background: '#0a0e1a',
                            color: '#f8fafc',
                            border: '1px solid rgba(253,185,39,0.42)',
                            borderRadius: 7,
                            fontWeight: 700,
                          }}
                          value={pair.mentorId ?? ''}
                          onChange={(e) =>
                            setMentorPairingConfig(
                              pair.slotIndex,
                              e.target.value || null,
                              pair.menteeId
                            )
                          }
                        >
                          <option value="">-- 멘토 선택 --</option>
                          {mentorCandidates.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.pos}·{p.age}세·{p.ovr})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: '50%',
                          background: 'rgba(253,185,39,0.16)',
                          border: '1px solid rgba(253,185,39,0.55)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginTop: 14,
                        }}
                      >
                        <Link2 size={14} color="#fdb927" />
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#38bdf8' }}>
                          유망주 멘티
                        </span>
                        <select
                          className="select-input"
                          style={{
                            fontSize: 11.5,
                            padding: '5px 7px',
                            background: '#0a0e1a',
                            color: '#f8fafc',
                            border: '1px solid rgba(56,189,248,0.42)',
                            borderRadius: 7,
                            fontWeight: 700,
                          }}
                          value={pair.menteeId ?? ''}
                          onChange={(e) =>
                            setMentorPairingConfig(
                              pair.slotIndex,
                              pair.mentorId,
                              e.target.value || null
                            )
                          }
                        >
                          <option value="">-- 멘티 선택 --</option>
                          {menteeCandidates.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.pos}·{p.age}세·{p.ovr})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Badge Inheritance Progress + Action */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        paddingTop: 6,
                        borderTop: '1px solid rgba(148,163,184,0.14)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {badgeDef && (
                          <span className="badge badge-amber">
                            <Award size={11} style={{ marginRight: 3 }} />
                            전수: {badgeDef.name} ({pair.inheritanceProgressPct}%)
                          </span>
                        )}
                        <span className="badge badge-green">
                          시너지 +{pair.synergyBonusPct}%
                        </span>
                      </div>

                      <button
                        id={`btn-run-mentoring-${pair.slotIndex}`}
                        className="btn btn-sm"
                        style={{
                          borderColor: 'rgba(253,185,39,0.55)',
                          color: '#fdb927',
                        }}
                        disabled={!mentor || !mentee || labState.drillCredits <= 0}
                        onClick={() => runMentorPairingDrill(pair.slotIndex)}
                      >
                        <Sparkles size={12} /> 1:1 멘토링 진행
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Recent Completed Camp Breakthroughs */}
              {labState.completedUpgrades.length > 0 && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(16,185,129,0.1)',
                    border: '1px solid rgba(16,185,129,0.35)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: '#4ade80', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <CheckCircle2 size={13} /> 최근 캠프 스킬·뱃지 돌파 기록
                  </div>
                  {labState.completedUpgrades.slice(0, 3).map((u) => (
                    <div key={u.id} style={{ fontSize: 11.5, color: '#e2e8f0' }}>
                      <strong style={{ color: '#fff' }}>{u.playerName}</strong> — {u.detail}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM FULL-WIDTH STRIP: 5-Man Starting Lineup Chemistry Gauge */}
      <div
        id="lineup-chemistry-gauge-panel"
        className="panel"
        style={{
          borderTop: '3px solid #10b981',
          background: 'linear-gradient(180deg, rgba(17,24,39,0.96), rgba(16,185,129,0.06))',
        }}
      >
        <div
          className="panel-header"
          style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Users size={16} color="#10b981" />
            <h2 className="panel-title">
              주전 5인 라인업 케미스트리 게이지 ({chemistryReport.chemistryScore}% · 플러스 시너지{' '}
              {chemistryReport.netRtgBonus >= 0 ? '+' : ''}
              {chemistryReport.netRtgBonus.toFixed(1)} NetRtg)
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-sky font-mono">스페이싱 {chemistryReport.spacingScore}</span>
            <span className="badge badge-green font-mono">수비 {chemistryReport.defenseScore}</span>
            <span className="badge badge-amber font-mono">플메 {chemistryReport.playmakingScore}</span>
            <span className="badge badge-green" style={{ fontWeight: 800 }}>
              경기 엔진 실시간 반영 중
            </span>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Chemistry Progress Bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                flex: 1,
                height: 10,
                borderRadius: 99,
                background: 'rgba(148,163,184,0.18)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${chemistryReport.chemistryScore}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #38bdf8, #10b981, #fdb927)',
                  borderRadius: 99,
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {chemistryReport.synergyHighlights.map((tag) => (
                <span key={tag} className="badge badge-green" style={{ fontSize: 10.5 }}>
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* 5 Starter Cards Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
              gap: 10,
            }}
          >
            {chemistryReport.starters.map((st, idx) => (
              <div
                key={st.playerId}
                onClick={() => openPlayerProfile(st.playerId)}
                style={{
                  cursor: 'pointer',
                  padding: '10px 11px',
                  borderRadius: 10,
                  background: 'rgba(10,14,26,0.85)',
                  border: '1px solid rgba(16,185,129,0.28)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <span className="badge badge-sky" style={{ fontSize: 10, fontWeight: 800 }}>
                    {['PG', 'SG', 'SF', 'PF', 'C'][idx] ?? st.pos}
                  </span>
                  <span className={`ovr-pill ovr-${getOvrTier(st.ovr)}`}>{st.ovr}</span>
                </div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    color: '#f8fafc',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {st.name}
                </div>
                <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                  3점 {st.threePt} · 외곽수비 {st.perimeterDef} · {st.age}세
                </div>
                <span className="badge badge-green" style={{ fontSize: 10, alignSelf: 'flex-start' }}>
                  {st.synergyTag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
