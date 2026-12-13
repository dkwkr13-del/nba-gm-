import { useState } from 'react';
import { ArrowUpRight, Binoculars, Check, Star, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { traitLabels, workoutLabels, gradeBoard, medicalNames, rangeText } from '../engine/draftIntel';
import { averages } from '../engine/draftClass';
import { archiveClass, teamNeed } from '../engine/draftSelection';
import { lotterySeeds } from '../engine/draftOrder';
import { Lottery321 } from './Lottery321';
import { DraftHistory } from './DraftHistory';
import { ClassReview } from './LegacyCharts';
import { TeamLogo } from './TeamLogo';
import { RangeChart } from './ProspectFile';
import type { DraftProspect, ScoutingState } from '../types/game';

export function Comparison({
  pool,
  s,
  compare,
  open,
}: {
  pool: DraftProspect[];
  s: ScoutingState;
  compare: (id: string) => void;
  open: (id: string) => void;
}) {
  const { currentDate, teams, userTeamId, toggleBigBoardProspect } = useGameStore();
  const user = teams.find((t) => t.id === userTeamId)!;
  return (
    <section className="dr-compare">
      {pool.map((p) => {
        const rep = s.reports[p.id],
          info = gradeBoard(p, rep, currentDate),
          avg = averages(rep.games ?? []);
        const starred = s.bigBoardIds.includes(p.id);
        return (
          <article key={p.id} className="panel">
            <div className="dr-line">
              <b className="dr-number">#{info.rank}</b>
              <h3>{p.name}</h3>
              <button className="dr-text" aria-label={p.name + ' 비교 제외'} onClick={() => compare(p.id)}>
                <X size={16} />
              </button>
            </div>
            <p>
              {p.pos} · {p.age}세 · {p.origin}
            </p>
            <RangeChart projection={info.projection} />
            <div className="dr-six">
              {(Object.keys(traitLabels) as (keyof typeof traitLabels)[]).map((k) => (
                <div key={k}>
                  {traitLabels[k]}
                  <b data-grade={rep.grades?.[k]}>{rep.grades?.[k] ?? '–'}</b>
                </div>
              ))}
            </div>
            <div className="dr-pair">
              <b>근거</b>
              <span>
                {info.projection.sources ? '출처 ' + info.projection.sources + '개' : '공개 전망'}
                {info.split ? ' · 이견 있음' : ''}
                {info.stale ? ' · 재관찰 권장' : ''}
              </span>
              <b>쇼케이스</b>
              <span>
                {rep.games?.length
                  ? avg.points.toFixed(1) +
                    '점 · ' +
                    avg.rebounds.toFixed(1) +
                    '리바운드 · ' +
                    avg.assists.toFixed(1) +
                    '도움'
                  : '기록 없음'}
              </span>
              <b>팀 수요</b>
              <span>{teamNeed(user, p).reason}</span>
              <b>워크아웃</b>
              <span>
                {rep.tacticalFitPct
                  ? '전술 적합도 ' + rep.tacticalFitPct + '%'
                  : workoutLabels[rep.workoutStatus ?? 'none']}
              </span>
              <b>메디컬</b>
              <span>{medicalNames[rep.workout?.medical ?? rep.combine?.medical ?? 'unknown']}</span>
              <b>강점</b>
              <span>{rep.strengths?.[0] ?? '추가 관찰 필요'}</span>
              <b>과제</b>
              <span>{rep.weaknesses?.[0] ?? '추가 관찰 필요'}</span>
            </div>
            <div className="dr-line">
              <button className="btn btn-sm" onClick={() => toggleBigBoardProspect(p.id)}>
                {starred ? <Check size={13} /> : <Star size={13} />}{' '}
                {starred ? '내 순위 ' + (s.bigBoardIds.indexOf(p.id) + 1) : '빅보드 추가'}
              </button>
              <button className="dr-text" onClick={() => open(p.id)}>
                상세 보고서
                <ArrowUpRight size={14} />
              </button>
            </div>
          </article>
        );
      })}
      {pool.length < 2 && (
        <div className="dr-empty panel">
          <Binoculars size={22} />
          선수 보드에서 비교할 유망주를 2~3명 골라 주세요.
        </div>
      )}
    </section>
  );
}

export function LotteryReport() {
  const { teams, playoffs, offseason, userTeamId, seasonStartYear } = useGameStore();
  const rows = offseason?.lottery ?? lotterySeeds(teams, playoffs, 'preview', seasonStartYear + 1).lottery;
  if(rows[0]?.group) return <Lottery321 firstDay={!offseason && teams.every(t=>!t.wins&&!t.losses)} rows={rows} year={offseason?.draftYear??seasonStartYear+1} mine={userTeamId} off={offseason}/>;
  const sorted = [...rows].sort((a, b) => a.finish - b.finish);
  return (
    <div className="panel dr-review">
      <div className="dr-line">
        <h3>로터리 {offseason?.lottery ? '추첨 결과' : '예상 확률'}</h3>
        <small>플레이오프 비진출 14팀 · 1~4순위 추첨 · 동률 시 확률 균등 배분</small>
      </div>
      {!offseason && (
        <p>
          {playoffs?.series.some((s) => s.round === 1)
            ? '플레이인 결과 반영'
            : '플레이인 종료 전까지 현재 승률 순으로 추정합니다.'}
        </p>
      )}
      <div className="dr-lottery">
        {sorted.map((v) => {
          const owner = offseason?.pickSlots.find(p=>p.round===1&&p.originalTeamId===v.id)?.ownerTeamId;
          const gain = v.start - v.finish;
          return (
            <div className="dr-line" key={v.id} data-mine={v.id === userTeamId || owner === userTeamId}>
              <b className="dr-number">#{v.finish}</b>
              <TeamLogo abbr={v.id} />
              <b>{v.id}</b>
              <span>
                {v.firstWeight === 0
                  ? '1순위 제한'
                  : '1순위 ' + ((v.firstWeight ?? v.weight) / 10).toFixed(2).replace(/0$/, '') + '%'}
              </span>
              {owner && (
                <>
                  <b className={gain > 0 ? 'dr-up' : gain < 0 ? 'dr-down' : ''}>
                    {gain > 0 ? '▲' + gain : gain < 0 ? '▼' + -gain : '–'}
                  </b>
                  <small>{owner === v.id ? '자체 지명권' : '→ ' + owner}</small>
                </>
              )}
            </div>
          );
        })}
      </div>
      {rows.some((v) => v.firstWeight === 0) && (
        <small>2027년 워싱턴 원지명권은 저장소 설정에 따라 2순위부터 추첨합니다.</small>
      )}
      <small>
        표의 확률은 원보유 구단의 추첨 확률입니다. 보호 조건과 스왑, 거래 내역을 반영하면 실제 지명 구단이
        달라질 수 있습니다.
      </small>
    </div>
  );
}

const contracts = {
  stash: '해외 잔류',
  rookie_scale_1r: '루키 스케일',
  second_round_std: '2R 표준',
  two_way: '투웨이',
};
export function Results({ s }: { s: ScoutingState }) {
  const { teams, offseason, userTeamId, openPlayerProfile } = useGameStore();
  const records = [...(offseason ? [archiveClass(offseason)] : []), ...(s.archive ?? [])];
  const [year, setYear] = useState(records[0]?.year);
  const [filter, setFilter] = useState('all');
  const archive = records.find((v) => v.year === year) ?? records[0];
  if (!archive) return <div className="dr-empty panel">첫 지명 이후 결과를 확인할 수 있습니다.</div>;
  const rows = archive.rows;
  const mine = rows.filter((r) => r.teamId === userTeamId);
  const visible = rows.filter(
    (r) =>
      filter === 'all' ||
      (filter === '1' && r.pick <= 30) ||
      (filter === '2' && r.pick > 30) ||
      (filter === 'mine' && r.teamId === userTeamId) ||
      (filter === 'star' && r.boardRank)
  );
  const first = rows.filter((r) => r.pick <= 30);
  const slips = first.filter((r) => Math.abs(r.pick - r.rank) >= 3);
  const available = teams.flatMap((t) => t.players.map((p) => ({ p, teamId: t.id })));
  const reviews = archive.reviews ?? [];
  return (
    <article className="panel dr-review">
      <div className="dr-line">
        <select aria-label="드래프트 연도" value={archive.year} onChange={(e) => setYear(+e.target.value)}>
          {records.map((v) => (
            <option key={v.year} value={v.year}>
              {v.year} 드래프트
            </option>
          ))}
        </select>
        <b>지명 {rows.length}명 · 1R {first.length}명 · 2R {rows.length-first.length}명</b>
        <span>우리 팀 {mine.length}명</span>
        <small>1라운드 공개 순위와 3자리 이상 차이 · {slips.length}명</small>
      </div>
      {mine.length > 0 && (
        <div className="dr-rookies">
          {mine.map((r) => {
            const v = r.projection;
            const range = v?.current;
            return (
              <section key={r.pick}>
                <div className="dr-line">
                  <TeamLogo abbr={r.teamId} />
                  <b>
                    #{r.pick}　{r.name}
                  </b>
                  <small>
                    {r.pos} · {contracts[r.contract]}
                  </small>
                </div>
                <p>
                  {r.reason ?? '지명 사유 미기록'} · 공개 #{r.rank}
                  {r.boardRank ? ' · 내 순위 #' + r.boardRank : ''}
                </p>
                {r.contract === 'stash' ? (
                  <p>{range ? '당시 추정 ' + rangeText(range) + ' · ' : ''}해외에서 출발</p>
                ) : (
                  <p>
                    {range ? '당시 추정 ' + rangeText(range) + ' → ' : ''}입단 OVR {r.rookieOvr}{' '}
                    {range &&
                      (r.rookieOvr > range[1]
                        ? ' · 예상 상회'
                        : r.rookieOvr < range[0]
                          ? ' · 예상 하회'
                          : ' · 범위 내')}
                  </p>
                )}
                {r.arrival && <p>{r.arrival}</p>}
                {v?.interview && <small>면담　{v.interview}</small>}
                {v?.followUp && <small>추가 질문　{v.followUp}</small>}
              </section>
            );
          })}
        </div>
      )}
      <DraftHistory key={archive.year + '-history'} archive={archive} />
      <ClassReview key={archive.year} archive={archive} />
      {reviews.map((review) => (
        <p className="dr-note" key={review.year}>
          {review.year}년 후 재평가　{review.summary}
        </p>
      ))}
      <div className="dr-switch">
        {[
          ['all', '전체'],
          ['1', '1라운드'],
          ['2', '2라운드'],
          ['mine', '우리 지명'],
          ['star', '관심 선수'],
        ].map(([key, label]) => (
          <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>
      <div className="dr-log">
        <table>
          <thead>
            <tr>
              {['순번', '구단', '선수', '위치', '공개 순위', '차이', '지명 이유', '계약', '현재'].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const now = available.find(
                ({ p }) =>
                  p.rookieMeta?.prospectId === r.prospectId ||
                  (p.rookieMeta?.draftYear === archive.year && p.rookieMeta.draftPick === r.pick)
              );
              const gap = r.pick - r.rank;
              return (
                <tr key={r.pick} data-mine={r.teamId === userTeamId}>
                  <td>#{r.pick}</td>
                  <td>{r.teamId}</td>
                  <td>
                    {now ? (
                      <button className="dr-text" onClick={() => openPlayerProfile(now.p.id)}>
                        {r.name}
                      </button>
                    ) : (
                      r.name
                    )}
                  </td>
                  <td>{r.pos}</td>
                  <td>#{r.rank}</td>
                  <td className={gap >= 3 ? 'dr-up' : gap <= -3 ? 'dr-down' : ''}>
                    {gap > 0 ? gap + '순위 밀림' : gap < 0 ? -gap + '순위 앞섬' : '–'}
                  </td>
                  <td>{r.reason ?? '기록 없음'}</td>
                  <td>{contracts[r.contract]}</td>
                  <td>{now?.teamId ?? '미등록'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!visible.length && <div className="dr-empty">해당 지명 기록이 없습니다.</div>}
      </div>
    </article>
  );
}

export function CombineResults({
  s,
  pool,
  open,
}: {
  s: ScoutingState;
  pool: DraftProspect[];
  open: (id: string) => void;
}) {
  const [view, setView] = useState('score');
  const entrants = pool.flatMap((p) => {
    const r = s.reports[p.id],
      c = r?.combine;
    if (!c || c.attendance === 'outside') return [];
    const before = r.marketRank ?? p.rank;
    return [{ p, c, before, diff: before - c.rank }];
  });
  const star = entrants.find((v) => v.c.star);
  const attendance = entrants.filter((v) => v.c.attendance === 'full').length;
  const partial = entrants.filter((v) => v.c.attendance === 'limited').length;
  const flags = entrants.filter((v) => v.c.medical === 'review');
  const visible = entrants
    .filter((v) =>
      view === 'medical'
        ? ['review', 'monitor'].includes(v.c.medical)
        : view === 'skipped'
          ? v.c.attendance !== 'full'
          : true
    )
    .sort((a, b) =>
      view === 'gain'
        ? b.diff - a.diff
        : view === 'score'
          ? (b.c.score ?? -1) - (a.c.score ?? -1)
          : a.c.rank - b.c.rank
    );
  return (
    <article className="panel dr-review">
      <div className="dr-line">
        <h3>시카고 컴바인</h3>
        <span>초청 {entrants.length}명</span>
        <small>
          전 항목 {attendance}명 · 일부 참가 {partial}명 · 불참 {entrants.length - attendance - partial}명
        </small>
      </div>
      <div className="dr-rookies">
        {star && (
          <section>
            <div className="dr-line">
              <b className="dr-number">컴바인 스타</b>
              <button className="dr-text" onClick={() => open(star.p.id)}>
                {star.p.name}
                <ArrowUpRight size={14} />
              </button>
            </div>
            <p>
              공개 순위 #{star.before} → #{star.c.rank} · 훈련 종합 {star.c.score}점
            </p>
          </section>
        )}
        <section>
          <div className="dr-line">
            <b>공개 메디컬</b>
            <button className="dr-text" onClick={() => setView('medical')}>
              소견 보기
            </button>
          </div>
          <p>
            정밀 검사 권고 {flags.length}명 · 경과 관찰{' '}
            {entrants.filter((v) => v.c.medical === 'monitor').length}명
          </p>
        </section>
      </div>
      <div className="dr-switch">
        {[
          ['score', '종합 점수'],
          ['gain', '순위 상승'],
          ['medical', '메디컬 주의'],
          ['skipped', '부분·불참'],
        ].map(([id, label]) => (
          <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="dr-log">
        <table>
          <thead>
            <tr>
              {['순위', '변화', '선수', '위치', '종합', '슈팅', '패스', '픽앤롤', '의료진 소견', '관심'].map(
                (label) => (
                  <th key={label}>{label}</th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map(({ p, c, diff }) => (
              <tr key={p.id} data-mine={s.bigBoardIds.includes(p.id)}>
                <td>#{c.rank}</td>
                <td className={diff > 0 ? 'dr-up' : diff < 0 ? 'dr-down' : ''}>
                  {diff > 0 ? '▲' + diff : diff < 0 ? '▼' + -diff : '–'}
                </td>
                <td>
                  <button className="dr-text" onClick={() => open(p.id)}>
                    {p.name}
                    <ArrowUpRight size={13} />
                  </button>
                </td>
                <td>{p.pos}</td>
                <td>
                  {c.score !== undefined ? c.score + '점' : c.attendance === 'limited' ? '부분 참가' : '불참'}
                </td>
                <td>{c.makes !== undefined ? c.makes + '/15' : '–'}</td>
                <td>{c.skills ? c.skills.passing + '/10' : '–'}</td>
                <td>{c.skills ? c.skills.pickRoll + '/10' : '–'}</td>
                <td className={c.medical === 'review' ? 'dr-down' : ''}>{medicalNames[c.medical]}</td>
                <td>{s.bigBoardIds.includes(p.id) ? '★ ' + (s.bigBoardIds.indexOf(p.id) + 1) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <div className="dr-empty">해당하는 선수가 없습니다.</div>}
      </div>
      <small>
        변화는 컴바인 직전 공개 순위 기준입니다. 종합 점수는 당일 검사와 실기 결과를 합산한 값입니다.
      </small>
    </article>
  );
}
