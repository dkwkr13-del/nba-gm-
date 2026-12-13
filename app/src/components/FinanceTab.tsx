import {FinanceDesk} from './FinanceDesk';
import { useMemo } from 'react';
import { DollarSign, ShieldAlert } from 'lucide-react';
import { computeTeamCapSheet, createEmptyExceptionUsage } from '../engine/freeAgencyEngine';
import { useGameStore } from '../store/gameStore';
import { formatMillions, formatMoney, getCapTier } from '../utils/format';

export function FinanceTab() {
  const { teams, userTeamId, cba, freeAgents, freeAgency } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);

  const capSheet = useMemo(() => {
    if (!team) return null;
    const usage = freeAgency?.teamExceptions[team.id] ?? team.finance?.usage??createEmptyExceptionUsage();
    return computeTeamCapSheet(team, freeAgents, cba, usage);
  }, [team, freeAgents, cba, freeAgency]);

  if (!team || !capSheet) return null;

  const cap = getCapTier(team.payroll, cba, capSheet.apronPayroll);
  const maxScale = Math.max(cba.secondApron*1.1,capSheet.apronPayroll*1.02);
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

  const overSecondApron = capSheet.apronPayroll > cba.secondApron;

  const capMarkers: {
    key: string;
    title: string;
    amount: string;
    val: number;
    pos: 'top' | 'bottom';
    color: string;
  }[] = [
    { key: 'floor', title: 'Floor', amount: formatMillions(cba.salaryFloor), val: cba.salaryFloor, pos: 'bottom', color: '#94a3b8' },
    { key: 'cap', title: 'Cap', amount: formatMillions(cba.salaryCap), val: cba.salaryCap, pos: 'top', color: '#38bdf8' },
    { key: 'tax', title: 'Tax', amount: formatMillions(cba.luxuryTax), val: cba.luxuryTax, pos: 'bottom', color: '#fdb927' },
    { key: 'ap1', title: '1st AP', amount: formatMillions(cba.firstApron), val: cba.firstApron, pos: 'top', color: '#fb923c' },
    { key: 'ap2', title: '2nd AP', amount: formatMillions(cba.secondApron), val: cba.secondApron, pos: 'bottom', color: '#fb7185' },
  ];

  const exceptions = [
    {
      name: 'Non-Taxpayer MLE',
      amount: capSheet.nonTaxMleRemaining,
      fullAmount: cba.nonTaxMle,
      years: '최대 4년',
      available: capSheet.canUseNonTaxMle,
      note:
        team.hardCap === '1st'
          ? '1차 에이프런 하드캡 한도 내 잔여분 사용 가능'
          : '3년 이상 또는 납세 MLE 한도 초과 시 1차 하드캡. 단기는 1차선 초과 시 납세 MLE 전환',
    },
    {
      name: 'Taxpayer MLE (TLE)',
      amount: capSheet.taxMleRemaining,
      fullAmount: cba.taxMle,
      years: '최대 2년',
      available: capSheet.canUseTaxMle,
      note:
        team.hardCap === '1st'
          ? '1st Apron 하드캡 구단은 Taxpayer MLE 사용 불가'
          : '2차 에이프런 미만 · 사용 시 2차 하드캡 발동',
    },
    {
      name: 'Room Exception',
      amount: capSheet.roomMleRemaining,
      fullAmount: cba.roomMle,
      years: '최대 3년',
      available: capSheet.canUseRoomMle,
      note: '캡 스페이스 보유 구단 전용 (타 MLE와 중복 사용 불가)',
    },
    {
      name: 'Bi-Annual Exception (BAE)',
      amount: cba.bae,
      fullAmount: cba.bae,
      years: '최대 2년',
      available: capSheet.canUseBae,
      note: '격년 사용 가능 · 사용 시 1차 하드캡 발동',
    },
  ];

  return (
    <FinanceDesk t={team}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">총 페이롤 (데드캡 포함)</div>
          <div className="kpi-value font-mono">{formatMillions(team.payroll)}</div>
          <div className="kpi-sub">{cap.detail}</div>
          <div className="kpi-sub">에이프런 산입액 {formatMoney(capSheet.apronPayroll)}</div>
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
          <div className="kpi-label">시즌 트레이드 현금 한도</div>
          <div className="kpi-value font-mono">{formatMillions(cba.tradeCashLimit)}</div>
          <div className="kpi-sub">
            {overSecondApron ? '2nd Apron 초과로 현금 송출 불가' : '시즌 내 송출 가능'}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2 className="panel-title">
            <DollarSign size={17} color="#fdb927" />
            CBA 급여 한도와 구단 지출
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
              {capMarkers.map((m) => (
                <div
                  key={m.key}
                  className={`cap-marker cap-marker-${m.pos}`}
                  style={{ left: pct(m.val), background: m.color }}
                >
                  <div className={`cap-marker-label cap-marker-label-${m.pos}`}>
                    <span className="cap-marker-title" style={{ color: m.color }}>
                      {m.title}
                    </span>
                    <span className="cap-marker-amt font-mono">{m.amount}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {overSecondApron && (
            <div
              style={{
                marginTop: 14,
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
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            FA 시장 엔진(Cap Sheet)과 실시간 동기화됨
          </span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>예외조항</th>
                <th>가용 금액 (26-27)</th>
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
                  <td className="font-mono">
                    {formatMoney(ex.amount)}
                    {ex.amount < ex.fullAmount && (
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', marginLeft: 6 }}>
                        (한도 {formatMillions(ex.fullAmount)})
                      </span>
                    )}
                  </td>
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
    </FinanceDesk>
  );
}
