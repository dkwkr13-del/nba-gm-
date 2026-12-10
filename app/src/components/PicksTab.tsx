import { Layers } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

function classifyPick(text: string): { label: string; tone: 'green' | 'sky' | 'amber' | 'red' } {
  const low = text.toLowerCase();
  if (low.includes('forfeited')) return { label: '몰수', tone: 'red' };
  if (low.startsWith('to ') && !low.includes('+')) return { label: '트레이드됨', tone: 'red' };
  if (low.includes('swap') || low.includes('more fav') || low.includes('less fav') || low.includes('most fav')) {
    return { label: '스왑 / 복합', tone: 'amber' };
  }
  if (low.includes('+')) return { label: '복수 보유', tone: 'sky' };
  return { label: '자팀 보유', tone: 'green' };
}

export function PicksTab() {
  const { teams, userTeamId } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="pick-round-label">1ST ROUND</span>
                    <span className={`badge badge-${c1.tone}`}>{c1.label}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.45 }}>{p1}</div>
                </div>

                <div className="pick-round-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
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
