import { clubText } from './clubFeedback';
import { ArrowRight, Radio } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { kinds, visible, followed } from '../engine/wireModel';
import './newsDesk.css';

export function NewsTicker() {
  const { wire, userTeamId, actOnNews, setActiveTab } = useGameStore();
  const top = wire.cards.filter((c) => visible(c, userTeamId)).slice(0, 15);
  const items = top.filter((c) => !wire.read.includes(c.id));
  const lead =
    items.find((c) => !!c.parent || c.scope || followed(wire, c) || c.teams.includes(userTeamId ?? '')) ??
    items[0] ??
    top[0];
  return (
    <div className="nw-ticker">
      <span>
        <Radio size={15} />
        속보
      </span>
      {lead ? (
        <button className="nw-top-story" onClick={() => actOnNews({ type: 'open', id: lead.id })}>
          <small>
            {lead.date.slice(5)}　{kinds[lead.kind]}
          </small>{' '}
          {clubText(lead.headline)}
        </button>
      ) : (
        <span>새로 접수한 보도가 없습니다.</span>
      )}
      <button id="nw-shortcut" onClick={() => setActiveTab('news')}>
        {wire.pending.length ? '취재 중 ' + wire.pending.length + '건' : '뉴스 전체'}
        <ArrowRight size={15} />
      </button>
    </div>
  );
}
