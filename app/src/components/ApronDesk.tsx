import { useState } from 'react';
import { ArrowRightLeft, RotateCcw, Info, ShieldCheck } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { projectTeam } from '../engine/financeBook';
import { apronPreview } from '../engine/capPreview';
import { formatMillions, formatMoney } from '../utils/format';
import type { Team } from '../types/game';
import { TeamLogo } from './TeamLogo';
import './apronDesk.css';

type Season = ReturnType<typeof projectTeam>[number];
const label = (year: number) => year + '–' + String(year + 1).slice(-2);
const money = (v: number) => formatMoney(Math.abs(v));
const gap = (v: number) => money(v) + (v < 0 ? ' 초과' : ' 여유');

export function ApronDesk({ team, year }: { team: Team; year: number }) {
  const { teams, cba, currentDate } = useGameStore();
  const [club, selectClub] = useState(team.id);
  const [offset, selectYear] = useState(0);
  const t = teams.find((c) => c.id === club) ?? team;
  const years = projectTeam(t, year, cba, 5, currentDate);
  const options = [...teams].sort((a, b) => a.id.localeCompare(b.id));
  return (
    <div id="ap-desk">
      <div className="ap-tools">
        <div className="ap-club">
          <TeamLogo abbr={t.abbr} />
          <select
            id="ap-club"
            aria-label="급여를 검토할 구단"
            value={t.id}
            onChange={(e) => selectClub(e.target.value)}
          >
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} · {c.name}
                {c.id === team.id ? ' (내 구단)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="ap-years" aria-label="급여 시즌">
          {years.map((v, i) => (
            <button
              key={v.year}
              id={'ap-year-' + i}
              aria-pressed={offset === i}
              onClick={() => selectYear(i)}
            >
              {label(v.year)}
            </button>
          ))}
        </div>
      </div>
      <SeasonPreview key={t.id + '-' + years[offset].year} t={t} row={years[offset]} />
    </div>
  );
}

function SeasonPreview({ t, row }: { t: Team; row: Season }) {
  const market = useGameStore((s) => s.freeAgents);
  const [out, send] = useState(''),
    [input, add] = useState('');
  const limit = 999_999_999;
  const value = Number(input);
  const valid = Number.isSafeInteger(value) && value >= 0 && value <= limit;
  const r = apronPreview(t, row, market, valid ? value : 0, out);
  const applied = !!r.incoming || !!r.outgoing;
  const salaries = [...row.rows].sort((a, b) => b.salary - a.salary);
  const bonus = salaries
    .filter((s) => s.likely || s.unlikely || s.kickerPaid)
    .sort((a, b) => (b.unlikely ?? 0) - (a.unlikely ?? 0));
  const rights = r.current
    ? market.filter((f) => f.prevTeamId === t.id && f.isRfa && f.qoExtended && !f.renounced && f.qoSalary)
    : [];
  const first = row.cba.firstApron,
    second = row.cba.secondApron;
  const issue = r.limit != null && r.projected > r.limit;
  const risk = issue || r.room2 < 0 ? 'high' : r.room1 < 0 ? 'mid' : 'low';
  const band = r.room2 < 0 ? '2차 초과' : r.room1 < 0 ? '1차 초과' : '1차 이하';
  const lower = Math.min(row.cba.salaryCap, Math.floor(Math.min(r.before, r.projected) * 0.95));
  const upper = Math.max(second, r.before, r.projected) * 1.025;
  const scale = (n: number) => Math.max(0, Math.min(100, ((n - lower) * 100) / (upper - lower))) + '%';
  const bounds = [
    { title: '1차 에이프런', n: first, left: r.room1 },
    { title: '2차 에이프런', n: second, left: r.room2 },
  ];
  return (
    <>
      <div className="ap-columns" id="ap-calculator">
        <section className="ap-main" data-risk={risk}>
          <div className="fn-line">
            <span className="ap-eyebrow">
              {t.id}　/　{label(row.year)}　{r.current ? '현재 장부' : '전망'}
            </span>
            <span className="ap-chip">{issue ? '하드캡 초과' : band}</span>
          </div>
          <div className="ap-total">
            <span>{applied ? '변경 후 예상' : '에이프런 산입액'}</span>
            <strong id="ap-total" aria-live="polite">
              {money(r.projected)}
            </strong>
            <small>
              {applied
                ? (r.difference > 0 ? '+' : r.difference < 0 ? '−' : '') +
                  money(r.difference) +
                  ' 변동 · 일반 캡 산입액 ' +
                  money(r.ordinary)
                : r.limit
                  ? (r.hard === '1st' ? '1차' : '2차') + ' 하드캡까지 ' + gap(r.limit - r.projected)
                  : r.current
                    ? '현재 하드캡 없음'
                    : '이월 확정 한도 없음 · 새 계약 미반영'}
            </small>
          </div>
          <div
            className="ap-range"
            role="img"
            aria-label={'1차 에이프런 대비 ' + gap(r.room1) + ', 2차 에이프런 대비 ' + gap(r.room2)}
          >
            <div className="ap-fill" style={{ width: scale(r.projected) }} />
            {bounds.map((b) => (
              <i key={b.title} style={{ left: scale(b.n) }} />
            ))}
            {applied && <em style={{ left: scale(r.before) }} />}
            <b style={{ left: scale(r.projected) }} />
          </div>
          <div className="ap-bounds">
            {bounds.map((b, i) => (
              <div key={b.n}>
                <span>
                  {b.title}
                  {r.limit === b.n ? ' · 하드캡' : ''}
                </span>
                <strong id={'ap-room' + (i + 1)} className={b.left < 0 ? 'fn-red' : 'fn-green'}>
                  {gap(b.left)}
                </strong>
                <small>{money(b.n)}</small>
              </div>
            ))}
          </div>
          <div className="ap-equation">
            <span>
              일반 캡 산입액<b>{money(row.gross)}</b>
            </span>
            <span>
              ＋ 별도 성과 보너스<b id="ap-extra">{money(r.extra)}</b>
            </span>
            <span>
              ＋ 미체결 QO<b>{money(r.qo)}</b>
            </span>
            <span>
              현재 합계<b>{money(r.before)}</b>
            </span>
          </div>
        </section>
        <section className="fn-panel ap-what">
          <div className="fn-line">
            <h3>
              <ArrowRightLeft size={16} /> 영입과 송출 가정
            </h3>
            <button
              id="ap-reset"
              onClick={() => {
                send('');
                add('');
              }}
              disabled={!applied && !input}
            >
              <RotateCcw size={13} />
              초기화
            </button>
          </div>
          <label>
            보낼 선수
            <select id="ap-exit" value={out} onChange={(e) => send(e.target.value)}>
              <option value="">송출 없음</option>
              {salaries.map((s) => (
                <option key={s.p.id} value={s.p.id}>
                  {s.p.name} · {formatMillions(s.salary)}
                </option>
              ))}
            </select>
          </label>
          <label>
            받을 연봉 <span>미국 달러</span>
            <input
              id="ap-receive"
              autoComplete="off"
              type="text"
              inputMode="numeric"
              placeholder="0"
              maxLength={13}
              aria-invalid={!valid}
              value={input}
              onChange={(e) => add(e.target.value.replace(/[$,\s]/g, ''))}
            />
          </label>
          {!valid && (
            <small role="alert" className="fn-red">
              0~999,999,999 사이의 정수로 입력하세요.
            </small>
          )}
          <div className="ap-samples">
            {[
              ['최저액', row.cba.vetMinCapHit],
              ['납세 MLE', row.cba.taxMle],
              ['비납세 MLE', row.cba.nonTaxMle],
            ].map(([key, n]) => (
              <button key={n} aria-pressed={value === n} onClick={() => add(String(n))}>
                {key}
              </button>
            ))}
          </div>
          <div className="ap-ledger">
            <span>송출로 빠지는 금액</span>
            <strong id="ap-outgoing">{money(r.outgoing)}</strong>
            <span>받는 금액</span>
            <strong>{money(r.incoming)}</strong>
          </div>
          <p>
            <Info size={14} />
            금액만 비교합니다. 새 보너스, 예외 사용 자격과 트레이드 성립 여부는 실제 제안에서 확인하세요.
            저장은 바뀌지 않습니다.
          </p>
        </section>
      </div>
      <section className="fn-panel" id="ap-bonuses">
        <div className="fn-line">
          <h3>
            <ShieldCheck size={17} /> 성과 보너스와 이적 보너스　<span>{bonus.length}명</span>
          </h3>
          <small>기존 계약 기준 · 미확정 옵션 포함</small>
        </div>
        <p>
          {r.likely
            ? '달성 가능성이 높은 성과 보너스 ' + money(r.likely) + '는 일반 캡에 이미 포함됩니다. '
            : ''}
          {r.extra
            ? '달성 가능성이 낮은 성과 보너스 ' + money(r.extra) + '는 에이프런에만 더합니다. '
            : '에이프런에 추가할 성과 보너스가 없습니다. '}
          {bonus.some((s) => s.kickerPaid) ? '이적 보너스는 과거 지급 내역이며 다시 더하지 않습니다.' : ''}
        </p>
        {!!bonus.length && (
          <div className="ap-items">
            <div className="ap-row ap-label">
              <span>선수</span>
              <span>일반 캡</span>
              <span>그중 성과 보너스</span>
              <span>별도 성과 보너스</span>
              <span>에이프런</span>
            </div>
            {bonus.map((s) => (
              <div className="ap-row" data-player={s.p.id} key={s.p.id}>
                <span>
                  <strong>{s.p.name}</strong>
                  {!!s.kickerPaid && <small>이적 보너스 기록　{money(s.kickerPaid)}</small>}
                </span>
                <span data-title="일반 캡">{money(s.salary)}</span>
                <span data-title="그중 성과 보너스">{s.likely ? money(s.likely) : '—'}</span>
                <span data-title="별도 성과 보너스" className={s.unlikely ? 'fn-gold' : ''}>
                  {s.unlikely ? money(s.unlikely) : '—'}
                </span>
                <span data-title="에이프런">
                  <strong>{money(s.salary + (s.unlikely ?? 0))}</strong>
                </span>
              </div>
            ))}
          </div>
        )}
        {!!rights.length && (
          <div className="fn-list">
            {rights.map((f) => (
              <div key={f.id}>
                <span>{f.name}　·　미체결 QO</span>
                <b>{money(f.qoSalary!)}</b>
              </div>
            ))}
          </div>
        )}
        <small>
          CBA 제7조 §2(e)·§3(d)　/　성과 분류는 개막 계약표 기준입니다. 장래 시즌의 캡은 연 7% 인상
          가정입니다. 아직 체결하지 않은 계약과 다음 해의 QO는 포함하지 않습니다.
        </small>
      </section>
    </>
  );
}
