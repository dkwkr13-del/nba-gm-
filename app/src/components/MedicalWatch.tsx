import { useState } from 'react';
import { ArrowDown, HeartPulse } from 'lucide-react';
import type { Player } from '../types/game';
import {
  siteHistory,
  siteName,
  siteLabel,
  recoveryRest,
  type Site,
  type SiteGroup,
  type SiteSummary,
} from '../engine/injurySites';
import './medicalWatch.css';

export function MedicalWatch({ player }: { player: Player }) {
  const sites = siteHistory(player);
  const watch = (Object.keys(sites ?? {}) as Site[])
    .flatMap((id) => {
      const v = sites?.[id];
      return v && (v.remaining || v.cases >= 3 || player.injury?.site === id) ? [{ ...v, id }] : [];
    })
    .sort((a, b) => b.remaining - a.remaining || b.cases - a.cases);
  const b2b = recoveryRest(player);
  return (
    <div className="mw-person">
      {watch.length > 0 && (
        <>
          <div className="mw-title">
            <strong>부위별 관리</strong>
            <span>복귀 후 20경기 관찰</span>
          </div>
          {watch.map((v) => (
            <div key={v.id} className="mw-item">
              <div>
                <strong>{siteName(v.id)}</strong>
                <span>누적 {v.cases}회</span>
                <b>
                  {player.injury?.site === v.id
                    ? '재활 중'
                    : v.remaining
                      ? v.remaining + '경기 남음'
                      : '계속 관리'}
                </b>
              </div>
              {v.remaining > 0 && (
                <div className="mw-ticks" aria-hidden="true">
                  {Array.from({ length: 20 }, (_, i) => (
                    <i key={i} className={i < v.remaining ? 'mw-on' : ''} />
                  ))}
                </div>
              )}
              {v.cases >= 3 && <small>세 번 이상 다쳐 이 부위의 기본 부상 위험이 두 배입니다.</small>}
              {v.concussion && v.remaining > 15 && (
                <small>뇌진탕 복귀 직후 추가 관찰 {v.remaining - 15}경기</small>
              )}
            </div>
          ))}
          {!!b2b && <span className="mw-rest">의료진 지시 · 앞으로 {b2b}경기 중 백투백 휴식</span>}
          {!!player.injury?.recurrence && (
            <span className="mw-rest">복귀 관찰 중 같은 부위를 다시 다쳤습니다.</span>
          )}
        </>
      )}
      <small>부상 위험 지수는 피로와 회복 상태를 반영한 100점 기준의 관리 지표입니다.</small>
    </div>
  );
}

const columns = { incidents: '발생', missed: '결장', recurrence: '재발', major: '시즌 아웃' } as const;
type Column = keyof typeof columns;
const order = Object.keys(columns) as Column[];
const count = (n: number) => n.toLocaleString('ko-KR');

export function LeagueInjuries({ year, sites }: { year: number; sites?: SiteSummary }) {
  const [by, sort] = useState<Column>('missed');
  if (!sites)
    return (
      <div className="lc-note" id="league-injuries">
        이 시즌에는 부위별 기록이 없어 리그 합계만 표시합니다.
      </div>
    );
  const rows = (Object.keys(sites) as SiteGroup[])
    .map((id) => ({ id, ...sites[id]! }))
    .sort(
      (a, b) => b[by] - a[by] || b.missed - a.missed || siteLabel(a.id).localeCompare(siteLabel(b.id), 'ko')
    );
  const largest = Math.max(1, ...rows.map((r) => r[by]));
  const total = (k: Column) => rows.reduce((s, r) => s + r[k], 0);
  const missed = total('missed');
  const leader = rows[0];
  if (!leader) return null;
  return (
    <section id="league-injuries" aria-label="부위별 부상과 질병">
      <div className="mw-top">
        <div>
          <div className="lc-kicker">
            <HeartPulse size={16} />
            {year}–{String(year + 1).slice(-2)}　/　정규시즌
          </div>
          <h3>부상·질병과 결장</h3>
        </div>
        <div aria-live="polite">
          <span>
            {columns[by]} 최다　{siteLabel(leader.id)}
          </span>
          <strong>
            {count(leader[by])}
            <small>{by === 'missed' ? '경기' : '건'}</small>
          </strong>
        </div>
      </div>
      <table aria-label="부위별 진단과 실제 결장">
        <thead>
          <tr>
            <th scope="col">부위</th>
            {order.map((k) => (
              <th key={k} scope="col" aria-sort={k === by ? 'descending' : 'none'}>
                <button type="button" onClick={() => sort(k)}>
                  {columns[k]}
                  {k === by && <ArrowDown aria-hidden size={14} />}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">
                <span>{siteLabel(r.id)}</span>
                <i aria-hidden>
                  <i style={{ width: (100 * r[by]) / largest + '%' }} />
                </i>
              </th>
              {order.map((k) => (
                <td key={k} data-amount={k} className={k === by ? 'mw-key' : ''}>
                  {count(r[k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">리그 합계</th>
            {order.map((k) => (
              <td key={k}>{count(total(k))}</td>
            ))}
          </tr>
        </tfoot>
      </table>
      <p>
        발생·재발·시즌 아웃은 건수, 결장은 빠진 선수별 경기 수입니다. 이월 재활은 결장에만 포함됩니다.
        {missed > 0 && ' 복귀 후 20경기 안에 같은 부위를 다치면 재발로 셉니다.'} 열 제목으로 정렬할 수
        있습니다.
      </p>
    </section>
  );
}
