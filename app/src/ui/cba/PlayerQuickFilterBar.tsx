import { useMemo } from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import {
  QUICK_FILTER_PRESETS,
  countQuickFilterMatches,
  type QuickFilterGroup,
} from '../../state/facades/cbaFacade';
import type { FreeAgent, Player } from '../../types/game';

const GROUP_LABEL: Record<QuickFilterGroup, string> = {
  attribute: '능력치',
  badge: '뱃지',
  archetype: '아키타입',
  profile: '프로필',
};

const GROUP_ORDER: QuickFilterGroup[] = ['attribute', 'badge', 'archetype', 'profile'];

interface PlayerQuickFilterBarProps {
  /** 필터링 이전 전체 후보 (칩별 해당 인원 수 계산용) */
  pool: (Player | FreeAgent)[];
  active: string[];
  onChange: (next: string[]) => void;
  matchedCount: number;
  idPrefix: string;
  compact?: boolean;
}

export function PlayerQuickFilterBar({
  pool,
  active,
  onChange,
  matchedCount,
  idPrefix,
  compact = false,
}: PlayerQuickFilterBarProps) {
  const counts = useMemo(() => countQuickFilterMatches(pool), [pool]);

  const toggle = (id: string) =>
    onChange(active.includes(id) ? active.filter((x) => x !== id) : [...active, id]);

  const presets = compact
    ? QUICK_FILTER_PRESETS.filter((p) =>
        ['three85', 'passVision88', 'interior88', 'hof', 'gold3', 'arch_skill_shooter', 'ovr80'].includes(p.id)
      )
    : QUICK_FILTER_PRESETS;

  return (
    <div
      id={`${idPrefix}-quick-filter-bar`}
      style={{
        padding: '8px 12px',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'rgba(10, 14, 26, 0.45)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--text-muted)' }}>
        <Filter size={12} color="#fdb927" />
        <strong style={{ color: '#fdb927' }}>2K 퀵 필터</strong>
        <span>
          {active.length > 0 ? `${active.length}개 적용 · ${matchedCount}명 일치` : '칩을 눌러 조건을 조합하세요 (AND)'}
        </span>
        {active.length > 0 && (
          <button
            type="button"
            id={`${idPrefix}-btn-qf-reset`}
            className="btn btn-sm"
            style={{ marginLeft: 'auto', padding: '1px 8px', fontSize: 10.5 }}
            onClick={() => onChange([])}
          >
            <RotateCcw size={10} /> 초기화
          </button>
        )}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {GROUP_ORDER.flatMap((group) =>
          presets
            .filter((p) => p.group === group)
            .map((p, idx) => {
              const on = active.includes(p.id);
              const n = counts[p.id] ?? 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  id={`${idPrefix}-btn-qf-${p.id}`}
                  title={`${GROUP_LABEL[group]} · ${p.hint}`}
                  aria-pressed={on}
                  onClick={() => toggle(p.id)}
                  style={{
                    cursor: 'pointer',
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: '3px 8px',
                    borderRadius: 999,
                    border: `1px solid ${on ? p.accent : 'var(--border-subtle)'}`,
                    background: on ? `${p.accent}33` : 'rgba(17, 24, 39, 0.8)',
                    color: on ? p.accent : 'var(--text-secondary)',
                    marginLeft: idx === 0 ? 4 : 0,
                    opacity: n === 0 && !on ? 0.45 : 1,
                  }}
                >
                  {p.label}
                  <span style={{ marginLeft: 4, fontWeight: 500, opacity: 0.75 }}>{n}</span>
                </button>
              );
            })
        )}
      </div>
    </div>
  );
}
