import { useState, type ReactNode } from 'react';
import { ArrowUpRight, Calculator, Landmark, ListChecks, NotebookTabs, ReceiptText, Scale } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { Team, Player } from '../types/game';
import {
  book,
  capYear,
  projectTeam,
  releaseQuote,
  levy,
  salarySchedule,
  salaryLines,
  isRepeater,
  taxHistory,
  type BudgetPlan,
} from '../engine/financeBook';
import {
  agentOf,
  extensionRules,
  checkTerms,
  type ContractContext,
  type ExtensionOffer,
} from '../engine/extension';
import { forecast, operatingStatement, planNames, ownerLine } from '../engine/fiscal';
import { formatMillions as cash, formatMoney } from '../utils/format';
import { ApronDesk } from './ApronDesk';
import { tpeCap, type Tpe } from '../engine/exchange';
import { outstandingQo } from '../engine/freeAgencyEngine';
import { SourceDesk } from './SourceDesk';
import './financeDesk.css';

const season = (y: number) => y + '–' + String(y + 1).slice(-2);
const delta = (n: number) => (n < 0 ? '−' : '+') + cash(Math.abs(n));
const menus = [
  ['book', '5년 급여표', NotebookTabs],
  ['apron', '에이프런', Calculator],
  ['deal', '계약 협상', ReceiptText],
  ['business', '구단 운영', Landmark],
  ['rules', 'CBA·예외', Scale],
  ['audit', '계약 검증', ListChecks],
] as const;
type Panel = (typeof menus)[number][0];
type Props = { t: Team; ctx: ContractContext; locked: boolean };
const amount = (n: number) => (n ? cash(n) : '—');
const summary = (o: ExtensionOffer) =>
  o.years +
  '년 · 첫해 ' +
  formatMoney(o.salary) +
  ' · 연 ' +
  Math.round(o.raise * 100) +
  '% · ' +
  (o.option === 'none' ? '마지막 해 ' + o.guarantee * 100 + '% 보장' : o.option);
export function FinanceDesk({ t, children }: { t: Team; children: ReactNode }) {
  const { cba, seasonStartYear, seasonHistory, offseason, currentDate, freeAgency } = useGameStore();
  const [panel, show] = useState<Panel>(() =>
      useGameStore.getState().openingPanel === 'audit' ? 'audit' : 'book'
    ),
    [target, choose] = useState('');
  const year = capYear(seasonStartYear, offseason);
  const ctx = { year, date: currentDate, cba, history: seasonHistory };
  const locked = !!offseason && !freeAgency;
  const b = book(t);
  function exceptionTerms(e: Tpe) {
    const level = tpeCap(e,currentDate);
    if (level === '1st' && b.usage?.taxMleUsed) return '납세 MLE 사용으로 영입 불가';
    if (level) return '사용 시 '+(level === '1st' ? '1차' : '2차')+' 하드캡';
    return '사용 시 추가 하드캡 없음';
  }
  return (
    <div id="fn-desk">
      <div className="fn-head">
        <div>
          <small>
            {t.id}　/　{season(year)}
          </small>
          <h2>재정과 계약</h2>
        </div>
        <nav>
          {menus.map(([id, title, Icon]) => (
            <button key={id} id={'fn-' + id} aria-pressed={id === panel} onClick={() => show(id)}>
              <Icon size={15} />
              {title}
            </button>
          ))}
        </nav>
      </div>
      {locked && (
        <p className="fn-note">
          드래프트와 서머리그 중에는 이곳에서 계약 내역을 조회할 수 있습니다. 계약 변경은 7월 1일 시장 개장 후
          가능합니다.
        </p>
      )}
      {panel === 'book' && (
        <SalaryTable
          t={t}
          ctx={ctx}
          select={(p) => {
            choose(p.id);
            show('deal');
          }}
        />
      )}
      {panel === 'apron' && <ApronDesk team={t} year={year} />}
      {panel === 'deal' && <PlayerDesk t={t} ctx={ctx} locked={locked} id={target} choose={choose} />}
      {panel === 'business' && <Business t={t} ctx={ctx} locked={locked} />}
      {panel === 'audit' && <SourceDesk team={t.id} key={t.id} />}
      {panel === 'rules' && (
        <>
          <section className="fn-panel">
            <h3>트레이드 예외권과 하드캡</h3>
            <p>
              선수 한 명의 연봉 전액을 충당할 수 있는 예외권 중 만료가 빠른 권리부터 사용합니다. 일반 매칭이
              가능하면 권리를 보존합니다. 예외권이 생긴 정규시즌이 끝나면 사용 시 1차 하드캡이 적용됩니다.
              비시즌 발행분은 다음 정규시즌 종료가 기준입니다.
            </p>
            <div className="fn-list">
              {(b.tpe ?? [])
                .filter((e) => currentDate <= e.end)
                .map((e) => (
                  <div key={e.id}>
                    <span>
                      {e.source}
                      {e.snt ? ' · S&T' : ''}
                      <small>
                        　{e.date} ~ {e.end}{!e.used && ' · '+exceptionTerms(e)}
                      </small>
                    </span>
                    <b>{e.used ? '사용 완료 · ' + e.used : cash(e.amount)}</b>
                  </div>
                ))}
              {!(b.tpe ?? []).some((e) => currentDate <= e.end) && <small>현재 유효한 TPE가 없습니다.</small>}
            </div>
            <p>
              하드캡 발동 근거　
              {b.hardCapReasons?.join(' · ') ||
                (t.hardCap ? '기존 계약의 ' + t.hardCap + ' Apron 한도' : '없음')}
            </p>
            {b.followingCap?.year===year+1 && (
              <p>{season(year+1)} 이월 · {b.followingCap.level==='1st'?'1차':'2차'} 하드캡
                {' · '}{b.followingCap.reasons.join(' · ')}</p>
            )}
            {!!b.usage?.taxMleUsed && (
              <p>이번 시즌 납세 MLE를 사용해 사인앤트레이드 영입, 확장 매칭과 지난 정규시즌의 TPE 사용은 불가합니다.</p>
            )}
            {b.lastBae === year - 1 && (
              <p>지난 시즌 격년 예외를 사용했습니다. 다음 시즌부터 재사용할 수 있습니다.</p>
            )}
          </section>
          {children}
        </>
      )}
    </div>
  );
}
function SalaryTable({ t, ctx, select }: { t: Team; ctx: ContractContext; select: (p: Player) => void }) {
  const { year, cba } = ctx,
    b = book(t);
  const years = projectTeam(t, year, cba,5,ctx.date);
  const [offset, setOffset] = useState(0),
    [all, toggle] = useState(true);
  const current = years[offset];
  const market=useGameStore(s=>s.freeAgents);
  const currentQo=outstandingQo(t,market);
  const apron=(v:typeof current)=>v.apron+(v.year===year?currentQo:0);
  const gross = all ? current.gross : current.committed;
  const { tax } = levy(gross, current.cba, current.repeat);
  const top = Math.max(...years.map((v) => Math.max(v.cba.secondApron, v.gross))) * 1.03;
  const rows = t.players.filter((p) => !p.isTwoWay).sort((a, b) => b.salary - a.salary);
  const fmt = (n: number) => (n ? cash(n) : '—');
  return (
    <div id="fn-projection">
      <div className="fn-stats">
        <div>
          보장 급여<b>{cash(current.committed)}</b>
          <small>데드캡 {cash(current.dead)} 포함</small>
        </div>
        <div>
          캡 잔여{' '}
          <b className={gross > current.cba.salaryCap ? 'fn-gold' : 'fn-green'}>
            {delta(current.cba.salaryCap - gross)}
          </b>
          <small>캡 홀드 반영 전</small>
        </div>
        <div>
          예상 사치세<b>{cash(tax)}</b>
          <small>{current.repeat ? '반복 납부 세율' : '일반 세율'} · 세금 분배 전</small>
        </div>
        <div>
          1차 에이프런 여유 · 전체 계약
          <b className={apron(current) > current.cba.firstApron ? 'fn-red' : 'fn-green'}>
            {delta(current.cba.firstApron - apron(current))}
          </b>
          <small>2차 {delta(current.cba.secondApron - apron(current))}</small>
        </div>
      </div>
      <section className="fn-panel">
        <div className="fn-line">
          <h3>
            급여 전망　<span>{season(current.year)}</span>
          </h3>
          <label className="fn-check">
            <input type="checkbox" id="fn-options" checked={all} onChange={(e) => toggle(e.target.checked)} />
            미확정 옵션·비보장 포함
          </label>
        </div>
        <div className="fn-legend">
          <small>●　보장</small>
          <small>●　미확정</small>
          <small>│　캡</small>
          <small>│　사치세</small>
        </div>
        <div className="fn-chart">
          {years.map((v, i) => {
            const cost = all ? v.gross : v.committed;
            return (
              <button key={v.year} aria-pressed={offset === i} onClick={() => setOffset(i)}>
                <b>{season(v.year)}</b>
                <div className="fn-track">
                  <i style={{ width: (v.committed / top) * 100 + '%' }} />
                  <i style={{ width: ((cost - v.committed) / top) * 100 + '%' }} />
                  <em style={{ left: (v.cba.salaryCap / top) * 100 + '%' }} />
                  <em style={{ left: (v.cba.luxuryTax / top) * 100 + '%' }} />
                </div>
                <strong>{cash(cost)}</strong>
              </button>
            );
          })}
        </div>
        <small>
          시즌을 선택하면 해당 연도의 금액을 볼 수 있습니다. 캡은 매년 7% 인상을 가정합니다. 투웨이와 향후
          미체결 계약은 제외합니다. ≈는 추정 급여입니다. 에이프런은 표의 보장액 필터와 관계없이 전체 계약과 별도 성과 보너스, 당해 QO를 포함합니다.
        </small>
      </section>
      <section className="fn-panel">
        <div className="fn-line">
          <h3>선수별 계약</h3>
          <small>선수를 선택해 연장·방출 검토</small>
        </div>
        <div className="fn-scroll">
          <table>
            <thead>
              <tr>
                <th>선수</th>
                {years.map((v) => (
                  <th key={v.year}>{season(v.year)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <th>
                    <button onClick={() => select(p)}>
                      <ArrowUpRight size={13} />
                      {p.name}
                    </button>
                  </th>
                  {years.map((v, i) => {
                    const row = v.rows.find((r) => r.p.id === p.id);
                    return (
                      <td
                        key={v.year}
                        className={
                          (row?.option !== 'none' && row ? 'fn-gold ' : '') + (offset === i ? 'fn-col' : '')
                        }
                      >
                        {row?.source === 'estimated' && i > 0 && '≈'}
                        {row ? fmt(all ? row.salary : row.guaranteed) : '—'}
                        {row?.vest === 'undisclosed' && <small>{row.guaranteed === row.salary ? ' 보장액 미공개' : ' 조기 전환일 미공개'}</small>}
                        {row?.option !== 'none' && row && (
                          <small>
                            {' '}
                            {row.option === 'MO' ? '양측' : row.option}
                            {row.decided === 'exercise' ? '✓' : ''}
                          </small>
                        )}
                        {!!row?.likely && <small> 성과 포함</small>}
                        {row?.option === 'none' && row.guaranteed < row.salary - (row.likely??0) && <small> {row.guaranteed?'부분':'비보장'} {row.vest === 'undisclosed' ? '' : row.vest?.slice(5)}</small>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              {['데드캡', '급여 총액', '샐러리캡', '사치세 기준', '에이프런 산입액', '1차 에이프런', '2차 에이프런'].map(
                (k, j) => (
                  <tr key={k}>
                    <th>{k}</th>
                    {years.map((v) => (
                      <td key={v.year}>
                        {fmt(
                          [
                            v.dead,
                            all ? v.gross : v.committed,
                            v.cba.salaryCap,
                            v.cba.luxuryTax,
                            apron(v),
                            v.cba.firstApron,
                            v.cba.secondApron,
                          ][j]
                        )}
                      </td>
                    ))}
                  </tr>
                )
              )}
            </tfoot>
          </table>
        </div>
        <p>TO　팀 옵션　·　PO　선수 옵션　·　✓　행사 완료　·　부분　마지막 해 일부 보장</p>
      </section>
      <section className="fn-panel">
        <h3>방출 후 잔여 보장액</h3>
        {b.charges.map((c) => (
          <div className="fn-charge" key={c.id}>
            <b>
              {c.name}　{c.reason}
            </b>
            <p>
              {c.amounts
                .map((n, i) => (c.start + i >= year ? c.start + i + '년 ' + formatMoney(n) : ''))
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        ))}
        {!b.charges.length && (
          <p>
            {t.deadCap > 0
              ? '초기 자료의 기존 데드캡은 올해만 반영합니다. ' + t.deadCapNote
              : '잔여 지급 의무가 없습니다.'}
          </p>
        )}
      </section>
    </div>
  );
}
function PlayerDesk({ t, ctx, locked, id, choose }: Props & { id: string; choose: (id: string) => void }) {
  const list = [...t.players].sort(
    (a, b) =>
      Number(!!extensionRules(a, ctx).reason) - Number(!!extensionRules(b, ctx).reason) || b.salary - a.salary
  );
  const [initial] = useState(list[0]?.id);
  const p = list.find((v) => v.id === (id || initial)) ?? list[0];
  if (!p) return null;
  return (
    <section className="fn-panel" id="fn-negotiation">
      <div className="fn-line">
        <h3>계약 검토</h3>
        <select aria-label="계약 협상 선수" value={p.id} onChange={(e) => choose(e.target.value)}>
          {list.map((v) => (
            <option key={v.id} value={v.id}>
              {extensionRules(v, ctx).reason ? '' : '연장 가능 · '}
              {v.name}　{cash(v.salary)}
            </option>
          ))}
        </select>
      </div>
      <ContractForm t={t} ctx={ctx} p={p} locked={locked} key={p.id + '/' + ctx.year} />
    </section>
  );
}

function ContractForm({ t, ctx, p, locked }: Props & { p: Player }) {
  const { extendContract, waivePlayer, playerStats } = useGameStore();
  const r = extensionRules(p, ctx),
    talk = book(t).extensions?.[p.id];
  const [offer, set] = useState<ExtensionOffer>(
    () =>
      talk?.log.at(-1)?.offer ?? {
        salary: Math.min(r.maximum, r.estimate),
        years: Math.min(r.maxYears, 3),
        raise: 0.05,
        option: 'none',
        guarantee: 1,
      }
  );
  const [st, stretch] = useState(false),
    [confirm, ask] = useState(false);
  const error = checkTerms(p, offer, ctx);
  const quote = releaseQuote(p, ctx.year, st,0,ctx.date);
  const adjust = (v: Partial<ExtensionOffer>) => set({ ...offer, ...v });
  const lines = salarySchedule(r.end, offer.years, offer.salary, offer.raise, offer.option, offer.guarantee);
  const next = projectTeam(t, ctx.year, ctx.cba, Math.max(1, r.remaining + 1),ctx.date).at(-1)!;
  const projected = next.gross + offer.salary;
  const stats = playerStats[p.id];
  const active = talk && ctx.date <= talk.expires;
  const signed = talk?.status === 'signed';
  const accepted =
    talk?.status === 'agreed' && active && JSON.stringify(talk.log.at(-1)?.offer) === JSON.stringify(offer);
  const showSign = accepted && !signed;
  const total = lines.reduce((s, v) => s + v.salary, 0);
  return (
    <>
      <div className="fn-player">
        <div>
          <small>
            {p.pos}　/　{p.age}세　·　{stats?.gp ?? 0}경기　·　{p.draft}
          </small>
          <h2>{p.name}</h2>
          <p>
            {p.contract}　·　{r.end}년 만료
          </p>
        </div>
        <div>
          <small>이번 시즌 급여</small>
          <b>{formatMoney(p.salary)}</b>
          <small>에이전트　{agentOf(p)}</small>
        </div>
      </div>
      {r.reason ? (
        <div className="fn-note">
          {signed ? '서명 완료 · ' : ''}
          {r.reason}
        </div>
      ) : (
        <div className="fn-pair">
          <div>
            <h3>{r.rookie ? '신인 스케일' : r.veteran ? '지정 베테랑' : '베테랑'} 연장 조건</h3>
            <p>
              {season(r.end)} 시작　·　상한 {formatMoney(r.maximum)}　·　최대 {r.maxYears}년
            </p>
            <div className="fn-fields">
              <label>
                첫해 연봉 (달러)
                <input
                  id="fn-salary"
                  inputMode="numeric"
                  value={offer.salary ? offer.salary.toLocaleString('en-US') : ''}
                  onChange={(e) =>
                    adjust({
                      salary: Number(e.target.value.replace(/[^0-9]/g, '').slice(0, 10)),
                      escalator: false,
                    })
                  }
                />
              </label>
              <label>
                기간
                <select
                  aria-label="연장 기간"
                  value={offer.years}
                  onChange={(e) =>
                    adjust({ years: +e.target.value, option: +e.target.value === 1 ? 'none' : offer.option })
                  }
                >
                  {Array.from({ length: r.maxYears }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}년
                    </option>
                  ))}
                </select>
              </label>
              <label>
                연간 인상률
                <select
                  value={offer.raise}
                  onChange={(e) => adjust({ raise: Number(e.target.value) as ExtensionOffer['raise'] })}
                >
                  {[0, 0.05, 0.08].map((v) => (
                    <option key={v} value={v}>
                      {Math.round(v * 100)}%
                    </option>
                  ))}
                </select>
              </label>
              <label>
                마지막 해
                <select
                  disabled={offer.years === 1}
                  value={offer.option}
                  onChange={(e) =>
                    adjust({ option: e.target.value as ExtensionOffer['option'], guarantee: 1 })
                  }
                >
                  <option value="none">옵션 없음</option>
                  <option value="PO">선수 옵션</option>
                  <option value="TO">팀 옵션</option>
                </select>
              </label>
              <label>
                마지막 해 보장
                <select
                  disabled={offer.option !== 'none'}
                  value={offer.guarantee}
                  onChange={(e) => adjust({ guarantee: +e.target.value as ExtensionOffer['guarantee'] })}
                >
                  {[1, 0.75, 0.5].map((v) => (
                    <option key={v} value={v}>
                      {offer.option === 'TO' ? '팀 결정' : v * 100 + '%'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {r.rookie && !r.honor && (
              <label className="fn-check">
                <input
                  type="checkbox"
                  checked={!!offer.escalator}
                  onChange={(e) => adjust({ escalator: e.target.checked, salary: r.maximum })}
                />
                수상 조건부 맥스　25% → 30%
              </label>
            )}
            <div className="fn-list">
              <div>
                총액 / 확정 보장액
                <b>
                  {cash(total)} / {cash(lines.reduce((s, v) => s + v.guaranteed, 0))}
                </b>
              </div>
              <div>
                연장 첫해 페이롤<b>{cash(projected)}</b>
              </div>
              <div>
                추가 사치세 예상<b>{delta(levy(projected, next.cba, next.repeat).tax - next.tax)}</b>
              </div>
            </div>
            {error && <p className="fn-red">{error}</p>}
            <div className="fn-actions">
              <button className="btn" onClick={() => adjust({ salary: r.maximum })}>
                허용 상한 입력
              </button>
              <button
                id="fn-propose"
                className="btn btn-primary"
                disabled={locked || !!error || !!(active && talk?.status === 'closed') || !!showSign}
                onClick={() => extendContract(p.id, offer, false)}
              >
                제안 전달
              </button>
              {showSign && (
                <button
                  id="fn-sign"
                  disabled={locked || !!error}
                  className="btn btn-success"
                  onClick={() => extendContract(p.id, offer, true)}
                >
                  합의 조건으로 서명
                </button>
              )}
            </div>
          </div>
          <aside>
            <small>시장 추정 범위</small>
            <h2>
              {cash(r.low)} ~ {cash(r.high)}
            </h2>
            <p>선수의 공개 성적과 나이, 계약 개시 시점의 예상 캡을 바탕으로 계산합니다.</p>
            <h3>에이전트 회신</h3>
            {!talk && (
              <p>첫 제안을 기다리고 있습니다. 기간, 첫해 연봉, 옵션과 보장 조건을 함께 검토합니다.</p>
            )}
            {talk?.log
              .slice()
              .reverse()
              .map((m, i) => (
                <div key={i} className="fn-message">
                  <small>
                    {m.date}　/　{summary(m.offer)}
                  </small>
                  <p>{m.reply}</p>
                </div>
              ))}
            {talk && (
              <small>
                {active ? '유효 기한 ' : '만료된 대화 '}
                {talk.expires}
              </small>
            )}
            {active && talk?.counter && (
              <div className="fn-note">
                <b>수정안</b>
                <p>{summary(talk.counter)}</p>
                <button className="btn" id="fn-counter" onClick={() => set(talk.counter!)}>
                  수정안 불러오기
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
      {p.salarySchedule && (
        <div className="fn-list">
          {salaryLines(p, ctx.year, ctx.date)
            .map((s) => (
              <div key={s.year}>
                <span>
                  {season(s.year)}　{s.option === 'MO' ? '양측 옵션' : s.option !== 'none' ? s.option : ''}
                </span>
                <b>
                  {formatMoney(s.salary)}　<small>보장 {formatMoney(s.guaranteed)}</small>
                </b>
              </div>
            ))}
        </div>
      )}
      {!p.isTwoWay && (
        <details id="fn-cut" onToggle={() => ask(false)}>
          <summary>방출·스트레치 비교</summary>
          <p>일반 방출 시 1월 10일부터 당해 시즌 기본급이 보호됩니다. 개별 계약의 보장일이 더 빠르면 그 날짜를 적용합니다.</p>
          <label className="fn-check">
            <input
              id="fn-stretch"
              type="checkbox"
              checked={st}
              onChange={(e) => {
                stretch(e.target.checked);
                ask(false);
              }}
            />
            스트레치 적용
          </label>
          <p>
            보장 총액 {formatMoney(quote.total)}　·　{quote.amounts.length}시즌 분할　·　이번 시즌 급여 변화{' '}
            {delta((quote.amounts[0] ?? 0) - p.salary)}
          </p>
          <div className="fn-list">
            {quote.amounts.map((a, i) => (
              <div key={i}>
                {season(ctx.year + i)}
                <b>{formatMoney(a)}</b>
              </div>
            ))}
          </div>
          <p>
            해당 선수는 로스터에서 빠집니다. 웨이버 기간에 다른 구단이 기존 계약을 인수하면 남은 지급 의무가
            사라집니다.
          </p>
          <div className="fn-actions">
            {confirm && (
              <button className="btn" onClick={() => ask(false)}>
                취소
              </button>
            )}
            <button
              id="fn-release"
              className="btn btn-danger"
              disabled={locked}
              onClick={() => (confirm ? waivePlayer(p.id, st) : ask(true))}
            >
              {confirm ? p.name + ' 방출 확정' : '방출 검토'}
            </button>
          </div>
        </details>
      )}
    </>
  );
}

const incomeLabels = {
  tickets: '입장권',
  broadcast: '중계권',
  sponsor: '광고·스폰서',
  merch: '상품 판매',
  playoffs: '플레이오프',
};
const costLabels = {
  payroll: '선수 급여·데드캡',
  twoWay: '투웨이',
  tax: '사치세',
  floor: '플로어 미달분',
  staff: '코치·직원 및 해임 보장액',
  operations: '운영비',
  development: '육성·스카우팅',
  affiliate:'산하 G리그 합류 장려금',
  health: '의료·재활',
};
const focusHints = {
  health: '재활 예산을 늘려 피로와 부상 위험을 낮춥니다.',
  academy: '육성 코치의 성장 지원을 강화합니다.',
  balanced: '기본 육성 예산과 재활 인력을 유지합니다.',
  economy: '운영비를 낮추고 육성과 의료 지원을 축소합니다.',
};
function Business({ t, ctx, locked }: Props) {
  const { frontOffice, teams, changeBudget, playoffs } = useGameStore();
  const b = book(t),
    { cba, year } = ctx;
  const [plan, edit] = useState<BudgetPlan>(b.plan);
  const rounds = Math.max(
    0,
    ...(playoffs?.series ?? []).filter((s) => [s.highSeedId, s.lowSeedId].includes(t.id)).map((s) => s.round)
  );
  const projection = forecast(t, teams, year, cba, plan, rounds),
    s = operatingStatement(t, year, cba, plan, rounds);
  const limit = b.approvedPayroll ?? ownerLine(frontOffice?.ownerArchetype, cba);
  const history = b.history;
  return (
    <div id="fn-operating">
      <div className="fn-stats">
        <div>
          예상 수입<b>{cash(projection.revenue)}</b>
          <small>분배금 포함</small>
        </div>
        <div>
          예상 지출<b>{cash(s.cost)}</b>
          <small>플로어 미달분 포함</small>
        </div>
        <div>
          예상 순이익<b className={projection.net >= 0 ? 'fn-green' : 'fn-red'}>{delta(projection.net)}</b>
          <small>재정 등급　{projection.grade}</small>
        </div>
        <div>
          구단주 목표 급여<b>{cash(limit)}</b>
          <small>목표 대비 {delta(t.payroll - limit)}</small>
        </div>
      </div>
      <section className="fn-panel">
        <div className="fn-line">
          <h3>
            운영 방침　<span>{season(year)}</span>
          </h3>
          <small>
            홈 관중 점유율 {projection.crowd}%　·　팬 지지도 {projection.fanSupport}/100
          </small>
        </div>
        <div className="fn-fields">
          <label>
            입장권 가격
            <select
              id="fn-tickets"
              value={plan.tickets}
              onChange={(e) => edit({ ...plan, tickets: e.target.value as BudgetPlan['tickets'] })}
            >
              <option value="value">할인 −14%</option>
              <option value="regular">기본</option>
              <option value="premium">프리미엄 +20%</option>
            </select>
          </label>
          <label>
            운영 예산
            <select
              id="fn-focus"
              value={plan.focus}
              onChange={(e) => edit({ ...plan, focus: e.target.value as BudgetPlan['focus'] })}
            >
              {Object.entries(planNames).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>{focusHints[plan.focus]}　권역 규모와 홈 승률에 따라 입장권 수익이 달라집니다.</p>
        <button
          className="btn btn-primary"
          id="fn-save-budget"
          disabled={locked || (plan.focus === b.plan.focus && plan.tickets === b.plan.tickets)}
          onClick={() => changeBudget(plan)}
        >
          운영 방침 적용
        </button>
      </section>
      <div className="fn-pair">
        <section className="fn-panel">
          <h3>수입</h3>
          <div className="fn-list">
            {Object.entries(s.income).map(([k, n]) => (
              <div key={k}>
                {incomeLabels[k as keyof typeof incomeLabels]}
                <b>{amount(n)}</b>
              </div>
            ))}
            <div>
              사치세 분배<b>{amount(projection.distribution)}</b>
            </div>
          </div>
          <small>비납세 구단에 리그 전체 사치세의 절반을 균등 분배합니다.</small>
        </section>
        <section className="fn-panel">
          <h3>지출</h3>
          <div className="fn-list">
            {Object.entries(s.costs).map(([k, n]) => (
              <div key={k}>
                {costLabels[k as keyof typeof costLabels]}
                <b>{amount(n)}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section id="fn-taxes" className="fn-panel">
        <h3>
          사치세 계산　<span>{isRepeater(t, year) ? '반복 납부' : '일반'}</span>
        </h3>
        <p>
          직전 4시즌 중 3회 이상 납부하면 구간마다 $1당 $2를 추가합니다. 올해 구간 폭은{' '}
          {formatMoney(cba.taxMle)}입니다.
        </p>
        <div className="fn-stats" aria-label="직전 4시즌 사치세">
          {taxHistory(t, year).map(r => (
            <div key={r.year}>
              <small>{season(r.year)}</small>
              <b title={r.tax == null ? undefined : formatMoney(r.tax)}>
                {r.tax == null ? '기록 없음' : r.tax ? cash(r.tax) : '$0'}
              </b>
              <small>{r.reference ? '공개 기록' : r.tax == null ? '자료 없음' : '구단 결산'}</small>
            </div>
          ))}
        </div>
        <div className="fn-list">
          {s.bands.map((v, i) => (
            <div key={i}>
              {i + 1}구간　{formatMoney(v.base)} × {v.rate}
              <b>{formatMoney(v.tax)}</b>
            </div>
          ))}
          {!s.bands.length && (
            <div>
              사치세까지 여유<b>{amount(cba.luxuryTax - t.payroll)}</b>
            </div>
          )}
        </div>
        <h3>시즌 결산</h3>
        <div className="fn-list">
          {history
            .slice()
            .reverse()
            .map((v) => (
              <div key={v.year}>
                <span>
                  {season(v.year)}　{v.grade}　·　사치세 {cash(v.tax)}　·　분배 {cash(v.distribution)}
                </span>
                <b>순이익 {delta(v.net)}</b>
              </div>
            ))}
          {!history.length && <small>첫 드래프트 추첨 전에 시즌 비용과 구단주 평가를 정산합니다.</small>}
        </div>
      </section>
    </div>
  );
}
