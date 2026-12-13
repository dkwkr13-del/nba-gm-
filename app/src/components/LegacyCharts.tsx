import { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Crown,
  Medal,
  UsersRound,
} from 'lucide-react';
import type { DraftArchive, SeasonHistoryRecord } from '../types/game';
import type { SeasonReport, OutcomeBand } from '../engine/seasonReport';
import { useGameStore } from '../store/gameStore';
import { formatMillionsShort } from '../utils/format';
import { LeagueInjuries } from './MedicalWatch';
import { TeamLogo } from './TeamLogo';
import './legacyCharts.css';

const fmt = (v: number | undefined, digits = 1) => (v === undefined ? '—' : v.toFixed(digits));
const pct = (n: number, total: number) => (total ? Math.round((100 * n) / total) + '%' : '—');

type Finished = SeasonHistoryRecord & { league: SeasonReport };
type Metric = {
  label: string;
  name: string;
  unit: string;
  value: (r: SeasonReport) => number | undefined;
  digits?: number;
};
const metrics: Metric[] = [
  { label: '득점', name: '팀 경기당 득점', unit: '점', value: (r) => r.points },
  { label: '페이스', name: '48분당 공격권', unit: '회', value: (r) => r.pace },
  { label: '3점', name: '야투 중 3점 시도', unit: '%', value: (r) => r.threeRate },
  { label: '급여', name: '평균 급여 / 샐러리 캡', unit: '%', value: (r) => r.paid },
  { label: '부상', name: '구단당 부상·질병 결장', unit: '경기', value: (r) => r.medical?.absent },
  { label: '스타', name: 'OVR 90 이상 선수', unit: '명', value: (r) => r.stars, digits: 0 },
  { label: '접전', name: '5점 차 이내 경기 비율', unit: '%', value: (r) => (100 * r.close) / r.count },
];
const seasonLabel = (year: number) => year + '–' + String(year + 1).slice(-2);

function Trend({
  seasons,
  index,
  metric,
  select,
}: {
  seasons: Finished[];
  index: number;
  metric: Metric;
  select: (i: number) => void;
}) {
  const start = Math.max(0, Math.min(index - 6, seasons.length - 12));
  const visible = seasons.slice(start, start + 12);
  const data = visible.map((s) => metric.value(s.league));
  const values = data.filter((x): x is number => x !== undefined);
  if (!values.length) return <div className="lc-empty">이 기간에 집계된 기록이 없습니다.</div>;
  const hi = Math.max(...values),
    lo = Math.min(...values);
  const step = Math.max(metric.digits === 0 ? 1 : 0.1, Math.ceil(((hi - lo) * 10) / 4) / 10);
  const mid = (hi + lo) / 2;
  const point = (i: number, v: number) => ({
    x: visible.length === 1 ? 50 : (i * 100) / (visible.length - 1),
    y: 50 - (20 * (v - mid)) / step,
  });
  // 누락된 시즌의 전후 값을 직선으로 이어 잘못된 기록을 만들지 않는다.
  const lines: { x: number; y: number }[][] = [];
  data.forEach((v, i) => {
    if (v === undefined) return;
    if (!i || data[i - 1] === undefined) lines.push([]);
    lines.at(-1)!.push(point(i, v));
  });
  return (
    <div className="lc-plot" role="group" aria-label={metric.name + ' 변화'}>
      {[2, 1, 0, -1, -2].map((delta) => (
        <span key={delta} className="lc-gridline" style={{ top: 50 - delta * 20 + '%' }}>
          <span>{fmt(mid + delta * step, 1)}</span>
        </span>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="lc-blue" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#38bdf8" stopOpacity=".31" />
            <stop offset="1" stopColor="#38bdf8" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {lines.map((line) => {
          const coords = line.map((p) => p.x + ',' + p.y).join(' ');
          return (
            <g key={line[0].x}>
              <polygon
                points={line[0].x + ',100 ' + coords + ' ' + line.at(-1)!.x + ',100'}
                fill="url(#lc-blue)"
              />
              <polyline
                points={coords}
                fill="none"
                stroke="#59cfff"
                strokeWidth={2.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
      {visible.map((s, i) => {
        const n = data[i],
          selected = index === start + i,
          pos = point(i, n ?? mid);
        const title =
          s.season +
          ' · ' +
          metric.name +
          ' ' +
          (n === undefined ? '미집계' : fmt(n, metric.digits) + metric.unit);
        return (
          <button
            type="button"
            key={s.seasonStartYear}
            disabled={n === undefined}
            className="lc-point"
            style={{ left: pos.x + '%', width: Math.min(17, 100 / visible.length) + '%' }}
            aria-pressed={selected}
            aria-label={title}
            title={title}
            onClick={() => select(start + i)}
          >
            {n !== undefined && <i style={{ top: pos.y + '%' }} />}
            <span>{s.seasonStartYear + 1}</span>
          </button>
        );
      })}
    </div>
  );
}

type TeamStat = SeasonReport['teams'][number];
const sorters: { key: keyof TeamStat; label: string }[] = [
  { key: 'id', label: '구단' },
  { key: 'wins', label: '승' },
  { key: 'score', label: '득점' },
  { key: 'against', label: '실점' },
  { key: 'spend', label: '급여 / 캡' },
  { key: 'absent', label: '결장' },
];
function LeagueTeams({ s }: { s: Finished }) {
  const [key, setKey] = useState<keyof TeamStat>('wins');
  const [asc, setAsc] = useState(false);
  const list = [...s.league.teams].sort((a, b) => {
    const x = a[key],
      y = b[key];
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined);
    return (
      (asc ? 1 : -1) * (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y)) ||
      a.id.localeCompare(b.id)
    );
  });
  return (
    <section className="lc-box">
      <div className="lc-row">
        <h4>
          <BarChart3 /> 구단 비교
        </h4>
        <span>정규시즌 · {list.length}팀</span>
      </div>
      <div className="lc-scroll" tabIndex={0} aria-label="구단별 성적 및 급여">
        <table className="lc-table">
          <thead>
            <tr>
              {sorters.map((c) => (
                <th key={c.key} aria-sort={key === c.key ? (asc ? 'ascending' : 'descending') : 'none'}>
                  <button
                    type="button"
                    onClick={() => {
                      setAsc(
                        c.key === key ? !asc : c.key === 'id' || c.key === 'against' || c.key === 'absent'
                      );
                      setKey(c.key);
                    }}
                  >
                    {c.label}
                    {c.key === key && (asc ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id} className={t.id === s.userTeamId ? 'lc-us' : ''}>
                <td>
                  <span className="lc-team">
                    <TeamLogo abbr={t.id} />
                    {t.id}
                    {s.championId === t.id ? <Crown size={14} /> : null}
                    {t.id === s.userTeamId && <em>내 팀</em>}
                  </span>
                </td>
                <td>{t.wins}</td>
                <td>{fmt(t.score)}</td>
                <td>{fmt(t.against)}</td>
                <td>{fmt(t.spend)}%</td>
                <td>{fmt(t.absent, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span className="lc-note">
        득점·실점은 경기당 평균입니다. 결장은 선수별 정규시즌 부상·질병 결장 횟수의 합입니다.
      </span>
    </section>
  );
}

function Retirements({ s }: { s: Finished }) {
  const exits = [...(s.retirements ?? [])].sort((a, b) => b.ovr - a.ovr);
  return (
    <section className="lc-box">
      <div className="lc-row">
        <h4>
          <UsersRound /> 은퇴 선수
        </h4>
        <span>
          {s.retirements
            ? exits.length + '명 · 부상 은퇴 ' + exits.filter((v) => v.medical).length + '명'
            : '미집계'}
        </span>
      </div>
      {s.retirements ? (
        <div className="lc-exits">
          {exits.map((p) => (
            <div className="lc-exit" key={p.id}>
              <strong>{p.ovr}</strong>
              <div>
                <b>{p.name}</b>
                <span>
                  {p.teamId || 'FA'} · {p.age !== undefined ? p.age + '세' : '나이 미상'}
                </span>
              </div>
              {p.medical && <em>부상</em>}
            </div>
          ))}
          {!exits.length && <span>기록된 은퇴 선수가 없습니다.</span>}
        </div>
      ) : (
        <div className="lc-empty">오프시즌 계약 정산 후 공개됩니다.</div>
      )}
      <span className="lc-note">
        은퇴 시점의 OVR 순으로 표시합니다. 미계약 상태로 시장을 떠난 선수는 제외합니다.
      </span>
    </section>
  );
}

export function SeasonCharts() {
  const history = useGameStore((st) => st.seasonHistory);
  const [year, setYear] = useState<number>();
  const [mode, setMode] = useState(0);
  const seasons = history
    .filter((s): s is Finished => !!s.league)
    .sort((a, b) => a.seasonStartYear - b.seasonStartYear);
  if (!seasons.length)
    return (
      <section className="lc lc-box lc-empty" id="league-trends">
        <Activity size={30} />
        <b>첫 시즌이 끝나면 리그 기록이 열립니다.</b>파이널 종료 후 경기, 재정, 부상과 선수 구성을 시즌별로
        비교할 수 있습니다. 이전 세이브에 기록이 없는 시즌은 제외됩니다.
      </section>
    );
  const selected = seasons.find((s) => s.seasonStartYear === year) ?? seasons.at(-1)!;
  const i = seasons.indexOf(selected);
  const select = (n: number) => setYear(seasons[n].seasonStartYear);
  const r = selected.league,
    metric = metrics[mode];
  const current = metric.value(r),
    prev =
      seasons[i - 1]?.seasonStartYear === selected.seasonStartYear - 1
        ? metric.value(seasons[i - 1].league)
        : undefined;
  const delta =
    prev !== undefined && current !== undefined ? +(current - prev).toFixed(metric.digits ?? 1) : undefined;
  const crowns = new Set(
    seasons
      .slice(0, i + 1)
      .map((s) => s.championId)
      .filter(Boolean)
  ).size;
  const teams = r.teams;
  const mine = teams.find((t) => t.id === selected.userTeamId);
  return (
    <article className="lc" id="league-trends">
      <div className="lc-row lc-top">
        <div>
          <div className="lc-kicker">
            <Activity /> 시즌 기록　/　{seasons.length}시즌
          </div>
          <h3>리그 추이</h3>
        </div>
        <div className="lc-switch">
          <button type="button" aria-label="이전 시즌" disabled={i === 0} onClick={() => select(i - 1)}>
            <ChevronLeft size={16} />
          </button>
          <select
            aria-label="비교 시즌"
            value={selected.seasonStartYear}
            onChange={(e) => setYear(+e.target.value)}
          >
            {[...seasons].reverse().map((s) => (
              <option value={s.seasonStartYear} key={s.seasonStartYear}>
                {seasonLabel(s.seasonStartYear)}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="다음 시즌"
            disabled={i === seasons.length - 1}
            onClick={() => select(i + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="lc-layout">
        <section className="lc-box lc-timeline">
          <div className="lc-switch" role="group" aria-label="추이 지표">
            {metrics.map((m, n) => (
              <button type="button" key={m.label} aria-pressed={mode === n} onClick={() => setMode(n)}>
                {m.label}
              </button>
            ))}
          </div>
          <div className="lc-row lc-now" aria-live="polite">
            <div>
              <span>{metric.name}</span>
              <div className="lc-value">
                {fmt(current, metric.digits)}
                {current !== undefined && <span>{metric.unit}</span>}
              </div>
            </div>
            <div>
              <b>{selected.seasonStartYear + 1}년 종료</b>
              {delta !== undefined && (
                <span>
                  전년 대비 {delta > 0 ? '+' : ''}
                  {delta}
                  {metric.unit === '%' ? '%p' : metric.unit}
                </span>
              )}
            </div>
          </div>
          <Trend seasons={seasons} metric={metric} index={i} select={select} />
          <span className="lc-note">
            점 또는 연도를 눌러 시즌을 선택하세요. 가로축은 시즌 종료 연도입니다.
          </span>
        </section>
        <section className="lc-box lc-champion">
          <div className="lc-row">
            <h4>
              <Crown /> {selected.seasonStartYear + 1} 파이널 우승
            </h4>
            <span>
              {i + 1}시즌 · {crowns}개 우승팀
            </span>
          </div>
          <div className="lc-winner">
            {selected.championId && <TeamLogo abbr={selected.championId} />}
            <div>
              <b>{selected.championName}</b>
              <span>파이널 MVP　{selected.finalsMvp?.name ?? '—'}</span>
            </div>
          </div>
          <dl className="lc-stats">
            <div>
              <dt>정규시즌</dt>
              <dd>{r.count.toLocaleString()}경기</dd>
            </div>
            <div>
              <dt>연장전</dt>
              <dd>{fmt(r.overtime, 0)}경기</dd>
            </div>
            <div>
              <dt>5점 차 이내</dt>
              <dd>{pct(r.close, r.count)}</dd>
            </div>
            <div>
              <dt>20점 차 이상</dt>
              <dd>{pct(r.blowout, r.count)}</dd>
            </div>
            <div>
              <dt>최고 승수</dt>
              <dd>{Math.max(...teams.map((t) => t.wins))}승</dd>
            </div>
            <div>
              <dt>최저 승수</dt>
              <dd>{Math.min(...teams.map((t) => t.wins))}승</dd>
            </div>
          </dl>
          {mine && (
            <div className="lc-mine">
              <span>
                <TeamLogo abbr={mine.id} />
                {mine.id} · 내 팀
              </span>
              <b>
                {mine.wins}승　{fmt(mine.score - mine.against)}점 득실
              </b>
            </div>
          )}
        </section>
      </div>
      <div className="lc-facts">
        {[
          ['공격 효율', fmt(r.offense), '야투 ' + fmt(r.fg) + '% · TS ' + fmt(r.ts) + '%'],
          ['평균 급여', fmt(r.paid) + '%', '사치세 ' + r.taxed + '팀 · 2차 초과 ' + r.apron + '팀'],
          ['평균 연령', fmt(r.age) + '세', '24세 이하 ' + r.young + '명 · 35세 이상 ' + r.vets + '명'],
          [
            '구단당 결장',
            fmt(r.medical?.absent) + (r.medical ? '경기' : ''),
            r.medical
              ? '시즌 아웃 ' + r.medical.major + '건 · 재발 ' + r.medical.recurring + '건'
              : '의무 기록 없음',
          ],
        ].map(([l, v, d]) => (
          <div key={l}>
            <span>{l}</span>
            <b>{v}</b>
            <span>{d}</span>
          </div>
        ))}
      </div>
      {metric.label === '부상' && (
        <LeagueInjuries year={selected.seasonStartYear} sites={r.medical?.sites} />
      )}
      <div className="lc-layout">
        <LeagueTeams s={selected} />
        <Retirements s={selected} />
      </div>
      <details className="lc-box lc-detail">
        <summary>슈팅 및 경기당 세부 기록</summary>
        <dl className="lc-stats">
          {[
            ['야투 시도', fmt(r.fga)],
            ['3점 시도', fmt(r.tpa)],
            ['자유투 시도', fmt(r.fta)],
            ['3점 성공률', fmt(r.threePct) + '%'],
            ['자유투 성공률', fmt(r.ft) + '%'],
            ['유효 야투율', fmt(r.efg) + '%'],
            ['리바운드', fmt(r.reb)],
            ['어시스트', fmt(r.ast)],
            ['스틸', fmt(r.stl)],
            ['블록', fmt(r.blk)],
            ['턴오버', fmt(r.tov)],
            ['평균 연봉', formatMillionsShort(r.averageSalary)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <span className="lc-note">
          공격 효율은 100회 공격권당 득점, 평균 급여는 캡 대비 구단 지출, 평균 연봉은 정규 계약 선수
          기준입니다. 이전 세이브에 없는 기록은 — 로 표시합니다.
        </span>
      </details>
    </article>
  );
}

const outcomes = [
  {
    key: 'active',
    label: '계약 유지',
    note: '선택한 시점에 어느 구단이든 정규 또는 투웨이 계약이 있으면 집계합니다. FA와 해외 보유권은 제외합니다.',
  },
  { key: 'debut', label: 'NBA 데뷔', note: '선택한 시점까지 정규시즌에 한 경기 이상 출전한 선수입니다.' },
  {
    key: 'rotation',
    label: '로테이션 진입',
    note: '한 시즌에 30경기 이상 출전하고 경기당 평균 15분 이상을 뛴 적이 있는 선수입니다.',
  },
  {
    key: 'stars',
    label: '올스타',
    note: '올스타 선정 경험이 있는 선수입니다. 여러 차례 선정되어도 한 명으로 셉니다.',
  },
] as const;
function total(bands: OutcomeBand[], key: 'n' | 'active' | 'standard' | 'debut' | 'stars' | 'retired') {
  return bands.reduce((sum, b) => sum + b[key], 0);
}
export function ClassReview({ archive }: { archive: DraftArchive }) {
  const [year, setYear] = useState<number>();
  const [view, setView] = useState(0);
  const available = (archive.reviews ?? []).filter((r) => r.bands?.length).sort((a, b) => b.year - a.year);
  const chosen = available.find((r) => r.year === year) ?? available[0];
  if (!chosen?.bands?.length) return null;
  const bands = chosen.bands;
  const picked = bands.filter((b) => b.lo <= 60),
    free = bands.find((b) => b.lo === 61);
  const n = total(picked, 'n'),
    active = total(picked, 'active');
  const m = outcomes[view];
  return (
    <section className="lc lc-cohort" id="cohort-review">
      <div className="lc-row lc-top">
        <div>
          <div className="lc-kicker">
            <Medal /> {archive.year} 드래프트　/　{archive.year + chosen.year} 캠프
          </div>
          <h3>{chosen.year}년 후 지명 성과</h3>
        </div>
        <div className="lc-switch" role="group" aria-label="재평가 시점">
          {[1, 3, 5, 10].map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={chosen.year === t}
              disabled={!available.some((v) => v.year === t)}
              onClick={() => setYear(t)}
            >
              {t}년 후
            </button>
          ))}
        </div>
      </div>
      <div className="lc-facts">
        <div>
          <span>지명자 중 계약 보유</span>
          <b>
            {active} / {n}명
          </b>
          <span>
            정규 {total(picked, 'standard')}명 · 투웨이 {active - total(picked, 'standard')}명
          </span>
        </div>
        <div>
          <span>지명자 NBA 데뷔</span>
          <b>{total(picked, 'debut')}명</b>
          <span>정규시즌 출전 경험</span>
        </div>
        <div>
          <span>지명자 올스타</span>
          <b>{total(picked, 'stars')}명</b>
          <span>은퇴 기록 {total(picked, 'retired')}명</span>
        </div>
        <div>
          <span>미지명자 중 계약 보유</span>
          <b>{free ? free.active + ' / ' + free.n + '명' : '—'}</b>
          <span>{free ? 'NBA 데뷔 ' + free.debut + '명' : '이전 기록 없음'}</span>
        </div>
      </div>
      <section className="lc-box">
        <div className="lc-row">
          <h4>
            <BarChart3 /> 순위별 비율
          </h4>
          <div className="lc-switch" role="group" aria-label="지명 성과 지표">
            {outcomes.map((o, i) => (
              <button type="button" key={o.key} aria-pressed={view === i} onClick={() => setView(i)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="lc-bars">
          {bands.map((b) => {
            const value = b[m.key];
            const left = m.key === 'active' ? b.standard : (value ?? 0);
            return (
              <div className="lc-bar" key={b.lo} data-udfa={b.lo === 61}>
                <b>{b.label}</b>
                <span className="lc-track" aria-hidden="true">
                  <i style={{ width: (left * 100) / b.n + '%' }} />
                  {m.key === 'active' && <i style={{ width: ((b.active - b.standard) * 100) / b.n + '%' }} />}
                </span>
                <strong>{value === undefined ? '—' : pct(value, b.n)}</strong>
                <span>{value === undefined ? '미집계' : value + ' / ' + b.n + '명'}</span>
              </div>
            );
          })}
        </div>
        {m.key === 'active' && (
          <div className="lc-key">
            <span>정규</span>
            <span>투웨이</span>
          </div>
        )}
        <span className="lc-note">{m.note} 미지명자에는 초청을 받지 못한 후보도 포함됩니다.</span>
      </section>
      <section className="lc-box">
        <div className="lc-row">
          <h4>
            <Clock3 /> 누적 출전과 계약
          </h4>
          <span>지명 이후 {chosen.year}시즌</span>
        </div>
        <div tabIndex={0} aria-label="순위별 성적과 계약 표" className="lc-scroll">
          <table className="lc-table">
            <thead>
              <tr>
                {[
                  '드래프트',
                  '평균 경기',
                  '분 / 경기',
                  '평균 결장',
                  '정규 계약',
                  '투웨이',
                  '평균 연봉',
                  '은퇴',
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bands.map((b) => (
                <tr key={b.lo}>
                  <td>{b.label}</td>
                  <td>{fmt(b.avgGp)}</td>
                  <td>{fmt(b.mpg)}</td>
                  <td>{fmt(b.missed)}</td>
                  <td>{b.standard}명</td>
                  <td>{b.active - b.standard}명</td>
                  <td>{b.salary === undefined ? '—' : formatMillionsShort(b.salary)}</td>
                  <td>{b.retired}명</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="lc-note">
          경기와 결장은 구간 전체의 선수당 누적 평균입니다. 출전 시간은 출장 경기 기준, 연봉은 해당 캠프의
          계약 보유자 기준입니다. 기록이 없으면 — 로 표시합니다.
        </span>
      </section>
    </section>
  );
}
