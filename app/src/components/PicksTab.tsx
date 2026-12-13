import { Layers } from 'lucide-react';
import { useState } from 'react';
import { ledgerOf, marketable } from '../engine/pickLedger';
import { SourceDesk } from './SourceDesk';
import { pickNote } from '../engine/pickNotes';
import './pickDesigner.css';
import { useGameStore } from '../store/gameStore';

function classifyPick(text: string): { label: string; tone: 'green' | 'sky' | 'amber' | 'red' } {
  const low = text.toLowerCase();
  if (low.includes('forfeited')) return { label: '몰수', tone: 'red' };
  if (low.startsWith('to ') && !low.includes('+')) return { label: '트레이드됨', tone: 'red' };
  if (
    low.includes('swap') ||
    low.includes('more fav') ||
    low.includes('less fav') ||
    low.includes('most fav')
  ) {
    return { label: '스왑 / 복합', tone: 'amber' };
  }
  if (low.includes('+')) return { label: '복수 보유', tone: 'sky' };
  return { label: '자팀 보유', tone: 'green' };
}

export function PicksTab() {
  const { teams, userTeamId, seasonStartYear, offseason } = useGameStore();
  const [selected, setTeam] = useState('');
  const [audit, setAudit] = useState(false);
  const team = teams.find((t) => t.id === (selected || userTeamId));
  if (!team) return null;
  const start = (offseason?.draftYear ?? seasonStartYear) + 1;
  if (team.picks.ledger) {
    const book = ledgerOf(team);
    const all = teams.flatMap((t) => (t.picks.ledger ? [ledgerOf(t)] : []));
    const incoming = all.flatMap((l) => l.debts.filter((d) => d.to === team.id));
    const swaps = all.flatMap((l) =>
      l.swaps.filter((s) => s.order.includes(team.id) || s.inputs.some((v) => v.from === team.id))
    );
    const history = all
      .flatMap((l) => l.history)
      .filter((h) => h.ownerTeamId === team.id || h.originalTeamId === team.id)
      .sort((a, b) => b.year! - a.year! || a.pickNumber - b.pickNumber);
    return (
      <section className="panel pk-ledger">
        <div className="panel-header">
          <h2 className="panel-title">
            <Layers size={18} color="#fdb927" />
            {team.id} 지명권 원장
          </h2>
          <button id="pk-audit" aria-pressed={audit} onClick={() => setAudit(!audit)}>
            {audit ? '원장으로 돌아가기' : '지명권 검증'}
          </button>
          <select aria-label="지명권 구단" value={team.id} onChange={(e) => setTeam(e.target.value)}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} · {t.name}
              </option>
            ))}
          </select>
        </div>
        {audit ? (
          <SourceDesk team={team.id} start="picks" key={team.id} />
        ) : (
          <div className="panel-body">
            <p>
              거래 가능 {book.assets.filter(marketable).length}장 · 이월 의무 {book.debts.length}건 · 조건부
              수령 {incoming.length}건 · 스왑 {swaps.length}건
            </p>
            <small>
              원구단과 현재 권리자를 구분합니다. 추첨 전 기존 복합 조건은 원구단에 표시되며 배분이 확정된 후
              정산 기록에 남습니다.
            </small>
            {book.freeze?.length ? (
              <section className="pk-design" id="pk-freeze" aria-label="동결 픽">
                <strong className="pk-mark">2차 에이프런 · 동결 픽 {book.freeze.length}장</strong>
                {book.freeze.map((f) => (
                  <div className="pk-line" key={f.year}>
                    <b>{f.year}년 1라운드</b>
                    <span>
                      {f.last
                        ? '맨 뒤 배정 확정'
                        : '재초과 ' + f.over + '/2회 · 기준 이하 ' + f.under + '/3회'}
                    </span>
                  </div>
                ))}
                <small>
                  동결 이후 4시즌 동안 정규시즌 종료일 급여로 판정합니다. 두 번 더 초과하면 1라운드 맨 뒤로
                  이동하고, 세 번 기준 이하를 유지하면 거래할 수 있습니다.
                </small>
              </section>
            ) : null}
            <div className="picks-grid" style={{ marginTop: 14 }}>
              {Array.from({ length: 7 }, (_, i) => start + i).map((y) => (
                <div className="pick-year-card" key={y}>
                  <div className="pk-line">
                    <b className="pick-year-title">{y}</b>
                    <small>{y === start ? '다음 드래프트' : y - start + '년 뒤'}</small>
                  </div>
                  {book.assets
                    .filter((a) => a.year === y)
                    .sort((a, b) => a.round - b.round)
                    .map((a) => (
                      <div className="pk-entry" key={a.id}>
                        <div className="pk-line">
                          <b>
                            {a.round}R · {a.original} 원픽
                          </b>
                          <span
                            className={
                              'badge badge-' + (marketable(a) ? 'green' : a.forfeit ? 'red' : 'amber')
                            }
                          >
                            {a.forfeit ? '몰수' : a.frozen ? '동결' : a.lock ? '조건부' : '거래 가능'}
                          </span>
                        </div>
                        {a.lock && (
                          <small>
                            {book.revision === 11 && a.lock.startsWith('기존 조건')
                              ? (pickNote(a.id)?.title ?? a.lock)
                              : a.lock}
                          </small>
                        )}
                        {a.trail?.length && (
                          <small>
                            {a.trail.join(' → ')} → {team.id}
                          </small>
                        )}
                      </div>
                    ))}
                  {incoming
                    .filter((d) => Number((d.firstIds[0] ?? d.seconds[0]).split(':')[1]) === y)
                    .map((d) => (
                      <div key={d.key} className="pk-entry">
                        <b>{d.from}에서 조건부 수령</b>
                        <br />
                        <small>
                          {d.levels.map((v) => (v ? 'Top ' + v : '무보호')).join(' → ')} · 대체 2R{' '}
                          {d.seconds.length}장
                        </small>
                      </div>
                    ))}
                  {swaps
                    .filter((s) => s.year === y)
                    .map((s) => (
                      <small key={s.inputs[0].assetId}>스왑 순서　{s.order.join(' → ')}</small>
                    ))}
                  {!book.assets.some((a) => a.year === y) && <small>보유한 개별 픽 없음</small>}
                </div>
              ))}
            </div>
            <details open>
              <summary>거래와 이월 내역 · 최근 {book.events.length}건</summary>
              {book.events.map((v, i) => (
                <div className="pk-history" key={i}>
                  {v}
                </div>
              ))}
            </details>
            <details open>
              <summary>연도별 정산 기록</summary>
              {history.map((h) => (
                <div className="pk-history" key={h.year + '-' + h.pickNumber}>
                  {h.year}　#{h.pickNumber}　{h.originalTeamId} → {h.ownerTeamId}　{h.viaNote}
                </div>
              ))}
            </details>
            <details>
              <summary>초기 자료의 조건과 기준 연도</summary>
              {Object.keys(team.picks.firstRound).map((y) => (
                <div className="pk-history" key={y}>
                  {y}　{team.picks.firstRound[y]} / {team.picks.secondRound[y]}
                </div>
              ))}
            </details>
          </div>
        )}
      </section>
    );
  }
  const years = ['2027', '2028', '2029', '2030', '2031', '2032', '2033'];

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <Layers size={17} color="#fdb927" />
          {team.name} — 2027~2033 드래프트 픽 자산 (RealGM 최신 기준)
        </h2>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          스텝이언 룰 적용 · 최대 7년 뒤(2033) 픽까지 트레이드 가능
        </span>
      </div>
      <div className="panel-body">
        <div className="picks-grid">
          {years.map((yr) => {
            const p1 = team.picks.firstRound[yr] ?? 'Own 1R';
            const p2 = team.picks.secondRound[yr] ?? 'Own 2R';
            const c1 = classifyPick(p1);
            const c2 = classifyPick(p2);
            return (
              <div key={yr} className="pick-year-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="pick-year-title">{yr} NBA DRAFT</div>
                  {yr === '2027' && <span className="badge badge-sky">다음 드래프트</span>}
                </div>

                <div className="pick-round-box">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 4,
                    }}
                  >
                    <span className="pick-round-label">1ST ROUND</span>
                    <span className={`badge badge-${c1.tone}`}>{c1.label}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.45 }}>{p1}</div>
                </div>

                <div className="pick-round-box">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 4,
                    }}
                  >
                    <span className="pick-round-label">2ND ROUND</span>
                    <span className={`badge badge-${c2.tone}`}>{c2.label}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{p2}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
