import { useState } from 'react';
import { ArrowDownUp, ExternalLink, CalendarClock } from 'lucide-react';
import history from '../../audit/assignments.json';
import { gamesLeft, waitGames, scheduleSize } from '../engine/affiliate';
import { canAssignToGLeague } from '../engine/analyticsDevEngine';
import { assignmentYear, rehabDecision, type Assignment, type ExitReason } from '../engine/affiliateRecord';
import { useGameStore } from '../store/gameStore';
import type { Team } from '../types/game';
import './affiliateDesk.css';

const exits: ExitReason[] = [
  '소집',
  '결원',
  '일정 종료',
  '정규 전환',
  '이적',
  '방출',
  '복귀전 완료',
  '치료 복귀',
];
const lastFour = history.seasons.slice(0, 4);
const scale = Math.max(...lastFour.map((r) => r.visits));
function totals(rows: Assignment[]) {
  const people = new Set(rows.map((v) => v.playerId)).size;
  return {
    people,
    visits: rows.length,
    games: rows.reduce((s, r) => s + r.games, 0),
    active: rows.filter((r) => !r.closed).length,
  };
}
function label(y: number) {
  return y + '–' + String(y + 1).slice(-2);
}

export function RehabDesk({ team, date }: { team: Team; date: string }) {
  const send = useGameStore((s) => s.sendPlayerToGLeague);
  const volunteers = team.players.flatMap((p) => {
    const consent = !p.gLeagueAssigned && rehabDecision(p, date)?.consent;
    if (!consent) return [];
    return [{ p, consent, block: canAssignToGLeague(team, p, date).reason }];
  });
  if (!volunteers.length) return null;
  return (
    <section className="ad-consent" id="affiliate-consent">
      <h3>메디컬 · 복귀전 제안</h3>
      <p>
        복귀 승인 후 10일 안에 배정하세요. NBA 경기에 먼저 출전하면 제안이 만료됩니다. 산하팀에서 한 경기만
        최대 24분까지 뛰고 1군으로 자동 복귀합니다. 소속과 급여는 유지됩니다.
      </p>
      {volunteers.map(({ p, consent, block }) => (
        <article key={p.id} data-player={p.id}>
          <div>
            <strong>{p.name}</strong>
            <span>
              {consent.missed}경기 결장 · 복귀 승인 {consent.cleared}
            </span>
            <span>선수 · 선수협회 서면 동의　{consent.player}</span>
            <span>
              출전 시간 제한 {p.minuteCapGames}경기 → 복귀전 후 {(p.minuteCapGames ?? 1) - 1}경기
            </span>
            {block && <span>{block}</span>}
          </div>
          <button type="button" className="btn btn-primary" disabled={!!block} onClick={() => send(p.id)}>
            복귀전 1경기 배정
          </button>
        </article>
      ))}
    </section>
  );
}

export function AffiliateDesk({ team, teams, date }: { team: Team; teams: Team[]; date: string }) {
  const [club, setClub] = useState(team.id);
  const [kind, setKind] = useState('all');
  const [outcome, setExit] = useState('all');
  const [player, find] = useState('');
  const [limit, setLimit] = useState(8);
  const open = useGameStore((s) => s.openPlayerProfile);
  const plan = useGameStore((s) => s.planRecall);
  const available = useGameStore(
    (s) => !s.offseason && !s.playoffs && !s.liveMatch && s.userTeamId === team.id
  );
  const year = assignmentYear(date);
  const remaining = gamesLeft(date, year);
  const all = teams.flatMap((t) =>
    t.affiliateLog?.year === year
      ? t.affiliateLog.entries.map((v, i) => ({ ...v, club: t.id, index: i }))
      : []
  );
  const league = totals(all.filter((v) => v.kind === 'standard'));
  const table = all
    .filter(
      (v) =>
        (club === 'all' || club === v.club) &&
        (kind === 'all' || kind === v.kind) &&
        (outcome === 'all' || (outcome === 'active' ? !v.closed : v.reason === outcome)) &&
        (!player.trim() || v.name.toLowerCase().includes(player.toLowerCase().trim()))
    )
    .sort((a, b) => b.opened.localeCompare(a.opened) || b.index - a.index || a.club.localeCompare(b.club));
  const report = totals(table);
  const roster = new Map(teams.flatMap((t) => t.players.map((p) => [p.id, p] as const)));
  const latest = lastFour[0];
  return (
    <section id="affiliate-desk" className="ad-desk">
      <header>
        <div>
          <small>
            {label(year)} 시즌　·　{date.slice(5).replace('-', '월 ')}일 기준
          </small>
          <h3>
            <ArrowDownUp size={19} aria-hidden />
            G리그 파견 이력
          </h3>
        </div>
        <div className="ad-benchmark">
          <span>
            리그 정규 계약자
            <b>
              {league.people}명 · {league.visits}회
            </b>
          </span>
          <span>
            실제 {label(latest.year)} 최종
            <b>
              {latest.people}명 · {latest.visits}회
            </b>
          </span>
        </div>
      </header>
      <div className="ad-filters">
        <label>
          파견 구단
          <select
            id="ad-club"
            value={club}
            onChange={(e) => {
              setClub(e.target.value);
              setLimit(8);
            }}
          >
            <option value="all">리그 전체</option>
            {[
              team,
              ...teams.filter((t) => t.id !== team.id).sort((a, b) => a.abbr.localeCompare(b.abbr)),
            ].map((t) => (
              <option key={t.id} value={t.id}>
                {t.abbr}
                {t.id === team.id ? ' · 내 구단' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          계약 구분
          <select
            id="ad-kind"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setLimit(8);
            }}
          >
            <option value="all">모든 계약</option>
            <option value="standard">정규 계약</option>
            <option value="twoWay">투웨이</option>
          </select>
        </label>
        <label>
          진행 상태
          <select
            id="ad-exit"
            value={outcome}
            onChange={(e) => {
              setExit(e.target.value);
              setLimit(8);
            }}
          >
            <option value="all">전체 상태</option>
            <option value="active">파견 중</option>
            {exits.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          선수 찾기
          <input
            type="search"
            value={player}
            placeholder="이름 입력"
            onChange={(e) => {
              find(e.target.value);
              setLimit(8);
            }}
          />
        </label>
      </div>
      <div className="ad-totals" aria-live="polite">
        <span>
          선수 <b>{report.people}명</b>
        </span>
        <span>
          파견 <b>{report.visits}회</b>
        </span>
        <span>
          현재 파견 <b>{report.active}명</b>
        </span>
        <span>
          개인 출전 합계 <b>{report.games}경기</b>
        </span>
      </div>
      <div className="ad-visits">
        {table.length === 0 && (
          <div className="ad-zero">
            {!all.length
              ? '이 시즌에는 아직 기록된 파견이 없습니다.'
              : !all.some((v) => v.club === club) && club !== 'all'
                ? '이 구단은 이번 시즌에 파견 기록이 없습니다.'
                : '조건에 맞는 파견 이력이 없습니다.'}
          </div>
        )}
        {table.slice(0, limit).map((v) => {
          const p = roster.get(v.playerId);
          const gs = p?.gLeagueStats;
          const stat = gs?.year === year ? gs : undefined;
          const cap = Math.min(remaining, scheduleSize - (stat?.gp ?? 0));
          const planned = v.returnAt ? v.returnAt - v.games : 0;
          const schedule = (n: number) => void plan(team.id, v.playerId, v.index, v.games, n);
          return (
            <article className="ad-visit" key={v.club + '-' + v.index}>
              <div className="ad-athlete">
                <b>{v.club}</b>
                <div>
                  {p ? (
                    <button type="button" className="player-link" onClick={() => open(v.playerId)}>
                      {v.name}
                    </button>
                  ) : (
                    <strong>{v.name}</strong>
                  )}
                  <small>
                    {v.kind === 'standard' ? '정규 계약' : '투웨이'}
                    {v.service != null ? ' · 인정 경력 ' + v.service + '년' : ''}
                  </small>
                  {v.rehab && (
                    <small className="ad-proof">
                      {v.rehab.missed}경기 결장 · 선수 및 선수협회 서면 동의 {v.rehab.player.slice(5)}
                    </small>
                  )}
                </div>
              </div>
              <div className="ad-span">
                <small>파견 기간</small>
                <b>
                  {v.opened.slice(5)} → {v.closed?.slice(5) ?? '현재'}
                </b>
              </div>
              <div className="ad-status">
                <span data-live={!v.closed}>{v.scheduled ? '예약 소집' : (v.reason ?? '파견 중')}</span>
                <strong>{v.games}경기</strong>
              </div>
              <div className="ad-form">
                {stat && stat.gp > 0 ? (
                  <details>
                    <summary>
                      시즌 {stat.gp}경기 · {stat.ppg.toFixed(1)}점
                    </summary>
                    <p>
                      평균 {stat.mpg ?? '–'}분 · {stat.rpg}리바운드 · {stat.apg}도움
                    </p>
                    <small>최근 산하팀 출전 · 시즌 전체</small>
                    {stat.recent?.map((g) => (
                      <small key={g.date}>
                        {g.date.slice(5)}　{g.min}분 · {g.pts}점 {g.reb}리바운드 {g.ast}도움
                      </small>
                    ))}
                  </details>
                ) : (
                  <small>{!p ? '현재 NBA 명단 밖' : '시즌 출전 전'}</small>
                )}
              </div>
              {available && v.club === team.id && p?.gLeagueAssigned && !v.closed && !v.rehab && (
                <div className="ad-plan" data-player={v.playerId}>
                  <div>
                    <b>
                      <CalendarClock size={15} aria-hidden />{' '}
                      {planned ? '앞으로 ' + planned + '경기 출전 후 소집' : '소집 예약'}
                    </b>
                    <small>
                      {planned > 0 && p?.injury && (
                        <span className="ad-injury">
                          {p.injury.injury} · 부상 결장 중에는 예약이 유지됩니다.{' '}
                        </span>
                      )}
                      {planned > cap
                        ? '남은 일정이 부족하면 마지막 경기일에 복귀합니다.'
                        : '지금부터 실제 뛴 경기만 셉니다. 남은 일정 ' + cap + '경기'}
                    </small>
                  </div>
                  <div role="group" aria-label={v.name + ' 소집 예약'}>
                    {waitGames.map((n) => (
                      <button
                        key={n}
                        type="button"
                        data-wait={n}
                        aria-pressed={planned === n}
                        disabled={n > cap || planned === n}
                        onClick={() => schedule(n)}
                      >
                        {n}경기
                      </button>
                    ))}
                    {planned > 0 && (
                      <button data-wait={0} type="button" onClick={() => schedule(0)}>
                        예약 취소
                      </button>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
        {table.length > limit && (
          <button type="button" className="btn btn-sm ad-more" onClick={() => setLimit(limit + 12)}>
            이전 기록 더 보기 · {table.length - limit}건 남음
          </button>
        )}
      </div>
      <details className="ad-sources">
        <summary>실제 4시즌 비교와 집계 기준</summary>
        <div className="ad-guide">
          <div>
            {[{ year, people: league.people, visits: league.visits }, ...lastFour].map((r, i) => (
              <div className="ad-bar" key={i === 0 ? 'game' : r.year}>
                <span>{i === 0 ? '게임 누적' : label(r.year)}</span>
                <span>{r.people}명</span>
                <div>
                  <i style={{ width: (100 * r.visits) / Math.max(league.visits, scale) + '%' }} />
                </div>
                <b>{r.visits}회</b>
              </div>
            ))}
            <a target="_blank" rel="noreferrer" href={history.sources['gleague-all'].url}>
              NBA G리그 시즌별 파견 기록 <ExternalLink size={13} aria-hidden />
            </a>
          </div>
          <div>
            <p>
              비교표는 30구단 정규 계약자만 셉니다. 한 선수가 두 번 파견되면 1명·2회로 기록합니다. 출전 없이
              복귀해도 파견 1회입니다. 시즌 중 누적과 실제 시즌 최종 기록은 차이가 날 수 있습니다.
            </p>
            <p>
              인정 경력 0~2년은 반복 파견이 가능합니다. 3년부터 선수와 선수협회가 서면으로 동의해야 합니다.
              게임에서는 10경기 이상 결장한 선수가 복귀 승인 뒤 양측 동의를 받아 한 경기만 뛰는 경우를
              허용합니다. 투웨이 배정과 산하팀 FA 출전은 정규 파견 통계에서 제외합니다.
            </p>
            <p>
              투웨이 선수가 산하팀에서 12경기 이상 뛰고 평균 15점, 8리바운드, 6도움 중 하나에 도달하면 코치가
              시험 기회를 늘립니다. 직접 기용과 결원 보충은 별도입니다.
            </p>
            <small>2023 CBA 제41조 1항 · 이전 버전의 시작일 없는 파견은 집계에서 제외</small>
          </div>
        </div>
      </details>
    </section>
  );
}
