import { useState } from 'react';
import { Trophy, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ScoutingState } from '../types/game';
import { leagueCodes, competitions, standings } from '../engine/prospectGames';
import type { School, ProspectWorld, LeagueCode, Fixture } from '../engine/prospectWorld';
const stage = { semi: '준결승', season: '정규', final: '결승' };
export function ClubMark({ team }: { team: School }) {
  const serial = leagueCodes.indexOf(team.league) * 7 + Number(team.id.split('-')[1]);
  const color = ['#5be7d2', '#65c4ff', '#ef8186', '#ffcf6e', '#b59af6', '#ff9459', '#a9da72'][serial % 7];
  return (
    <svg className="pw-mark" width="33" height="38" viewBox="0 0 34 40" aria-hidden>
      <path
        d="M17 2L32 8V21Q30 32 17 38Q4 32 2 21V8Z"
        fill={color}
        fillOpacity=".1"
        stroke={color}
        strokeWidth="1.45"
      />
      <path
        d={
          [
            'M4 18L17 10L30 18V23L17 15L4 23Z',
            'M8 26L14 10H20L26 26H21L17 14L13 26Z',
            'M6 12H28L17 29Z',
            'M6 14L17 21L28 14V20L17 27L6 20Z',
            'M8 13H26L22 18H20V29H14V18H12Z',
          ][serial % 5]
        }
        fill={color}
      />
    </svg>
  );
}
type Props = { w: ProspectWorld; s: ScoutingState; focus: (id: string) => void };
function GameLine({ w, s, club, game, focus, year }: { club: School; year: number; game?: Fixture } & Props) {
  const live = year === w.year;
  const entries = club.roster
    .map((id) => {
      const a = live ? w.members[id] : undefined;
      const old = w.history[id],
        r = old?.years.find((b) => b.year === year);
      const p = a?.player ?? old;
      const b = a?.stats ?? r!.stats;
      const g =
        live && game?.result
          ? s.reports[id]?.games?.find((l) => l.date === game.date && l.club === club.id)
          : undefined;
      const per = (x: number) => (b.gp ? +(x / b.gp).toFixed(1) : 0);
      const [min, pts, reb, ast, fgm, fga, three, tpa, ft, fta] = g
        ? [g.minutes, g.points, g.rebounds, g.assists, g.fgm, g.fga, g.three, g.tpa, g.ft, g.fta]
        : (game?.reserves?.[id] ?? [
            per(b.min),
            per(b.pts),
            per(b.reb),
            per(b.ast),
            b.fgm,
            b.fga,
            b.three,
            b.tpa,
            b.ft,
            b.fta,
          ]);
      return { id, p, pts, reb, ast, min, fgm, fga, three, tpa, ft, fta, gp: b.gp };
    })
    .sort((a, b) => b.min - a.min);
  const box = live && !!game?.result;
  return (
    <div className="pw-box-team">
      <h4>
        <ClubMark team={club} />
        {club.name}
        <small>
          {club.coach} 감독 · {club.style}
        </small>
      </h4>
      <div className="pw-table-wrap">
        <table>
          <thead>
            <tr>
              {['선수', ...(box ? [] : ['출전']), '분', '득점', '리바', '도움', '야투', '3점', '자유투'].map(
                (v) => (
                  <th key={v}>{v}</th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {entries.map((r) => (
              <tr key={r.id}>
                <td>
                  {r.id.startsWith('local-') ? (
                    <small>{r.p.name}</small>
                  ) : (
                    <button onClick={() => focus(r.id)}>{r.p.name}</button>
                  )}
                </td>
                {!box && <td>{r.gp}</td>}
                <td>{r.min || '–'}</td>
                <td>
                  <b>{r.pts}</b>
                </td>
                <td>{r.reb}</td>
                <td>{r.ast}</td>
                <td>
                  {r.fgm}/{r.fga}
                </td>
                <td>
                  {r.three}/{r.tpa}
                </td>
                <td>
                  {r.ft}/{r.fta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export function WorldLeagues(props: Props) {
  const { w, focus } = props;
  const [year, choose] = useState(w.year);
  const [region, area] = useState<LeagueCode>('ncaa');
  const [team, show] = useState('');
  const [idx, go] = useState(-1);
  const previous = w.seasons.find((r) => r.year === year);
  const source = previous ?? w;
  const clubs = source.clubs,
    league = competitions[region];
  const medal = source.champions.find((c) => c.league === region);
  const list = standings(source, region);
  const past: Fixture[] = previous
    ? previous.games.map(([date, home, away, x, y, ot, round]) => ({
        date,
        home,
        away,
        league: clubs[home].league,
        stage: round,
        result: { home: x, away: y, ot },
      }))
    : [];
  const all = (previous ? past : w.fixtures).filter((g) => g.league === region);
  const fixtures = all.filter((g) => !team || [g.home, g.away].includes(team));
  const current =
    idx >= 0 && idx < fixtures.length
      ? idx
      : Math.max(
          0,
          fixtures.findLastIndex((g) => !!g.result)
        );
  const g = fixtures[current];
  const mvp = medal?.mvp;
  const best = mvp && (previous ? w.history[mvp]?.name : w.members[mvp]?.player.name);
  const select = (id: string) => {
    show(id);
    go(-1);
  };
  const [side, sideView] = useState('home');
  return (
    <div className="pw-panel">
      <div className="pw-controls">
        <select
          id="pw-season"
          aria-label="시즌"
          value={year}
          onChange={(e) => {
            choose(+e.target.value);
            go(-1);
          }}
        >
          {[w.year, ...w.seasons.map((r) => r.year)].map((y) => (
            <option key={y} value={y}>
              {y - 1}–{String(y).slice(2)} 시즌
            </option>
          ))}
        </select>
        <select
          id="pw-region"
          aria-label="대회"
          value={region}
          onChange={(e) => {
            area(e.target.value as LeagueCode);
            select('');
          }}
        >
          {leagueCodes.map((c) => (
            <option key={c} value={c}>
              {competitions[c].name}
            </option>
          ))}
        </select>
        <small>
          본경기 {league.duration}분 · 정규 {list.length - 1}경기씩 {league.cycles}회 · 상위 4팀 토너먼트
        </small>
        {medal && (
          <span className="pw-prize">
            <Trophy size={15} /> 우승 {clubs[medal.club].name}
          </span>
        )}
        {best && mvp && (
          <button className="pw-minor" disabled={mvp.startsWith('local-')} onClick={() => focus(mvp)}>
            MVP {best}
          </button>
        )}
      </div>
      <div className="pw-grid pw-leagues">
        <div>
          <div className="pw-flex">
            <h3>정규 순위</h3>
            <button onClick={() => select('')}>전체 대진</button>
          </div>
          <div className="pw-rank">
            <span>#</span>
            <span>학교·구단</span>
            <span>승</span>
            <span>패</span>
            <span>득실</span>
          </div>
          {list.map((t, i) => (
            <button
              key={t.id}
              className="pw-rank pw-standing"
              aria-pressed={team === t.id}
              onClick={() => select(t.id === team ? '' : t.id)}
            >
              <small>{i + 1}</small>
              <span>
                <ClubMark team={t} />
                {t.name}
              </span>
              <b>{t.wins}</b>
              <span>{t.losses}</span>
              <small>
                {t.scored > t.allowed ? '+' : ''}
                {t.scored - t.allowed}
              </small>
            </button>
          ))}
          <small>팀을 고르면 해당 팀의 경기로 좁혀집니다. 동률은 득실차와 총득점 순입니다.</small>
        </div>
        <article id="pw-box">
          <div className="pw-flex">
            <h3>{team ? clubs[team].name + ' · ' : ''}일정과 결과</h3>
            <small>
              {fixtures.filter((f) => f.result).length} / {fixtures.length}경기
            </small>
          </div>
          {g ? (
            <>
              <div className="pw-match">
                <button
                  className="pw-minor"
                  aria-label="이전 경기"
                  disabled={!current}
                  onClick={() => go(current - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <select value={current} onChange={(e) => go(+e.target.value)} aria-label="대진 선택">
                  {fixtures.map((f, i) => (
                    <option key={i} value={i}>
                      {f.date} · {stage[f.stage]} · {clubs[f.home].name} vs {clubs[f.away].name}
                    </option>
                  ))}
                </select>
                <button
                  className="pw-minor"
                  aria-label="다음 경기"
                  disabled={current >= fixtures.length - 1}
                  onClick={() => go(current + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="pw-score">
                <button aria-pressed={side === 'home'} onClick={() => sideView('home')}>
                  <ClubMark team={clubs[g.home]} />
                  {clubs[g.home].name}
                </button>
                <div>
                  <small>
                    {g.date} · {stage[g.stage]} {g.result?.ot ? '· 연장 ' + g.result.ot + '회' : ''}
                  </small>
                  <b>{g.result ? g.result.home + ' – ' + g.result.away : 'VS'}</b>
                </div>
                <button aria-pressed={side === 'away'} onClick={() => sideView('away')}>
                  <ClubMark team={clubs[g.away]} />
                  {clubs[g.away].name}
                </button>
              </div>
              <p>
                {previous || !g.result
                  ? '시즌 평균 · 슛 성공과 시도는 시즌 누계'
                  : '경기 기록 · 슛 성공/시도'}
                　두 팀 중 하나를 선택하세요.
              </p>
              <GameLine {...props} club={clubs[side === 'away' ? g.away : g.home]} year={year} game={g} />
              <small>
                흐린 이름은 해당 리그에서만 뛰는 선수입니다. 유망주의 이름을 누르면 관찰 명단으로 이동합니다.
              </small>
            </>
          ) : (
            <p className="pw-empty">불러온 날짜 이후에 치른 경기가 없습니다.</p>
          )}
        </article>
      </div>
    </div>
  );
}
