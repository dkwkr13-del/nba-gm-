import { useState, useRef, useMemo } from 'react';
import { Activity, ArrowRight, Binoculars, ChevronsRight, Globe2, Search, Star, Trophy } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { ScoutingState, ScoutObservation } from '../types/game';
import { journeyIndex, proStatus, type Journey } from '../engine/prospectJourney';
import {
  draftIndex,
  listAppearance,
  scenarios,
  resultLabel,
  archivePage,
  type Appearance,
  type Outcome,
} from '../engine/prospectArchive';
import { competitions, leagueCodes, type Stats } from '../engine/prospectGames';
import {
  seasonView,
  stageText,
  type ProspectWorld,
  type SeasonView,
  type Amateur,
} from '../engine/prospectWorld';
import { dispatchBlock, getScoutTripDays } from '../engine/scoutingEngine';
import { TRIP_COST, TRIP_BUDGET, scoutTraits } from '../engine/draftIntel';
import { formatMoney } from '../utils/format';
import { overseasNote } from './overseasNote';
import { WorldLeagues, ClubMark } from './WorldLeagues';
import './prospectWorld.css';

type Mode = 'people' | 'leagues' | 'events';
type Props = { s: ScoutingState; w: ProspectWorld; open: (id: string) => void };
const average = (val: number, count: number) => (count ? (val / count).toFixed(1) : '–');
const percent = (made: number, tried: number) => (tried ? ((100 * made) / tried).toFixed(1) + '%' : '–');
const yearName = (y: number) => y - 1 + '–' + String(y).slice(-2);
const val = (n: number, d: number) => (d ? n / d : 0);
const range = (x: number, e: number) =>
  Math.max(35, Math.floor(x - e)) + '–' + Math.min(99, Math.ceil(x + e));

function ScoutNote({ v }: { v: ScoutObservation }) {
  const areas = { off: '공격', def: '수비', sht: '슛', ply: '패스', ath: '운동', iq: '판단' };
  const ranked = Object.keys(areas) as (keyof typeof areas)[];
  ranked.sort((a, b) => v.ratings[b] - v.ratings[a]);
  return (
    <div className="pw-observed">
      <span>
        <strong>{v.name}</strong> · {v.date} · 현장 {v.games}경기
      </span>
      <span className="pw-reading">
        현재 {range(v.current, v.currentError)} <i /> 성장 예상 {range(v.ceiling, v.ceilingError)}
      </span>
      <small>
        강점 {areas[ranked[0]]} · 보완 {areas[ranked.at(-1)!]}　{v.method}
      </small>
    </div>
  );
}
function VisitCard({ row, caption }: { row: SeasonView; caption: string }) {
  const observations = [...(row.visits ?? []), ...(row.workout ? [row.workout] : [])].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  return (
    <section className="pw-opinion">
      <h4>
        {caption} <small>{yearName(row.year)}</small>
      </h4>
      {!observations.length ? (
        <p>
          {row.stage === 'rights'
            ? (row.destination ?? '지명 뒤 해외 잔류') +
              ' · ' +
              row.stats.gp +
              '경기 출전 · ' +
              row.stats.missed +
              '경기 결장'
            : '관찰 전 · 공개 경기 기록만 확인할 수 있습니다.'}
        </p>
      ) : (
        <>
          <ScoutNote v={observations[0]} />
          {observations.length > 1 && (
            <details>
              <summary>그 외 관찰 {observations.length - 1}건</summary>
              {observations.slice(1).map((v, i) => (
                <ScoutNote key={i} v={v} />
              ))}
            </details>
          )}
          {row.interview && <p>{row.interview}</p>}
        </>
      )}
    </section>
  );
}
function Measures({ rows }: { rows: SeasonView[] }) {
  const lines: [string, (r: Stats) => number, string][] = [
    ['득점', (r) => val(r.pts, r.gp), '점'],
    ['리바운드', (r) => val(r.reb, r.gp), '개'],
    ['도움', (r) => val(r.ast, r.gp), '개'],
    ['야투', (r) => 100 * val(r.fgm, r.fga), '%'],
    ['3점', (r) => 100 * val(r.three, r.tpa), '%'],
  ];
  return (
    <section className="pw-measures">
      <header className="pw-flex">
        <h4>시즌별 경기력</h4>
        <div className="pw-legend">
          {rows.map((r) => (
            <span key={r.year}>
              {yearName(r.year)} · {r.stats.gp}경기
            </span>
          ))}
        </div>
      </header>
      {lines.map(([label, f, unit]) => {
        const max = Math.max(unit === '%' ? 65 : 1, ...rows.map((r) => f(r.stats)));
        return (
          <div className="pw-metric" key={label}>
            <small>{label}</small>
            <div>
              {rows.map((r) => {
                const b = r.stats,
                  shown = label === '3점' ? b.tpa : label === '야투' ? b.fga : b.gp;
                return (
                  <div className="pw-track" key={r.year} title={yearName(r.year) + ' ' + label}>
                    <span style={{ width: (f(b) / max) * 100 + '%' }} />
                    <b>{shown ? f(b).toFixed(1) + unit : '–'}</b>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}
function Dispatch({ a, s }: { a: Amateur; s: ScoutingState }) {
  const { offseason, currentDate, assignScout, cancelScout } = useGameStore();
  const [selected, set] = useState('');
  const rep = s.reports[a.player.id];
  if (offseason || !rep) return null;
  const active = s.staff.find((v) => v.assignedProspectId === a.player.id);
  if (active)
    return (
      <div className="pw-action">
        <Binoculars size={16} />
        <b>
          {active.name} 파견 중 · {active.completeDate} 보고 예정
        </b>
        <button className="pw-minor" onClick={() => cancelScout(active.id)}>
          파견 취소
        </button>
      </div>
    );
  const staff = [...s.staff].sort(
    (x, y) =>
      Number(!!x.assignedProspectId) - Number(!!y.assignedProspectId) ||
      Number(x.region !== rep.region) - Number(y.region !== rep.region)
  );
  const person = s.staff.find((v) => v.id === selected) ?? staff[0];
  const blocked = dispatchBlock(s, person, rep, currentDate);
  return (
    <div className="pw-action">
      <select aria-label="담당 스카우트" value={person.id} onChange={(e) => set(e.target.value)}>
        {staff.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name} · {v.region === 'domestic' ? '미국' : '해외'} {scoutTraits(v).years}년
            {v.assignedProspectId ? ' · 파견 중' : ''}
          </option>
        ))}
      </select>
      <small>
        {blocked ||
          (rep.stage === 'media' ? getScoutTripDays(person.region, rep.region) : 7) +
            '일 · ' +
            formatMoney(TRIP_COST) +
            ' / 잔여 ' +
            formatMoney((s.tripBudget ?? TRIP_BUDGET) - (s.tripSpent ?? 0))}
      </small>
      <button
        disabled={!!blocked}
        className="pw-primary"
        id="pw-assign"
        onClick={() => assignScout(person.id, a.player.id)}
      >
        <Binoculars size={16} />
        {rep.stage === 'media' ? '스카우트 파견' : '추가 파견'}
      </button>
    </div>
  );
}
function ProRecord({ pro }: { pro?: Journey }) {
  const [expanded, setExpanded] = useState(false);
  if (!pro) return <p id="pw-pro">거취 미확인 · 아직 연결된 프로 기록이 없습니다.</p>;
  const { gp, points, club, affiliate, seasons, foreign } = pro;
  const rows = expanded ? seasons : seasons.slice(0, 3);
  return (
    <section id="pw-pro" aria-label="프로 진로">
      <header className="pw-flex">
        <h4>
          프로 진로　
          <strong>
            {club && club + ' · '}
            {proStatus[pro.status]} {pro.retired}
          </strong>
        </h4>
        <small>
          {gp ? (
            <>
              NBA 통산 <b>{gp.toLocaleString('ko-KR')}경기</b>　평균 <b>{average(points, gp)}점</b>
            </>
          ) : (
            'NBA 출전 전'
          )}
          {pro.rings > 0 && '　우승 ' + pro.rings + '회'}
          {pro.allStar > 0 && '　올스타 ' + pro.allStar + '회'}
        </small>
      </header>
      {rows.length > 0 && (
        <>
          <div className="pw-pro-line pw-pro-head" aria-hidden="true">
            <span>정규 시즌</span>
            <span>출전</span>
            <span>평균 시간</span>
            <span>평균 기록</span>
          </div>
          {rows.map((r) => (
            <div key={r.year} className="pw-pro-line">
              <span>
                <b>
                  {yearName(r.year + 1)}
                  {r.live && ' · 현재'}
                </b>
                <small>{r.teams.join(' → ')}</small>
              </span>
              <span>
                {r.gp}경기{r.starts !== undefined && <small>선발 {r.starts}회</small>}
              </span>
              <span>
                {average(r.minutes, r.gp)}분
                <i>
                  <em style={{ width: Math.min(100, (100 * r.minutes) / r.gp / 48) + '%' }} />
                </i>
              </span>
              <span>
                <b>{average(r.points, r.gp)}점</b>
                <small>
                  {average(r.rebounds, r.gp)}리바운드 · {average(r.assists, r.gp)}도움
                </small>
              </span>
            </div>
          ))}
          {seasons.length > 3 && (
            <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? '최근 3시즌만 보기' : '출전한 ' + seasons.length + '시즌 모두 보기'}
            </button>
          )}
        </>
      )}
      {seasons.reduce((n, r) => n + r.gp, 0) < gp && (
        <p>이전 저장에 통산 기록만 있는 시즌은 상세 행에서 제외했습니다.</p>
      )}
      {affiliate && (
        <p>
          G리그{affiliate.assigned ? ' 배정 중' : ''}
          {affiliate.year ? ' · ' + yearName(affiliate.year + 1) : ''}　{affiliate.gp}경기{' '}
          {affiliate.gp > 0 && '· 평균 ' + affiliate.points.toFixed(1) + '점'}
        </p>
      )}
      {foreign?.map((r) => (
        <p key={r.year}>
          {r.year}년 해외 보고 · {overseasNote(r)}
        </p>
      ))}
    </section>
  );
}

function Details({
  id,
  w,
  s,
  open,
  pro,
  entries,
  selected,
}: Props & { id: string; pro?: Journey; entries?: Appearance[]; selected?: number }) {
  const { watchProspect, openPlayerProfile } = useGameStore();
  const [compare, choose] = useState(selected ?? 0);
  const a = Object.hasOwn(w.members, id) ? w.members[id] : undefined,
    bio = w.history[id],
    p = a?.player ?? bio;
  const all = [...(bio?.years ?? []), ...(a ? [seasonView(a, s)] : [])];
  const last = all.at(-1);
  if (!p || !last) return null;
  const past = all.slice(0, -1),
    previous = past.find((r) => r.year === compare) ?? past.at(-1);
  const rows = previous ? [previous, last] : [last];
  const watched = w.watch.includes(id);
  const sums = all.reduce(
    (t, r) => ({
      gp: t.gp + r.stats.gp,
      pts: t.pts + r.stats.pts,
      min: t.min + r.stats.min,
      missed: t.missed + r.stats.missed,
    }),
    { gp: 0, pts: 0, min: 0, missed: 0 }
  );
  const club = w.clubs[last.club];
  return (
    <article id="pw-detail" className="pw-panel">
      <div className="pw-flex">
        <div className="pw-headline">
          <ClubMark team={club} />
          <div>
            <h3>{p.name}</h3>
            <small>
              {p.pos} · {!a && '당시 '}
              {last.age}세 · {last.measurements}
            </small>
          </div>
        </div>
        <button className="pw-minor" aria-pressed={watched} id="pw-watch" onClick={() => watchProspect(id)}>
          <Star size={14} fill={watched ? 'currentColor' : 'none'} />
          {watched ? '관심 해제' : '관심 등록'}
        </button>
      </div>
      <div className="pw-flex pw-context">
        <span>
          <b>{club.name}</b> · {competitions[club.league].name} ·{' '}
          {a
            ? (a.year ? a.year + '년 ' : '') +
              (a.stage === 'rights' && pro?.status !== 'rights' ? '해외 시즌 종료' : stageText[a.stage])
            : (last.destination ?? '과거 기록')}
        </span>
        {a && a.year === w.year && a.stage !== 'withdrawn' && (
          <button id="pw-board" onClick={() => open(id)}>
            드래프트 보드 <ArrowRight size={14} />
          </button>
        )}
        {pro?.playerId && ['standard', 'twoWay'].includes(pro.status) && (
          <button id="pw-profile" onClick={() => openPlayerProfile(pro.playerId!)}>
            프로 선수 정보 <ArrowRight size={14} />
          </button>
        )}
      </div>
      {!!entries?.length && (
        <section id="pw-entries" className="pw-entries" aria-label="드래프트 참가 이력">
          {entries.map((v) => (
            <span key={v.year} data-year={v.year} aria-current={v.year === selected}>
              <b>{v.year}년</b> {resultLabel(v)}
            </span>
          ))}
        </section>
      )}
      {a && a.stage !== 'rights' ? <Dispatch s={s} a={a} /> : <ProRecord pro={pro} />}
      {a?.stage === 'rights' && a.rightsYear && pro?.status === 'rights' && (
        <div className="pw-rights" id="pw-held">
          <div>
            <strong>
              {a.rightsClub} 보유 기한　{a.rightsYear + 3}년 6월
            </strong>
            <small>해외 {w.year - a.rightsYear}년차 · 보유 중에는 다시 지명할 수 없습니다.</small>
          </div>
          <span>
            {yearName(w.year)}　<b>{a.stats.gp}경기</b> · 평균 <b>{average(a.stats.min, a.stats.gp)}분</b> ·{' '}
            <b>{average(a.stats.pts, a.stats.gp)}점</b>
          </span>
        </div>
      )}
      <div className="pw-totals">
        <strong>대학·해외 통산</strong>
        <span>
          출전 <b>{sums.gp}경기</b>
        </span>
        <span>
          평균 <b>{average(sums.min, sums.gp)}분</b>
        </span>
        <span>
          득점 <b>{sums.pts}점</b>
        </span>
        <span>
          부상 결장 <b>{sums.missed}경기</b>
        </span>
        {past.length > 1 && (
          <select
            aria-label="비교할 과거 시즌"
            value={previous?.year}
            onChange={(e) => choose(+e.target.value)}
          >
            {past.map((r) => (
              <option key={r.year} value={r.year}>
                {yearName(r.year)}와 비교
              </option>
            ))}
          </select>
        )}
      </div>
      <Measures rows={rows} />
      <div className="pw-timeline" aria-label="선수 경로">
        {all.map((r, i) => (
          <div key={r.year} data-stage={r.stage}>
            <small>
              {yearName(r.year)} · {r.age}세
            </small>
            <b>
              {w.clubs[r.club].name} {r.mvp && '· MVP'}
            </b>
            <span>
              {[
                ...(r.events ?? []).map((e) => e.kind),
                ...(!r.events?.some((e) => e.kind === stageText[r.stage]) && r.stage !== 'future'
                  ? [stageText[r.stage]]
                  : []),
              ].join(' · ') || '육성 중'}
            </span>
            <small>
              {r.stats.gp}경기 · {average(r.stats.min, r.stats.gp)}분
            </small>
            {i < all.length - 1 && <ChevronsRight size={13} />}
          </div>
        ))}
      </div>
      {a?.returnOn && a.returnOn > w.through && <p className="pw-warning">{a.returnOn}까지 회복 예정</p>}
      <div className="pw-eval">
        {previous && <VisitCard row={previous} caption="당시 평가" />}
        <VisitCard row={last} caption={a ? '현재 평가' : '마지막 평가'} />
      </div>
      <details className="pw-detailed">
        <summary>시즌별 신체·슛·부상·이동 기록</summary>
        {[...all].reverse().map((r) => (
          <div key={r.year}>
            <strong>
              {yearName(r.year)} · {w.clubs[r.club].name}
            </strong>
            　{r.measurements}
            <p>
              야투 {r.stats.fgm}/{r.stats.fga} · 3점 {r.stats.three}/{r.stats.tpa} · 자유투 {r.stats.ft}/
              {r.stats.fta} ({percent(r.stats.ft, r.stats.fta)})
            </p>
            {r.events?.map((e) => (
              <p key={e.kind}>
                {e.date} · {e.kind}　{e.reason}
              </p>
            ))}
            {r.injuries.map((e) => (
              <p key={e.date}>
                회복 기간 {e.date} ~ {e.returnOn}
              </p>
            ))}
            {r.destination && <strong>{r.destination}</strong>}
          </div>
        ))}
      </details>
    </article>
  );
}

function EventFeed({ w, focus }: { w: ProspectWorld; focus: (id: string) => void }) {
  const [kind, set] = useState('');
  const choices = Array.from(new Set(w.events.map((e) => e.kind)));
  const list = [...w.events].reverse().filter((e) => !kind || kind === e.kind);
  return (
    <div className="pw-panel">
      <header className="pw-flex">
        <h3>선수 이동과 참가 결정</h3>
        <select aria-label="이동 유형" value={kind} onChange={(e) => set(e.target.value)}>
          <option value="">전체 소식 · {w.events.length}건</option>
          {choices.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </header>
      <p>4월 8일 참가 선언 · 5월 27일 철회 마감 · 6월 25일 지명 명단 확정</p>
      {w.year === 2027 && <p>2027년은 시작 명단을 보존합니다. 참가 변경은 2028년부터 적용됩니다.</p>}
      <div className="pw-events">
        {list.map((e) => (
          <button key={e.id + e.kind} onClick={() => focus(e.id)}>
            <small>{e.date}</small>
            <strong>{e.kind}</strong>
            <b>{w.members[e.id]?.player.name}</b>
            <span>
              {e.from && e.from !== e.to ? w.clubs[e.from]?.name + ' → ' : ''}
              {w.clubs[e.to]?.name}
            </span>
            <small>{e.reason}</small>
            <ArrowRight size={15} />
          </button>
        ))}
        {!list.length && <div className="pw-empty">현재 시즌에 기록된 변동이 없습니다.</div>}
      </div>
    </div>
  );
}

export function ProspectWorldPanel(props: Props) {
  const { w } = props;
  const [mode, show] = useState<Mode>('people');
  const [id, pick] = useState('');
  const [query, find] = useState('');
  const [region, area] = useState('');
  const [archiveStart] = useState(() => useGameStore.getState().openingPanel === 'archive');
  const [year, classOf] = useState(archiveStart ? 'archive' : '');
  const [watched, only] = useState(false);
  const [order, sort] = useState('impact');
  const detail = useRef<HTMLDivElement>(null);
  const watch = new Set(w.watch);
  const archive = year === 'archive',
    held = year === 'rights';
  const [destination, filter] = useState('');
  const [cohort, setCohort] = useState(archiveStart ? 2027 : 0);
  const [outcome, setOutcome] = useState<Outcome>('');
  const game = useGameStore();
  const index = useMemo(() => draftIndex(props.s.archive ?? []), [props.s.archive]);
  const journeys = useMemo(
    () => (archive || watched || held ? journeyIndex(game) : null),
    [archive, watched, held, game]
  );
  const active = Object.values(w.members).filter((a) => (held ? a.stage === 'rights' : a.year));
  const ids = watched
    ? w.watch
    : archive
      ? Object.keys(w.history).filter(
          (key) => !key.startsWith('local-') && (!w.members[key] || index.has(key))
        )
      : active.map((a) => a.player.id);
  const rows = ids
    .flatMap((key) => {
      const entry = archive ? listAppearance(index.get(key), cohort, outcome) : undefined;
      if (archive && (cohort || outcome) && !entry) return [];
      const a = w.members[key],
        seasons = w.history[key]?.years;
      const last = entry ? seasons?.find((r) => r.year === entry.year) : seasons?.at(-1);
      const p = a?.player ?? w.history[key],
        club = w.clubs[(archive ? last?.club : (a?.club ?? last?.club)) ?? ''];
      const b = archive ? last?.stats : (a?.stats ?? last?.stats);
      const pro = !a || a.stage === 'rights' ? journeys?.get(key) : undefined;
      const status = a && a.stage !== 'rights' && archive ? 'returning' : (pro?.status ?? 'unlisted');
      if (archive && destination && status !== destination) return [];
      if (
        !club ||
        !b ||
        !p ||
        (region && club.league !== region) ||
        (!archive && !held && year && a?.year !== +year) ||
        (held && a?.stage !== 'rights')
      )
        return [];
      if (
        query &&
        ![p.name, p.pos, club.name, pro?.club, entry?.team]
          .join(' ')
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase())
      )
        return [];
      const impact = val(b.pts + 1.15 * b.ast + 0.65 * b.reb, b.gp);
      return [
        {
          key,
          p,
          club,
          b,
          a,
          last,
          entry,
          pro,
          status,
          score:
            archive && order === 'nba'
              ? (pro?.gp ?? 0)
              : order === 'minutes'
                ? val(b.min, b.gp)
                : order === 'points'
                  ? val(b.pts, b.gp)
                  : impact,
        } as const,
      ];
    })
    .sort(
      (x, y) =>
        Number(watch.has(y.key)) - Number(watch.has(x.key)) ||
        (order === 'name' ? 0 : y.score - x.score) ||
        x.p.name.localeCompare(y.p.name)
    );
  const current = rows.find((v) => v.key === id) ?? rows[0];
  const paged = archive || watched;
  const page = archivePage(rows, id);
  const shown = paged ? page.list : rows;
  const take = (key: string) => {
    pick(key);
    if (matchMedia('(max-width: 900px)').matches)
      requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start' }));
  };
  const focus = (key: string) => {
    show('people');
    only(false);
    find('');
    classOf(w.members[key]?.stage === 'rights' ? 'rights' : w.members[key] ? '' : 'archive');
    setCohort(0);
    setOutcome('');
    filter('');
    area('');
    take(key);
  };
  return (
    <div className="pw" id="prospect-world">
      <header className="pw-header">
        <div>
          <span className="pw-caption">
            <Globe2 size={14} /> {yearName(w.year)}　·　7개 가상 대회　·　{Object.keys(w.clubs).length}팀
          </span>
          <h2>대학·해외 리그</h2>
        </div>
        <div role="group" aria-label="유망주 세계 화면">
          {(
            [
              ['people', '관찰 명단', Binoculars],
              ['leagues', '순위·경기', Trophy],
              ['events', '이동·참가', Activity],
            ] as const
          ).map(([value, label, Icon]) => (
            <button key={value} aria-pressed={mode === value} id={'pw-' + value} onClick={() => show(value)}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      </header>
      {mode === 'people' && (
        <div className="pw-grid">
          <div className="pw-panel pw-left">
            <div className="pw-flex">
              <h3>
                {archive ? '과거 후보' : held ? '해외 잔류' : '관찰 명단'}{' '}
                <small id="pw-count">{rows.length}명</small>
              </h3>
              <button
                className="pw-minor"
                aria-pressed={watched}
                id="pw-watched"
                onClick={() => {
                  only(!watched);
                  classOf('');
                  filter('');
                  if (order === 'nba') sort('impact');
                  area('');
                  find('');
                }}
              >
                <Star size={14} />
                관심 {w.watch.length}
              </button>
            </div>
            <div className="pw-search">
              <Search size={16} />
              <input
                type="search"
                aria-label="선수 소속 포지션 검색"
                placeholder="선수·소속팀·포지션 검색"
                value={query}
                onChange={(e) => find(e.target.value)}
              />
            </div>
            <div className="pw-filters">
              <select aria-label="리그 필터" value={region} onChange={(e) => area(e.target.value)}>
                <option value="">전체 리그</option>
                {leagueCodes.map((k) => (
                  <option value={k} key={k}>
                    {competitions[k].name}
                  </option>
                ))}
              </select>
              <select
                id="pw-year"
                aria-label="참가 예상 연도"
                value={year}
                onChange={(e) => {
                  classOf(e.target.value);
                  setCohort(0);
                  setOutcome('');
                  filter('');
                  if (order === 'nba') sort('impact');
                  if (['archive', 'rights'].includes(e.target.value)) only(false);
                }}
              >
                <option value="">전 기수</option>
                {[w.year, w.year + 1, w.year + 2].map((y) => (
                  <option key={y} value={y}>
                    {y} 예상
                  </option>
                ))}
                {Object.values(w.members).some((a) => a.stage === 'rights') && (
                  <option value="rights">지명 뒤 해외 잔류</option>
                )}
                {w.seasons.length > 0 && <option value="archive">과거 후보</option>}
              </select>
              <select aria-label="선수 정렬" value={order} onChange={(e) => sort(e.target.value)}>
                <option value="impact">생산성</option>
                <option value="points">득점순</option>
                <option value="minutes">시간순</option>
                <option value="name">이름순</option>
                {archive && <option value="nba">NBA 출전</option>}
              </select>
            </div>
            {archive && (
              <>
                <div className="pw-cohort">
                  <select
                    id="pw-cohort"
                    aria-label="참가한 드래프트 연도"
                    value={cohort}
                    onChange={(e) => {
                      setCohort(+e.target.value);
                      pick('');
                    }}
                  >
                    <option value="0">모든 기수</option>
                    {w.seasons.map((v) => (
                      <option key={v.year} value={v.year}>
                        {v.year}년 참가
                      </option>
                    ))}
                  </select>
                  <select
                    id="pw-outcome"
                    aria-label="지명 결과"
                    value={outcome}
                    onChange={(e) => {
                      setOutcome(e.target.value as Outcome);
                      pick('');
                    }}
                  >
                    {Object.entries(scenarios).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <select
                  id="pw-pro-filter"
                  aria-label="프로 진로"
                  value={destination}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">진로 전체</option>
                  <option value="returning">후보로 복귀</option>
                  {Object.entries(proStatus).map(([code, name]) => (
                    <option value={code} key={code}>
                      {name}
                    </option>
                  ))}
                </select>
                <div id="pw-group" className="pw-group" aria-label="검색된 선수 전체의 프로 진로">
                  <span>
                    NBA 출전<b>{rows.filter((r) => r.pro?.gp).length}명</b>
                  </span>
                  <span>
                    현 계약
                    <b>{rows.filter((r) => r.status === 'standard' || r.status === 'twoWay').length}명</b>
                  </span>
                  <span>
                    올스타<b>{rows.filter((r) => r.pro?.allStar).length}명</b>
                  </span>
                </div>
                <small>검색 결과 기준 · 현 계약은 투웨이 포함 · 복수 참가자는 한 명으로 계산합니다.</small>
              </>
            )}
            {paged && page.count > 1 && (
              <div id="pw-page" className="pw-pager">
                <button
                  type="button"
                  id="pw-prev"
                  disabled={!page.prev}
                  onClick={() => page.prev && pick(page.prev.key)}
                >
                  이전
                </button>
                <small aria-live="polite">
                  {page.start + 1}–{page.start + page.list.length} / {rows.length}명
                </small>
                <button
                  type="button"
                  id="pw-next"
                  disabled={!page.next}
                  onClick={() => page.next && pick(page.next.key)}
                >
                  다음
                </button>
              </div>
            )}
            <div
              className="pw-list"
              key={[year, cohort, outcome, query, region, destination, order, paged ? page.page : 0].join(
                '|'
              )}
            >
              {shown.map(({ key, p, a, b, club, last, entry, status, pro }) => (
                <button
                  className="pw-person"
                  data-id={key}
                  key={key}
                  aria-pressed={current.key === key}
                  onClick={() => take(key)}
                >
                  <ClubMark team={club} />
                  <div>
                    <b>
                      {watch.has(key) && <Star size={11} fill="currentColor" />} {p.name}
                    </b>
                    <small>
                      {p.pos} · {club.name} · {b.gp ? average(b.pts, b.gp) + '점' : '출전 전'}
                    </small>
                    {entry && (
                      <small>
                        {entry.year}년 · {resultLabel(entry)}
                      </small>
                    )}
                    {!a && (
                      <small>
                        {!entry && last?.year + '년 · '}
                        {pro?.gp ? 'NBA ' + pro.gp + '경기' : 'NBA 기록 없음'}
                      </small>
                    )}
                  </div>
                  <span data-status={a?.stage ?? status}>
                    {status === 'returning'
                      ? '후보로 복귀'
                      : a && a.stage !== 'rights'
                        ? a.year + ' · ' + stageText[a.stage]
                        : (pro?.club ? pro.club + ' · ' : '') + proStatus[status]}
                  </span>
                </button>
              ))}
              {!current && (
                <p className="pw-empty">
                  {watched
                    ? '관심 등록한 선수 중 조건에 맞는 선수가 없습니다.'
                    : '조건에 맞는 선수가 없습니다.'}
                </p>
              )}
            </div>
            <small className="pw-tip">
              관심 선수 우선 · 생산성은 경기당 득점과 도움, 리바운드를 합산한 지표입니다.
            </small>
          </div>
          <div ref={detail} className="pw-file">
            {current ? (
              <Details
                key={current.key + '/' + (current.entry?.year ?? '')}
                id={current.key}
                pro={current.pro}
                entries={index.get(current.key)}
                selected={current.entry?.year}
                {...props}
              />
            ) : (
              <div className="pw-panel pw-empty">
                선수를 고르면 출전 기록과 파견 의견을 비교할 수 있습니다.
              </div>
            )}
          </div>
        </div>
      )}
      {mode === 'leagues' && <WorldLeagues w={w} s={props.s} focus={focus} />}
      {mode === 'events' && <EventFeed w={w} focus={focus} />}
      <p className="pw-foot">
        구단과 대회, 경기 결과는 게임에서 생성합니다. 연도는 드래프트 참가 예상 시점이며 조기 참가와 철회로
        달라질 수 있습니다.{' '}
        {w.from > w.year - 1 + '-10-01' && '이전 저장을 불러온 ' + w.from + ' 이후 경기만 집계합니다.'}
      </p>
    </div>
  );
}
