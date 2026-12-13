import { ChevronDown, Dices, ExternalLink } from 'lucide-react';
import type { DraftLotteryEntry, OffseasonState } from '../types/game';
import { sourceBook } from '../engine/sourceAudit';
import { TeamLogo } from './TeamLogo';
import './lottery321.css';

const explanations = {
  floor: '플레이인 밖 하위 3팀',
  outside: '플레이인 밖 4~10번째',
  playin910: '플레이인 9·10위',
  playin78: '7·8위전 패자',
};
const percent = (row: DraftLotteryEntry) => ((row.firstWeight ?? 0) / 10).toFixed(2) + '%';
function Balls({ n }: { n: number }) {
  return (
    <span className="lt-balls" aria-label={'추첨 공 ' + n + '개'}>
      {[1, 2, 3].map((i) => (
        <i key={i} data-on={n >= i} />
      ))}
    </span>
  );
}
export function Lottery321({
  rows,
  year,
  mine,
  off,
  firstDay,
}: {
  rows: DraftLotteryEntry[];
  year: number;
  mine: string | null;
  off?: OffseasonState | null;
  firstDay: boolean;
}) {
  const result = !!off?.lottery;
  const count = rows.reduce((total, row) => total + row.weight, 0);
  const limit = rows.filter((row) => (row.earliest ?? 1) > 1 || row.demoted);
  const first = rows.find((row) => row.finish === 1);
  const shown = rows.slice().sort((a, b) => a.finish - b.finish);
  const current = (id: string, r: number) =>
    off?.pickSlots.find((v) => v.originalTeamId === id && v.round === r);
  const mineCount =
    off?.pickSlots.filter((v) => v.round === 1 && v.pickNumber <= 16 && v.ownerTeamId === mine).length ?? 0;
  return (
    <section id="lottery-321" className="panel lt-panel">
      <div className="lt-head">
        <div>
          <small>
            {year} 드래프트　·　{year >= 2030 ? '가상 연장 규칙' : 'NBA 개편 규정'}
          </small>
          <h3>
            <Dices size={19} />
            3-2-1 로터리　{result ? '추첨 결과' : '예상 확률'}
          </h3>
        </div>
        <div className="lt-metric">
          {result && first ? (
            <>
              <small>1순위 원픽</small>
              <strong>{first.id}</strong>
              <small>우리 팀 상위 16픽</small>
              <strong>{mineCount}장</strong>
            </>
          ) : (
            <>
              <small>추첨 대상</small>
              <strong>16팀</strong>
              <small>전체 공</small>
              <strong>{count}개</strong>
            </>
          )}
        </div>
      </div>
      <div className="lt-key">
        {(['outside', 'floor', 'playin910', 'playin78'] as const).map((group) => (
          <div key={group}>
            <Balls n={rows.find((v) => v.group === group)?.weight ?? 0} />
            <span>{explanations[group]}</span>
            <b>{group === 'floor' ? '12순위 보장' : rows.filter((v) => v.group === group).length + '팀'}</b>
          </div>
        ))}
      </div>
      <div className="lt-event">
        {!result ? (
          <p>
            {firstDay
              ? '정규시즌 개막 전 예시입니다. 모든 팀의 승률이 같아 첫 경기부터 추첨 대상과 확률이 달라질 수 있습니다.'
              : rows.some((r) => r.provisional)
                ? '예상 번호는 현재 승률이 낮은 순서입니다. 7·8위전은 8위가 패한 것으로 가정합니다.'
                : '7·8위전 결과를 반영했습니다. 8번 시드로 진출해도 7·8위전 패자는 추첨에 남습니다.'}
          </p>
        ) : (
          <p>
            1~16순위 원구단을 추첨했습니다. 2라운드 31~46순위는 역순입니다. 각 행에서 두 라운드의 수령 구단을
            확인하세요.
          </p>
        )}
        {!!limit.length && (
          <p>
            {limit.map((r) => (
              <b key={r.id}>
                {r.id} 원픽 · {r.demoted ? '맨 뒤 배정' : r.earliest + '순위부터'}
              </b>
            ))}
          </p>
        )}
      </div>
      <div className="lt-grid">
        {shown.map((v) => {
          const one = current(v.id, 1),
            two = current(v.id, 2);
          const gain = v.start - v.finish;
          const latest = !!result && v.rawFinish !== v.finish;
          return (
            <details
              key={v.id}
              data-balls={v.weight}
              data-provisional={v.provisional || undefined}
              data-own={v.id === mine || one?.ownerTeamId === mine}
            >
              <summary>
                <span className="lt-no">{result ? '#' + v.finish : '예상 ' + v.start}</span>
                <TeamLogo abbr={v.id} />
                <strong>{v.id}</strong>
                <Balls n={v.weight} />
                <span className="lt-rate">
                  {v.demoted ? '맨 뒤' : v.earliest === 1 ? percent(v) : v.earliest + '위부터'}
                </span>
                {result ? (
                  <strong className="lt-dest">
                    {one?.ownerTeamId === v.id ? '자체' : one ? '→ ' + one.ownerTeamId : '박탈'}
                  </strong>
                ) : (
                  <span className="lt-type">
                    {v.group === 'floor'
                      ? '12위 내'
                      : v.group === 'playin910'
                        ? '9·10위'
                        : v.group === 'playin78'
                          ? v.provisional
                            ? '예상 패자'
                            : '7·8 패자'
                          : '일반'}
                  </span>
                )}
                <ChevronDown size={14} />
              </summary>
              <div className="lt-detail">
                <p>
                  {explanations[v.group!]} · 추첨 공 {v.weight}개 · 1순위 확률 {percent(v)}
                </p>
                {v.demoted && (
                  <p>
                    2차 에이프런 재초과 벌칙으로 1라운드 맨 뒤에 배정됩니다. 상위 순번 추첨과 12순위 보장에서
                    제외합니다.
                  </p>
                )}
                {!v.demoted && v.earliest !== 1 && (
                  <p>
                    {v.earliest === 2 ? '직전 1순위 원픽' : '직전 2회 연속 5순위 이내 원픽'}이므로{' '}
                    {v.earliest}순위부터 추첨합니다.
                  </p>
                )}
                {result && (
                  <>
                    <p>
                      추첨 전 {v.start}번 ·{' '}
                      {gain === 0 ? '변동 없음' : Math.abs(gain) + '계단 ' + (gain > 0 ? '상승' : '하락')}
                      {latest && !v.demoted ? ' · 최초 추첨 ' + v.rawFinish + '번, 에이프런 조정 반영' : ''}
                    </p>
                    <p>
                      1라운드 #{v.finish}　{one?.ownerTeamId ?? '박탈'}　{one?.viaNote}
                    </p>
                    <p>
                      2라운드 #{v.second}　{two?.ownerTeamId}　{two?.viaNote}
                    </p>
                  </>
                )}
              </div>
            </details>
          );
        })}
      </div>
      <footer>
        <p>
          표의 %는 원픽의 1순위 확률입니다. 거래 뒤에도 원구단에 연속 1순위·3회 연속 상위 5순위 제한이
          적용됩니다. 맨 뒤 배정이 확정되지 않은 하위 3팀은 12순위 안에서 뽑힙니다.
        </p>
        <p>
          2027~2029년은 NBA 확정 규정입니다. 2030년 이후는 표결 전이므로 이 커리어에서는 같은 방식을
          연장합니다.
        </p>
        <div>
          {(['nba321', 'nbaOdds'] as const).map((id, i) => (
            <a key={id} target="_blank" rel="noreferrer" href={sourceBook.sources[id].url}>
              {i ? 'NBA 순번 해설' : 'NBA 개편 발표'} <ExternalLink size={11} />
            </a>
          ))}
        </div>
      </footer>
    </section>
  );
}
