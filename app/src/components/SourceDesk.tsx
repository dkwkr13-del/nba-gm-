import { useState } from 'react';
import { ArrowUpRight, BookOpenCheck, FileCheck2, Landmark, Layers, Search, Wallet } from 'lucide-react';
import PickExample from './PickExample';
import type { ExampleIndex } from '../engine/pickExamples';
import allocations from '../../audit/allocations.json';
import league from '../data/leagueData.json';
import {
  actionLabels,
  contractLabels,
  openingContracts,
  openingPicks,
  sourceBook,
  type ContractEvidence,
} from '../engine/sourceAudit';
import { priorCharges } from '../engine/openingReview';
import { openingPlayer } from '../engine/contractRecord';
import { capYear, salaryLines } from '../engine/financeBook';
import { pickNote } from '../engine/pickNotes';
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
const allPicks = openingPicks.map((row) => {
  const reported = row.ref.status === 'lost' ? [] : [...row.ref.clubs].sort();
  const settled = Object.keys(examples[row.id]).sort();
  const restricted = (owners[row.id] ?? []).join() !== settled.join();
  const difference = settled.join() !== reported.join();
  const later = (row.ref.latest ?? '') > '2026-12-05';
  return { ...row, settled, difference, later, restricted };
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
  realgm: 'RealGM 구단별 상세표',
  nbaCap: 'NBA 샐러리캡 발표',
  nbaLac: 'NBA 징계 발표',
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
          (id.startsWith('draft')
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
function why(ref: ContractEvidence) {
  if (ref.status === 'declined')
    return '2026-06-29 팀 옵션 거절과 은퇴를 확인해 검증 명단에서 제외했습니다. 기존 캠프 모드에서는 이전 통합 명단을 사용합니다.';
  if (ref.status === 'added')
    return '2026년 2월 계약이 구단과 개인의 연봉표에서 확인돼 검증 명단에 추가했습니다. 종합 능력치는 기존 생성식으로 산출했습니다.';
  if (ref.reason === 'separate')
    return '기존 800만 달러 보장액은 올랜도 구단의 데드캡으로 남기고 7월 재계약의 캡 산입액만 선수 계약에 반영했습니다.';
  if (ref.reason === 'max')
    return (
      '확정된 샐러리캡의 ' +
      (ref.team === 'MIA' ? '30' : '25') +
      '%로 시작해 최초 금액의 8%씩 인상하는 계약입니다. 구단과 개인 연봉표를 확인해 반영했습니다.'
    );
  if (ref.slug === 'luka-doncic')
    return '공개표의 첫해 금액과 저장소의 금액이 모두 확정 캡의 30%와 다릅니다. 계약 산식이 추가로 확인될 때까지 기존 금액을 유지합니다.';
  if (ref.status === 'moved')
    return (
      ref.move +
      ' 거래 전인 12월 5일을 기준으로 ' +
      ref.team +
      ' 소속을 유지했습니다. 공개 명단에서는 ' +
      ref.listed +
      ' 소속입니다.'
    );
  if (ref.status === 'missing')
    return '이번 공개 명단에서 동일인을 찾지 못해 게임 시작 당시의 소속과 계약을 유지했습니다.';
  if (ref.action === 'correction')
    return ref.status === 'term'
      ? '저장소의 연봉표와 공개 계약표에 맞춰 만료 연도를 조정했습니다.'
      : '두 연봉표가 가리키는 같은 금액으로 개막 급여와 팀 총액을 조정했습니다.';
  if (ref.twoWay)
    return '투웨이는 일반 샐러리캡에서 제외합니다. 공개 급여에는 계약 시점에 따른 일할 계산이 포함될 수 있습니다.';
  if (ref.action === 'option') return '연도별 금액은 유지하고 개막 당시 남아 있던 옵션을 보완했습니다.';
  if (ref.status === 'round')
    return '개막액과 공개 캡 산입액의 차이가 5천 달러 이내라 기존 금액을 유지했습니다.';
  if (ref.status !== 'equal')
    return '두 자료에서 금액이나 기간이 다릅니다. 사유가 확인되지 않은 부분은 기존 계약을 유지했습니다.';
  if (ref.action === 'linked') return '개막 급여와 기간을 대조해 공개 자료의 연도별 금액을 추가했습니다.';
  return '개막 급여가 공개 캡 산입액과 일치합니다. 인센티브와 보장액은 별도 항목으로 표시합니다.';
}
const optionName = (v?: 'team' | 'player') => (v === 'team' ? '팀 옵션' : v === 'player' ? '선수 옵션' : '');
function ContractView({ v }: { v: Contract }) {
  const { p, t, ref } = v;
  const { teams, seasonStartYear, offseason, currentDate } = useGameStore();
  const now = capYear(seasonStartYear, offseason);
  const active = teams.find((a) => a.players.some((b) => b.id === p.id));
  const live = active?.players.find((b) => b.id === p.id);
  const start = openingPlayer(p);
  const excluded = ref.action === 'excluded';
  const rows = excluded ? [] : salaryLines(start, 2026);
  const current = live ? salaryLines(live, now, currentDate) : [];
  const first = ref.rows[0];
  const years = [...new Set([...ref.rows, ...rows, ...current].map((r) => r.year))].sort((a, b) => a - b);
  const checked = sourceBook.checked['uta-keyonte-george'];
  const extension = p.id === 'uta-keyonte-george';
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
        <span className={'au-pill ' + (ref.action === 'correction' ? 'au-hot' : '')}>
          {actionLabels[ref.action]}
        </span>
      </header>
      <p>{why(ref)}</p>
      {ref.action === 'correction' && start.contract !== p.contract && (
        <small>
          계약 표기　{p.contract} → {start.contract}
        </small>
      )}
      {extension && (
        <p className="au-callout">
          2027–28부터 {checked.years}년간 보장액 {usd(checked.guaranteed)} · 별도 조건부 보너스{' '}
          {usd(checked.incentives)}. 연장분은 공개 연도별 합계를 적용했습니다.
        </p>
      )}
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
            공개 계약표{' '}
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
                : '선수 옵션'
              : b?.extension
                ? '연장 시작'
                : a && a.guaranteed < a.salary
                  ? '일부 보장'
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
      <Sources
        ids={[
          ref.source ?? sourceBook.teamSource.get(t.id),
          ref.tracker,
          ref.profile,
          ref.reason === 'max' ? 'nbaCap' : undefined,
          extension ? checked.source : undefined,
        ]}
      />
    </div>
  );
}
const pickLabels = { listed: '권리자 표기', conditional: '조건부', lost: '박탈', restricted: '거래 제한' };
function PickView({ v }: { v: Pick }) {
  const { teams } = useGameStore();
  const { ref } = v;
  const note = pickNote(v.id);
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
      <h4>
        {lost ? 'LA 클리퍼스 징계' : (note?.title ?? (v.lock ? '추첨 후 정산' : '개막 시점 양도 내역'))}
      </h4>
      {lost ? (
        <p>
          2026-09-02 NBA 발표에 따라 LAC의 2029~2033년 1라운드를 매년 한 장씩 박탈합니다. 2029년에는 LAC가
          받은 IND 원픽, 2030년부터는 LAC 자체 원픽입니다. 거래나 지명에 쓸 수 없습니다.
        </p>
      ) : note ? (
        <p>{note.rule}</p>
      ) : v.lock ? (
        <p>
          기존 보호와 교환권을 먼저 적용합니다. 확정 전까지 원구단에 보관하며 트레이드 대상에서 제외합니다.
        </p>
      ) : (
        <p>
          {v.orig === v.owner ? '원구단 보유' : v.orig + ' → ' + v.owner + ' 양도'}로 시작합니다. 현재
          저장에서 발생한 거래는 별도로 반영합니다.
        </p>
      )}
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
      <Sources
        ids={[
          v.ref.source,
          'realgm',
          lost ? 'nbaLac' : undefined,
          ...(note?.sources ?? []),
          v.later ? 'official' : undefined,
        ]}
      />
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
    ['correction', '수정한 계약'],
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
  const [club, select] = useState(team);
  const [chosen, selectRow] = useState('');
  const q = normalize(query);
  const contracts =
    tab === 'contracts'
      ? openingContracts.filter(
          (v) =>
            (!club || v.t.id === club) &&
            (!filter || v.ref.status === filter || v.ref.action === filter) &&
            (!q || normalize([v.p.name, v.p.id, v.ref.listedName].join(' ')).includes(q))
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
                  ['기간·금액 조정', counts.changes + '명'],
                ]
              : [
                  ['전체 원픽', allPicks.length + '장'],
                  ['수령 후보 일치', allPicks.length - counts.diff + '장'],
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
                    <em className={ref.action === 'correction' || ref.status === 'missing' ? 'au-amber' : ''}>
                      {contractLabels[ref.status]}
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
