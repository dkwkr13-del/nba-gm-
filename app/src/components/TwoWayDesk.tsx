import { useState } from 'react';
import { ArrowRightLeft, ReceiptText, CheckCircle2 } from 'lucide-react';
import {
  twoWayPay,
  twoWayCandidate,
  standardTerms,
  groupLeft,
  INDIVIDUAL_LIMIT,
  SHORT_ROSTER_LIMIT,
} from '../engine/twoWaySeason';
import { useGameStore } from '../store/gameStore';
import { canAssignToGLeague } from '../engine/analyticsDevEngine';
import { formatMillions, formatMoney } from '../utils/format';
import type { Team } from '../types/game';
import './twoWayDesk.css';

export function TwoWayDesk({ team }: { team: Team }) {
  const {
    cba,
    seasonStartYear: year,
    currentDate: date,
    playoffs,
    offseason,
    liveMatch,
    promoteTwoWay,
    freeAgents,
    recruitTwoWay,
    playerStats,
    sendPlayerToGLeague,
    recallFromGLeague,
    openPlayerProfile,
  } = useGameStore();
  const [review, choose] = useState<string>();
  const [target, select] = useState('');
  const [years, term] = useState<1 | 2>(1);
  const tw = team.players.filter((p) => p.isTwoWay),
    std = team.players.length - tw.length;
  const player = tw.find((p) => p.id === review);
  const quote = player && standardTerms(team, player, cba, year, date);
  const locked = !!(offseason || playoffs || liveMatch);
  const affiliate = freeAgents.filter((f) => f.affiliate?.team === team.id && f.affiliate.year === year);
  const marketOpen = !locked && tw.length < 3 && date <= year + 1 + '-03-04';
  const candidates = marketOpen
    ? freeAgents
        .filter((f) => twoWayCandidate(f, cba, playerStats, year))
        .sort((a, b) => b.ovr - a.ovr || a.age - b.age)
    : [];
  const focused = candidates.find((f) => f.id === target);
  const left = groupLeft(team);
  const used = team.twoWayUsage?.used ?? 0;
  const deals = team.twoWayUsage?.converted ?? [];
  const total = quote ? (years === 1 ? quote.salary : quote.salary + quote.following) : 0;
  return (
    <section id="tw-season" className="tw-desk">
      <div className="tw-row">
        <div>
          <h3>
            <ArrowRightLeft size={18} /> 투웨이 계약 관리
          </h3>
          <small>
            정규 {std} / 15명　·　투웨이 {tw.length} / 3명
          </small>
        </div>
        <div className="tw-meter">
          <div className="tw-row">
            <b>정규 15명 미만일 때</b>
            <span>
              {used} / {SHORT_ROSTER_LIMIT}경기
            </span>
          </div>
          <progress
            max={SHORT_ROSTER_LIMIT}
            value={used}
            aria-label="정규 계약 15명 미만일 때 투웨이 합산 출전"
          />
        </div>
      </div>
      <div className="tw-grid">
        {tw.map((p) => {
          const gp = p.twoWayGames ?? 0,
            remaining = Math.max(0, Math.min(INDIVIDUAL_LIMIT - gp, left)),
            st = playerStats[p.id],
            gl = p.gLeagueStats;
          const eligible = canAssignToGLeague(team, p, date);
          const terms = standardTerms(team, p, cba, year, date);
          return (
            <section key={p.id} className="tw-member" data-active={player === p}>
              <div className="tw-row">
                <button type="button" className="player-link" onClick={() => openPlayerProfile(p.id)}>
                  {p.name}
                </button>
                <strong>{p.ovr}</strong>
              </div>
              <small>
                {p.pos} · {p.age}세 ·{' '}
                {p.injury ? '부상 재활' : p.gLeagueAssigned ? 'G리그 파견 중' : 'NBA 동행'}
              </small>
              <div className="tw-row">
                <span>NBA {gp} / 50경기</span>
                <b className={remaining <= 5 ? 'tw-alert' : ''}>{remaining}경기 가능</b>
              </div>
              <progress max={INDIVIDUAL_LIMIT} value={gp} aria-label={p.name + ' 정규시즌 출전'} />
              <small>
                {st?.gp
                  ? 'NBA 평균 ' + (st.min / st.gp).toFixed(1) + '분 · ' + (st.pts / st.gp).toFixed(1) + '점'
                  : '정규시즌 출전 기록 없음'}
              </small>
              <small>
                {gl?.gp
                  ? 'G리그 ' + gl.gp + '경기 · ' + gl.ppg.toFixed(1) + '점 · ' + gl.apg.toFixed(1) + '도움'
                  : 'G리그 출전 기록 없음'}
              </small>
              {gl?.recent?.length ? (
                <details className="tw-last">
                  <summary>평균 {gl.mpg}분 · 최근 G리그 기록</summary>
                  {gl.recent.map((g) => (
                    <small key={g.date}>
                      {g.date.slice(5)}　{g.min}분 · {g.pts}점 {g.reb}리바운드 {g.ast}도움
                    </small>
                  ))}
                </details>
              ) : null}
              {!p.gLeagueAssigned && eligible.reason && <small>{eligible.reason}</small>}
              <div className="tw-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={locked || (!p.gLeagueAssigned && !eligible.allowed)}
                  title={p.gLeagueAssigned ? 'NBA 복귀' : eligible.reason}
                  onClick={() => (p.gLeagueAssigned ? recallFromGLeague(p.id) : sendPlayerToGLeague(p.id))}
                >
                  {p.gLeagueAssigned ? '콜업' : 'G리그 배정'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm tw-select"
                  disabled={locked || !!terms.blocked}
                  title={terms.blocked}
                  aria-pressed={player === p}
                  onClick={() => {
                    choose(player === p ? undefined : p.id);
                    term(1);
                  }}
                >
                  정규 전환 검토
                </button>
              </div>
              {terms.blocked && <small className="tw-alert">{terms.blocked}</small>}
            </section>
          );
        })}
      </div>
      {!tw.length && <small>투웨이 계약 중인 선수가 없습니다.</small>}
      {quote && player && !locked && !quote.blocked && (
        <div className="tw-review" id="tw-review">
          <div className="tw-row">
            <h4>
              <ReceiptText size={16} /> {player.name} · 정규 계약
            </h4>
            <div className="tw-actions">
              {([1, 2] as const).map((n) => (
                <button
                  type="button"
                  key={n}
                  className="btn btn-sm"
                  aria-pressed={n === years}
                  onClick={() => term(n)}
                >
                  {n === 1 ? '시즌 잔여' : '잔여 + 다음 시즌'}
                </button>
              ))}
            </div>
          </div>
          <div className="tw-costs">
            <div>
              <small>올 시즌 일할 연봉</small>
              <b>{formatMoney(quote.salary)}</b>
            </div>
            <div>
              <small>다음 시즌 보장</small>
              <b>{years === 2 ? formatMoney(quote.following) : '없음'}</b>
            </div>
            <div>
              <small>전환 후 팀 급여</small>
              <b>{formatMillions(quote.cost)}</b>
            </div>
            <div>
              <small>사치세 기준 {quote.cost > cba.luxuryTax ? '초과' : '여유'}</small>
              <b>{formatMillions(Math.abs(cba.luxuryTax - quote.cost))}</b>
            </div>
          </div>
          <div className="tw-row">
            <small>
              전환 시 총 {formatMoney(total)} 보장 · 투웨이 복귀 불가
              {player.gLeagueAssigned ? ' · 전환 즉시 1군 복귀' : ''}
            </small>
            <button
              type="button"
              id="tw-confirm"
              className="btn btn-sm btn-primary"
              onClick={() => {
                promoteTwoWay(player.id, years);
                choose(undefined);
              }}
            >
              {years}년 정규 계약 확정
            </button>
          </div>
        </div>
      )}
      {affiliate.length > 0 && (
        <div className="tw-member">
          <strong>Exhibit 10 · 산하 구단 합류</strong>
          <small>합류 장려금 1인당 $75,000 · NBA 계약은 모든 구단과 가능합니다.</small>
          {affiliate.map((f) => {
            const g = f.gLeagueStats;
            return (
              <div className="tw-row" key={f.id}>
                <b>
                  {f.name} · {f.pos}
                </b>
                <small>
                  {g?.gp
                    ? g.gp +
                      '경기 · 평균 ' +
                      g.mpg +
                      '분 · ' +
                      g.ppg +
                      '점 · ' +
                      g.rpg +
                      '리바운드 · ' +
                      g.apg +
                      '도움'
                    : 'G리그 출전 대기'}
                </small>
                {candidates.includes(f) && (
                  <button className="btn btn-sm" onClick={() => select(f.id)}>
                    투웨이 검토
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {marketOpen && (
        <section id="tw-recruit" className="tw-member">
          <div className="tw-row">
            <div>
              <strong>투웨이 영입 · {candidates.length}명</strong>
              <br />
              <small>3월 4일까지 · 경력 3년 이하 중 제안 수락 의사가 있는 선수</small>
            </div>
            {candidates.length > 0 && (
              <select
                aria-label="투웨이 영입 대상"
                value={focused?.id ?? ''}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">후보 선택</option>
                {candidates.map((f) => (
                  <option value={f.id} key={f.id}>
                    {f.name} · {f.pos} · {f.age}세 · OVR {f.ovr}
                  </option>
                ))}
              </select>
            )}
          </div>
          {focused && (
            <div className="tw-row">
              <small>
                시즌 잔여 {formatMoney(twoWayPay(cba, year, date))} · 팀 급여 제외 · {focused.name}
              </small>
              <button
                type="button"
                id="tw-fill"
                className="btn btn-sm btn-sky"
                onClick={() => {
                  recruitTwoWay(focused.id);
                  select('');
                }}
              >
                투웨이 계약 확정
              </button>
            </div>
          )}
        </section>
      )}
      <small>
        정규시즌은 1인 50경기까지 출전합니다. 정규 계약 15명 미만인 날에는 투웨이 선수의 출전 합계도 90경기로
        제한됩니다. 플레이오프에 출전하려면 정규시즌 종료 전 전환해야 합니다.
      </small>
      {deals.map((d) => (
        <div className="tw-done" key={d.id}>
          <CheckCircle2 size={15} />
          {d.date} · {d.name} 정규 계약 전환
        </div>
      ))}
    </section>
  );
}
