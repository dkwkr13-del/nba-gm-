import { useState } from 'react';
import { ChevronRight, Play, Trophy, Tv } from 'lucide-react';
import type { PlayoffState, PlayoffSeries } from '../types/game';
import { useGameStore } from '../store/gameStore';
import { dueGame, roundEnd, seriesGames } from '../engine/playoffCalendar';
import './postseason.css';

const rounds = ['플레이인', '1라운드', '컨퍼런스 준결승', '컨퍼런스 결승', '파이널'];
const day = (date: string) => date.slice(5).replace('-', '.');
export function Postseason({ po }: { po: PlayoffState }) {
  const {
    teams,
    seasonStartYear,
    currentDate,
    userTeamId,
    simPlayoffRound,
    startLivePlayoffGame,
    setActiveBoxScore,
  } = useGameStore();
  const [filter, choose] = useState<{ stage: string; round: number }>();
  const last = po.series.at(-1)?.round ?? 0;
  const selected = filter?.stage === po.stage ? filter.round : last;
  const matches = po.series.filter((s) => s.round === selected);
  const champion = teams.find((t) => t.id === po.championId);
  const mvp = po.finalsMvp;
  const finished = po.stage === 'complete';
  const due = roundEnd(po, currentDate);
  const render = (s: PlayoffSeries) => {
    const games = seriesGames(s);
    const detail = s.round === 4;
    const defense = userTeamId ? games.at(-1)?.seriesPlan?.clubs[userTeamId] : undefined;
    const club = s.highSeedId === userTeamId || s.lowSeedId === userTeamId;
    const next = s.highWins + s.lowWins + 1;
    return (
      <article className={'po-series' + (club ? ' po-mine' : '')} key={s.id}>
        <header>
          <strong>{s.label}</strong>
          <small>
            {s.winnerId ? s.winnerId + ' 승리' : day(dueGame(po, s, currentDate)) + ' · ' + next + '차전'}
          </small>
        </header>
        {[true, false].map((high) => {
          const id = high ? s.highSeedId : s.lowSeedId;
          const team = teams.find((t) => t.id === id);
          return (
            <div className={'po-row ' + (s.winnerId === id ? 'po-win' : '')} key={id}>
              <small>#{high ? s.highSeedNum : s.lowSeedNum}</small>
              <b style={{ backgroundColor: team?.colors.primary }}>{id}</b>
              <span>{team?.name ?? id}</span>
              <strong>{high ? s.highWins : s.lowWins}</strong>
            </div>
          );
        })}
        {defense && (
          <small className="po-denied">
            {s.highWins + s.lowWins}차전 · 집중 수비 {defense.pressures}회
          </small>
        )}
        {!s.winnerId && club && (
          <button className="po-live" onClick={() => startLivePlayoffGame(s.id)}>
            <Tv size={15} />
            {next}차전 직접 지휘
          </button>
        )}
        {!!games.length && (
          <details open={detail}>
            <summary>박스스코어 · {games.length}경기</summary>
            {games.map((g) => (
              <button
                key={g.gameId}
                className="po-game"
                data-game={g.gameId}
                onClick={() => setActiveBoxScore(g)}
              >
                <small>
                  {day(g.date)} {g.overtime ? '연장' : ''}
                </small>
                <span>{g.awayTeamId}</span>
                <b>
                  <strong className={g.awayScore > g.homeScore ? 'po-point' : ''}>{g.awayScore}</strong> –{' '}
                  <strong className={g.homeScore > g.awayScore ? 'po-point' : ''}>{g.homeScore}</strong>
                </b>
                <span>{g.homeTeamId}</span>
                <ChevronRight size={15} />
              </button>
            ))}
          </details>
        )}
      </article>
    );
  };
  return (
    <section id="po-calendar">
      <header>
        <div>
          <small>
            {seasonStartYear}–{String(seasonStartYear + 1).slice(-2)}　/　
            {finished ? '포스트시즌 종료' : day(due) + ' 라운드 마감'}
          </small>
          <h2>플레이오프 · {rounds[selected]}</h2>
        </div>
        {!finished && (
          <button className="btn btn-primary" id="btn-sim-playoff-round" onClick={simPlayoffRound}>
            <Play size={15} />
            {rounds[last]} 시뮬레이션
          </button>
        )}
      </header>
      <nav>
        {rounds.map((name, i) => (
          <button
            id={'po-round-' + i}
            key={name}
            disabled={i > last}
            aria-pressed={selected === i}
            onClick={() => choose({ round: i, stage: po.stage })}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className={'po-grid' + (selected === 4 ? ' po-finals' : '')}>
        {selected === 4 && champion && (
          <aside>
            <Trophy size={30} />
            <small>{seasonStartYear + 1} NBA 챔피언</small>
            <h3>{champion.name}</h3>
            {mvp && (
              <>
                <div className="po-award">
                  파이널 MVP {mvp.games ? ' · ' + mvp.games + '경기 출전' : ' · 이전 저장'}
                </div>
                <h4>{mvp.name}</h4>
                <div className="po-numbers">
                  {[
                    [mvp.ppg, '득점'],
                    [mvp.rpg, '리바운드'],
                    [mvp.apg, '어시스트'],
                  ].map(([v, k]) => (
                    <div key={k}>
                      <b>{v}</b>
                      <small>{k}</small>
                    </div>
                  ))}
                </div>
                {mvp.games && (
                  <small>
                    출전 경기 평균입니다. 수상자는 득점·리바운드·도움·수비 기록과 실책, 슛 효율을 합산해
                    선정합니다.
                  </small>
                )}
              </>
            )}
          </aside>
        )}
        {matches.map(render)}
      </div>
      <footer>
        {finished
          ? '경기 점수를 선택해 선수별 기록을 확인하세요.'
          : '플레이인은 단판, 본선은 4승 선착입니다. 경기 사이에 하루씩 쉽니다.'}
        　점수는 원정 · 홈 순입니다.
      </footer>
    </section>
  );
}
