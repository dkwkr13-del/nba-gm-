import { DollarSign, ShieldAlert } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatMillions, formatMoney, getCapTier } from '../utils/format';

export function FinanceTab() {
  const { teams, userTeamId, cba } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const cap = getCapTier(team.payroll, cba);
  const maxScale = 250_000_000;
  const pct = (val: number) => `${Math.min(100, (val / maxScale) * 100)}%`;

  const gaugeColor =
    cap.tone === 'red'
      ? '#e8174b'
      : cap.tone === 'orange'
        ? '#f97316'
        : cap.tone === 'amber'
          ? '#f59e0b'
          : cap.tone === 'sky'
            ? '#38bdf8'
            : '#22c55e';

  const belowCap = team.payroll < cba.salaryCap;
  const overSecondApron = team.payroll >= cba.secondApron;
  const overFirstApron = team.payroll >= cba.firstApron;

  const exceptions = [
    {
      name: 'Non-Taxpayer MLE',
      amount: cba.nonTaxMle,
      years: '최대 4년',
      available: !belowCap && !overFirstApron && team.hardCap !== '1st',
      note: '사용 시 1st Apron($209.0M) 하드캡 발동',
    },
    {
      name: 'Taxpayer MLE (TLE)',
      amount: cba.taxMle,
      years: '최대 2년',
      available: !belowCap && !overSecondApron,
      note: '럭셔리 택스 초과 ~ 2nd Apron 미만 팀 전용',
    },
    {
      name: 'Room Exception',
      amount: cba.roomMle,
      years: '최대 3년',
      available: belowCap,
      note: '캡 스페이스 보유 팀 전용 (MLE 대체)',
    },
    {
      name: 'Bi-Annual Exception (BAE)',
      amount: cba.bae,
      years: '최대 2년',
      available: !belowCap && !overFirstApron,
      note: '격년 사용 가능, 1st Apron 하드캡 발동',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">총 페이롤 (데드캡 포함)</div>
          <div className="kpi-value font-mono">{formatMillions(team.payroll)}</div>
          <div className="kpi-sub">{cap.detail}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">CBA 상태</div>
          <div style={{ marginTop: 6 }}>
            <span className={`badge badge-${cap.tone}`} style={{ fontSize: 13, padding: '4px 10px' }}>
              {cap.label}
            </span>
          </div>
          <div className="kpi-sub" style={{ marginTop: 8 }}>
            하드캡: {team.hardCap ? `${team.hardCap} Apron 하드캡 적용` : '없음 (Not Hard Capped)'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">데드캡 (Dead Cap)</div>
          <div className="kpi-value font-mono">{formatMillions(team.deadCap)}</div>
          <div className="kpi-sub">{team.deadCapNote}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">트레이드 현금 한도 (26-27)</div>
          <div className="kpi-value font-mono">{formatMillions(cba.tradeCashLimit)}</div>
          <div className="kpi-sub">
            {overSecondApron ? '2nd Apron 초과로 현금 송출 불가' : '시즌 내 송출 가능'}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <DollarSign size={17} color="#fdb927" />
            2026-27 CBA 샐러리캡 임계점 시각화
          </h2>
          <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Cap {formatMillions(cba.salaryCap)} · Tax {formatMillions(cba.luxuryTax)} · 1st {formatMillions(cba.firstApron)} · 2nd {formatMillions(cba.secondApron)}
          </span>
        </div>
        <div className="panel-body">
          <div className="cap-gauge-wrap">
            <div className="cap-gauge-track">
              <div
                className="cap-gauge-fill"
                style={{ width: pct(team.payroll), background: gaugeColor }}
              />
              {[
                { label: 'Floor\n$148.5M', val: cba.salaryFloor },
                { label: 'Cap\n$165.0M', val: cba.salaryCap },
                { label: 'Tax\n$200.4M', val: cba.luxuryTax },
                { label: '1st AP\n$209.0M', val: cba.firstApron },
                { label: '2nd AP\n$221.7M', val: cba.secondApron },
              ].map((m) => (
                <div key={m.label} className="cap-marker" style={{ left: pct(m.val) }}>
                  <div className="cap-marker-label">{m.label}</div>
                </div>
              ))}
            </div>
          </div>

          {overSecondApron && (
            <div
              style={{
                marginTop: 18,
                padding: 12,
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(232, 23, 75, 0.12)',
                border: '1px solid rgba(232, 23, 75, 0.35)',
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
                fontSize: 12,
              }}
            >
              <ShieldAlert size={16} color="#fb7185" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ color: '#fb7185' }}>2nd Apron 제약 활성화 ($221.7M 초과):</strong>{' '}
                Taxpayer MLE·BAE 사용 불가, 바이아웃 영입 차단, 트레이드 100% 매칭(합산 불가), 현금 송출 불가, 7년 뒤 1라운드 픽 동결.
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">2026-27 캡 예외조항 현황 (CBA §83)</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>예외조항</th>
                <th>2026-27 금액</th>
                <th>최대 기간</th>
                <th>가용 여부</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {exceptions.map((ex) => (
                <tr key={ex.name}>
                  <td>
                    <strong>{ex.name}</strong>
                  </td>
                  <td className="font-mono">{formatMoney(ex.amount)}</td>
                  <td>{ex.years}</td>
                  <td>
                    <span className={`badge ${ex.available ? 'badge-green' : 'badge-muted'}`}>
                      {ex.available ? '사용 가능' : '비활성'}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{ex.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
