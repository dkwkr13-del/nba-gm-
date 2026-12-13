import type { SignAndTradeValidation } from '../engine/freeAgencyEngine';
import { formatMillions } from '../utils/format';

interface Props {
  validation: SignAndTradeValidation;
  origin: string;
  club: string;
  firstApron: number;
}

// 원소속 구단의 답변과 선수의 결정은 실제 제안 처리에서만 받는다.
export function SignTradePreview({ validation: v, origin, club, firstApron }: Props) {
  const room = firstApron - (v.receivingPostApron ?? v.receivingPostPayroll);
  return (
    <section className="snt-preview" aria-label="양 구단 계약 검산">
      <div className="snt-title">
        <strong>거래 후 예상</strong>
        <span className={v.valid ? 'badge badge-green' : 'badge badge-amber'}>
          {v.valid ? 'CBA 검산 통과' : '조건 확인'}
        </span>
      </div>
      <dl>
        <dt>{club} 매칭 한도</dt>
        <dd>{formatMillions(v.receivingMaxIn ?? 0)}</dd>
        <dt>
          {club} 1차선 {room < 0 ? '초과' : '여유'}
        </dt>
        <dd className={room < 0 ? 'snt-over' : ''}>{formatMillions(Math.abs(room))}</dd>
        <dt>{origin} 첫해 계약 상한</dt>
        <dd>{formatMillions(v.originCeiling ?? 0)}</dd>
        <dt>
          {origin} 송출 인정액{v.bycApplied && ' · BYC'}
        </dt>
        <dd>{formatMillions(v.originOutgoingCredit)}</dd>
        <dt>{origin} 보상 매칭 한도</dt>
        <dd>{formatMillions(v.originMaxIn ?? 0)}</dd>
        {v.valid && v.originHardCap && (
          <>
            <dt>{origin} 매칭 시 하드캡</dt>
            <dd>{v.originHardCap === '1st' ? '1차' : '2차'} 에이프런</dd>
          </>
        )}
        {v.valid && !!v.originTpe && (
          <>
            <dt>{origin} 새 TPE</dt>
            <dd>{formatMillions(v.originTpe)}</dd>
          </>
        )}
      </dl>
      {v.bycApplied && (
        <p>BYC로 원소속팀의 송출 인정액은 직전 연봉과 새 첫해 연봉의 절반 중 큰 금액입니다.</p>
      )}
      {v.reasons.length > 0 && (
        <ul>
          {v.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      <p>
        제안하면 선수와 원소속팀이 검토합니다. 모두 동의하면 즉시 이적하고 {club}에 1차 에이프런 하드캡이
        적용됩니다.
      </p>
    </section>
  );
}
