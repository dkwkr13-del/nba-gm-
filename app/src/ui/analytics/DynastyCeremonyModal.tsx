import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Mic,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import type { CeremonySpeechStyle } from '../../types/game';
import { useGameStore } from '../../state/gameStore';

export function DynastyCeremonyModal() {
  const { activeCeremony, completeActiveCeremony, closeActiveCeremony } = useGameStore();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedSpeech, setSelectedSpeech] = useState<CeremonySpeechStyle>('dynasty_vow');
  const [appliedSummary, setAppliedSummary] = useState<string | null>(null);

  if (!activeCeremony) return null;

  const primary = activeCeremony.teamPrimaryColor || '#fdb927';
  const ring = activeCeremony.ringArtifact;
  const jersey = activeCeremony.retiredJersey;
  const hof = activeCeremony.hofInductee;
  const currentSpeech =
    activeCeremony.speechOptions.find((s) => s.style === selectedSpeech) ??
    activeCeremony.speechOptions[0];

  const handleComplete = () => {
    const summary = completeActiveCeremony(selectedSpeech);
    setAppliedSummary(summary);
    setStep(3);
  };

  return (
    <div
      id="dynasty-ceremony-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(5, 8, 18, 0.86)',
        backdropFilter: 'blur(7px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 880,
          maxHeight: '92vh',
          overflowY: 'auto',
          borderRadius: 16,
          background:
            'linear-gradient(165deg, rgba(15,23,42,0.98) 0%, rgba(10,14,26,0.99) 55%, rgba(23,18,8,0.98) 100%)',
          border: '1.5px solid rgba(253, 185, 39, 0.62)',
          boxShadow: '0 24px 70px rgba(0,0,0,0.75), 0 0 42px rgba(253,185,39,0.16)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Top Broadcast Header */}
        <div
          style={{
            padding: '15px 20px',
            borderBottom: '1px solid rgba(253,185,39,0.28)',
            background: `linear-gradient(90deg, ${primary}38, rgba(253,185,39,0.14), rgba(15,23,42,0.96))`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-amber" style={{ fontWeight: 800 }}>
                {activeCeremony.type === 'ring_night'
                  ? '💍 NBA CHAMPIONSHIP RING NIGHT'
                  : activeCeremony.type === 'jersey_retirement'
                    ? '👕 JERSEY RETIREMENT CEREMONY'
                    : '🏛️ NAISMITH HALL OF FAME ENSHRINEMENT'}
              </span>
              <span className="badge badge-sky font-mono">
                STEP {step} / 3 · {activeCeremony.season}
              </span>
              {ring?.isCommemorativePreview && (
                <span className="badge badge-muted">역대 왕조 기념전</span>
              )}
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 900, color: '#fff', margin: '6px 0 2px' }}>
              {activeCeremony.title}
            </h2>
            <div style={{ fontSize: 12, color: '#cbd5e1' }}>{activeCeremony.subtitle}</div>
          </div>
          <button
            id="btn-ceremony-close-x"
            className="btn btn-sm"
            onClick={closeActiveCeremony}
            aria-label="세리머니 닫기"
          >
            <X size={15} />
          </button>
        </div>

        {/* Centerpiece Visual Stage */}
        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '250px minmax(0, 1fr)',
              gap: 18,
              alignItems: 'center',
              padding: 16,
              borderRadius: 14,
              background:
                step >= 2
                  ? `radial-gradient(circle at 22% 30%, rgba(253,185,39,0.24), rgba(10,14,26,0.95) 68%)`
                  : 'rgba(10,14,26,0.88)',
              border:
                step >= 2
                  ? '1px solid rgba(253,185,39,0.58)'
                  : '1px solid rgba(148,163,184,0.2)',
            }}
          >
            {/* Custom SVG Centerpiece */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {activeCeremony.type === 'ring_night' && ring && (
                <>
                  <svg viewBox="0 0 200 200" width="186" height="186" aria-label="NBA Championship Ring">
                    <defs>
                      <radialGradient id="ringGold" cx="50%" cy="40%" r="60%">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="55%" stopColor="#fdb927" />
                        <stop offset="100%" stopColor="#92400e" />
                      </radialGradient>
                      <linearGradient id="ringCenter" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={primary} />
                        <stop offset="100%" stopColor="#0f172a" />
                      </linearGradient>
                    </defs>
                    <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(253,185,39,0.28)" strokeWidth="2" strokeDasharray="5 5" />
                    <polygon
                      points="100,16 158,42 182,100 158,158 100,184 42,158 18,100 42,42"
                      fill="url(#ringGold)"
                      stroke="#fef9c3"
                      strokeWidth="3"
                    />
                    <polygon
                      points="100,32 146,52 164,100 146,148 100,168 54,148 36,100 54,52"
                      fill="url(#ringCenter)"
                      stroke="#fde68a"
                      strokeWidth="2.5"
                    />
                    {/* Diamond studs */}
                    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const cx = 100 + Math.cos(rad) * 74;
                      const cy = 100 + Math.sin(rad) * 74;
                      return <circle key={deg} cx={cx} cy={cy} r="4.2" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1" />;
                    })}
                    <text x="100" y="76" textAnchor="middle" fill="#fef08a" fontSize="11" fontWeight="800" letterSpacing="1.6">
                      WORLD CHAMPIONS
                    </text>
                    <text x="100" y="110" textAnchor="middle" fill="#ffffff" fontSize="30" fontWeight="900">
                      {ring.teamAbbr}
                    </text>
                    <text x="100" y="132" textAnchor="middle" fill="#fde68a" fontSize="12" fontWeight="800">
                      RING #{ring.ringNumber} · {ring.season}
                    </text>
                    <text x="100" y="150" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontWeight="700">
                      {ring.caratCount}ct · {ring.diamondCount} DIAMONDS
                    </text>
                  </svg>
                  <span className="badge badge-amber font-mono" style={{ fontSize: 10.5 }}>
                    {step >= 2 ? '✅ 천장 골드 배너 게양 완료!' : '개막전 링 세리머니 대기'}
                  </span>
                </>
              )}

              {activeCeremony.type === 'jersey_retirement' && jersey && (
                <>
                  <svg viewBox="0 0 200 220" width="180" height="196" aria-label="Retired Jersey Rafter Banner">
                    <defs>
                      <linearGradient id="jerseyBody" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={primary} />
                        <stop offset="100%" stopColor="#111827" />
                      </linearGradient>
                    </defs>
                    {/* Hanging bar */}
                    <rect x="28" y="10" width="144" height="7" rx="3.5" fill="#fdb927" />
                    {/* Jersey Banner Shape */}
                    <path
                      d="M42,22 L76,22 C82,42 118,42 124,22 L158,22 L170,66 L150,76 L150,192 L100,210 L50,192 L50,76 L30,66 Z"
                      fill="url(#jerseyBody)"
                      stroke="#fdb927"
                      strokeWidth="3.2"
                    />
                    <text x="100" y="64" textAnchor="middle" fill="#fef08a" fontSize="11" fontWeight="800" letterSpacing="1.4">
                      {jersey.teamAbbr} RETIRED
                    </text>
                    <text x="100" y="128" textAnchor="middle" fill="#ffffff" fontSize="54" fontWeight="900">
                      #{jersey.jerseyNumber}
                    </text>
                    <text x="100" y="160" textAnchor="middle" fill="#fde68a" fontSize="13.5" fontWeight="800">
                      {jersey.playerName.slice(0, 16)}
                    </text>
                    <text x="100" y="180" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="700">
                      EST. {jersey.retiredSeason}
                    </text>
                  </svg>
                  <span className="badge badge-sky font-mono" style={{ fontSize: 10.5 }}>
                    {step >= 2 ? '✅ 아레나 천장 영구 게양 완료!' : '영구결번 천장 게양 대기'}
                  </span>
                </>
              )}

              {activeCeremony.type === 'hof_induction' && hof && (
                <>
                  <svg viewBox="0 0 200 210" width="182" height="190" aria-label="Hall of Fame Plaque">
                    <defs>
                      <linearGradient id="hofPlaque" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#92400e" />
                        <stop offset="48%" stopColor="#d97706" />
                        <stop offset="100%" stopColor="#451a03" />
                      </linearGradient>
                    </defs>
                    <rect x="20" y="14" width="160" height="182" rx="14" fill="url(#hofPlaque)" stroke="#fef08a" strokeWidth="3.5" />
                    <rect x="30" y="24" width="140" height="162" rx="9" fill="rgba(10,14,26,0.82)" stroke="#fdb927" strokeWidth="1.5" />
                    <text x="100" y="48" textAnchor="middle" fill="#fdb927" fontSize="10.5" fontWeight="800" letterSpacing="1.4">
                      NAISMITH HOF
                    </text>
                    <circle cx="100" cy="84" r="24" fill="rgba(253,185,39,0.18)" stroke="#fdb927" strokeWidth="2" />
                    <text x="100" y="92" textAnchor="middle" fill="#fef08a" fontSize="22" fontWeight="900">
                      {hof.hofScore}
                    </text>
                    <text x="100" y="130" textAnchor="middle" fill="#ffffff" fontSize="14.5" fontWeight="900">
                      {hof.name.slice(0, 16)}
                    </text>
                    <text x="100" y="150" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="700">
                      {hof.totalPts.toLocaleString()} PTS · {hof.careerPpg} PPG
                    </text>
                    <text x="100" y="170" textAnchor="middle" fill="#fde68a" fontSize="10.5" fontWeight="700">
                      우승 {hof.championships} · MVP {hof.mvps} · CLASS {hof.inductedSeason}
                    </text>
                  </svg>
                  <span className="badge badge-amber font-mono" style={{ fontSize: 10.5 }}>
                    {step >= 2 ? '✅ 명예의 전당 영구 헌액 완료!' : '오렌지 재킷 수여 대기'}
                  </span>
                </>
              )}
            </div>

            {/* Right Info Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#fdb927', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} /> 공식 식순 타임라인 (OFFICIAL ARENA PROGRAM)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {activeCeremony.arenaProgram.map((line, idx) => {
                  const done = step > idx + 1 || step === 3;
                  const active = (step === 1 && idx <= 1) || (step === 2 && idx === 2) || step === 3;
                  return (
                    <div
                      key={line}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 8,
                        background: active ? 'rgba(253,185,39,0.12)' : 'rgba(15,23,42,0.7)',
                        border: active
                          ? '1px solid rgba(253,185,39,0.44)'
                          : '1px solid rgba(148,163,184,0.16)',
                        fontSize: 11.5,
                        color: active ? '#f8fafc' : '#94a3b8',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 7,
                      }}
                    >
                      <CheckCircle2 size={13} color={done || active ? '#4ade80' : '#475569'} />
                      <span>{line}</span>
                    </div>
                  );
                })}
              </div>

              {/* Type-specific spotlight strip */}
              {ring && (
                <div
                  style={{
                    padding: '9px 11px',
                    borderRadius: 9,
                    background: 'rgba(15,23,42,0.85)',
                    border: '1px solid rgba(56,189,248,0.32)',
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#7dd3fc', marginBottom: 6 }}>
                    💍 반지 수여 로스터 명단 ({ring.rosterRecipients.length}명) · 각인: {ring.engravedMotto}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {ring.rosterRecipients.map((r) => (
                      <span
                        key={r.playerId}
                        className={`badge ${r.roleTag.includes('MVP') ? 'badge-amber' : 'badge-muted'}`}
                        style={{ fontSize: 10.5 }}
                      >
                        {r.name} ({r.pos} · {r.ovr})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {jersey && (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 9,
                    background: 'rgba(15,23,42,0.85)',
                    border: '1px solid rgba(253,185,39,0.34)',
                    fontSize: 12,
                    color: '#e2e8f0',
                    lineHeight: 1.5,
                  }}
                >
                  <strong style={{ color: '#fdb927' }}>헌정 헌사:</strong> &ldquo;{jersey.dedicationNote}&rdquo;
                </div>
              )}

              {hof && (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 9,
                    background: 'rgba(15,23,42,0.85)',
                    border: '1px solid rgba(253,185,39,0.34)',
                    fontSize: 12,
                    color: '#e2e8f0',
                    lineHeight: 1.5,
                  }}
                >
                  <strong style={{ color: '#fdb927' }}>헌액 심사평:</strong> {hof.summary}
                </div>
              )}
            </div>
          </div>

          {/* STEP 1 ACTION */}
          {step === 1 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn" onClick={closeActiveCeremony}>
                나중에 진행
              </button>
              <button
                id="btn-ceremony-next-step"
                className="btn btn-primary"
                style={{
                  background: 'linear-gradient(90deg, #d97706, #fdb927)',
                  borderColor: '#fde68a',
                  color: '#0a0e1a',
                  fontWeight: 900,
                  padding: '10px 20px',
                }}
                onClick={() => setStep(2)}
              >
                <Crown size={15} />
                {activeCeremony.type === 'ring_night'
                  ? '천장 배너 게양 & 반지 수여 개시 →'
                  : activeCeremony.type === 'jersey_retirement'
                    ? '영구결번 천장 게양 개시 →'
                    : '명예의 전당 동판 제막 개시 →'}
              </button>
            </div>
          )}

          {/* STEP 2: GM OFFICIAL SPEECH SELECTION */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 800, color: '#fff' }}>
                <Mic size={15} color="#38bdf8" />
                단장(GM) 공식 기념 연설 선택 — 선택에 따라 구단 보너스가 즉시 반영됩니다
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                {activeCeremony.speechOptions.map((opt) => {
                  const active = selectedSpeech === opt.style;
                  return (
                    <button
                      key={opt.style}
                      id={`btn-ceremony-speech-${opt.style}`}
                      type="button"
                      onClick={() => setSelectedSpeech(opt.style)}
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        padding: '12px 13px',
                        borderRadius: 11,
                        background: active
                          ? 'linear-gradient(145deg, rgba(253,185,39,0.2), rgba(15,23,42,0.96))'
                          : 'rgba(15,23,42,0.8)',
                        border: active
                          ? '1.5px solid #fdb927'
                          : '1px solid rgba(148,163,184,0.22)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                      }}
                    >
                      <span className={`badge ${active ? 'badge-amber' : 'badge-muted'}`} style={{ alignSelf: 'flex-start' }}>
                        {opt.badge}
                      </span>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{opt.title}</div>
                      <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.45 }}>
                        {opt.quoteTemplate}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#4ade80', marginTop: 'auto' }}>
                        {opt.rewardText}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                  선택된 연설: <strong style={{ color: '#fdb927' }}>{currentSpeech.title}</strong>
                </span>
                <button
                  id="btn-ceremony-complete"
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(90deg, #059669, #10b981)',
                    borderColor: '#6ee7b7',
                    color: '#fff',
                    fontWeight: 900,
                    padding: '10px 22px',
                  }}
                  onClick={handleComplete}
                >
                  <Flame size={15} /> 공식 연설 낭독 & 세리머니 완료
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: OFFICIAL CERTIFICATE & APPLIED REWARDS */}
          {step === 3 && (
            <div
              id="ceremony-completion-certificate"
              style={{
                padding: '16px 18px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, rgba(16,185,129,0.16), rgba(253,185,39,0.12))',
                border: '1.5px solid rgba(16,185,129,0.58)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 900, color: '#4ade80' }}>
                <Trophy size={18} color="#fdb927" />
                세리머니 성료 · 다이너스티 공식 연대기 영구 등재 완료!
              </div>
              <div style={{ fontSize: 12.5, color: '#f8fafc', lineHeight: 1.55 }}>
                • 단장 공식 연설: <strong style={{ color: '#fdb927' }}>{currentSpeech.title}</strong>
                <br />• 구단 즉시 반영 보너스:{' '}
                <strong style={{ color: '#4ade80' }}>{appliedSummary ?? currentSpeech.rewardText}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="badge badge-green">
                    <Award size={11} style={{ marginRight: 3 }} /> 세이브 자동 저장 완료
                  </span>
                  <span className="badge badge-sky">
                    <Star size={11} style={{ marginRight: 3 }} /> 소식함 기념 호외 발송
                  </span>
                </div>
                <button
                  id="btn-ceremony-close-done"
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(90deg, #d97706, #fdb927)',
                    borderColor: '#fde68a',
                    color: '#0a0e1a',
                    fontWeight: 900,
                  }}
                  onClick={closeActiveCeremony}
                >
                  아레나 다이너스티 홀로 돌아가기
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
