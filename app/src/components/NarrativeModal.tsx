import { categoryName, discussionTopics } from './clubFeedback';
import { Sparkles } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { NarrativeChoiceTone, NarrativeEvent } from '../types/game';

interface NarrativeModalProps {
  event: NarrativeEvent;
}

const TONE_BADGE: Record<NarrativeChoiceTone, { label: string; cls: string }> = {
  supportive: { label: '지지 · 결속', cls: 'badge-green' },
  balanced: { label: '균형 · 전략', cls: 'badge-sky' },
  firm: { label: '원칙 · 강경', cls: 'badge-amber' },
  provocative: { label: '도발 · 승부수', cls: 'badge-red' },
};

export function NarrativeModal({ event }: NarrativeModalProps) {
  const { resolveNarrativeChoice } = useGameStore();

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 620 }}>
        <div className="panel-header">
          <div>
            <span className="badge badge-amber" style={{ marginBottom: 6 }}>
              <Sparkles size={11} />
              {categoryName(event.category)}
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
              return (
                <button
                  key={c.id}
                  id={`btn-narrative-${c.id}`}
                  className="lr-choice-btn"
                  onClick={() => resolveNarrativeChoice(c)}
                >
                  <div
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)' }}>
                      {c.label}
                    </div>
                    {tone && (
                      <span className={`badge ${tone.cls}`} style={{ fontSize: 10, flexShrink: 0 }}>
                        {tone.label}
                      </span>
                    )}
                  </div>
                  <div className="lr-topics">{discussionTopics(c)}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
