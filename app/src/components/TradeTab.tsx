import { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, XCircle } from 'lucide-react';
import { evaluateTradeAI, type TradePickItem, validateTradeCBA } from '../engine/tradeEngine';
import { useGameStore } from '../store/gameStore';
import type { Team } from '../types/game';
import { formatMillions, formatMoney, getCapTier, getOvrTier } from '../utils/format';

function getTradablePicks(team: Team): TradePickItem[] {
  const years = ['2027', '2028', '2029', '2030', '2031', '2032', '2033'];
  const out: TradePickItem[] = [];
  for (const yr of years) {
    const p1 = team.picks.firstRound[yr] ?? '';
    const p2 = team.picks.secondRound[yr] ?? '';
    if (p1 && !p1.toLowerCase().startsWith('to ') && !p1.toLowerCase().includes('forfeited') && !p1.toLowerCase().includes('frozen')) {
      out.push({ year: yr, round: '1R', desc: p1 });
    }
    if (p2 && !p2.toLowerCase().startsWith('to ')) {
      out.push({ year: yr, round: '2R', desc: p2 });
    }
  }
  return out;
}

export function TradeTab() {
  const { teams, userTeamId, cba, currentDate, executeTrade } = useGameStore();
  const userTeam = teams.find((t) => t.id === userTeamId);
  const otherTeams = useMemo(() => teams.filter((t) => t.id !== userTeamId), [teams, userTeamId]);

  const [partnerId, setPartnerId] = useState<string>(otherTeams[0]?.id ?? '');
  const [userSelPlayers, setUserSelPlayers] = useState<string[]>([]);
  const [partnerSelPlayers, setPartnerSelPlayers] = useState<string[]>([]);
  const [userSelPicks, setUserSelPicks] = useState<string[]>([]);
  const [partnerSelPicks, setPartnerSelPicks] = useState<string[]>([]);
  const [aiResponse, setAiResponse] = useState<{ accepted: boolean; comment: string } | null>(null);

  const partnerTeam = teams.find((t) => t.id === partnerId) ?? otherTeams[0];
  if (!userTeam || !partnerTeam) return null;

  const userPicksAvail = getTradablePicks(userTeam);
  const partnerPicksAvail = getTradablePicks(partnerTeam);

  const uPlayersOut = userTeam.players.filter((p) => userSelPlayers.includes(p.id));
  const pPlayersOut = partnerTeam.players.filter((p) => partnerSelPlayers.includes(p.id));
  const uPicksOut = userPicksAvail.filter((pk) => userSelPicks.includes(`${pk.year}-${pk.round}`));
  const pPicksOut = partnerPicksAvail.filter((pk) => partnerSelPicks.includes(`${pk.year}-${pk.round}`));

  const cbaCheck = validateTradeCBA(
    userTeam,
    partnerTeam,
    uPlayersOut,
    pPlayersOut,
    uPicksOut,
    pPicksOut,
    cba,
    currentDate
  );

  const aiEval = evaluateTradeAI(partnerTeam, uPlayersOut, pPlayersOut, uPicksOut, pPicksOut);

  const toggleId = (list: string[], id: string, setter: (v: string[]) => void) => {
    setAiResponse(null);
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleChangePartner = (id: string) => {
    setPartnerId(id);
    setPartnerSelPlayers([]);
    setPartnerSelPicks([]);
    setAiResponse(null);
  };

  const handlePropose = async () => {
    if (!cbaCheck.valid) return;
    setAiResponse({ accepted: aiEval.accepted, comment: aiEval.gmComment });
    if (aiEval.accepted) {
      await executeTrade(
        partnerTeam.id,
        userSelPlayers,
        partnerSelPlayers,
        uPicksOut.map((k) => ({ year: k.year, round: k.round })),
        pPicksOut.map((k) => ({ year: k.year, round: k.round }))
      );
      setUserSelPlayers([]);
      setPartnerSelPlayers([]);
      setUserSelPicks([]);
      setPartnerSelPicks([]);
    }
  };

  const uCap = getCapTier(userTeam.payroll, cba);
  const pCap = getCapTier(partnerTeam.payroll, cba);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Trade Summary & CBA Validator */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <ArrowLeftRight size={17} color="#fdb927" />
            2026-27 NBA CBA 트레이드 머신 (데드라인: 2027.02.04)
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>협상 상대:</span>
            <select
              id="select-trade-partner"
              className="search-input"
              style={{ minWidth: 220 }}
              value={partnerTeam.id}
              onChange={(e) => handleChangePartner(e.target.value)}
            >
              {otherTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.abbr} — {t.name} ({t.gm.direction})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            <div style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                {userTeam.abbr} 송출 → 수령 연봉
              </div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 700 }}>
                {formatMillions(cbaCheck.userOutSalary)} → {formatMillions(cbaCheck.userInSalary)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                허용 최대 수령: {formatMillions(cbaCheck.userMaxIn)} ({uCap.label})
              </div>
            </div>

            <div style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                {partnerTeam.abbr} 송출 → 수령 연봉
              </div>
              <div className="font-mono" style={{ fontSize: 15, fontWeight: 700 }}>
                {formatMillions(cbaCheck.partnerOutSalary)} → {formatMillions(cbaCheck.partnerInSalary)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                허용 최대 수령: {formatMillions(cbaCheck.partnerMaxIn)} ({pCap.label})
              </div>
            </div>

            <div style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                AI 단장 관심도 ({partnerTeam.gm.name} · {partnerTeam.gm.direction})
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="rating-bar-bg" style={{ flex: 1, height: 10 }}>
                  <div
                    className="rating-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.round(aiEval.ratio * 85))}%`,
                      background: aiEval.accepted ? '#22c55e' : aiEval.ratio >= 0.8 ? '#f59e0b' : '#e8174b',
                    }}
                  />
                </div>
                <strong className="font-mono" style={{ fontSize: 13 }}>
                  {Math.round(aiEval.ratio * 100)}%
                </strong>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                {partnerTeam.gm.tradeStance}
              </div>
            </div>
          </div>

          {/* CBA Validation Banner */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {cbaCheck.valid ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#4ade80', fontWeight: 600, fontSize: 13 }}>
                  <CheckCircle2 size={16} />
                  2026-27 NBA CBA 규정 통과 — 트레이드 제안 가능
                </div>
              ) : (
                cbaCheck.reasons.map((r, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#fb7185', fontSize: 12 }}>
                    <XCircle size={14} />
                    {r}
                  </div>
                ))
              )}
            </div>

            <button
              id="btn-propose-trade"
              className="btn btn-primary"
              disabled={!cbaCheck.valid}
              onClick={handlePropose}
            >
              <ArrowLeftRight size={14} />
              트레이드 제안하기
            </button>
          </div>

          {aiResponse && (
            <div
              style={{
                padding: 12,
                borderRadius: 'var(--radius-sm)',
                background: aiResponse.accepted ? 'rgba(34, 197, 94, 0.14)' : 'rgba(232, 23, 75, 0.12)',
                border: `1px solid ${aiResponse.accepted ? 'rgba(34, 197, 94, 0.4)' : 'rgba(232, 23, 75, 0.4)'}`,
                fontSize: 13,
                color: aiResponse.accepted ? '#4ade80' : '#fb7185',
                fontWeight: 600,
              }}
            >
              {aiResponse.comment}
            </div>
          )}
        </div>
      </div>

      {/* Dual Team Asset Selector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 18 }}>
        {[
          {
            team: userTeam,
            selPlayers: userSelPlayers,
            setSelPlayers: setUserSelPlayers,
            picksAvail: userPicksAvail,
            selPicks: userSelPicks,
            setSelPicks: setUserSelPicks,
            tag: '내 팀 송출 자산',
          },
          {
            team: partnerTeam,
            selPlayers: partnerSelPlayers,
            setSelPlayers: setPartnerSelPlayers,
            picksAvail: partnerPicksAvail,
            selPicks: partnerSelPicks,
            setSelPicks: setPartnerSelPicks,
            tag: '상대 팀 영입 대상',
          },
        ].map(({ team, selPlayers, setSelPlayers, picksAvail, selPicks, setSelPicks, tag }) => (
          <div key={team.id} className="panel">
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="team-monogram" style={{ width: 28, height: 28, fontSize: 12, background: team.colors.primary }}>
                  {team.abbr}
                </span>
                <h3 className="panel-title">{team.name}</h3>
              </div>
              <span className="badge badge-muted">{tag}</span>
            </div>

            <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 32 }}>선택</th>
                    <th>선수명</th>
                    <th>POS</th>
                    <th>OVR</th>
                    <th>26-27 연봉</th>
                  </tr>
                </thead>
                <tbody>
                  {[...team.players]
                    .filter((p) => !p.isTwoWay)
                    .sort((a, b) => b.salary - a.salary)
                    .map((p) => {
                      const checked = selPlayers.includes(p.id);
                      return (
                        <tr
                          key={p.id}
                          className={checked ? 'row-selected' : ''}
                          style={{ cursor: 'pointer' }}
                          onClick={() => toggleId(selPlayers, p.id, setSelPlayers)}
                        >
                          <td>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {}}
                            />
                          </td>
                          <td>
                            <strong>{p.name}</strong>{' '}
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({p.age}세)</span>
                          </td>
                          <td>{p.pos}</td>
                          <td>
                            <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                          </td>
                          <td className="font-mono">{formatMoney(p.salary)}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            <div className="panel-body" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                트레이드 가능 드래프트 픽 ({picksAvail.length}개)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {picksAvail.map((pk) => {
                  const key = `${pk.year}-${pk.round}`;
                  const active = selPicks.includes(key);
                  return (
                    <button
                      key={key}
                      className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                      onClick={() => toggleId(selPicks, key, setSelPicks)}
                      title={pk.desc}
                    >
                      {pk.year} {pk.round}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
