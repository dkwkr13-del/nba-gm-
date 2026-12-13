import { useMemo, useState } from 'react';
import { ChartNoAxesColumn, ArrowUpRight } from 'lucide-react';
import { careerBenchmarks, nbaBenchmarks, type DraftSample } from '../engine/draftHistory';
import { useGameStore } from '../store/gameStore';
import type { DraftArchive } from '../types/game';
import './draftHistory.css';

const measures = {
  played: ['출전', '정규시즌에 1경기 이상 뛴 선수'],
  regular: ['30경기 · 15분', '정규시즌 30경기 이상 뛰고 경기당 평균 15분 이상 소화한 선수'],
  minutes10: ['출전 시간', '미출전자까지 포함한 지명자 한 명당 정규시즌 총 출전 시간'],
};
type Metric = keyof typeof measures;
const actual = nbaBenchmarks();
const numeric = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function SourceLinks({ draft = false }: { draft?: boolean }) {
  return (
    <div className="dh-links">
      <b>{draft ? '지명 명단' : '시즌 종료 연도'}</b>
      {Array.from({ length: draft ? 10 : 19 }, (_, i) => {
        const year = (draft ? 2007 : 2008) + i;
        const href =
          'https://basketball.realgm.com/nba/' +
          (draft
            ? 'draft/past-drafts/' + year
            : 'stats/' + year + '/Totals/All/points/All/desc/1/Regular_Season');
        return (
          <a
            key={year}
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={`RealGM ${year}년 ${draft ? '지명 명단' : '정규시즌 합계'} 새 창`}
          >
            {year}
            <ArrowUpRight size={11} aria-hidden />
          </a>
        );
      })}
    </div>
  );
}

export function DraftHistory({ archive }: { archive: DraftArchive }) {
  const seasons = useGameStore((s) => s.seasonHistory);
  const stats = useGameStore((s) => s.careerStats);
  const own = useMemo(() => careerBenchmarks(archive, seasons, stats), [archive, seasons, stats]);
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      own[0].series.findLastIndex((v) => v !== null)
    )
  );
  const [group, setGroup] = useState(0);
  const [metric, setMetric] = useState<Metric>('played');
  const real = actual[group].series;
  const game = own[group].series;
  const time = metric === 'minutes10';
  const year = archive.year + at;
  const empty = (i: number) =>
    seasons.some((s) => s.seasonStartYear === archive.year + i) ? '기록 부족' : '결산 전';
  const value = (v: DraftSample) => (v[metric] / v.n) * (time ? 0.1 : 100);
  const label = (v: DraftSample) => numeric.format(value(v)) + (time ? '분' : '%');
  const fraction = (v: DraftSample) => (time ? '지명 ' + v.n + '명' : v[metric] + ' / ' + v.n + '명');
  const max = time
    ? Math.max(
        500,
        Math.ceil(Math.max(...real.concat(game.filter((v) => v !== null)).map(value)) / 500) * 500
      )
    : 100;
  const selected = game[at];
  const gap = selected ? value(selected) - value(real[at]) : null;
  const focusAt = (idx: number) => {
    if (idx < 0 || idx >= real.length) return;
    setAt(idx);
    document.getElementById('dh-year-' + (idx + 1))?.focus({ preventScroll: true });
  };
  return (
    <section id="draft-history" aria-label="실제 드래프트와 비교">
      <div className="dh-line">
        <div>
          <div className="dh-kicker">
            <ChartNoAxesColumn size={15} aria-hidden /> {archive.year}년 지명자 · 리그 전체
          </div>
          <h3>지명 후 10시즌</h3>
        </div>
        <div className="dh-pickers">
          <select
            id="dh-band"
            aria-label="비교할 지명 순위"
            value={group}
            onChange={(e) => setGroup(+e.target.value)}
          >
            {actual.map(({ low, high }, i) => (
              <option key={i} value={i}>
                {i ? low + '–' + high + '순위' : '전체 순위'}
              </option>
            ))}
          </select>
          <div role="group" className="dh-options" aria-label="비교 기준">
            {(Object.keys(measures) as Metric[]).map((k) => (
              <button key={k} id={'dh-' + k} aria-pressed={k === metric} onClick={() => setMetric(k)}>
                {measures[k][0]}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="dh-desc">
        {measures[metric][1]}
        {time ? '' : ' 비율'} · 아래에서 연차를 선택하세요.
      </p>
      <div className="dh-body">
        <div className="dh-chart" role="group" aria-label="지명 후 시즌별 출전 비교">
          <div className="dh-axis" aria-hidden="true">
            <span>
              {max.toLocaleString('ko-KR')}
              {time ? '분' : '%'}
            </span>
            <span>{(max / 2).toLocaleString('ko-KR')}</span>
            <span>0</span>
          </div>
          {real.map((r, i) => {
            const v = game[i];
            return (
              <button
                key={i}
                id={'dh-year-' + (i + 1)}
                aria-pressed={i === at}
                onClick={() => setAt(i)}
                aria-label={`${i + 1}년 차, 내 리그 ${v ? label(v) : empty(i)}, 실제 ${label(r)}`}
                onKeyDown={(e) => {
                  const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: real.length - 1 }[e.key];
                  if (next !== undefined) {
                    e.preventDefault();
                    focusAt(next);
                  }
                }}
              >
                <span className="dh-bars" aria-hidden>
                  <span
                    className="dh-mine"
                    style={{ height: (v ? (value(v) / max) * 100 : 0) + '%' }}
                    data-missing={!v}
                  />
                  <span className="dh-nba" style={{ height: (value(r) / max) * 100 + '%' }} />
                </span>
                <b>{i + 1}</b>
              </button>
            );
          })}
        </div>
        <div className="dh-summary" aria-live="polite" aria-atomic="true">
          <div className="dh-tick">
            <b>{at + 1}년 차</b>{' '}
            <span>
              {year}–{String(year + 1).slice(-2)} 시즌
            </span>
          </div>
          <div className="dh-pair" id="dh-league">
            <span>
              <i className="dh-mine" />내 리그
            </span>
            <strong>{selected ? label(selected) : empty(at)}</strong>
            <small>{selected ? fraction(selected) : '—'}</small>
          </div>
          <div className="dh-pair" id="dh-real">
            <span>
              <i className="dh-nba" />
              NBA 10개 기수
            </span>
            <strong>{label(real[at])}</strong>
            <small>{fraction(real[at])}</small>
          </div>
          <div className="dh-diff">
            {gap === null ? (
              empty(at) === '결산 전' ? (
                '시즌 결산 뒤 내 기록이 표시됩니다.'
              ) : (
                '완전한 연간 기록이 없습니다.'
              )
            ) : (
              <>
                실제 대비{' '}
                <b>
                  {gap >= 0.05 ? '+' : ''}
                  {numeric.format(Math.abs(gap) < 0.05 ? 0 : gap)}
                  {time ? '분' : '%p'}
                </b>
              </>
            )}
          </div>
        </div>
      </div>
      <details>
        <summary>집계 기준과 출처 · 2007–2016년 NBA 지명자 600명</summary>
        <p>
          지명된 해의 가을을 1년 차로 봅니다. 해외 잔류와 미출전은 해당 시즌에 0으로 집계하고 박탈된 순번은
          뺍니다. 시즌마다 다시 집계하므로 NBA로 돌아온 선수도 포함됩니다.
        </p>
        <p>
          실제 기록은 RealGM의 정규시즌 합계입니다. 단축 시즌도 같은 기준으로 집계했습니다. 현재 계약 여부와는
          다를 수 있습니다. 내 리그 한 기수와 실제 열 기수의 차이를 해석할 때 표본 수와 시대 차이를
          고려하세요.
        </p>
        <SourceLinks draft />
        <SourceLinks />
      </details>
    </section>
  );
}
