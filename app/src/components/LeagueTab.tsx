import { useMemo, useState } from 'react';
import { Eye, Globe, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { Team } from '../types/game';
import { formatMillionsShort, formatMoney, getCapTier, getOvrTier } from '../utils/format';

export function LeagueTab() {
  const { teams, cba, userTeamId, openPlayerProfile } = useGameStore();
  const [conf, setConf] = useState<'ALL' | 'East' | 'West'>('ALL');
  const [sortBy, setSortBy] = useState<'ovr' | 'payroll'>('ovr');
  const [inspectTeam, setInspectTeam] = useState<Team | null>(null);

  const sorted = useMemo(() => {
    return teams
      .filter((t) => (conf === 'ALL' ? true : t.conference === conf))
      .sort((a, b) => (sortBy === 'ovr' ? b.teamOvr - a.teamOvr : b.payroll - a.payroll));
  }, [teams, conf, sortBy]);

  return (
    <div>
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Globe size={17} color="#38bdf8" />
            2026-27 NBA 30개 구단 전력 & 페이롤 현황
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div className="filter-group">
              {(['ALL', 'East', 'West'] as const).map((c) => (
                <button
                  key={c}
                  className={`filter-btn ${conf === c ? 'active' : ''}`}
                  style={{ height: 30, padding: '0 10px', fontSize: 12 }}
                  onClick={() => setConf(c)}
                >
                  {c === 'ALL' ? '전체' : c === 'East' ? '동부' : '서부'}
                </button>
              ))}
            </div>
            <button
              className={`btn btn-sm ${sortBy === 'ovr' ? 'btn-primary' : ''}`}
              onClick={() => setSortBy('ovr')}
            >
              OVR순
            </button>
            <button
              className={`btn btn-sm ${sortBy === 'payroll' ? 'btn-primary' : ''}`}
              onClick={() => setSortBy('payroll')}
            >
              페이롤순
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>구단</th>
                <th>OVR</th>
                <th>페이롤</th>
                <th>캡 상태</th>
                <th>기조</th>
                <th>감독 / GM</th>
                <th>조회</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t, idx) => {
                const cap = getCapTier(t.payroll, cba);
                const isUser = t.id === userTeamId;
                return (
                  <tr key={t.id} className={isUser ? 'row-selected' : ''}>
                    <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                      {idx + 1}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className="team-monogram"
                          style={{ width: 28, height: 28, fontSize: 12, background: t.colors.primary }}
                        >
                          {t.abbr}
                        </span>
                        <strong>{t.name}</strong>
                        {isUser && <span className="badge badge-sky">MY TEAM</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`ovr-pill ovr-${getOvrTier(t.teamOvr)}`}>{t.teamOvr}</span>
                    </td>
                    <td className="font-mono">{formatMillionsShort(t.payroll)}</td>
                    <td>
                      <span className={`badge badge-${cap.tone}`}>{cap.label}</span>
                    </td>
                    <td>
                      <span className="badge badge-muted">{t.gm.direction}</span>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      HC {t.coach.name} / GM {t.gm.name}
                    </td>
                    <td>
                      <button className="btn btn-sm" onClick={() => setInspectTeam(t)}>
                        <Eye size={12} />
                        로스터
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {inspectTeam && (
        <div className="modal-backdrop" onClick={() => setInspectTeam(null)}>
          <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  className="team-monogram"
                  style={{ width: 34, height: 34, fontSize: 14, background: inspectTeam.colors.primary }}
                >
                  {inspectTeam.abbr}
                </span>
                <div>
                  <h3 className="panel-title">{inspectTeam.name}</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    페이롤 {formatMillionsShort(inspectTeam.payroll)} · HC {inspectTeam.coach.name} · GM {inspectTeam.gm.name} ({inspectTeam.gm.tradeStance})
                  </div>
                </div>
              </div>
              <button className="btn btn-sm" onClick={() => setInspectTeam(null)}>
                <X size={14} />
                닫기
              </button>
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
                    <th>계약</th>
                  </tr>
                </thead>
                <tbody>
                  {[...inspectTeam.players]
                    .sort((a, b) => Number(a.isTwoWay) - Number(b.isTwoWay) || b.salary - a.salary)
                    .map((p) => (
                      <tr key={p.id}>
                        <td>
                          <button className="player-link" onClick={() => openPlayerProfile(p.id)}>
                            {p.name}
                          </button>{' '}
                          {p.isTwoWay && <span className="badge badge-sky">TW</span>}
                        </td>
                        <td>{p.pos}</td>
                        <td className="font-mono">{p.age}</td>
                        <td>
                          <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                        </td>
                        <td className="font-mono">{formatMoney(p.salary)}</td>
                        <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.contract}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
