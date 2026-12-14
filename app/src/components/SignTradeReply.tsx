import type { Card } from '../engine/wireModel';
import type { SignAndTradeProposal } from '../types/game';
import { formatMoney } from '../utils/format';

type Terms = NonNullable<Card['counter']>;

export function SignTradeReply({
  card,
  proposal,
  validAmount,
  reasons,
  apply,
}: {
  card: Card;
  proposal: SignAndTradeProposal;
  validAmount: boolean;
  reasons?: string[];
  apply: (terms: Terms) => void;
}) {
  const terms = card.counter;
  const applied =
    terms &&
    validAmount &&
    proposal.years === terms.years &&
    proposal.option === terms.option &&
    proposal.firstYearSalary === terms.firstYearSalary;
  return (
    <section id="snt-reply" aria-label="사인앤트레이드 회신" aria-live="polite">
      <strong>
        {card.source} · {card.date} 회신
      </strong>
      <span className="snt-old">{card.basis}</span>
      <p>{card.body}</p>
      {terms && (
        <>
          <div className="fa-counter-terms">
            <span>{terms.years}년</span>
            <b>{formatMoney(terms.firstYearSalary)}</b>
            <span>
              {terms.option === 'PO' ? '선수 옵션' : terms.option === 'TO' ? '팀 옵션' : '옵션 없음'}
            </span>
          </div>
          {reasons?.length ? (
            <div className="snt-conflict">
              지금 선택한 보상으로는 요청 조건을 반영할 수 없습니다. {reasons[0]}
            </div>
          ) : (
            <span>
              {applied
                ? '요청한 조건이 제안서에 들어갔습니다. 다시 제출해야 선수와 원소속팀이 검토합니다.'
                : '연봉과 계약 기간, 옵션만 옮깁니다. 보상 선수와 지명권은 그대로 둡니다.'}
            </span>
          )}
          <button
            id="snt-apply-reply"
            type="button"
            className="btn btn-sm"
            disabled={!!reasons?.length || !!applied}
            onClick={() => apply(terms)}
          >
            {applied ? '조건 반영 완료' : '역제안 조건 반영'}
          </button>
        </>
      )}
    </section>
  );
}
