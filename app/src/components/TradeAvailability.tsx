import type { CBAConfig, Player } from '../types/game';
import { activeSalary } from '../engine/exchange';
import { leagueYear } from '../engine/financeBook';
import { tradeNote } from './tradeNote';
import { formatMillions } from '../utils/format';

export function TradeNote({ note }: { note: ReturnType<typeof tradeNote> }) {
  if (!note.text) return null;
  return (
    <small
      style={{
        color: note.blocked ? '#fda4af' : '#7dd3fc',
        fontSize: 11.5,
        display: 'block',
        lineHeight: 1.5,
        fontWeight: 500,
        wordBreak: 'keep-all',
      }}
    >
      {note.text}
    </small>
  );
}

export function TradePlayer({
  p,
  date,
  cba,
  selected,
  toggle,
}: {
  p: Player;
  date: string;
  cba: CBAConfig;
  selected: boolean;
  toggle: () => void;
}) {
  const note = tradeNote(p, date, cba);
  const locked = note.blocked && !selected;
  return (
    <label
      className={'draft-asset-row' + (selected ? ' selected' : '')}
      style={locked ? { cursor: 'not-allowed' } : undefined}
    >
      <input
        type="checkbox"
        aria-label={p.name + ' 송출'}
        checked={selected}
        disabled={locked}
        onChange={toggle}
      />
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong>{p.name}</strong>{' '}
        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
          {p.pos} · OVR {p.ovr}
        </span>
        <TradeNote note={note} />
      </span>
      <span className="font-mono" style={{ fontSize: 11, flexShrink: 0 }}>
        {!activeSalary(p, leagueYear(date)) && '다음 시즌 '}
        {formatMillions(p.salary)}
      </span>
    </label>
  );
}
