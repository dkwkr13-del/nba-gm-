import { Dices, FastForward, GraduationCap, RefreshCw, Sparkles } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatMoney, getOvrTier } from '../utils/format';

export function OffseasonTab() {
  const {
    teams,
    userTeamId,
    playoffs,
    offseason,
    upcomingDraftClass,
    seasonStartYear,
    startDraftLottery,
    draftProspectForUser,
    simToNextUserDraftPick,
    simRestOfDraft,
    startNextSeason,
  } = useGameStore();

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const seasonFinished = playoffs?.stage === 'complete';
  const currentTeamId = offseason ? offseason.draftOrder[offseason.currentPickIdx] : null;
  const isUserOnClock = offseason?.stage === 'draft' && currentTeamId === userTeamId;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Offseason Control Banner */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <GraduationCap size={18} color="#fdb927" />
            {seasonStartYear + 1} NBA 드래프트 & 오프시즌 센터
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!seasonFinished && (
              <span className="badge badge-muted">플레이오프 종료 후 오프시즌(로터리·드래프트) 활성화</span>
            )}
            {seasonFinished && !offseason && (
              <button id="btn-start-lottery" className="btn btn-primary" onClick={startDraftLottery}>
                <Dices size={14} />
                {seasonStartYear + 1} 드래프트 로터리 추첨 시작
              </button>
            )}
            {offseason?.stage === 'draft' && (
              <>
                {!isUserOnClock && (
                  <button id="btn-sim-to-user-pick" className="btn btn-primary" onClick={simToNextUserDraftPick}>
                    <FastForward size={14} />
                    내 픽까지 진행
                  </button>
                )}
                <button id="btn-sim-rest-draft" className="btn" onClick={simRestOfDraft}>
                  남은 1라운드 일괄 지명
                </button>
              </>
            )}
            {offseason?.stage === 'ready_next_season' && (
              <button id="btn-start-next-season" className="btn btn-primary" onClick={startNextSeason}>
                <RefreshCw size={14} />
                성장/쇠퇴 정산 & {seasonStartYear + 1}-{String(seasonStartYear + 2).slice(2)} 시즌 개막!
              </button>
            )}
          </div>
        </div>

        <div className="panel-body">
          {!offseason ? (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {seasonFinished
                ? `2026-27 시즌이 완료되었습니다! 상단의 [드래프트 로터리 추첨 시작]을 눌러 ${seasonStartYear + 1} NBA 드래프트를 진행하세요.`
                : `현재 ${seasonStartYear + 1} 드래프트 클래스 빅보드(${upcomingDraftClass.length}명)를 미리 스카우팅할 수 있습니다. 정규시즌과 플레이오프가 끝나면 로터리 추첨과 드래프트가 열립니다.`}
            </div>
          ) : offseason.stage === 'draft' ? (
            <div
              style={{
                padding: 14,
                borderRadius: 'var(--radius-md)',
                background: isUserOnClock ? 'rgba(232, 23, 75, 0.14)' : 'var(--bg-elevated)',
                border: `1px solid ${isUserOnClock ? 'rgba(232, 23, 75, 0.45)' : 'var(--border-subtle)'}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <span className={`badge ${isUserOnClock ? 'badge-red' : 'badge-sky'}`}>
                  ON THE CLOCK · 1R #{offseason.currentPickIdx + 1}
                </span>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {teamMap.get(currentTeamId ?? '')?.name} 지명 차례
                </div>
              </div>
              <div style={{ fontSize: 13, color: isUserOnClock ? '#fdb927' : 'var(--text-secondary)' }}>
                {isUserOnClock
                  ? '아래 빅보드에서 원하는 유망주의 [지명하기] 버튼을 클릭하세요!'
                  : 'AI 팀 차례입니다. [내 픽까지 진행]을 눌러 빠르게 진행할 수 있습니다.'}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#4ade80', fontWeight: 600 }}>
              <Sparkles size={16} />
              {offseason.draftYear} NBA 1라운드 드래프트(30픽) 완료! 상단 버튼으로 선수 성장/쇠퇴 정산 및 다음 시즌으로 넘어가세요.
            </div>
          )}
        </div>
      </div>

      {/* Draft Board + Draft Results Split */}
      <div style={{ display: 'grid', gridTemplateColumns: offseason ? '1.35fr 1fr' : '1fr', gap: 18 }}>
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              {offseason ? `${offseason.draftYear} 드래프트 가용 유망주` : `${seasonStartYear + 1} 드래프트 스카우팅 빅보드`}
            </h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {(offseason ? offseason.availableProspects : upcomingDraftClass).length}명
            </span>
          </div>
          <div className="table-wrap" style={{ maxHeight: 540, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>유망주</th>
                  <th>POS</th>
                  <th>AGE</th>
                  <th>OVR / POT</th>
                  <th>아키타입 / 스카우팅</th>
                  {isUserOnClock && <th>지명</th>}
                </tr>
              </thead>
              <tbody>
                {(offseason ? offseason.availableProspects : upcomingDraftClass).slice(0, 45).map((pr) => (
                  <tr key={pr.id}>
                    <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                      #{pr.rank}
                    </td>
                    <td>
                      <strong>{pr.name}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {pr.origin} · {pr.measurements}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-muted">{pr.pos}</span>
                    </td>
                    <td className="font-mono">{pr.age}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={`ovr-pill ovr-${getOvrTier(pr.ovr)}`}>{pr.ovr}</span>
                        <span className="font-mono" style={{ fontSize: 11, color: '#fdb927' }}>
                          POT {pr.potential}
                        </span>
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      <div>{pr.archetype}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{pr.summary}</div>
                    </td>
                    {isUserOnClock && (
                      <td>
                        <button
                          id={`btn-draft-${pr.id}`}
                          className="btn btn-sm btn-primary"
                          onClick={() => draftProspectForUser(pr.id)}
                        >
                          지명하기
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {offseason && (
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">1라운드 지명 결과 ({offseason.selections.length} / 30)</h3>
            </div>
            <div className="table-wrap" style={{ maxHeight: 540, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>픽</th>
                    <th>팀</th>
                    <th>지명 선수</th>
                    <th>연봉</th>
                  </tr>
                </thead>
                <tbody>
                  {offseason.selections.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                        아직 지명이 시작되지 않았습니다.
                      </td>
                    </tr>
                  ) : (
                    offseason.selections.map((sel) => {
                      const t = teamMap.get(sel.teamId);
                      return (
                        <tr key={sel.pickNumber} className={sel.teamId === userTeamId ? 'row-selected' : ''}>
                          <td className="font-mono">#{sel.pickNumber}</td>
                          <td>
                            <span
                              className="team-monogram"
                              style={{ width: 26, height: 22, fontSize: 10, background: t?.colors.primary ?? '#334155' }}
                            >
                              {sel.teamId}
                            </span>
                          </td>
                          <td>
                            <strong>{sel.prospect.name}</strong>{' '}
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              ({sel.prospect.pos}, OVR {sel.prospect.ovr})
                            </span>
                          </td>
                          <td className="font-mono" style={{ fontSize: 12 }}>
                            {formatMoney(sel.salary)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
