import { useState } from 'react';
import { ArrowUpRight, BookOpenCheck, FileCheck2, Landmark, Layers, Search, Wallet } from 'lucide-react';
import PickExample from './PickExample';
import type { ExampleIndex } from '../engine/pickExamples';
import allocations from '../../audit/allocations.json';
import league from '../data/leagueData.json';
import { contractLabels, openingContracts, openingPicks, sourceBook } from '../engine/sourceAudit';
import { priorCharges } from '../engine/openingReview';
import { incomingValue, outgoingValue, openingTradeWindow } from '../engine/tradeRules';
import { openingPlayer } from '../engine/contractRecord';
import { maximumPreview } from '../engine/capPreview';
import { capYear, salaryLines } from '../engine/financeBook';
import { compareContract, comparePick, unresolved } from '../engine/referenceDesk';
import { useGameStore } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import './sourceDesk.css';

const tabs = [
  ['contracts', '선수 계약', FileCheck2],
  ['charges', '데드캡', Wallet],
  ['picks', '지명권', Layers],
  ['cap', 'CBA 기준액', Landmark],
] as const;
type Section = (typeof tabs)[number][0];
type Contract = (typeof openingContracts)[number];
const owners: Record<string, string[]> = allocations.owners;
const examples: ExampleIndex = allocations.examples;
const { groups, gaps } = allocations.review as {
  groups: Record<string, { title: string; n: number }>;
  gaps: Record<string, { kind: string; game: string[]; listed: string[] }>;
};
const checks = allocations.checks;
const allPicks = openingPicks.map((row) => {
  const reported = row.ref.status === 'lost' ? [] : [...row.ref.clubs].sort();
  const settled = Object.keys(examples[row.id]).sort();
  const restricted = (owners[row.id] ?? []).join() !== settled.join();
  const difference = settled.join() !== reported.join();
  const later = (row.ref.latest ?? '') > '2026-12-05';
  return { ...row, settled, difference, later, restricted, gap: gaps[row.id] };
});
type Pick = (typeof allPicks)[number];
const clubs = [...league.teams].sort((a, b) => a.id.localeCompare(b.id));
const season = (n: number) => n + '–' + String(n + 1).slice(-2);
const usd = (n?: number) => (n == null ? '—' : formatMoney(n));
const joined = (ids: string[]) => ids.join(' · ') || '없음';
const compareDate = sourceBook.sources.nbaCap.date;
const counts = {
  players: openingContracts.length,
  listed: openingContracts.filter((v) => v.ref.listed).length,
  changes: openingContracts.filter((v) => v.ref.action === 'correction').length,
  scheduled: openingContracts.filter((v) => v.ref.action !== 'excluded' && openingPlayer(v.p).salarySchedule)
    .length,
  diff: allPicks.filter((v) => v.difference).length,
  lost: allPicks.filter((v) => v.ref.status === 'lost').length,
};
const names: Record<string, string> = {
  hrMin: '경력별 최저 연봉',
  hrDraft: '2라운드 계약 추적',
  hrProj: '맥스 연봉 전망',
  hrPrevExt: '2025–26 연장 계약 집계',
  hrPrev24: '2024–25 연장 계약 집계',
  hrBooker: '부커 연장 세부 조건',
  hrGordon: '고든 연장 세부 조건',
  hrWashington: '워싱턴 연장 보도',
  hrBrooks: '브룩스 연장 보도',
  hrShai: '길저스알렉산더 슈퍼 맥스',
  hrExtensions: '계약 연장 추적',
  realgm: 'RealGM 구단별 상세표',
  nbaCap: 'NBA 샐러리캡 발표',
  nbaLac: 'NBA 징계 발표',
  nbpa: 'NBPA 단체협약',
  cba2023: 'NBA 단체협약 · PDF',
  hoopsMax: 'Hoops Rumors 연장 상한',
  recap2027: '신인 옵션 결정 기록',
  tax23: '2022–23 사치세',
  tax24: '2023–24 사치세',
  tax25: '2024–25 사치세',
  tax26: '2025–26 사치세',
  tax27: '2026–27 누진세율',
  capHistory: 'SalarySwish 연도별 기준액',
  keyonte: '키욘테 조지 연장 계약',
  official: 'NBA 시즌 거래',
  transactions: 'NBA 오프시즌 거래',
  sixersTrade: 'PHI 발표',
  wizardsTrade: 'WAS 발표',
  bosGeorge: 'BOS 발표',
  phiCeltics: 'PHI 발표',
  chaTrade: 'CHA 발표',
  phxTrade: 'PHX 발표',
  chaWolves: 'CHA 발표',
  minTrade: 'MIN 발표',
  grizzliesTrade: 'MEM 발표',
  pelicansTrade: 'NOP 발표',
  okcClifford: 'OKC 발표',
  sacTrade: 'SAC 발표',
};
function Sources({ ids }: { ids: (string | undefined)[] }) {
  return (
    <footer className="au-refs">
      <small>원문 확인</small>
      {[...new Set(ids)].map((id) => {
        if (!id) return null;
        const s = sourceBook.sources[id];
        if (!s) return null;
        const title =
          names[id] ??
          (id.startsWith('salary-espn-')
            ? 'ESPN 급여 순위 · ' + id.slice('salary-espn-'.length) + '쪽'
            : id.startsWith('story-')
              ? '개별 보도 · ' + id.slice(6).replaceAll('-', ' ')
              : id.startsWith('off-')
                ? '구단별 계약 · ' + id.slice(4)
                : id.startsWith('espn-')
                  ? 'ESPN · ' + id.slice(5)
                  : id.startsWith('scale')
                    ? id.slice(5) + '년 신인 급여표'
                    : id.startsWith('draft')
                      ? id.slice(5) + ' 드래프트'
                      : id.startsWith('p-')
                        ? '개인 기록 · ' + id.slice(2).replaceAll('-', ' ')
                        : 'SalarySwish · ' + id);
        return (
          <a
            key={id}
            href={s.url}
            target="_blank"
            rel="noreferrer"
            title={'확인일 ' + s.date + ' · SHA-256 ' + s.sha256}
          >
            {title} {s.published ?? s.transaction}
            <ArrowUpRight size={13} aria-hidden />
          </a>
        );
      })}
    </footer>
  );
}
function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="au-facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
const optionName = (v?: 'team' | 'player') => (v === 'team' ? '팀 옵션' : v === 'player' ? '선수 옵션' : '');
const dealNames = {
  minimum: '경력별 최저 연봉',
  second: '2라운드 계약',
  extension: '연장 구간',
  salary: '계약 조건',
  projection: '맥스 연봉 전망',
};
function MaxProjection({ audit }: { audit: ReturnType<typeof compareContract> }) {
  const [growth, change] = useState(7);
  const result = maximumPreview(audit, growth);
  const d = audit.deal;
  if (!result || !d) return null;
  return (
    <section id="au-projection">
      <div className="fn-line">
        <h4>
          미래 캡에 따른 연장 연봉　<small>가정 계산</small>
        </h4>
        <button onClick={() => change(7)} disabled={growth === 7}>
          7%로 복원
        </button>
      </div>
      <label htmlFor="au-slider">
        연간 샐러리캡 상승률 <b>{growth}%</b>
      </label>
      <input
        type="range"
        id="au-slider"
        min="0"
        max="10"
        step="1"
        value={growth}
        onChange={(e) => change(Number(e.target.value))}
      />
      <div className="au-marks">
        <span>동결</span>
        <span>5%</span>
        <span>10%</span>
      </div>
      <div className="au-max-lines" aria-live="polite">
        <div>
          <span>{season(d.start)} 캡</span>
          <b>{usd(result.cap)}</b>
        </div>
        <div className={result.basis === 'cap' ? 'applied' : ''}>
          <span>캡의 {d.rate}%</span>
          <b>{usd(result.byCap)}</b>
        </div>
        <div className={result.basis === 'prior' ? 'applied' : ''}>
          <span>전년 연봉의 105%</span>
          <b>{usd(result.byPrior)}</b>
        </div>
      </div>
      <div className="au-max-schedule">
        {result.terms.map((amount, i) => (
          <div key={i}>
            <small>
              {season(d.start + i)}
              {d.option === 'PO' && i === d.years - 1 ? ' · PO' : ''}
            </small>
            <b>{usd(amount)}</b>
            <div>
              <i style={{ width: (amount / result.terms.at(-1)!) * 100 + '%' }} />
            </div>
          </div>
        ))}
      </div>
      <div className="fn-line">
        <span>연장 {d.years}년 합계</span>
        <strong id="au-projected-total">{usd(result.total)}</strong>
      </div>
      <small>
        두 기준 중 더 큰 금액으로 시작해 매년 첫해 급여의 8%씩 인상합니다. 저장된 계약과 리그의 7% 성장 가정은
        바뀌지 않습니다.
      </small>
    </section>
  );
}
function DealFacts({ audit }: { audit: ReturnType<typeof compareContract> }) {
  const d = audit.deal;
  const fees = audit.rows.some((r) => r.unlikely || r.kickerPaid || r.incentive);
  if (!d && !fees) return null;
  const details: [string, string][] = [];
  const band = d?.kind === 'minimum';
  if (d) {
    details.push(
      [band ? '선수 최저액' : d.rate ? '보도 전망' : '보도 총액', usd(d.total)],
      [band ? '구단 캡 부담' : '게임 반영 합계', usd(d.applied)]
    );
    if (d.option) details.push(['마지막 해', { MO: '양측 옵션', TO: '팀 옵션', PO: '선수 옵션' }[d.option]]);
    if (band) details.push(['리그 보전', usd(d.total - d.applied)]);
    if (d.extra) details.push(['별도 인센티브', usd(d.extra)]);
    if (d.kicker) details.push(['트레이드 보너스 보도', d.kicker + '%']);
    if (d.rate) details.push(['시작 비율', d.rate + '%']);
    if (d.method) details.push(['계약 예외', d.method === '2R-Exc' ? '2라운드 예외' : d.method]);
    if (d.signed) details.push(['서명일', d.signed]);
  }
  for (const r of audit.rows) {
    if (r.kickerPaid) details.push([season(r.year) + ' 이적 보너스 기록', usd(r.kickerPaid)]);
    if (r.incentive) details.push([season(r.year) + ' 캡 포함 성과', usd(r.incentive)]);
    if (r.unlikely) details.push([season(r.year) + ' 별도 성과', usd(r.unlikely)]);
    if (r.unlikely && r.apron) details.push([season(r.year) + ' 에이프런', usd(r.apron)]);
    if (
      d &&
      r.year >= d.start &&
      r.gameGuarantee != null &&
      r.gameGuarantee < (r.amount ?? 0) &&
      r.option !== 'TO'
    )
      details.push([season(r.year) + ' 시작 보장', usd(r.gameGuarantee)]);
  }
  return (
    <section id="au-deal">
      <h4>
        {d ? dealNames[d.kind] : '개인 계약표'}{' '}
        {d && (
          <small>
            {season(d.start)}부터 {d.years}년
          </small>
        )}
      </h4>
      <Facts rows={details} />
      {fees && (
        <small>
          일반 캡에 포함된 성과 보너스와 이적 보너스를 중복 계산하지 않습니다. 별도 성과 보너스는 에이프런에만
          더합니다.
        </small>
      )}
      {d?.kicker && <small>트레이드 보너스는 참고 조건이며 거래 시 자동 가산하지 않습니다.</small>}
      {d?.signed && d.signed > '2026-10-01' && (
        <small>12월 5일 명단에 포함된 연장 계약입니다. 게임 시작일보다 늦게 서명했습니다.</small>
      )}
    </section>
  );
}

const roomText = (amount: number) => usd(Math.abs(amount)) + (amount < 0 ? ' 초과' : ' 여유');
const precisionLabels = {
  espn: 'ESPN 명단·SalarySwish 대조',
  scale: '신인 급여표·SalarySwish 대조',
  ranking: 'ESPN 급여 순위·SalarySwish 대조',
  minimum: 'ESPN 급여 순위·경력별 최저 연봉 대조',
};

function Ranking({ audit }: { audit: ReturnType<typeof compareContract> }) {
  const r = audit.ranking;
  if (!r) return null;
  const m = r.impact;
  return (
    <section id="au-ranking" className="au-check">
      <h4>
        ESPN 급여 순위 <small>2026–27 · {r.verdict}</small>
      </h4>
      {r.rows.map((v) => (
        <div className="au-line" key={v.rank}>
          <span>
            {v.page}쪽 · {v.rank}위　{v.team}
          </span>
          <strong>{usd(v.amount)}</strong>
        </div>
      ))}
      {r.status === 'ambiguous' && (
        <small>같은 선수 ID와 구단에 다른 금액이 있어 순위표로 급여를 정하지 않았습니다.</small>
      )}
      {m && (
        <div id="au-impact">
          <h4>
            {audit.team} 개막 급여 변화 <small>정규 계약 {m.adjusted}명 조정 · 데드캡 포함</small>
          </h4>
          <Facts
            rows={[
              ['대조 전 팀 급여', usd(m.previous)],
              ['대조 후 팀 급여', usd(m.gross)],
              ['이전 캡 차이', roomText(m.previousSpace)],
              ['새 캡 차이', roomText(m.space)],
            ]}
          />
          <small>2026년 캡 {usd(league.cba.salaryCap)} 기준입니다. 기존 저장의 급여는 유지합니다.</small>
          {m.before.map(
            (value, i) =>
              value !== audit.rows[i]?.amount && (
                <div className="au-line" key={i}>
                  <span>{season(2026 + i)} 선수 급여</span>
                  <span>
                    {usd(value)} → <b>{usd(audit.rows[i]?.amount ?? undefined)}</b>
                  </span>
                </div>
              )
          )}
        </div>
      )}
    </section>
  );
}

function ContractChecks({ audit }: { audit: ReturnType<typeof compareContract> }) {
  const { espn, maximum, selection, precision, draftChange, scale } = audit;
  return (
    <>
      {maximum && (
        <section id="au-limit" className="au-check">
          <h4>
            2026–27 연장 첫해 상한 <small>CBA 제2조 제7절 (c)</small>
          </h4>
          <Facts
            rows={[
              ['직전 연봉', usd(maximum.prior)],
              ['직전 연봉의 105%', usd(maximum.byPrior)],
              ['확정 캡의 ' + maximum.rate + '%', usd(maximum.byCap)],
              ['적용 상한', usd(Math.max(maximum.byCap, maximum.byPrior))],
            ]}
          />
        </section>
      )}
      {espn && (
        <div id="au-espn" className="au-check au-line">
          <span>
            <b>ESPN 명단 · {espn.team}</b>　{espn.name}
          </span>
          {espn.amount !== null && <strong>{usd(espn.amount)}</strong>}
          <span>{espn.verdict}</span>
        </div>
      )}
      {selection && (
        <div id="au-selection">
          {draftChange ? (
            <span>
              지명 이력　{draftChange.before} → <b>{draftChange.after}</b>
            </span>
          ) : (
            <span>
              {selection.year}년 {selection.pick <= 30 ? '1' : '2'}라운드 {selection.pick}순위
            </span>
          )}
          {scale && (
            <small>
              　{scale.match ? '신인 급여표와 공개 캡 일치' : '신인 급여표와 공개 캡 차이 · 기존액 유지'}
            </small>
          )}
        </div>
      )}
      {precision && (
        <section id="au-precision">
          <h4>
            연도별 금액 조정 <small>{precisionLabels[precision[0].source]}</small>
          </h4>
          {precision.map((change) => (
            <div className="au-line" key={change.year}>
              <b>{season(change.year)}</b>
              <span>
                {usd(change.before)} →{' '}
                {usd(audit.rows.find((r) => r.year === change.year)?.amount ?? undefined)}
              </span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
function ContractView({ v }: { v: Contract }) {
  const { p, t, ref } = v;
  const audit = compareContract(v);
  const { teams, seasonStartYear, offseason, currentDate } = useGameStore();
  const now = capYear(seasonStartYear, offseason);
  const active = teams.find((a) => a.players.some((b) => b.id === p.id));
  const live = active?.players.find((b) => b.id === p.id);
  const start = openingPlayer(p);
  const window = openingTradeWindow(start);
  const excluded = ref.action === 'excluded';
  const rows = excluded ? [] : salaryLines(start, 2026);
  const current = live ? salaryLines(live, now, currentDate) : [];
  const first = ref.rows[0];
  const years = [...new Set([...ref.rows, ...rows, ...current].map((r) => r.year))].sort((a, b) => a - b);
  const decisions = ref.rows.filter((r) => r.option && r.decision && r.year > 2026);
  return (
    <div className="au-info">
      <header>
        <div>
          <small>
            {t.id}　/　{p.isTwoWay ? '투웨이' : '정규 계약'}
          </small>
          <h3>{p.name}</h3>
        </div>
        <span className={'au-pill ' + (ref.action === 'correction' ? 'au-hot' : '')}>{audit.policy}</span>
      </header>
      {audit.unresolved ? (
        <div className="au-callout" id="au-unresolved">
          <strong>판단 보류 · {audit.deal ? '추가 확인이 필요한 조건' : contractLabels[ref.status]}</strong>
          <p>{audit.note}</p>
        </div>
      ) : (
        <p>{audit.note}</p>
      )}
      {audit.ranking?.impact && <Ranking audit={audit} />}
      {start.contract !== p.contract && (
        <small>
          계약 표기　{p.contract} → {start.contract}
        </small>
      )}
      {window && !excluded && (
        <section id="au-trade-terms">
          <h4>12월 5일 명단 · 거래 기준</h4>
          <Facts
            rows={[
              ['계약 서명', window.date],
              [
                '계약 구분',
                {
                  standard: '일반 FA',
                  draft: '지명 신인',
                  two_way: '투웨이',
                  extension: '베테랑 연장',
                  rookie_extension: '신인 연장',
                }[window.kind],
              ],
              ['서명 제한 해제', window.until === window.date ? '별도 기간 미확인' : window.until],
              ['해당 조건', window.until === window.date ? '기본 계약 유지' : window.reason],
            ]}
          />
          {window.kind === 'rookie_extension' && (
            <div className="au-matching">
              <strong>
                송출 인정 {usd(outgoingValue(start, '2027-01-08'))} · 영입 매칭{' '}
                {usd(incomingValue(start, 2026, league.cba))}
              </strong>
              <small>
                2026–27 정규시즌에는 영입팀이 올해 연봉과 연장분을 합친 {rows.length}년 평균을 씁니다.
                {audit.deal?.kind === 'projection' &&
                  ' 매칭용 첫해 상한은 현 캡의 104.5%를 기준으로 정합니다. 아래 연봉 전망의 상승률을 바꿔도 매칭액은 그대로입니다.'}
              </small>
            </div>
          )}
          {window.date > '2026-10-01' && (
            <small>게임 시작일보다 늦은 서명입니다. 12월 명단의 계약이 미리 반영돼 있습니다.</small>
          )}
        </section>
      )}
      <DealFacts audit={audit} />
      {audit.deal?.kind === 'projection' && <MaxProjection key={audit.key} audit={audit} />}
      <Facts
        rows={[
          ['저장소 원본', ref.status === 'added' ? '명단 외' : usd(p.salary)],
          ['검증 명단', excluded ? '명단 외' : usd(start.salary)],
          ['현재 소속', live ? active!.id : '명단 외'],
          [season(now) + ' 급여', usd(live?.salary)],
        ]}
      />
      {first && (
        <>
          <h4>
            SalarySwish 공개 계약표{' '}
            <small>
              2026–27 · {ref.listed} {ref.alias ? '· ' + ref.listedName : ''}
            </small>
          </h4>
          <Facts
            rows={[
              ['기본급', usd(first.base)],
              ['인센티브', usd(first.incentive)],
              ['캡 산입액', usd(first.cap)],
              ['보장액', usd(first.guaranteed)],
            ]}
          />
        </>
      )}
      <ContractChecks audit={audit} />
      {!audit.ranking?.impact && <Ranking audit={audit} />}
      <h4>
        시즌별 급여 <small>미국 달러</small>
      </h4>
      <div className="au-schedule">
        <div className="au-grid au-labels">
          <span>시즌</span>
          <span>공개 {p.isTwoWay ? '기본급' : '캡'}</span>
          <span>검증 명단</span>
          <span>현재 저장</span>
          <span>시작 조건</span>
        </div>
        {years.map((y) => {
          const a = rows.find((r) => r.year === y),
            b = ref.rows.find((r) => r.year === y),
            c = current.find((r) => r.year === y);
          const kind =
            a && a.option !== 'none'
              ? a.option === 'TO'
                ? '팀 옵션'
                : a.option === 'MO'
                  ? '양측 옵션'
                  : '선수 옵션'
              : b?.extension
                ? '연장 시작'
                : a?.likely && a.guaranteed + a.likely === a.salary
                  ? '성과 포함'
                  : a && a.guaranteed < a.salary
                    ? a.guaranteed
                      ? '일부 보장'
                      : '비보장'
                    : '—';
          return (
            <div className={'au-grid' + (now === y ? ' au-now' : '')} key={y}>
              <strong>{season(y)}</strong>
              <span data-col="공개">{usd(p.isTwoWay ? b?.base : b?.cap)}</span>
              <span data-col="게임 시작">
                {a?.source === 'estimated' ? '≈' : ''}
                {usd(a?.salary)}
              </span>
              <span data-col="현재 저장">
                {c?.source === 'estimated' ? '≈' : ''}
                {usd(c?.salary)}
              </span>
              <span data-col="시작 조건">{kind}</span>
            </div>
          );
        })}
      </div>
      {decisions.map((d) => (
        <small key={d.year}>
          {season(d.year)} {optionName(d.option)} · 공개 결정 {d.decision}{' '}
          {d.result === 'Accepted' ? '행사' : '거절'}. 게임 시작 후의 결정은 해당 커리어에서 다시 정합니다.
        </small>
      ))}
      {first && ref.rows.length > 1 && (
        <details>
          <summary>공개 계약의 연도별 보장액과 옵션</summary>
          {ref.rows.map((r) => (
            <div className="au-line" key={r.year}>
              <b>{season(r.year)}</b>
              <span>기본급 {usd(r.base)}</span>
              <span>보장 {usd(r.guaranteed)}</span>
              <span>{optionName(r.option)}</span>
            </div>
          ))}
        </details>
      )}
      <Sources ids={audit.sources} />
    </div>
  );
}
const pickLabels = { listed: '권리자 표기', conditional: '조건부', lost: '박탈', restricted: '거래 제한' };
function PickView({ v }: { v: Pick }) {
  const { teams } = useGameStore();
  const { ref } = v;
  const note = comparePick(v);
  const direct = (sourceBook.details.single as Record<string, string>)[v.id];
  const holder = teams.find((t) => t.picks.ledger?.assets.some((a) => a.id === v.id));
  const asset = holder?.picks.ledger?.assets.find((a) => a.id === v.id);
  const origin = teams.find((t) => t.id === v.orig)?.picks.ledger;
  const legacy = origin?.revision !== 12;
  const done = origin?.history.find((h) => h.year === v.year && h.round === v.round);
  const lost = ref.status === 'lost';
  const lock = asset?.lock?.startsWith('기존 조건');
  const result = done
    ? done.ownerTeamId + ' · #' + done.pickNumber
    : asset?.forfeit || (!legacy && !asset && lost)
      ? '박탈'
      : holder
        ? holder.id + (asset?.lock ? ' · 대기' : asset?.frozen ? ' · 동결' : '')
        : '기록 없음';
  return (
    <div className="au-info">
      <header>
        <div>
          <small>
            {v.year}　/　{v.round}라운드
          </small>
          <h3>{v.orig} 원픽</h3>
        </div>
        <span className={'au-pill ' + (v.difference || lost ? 'au-hot' : '')}>
          {lost
            ? '지명권 박탈'
            : v.later
              ? '기준일 이후 거래'
              : v.difference
                ? '수령 후보 차이'
                : '수령 후보 일치'}
        </span>
      </header>
      <Facts
        rows={[
          ['출처 표기', pickLabels[ref.status]],
          ['시작 원장', lost ? '박탈' : v.lock ? '조건부' : v.owner],
          ['현재 저장', result],
        ]}
      />
      <h4>{note.title}</h4>
      <p>{note.rule}</p>
      {note?.interpreted && (
        <p className="au-callout">
          게임의 해석 · 구단 공지는 지명권 수량을 확인해 줍니다. 보호와 후속 스왑이 겹칠 때의 순서는 공개
          조건을 조합해 정했습니다.
        </p>
      )}
      {v.later && (
        <p className="au-callout">
          {ref.latest} 거래는 12월 5일 이후라 게임 시작 원장에 소급하지 않았습니다.
        </p>
      )}
      <div className="au-claims">
        <div>
          <small>공개 요약표 {ref.latest ? '· 거래 ' + ref.latest : ''}</small>
          <b>{lost ? 'LAC · 박탈' : joined(ref.clubs)}</b>
        </div>
        <div>
          <small>3-2-1 추첨 후 수령 구단</small>
          <b>{joined(v.settled)}</b>
        </div>
      </div>
      <small>
        {allocations.draws.toLocaleString('ko-KR')}개 경로를 7년씩 추첨했습니다. 추가 거래와 2차 에이프런
        재초과는 제외하고 2030년 이후에도 같은 추첨 규칙을 적용했습니다.
      </small>
      {v.gap && (
        <section id="au-gap">
          <h4>{groups[v.gap.kind].title}</h4>
          <div className="au-claims">
            <div>
              <small>공개 요약에만 표시</small>
              <b>{joined(v.gap.listed)}</b>
            </div>
            <div>
              <small>게임 정산에서만 확인</small>
              <b>{joined(v.gap.game)}</b>
            </div>
          </div>
        </section>
      )}
      {v.restricted && (
        <p className="au-callout">
          라운드와 연도를 독립적으로 섞었을 때의 수령 후보는 {joined(owners[v.id])}입니다. 3-2-1의 순위 제한을
          반영하면 위와 같이 줄어듭니다.
        </p>
      )}
      {!lost && <PickExample id={v.id} samples={examples[v.id]} draws={allocations.draws} />}
      {direct && (
        <p className={direct !== v.settled.join() ? 'au-callout' : ''}>
          RealGM 단독 양도 표기　{v.orig} → {direct} ·{' '}
          {direct === v.settled.join()
            ? '게임 수령 구단과 일치'
            : v.later
              ? '기준일 뒤에 변경'
              : '후속 거래 별도 반영'}
        </p>
      )}
      <h4>현재 저장의 정산</h4>
      {legacy && (
        <p className="au-callout">
          이전 저장의 소유권과 정산 규칙을 유지합니다. 위의 새 게임과 결과가 다를 수 있습니다.
        </p>
      )}
      <p>
        {done
          ? (done.viaNote ?? '정산 완료')
          : asset?.forfeit || (!asset && !legacy && lost)
            ? '박탈로 인해 유효 순번에서 제외합니다.'
            : asset?.lock
              ? lock
                ? '추첨 전까지 ' + holder!.id + '에 임시 보관합니다.'
                : asset.lock
              : asset?.trail?.length
                ? [...asset.trail, holder!.id].join(' → ')
                : asset?.frozen
                  ? '에이프런 조건으로 거래가 동결되었습니다.'
                  : asset
                    ? '최초 배분 이후 추가 거래 없음'
                    : '이 저장에서 확인할 기록이 없습니다.'}
      </p>
      {v.label && (
        <details>
          <summary>저장소의 최초 조건 표기</summary>
          <p>{v.label}</p>
        </details>
      )}
      <Sources ids={note.sources} />
    </div>
  );
}
const capNames = {
  salaryFloor: '최소 급여',
  salaryCap: '샐러리캡',
  luxuryTax: '사치세 기준',
  firstApron: '1차 에이프런',
  secondApron: '2차 에이프런',
  bae: '격년 예외권',
  roomMle: '룸 MLE',
  nonTaxMle: '비납세 MLE',
  taxMle: '납세 MLE',
};
const capKeys = Object.keys(capNames) as (keyof typeof capNames)[];
function CapView() {
  const { cba, seasonStartYear, offseason } = useGameStore();
  const now = capYear(seasonStartYear, offseason);
  return (
    <div className="au-info">
      <header>
        <div>
          <small>NBA　/　2026–27</small>
          <h3>리그 기준액 대조</h3>
        </div>
        <span className="au-pill">
          {capKeys.filter((k) => sourceBook.cba[k] === league.cba[k]).length} / {capKeys.length} 일치
        </span>
      </header>
      <p>
        NBA의 2026년 6월 30일 발표에서 8개 항목을 확인했습니다. 격년 예외권은 SalarySwish 기준입니다. 다음
        시즌부터 게임 내 기준액은 리그 성장에 따라 변합니다.
      </p>
      <div className="au-schedule">
        <div className="au-grid au-cap au-labels">
          <span>항목</span>
          <span>공개 금액</span>
          <span>게임 시작</span>
          <span>현재 저장 · {season(now)}</span>
        </div>
        {capKeys.map((k) => (
          <div className={'au-grid au-cap' + (k === 'salaryCap' ? ' au-now' : '')} key={k}>
            <strong>{capNames[k]}</strong>
            <span data-col="공개 금액">{usd(sourceBook.cba[k])}</span>
            <span data-col="게임 시작">{usd(league.cba[k])}</span>
            <span data-col={'현재 저장 ' + season(now)}>{usd(cba[k])}</span>
          </div>
        ))}
      </div>
      <h4>개막 시 반복 납부 대상 · {sourceBook.taxes.repeaters.length}구단</h4>
      <p className="au-callout">{joined(sourceBook.taxes.repeaters)}</p>
      <p>
        2022–23부터 4시즌 중 3회 이상 사치세를 낸 구단입니다. 기준액을 넘은 금액에만 $1당 $2를 추가합니다.
        구단 운영에서 이전 납부액을 확인할 수 있습니다.
      </p>
      <Sources ids={['nbaCap', 'capHistory', 'tax23', 'tax24', 'tax25', 'tax26', 'tax27']} />
    </div>
  );
}
const chargeNotes: Record<string, string> = {
  ORL: '조너선 아이작의 6월 방출 보장액 $8,000,000은 올랜도가 부담합니다. 7월 재계약의 캡 산입액 $2,449,421만 트레이드 시 이동합니다.',
  CLE: '캠 휘트모어의 과거 계약은 휴스턴의 비용입니다. 클리블랜드에는 리키 루비오의 바이아웃 잔액만 남습니다.',
  HOU: '캠 휘트모어는 8월 28일 휴스턴이 방출했습니다. 덴버와 맺은 투웨이 계약과 분리해 3시즌에 걸쳐 처리합니다.',
  PHX: '하이스미스는 8월과 10월에 별도 계약으로 두 번 방출됐습니다. 두 보장액의 발생일이 다릅니다.',
  CHA: '팻 코너튼과 라이언 넴하드는 2026–27 보장액이 0달러이고 구단의 방출 비용표에도 없어 제외했습니다.',
  NOP: '타지 깁슨의 계약은 9월 9일 해지됐습니다. 해당 시즌 보장액이 0달러이고 구단 비용표에도 없어 제외했습니다.',
  SAC: '플럼리의 공개 방출일은 12월 7일입니다. 기준일 이후의 $2,139,724는 보류하고 통합 명단의 추정액 $646,088을 유지했습니다.',
};
function ChargeView({ team }: { team: string }) {
  const [id, choose] = useState(team);
  const { teams, seasonStartYear, offseason } = useGameStore();
  const y = capYear(seasonStartYear, offseason);
  const original = clubs.find((t) => t.id === id)!;
  const live = teams.find((t) => t.id === id);
  const charges = priorCharges[id] ?? [];
  const reference = sourceBook.charges.filter((v) => v.team === id);
  const skipped = Object.values(sourceBook.profiles).filter((p) => p.team === id && 'waived' in p);
  const byYear = Array.from({ length: Math.max(1, ...charges.map((c) => c.amounts.length)) }, (_, i) => ({
    year: 2026 + i,
    amount: charges.reduce((s, c) => s + (c.amounts[i] ?? 0), 0),
  }));
  const total = byYear.reduce((s, v) => s + v.amount, 0);
  const items = sourceBook.originalCharges[id];
  return (
    <div className="au-info">
      <header>
        <div>
          <small>개막 전 방출 및 바이아웃　/　{charges.length}건</small>
          <h3>{id} 구단 잔여 부담</h3>
        </div>
        <select
          id="au-charge-club"
          aria-label="잔여 부담 구단"
          value={id}
          onChange={(e) => choose(e.target.value)}
        >
          {clubs.map((c) => (
            <option value={c.id} key={c.id}>
              {c.id} · {c.name}
            </option>
          ))}
        </select>
      </header>
      <div className="au-examples">
        {[...new Set([team, 'ORL', 'MIL', 'PHX', 'SAC'])].map((v) => (
          <button key={v} aria-pressed={v === id} onClick={() => choose(v)}>
            {v === team ? '내 구단 · ' : ''}
            {v}
          </button>
        ))}
      </div>
      <Facts
        rows={[
          ['기존 게임 산입액', usd(original.deadCap)],
          ['검증 후 개막액', usd(byYear[0].amount)],
          ['개막 이후 남은 총액', usd(total)],
          ['현재 저장 · ' + season(y), usd(live?.deadCap)],
        ]}
      />
      {chargeNotes[id] && <p className="au-callout">{chargeNotes[id]}</p>}
      <p>
        과거 방출 비용은 기존 구단에 남습니다. 현재 저장의 데드캡에는 직접 방출한 선수와 캠프 비용도
        포함합니다.
      </p>
      {charges.length ? (
        <div className="au-schedule">
          <div className="au-grid au-charge au-labels">
            <span>선수 및 발생일</span>
            <span>유형</span>
            <span>2026–27</span>
            <span>마지막 시즌</span>
            <span>잔여 총액</span>
          </div>
          {charges.map((c, i) => {
            const a = reference[i];
            return (
              <div key={c.id} className="au-grid au-charge">
                <strong>
                  {c.name}
                  <small>
                    {a.date}
                    {a.date > '2026-12-05' ? ' · 기준일 이후' : ''}
                  </small>
                </strong>
                <span data-col="유형">{c.reason}</span>
                <span data-col="2026–27">{usd(c.amounts[0])}</span>
                <span data-col="마지막 시즌">{season(2025 + c.amounts.length)}</span>
                <span data-col="잔여 총액">{usd(c.amounts.reduce((n, x) => n + x, 0))}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <h4>기존 방출 비용 없음</h4>
      )}
      {total > 0 && (
        <div className="au-bars" aria-label="연도별 기존 방출 비용">
          {byYear.map((c, i) => (
            <div key={c.year}>
              <strong>{season(c.year)}</strong>
              <i>
                <b style={{ width: (100 * c.amount) / byYear[0].amount + '%' }} />
              </i>
              <span>{usd(c.amount)}</span>
              {i > 0 && (
                <small>
                  {charges
                    .filter((q) => q.amounts[i])
                    .map((q) => q.name + ' ' + usd(q.amounts[i]))
                    .join(' · ')}
                </small>
              )}
            </div>
          ))}
        </div>
      )}
      <details>
        <summary>통합 원본의 수기 내역 · 합계 {usd(Object.values(items).reduce((s, v) => s + v, 0))}</summary>
        <p>{original.deadCapNote}</p>
        <small>
          기존 변환에서 M 단위 외에 K나 달러로 적힌 비용이 빠진 경우 수기 합계와 기존 산입액이 다릅니다.
        </small>
      </details>
      <Sources
        ids={[
          sourceBook.teamSource.get(id),
          ...reference.map((c) => c.source),
          ...skipped.map((p) => p.source),
        ]}
      />
    </div>
  );
}

const filters = {
  contracts: [
    ['correction', '주요 계약 수정'],
    ['precision', '달러 단위 조정'],
    ['restored', '복원한 팀 옵션'],
    ['espn', 'ESPN 구단 명단 급여'],
    ['ranked', 'ESPN 급여 순위 · 정규 계약'],
    ['rankChange', '급여 순위 대조 후 조정'],
    ['ambiguous', '급여 순위 중복 금액'],
    ['draftChange', '지명 이력 보완'],
    ['unresolved', '판단 보류 · 정규 계약'],
    ['deal', '계약 보도·산식 대조'],
    ['mutual', '양측 옵션'],
    ['minimum', '최저 연봉 보전'],
    ['second', '2라운드 계약'],
    ['projection', '맥스 전망'],
    ['bonus', '별도 성과 보너스'],
    ['linked', '추가한 연봉표'],
    ['option', '보완한 옵션'],
    ['moved', '소속 변경'],
    ['added', '검증 명단 합류'],
    ['declined', '검증 명단 제외'],
    ['cap', '캡 차이'],
    ['term', '기간 차이'],
    ['future', '후속 급여 차이'],
    ['round', '반올림 범위'],
    ['tw-diff', '투웨이 금액 차이'],
    ['tw', '투웨이 동일'],
    ['equal', '개막액 일치'],
  ],
  picks: [
    ['diff', '수령 후보 차이'],
    ...Object.entries(groups)
      .filter(([k]) => !['constrained', 'date'].includes(k))
      .map(([k, g]) => ['gap-' + k, g.title]),
    ['restricted321', '추첨 규칙 영향'],
    ['after', '기준일 이후'],
    ['lost', '박탈'],
    ['conditional', '조건부 표기'],
    ['lock', '게임 내 조건부'],
    ['restricted', '거래 제한'],
  ],
};
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s.'-]/g, '');
}
export function SourceDesk({ team, start = 'contracts' }: { team: string; start?: Section }) {
  const [tab, show] = useState<Section>(start);
  const [query, search] = useState('');
  const [filter, choose] = useState('');
  const [year, selectYear] = useState('');
  const tour = start === 'contracts' && useGameStore.getState().openingPanel === 'audit';
  const [club, select] = useState(tour ? 'LAL' : team);
  const [chosen, selectRow] = useState(tour ? 'lal-luka-doncic' : '');
  const q = normalize(query);
  const contracts =
    tab === 'contracts'
      ? openingContracts.filter(
          (v) =>
            (!club || v.t.id === club) &&
            (!filter ||
              v.ref.status === filter ||
              v.ref.action === filter ||
              (filter === 'deal' && v.ref.deal) ||
              (filter === 'bonus' && v.ref.unlikely?.some(Boolean)) ||
              (filter === 'mutual' && v.ref.deal?.option === 'MO') ||
              (filter && filter === v.ref.deal?.kind) ||
              (filter === 'precision' && v.ref.precision?.length) ||
              (filter === 'restored' && v.ref.reason === 'restored') ||
              (filter === 'espn' && v.ref.espn?.amount != null) ||
              (filter === 'ranked' && !v.p.isTwoWay && v.ref.ranking) ||
              (filter === 'rankChange' && v.ref.beforeRanking) ||
              (filter === 'ambiguous' &&
                v.ref.ranking &&
                new Set(v.ref.ranking.map((r) => r.amount)).size > 1) ||
              (filter === 'draftChange' && openingPlayer(v.p).draft !== v.p.draft) ||
              (filter === 'unresolved' && unresolved(v.ref))) &&
            (!q ||
              normalize(
                [v.p.name, v.p.id, v.ref.listedName, v.ref.espn?.name, v.ref.espn?.id].join(' ')
              ).includes(q))
        )
      : [];
  const picks =
    tab === 'picks'
      ? allPicks.filter(
          (v) =>
            (!club || v.orig === club) &&
            (!year || v.year === Number(year)) &&
            (!filter ||
              filter === v.ref.status ||
              (filter === 'diff' && v.difference) ||
              (v.gap && filter === 'gap-' + v.gap.kind) ||
              (filter === 'restricted321' && v.restricted) ||
              (filter === 'lock' && v.lock) ||
              (filter === 'after' && v.later)) &&
            (!q ||
              normalize(
                [v.id, v.orig, v.year, v.round + 'R', v.owner, ...v.settled, ...v.ref.clubs].join(' ')
              ).includes(q))
        )
      : [];
  const current = contracts.find((v) => v.p.id === chosen) ?? contracts[0];
  const pick = picks.find((v) => v.id === chosen) ?? picks[0];
  const n = contracts.length + picks.length;
  const clear = () => {
    choose('');
    search('');
    selectRow('');
    selectYear('');
  };
  return (
    <section id="audit-desk">
      <header className="au-header">
        <div>
          <small>
            <BookOpenCheck size={15} aria-hidden /> 자료 검증　/　{compareDate} 확인
          </small>
          <h2>게임 시작과 현재 저장</h2>
        </div>
        <nav>
          {tabs.map(([key, name, Icon]) => (
            <button
              id={'au-' + key}
              aria-pressed={tab === key}
              key={key}
              onClick={() => {
                show(key);
                clear();
              }}
            >
              <Icon size={15} aria-hidden />
              {name}
            </button>
          ))}
        </nav>
      </header>
      <p className="au-intro">
        게임은 2026년 10월 1일에 시작합니다. 통합 로스터에는 12월 5일까지의 자료가 포함됩니다. 이후 공개된
        거래와 옵션 결과는 참고용입니다.
      </p>
      {tab === 'charges' ? (
        <ChargeView team={team} />
      ) : tab === 'cap' ? (
        <CapView />
      ) : (
        <>
          <div className="au-metrics">
            {(tab === 'contracts'
              ? [
                  ['대조 인원', counts.players + '명'],
                  ['검증 명단', counts.listed + '명'],
                  ['정규 연봉표', counts.scheduled + '명'],
                  ['주요 계약 수정', counts.changes + '명'],
                ]
              : [
                  ['전체 원픽', allPicks.length + '장'],
                  ['요약 일치 · 박탈 포함', allPicks.length - counts.diff + '장'],
                  ['수령 후보 차이', counts.diff + '장'],
                  ['박탈', counts.lost + '장'],
                ]
            ).map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          {tab === 'picks' && (
            <details id="au-review">
              <summary>수령 후보가 다른 {counts.diff}장 · 분류별로 보기</summary>
              <p>
                2027~2033년 원픽을 임의 순서와 3-2-1 추첨으로 각각 {allocations.draws.toLocaleString('ko-KR')}
                회 정산했습니다. 게임과 별도로 수령 규칙을 계산해 박탈을 포함한{' '}
                {(checks.mixed.entries + checks.lottery.entries).toLocaleString('ko-KR')}건을 대조했습니다.
                공개 요약과의 차이는 아래 일곱 가지로 나눴습니다.
              </p>
              <div className="au-groups">
                {Object.entries(groups).map(([key, g]) => {
                  const value =
                    key === 'constrained' ? 'restricted321' : key === 'date' ? 'after' : 'gap-' + key;
                  return (
                    <button
                      key={key}
                      data-group={key}
                      aria-pressed={filter === value}
                      onClick={() => {
                        select('');
                        selectYear('');
                        search('');
                        selectRow('');
                        choose(filter === value ? 'diff' : value);
                      }}
                    >
                      {g.title} <b>{g.n}장</b>
                    </button>
                  );
                })}
              </div>
              <small>
                분류를 누르면 구단·연도·검색어 필터를 해제해 전체 리그에서 찾습니다. 표본에 없는 경우도
                가능하므로 공개 자료의 오류율로 해석하지 마세요.
              </small>
            </details>
          )}
          <div className="au-controls">
            <select
              id="au-team"
              aria-label={tab === 'picks' ? '원구단' : '시작 소속'}
              value={club}
              onChange={(e) => {
                select(e.target.value);
                selectRow('');
              }}
            >
              <option value="">전체 {tab === 'picks' ? '원구단' : '구단'}</option>
              {clubs.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.id} · {club === t.id ? (tab === 'picks' ? '원픽' : '시작 명단') : t.name}
                </option>
              ))}
            </select>
            {tab === 'picks' && (
              <select
                id="au-year"
                aria-label="드래프트 연도"
                value={year}
                onChange={(e) => {
                  selectYear(e.target.value);
                  selectRow('');
                }}
              >
                <option value="">전체 연도</option>
                {[2027, 2028, 2029, 2030, 2031, 2032, 2033].map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            )}
            <select
              id="au-filter"
              aria-label="대조 상태"
              value={filter}
              onChange={(e) => {
                choose(e.target.value);
                selectRow('');
              }}
            >
              <option value="">모든 상태</option>
              {filters[tab].map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
            <label>
              <Search size={16} />
              <input
                id="au-search"
                type="search"
                value={query}
                placeholder={tab === 'picks' ? '구단 약칭 · 원픽 ID' : '영문 이름 · 선수 ID'}
                aria-label="자료 검색"
                onChange={(e) => {
                  search(e.target.value);
                  selectRow('');
                }}
              />
            </label>
            <button
              onClick={() => {
                clear();
                select('');
              }}
            >
              전체 보기
            </button>
          </div>
          <div className="au-pair">
            <aside>
              <div className="au-caption">
                <strong>{tab === 'picks' ? '드래프트 원픽' : '개막 로스터'}</strong>
                <span aria-live="polite">{n}건</span>
              </div>
              <div className="au-list" key={[tab, query, year, club, filter].join('|')}>
                {contracts.map(({ p, ref, t }) => (
                  <button
                    key={p.id}
                    data-asset={p.id}
                    aria-pressed={p.id === current?.p.id}
                    onClick={() => selectRow(p.id)}
                  >
                    <span>
                      <small>{t.id}</small>
                      {p.name}
                    </span>
                    <em
                      className={
                        ref.action === 'correction' || unresolved(ref) || ref.status === 'missing'
                          ? 'au-amber'
                          : ''
                      }
                    >
                      {ref.deal && unresolved(ref)
                        ? '일부 보류'
                        : ref.deal?.kind === 'projection'
                          ? '전망 반영'
                          : ref.deal && ref.action === 'correction'
                            ? '조건 조정'
                            : ref.deal?.option === 'MO'
                              ? '양측 옵션'
                              : ref.reason === 'restored'
                                ? '옵션 복원'
                                : ref.precision?.length && !unresolved(ref)
                                  ? '금액 조정'
                                  : contractLabels[ref.status]}
                    </em>
                  </button>
                ))}
                {picks.map((v) => (
                  <button
                    key={v.id}
                    data-asset={v.id}
                    aria-pressed={v.id === pick?.id}
                    onClick={() => selectRow(v.id)}
                  >
                    <span>
                      <small>{v.orig}</small>
                      {v.year} · {v.round}R
                    </span>
                    <em className={v.difference || v.ref.status === 'lost' ? 'au-amber' : ''}>
                      {v.later ? '기준일 이후' : v.difference ? '후보 차이' : pickLabels[v.ref.status]}
                    </em>
                  </button>
                ))}
              </div>
            </aside>
            {current ? (
              <ContractView v={current} key={current.p.id} />
            ) : pick ? (
              <PickView v={pick} key={pick.id} />
            ) : (
              <div className="au-info au-empty">
                <h3>검색 결과가 없습니다</h3>
                <p>구단이나 조건을 다시 선택해 주세요.</p>
                <button
                  onClick={() => {
                    clear();
                    select('');
                  }}
                >
                  모든 자료 보기
                </button>
              </div>
            )}
          </div>
          {tab === 'contracts' && (
            <small>
              ≈는 추정 급여입니다. 기존 캠프는 523명으로 시작하며, 검증 명단에서는 선수 3명을 추가하고 팀
              옵션이 거절된 1명을 제외합니다.
            </small>
          )}
        </>
      )}
    </section>
  );
}
