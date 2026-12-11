import { Sparkles } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { NarrativeChoice, NarrativeChoiceTone, NarrativeEvent } from '../types/game';

interface NarrativeModalProps {
  event: NarrativeEvent;
}

const TONE_BADGE: Record<NarrativeChoiceTone, { label: string; cls: string }> = {
  supportive: { label: '지지 · 결속', cls: 'badge-green' },
  balanced: { label: '균형 · 전략', cls: 'badge-sky' },
  firm: { label: '원칙 · 강경', cls: 'badge-amber' },
  provocative: { label: '도발 · 승부수', cls: 'badge-red' },
};

function getModalDeltaPills(c: NarrativeChoice): { label: string; pos: boolean }[] {
  const pills: { label: string; pos: boolean }[] = [];
  if (c.chemistryDelta) pills.push({ label: `케미 ${c.chemistryDelta > 0 ? '+' : ''}${c.chemistryDelta}`, pos: c.chemistryDelta > 0 });
  if (c.moraleDelta) pills.push({ label: `사기 ${c.moraleDelta > 0 ? '+' : ''}${c.moraleDelta}`, pos: c.moraleDelta > 0 });
  if (c.mediaDelta) pills.push({ label: `여론 ${c.mediaDelta > 0 ? '+' : ''}${c.mediaDelta}`, pos: c.mediaDelta > 0 });
  if (c.trustDelta) pills.push({ label: `구단주 신임 ${c.trustDelta > 0 ? '+' : ''}${c.trustDelta}`, pos: c.trustDelta > 0 });
  if (c.gmRepDelta) pills.push({ label: `GM 평판 ${c.gmRepDelta > 0 ? '+' : ''}${c.gmRepDelta}`, pos: c.gmRepDelta > 0 });
  if (c.ovrDelta) pills.push({ label: `OVR ${c.ovrDelta > 0 ? '+' : ''}${c.ovrDelta}`, pos: c.ovrDelta > 0 });
  if (c.hotSeatDelta) pills.push({ label: `감독 핫시트 ${c.hotSeatDelta > 0 ? '+' : ''}${c.hotSeatDelta}`, pos: c.hotSeatDelta < 0 });
  return pills;
}

export function NarrativeModal({ event }: NarrativeModalProps) {
  const { resolveNarrativeChoice } = useGameStore();

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 620 }}>
        <div className="panel-header">
          <div>
            <span className="badge badge-amber" style={{ marginBottom: 6 }}>
              <Sparkles size={11} />
              {event.category}
            </span>
            <h2 className="panel-title" style={{ fontSize: 21 }}>
              {event.title}
            </h2>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: 'var(--text-primary)' }}>
            {event.description}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {event.choices.map((c) => {
              const tone = c.tone ? TONE_BADGE[c.tone] : null;
              const pills = getModalDeltaPills(c);
              return (
                <button
                  key={c.id}
                  id={`btn-narrative-${c.id}`}
                  className="lr-choice-btn"
                  onClick={() => resolveNarrativeChoice(c)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)' }}>{c.label}</div>
                    {tone && (
                      <span className={`badge ${tone.cls}`} style={{ fontSize: 10, flexShrink: 0 }}>
                        {tone.label}
                      </span>
                    )}
                  </div>
                  {pills.length > 0 ? (
                    <div className="lr-delta-row" style={{ marginTop: 6 }}>
                      {pills.map((p) => (
                        <span key={p.label} className={`lr-delta-pill ${p.pos ? 'pos' : 'neg'}`}>
                          {p.label}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--accent-sky)', marginTop: 4 }}>
                      예상 효과: {c.effectHint}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
