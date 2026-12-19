import React, { useMemo, useState } from 'react';
import {
  formatTranscriptToMarkdown,
} from '../../state/facades/aiFacade';
import { useGameStore } from '../../state/gameStore';
import type { DialogueDomain, DialogueTranscriptEntry } from '../../types/game';

type ArchiveCategory = 'all' | 'contracts' | 'trades' | 'locker' | 'front_office';

const CATEGORY_TABS: { id: ArchiveCategory; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'contracts', label: '계약 · FA' },
  { id: 'trades', label: '트레이드' },
  { id: 'locker', label: '라커룸 · 면담' },
  { id: 'front_office', label: '프론트 · 언론' },
];

function domainToCategory(domain: DialogueDomain): ArchiveCategory {
  if (
    domain === 'fa_negotiation' ||
    domain === 'contract_extension' ||
    domain === 'rookie_scale' ||
    domain === 'buyout' ||
    domain === 'sign_and_trade'
  ) {
    return 'contracts';
  }
  if (domain === 'trade_negotiation' || domain === 'draft_trade') {
    return 'trades';
  }
  if (domain === 'player_meeting' || domain === 'role_promise_meeting') {
    return 'locker';
  }
  return 'front_office';
}

function outcomeBadge(outcome: DialogueTranscriptEntry['outcome']): {
  label: string;
  bg: string;
  border: string;
  color: string;
} {
  if (outcome === 'agreed') {
    return {
      label: '🤝 합의 완료',
      bg: 'rgba(52,211,153,0.16)',
      border: 'rgba(52,211,153,0.45)',
      color: '#6ee7b7',
    };
  }
  if (outcome === 'walked_away') {
    return {
      label: '🚪 결렬 · 쿨다운',
      bg: 'rgba(232,23,75,0.16)',
      border: 'rgba(232,23,75,0.45)',
      color: '#fda4af',
    };
  }
  return {
    label: '📁 대화 종료',
    bg: 'rgba(148,163,184,0.14)',
    border: 'rgba(148,163,184,0.35)',
    color: '#cbd5e1',
  };
}

function downloadJsonFile(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DialogueTranscriptArchivePanel: React.FC = () => {
  const transcripts = useGameStore((s) => s.dialogueTranscripts);
  const cooldowns = useGameStore((s) => s.dialogueCooldowns);
  const currentDate = useGameStore((s) => s.currentDate);

  const [category, setCategory] = useState<ArchiveCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const triggerNotice = (msg: string) => {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(null), 2600);
  };

  const handleCopyMarkdown = async (entry: DialogueTranscriptEntry) => {
    const md = formatTranscriptToMarkdown(entry);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(md);
      } else {
        const ta = document.createElement('textarea');
        ta.value = md;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      triggerNotice(`✅ "${entry.targetName}" 대화록 Markdown 복사 완료!`);
    } catch {
      triggerNotice(`📋 Markdown 생성 완료 (${md.length}자)`);
    }
  };

  const handleExportSingleJson = (entry: DialogueTranscriptEntry) => {
    const safeSlug = entry.id.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadJsonFile(`nba_gm_dialogue_${safeSlug}.json`, entry);
    triggerNotice(`💾 "${entry.targetName}" JSON 파일 내보내기 완료!`);
  };

  const handleExportAllJson = () => {
    downloadJsonFile(`nba_gm_dialogue_archive_${currentDate}.json`, {
      exportedAt: currentDate,
      totalCount: transcripts.length,
      transcripts,
    });
    triggerNotice(`📦 전체 대화록 ${transcripts.length}건 JSON 백업 완료!`);
  };

  const activeCooldowns = useMemo(
    () =>
      Object.values(cooldowns ?? {})
        .filter((c) => c.untilDate > currentDate)
        .sort((a, b) => a.untilDate.localeCompare(b.untilDate)),
    [cooldowns, currentDate]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transcripts.filter((tr) => {
      if (category !== 'all' && domainToCategory(tr.domain) !== category) return false;
      if (!q) return true;
      return (
        tr.targetName.toLowerCase().includes(q) ||
        tr.counterpartyName.toLowerCase().includes(q) ||
        tr.domainLabel.toLowerCase().includes(q) ||
        tr.summary.toLowerCase().includes(q)
      );
    });
  }, [transcripts, category, search]);

  const selectedEntry = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((f) => f.id === selectedId) ?? filtered[0];
  }, [filtered, selectedId]);

  const agreedCount = transcripts.filter((t) => t.outcome === 'agreed').length;
  const walkedCount = transcripts.filter((t) => t.outcome === 'walked_away').length;

  return (
    <div id="fo-dialogue-archive-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* KPI & FILTER HEADER */}
      <div
        style={{
          background: '#111827',
          border: '1px solid rgba(148,163,184,0.18)',
          borderRadius: 14,
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#f8fafc' }}>
              💬 프론트오피스 대화록 아카이브 & 협상 쿨다운
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
              FA · 트레이드 · 연장 계약 · 라커룸 면담 · 구단주 예산 · 기자회견 · 스태프 면접 대화 기록을 Markdown/JSON으로 영구 내보내기할 수 있습니다.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 800,
                padding: '5px 10px',
                borderRadius: 999,
                background: 'rgba(56,189,248,0.14)',
                border: '1px solid rgba(56,189,248,0.4)',
                color: '#7dd3fc',
              }}
            >
              전체 {transcripts.length}건
            </span>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 800,
                padding: '5px 10px',
                borderRadius: 999,
                background: 'rgba(52,211,153,0.14)',
                border: '1px solid rgba(52,211,153,0.4)',
                color: '#6ee7b7',
              }}
            >
              합의 {agreedCount}건
            </span>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 800,
                padding: '5px 10px',
                borderRadius: 999,
                background: 'rgba(232,23,75,0.14)',
                border: '1px solid rgba(232,23,75,0.4)',
                color: '#fda4af',
              }}
            >
              결렬 {walkedCount}건 · 쿨다운 {activeCooldowns.length}건
            </span>
            {transcripts.length > 0 && (
              <button
                id="btn-archive-export-all-json"
                type="button"
                onClick={handleExportAllJson}
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: '5px 11px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  background: 'rgba(253,185,39,0.16)',
                  border: '1px solid rgba(253,185,39,0.55)',
                  color: '#fde047',
                }}
              >
                📦 전체 아카이브 JSON
              </button>
            )}
          </div>
        </div>
        {exportNotice && (
          <div
            id="archive-export-toast"
            style={{
              fontSize: 12,
              fontWeight: 800,
              padding: '7px 12px',
              borderRadius: 9,
              background: 'rgba(52,211,153,0.14)',
              border: '1px solid rgba(52,211,153,0.45)',
              color: '#6ee7b7',
            }}
          >
            {exportNotice}
          </div>
        )}

        {/* Filter Pills & Search */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`btn-archive-filter-${tab.id}`}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                    background: active ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.8)',
                    border: active ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.2)',
                    color: active ? '#e0f2fe' : '#94a3b8',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <input
            id="input-archive-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="선수명 · 상대 단장 · 키워드 검색..."
            style={{
              width: 240,
              background: '#0a0e1a',
              border: '1px solid rgba(148,163,184,0.25)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: 12,
              color: '#f8fafc',
              outline: 'none',
            }}
          />
        </div>

        {/* Active Cooldown Strip */}
        {activeCooldowns.length > 0 && (
          <div
            style={{
              background: 'rgba(232,23,75,0.09)',
              border: '1px solid rgba(232,23,75,0.35)',
              borderRadius: 10,
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 800, color: '#fda4af' }}>
              ⏳ 현재 진행 중인 재협상 쿨다운:
            </span>
            {activeCooldowns.map((cd) => (
              <span
                key={cd.key}
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 999,
                  background: 'rgba(15,23,42,0.85)',
                  border: '1px solid rgba(232,23,75,0.4)',
                  color: '#fecdd3',
                }}
              >
                {cd.targetName} ({cd.untilDate}까지)
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 2-COLUMN TRANSCRIPT BROWSER */}
      {filtered.length === 0 ? (
        <div
          style={{
            background: '#111827',
            border: '1px dashed rgba(148,163,184,0.25)',
            borderRadius: 14,
            padding: '44px 20px',
            textAlign: 'center',
            color: '#94a3b8',
          }}
        >
          <div style={{ fontSize: 28, marginBottom: 8 }}>💬</div>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#e2e8f0' }}>
            아직 보관된 대화록이 없습니다
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            트레이드 · FA · 연장 계약 · 라커룸 1:1 면담 · 구단주 예산 면담 · 기자회견 · 스태프 면접을 진행하면 전체 대화 내용이 이곳에 자동 저장됩니다.
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '350px 1fr',
            gap: 14,
            minHeight: 480,
          }}
        >
          {/* LEFT: TRANSCRIPT LIST */}
          <div
            style={{
              background: '#111827',
              border: '1px solid rgba(148,163,184,0.18)',
              borderRadius: 14,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              maxHeight: 560,
              overflowY: 'auto',
            }}
          >
            {filtered.map((tr) => {
              const active = selectedEntry?.id === tr.id;
              const ob = outcomeBadge(tr.outcome);
              return (
                <button
                  key={tr.id}
                  id={`archive-item-${tr.id}`}
                  type="button"
                  onClick={() => setSelectedId(tr.id)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 10,
                    cursor: 'pointer',
                    background: active ? 'rgba(56,189,248,0.14)' : '#0d1322',
                    border: active ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.16)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: 'rgba(253,185,39,0.14)',
                        color: '#fde047',
                      }}
                    >
                      {tr.domainLabel}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: ob.bg,
                        border: `1px solid ${ob.border}`,
                        color: ob.color,
                      }}
                    >
                      {ob.label}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>{tr.targetName}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    상대: {tr.counterpartyName} · {tr.date} · {tr.turnsCount}라운드
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: '#cbd5e1',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tr.summary}
                  </div>
                </button>
              );
            })}
          </div>

          {/* RIGHT: FULL CHAT TRANSCRIPT VIEWER */}
          {selectedEntry && (
            <div
              id="archive-transcript-detail"
              style={{
                background: '#0a0e1a',
                border: '1px solid rgba(148,163,184,0.18)',
                borderRadius: 14,
                display: 'flex',
                flexDirection: 'column',
                maxHeight: 560,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  padding: '12px 16px',
                  background: '#111827',
                  borderBottom: '1px solid rgba(148,163,184,0.16)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: '#f8fafc' }}>
                    {selectedEntry.domainLabel} — {selectedEntry.targetName}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                    {selectedEntry.date} · 상대: {selectedEntry.counterpartyName} · 최종 요약: {selectedEntry.summary}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    id="btn-archive-copy-md"
                    type="button"
                    onClick={() => void handleCopyMarkdown(selectedEntry)}
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '4px 9px',
                      borderRadius: 7,
                      cursor: 'pointer',
                      background: 'rgba(56,189,248,0.16)',
                      border: '1px solid rgba(56,189,248,0.45)',
                      color: '#7dd3fc',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    📋 Markdown 복사
                  </button>
                  <button
                    id="btn-archive-export-json"
                    type="button"
                    onClick={() => handleExportSingleJson(selectedEntry)}
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '4px 9px',
                      borderRadius: 7,
                      cursor: 'pointer',
                      background: 'rgba(168,85,247,0.16)',
                      border: '1px solid rgba(168,85,247,0.45)',
                      color: '#d8b4fe',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    💾 JSON 내보내기
                  </button>
                  {(() => {
                    const ob = outcomeBadge(selectedEntry.outcome);
                    return (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: ob.bg,
                          border: `1px solid ${ob.border}`,
                          color: ob.color,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {ob.label}
                      </span>
                    );
                  })()}
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '14px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                {selectedEntry.messages.map((msg) => {
                  if (msg.sender === 'system') {
                    return (
                      <div
                        key={msg.id}
                        style={{
                          alignSelf: 'center',
                          fontSize: 11,
                          padding: '6px 12px',
                          borderRadius: 8,
                          background: 'rgba(253,185,39,0.1)',
                          border: '1px solid rgba(253,185,39,0.35)',
                          color: '#fef08a',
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
                        gap: 4,
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, color: isGm ? '#7dd3fc' : '#94a3b8' }}>
                        {msg.senderName} {msg.turnNumber > 0 ? `· R${msg.turnNumber}` : '· 오프닝'}
                        {msg.usedLlm ? ' · ✨ LLM' : ''}
                      </div>
                      <div
                        style={{
                          maxWidth: '84%',
                          padding: '10px 13px',
                          borderRadius: isGm ? '13px 13px 4px 13px' : '13px 13px 13px 4px',
                          background: isGm
                            ? 'linear-gradient(135deg, rgba(14,116,144,0.42), rgba(30,58,138,0.48))'
                            : '#111827',
                          border: isGm
                            ? '1px solid rgba(56,189,248,0.4)'
                            : '1px solid rgba(148,163,184,0.22)',
                          color: '#f8fafc',
                          fontSize: 12.5,
                          lineHeight: 1.55,
                          whiteSpace: 'pre-line',
                        }}
                      >
                        {msg.text}
                      </div>
                      {msg.extractedTags && msg.extractedTags.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'flex-end' }}>
                          {msg.extractedTags.map((tag, i) => (
                            <span
                              key={i}
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: 'rgba(56,189,248,0.14)',
                                color: '#bae6fd',
                              }}
                            >
                              자동 추출: {tag}
                            </span>
                          ))}
                        </div>
                      )}
                      {msg.impactChips && msg.impactChips.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {msg.impactChips.map((chip, i) => (
                            <span
                              key={i}
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: chip.positive
                                  ? 'rgba(52,211,153,0.15)'
                                  : 'rgba(232,23,75,0.16)',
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
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
