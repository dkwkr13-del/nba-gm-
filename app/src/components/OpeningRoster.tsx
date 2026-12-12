import { useState, useEffect, useRef } from 'react';
import type { Team, CBAConfig } from '../types/game';
import { releaseQuote, payroll } from '../engine/financeBook';
import { openingChoices } from '../engine/openingRoster';
import { formatMoney, formatMillions } from '../utils/format';
import { Check, X, ClipboardList } from 'lucide-react';
import './openingRoster.css';

type Props = { team: Team; cba: CBAConfig; apply: (id: string) => void; cancel: () => void };

export function OpeningRoster({ team, cba, apply, cancel }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const { count, excess, players } = openingChoices(team)!;
  const [id, pick] = useState(players[0].id);
  const choice = players.find((p) => p.id === id)!;
  const estimate = releaseQuote(choice, 2026, false, 0, '2026-10-01');
  const delta = excess ? (estimate.amounts[0] ?? 0) - choice.salary : cba.vetMinCapHit;
  const action = excess ? '방출' : '정규 계약 전환';
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog id="opener" ref={modal} aria-labelledby="opener-title" onCancel={cancel}>
      <div className="oc-head">
        <b>
          <ClipboardList size={17} /> {team.abbr} · 2026년 10월 1일
        </b>
        <button type="button" onClick={cancel} aria-label="구단 선택으로 돌아가기">
          <X size={19} />
        </button>
      </div>
      <h2 id="opener-title">개막 명단 정리</h2>
      <p>
        현재 정규 계약 {count}명입니다.{' '}
        {excess
          ? '정원 15명에 맞춰 한 명을 방출하세요. 남은 보장액은 각 연도의 데드캡으로 남습니다.'
          : '최소 14명을 채우려면 투웨이 선수 한 명을 선택하세요. 올 시즌 종료까지 정규 계약을 맺습니다.'}
      </p>
      <div className="oc-list" role="group" aria-label={action + ' 후보'}>
        {players.map((p, i) => (
          <button
            type="button"
            key={p.id}
            className="oc-asset"
            aria-pressed={id === p.id}
            onClick={() => pick(p.id)}
          >
            <span>{p.id === id ? <Check size={16} /> : null}</span>
            <span>
              <strong>{p.name}</strong>
              <small>
                {p.pos} · {p.age}세 · OVR {p.ovr}
                {i === 0 ? ' · 추천' : ''}
              </small>
            </span>
            <span>
              {formatMillions(p.salary)}
              <small>{excess ? p.contract : '투웨이'}</small>
            </span>
          </button>
        ))}
      </div>
      <section>
        <b>
          {choice.name} · {action}
        </b>
        <p>
          {excess
            ? '남은 보장액 ' +
              formatMoney(estimate.total) +
              ' · 올해 데드캡 ' +
              formatMoney(estimate.amounts[0] ?? 0)
            : '1년 전액 보장 ' + formatMoney(cba.vetMinCapHit)}
        </p>
        <p>
          팀 급여 {formatMillions(payroll(team))} → {formatMillions(payroll(team) + delta)}
        </p>
      </section>
      <footer>
        <button className="btn" type="button" onClick={cancel}>
          돌아가기
        </button>
        <button className="btn btn-primary" id="oc-apply" type="button" onClick={() => apply(id)}>
          {action} 후 시작
        </button>
      </footer>
    </dialog>
  );
}
