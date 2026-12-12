import { useState } from 'react';
import { Handshake, MessagesSquare, ArrowRight } from 'lucide-react';
import type { Team, MultiTeamTradeProposal as Offer } from '../types/game';
import { atTable, signature } from '../engine/negotiation';
import { gmStyle, relation } from '../engine/gmRelations';
import { TeamLogo } from './TeamLogo';
import './tradeConversation.css';

type Props = { user: Team; others: Team[]; date: string; load: (o: Offer) => void };
const signed = (n: number) => n > 0 ? '+' + n : String(n);

function Trust({ user, team }: { user: Team; team: Team }) {
  const { trust } = relation(user,team);
  return <span className={'gm-trust ' + (trust > 0 ? 'up' : trust < 0 ? 'down' : '')}>
    {trust > 0 ? '우호' : trust < 0 ? '경계' : '중립'} · 신뢰 {signed(trust)}</span>;
}

export function TradeConversation({ user, others, date, load, proposal, valid, sign, send }: Props & {
  proposal: Offer; valid: boolean; sign: () => void; send: () => void;
}) {
  const { talk, blocked, limit } = atTable(user,others,date);
  const same = talk && signature(talk.offer) === signature(proposal);
  const agreed = same && talk.status === 'agreed';
  const finalRound = talk && talk.round >= limit;
  const loaded = talk?.counter && signature(talk.counter.proposal) === signature(proposal);
  return <section className="gm-talk">
    <div className="gm-line"><MessagesSquare size={17} color="#74caff"/><strong>단장 협상실</strong>
      <span className="gm-round">{talk ? talk.round+'차 '+(talk.status === 'agreed' ? '합의' : '답변') : '협상 전'} · 최대 {limit}회</span>
      <small>{blocked ? blocked+' 재개 가능' : talk ? talk.expires+'까지 유효' : '모든 구단이 동의한 뒤 직접 확정하세요.'}</small>
    </div>
    {others.map(t => {
      const style = gmStyle(t);
      const last = relation(user,t).history[0];
      return <div key={t.id} className="gm-agent">
        <TeamLogo abbr={t.abbr}/>
        <div><div className="gm-line"><b>{t.abbr} · {t.gm.name}</b>
          <span>{style.label} · {style.tone}</span><Trust user={user} team={t}/></div>
          <p>{blocked ? '협상이 중단되었습니다. 재개일에 다시 연락하세요.' : talk?.replies[t.id] ?? style.priority}</p>
          {last && <small>최근 기억　{last.date}　{last.text}</small>}
        </div>
      </div>;
    })}
    {!blocked && talk?.counter && <div className="gm-counter gm-line"><b>역제안</b>{talk.counter.request}
      {loaded ? <strong>선택에 반영됨</strong> :
        <button className="btn btn-sm" id="gm-counter" onClick={() => load(talk.counter!.proposal)}>역제안 불러오기</button>}
    </div>}
    <div className="gm-line gm-actions">
      {talk && !same && <button className="btn btn-sm" onClick={() => load(talk.offer)}>직전 제안 복원</button>}
      <small>{agreed ? '확정하면 선수와 지명권이 바로 이동합니다.' :
        finalRound ? '최종 합의안을 복원해 확정하거나 만료 후 새 협상을 시작하세요.' :
        same ? '같은 조건을 다시 보내면 신뢰가 하락할 수 있습니다.' :
        loaded ? '아래에서 자산을 확인한 후 다시 제안하세요.' : '협상 기록과 구단 신뢰가 다음 거래에 반영됩니다.'}</small>
      {agreed ? <button className="btn btn-primary" id="gm-sign" disabled={!valid || !!blocked} onClick={sign}>
        <Handshake size={15}/>거래 확정</button> :
        <button id="btn-propose-trade" className="btn btn-primary" disabled={!valid || !!blocked || finalRound} onClick={send}>
          {same ? '같은 조건 재제안' : talk ? '수정안 제안' : '트레이드 제안'}<ArrowRight size={15}/></button>}
    </div>
  </section>;
}

export function RelationsPanel({user,others,date,load,open}: Props & { open: (id:string) => void }) {
  const sorted = [...others].sort((a,b) => (relation(user,b).history[0]?.date ?? '').localeCompare(relation(user,a).history[0]?.date ?? ''));
  const [selected,select] = useState(sorted[0].id);
  const t = sorted.find(team => team.id === selected) ?? sorted[0];
  const rel = relation(user,t);
  const style = gmStyle(t);
  const sessions = Object.values(user.tradeTalks ?? {}).filter(v => v.status !== 'closed' && v.expires >= date && v.offer.teamIds.includes(t.id));
  return <section className="panel gm-hub">
    <div className="gm-line"><Handshake color="#fbbf24" size={20}/><strong>구단 관계</strong>
      <small>{user.abbr} 기준 · {others.length}개 구단 · 최근 교섭순</small></div>
    <div className="gm-split">
      <div className="gm-list">
        {sorted.map(team => <button key={team.id} aria-pressed={team.id === t.id} onClick={() => select(team.id)}>
          <TeamLogo abbr={team.abbr}/><b>{team.abbr}</b><Trust user={user} team={team}/></button>)}
      </div>
      <div className="gm-file">
        <div className="gm-line"><TeamLogo abbr={t.abbr}/><div><strong>{t.name}</strong><p>{t.gm.name} 단장</p></div>
          <button className="btn btn-primary" onClick={() => open(t.id)}>협상실 열기 <ArrowRight size={14}/></button></div>
        <div className="gm-data"><div>협상 성향<b>{style.label}</b></div><div>인내심<b>{style.tone} · {style.patience}회</b></div>
          <div>거래 성사<b>{rel.deals}건</b></div><div>구단 관계<b><Trust user={user} team={t}/></b></div></div>
        <p>{style.priority} {rel.resumeOn && rel.resumeOn > date && rel.resumeOn+'부터 다시 협상할 수 있습니다.'}</p>
        {sessions.map(({offer,round,expires}) => <button key={signature(offer)} className="btn btn-sm" onClick={() => load(offer)}>
          {offer.teamIds.join(' · ')}　{round}차 협상 이어가기　{expires}까지</button>)}
        <h3>협상 기억　<small>최근 10건</small></h3>
        {!rel.history.length && <p>아직 교섭 기록이 없습니다. 거래가 성사되면 신뢰가 오르고, 거절된 조건을 반복하면 신뢰가 내려갑니다.</p>}
        {rel.history.map((h,i) => <div className="gm-history" key={i}>
          <time>{h.date}</time><span>{h.text}</span>
          <b className={h.delta > 0 ? 'up' : h.delta < 0 ? 'down' : ''}>{h.delta ? '신뢰 '+signed(h.delta) : '—'}</b>
        </div>)}
      </div>
    </div>
  </section>;
}
