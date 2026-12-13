import { clubText } from './clubFeedback';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { CalendarDays, Check, Pause, Play, Radio } from 'lucide-react';
import { seasonClock } from '../store/seasonClock';
import './seasonProgress.css';

export function SeasonProgress() {
  const state = useSyncExternalStore(seasonClock.subscribe, seasonClock.read, seasonClock.read);
  const dialog = useRef<HTMLDialogElement>(null);
  const visible = !!state;
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node || !visible) return;
    node.showModal();
    return () => node.close();
  }, [visible]);
  if (!state) return null;
  const { from, until, date, club, games, feed, trades, paused } = state;
  const duration = Math.max(1, Date.parse(until) - Date.parse(from));
  const ratio = Math.floor(((Date.parse(date) - Date.parse(from)) * 100) / duration);
  return (
    <dialog
      ref={dialog}
      id="season-progress"
      aria-labelledby="season-title"
      onCancel={(e) => {
        e.preventDefault();
        seasonClock.pause();
      }}
    >
      <header>
        <span>
          <Radio size={16} aria-hidden /> 리그 속보
        </span>
        <b role="status">{paused ? '일시정지' : '시뮬레이션 진행 중'}</b>
      </header>
      <h2 id="season-title">
        <time id="season-date" dateTime={date}>
          {date}
        </time>{' '}
        <span>{ratio}%</span>
      </h2>
      <progress value={ratio} max="100" aria-label="날짜별 진행률" />
      <div className="season-period">
        <span>{from}</span> <span>{until}까지</span>
      </div>
      <div className="season-report">
        <div>
          <small>리그 진행</small>
          <b>{games.toLocaleString('ko-KR')}경기</b>
        </div>
        {club && (
          <div>
            <small>{club.id} 정규 성적</small>
            <b>
              {club.wins}승 {club.losses}패
            </b>
          </div>
        )}
        <div>
          <small>성사된 거래</small>
          <b>{trades}건</b>
        </div>
      </div>
      <div className="season-feed">
        {feed.length ? (
          feed.map((line, index) => (
            <div className="season-line" key={line.date + index}>
              <time dateTime={line.date}>{line.date.slice(5).replace('-', '.')}</time>
              <span data-kind={line.kind}>{line.kind}</span>
              <b title={clubText(line.text)}>{clubText(line.text)}</b>
            </div>
          ))
        ) : (
          <p>
            <CalendarDays size={18} aria-hidden /> 첫 경기 기록을 기다리는 중입니다.
          </p>
        )}
      </div>
      <p>여기서 마치면 표시된 날짜까지 반영하고 자동 저장합니다.</p>
      <footer>
        <button
          type="button"
          className="btn"
          id="season-pause"
          disabled={!games}
          onClick={paused ? seasonClock.resume : seasonClock.pause}
        >
          {paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
          {paused ? '계속 진행' : '일시정지'}
        </button>
        <button
          type="button"
          className="btn btn-sky"
          id="season-stop"
          disabled={!games}
          onClick={seasonClock.finish}
        >
          <Check size={15} aria-hidden /> 여기서 마치기
        </button>
      </footer>
    </dialog>
  );
}
