import React, { useEffect, useRef, useState } from 'react';
import { getDialogueEngineModeLabel } from '../engine/dialogueLlmAdapter';
import { formatRoleResolutionLabel } from '../engine/dialogueSpeechEngine';
import { computeTeamStaffSynergy, ensureTeamStaff } from '../engine/frontOfficeEngine';
import { formatPickTransferLabel } from '../engine/pickProtectionEngine';
import { getTradablePicks } from '../engine/tradeEngine';
import { useGameStore } from '../store/gameStore';
import type {
  ContractOptionType,
  DialogueDomain,
  FaRolePromise,
  MultiTeamTradeProposal,
  PickProtectionType,
  RolePromiseResolutionAction,
} from '../types/game';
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

const PROTECTION_CHOICES: { id: PickProtectionType; label: string }[] = [
  { id: 'unprotected', label: '비보호' },
  { id: 'top4', label: 'Top-4' },
  { id: 'top10', label: 'Top-10' },
  { id: 'lottery', label: '로터리' },
];

const CASH_PRESETS: { amount: number; label: string }[] = [
  { amount: 0, label: '$0' },
  { amount: 2_000_000, label: '$2M' },
  { amount: 4_000_000, label: '$4M' },
  { amount: 6_000_000, label: '$6M' },
  { amount: 8_495_000, label: '$8.49M' },
];

const ROLE_RESOLUTION_CHOICES: { id: RolePromiseResolutionAction; label: string; hint: string }[] = [
  { id: 'promote_starter', label: '⭐ 주전 선발 승격', hint: '즉시 선발 복귀 · 사기 대폭 회복' },
  { id: 'renegotiate_role', label: '🤝 식스맨 재협상', hint: '우승 비전 설득 · 로테이션 유지' },
  { id: 'firm_stance', label: '⚖️ 감독 원칙 고수', hint: '팀 기강 우선 · 선수 불만 감수' },
];

function getFinalizeCtaLabel(domain: DialogueDomain): string {
  switch (domain) {
    case 'owner_budget':
      return '💼 구단주 사치세 예산 승인 확정';
    case 'press_conference':
      return '🎙️ 공식 기자회견 발언 배포';
    case 'player_meeting':
    case 'role_promise_meeting':
      return '🤝 면담 결과 라커룸 반영';
    case 'staff_interview':
      return '📋 스태프 영입 공식 확정';
    case 'inbox_event':
      return '📌 프론트 대응 지침 최종 확정';
    default:
      return '✍️ 최종 합의 서명 및 공식 확정';
  }
}

function getInputPlaceholder(domain: DialogueDomain): string {
  switch (domain) {
    case 'trade_negotiation':
    case 'draft_trade':
      return '한국어로 자유롭게 트레이드 협상하세요 (예: 1R 비보호로 풀고 현금 400만 달러 보탤게, 바로 거래하자!)';
    case 'owner_budget':
      return '구단주를 설득하세요 (예: 지금이 우승 창입니다! 파이널 흥행 수익으로 보답하고 내년에 캡을 방어하겠습니다.)';
    case 'player_meeting':
    case 'role_promise_meeting':
      return '선수와 진솔하게 대화하세요 (예: 다음 경기부터 주전으로 올릴게 / 우승을 위해 벤치 핵심 역할을 맡아줘)';
    case 'press_conference':
      return '기자단 질문에 공식 입장을 답변하세요 (예: 선수단을 전폭 신뢰하며 우승을 향해 나아가겠습니다.)';
    case 'staff_interview':
      return '연봉·기간·바이아웃 보호 조항과 전술 자율성을 제시하세요 (예: 연봉 700만 달러에 4년, 바이아웃 보호 조항 넣어드리겠습니다!)';
    case 'inbox_event':
      return '프론트오피스에 공식 대응 지침을 전달하세요 (예: 선수단을 지지하는 방향으로 신속히 대응해 주세요.)';
    default:
      return '한국어로 자유롭게 제안·설득하세요 (예: 연봉 1600만 달러에 3년 PO, 주전 보장할게 같이 우승하자!)';
  }
}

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
  const teams = useGameStore((s) => s.teams);
  const userTeamId = useGameStore((s) => s.userTeamId);
  const frontOffice = useGameStore((s) => s.frontOffice);
  const cba = useGameStore((s) => s.cba);
  const seasonStartYear = useGameStore((s) => s.seasonStartYear);
  const leagueSettings = useGameStore((s) => s.leagueSettings);
  const llmConfig = leagueSettings.llmDialogueAdapter;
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
  const userTeam = teams.find((t) => t.id === userTeamId) ?? null;
  const isUserSecondApron = Boolean(
    userTeam && userTeam.payroll >= cba.secondApron && leagueSettings.enforceSecondApron
  );

  // Phase 34-C Trade Interactive Mutations
  const mutateTradeProposal = (updater: (next: MultiTeamTradeProposal) => void) => {
    if (!isEditable || !liveTerms.tradeProposal) return;
    const next = structuredClone(liveTerms.tradeProposal);
    updater(next);
    patchDialogueTerms({ tradeProposal: next });
  };

  const userTradable2RPicks =
    activeDialogue.domain === 'trade_negotiation' && userTeam
      ? getTradablePicks(userTeam, seasonStartYear)
          .filter((pk) => pk.round === '2R')
          .slice(0, 3)
      : [];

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

              {/* PHASE 34-C: INTERACTIVE TRADE PICK PROTECTION / SWAP / CASH / 2R SWEETENER */}
              {activeDialogue.domain === 'trade_negotiation' && liveTerms.tradeProposal && (
                <div
                  id="dlg-trade-interactive-controls"
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  {/* 1R Pick Protection & Swap */}
                  {(() => {
                    const outgoing1Rs = liveTerms.tradeProposal.pickTransfers
                      .map((pk, idx) => ({ pk, idx }))
                      .filter(({ pk }) => pk.fromTeamId === userTeamId && pk.round === '1R');
                    if (outgoing1Rs.length === 0) return null;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
                          🎯 송출 1R 픽 보호 · 픽 스왑 실시간 조정
                        </div>
                        {outgoing1Rs.map(({ pk, idx }) => {
                          const curProt: PickProtectionType = pk.protection ?? 'unprotected';
                          return (
                            <div
                              key={`1r-${pk.year}-${idx}`}
                              style={{
                                background: 'rgba(15,23,42,0.75)',
                                border: '1px solid rgba(148,163,184,0.2)',
                                borderRadius: 8,
                                padding: '7px 8px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  fontSize: 11,
                                  fontWeight: 800,
                                  color: '#e2e8f0',
                                }}
                              >
                                <span>
                                  {formatPickTransferLabel({
                                    year: pk.year,
                                    round: pk.round,
                                    protection: curProt,
                                    isSwap: pk.isSwap,
                                  })}
                                </span>
                                <button
                                  id={`btn-dlg-pick-swap-${pk.year}`}
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() =>
                                    mutateTradeProposal((next) => {
                                      next.pickTransfers[idx].isSwap = !next.pickTransfers[idx].isSwap;
                                    })
                                  }
                                  style={{
                                    padding: '2px 7px',
                                    borderRadius: 999,
                                    fontSize: 10,
                                    fontWeight: 800,
                                    cursor: isEditable ? 'pointer' : 'default',
                                    background: pk.isSwap
                                      ? 'rgba(56,189,248,0.24)'
                                      : 'rgba(148,163,184,0.1)',
                                    border: pk.isSwap
                                      ? '1px solid #38bdf8'
                                      : '1px solid rgba(148,163,184,0.25)',
                                    color: pk.isSwap ? '#bae6fd' : '#94a3b8',
                                  }}
                                >
                                  {pk.isSwap ? '✓ 픽 스왑 ON' : '픽 스왑 OFF'}
                                </button>
                              </div>
                              <div style={{ display: 'flex', gap: 4 }}>
                                {PROTECTION_CHOICES.map((opt) => (
                                  <button
                                    key={opt.id}
                                    id={`btn-dlg-pick-prot-${pk.year}-${opt.id}`}
                                    type="button"
                                    disabled={!isEditable}
                                    onClick={() =>
                                      mutateTradeProposal((next) => {
                                        next.pickTransfers[idx].protection = opt.id;
                                      })
                                    }
                                    style={{
                                      flex: 1,
                                      padding: '4px 0',
                                      borderRadius: 6,
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      cursor: isEditable ? 'pointer' : 'default',
                                      background:
                                        curProt === opt.id
                                          ? 'rgba(253,185,39,0.22)'
                                          : 'rgba(148,163,184,0.08)',
                                      border:
                                        curProt === opt.id
                                          ? '1px solid #fdb927'
                                          : '1px solid rgba(148,163,184,0.18)',
                                      color: curProt === opt.id ? '#fef08a' : '#94a3b8',
                                    }}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Trade Cash Considerations Pills */}
                  {(() => {
                    const partnerId = liveTerms.tradeProposal.teamIds.find((id) => id !== userTeamId);
                    const curCash =
                      liveTerms.tradeProposal.cashTransfers?.find(
                        (c) => c.fromTeamId === userTeamId && c.toTeamId === partnerId
                      )?.amount ?? 0;
                    return (
                      <div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: 11,
                            marginBottom: 5,
                          }}
                        >
                          <span style={{ color: '#94a3b8', fontWeight: 700 }}>
                            💵 트레이드 현금 송출 (Cash)
                          </span>
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 800,
                              color: isUserSecondApron ? '#fda4af' : '#34d399',
                            }}
                          >
                            {isUserSecondApron
                              ? '2nd Apron 송출 금지'
                              : curCash > 0
                                ? formatMillions(curCash)
                                : '없음'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {CASH_PRESETS.map((cp) => {
                            const disabled = !isEditable || (isUserSecondApron && cp.amount > 0);
                            const active = Math.abs(curCash - cp.amount) < 100_000;
                            return (
                              <button
                                key={cp.amount}
                                id={`btn-dlg-cash-${cp.amount}`}
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  mutateTradeProposal((next) => {
                                    if (!partnerId) return;
                                    const filtered = (next.cashTransfers ?? []).filter(
                                      (c) => !(c.fromTeamId === userTeamId && c.toTeamId === partnerId)
                                    );
                                    next.cashTransfers =
                                      cp.amount > 0
                                        ? [...filtered, { fromTeamId: userTeamId!, toTeamId: partnerId, amount: cp.amount }]
                                        : filtered;
                                  })
                                }
                                style={{
                                  flex: 1,
                                  padding: '4px 0',
                                  borderRadius: 6,
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  cursor: disabled ? 'not-allowed' : 'pointer',
                                  opacity: disabled && cp.amount > 0 ? 0.45 : 1,
                                  background: active
                                    ? 'rgba(52,211,153,0.22)'
                                    : 'rgba(148,163,184,0.08)',
                                  border: active
                                    ? '1px solid #34d399'
                                    : '1px solid rgba(148,163,184,0.18)',
                                  color: active ? '#a7f3d0' : '#94a3b8',
                                }}
                              >
                                {cp.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Quick + 2R Pick Sweetener Toggle */}
                  {userTradable2RPicks.length > 0 && (
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 5 }}>
                        ➕ 보유 2R 픽 스위트너 즉시 추가/제거
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {userTradable2RPicks.map((pk) => {
                          const partnerId = liveTerms.tradeProposal!.teamIds.find((id) => id !== userTeamId);
                          const includedIdx = liveTerms.tradeProposal!.pickTransfers.findIndex(
                            (t) => t.fromTeamId === userTeamId && t.year === pk.year && t.round === '2R'
                          );
                          const isIncluded = includedIdx >= 0;
                          return (
                            <button
                              key={`2r-${pk.year}`}
                              id={`btn-dlg-toggle-2r-${pk.year}`}
                              type="button"
                              disabled={!isEditable}
                              onClick={() =>
                                mutateTradeProposal((next) => {
                                  if (!partnerId) return;
                                  const idx = next.pickTransfers.findIndex(
                                    (t) => t.fromTeamId === userTeamId && t.year === pk.year && t.round === '2R'
                                  );
                                  if (idx >= 0) {
                                    next.pickTransfers.splice(idx, 1);
                                  } else {
                                    next.pickTransfers.push({
                                      fromTeamId: userTeamId!,
                                      toTeamId: partnerId,
                                      year: pk.year,
                                      round: '2R',
                                      desc: pk.desc,
                                    });
                                  }
                                })
                              }
                              style={{
                                padding: '4px 8px',
                                borderRadius: 7,
                                fontSize: 10.5,
                                fontWeight: 800,
                                cursor: isEditable ? 'pointer' : 'default',
                                background: isIncluded
                                  ? 'rgba(56,189,248,0.22)'
                                  : 'rgba(148,163,184,0.08)',
                                border: isIncluded
                                  ? '1px solid #38bdf8'
                                  : '1px solid rgba(148,163,184,0.2)',
                                color: isIncluded ? '#bae6fd' : '#cbd5e1',
                              }}
                            >
                              {isIncluded ? `✓ ${pk.year} 2R 포함` : `+ ${pk.year} 2R`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* PHASE 37-A: DRAFT NIGHT TRADE INTERACTIVE CONTROLS (BOTH-SIDE 1R PROTECTION · CASH · BENCH SWEETENERS) */}
              {activeDialogue.domain === 'draft_trade' && liveTerms.draftTradeProposal && (() => {
                const dp = liveTerms.draftTradeProposal;
                const partnerTeamObj = teams.find((t) => t.id === dp.partnerTeamId);
                const userCashBlocked = Boolean(userTeam && userTeam.payroll >= cba.secondApron);
                const curCash = dp.userSendCashUsd ?? 0;
                const userBenchSweeteners = (userTeam?.players ?? [])
                  .filter(
                    (p) =>
                      !p.isTwoWay &&
                      !p.contract.toUpperCase().includes('NTC') &&
                      p.salary <= 14_000_000 &&
                      p.ovr >= 71 &&
                      p.ovr <= 83
                  )
                  .sort((a, b) => a.salary - b.salary || b.ovr - a.ovr)
                  .slice(0, 3);
                const partnerBenchSweeteners = (partnerTeamObj?.players ?? [])
                  .filter(
                    (p) =>
                      !p.isTwoWay &&
                      !p.contract.toUpperCase().includes('NTC') &&
                      p.salary <= 14_000_000 &&
                      p.ovr >= 71 &&
                      p.ovr <= 83
                  )
                  .sort((a, b) => a.salary - b.salary || b.ovr - a.ovr)
                  .slice(0, 3);

                return (
                  <div
                    id="dialogue-draft-trade-controls"
                    style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                  >
                    {/* 1. User Outgoing Future 1R Protection / Swap */}
                    {dp.userGiveFuturePicks.some((p) => p.round === '1R') && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
                          🎯 내 송출 미래 1R 보호 · 스왑 조정
                        </div>
                        {dp.userGiveFuturePicks.map((pk, idx) => {
                          if (pk.round !== '1R') return null;
                          const curProt: PickProtectionType = pk.protection ?? 'unprotected';
                          return (
                            <div
                              key={`dt-u1r-${pk.year}-${idx}`}
                              style={{
                                background: 'rgba(15,23,42,0.75)',
                                border: '1px solid rgba(148,163,184,0.2)',
                                borderRadius: 8,
                                padding: '7px 8px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 5,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800 }}>
                                <span>내 {pk.year} 1R</span>
                                <button
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() => {
                                    const next = structuredClone(dp);
                                    next.userGiveFuturePicks[idx].isSwap = !next.userGiveFuturePicks[idx].isSwap;
                                    patchDialogueTerms({ draftTradeProposal: next });
                                  }}
                                  style={{
                                    padding: '2px 7px',
                                    borderRadius: 999,
                                    fontSize: 10,
                                    fontWeight: 800,
                                    background: pk.isSwap ? 'rgba(56,189,248,0.24)' : 'rgba(148,163,184,0.1)',
                                    border: pk.isSwap ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)',
                                    color: pk.isSwap ? '#bae6fd' : '#94a3b8',
                                  }}
                                >
                                  {pk.isSwap ? '✓ 스왑 ON' : '스왑 OFF'}
                                </button>
                              </div>
                              <div style={{ display: 'flex', gap: 4 }}>
                                {PROTECTION_CHOICES.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={!isEditable}
                                    onClick={() => {
                                      const next = structuredClone(dp);
                                      next.userGiveFuturePicks[idx].protection = opt.id;
                                      patchDialogueTerms({ draftTradeProposal: next });
                                    }}
                                    style={{
                                      flex: 1,
                                      padding: '4px 0',
                                      borderRadius: 6,
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      background: curProt === opt.id ? 'rgba(253,185,39,0.22)' : 'rgba(148,163,184,0.08)',
                                      border: curProt === opt.id ? '1px solid #fdb927' : '1px solid rgba(148,163,184,0.18)',
                                      color: curProt === opt.id ? '#fef08a' : '#94a3b8',
                                    }}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 2. Partner Incoming Future 1R Protection Relaxation (Trade-Down) */}
                    {dp.partnerGiveFuturePicks.some((p) => p.round === '1R') && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#7dd3fc' }}>
                          🛡️ 상대({partnerTeamObj?.abbr ?? dp.partnerTeamId}) 미래 1R 보호 완화 요구
                        </div>
                        {dp.partnerGiveFuturePicks.map((pk, idx) => {
                          if (pk.round !== '1R') return null;
                          const curProt: PickProtectionType = pk.protection ?? 'unprotected';
                          return (
                            <div
                              key={`dt-p1r-${pk.year}-${idx}`}
                              style={{
                                background: 'rgba(15,23,42,0.75)',
                                border: '1px solid rgba(56,189,248,0.28)',
                                borderRadius: 8,
                                padding: '7px 8px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 5,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800 }}>
                                <span>상대 {pk.year} 1R</span>
                                <button
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() => {
                                    const next = structuredClone(dp);
                                    next.partnerGiveFuturePicks[idx].isSwap = !next.partnerGiveFuturePicks[idx].isSwap;
                                    patchDialogueTerms({ draftTradeProposal: next });
                                  }}
                                  style={{
                                    padding: '2px 7px',
                                    borderRadius: 999,
                                    fontSize: 10,
                                    fontWeight: 800,
                                    background: pk.isSwap ? 'rgba(56,189,248,0.24)' : 'rgba(148,163,184,0.1)',
                                    border: pk.isSwap ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)',
                                    color: pk.isSwap ? '#bae6fd' : '#94a3b8',
                                  }}
                                >
                                  {pk.isSwap ? '✓ 스왑 ON' : '직접 양도'}
                                </button>
                              </div>
                              <div style={{ display: 'flex', gap: 4 }}>
                                {PROTECTION_CHOICES.map((opt) => (
                                  <button
                                    key={opt.id}
                                    id={`btn-dt-partner-prot-${idx}-${opt.id}`}
                                    type="button"
                                    disabled={!isEditable}
                                    onClick={() => {
                                      const next = structuredClone(dp);
                                      next.partnerGiveFuturePicks[idx].protection = opt.id;
                                      patchDialogueTerms({ draftTradeProposal: next });
                                    }}
                                    style={{
                                      flex: 1,
                                      padding: '4px 0',
                                      borderRadius: 6,
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      background: curProt === opt.id ? 'rgba(56,189,248,0.22)' : 'rgba(148,163,184,0.08)',
                                      border: curProt === opt.id ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.18)',
                                      color: curProt === opt.id ? '#bae6fd' : '#94a3b8',
                                    }}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 3. Draft-Night Trade Cash Considerations */}
                    <div
                      style={{
                        background: 'rgba(15,23,42,0.75)',
                        border: '1px solid rgba(148,163,184,0.2)',
                        borderRadius: 8,
                        padding: '7px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 800 }}>
                        <span style={{ color: '#fde68a' }}>💵 드래프트 현금 송출 (Cash)</span>
                        <span className="font-mono" style={{ fontSize: 10.5, color: userCashBlocked ? '#fb7185' : '#4ade80' }}>
                          {userCashBlocked ? '2nd Apron 금지' : curCash > 0 ? formatMillions(curCash) : '$0'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {CASH_PRESETS.map((cp) => (
                          <button
                            key={cp.amount}
                            id={`btn-dt-cash-${cp.amount}`}
                            type="button"
                            disabled={!isEditable || (userCashBlocked && cp.amount > 0)}
                            title={
                              userCashBlocked && cp.amount > 0
                                ? '2nd Apron 초과 구단은 CBA 규정상 트레이드 현금을 송출할 수 없습니다.'
                                : `내 구단 트레이드 현금 ${cp.label} 송출`
                            }
                            onClick={() => {
                              const next = structuredClone(dp);
                              next.userSendCashUsd = cp.amount;
                              if (cp.amount > 0) next.partnerSendCashUsd = 0;
                              patchDialogueTerms({ draftTradeProposal: next });
                            }}
                            style={{
                              flex: 1,
                              padding: '4px 0',
                              borderRadius: 6,
                              fontSize: 10,
                              fontWeight: 800,
                              opacity: userCashBlocked && cp.amount > 0 ? 0.45 : 1,
                              background: curCash === cp.amount ? 'rgba(74,222,128,0.22)' : 'rgba(148,163,184,0.08)',
                              border: curCash === cp.amount ? '1px solid #4ade80' : '1px solid rgba(148,163,184,0.18)',
                              color: curCash === cp.amount ? '#bbf7d0' : '#94a3b8',
                            }}
                          >
                            {cp.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 4. Quick Bench / Rotation Player Sweeteners */}
                    {(userBenchSweeteners.length > 0 || partnerBenchSweeteners.length > 0) && (
                      <div
                        style={{
                          background: 'rgba(15,23,42,0.75)',
                          border: '1px solid rgba(148,163,184,0.2)',
                          borderRadius: 8,
                          padding: '7px 8px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#cbd5e1' }}>
                          🏀 로테이션 선수 퀵 스윗너 토글 (즉석 패키지 보강)
                        </div>
                        {userBenchSweeteners.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {userBenchSweeteners.map((pl) => {
                              const included = dp.userGivePlayerIds.includes(pl.id);
                              return (
                                <button
                                  key={`dt-upl-${pl.id}`}
                                  id={`btn-dt-user-player-${pl.id}`}
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() => {
                                    const next = structuredClone(dp);
                                    next.userGivePlayerIds = included
                                      ? next.userGivePlayerIds.filter((id) => id !== pl.id)
                                      : [...next.userGivePlayerIds, pl.id];
                                    patchDialogueTerms({ draftTradeProposal: next });
                                  }}
                                  style={{
                                    padding: '3px 7px',
                                    borderRadius: 6,
                                    fontSize: 10,
                                    fontWeight: 700,
                                    background: included ? 'rgba(232,23,75,0.24)' : 'rgba(148,163,184,0.08)',
                                    border: included ? '1px solid #e8174b' : '1px solid rgba(148,163,184,0.2)',
                                    color: included ? '#fda4af' : '#cbd5e1',
                                  }}
                                >
                                  {included ? '✓ 송출: ' : '+ 송출: '}
                                  {pl.name} ({pl.ovr} · {formatMillions(pl.salary)})
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {partnerBenchSweeteners.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {partnerBenchSweeteners.map((pl) => {
                              const included = dp.partnerGivePlayerIds.includes(pl.id);
                              return (
                                <button
                                  key={`dt-ppl-${pl.id}`}
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() => {
                                    const next = structuredClone(dp);
                                    next.partnerGivePlayerIds = included
                                      ? next.partnerGivePlayerIds.filter((id) => id !== pl.id)
                                      : [...next.partnerGivePlayerIds, pl.id];
                                    patchDialogueTerms({ draftTradeProposal: next });
                                  }}
                                  style={{
                                    padding: '3px 7px',
                                    borderRadius: 6,
                                    fontSize: 10,
                                    fontWeight: 700,
                                    background: included ? 'rgba(56,189,248,0.22)' : 'rgba(148,163,184,0.08)',
                                    border: included ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.2)',
                                    color: included ? '#bae6fd' : '#94a3b8',
                                  }}
                                >
                                  {included ? '✓ 요청: ' : '+ 요청: '}
                                  {pl.name} ({pl.ovr} · {formatMillions(pl.salary)})
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* PHASE 34-A: ROLE PROMISE RESOLUTION STANCE */}
              {activeDialogue.domain === 'role_promise_meeting' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
                    🎯 역할 약속 해결 방향 ({formatRoleResolutionLabel(liveTerms.rolePromiseResolution)})
                  </div>
                  {ROLE_RESOLUTION_CHOICES.map((rc) => {
                    const active = (liveTerms.rolePromiseResolution ?? 'renegotiate_role') === rc.id;
                    return (
                      <button
                        key={rc.id}
                        id={`btn-dlg-role-res-${rc.id}`}
                        type="button"
                        disabled={!isEditable}
                        onClick={() => patchDialogueTerms({ rolePromiseResolution: rc.id })}
                        style={{
                          textAlign: 'left',
                          padding: '7px 9px',
                          borderRadius: 8,
                          cursor: isEditable ? 'pointer' : 'default',
                          background: active ? 'rgba(245,158,11,0.18)' : 'rgba(15,23,42,0.7)',
                          border: active ? '1px solid #f59e0b' : '1px solid rgba(148,163,184,0.2)',
                        }}
                      >
                        <div style={{ fontSize: 11.5, fontWeight: 800, color: active ? '#fde68a' : '#e2e8f0' }}>
                          {rc.label}
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{rc.hint}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* PHASE 34-A: PLAYER MEETING / PRESS CONFERENCE / INBOX EVENT STANCE CARDS */}
              {(activeDialogue.domain === 'player_meeting' ||
                activeDialogue.domain === 'press_conference' ||
                activeDialogue.domain === 'inbox_event') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
                    🗣️ 대화 대응 방향 (대화 내용에 따라 자동 매칭)
                  </div>
                  {(
                    liveTerms.meetingTopic?.choices ??
                    liveTerms.pressQuestion?.choices ??
                    liveTerms.inboxEventRef?.event.choices ??
                    []
                  ).map((ch) => {
                    const active = liveTerms.selectedChoice?.id === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={!isEditable}
                        onClick={() => patchDialogueTerms({ selectedChoice: ch })}
                        style={{
                          textAlign: 'left',
                          padding: '7px 9px',
                          borderRadius: 8,
                          cursor: isEditable ? 'pointer' : 'default',
                          background: active ? 'rgba(56,189,248,0.18)' : 'rgba(15,23,42,0.7)',
                          border: active ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.2)',
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 800, color: active ? '#bae6fd' : '#e2e8f0', lineHeight: 1.35 }}>
                          {active ? '✓ ' : ''}
                          {ch.label}
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{ch.effectHint}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* PHASE 34-A: OWNER LUXURY TAX BUDGET BREAKDOWN */}
              {activeDialogue.domain === 'owner_budget' && liveTerms.ownerBudgetContext && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 6,
                    fontSize: 11,
                  }}
                >
                  <div style={{ background: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: '7px 9px', border: '1px solid rgba(148,163,184,0.16)' }}>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>현재 팀 페이롤</div>
                    <div style={{ fontWeight: 800, color: '#e2e8f0', marginTop: 2 }}>
                      {formatMillions(userTeam?.payroll ?? 0)}
                    </div>
                  </div>
                  <div style={{ background: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: '7px 9px', border: '1px solid rgba(253,185,39,0.35)' }}>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>요청 목표 페이롤</div>
                    <div style={{ fontWeight: 800, color: '#fde047', marginTop: 2 }}>
                      {formatMillions(liveTerms.ownerBudgetContext.projectedPayroll)}
                    </div>
                  </div>
                  <div style={{ background: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: '7px 9px', border: '1px solid rgba(232,23,75,0.35)' }}>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>추가 사치세 부담</div>
                    <div style={{ fontWeight: 800, color: '#fda4af', marginTop: 2 }}>
                      +{formatMillions(liveTerms.ownerBudgetContext.estimatedTaxDelta)}
                    </div>
                  </div>
                  <div style={{ background: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: '7px 9px', border: '1px solid rgba(52,211,153,0.35)' }}>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>기본 승인 성향</div>
                    <div style={{ fontWeight: 800, color: '#6ee7b7', marginTop: 2 }}>
                      {liveTerms.ownerBudgetContext.approvalChancePct}%
                    </div>
                  </div>
                </div>
              )}

              {/* PHASE 34-A + 35-D: STAFF CANDIDATE SCORECARD & MULTI-YEAR CONTRACT CONTROLS */}
              {activeDialogue.domain === 'staff_interview' && liveTerms.staffCandidate && (() => {
                const cand = liveTerms.staffCandidate;
                const offeredSal = liveTerms.firstYearSalary ?? cand.salary;
                const minSal = liveTerms.staffMinSalary ?? liveTerms.minSalary ?? Math.round(cand.salary * 0.7);
                const maxSal = liveTerms.staffMaxSalary ?? liveTerms.maxSalary ?? Math.round(cand.salary * 1.35);
                const offeredYears = liveTerms.years ?? cand.yearsLeft ?? 3;
                const hasBuyout = Boolean(liveTerms.staffBuyoutClause);
                const rawUserTeam = teams.find((t) => t.id === userTeamId);
                const ensured = rawUserTeam ? ensureTeamStaff(rawUserTeam) : null;
                const syn = ensured ? computeTeamStaffSynergy(ensured) : null;
                const staffBudget = frontOffice?.staffBudget ?? 16_000_000;
                const projectedTotal = syn
                  ? cand.role === 'head_coach'
                    ? syn.assistantPayroll + offeredSal
                    : syn.totalStaffPayroll - (ensured?.staff?.[cand.role]?.salary ?? 0) + offeredSal
                  : offeredSal;
                const budgetRatio = Math.min(100, Math.round((projectedTotal / Math.max(1, staffBudget)) * 100));
                const overBudget = projectedTotal > staffBudget;

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: 5,
                        textAlign: 'center',
                      }}
                    >
                      {[
                        { label: '공격', val: `+${cand.offBonus}`, color: '#38bdf8' },
                        { label: '수비', val: `+${cand.defBonus}`, color: '#e8174b' },
                        { label: '육성', val: `+${cand.devBonus}`, color: '#34d399' },
                        { label: '메디컬', val: `-${cand.medBonus}%`, color: '#fdb927' },
                      ].map((s) => (
                        <div
                          key={s.label}
                          style={{
                            background: 'rgba(15,23,42,0.75)',
                            border: '1px solid rgba(148,163,184,0.18)',
                            borderRadius: 7,
                            padding: '6px 4px',
                          }}
                        >
                          <div style={{ fontSize: 9.5, color: '#94a3b8' }}>{s.label}</div>
                          <div style={{ fontSize: 12, fontWeight: 900, color: s.color, marginTop: 2 }}>{s.val}</div>
                        </div>
                      ))}
                    </div>

                    {/* Annual Salary Slider */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                        <span style={{ color: '#94a3b8' }}>제안 연봉 (희망 {formatMillions(cand.salary)})</span>
                        <strong className="font-mono" style={{ color: '#fde047' }}>
                          {formatMillions(offeredSal)} / 년
                        </strong>
                      </div>
                      <input
                        id="slider-dlg-staff-salary"
                        type="range"
                        disabled={!isEditable}
                        min={minSal}
                        max={maxSal}
                        step={100_000}
                        value={offeredSal}
                        onChange={(e) =>
                          patchDialogueTerms({ firstYearSalary: Number(e.target.value) })
                        }
                        style={{ width: '100%', accentColor: '#34d399' }}
                      />
                    </div>

                    {/* Contract Years (2~5yr) */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                        <span style={{ color: '#94a3b8' }}>계약 기간 (2~5년)</span>
                        <strong className="font-mono" style={{ color: '#38bdf8' }}>
                          {offeredYears}년 · 총액 {formatMillions(offeredSal * offeredYears)}
                        </strong>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                        {[2, 3, 4, 5].map((yr) => {
                          const active = offeredYears === yr;
                          return (
                            <button
                              key={yr}
                              id={`btn-dlg-staff-year-${yr}`}
                              type="button"
                              disabled={!isEditable}
                              onClick={() => patchDialogueTerms({ years: yr })}
                              style={{
                                padding: '5px 0',
                                borderRadius: 7,
                                fontSize: 11.5,
                                fontWeight: 800,
                                cursor: isEditable ? 'pointer' : 'default',
                                background: active ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.75)',
                                border: active ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.2)',
                                color: active ? '#e0f2fe' : '#94a3b8',
                              }}
                            >
                              {yr}년
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Mutual Buyout Protection Clause */}
                    <label
                      htmlFor="chk-dlg-staff-buyout"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 9px',
                        borderRadius: 8,
                        background: hasBuyout ? 'rgba(52,211,153,0.14)' : 'rgba(15,23,42,0.75)',
                        border: hasBuyout
                          ? '1px solid rgba(52,211,153,0.5)'
                          : '1px solid rgba(148,163,184,0.2)',
                        cursor: isEditable ? 'pointer' : 'default',
                        fontSize: 11,
                      }}
                    >
                      <span style={{ color: hasBuyout ? '#6ee7b7' : '#cbd5e1', fontWeight: 700 }}>
                        🛡️ 조기 경질 바이아웃 보호 조항 (+6% 우호)
                      </span>
                      <input
                        id="chk-dlg-staff-buyout"
                        type="checkbox"
                        disabled={!isEditable}
                        checked={hasBuyout}
                        onChange={(e) =>
                          patchDialogueTerms({ staffBuyoutClause: e.target.checked })
                        }
                        style={{ accentColor: '#34d399' }}
                      />
                    </label>

                    {/* Live Staff Budget Gauge */}
                    <div
                      style={{
                        background: overBudget ? 'rgba(232,23,75,0.12)' : 'rgba(15,23,42,0.75)',
                        border: `1px solid ${overBudget ? 'rgba(232,23,75,0.45)' : 'rgba(148,163,184,0.2)'}`,
                        borderRadius: 8,
                        padding: '7px 9px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 4 }}>
                        <span style={{ color: '#94a3b8' }}>영입 시 구단 스태프 총 예산</span>
                        <strong className="font-mono" style={{ color: overBudget ? '#fda4af' : '#6ee7b7' }}>
                          {formatMillions(projectedTotal)} / {formatMillions(staffBudget)}
                        </strong>
                      </div>
                      <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${budgetRatio}%`,
                            height: '100%',
                            background: overBudget ? '#e8174b' : '#34d399',
                            borderRadius: 99,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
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
                    {finalizing ? '확정 처리 중...' : getFinalizeCtaLabel(activeDialogue.domain)}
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
                      placeholder={getInputPlaceholder(activeDialogue.domain)}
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
