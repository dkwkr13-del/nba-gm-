import { Sparkles } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { NarrativeEvent } from '../types/game';

interface NarrativeModalProps {
  event: NarrativeEvent;
}

export function NarrativeModal({ event }: NarrativeModalProps) {
  const { resolveNarrativeChoice } = useGameStore();

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 580 }}>
        <div className="panel-header">
          <div>
            <span className="badge badge-amber" style={{ marginBottom: 6 }}>
              <Sparkles size={11} />
              {event.category}
            </span>
            <h2 className="panel-title" style={{ fontSize: 22 }}>
              {event.title}
            </h2>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: 'var(--text-primary)' }}>
            {event.description}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {event.choices.map((c) => (
              <button
                key={c.id}
                id={`btn-narrative-${c.id}`}
                className="pick-round-box"
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderColor: 'var(--border-strong)',
                  background: 'var(--bg-elevated)',
                }}
                onClick={() => resolveNarrativeChoice(c)}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{c.label}</div>
                <div style={{ fontSize: 12, color: 'var(--accent-sky)', marginTop: 4 }}>예상 효과: {c.effectHint}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
