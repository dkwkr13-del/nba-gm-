import { useMemo, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatMoney, getOvrTier } from '../utils/format';

export function FreeAgentsTab() {
  const { freeAgents, cba, teams, userTeamId, signFreeAgent } = useGameStore();
  const [posFilter, setPosFilter] = useState<'ALL' | 'PG' | 'SG' | 'SF' | 'PF' | 'C'>('ALL');
  const [query, setQuery] = useState('');

  const team = teams.find((t) => t.id === userTeamId);
  const stdCount = team ? team.players.filter((p) => !p.isTwoWay).length : 0;
  const twCount = team ? team.players.filter((p) => p.isTwoWay).length : 0;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return freeAgents
      .filter((fa) => (posFilter === 'ALL' ? true : fa.pos.toUpperCase().includes(posFilter)))
      .filter((fa) => !q || fa.name.toLowerCase().includes(q) || fa.note.toLowerCase().includes(q))
      .sort((a, b) => b.ovr - a.ovr);
  }, [freeAgents, posFilter, query]);

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">
            <UserPlus size={17} color="#38bdf8" />
            2026-27 프리시즌 미계약 FA 시장 ({freeAgents.length}명)
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            현재 로스터: 표준 {stdCount}/15 · 투웨이 {twCount}/3 · 26-27 베테랑 미니멈 캡차지 {formatMoney(cba.vetMinCapHit)}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div className="filter-group">
            {(['ALL', 'PG', 'SG', 'SF', 'PF', 'C'] as const).map((p) => (
              <button
                key={p}
                className={`filter-btn ${posFilter === p ? 'active' : ''}`}
                style={{ height: 30, padding: '0 10px', fontSize: 12 }}
                onClick={() => setPosFilter(p)}
              >
                {p === 'ALL' ? '전체' : p}
              </button>
            ))}
          </div>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search size={13} style={{ position: 'absolute', left: 9, color: 'var(--text-muted)' }} />
            <input
              className="search-input"
              style={{ minWidth: 180, height: 30, paddingLeft: 28, fontSize: 12 }}
              placeholder="FA 선수 검색..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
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
              <th>예상 조건</th>
              <th>스카우팅 노트</th>
              <th>계약 실행</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((fa) => (
              <tr key={fa.id}>
                <td>
                  <strong>{fa.name}</strong>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{fa.draft}</div>
                </td>
                <td>
                  <span className="badge badge-muted">{fa.pos}</span>
                </td>
                <td className="font-mono">{fa.age}</td>
                <td>
                  <span className={`ovr-pill ovr-${getOvrTier(fa.ovr)}`}>{fa.ovr}</span>
                </td>
                <td>
                  <span className="badge badge-sky">{fa.expectedDeal}</span>
                </td>
                <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{fa.note}</td>
                <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      id={`btn-sign-min-${fa.id}`}
                      className="btn btn-sm btn-primary"
                      onClick={() => signFreeAgent(fa.id, cba.vetMinCapHit, '1yr min (2026-27) exp', false)}
                    >
                      미니멈 영입
                    </button>
                    {fa.expectedDeal.includes('TW') && (
                      <button
                        id={`btn-sign-tw-${fa.id}`}
                        className="btn btn-sm btn-sky"
                        onClick={() => signFreeAgent(fa.id, cba.twoWaySalary, 'Two-Way (2026-27)', true)}
                      >
                        투웨이
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
