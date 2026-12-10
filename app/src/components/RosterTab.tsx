import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowUpDown, Award, Send, Store, UserMinus } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { Player } from '../types/game';
import { formatMoney, getOvrTier } from '../utils/format';

type SortKey = 'salary' | 'ovr' | 'age' | 'name';

const RATING_LABELS: { key: keyof Player['ratings']; label: string; color: string }[] = [
  { key: 'off', label: 'OFF', color: '#38bdf8' },
  { key: 'def', label: 'DEF', color: '#4ade80' },
  { key: 'sht', label: 'SHT', color: '#fdb927' },
  { key: 'ply', label: 'PLY', color: '#60a5fa' },
  { key: 'ath', label: 'ATH', color: '#fb923c' },
  { key: 'iq', label: 'IQ', color: '#cbd5e1' },
];

export function RosterTab() {
  const {
    teams,
    userTeamId,
    selectedPlayerId,
    setSelectedPlayerId,
    openPlayerProfile,
    userTradeBlockIds,
    toggleUserTradeBlock,
    shopPlayerForOffers,
    waivePlayer,
  } = useGameStore();
  const [sortBy, setSortBy] = useState<SortKey>('salary');
  const team = teams.find((t) => t.id === userTeamId);

  const { standard, twoWays } = useMemo(() => {
    if (!team) return { standard: [], twoWays: [] };
    const cmp = (a: Player, b: Player) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'age') return a.age - b.age;
      return b[sortBy] - a[sortBy];
    };
    return {
      standard: team.players.filter((p) => !p.isTwoWay).sort(cmp),
      twoWays: team.players.filter((p) => p.isTwoWay).sort(cmp),
    };
  }, [team, sortBy]);

  if (!team) return null;

  const selectedPlayer =
    team.players.find((p) => p.id === selectedPlayerId) ?? standard[0] ?? twoWays[0] ?? null;
  const injuredCount = team.players.filter((p) => p.injury).length;
  const expiringCount = standard.filter((p) => p.isExpiring).length;

  return (
    <div>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">표준 로스터</div>
          <div className="kpi-value font-mono">{standard.length} / 15</div>
          <div className="kpi-sub">투웨이 {twoWays.length} / 3 슬롯 사용 중</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">평균 연령 (스탠다드)</div>
          <div className="kpi-value font-mono">
            {(standard.reduce((a, p) => a + p.age, 0) / Math.max(1, standard.length)).toFixed(1)}세
          </div>
          <div className="kpi-sub">만료 예정 계약(exp): {expiringCount}명</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">초기 부상 / 관리 대상</div>
          <div className="kpi-value font-mono" style={{ color: injuredCount > 0 ? '#fb7185' : '#4ade80' }}>
            {injuredCount}명
          </div>
          <div className="kpi-sub">2026-27 프리시즌 시작 기준</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">구단 노트</div>
          <div style={{ fontSize: 13, color: 'var(--text-primary)', marginTop: 4 }}>{team.note}</div>
        </div>
      </div>

      <div className="roster-layout">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              ROSTER ({standard.length}/15 + {twoWays.length} TW)
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ArrowUpDown size={13} color="#94a3b8" />
              {(['salary', 'ovr', 'age', 'name'] as SortKey[]).map((k) => (
                <button
                  key={k}
                  className={`btn btn-sm ${sortBy === k ? 'btn-primary' : ''}`}
                  onClick={() => setSortBy(k)}
                >
                  {k === 'salary' ? '연봉순' : k === 'ovr' ? 'OVR순' : k === 'age' ? '나이순' : '이름순'}
                </button>
              ))}
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>선수명</th>
                  <th>POS</th>
                  <th>AGE</th>
                  <th>OVR</th>
                  <th>26-27 연봉</th>
                  <th>계약 구조</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {standard.map((p) => {
                  const isSel = selectedPlayer?.id === p.id;
                  return (
                    <tr
                      key={p.id}
                      className={`${p.injury ? 'row-injured' : ''} ${isSel ? 'row-selected' : ''}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedPlayerId(p.id)}
                    >
                      <td>
                        <button
                          className="player-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlayerId(p.id);
                            openPlayerProfile(p.id);
                          }}
                          title="선수 스카우팅 카드 열기"
                        >
                          {p.name}
                        </button>
                      </td>
                      <td>
                        <span className="badge badge-muted">{p.pos}</span>
                      </td>
                      <td className="font-mono">{p.age}</td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                      </td>
                      <td className="font-mono">{formatMoney(p.salary)}</td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{p.contract}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {userTradeBlockIds.includes(p.id) && (
                            <span className="badge badge-sky">
                              <Store size={10} />
                              BLOCK
                            </span>
                          )}
                          {p.injury && (
                            <span className="badge badge-red">
                              <Activity size={11} />
                              {p.injury.severity === 'season' ? '시즌아웃' : '부상/관리'}
                            </span>
                          )}
                          {p.isExpiring && (
                            <span className="badge badge-amber">
                              <AlertTriangle size={11} />
                              exp
                            </span>
                          )}
                          {!p.injury && !p.isExpiring && !userTradeBlockIds.includes(p.id) && (
                            <span className="badge badge-green">정상</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {twoWays.length > 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        background: 'rgba(10, 14, 26, 0.6)',
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                      }}
                    >
                      TWO-WAY CONTRACTS ({twoWays.length} / 3 — 샐러리캡 불산입)
                    </td>
                  </tr>
                )}

                {twoWays.map((p) => {
                  const isSel = selectedPlayer?.id === p.id;
                  return (
                    <tr
                      key={p.id}
                      className={`${p.injury ? 'row-injured' : ''} ${isSel ? 'row-selected' : ''}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedPlayerId(p.id)}
                    >
                      <td>
                        <button
                          className="player-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlayerId(p.id);
                            openPlayerProfile(p.id);
                          }}
                          title="선수 스카우팅 카드 열기"
                        >
                          {p.name}
                        </button>
                      </td>
                      <td>
                        <span className="badge badge-muted">{p.pos}</span>
                      </td>
                      <td className="font-mono">{p.age}</td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                      </td>
                      <td className="font-mono">{formatMoney(p.salary)}</td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{p.contract}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <span className="badge badge-sky">TW</span>
                          {p.injury && <span className="badge badge-red">부상</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Player Detail Inspector */}
        {selectedPlayer && (
          <aside className="panel" aria-label="Player Detail">
            <div className="panel-header">
              <div>
                <h3 className="panel-title" style={{ fontSize: 22 }}>
                  {selectedPlayer.name}
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {selectedPlayer.pos} · {selectedPlayer.age}세 · {selectedPlayer.draft}
                </div>
              </div>
              <span className={`ovr-pill ovr-${getOvrTier(selectedPlayer.ovr)}`} style={{ height: 32, fontSize: 19 }}>
                {selectedPlayer.ovr}
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  padding: 12,
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>2026-27 연봉</span>
                  <strong className="font-mono">{formatMoney(selectedPlayer.salary)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>계약 상세</span>
                  <span>{selectedPlayer.contract}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>구분</span>
                  <span>{selectedPlayer.isTwoWay ? '투웨이 (캡 불산입)' : '표준 계약'}</span>
                </div>
              </div>

              {selectedPlayer.injury && (
                <div
                  style={{
                    background: 'rgba(232, 23, 75, 0.12)',
                    border: '1px solid rgba(232, 23, 75, 0.35)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 12,
                    fontSize: 12,
                  }}
                >
                  <div style={{ fontWeight: 700, color: '#fb7185', marginBottom: 4 }}>
                    메디컬 리포트 — {selectedPlayer.injury.injury}
                  </div>
                  <div style={{ color: 'var(--text-primary)' }}>{selectedPlayer.injury.status}</div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  6대 핵심 능력치 (2026-27 초기값)
                </div>
                {RATING_LABELS.map(({ key, label, color }) => {
                  const val = selectedPlayer.ratings[key];
                  return (
                    <div key={key} className="rating-row">
                      <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{label}</span>
                      <div className="rating-bar-bg">
                        <div className="rating-bar-fill" style={{ width: `${val}%`, background: color }} />
                      </div>
                      <span className="font-mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {val}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  id="btn-open-player-profile"
                  className="btn btn-sky"
                  style={{ width: '100%' }}
                  onClick={() => openPlayerProfile(selectedPlayer.id)}
                >
                  <Award size={14} />
                  스카우팅 카드 · 커리어 상세 보기
                </button>
                {!selectedPlayer.isTwoWay && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      id="btn-toggle-trade-block"
                      className={`btn btn-sm ${userTradeBlockIds.includes(selectedPlayer.id) ? 'btn-primary' : ''}`}
                      onClick={() => toggleUserTradeBlock(selectedPlayer.id)}
                    >
                      <Store size={13} />
                      {userTradeBlockIds.includes(selectedPlayer.id) ? '블록 해제' : '블록 등록'}
                    </button>
                    <button
                      id="btn-shop-player"
                      className="btn btn-sm btn-primary"
                      onClick={() => shopPlayerForOffers(selectedPlayer.id)}
                      title="29개 AI 구단에 즉시 영입 오퍼를 요청합니다"
                    >
                      <Send size={13} />
                      AI 오퍼 탐색
                    </button>
                  </div>
                )}
                <button
                  id="btn-waive-selected-player"
                  className="btn btn-danger"
                  style={{ width: '100%' }}
                  onClick={() => waivePlayer(selectedPlayer.id)}
                >
                  <UserMinus size={14} />
                  {selectedPlayer.name} 웨이브 (방출)
                </button>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {selectedPlayer.isTwoWay
                    ? '투웨이 방출 시 데드캡 없이 투웨이 슬롯 1자리가 확보됩니다.'
                    : '트레이드 블록에 등록하거나 [AI 오퍼 탐색]을 누르면 AI 단장들이 소식함으로 공식 영입 오퍼를 보냅니다.'}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
