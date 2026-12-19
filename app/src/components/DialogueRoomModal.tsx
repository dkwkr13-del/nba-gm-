import React, { useEffect, useRef, useState } from 'react';
import { getDialogueEngineModeLabel } from '../engine/dialogueLlmAdapter';
import { useGameStore } from '../store/gameStore';
import type { ContractOptionType, FaRolePromise } from '../types/game';
import { formatMillions } from '../utils/format';

const ROLE_OPTIONS: { id: FaRolePromise; label: string }[] = [
  { id: 'starter', label: '주전 보장' },
  { id: 'sixth_man', label: '식스맨' },
  { id: 'rotation', label: '로테이션' },
  { id: 'mentor', label: '멘토' },
];

const OPTION_CHOICES: { id: ContractOptionType; label: string }[] = [
  { id: 'none', label: '없음' },
  { id: 'PO', label: 'PO (선수)' },
  { id: 'TO', label: 'TO (팀)' },
];

function meterColor(val: number, kind: 'patience' | 'trust' | 'agreement'): string {
  if (kind === 'trust') return '#38bdf8';
  if (kind === 'patience') {
    if (val >= 55) return '#34d399';
    if (val >= 30) return '#fdb927';
    return '#e8174b';
  }
  if (val >= 74) return '#34d399';
  if (val >= 55) return '#fdb927';
  return '#e8174b';
}

export const DialogueRoomModal: React.FC = () => {
  const activeDialogue = useGameStore((s) => s.activeDialogue);
  const dialogueBusy = useGameStore((s) => s.dialogueBusy);
  const llmConfig = useGameStore((s) => s.leagueSettings.llmDialogueAdapter);
  const sendDialogueMessage = useGameStore((s) => s.sendDialogueMessage);
  const patchDialogueTerms = useGameStore((s) => s.patchDialogueTerms);
  const applyDialogueCounterOffer = useGameStore((s) => s.applyDialogueCounterOffer);
  const finalizeDialogueAgreement = useGameStore((s) => s.finalizeDialogueAgreement);
  const closeDialogueSession = useGameStore((s) => s.closeDialogueSession);

  const [inputText, setInputText] = useState('');
  const [finalizing, setFinalizing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeDialogue?.messages.length, dialogueBusy]);

  if (!activeDialogue) return null;

  const { counterparty, liveTerms, status } = activeDialogue;
  const engineMode = getDialogueEngineModeLabel(llmConfig);
  const isEditable = status === 'active' && !dialogueBusy;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !isEditable) return;
    setInputText('');
    await sendDialogueMessage(trimmed);
  };

  const handleQuickPrompt = async (promptText: string) => {
    if (!isEditable) return;
    await sendDialogueMessage(promptText);
  };

  const handleFinalize = async () => {
    if (finalizing) return;
    setFinalizing(true);
    try {
      await finalizeDialogueAgreement();
    } finally {
      setFinalizing(false);
    }
  };

  const showSalaryControls =
    (activeDialogue.domain === 'fa_negotiation' && liveTerms.exceptionUsed !== 'two_way') ||
    activeDialogue.domain === 'contract_extension' ||
    activeDialogue.domain === 'sign_and_trade';

  const minYear = liveTerms.minYears ?? 1;
  const maxYear = liveTerms.maxYears ?? 4;
  const yearOptions = Array.from({ length: Math.max(1, maxYear - minYear + 1) }, (_, idx) => minYear + idx);

  const minSal = liveTerms.minSalary ?? 3_634_153;
  const maxSal = Math.max(minSal, liveTerms.maxSalary ?? minSal);
  const curSal = Math.min(maxSal, Math.max(minSal, liveTerms.firstYearSalary ?? minSal));

  return (
    <div
      id="dialogue-room-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        background: 'rgba(4, 7, 15, 0.84)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          width: 'min(1120px, 96vw)',
          height: 'min(86vh, 790px)',
          background: '#0a0e1a',
          border: `1px solid ${counterparty.accentColor}55`,
          borderRadius: 16,
          boxShadow: '0 28px 80px rgba(0,0,0,0.72)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f1f5f9',
        }}
      >
        {/* TOP HEADER */}
        <div
          style={{
            padding: '12px 18px',
            background: 'linear-gradient(90deg, #111827 0%, #0f172a 100%)',
            borderBottom: '1px solid rgba(148,163,184,0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 999,
                background: `${counterparty.accentColor}22`,
                border: `1px solid ${counterparty.accentColor}66`,
                color: counterparty.accentColor,
                whiteSpace: 'nowrap',
              }}
            >
              💬 {activeDialogue.domainLabel}
            </span>
            <span
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: '#f8fafc',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeDialogue.targetName}
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: 6,
                background: 'rgba(148,163,184,0.14)',
                color: '#cbd5e1',
                whiteSpace: 'nowrap',
              }}
            >
              라운드 {activeDialogue.turn} / {activeDialogue.maxTurns}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <span
              title={engineMode.detail}
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 999,
                background:
                  engineMode.mode === 'llm' ? 'rgba(56,189,248,0.16)' : 'rgba(52,211,153,0.14)',
                border:
                  engineMode.mode === 'llm'
                    ? '1px solid rgba(56,189,248,0.45)'
                    : '1px solid rgba(52,211,153,0.4)',
                color: engineMode.mode === 'llm' ? '#7dd3fc' : '#6ee7b7',
              }}
            >
              {engineMode.label}
            </span>
            <button
              id="btn-close-dialogue-room"
              type="button"
              onClick={closeDialogueSession}
              style={{
                background: 'rgba(148,163,184,0.14)',
                border: '1px solid rgba(148,163,184,0.28)',
                color: '#e2e8f0',
                borderRadius: 8,
                padding: '5px 11px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ✕ 닫기
            </button>
          </div>
        </div>

        {/* MAIN 2-COLUMN WORKSPACE */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: '365px 1fr',
          }}
        >
          {/* LEFT PANEL: PROFILE + 3 GAUGES + LIVE TERMS + COUNTER-OFFER */}
          <div
            style={{
              background: '#0d1322',
              borderRight: '1px solid rgba(148,163,184,0.16)',
              padding: 14,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {/* Counterparty Card */}
            <div
              style={{
                background: '#111827',
                border: '1px solid rgba(148,163,184,0.16)',
                borderRadius: 12,
                padding: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: `${counterparty.accentColor}22`,
                    border: `2px solid ${counterparty.accentColor}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 900,
                    fontSize: 14,
                    color: counterparty.accentColor,
                    flexShrink: 0,
                  }}
                >
                  {counterparty.avatarAbbr}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>
                      {counterparty.name}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: `${counterparty.accentColor}25`,
                        color: counterparty.accentColor,
                      }}
                    >
                      {counterparty.badgeLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                    {counterparty.title}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 8, lineHeight: 1.45 }}>
                {counterparty.subtitle}
              </div>

              {/* Priority Weights */}
              {counterparty.priorities.length > 0 && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {counterparty.priorities.map((pr) => (
                    <div key={pr.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 10.5, color: '#94a3b8', width: 92, flexShrink: 0 }}>
                        {pr.label}
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: 6,
                          borderRadius: 999,
                          background: 'rgba(148,163,184,0.14)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, pr.weightPct)}%`,
                            height: '100%',
                            background: pr.color,
                            borderRadius: 999,
                          }}
                        />
                      </div>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: '#e2e8f0', width: 30, textAlign: 'right' }}>
                        {pr.weightPct}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3 LIVE GAUGES: PATIENCE / TRUST / AGREEMENT */}
            <div
              style={{
                background: '#111827',
                border: '1px solid rgba(148,163,184,0.16)',
                borderRadius: 12,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 9,
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', letterSpacing: 0.4 }}>
                실시간 협상 분위기 & 합의 게이지
              </div>

              {(
                [
                  {
                    id: 'patience' as const,
                    label: '상대 인내심',
                    val: activeDialogue.patience,
                    suffix: '/100',
                  },
                  {
                    id: 'trust' as const,
                    label: '상호 신뢰도',
                    val: activeDialogue.trust,
                    suffix: '/100',
                  },
                  {
                    id: 'agreement' as const,
                    label: '현재 합의 확률',
                    val: activeDialogue.agreementScore,
                    suffix: '%',
                  },
                ] as const
              ).map((m) => (
                <div key={m.id}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 11.5,
                      fontWeight: 700,
                      marginBottom: 4,
                    }}
                  >
                    <span style={{ color: '#cbd5e1' }}>{m.label}</span>
                    <span style={{ color: meterColor(m.val, m.id) }}>
                      {m.val}
                      {m.suffix}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 8,
                      borderRadius: 999,
                      background: 'rgba(148,163,184,0.14)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, m.val))}%`,
                        height: '100%',
                        background: meterColor(m.val, m.id),
                        transition: 'width 240ms ease',
                        borderRadius: 999,
                      }}
                    />
                  </div>
                </div>
              ))}

              <div style={{ fontSize: 10.5, color: '#94a3b8', display: 'flex', justifyContent: 'space-between' }}>
                <span>설득 어조 보정: {activeDialogue.persuasionBonus >= 0 ? `+${activeDialogue.persuasionBonus}` : activeDialogue.persuasionBonus}%</span>
                <span>합의 기준선: 74%+</span>
              </div>
            </div>

            {/* LIVE TERMS EDITOR CARD */}
            <div
              style={{
                background: '#111827',
                border: '1px solid rgba(148,163,184,0.16)',
                borderRadius: 12,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fdb927' }}>
                  📋 실시간 협상 조건 카드
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: liveTerms.cbaValid ? 'rgba(52,211,153,0.18)' : 'rgba(232,23,75,0.2)',
                    color: liveTerms.cbaValid ? '#6ee7b7' : '#fda4af',
                  }}
                >
                  {liveTerms.cbaValid ? 'CBA 합법' : 'CBA 조정 필요'}
                </span>
              </div>

              <div
                style={{
                  fontSize: 11.5,
                  color: '#e2e8f0',
                  background: 'rgba(15,23,42,0.85)',
                  border: '1px solid rgba(148,163,184,0.16)',
                  borderRadius: 8,
                  padding: '8px 10px',
                  lineHeight: 1.45,
                }}
              >
                {liveTerms.summaryHeadline}
              </div>

              {/* Salary / Years / Option / Role Editor */}
              {showSalaryControls && (
                <>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                      <span style={{ color: '#94a3b8' }}>첫해 연봉</span>
                      <span style={{ fontWeight: 800, color: '#38bdf8' }}>{formatMillions(curSal)}</span>
                    </div>
                    <input
                      type="range"
                      min={minSal}
                      max={maxSal}
                      step={100_000}
                      disabled={!isEditable}
                      value={curSal}
                      onChange={(e) => patchDialogueTerms({ firstYearSalary: Number(e.target.value) })}
                      style={{ width: '100%', accentColor: '#38bdf8', cursor: isEditable ? 'pointer' : 'default' }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#64748b' }}>
                      <span>최소 {formatMillions(minSal)}</span>
                      <span>최대 {formatMillions(maxSal)}</span>
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>계약 기간</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {yearOptions.map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          disabled={!isEditable}
                          onClick={() => patchDialogueTerms({ years: yr })}
                          style={{
                            flex: 1,
                            padding: '5px 0',
                            borderRadius: 7,
                            fontSize: 11.5,
                            fontWeight: 800,
                            cursor: isEditable ? 'pointer' : 'default',
                            background:
                              liveTerms.years === yr ? 'rgba(56,189,248,0.22)' : 'rgba(148,163,184,0.08)',
                            border:
                              liveTerms.years === yr
                                ? '1px solid #38bdf8'
                                : '1px solid rgba(148,163,184,0.2)',
                            color: liveTerms.years === yr ? '#e0f2fe' : '#94a3b8',
                          }}
                        >
                          {yr}년
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>최종 연도 옵션</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {OPTION_CHOICES.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!isEditable}
                          onClick={() => patchDialogueTerms({ option: opt.id })}
                          style={{
                            flex: 1,
                            padding: '5px 0',
                            borderRadius: 7,
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: isEditable ? 'pointer' : 'default',
                            background:
                              liveTerms.option === opt.id ? 'rgba(253,185,39,0.22)' : 'rgba(148,163,184,0.08)',
                            border:
                              liveTerms.option === opt.id
                                ? '1px solid #fdb927'
                                : '1px solid rgba(148,163,184,0.2)',
                            color: liveTerms.option === opt.id ? '#fef08a' : '#94a3b8',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Role Promise Controls (FA + Buyout Market Sign) */}
              {(activeDialogue.domain === 'fa_negotiation' ||
                (activeDialogue.domain === 'buyout' && liveTerms.buyoutMode === 'market_sign')) && (
                <div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>출전 역할 약속 (라커룸 연동)</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    {ROLE_OPTIONS.map((ro) => (
                      <button
                        key={ro.id}
                        type="button"
                        disabled={!isEditable}
                        onClick={() => patchDialogueTerms({ rolePromise: ro.id })}
                        style={{
                          padding: '5px 6px',
                          borderRadius: 7,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: isEditable ? 'pointer' : 'default',
                          background:
                            liveTerms.rolePromise === ro.id
                              ? 'rgba(52,211,153,0.2)'
                              : 'rgba(148,163,184,0.08)',
                          border:
                            liveTerms.rolePromise === ro.id
                              ? '1px solid #34d399'
                              : '1px solid rgba(148,163,184,0.2)',
                          color: liveTerms.rolePromise === ro.id ? '#a7f3d0' : '#94a3b8',
                        }}
                      >
                        {ro.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* NTC Checkbox */}
              {liveTerms.canOfferNtc && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 11.5,
                    color: '#cbd5e1',
                    cursor: isEditable ? 'pointer' : 'default',
                  }}
                >
                  <input
                    type="checkbox"
                    disabled={!isEditable}
                    checked={Boolean(liveTerms.hasNtc)}
                    onChange={(e) => patchDialogueTerms({ hasNtc: e.target.checked })}
                  />
                  트레이드 거부권(NTC) 포함
                </label>
              )}

              {/* 1R Rookie Scale % Controls */}
              {activeDialogue.domain === 'rookie_scale' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                    <span style={{ color: '#94a3b8' }}>루키 스케일 비율 (80~120%)</span>
                    <span style={{ fontWeight: 800, color: '#34d399' }}>{liveTerms.rookieScalePct ?? 120}%</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={120}
                    step={1}
                    disabled={!isEditable}
                    value={liveTerms.rookieScalePct ?? 120}
                    onChange={(e) => patchDialogueTerms({ rookieScalePct: Number(e.target.value) })}
                    style={{ width: '100%', accentColor: '#34d399' }}
                  />
                  <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                    {[80, 100, 110, 120].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        disabled={!isEditable}
                        onClick={() => patchDialogueTerms({ rookieScalePct: pct })}
                        style={{
                          flex: 1,
                          padding: '4px 0',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: isEditable ? 'pointer' : 'default',
                          background:
                            liveTerms.rookieScalePct === pct
                              ? 'rgba(52,211,153,0.22)'
                              : 'rgba(148,163,184,0.08)',
                          border:
                            liveTerms.rookieScalePct === pct
                              ? '1px solid #34d399'
                              : '1px solid rgba(148,163,184,0.2)',
                          color: liveTerms.rookieScalePct === pct ? '#a7f3d0' : '#94a3b8',
                        }}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Own Veteran Buyout Giveback % Controls */}
              {activeDialogue.domain === 'buyout' && liveTerms.buyoutMode === 'own_waive' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                    <span style={{ color: '#94a3b8' }}>요청 연봉 반납률 (10~30%)</span>
                    <span style={{ fontWeight: 800, color: '#fdb927' }}>{liveTerms.buyoutGivebackPct ?? 20}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={30}
                    step={1}
                    disabled={!isEditable}
                    value={liveTerms.buyoutGivebackPct ?? 20}
                    onChange={(e) => patchDialogueTerms({ buyoutGivebackPct: Number(e.target.value) })}
                    style={{ width: '100%', accentColor: '#fdb927' }}
                  />
                </div>
              )}
            </div>

            {/* COUNTER-OFFER BOX */}
            {liveTerms.counterOfferNote && status === 'active' && (
              <div
                style={{
                  background: 'rgba(253,185,39,0.1)',
                  border: '1px solid rgba(253,185,39,0.45)',
                  borderRadius: 12,
                  padding: 11,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, color: '#fde047' }}>
                  💡 상대방 역제안 조건
                </div>
                <div style={{ fontSize: 11.5, color: '#fef9c3', lineHeight: 1.4 }}>
                  {liveTerms.counterOfferNote}
                </div>
                <button
                  id="btn-apply-dialogue-counter"
                  type="button"
                  disabled={!isEditable}
                  onClick={applyDialogueCounterOffer}
                  style={{
                    background: 'linear-gradient(90deg, #eab308, #f59e0b)',
                    color: '#0a0e1a',
                    border: 'none',
                    borderRadius: 8,
                    padding: '7px 10px',
                    fontSize: 11.5,
                    fontWeight: 900,
                    cursor: isEditable ? 'pointer' : 'default',
                  }}
                >
                  ✨ 상대 역제안 즉시 반영
                </button>
              </div>
            )}

            {/* CBA / OWNER GATE WARNINGS */}
            {liveTerms.cbaWarnings.length > 0 && (
              <div
                style={{
                  background: 'rgba(232,23,75,0.12)',
                  border: '1px solid rgba(232,23,75,0.45)',
                  borderRadius: 10,
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, color: '#fda4af' }}>
                  ⚠️ CBA · 예산 규정 안내
                </div>
                {liveTerms.cbaWarnings.map((w, idx) => (
                  <div key={idx} style={{ fontSize: 11, color: '#fecdd3', lineHeight: 1.4 }}>
                    • {w}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT PANEL: MULTI-TURN CHAT LOG + QUICK PROMPTS + KOREAN INPUT + FINALIZE CTA */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              background: '#0a0e1a',
            }}
          >
            {/* CHAT LOG */}
            <div
              id="dialogue-messages-list"
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              {activeDialogue.messages.map((msg) => {
                if (msg.sender === 'system') {
                  return (
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: 'center',
                        maxWidth: '88%',
                        background: 'rgba(253,185,39,0.1)',
                        border: '1px solid rgba(253,185,39,0.35)',
                        color: '#fef08a',
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: '7px 13px',
                        borderRadius: 10,
                        textAlign: 'center',
                      }}
                    >
                      {msg.text}
                    </div>
                  );
                }

                const isGm = msg.sender === 'gm';
                return (
                  <div
                    key={msg.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isGm ? 'flex-end' : 'flex-start',
                      gap: 5,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: isGm ? '#7dd3fc' : '#94a3b8',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <span>{msg.senderName}</span>
                      {msg.usedLlm && (
                        <span
                          style={{
                            fontSize: 9.5,
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: 'rgba(56,189,248,0.2)',
                            color: '#7dd3fc',
                          }}
                        >
                          ✨ LLM
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        maxWidth: '84%',
                        padding: '11px 14px',
                        borderRadius: isGm ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                        background: isGm
                          ? 'linear-gradient(135deg, rgba(14,116,144,0.45), rgba(30,58,138,0.52))'
                          : '#111827',
                        border: isGm
                          ? '1px solid rgba(56,189,248,0.42)'
                          : `1px solid ${counterparty.accentColor}38`,
                        color: '#f8fafc',
                        fontSize: 13,
                        lineHeight: 1.6,
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {msg.text}
                    </div>

                    {/* Extracted NLP Tags on GM Messages */}
                    {msg.extractedTags && msg.extractedTags.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          justifyContent: 'flex-end',
                          gap: 5,
                          maxWidth: '84%',
                        }}
                      >
                        {msg.extractedTags.map((tag, i) => (
                          <span
                            key={i}
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 999,
                              background: 'rgba(56,189,248,0.14)',
                              border: '1px solid rgba(56,189,248,0.35)',
                              color: '#bae6fd',
                            }}
                          >
                            자동 추출: {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Impact Chips on Counterparty Messages */}
                    {msg.impactChips && msg.impactChips.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxWidth: '84%' }}>
                        {msg.impactChips.map((chip, i) => (
                          <span
                            key={i}
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 999,
                              background: chip.positive
                                ? 'rgba(52,211,153,0.15)'
                                : 'rgba(232,23,75,0.18)',
                              border: chip.positive
                                ? '1px solid rgba(52,211,153,0.42)'
                                : '1px solid rgba(232,23,75,0.45)',
                              color: chip.positive ? '#6ee7b7' : '#fda4af',
                            }}
                          >
                            {chip.positive ? '▲' : '▼'} {chip.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {dialogueBusy && (
                <div
                  style={{
                    alignSelf: 'flex-start',
                    padding: '8px 13px',
                    borderRadius: 10,
                    background: '#111827',
                    border: '1px solid rgba(56,189,248,0.3)',
                    color: '#7dd3fc',
                    fontSize: 12,
                  }}
                >
                  💬 상대방이 LLM 어댑터로 응답을 다듬고 있습니다...
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* FOOTER: AGREEMENT CTA OR WALK-AWAY OR FREE-TEXT CHAT INPUT */}
            <div
              style={{
                padding: '12px 18px 14px',
                background: '#0f172a',
                borderTop: '1px solid rgba(148,163,184,0.16)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                flexShrink: 0,
              }}
            >
              {status === 'agreed' ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(52,211,153,0.14)',
                    border: '1px solid rgba(52,211,153,0.5)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: '#6ee7b7' }}>
                      🤝 구두 합의가 완료되었습니다!
                    </div>
                    <div style={{ fontSize: 11.5, color: '#d1fae5', marginTop: 2 }}>
                      {liveTerms.summaryHeadline}
                    </div>
                  </div>
                  <button
                    id="btn-finalize-dialogue"
                    type="button"
                    disabled={finalizing}
                    onClick={handleFinalize}
                    style={{
                      background: 'linear-gradient(90deg, #10b981, #059669)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 10,
                      padding: '11px 20px',
                      fontSize: 13,
                      fontWeight: 900,
                      cursor: finalizing ? 'wait' : 'pointer',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 6px 20px rgba(16,185,129,0.35)',
                    }}
                  >
                    {finalizing ? '확정 처리 중...' : '✍️ 최종 합의 서명 및 공식 확정'}
                  </button>
                </div>
              ) : status === 'walked_away' ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(232,23,75,0.14)',
                    border: '1px solid rgba(232,23,75,0.5)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 900, color: '#fda4af' }}>
                      🚪 협상이 결렬되었습니다 ({activeDialogue.cooldownDaysOnFail}일 재협상 쿨다운 적용)
                    </div>
                    <div style={{ fontSize: 11.5, color: '#fecdd3', marginTop: 2 }}>
                      대화 기록은 프론트오피스 협상록에 자동 보관됩니다.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeDialogueSession}
                    style={{
                      background: '#e8174b',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 8,
                      padding: '9px 16px',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    협상실 나가기
                  </button>
                </div>
              ) : (
                <>
                  {/* QUICK PROMPT CHIPS */}
                  {activeDialogue.quickPrompts.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {activeDialogue.quickPrompts.map((qp) => (
                        <button
                          key={qp.id}
                          type="button"
                          disabled={!isEditable}
                          onClick={() => handleQuickPrompt(qp.text)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 999,
                            background: 'rgba(30,41,59,0.9)',
                            border: '1px solid rgba(148,163,184,0.28)',
                            color: '#e2e8f0',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: isEditable ? 'pointer' : 'default',
                          }}
                        >
                          {qp.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* FREE-TEXT INPUT FORM */}
                  <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="input-dialogue-chat"
                      type="text"
                      value={inputText}
                      disabled={!isEditable}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="한국어로 자유롭게 제안·설득하세요 (예: 연봉 1600만 달러에 3년 PO, 주전 보장할게 같이 우승하자!)"
                      style={{
                        flex: 1,
                        background: '#0a0e1a',
                        border: '1px solid rgba(56,189,248,0.4)',
                        borderRadius: 10,
                        padding: '10px 14px',
                        color: '#f8fafc',
                        fontSize: 13,
                        outline: 'none',
                      }}
                    />
                    <button
                      id="btn-send-dialogue-chat"
                      type="submit"
                      disabled={!isEditable || !inputText.trim()}
                      style={{
                        background:
                          isEditable && inputText.trim()
                            ? 'linear-gradient(90deg, #0284c7, #2563eb)'
                            : 'rgba(148,163,184,0.18)',
                        color: isEditable && inputText.trim() ? '#ffffff' : '#64748b',
                        border: 'none',
                        borderRadius: 10,
                        padding: '0 20px',
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: isEditable && inputText.trim() ? 'pointer' : 'not-allowed',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      전송 ➤
                    </button>
                  </form>

                  <div
                    style={{
                      fontSize: 10.5,
                      color: '#64748b',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      💡 자동 인식: 연봉(1600만·18.5M·맥스) · 기간(1~5년) · PO/TO/NTC · 주전/식스맨 · 픽 보호/스왑 · 현금
                    </span>
                    <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>모호한 발언은 인내심 감점 없음</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
