import { useState } from 'react';
import { ArrowRightLeft, Plus, ShieldCheck, X } from 'lucide-react';
import type { Team, MultiTeamTradeProposal, TradePickTransfer } from '../types/game';
import {
  availableAssets,
  debtFor,
  draftDistribution,
  protectionLevels,
  type Protection,
  type PickSwap,
} from '../engine/pickLedger';
import './pickDesigner.css';

type Props = {
  teams: Team[];
  proposal: MultiTeamTradeProposal;
  start: number;
  setSwap: (swap: PickSwap | undefined) => void;
  protect: (id: string, rule?: Protection) => void;
};
function Level({
  value,
  set,
  label,
  team,
}: {
  team: Team;
  value: number;
  set: (n: number) => void;
  label: string;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => set(Number(e.target.value))}>
      {protectionLevels(team).map((n) => (
        <option key={n} value={n}>
          {n === 14 ? '로터리' : n === 16 ? 'Top 16 · 로터리' : n ? 'Top ' + n : '무보호'}
        </option>
      ))}
    </select>
  );
}
function Terms({
  pk,
  t,
  start,
  protect,
}: {
  pk: TradePickTransfer;
  t: Team;
  start: number;
  protect: Props['protect'];
}) {
  const rule = pk.protection,
    levels = rule?.levels ?? [0],
    base = Number(pk.year),
    id = pk.assetId!;
  const update = (n: number[]) =>
    protect(id, n[0] ? { levels: n, fallback: n.at(-1) ? (rule?.fallback ?? 'void') : 'void' } : undefined);
  const asset = t.picks.ledger?.assets.find((v) => v.id === id);
  const d = asset && rule ? debtFor(t, asset, pk.toTeamId, rule, start + 7) : undefined;
  return (
    <div className="pk-terms">
      <div className="pk-line">
        <b>
          {pk.fromTeamId} → {pk.toTeamId}
        </b>
        <span>{pk.desc}</span>
      </div>
      <div className="pk-line">
        {levels.map((n, i) => (
          <label key={i}>
            {base + i}
            <Level
              team={t}
              label={base + i + '년 보호'}
              value={n}
              set={(val) => update([...levels.slice(0, i), val, ...(val ? levels.slice(i + 1) : [])])}
            />
            {i > 0 && (
              <button aria-label="이월 삭제" onClick={() => update(levels.slice(0, i))}>
                <X size={14} />
              </button>
            )}
          </label>
        ))}
        {levels.at(-1)! > 0 && base + levels.length <= start + 7 && (
          <button className="btn btn-sm pk-roll" onClick={() => update([...levels, 0])}>
            + 이월
          </button>
        )}
        {!!rule && !!levels.at(-1) && (
          <select
            value={rule.fallback}
            aria-label="마지막 보호 시 처리"
            onChange={(e) => protect(id, { ...rule, fallback: e.target.value as Protection['fallback'] })}
          >
            <option value="void">최종 보호 시 소멸</option>
            <option value="oneSecond">2R 1장 대체</option>
            <option value="twoSeconds">2R 2장 대체</option>
          </select>
        )}
      </div>
      <small>
        {levels
          .map(
            (n, i) =>
              base + i + '년 ' + (n ? '1~' + n + '순위 유지, ' + (n + 1) + '순위부터 양도' : '무조건 양도')
          )
          .join(' → ')}
        {d?.seconds.length ? ' · 대체 ' + d.seconds.map((x) => x.replaceAll(':', ' ') + 'R').join(' / ') : ''}
      </small>
    </div>
  );
}

export function PickDesigner({ teams, proposal, start, setSwap, protect }: Props) {
  const [positions, rank] = useState<Record<string, number>>({});
  const swap = proposal.swap,
    assets = teams.flatMap((t) =>
      availableAssets(t, start + 1)
        .filter((a) => a.round === 1 && !proposal.pickTransfers.some((p) => p.assetId === a.id))
        .map((a) => ({ ...a, from: t.id }))
    );
  const years = Array.from({ length: 7 }, (_, i) => start + 1 + i);
  const active = (yr: number) => assets.filter((a) => a.year === yr);
  const best = [...years].sort(
    (a, b) => new Set(active(b).map((v) => v.from)).size - new Set(active(a).map((v) => v.from)).size
  )[0];
  const build = (year: number) => {
    const inputs = teams.flatMap((t) => {
      const a = active(year).find((v) => v.from === t.id);
      return a ? [{ assetId: a.id, from: a.from, protect: 0 }] : [];
    });
    rank({});
    setSwap({ year, inputs, order: inputs.map((v) => v.from) });
  };
  const setOrder = (index: number, id: string) => {
    if (swap) setSwap({ ...swap, order: swap.order.map((v, i) => (i === index ? id : v)) });
  };
  const slots = Object.fromEntries(
    (swap?.inputs ?? []).map((v, i) => [v.assetId, positions[v.assetId] ?? Math.min(30, 4 + i * 6)])
  );
  const preview = swap
    ? draftDistribution(swap, slots).sort((a, b) => slots[a.assetId] - slots[b.assetId])
    : [];
  const firsts = proposal.pickTransfers.filter((pk) => pk.round === '1R' && pk.assetId);
  return (
    <section className="pk-design">
      <div className="pk-line">
        <span className="pk-mark">
          <ArrowRightLeft size={17} />
        </span>
        <b>조건부 지명권 설계</b>
        <small>다가오는 7개 드래프트</small>
        <button
          className="btn btn-sm"
          id="pk-create"
          onClick={() => (swap ? setSwap(undefined) : build(best))}
        >
          {swap ? <X size={13} /> : <Plus size={14} />}
          {swap ? '스왑 해제' : '스왑 구성'}
        </button>
      </div>
      {!firsts.length && !swap && (
        <small>아래 구단별 1라운드 픽을 보내면 연도별 보호와 이월 조건을 정할 수 있습니다.</small>
      )}
      {teams[0]?.picks.ledger?.revision === 12 && (
        <small>신규 양도·스왑에서 상위 12~15순위 보호는 금지됩니다. 기존 계약의 보호는 유지됩니다.</small>
      )}
      {firsts.map((pk) => (
        <Terms
          key={pk.assetId}
          pk={pk}
          t={teams.find((v) => v.id === pk.fromTeamId)!}
          start={start}
          protect={protect}
        />
      ))}
      {swap && (
        <>
          <div className="pk-line">
            <select id="pk-year" value={swap.year} onChange={(e) => build(Number(e.target.value))}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}년 · {active(y).length}장
                </option>
              ))}
            </select>
            {active(swap.year).map((v) => {
              const index = swap.inputs.findIndex((i) => i.assetId === v.id);
              return (
                <button
                  key={v.id}
                  className="btn btn-sm"
                  aria-pressed={index >= 0}
                  onClick={() => {
                    if (index >= 0)
                      setSwap({
                        ...swap,
                        inputs: swap.inputs.filter((_, i) => i !== index),
                        order: swap.order.filter((_, i) => i !== index),
                      });
                    else
                      setSwap({
                        ...swap,
                        inputs: [...swap.inputs, { assetId: v.id, from: v.from, protect: 0 }],
                        order: [...swap.order, v.from],
                      });
                  }}
                >
                  {v.from}
                  {v.original !== v.from ? ' · ' + v.original + ' 원픽' : ''}
                </button>
              );
            })}
          </div>
          <div className="pk-split">
            <div>
              <h4>참여 픽 · 보호 범위</h4>
              {swap.inputs.map((v, i) => (
                <div key={v.assetId} className="pk-line">
                  <b>{v.from}</b>
                  <small>{v.assetId.split(':')[0]} 원픽</small>
                  <Level
                    team={teams.find((t) => t.id === v.from) ?? teams[0]}
                    label={v.from + ' 스왑 보호'}
                    value={v.protect}
                    set={(n) =>
                      setSwap({
                        ...swap,
                        inputs: swap.inputs.map((x, j) => (j === i ? { ...v, protect: n } : x)),
                      })
                    }
                  />
                </div>
              ))}
            </div>
            <div>
              <h4>높은 순위부터 배분</h4>
              {swap.order.map((id, i) => (
                <div key={i} className="pk-line">
                  <span>{i + 1}순위 수령</span>
                  <select
                    className="pk-recipient"
                    aria-label={i + 1 + '순위 수령'}
                    value={id}
                    onChange={(e) => setOrder(i, e.target.value)}
                  >
                    {teams.map((t) => (
                      <option key={t.id}>{t.id}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div>
              <h4>
                <ShieldCheck size={15} /> 가상 추첨 미리보기
              </h4>
              {swap.inputs.map((v, i) => {
                const r = preview.find((item) => item.assetId === v.assetId)!;
                return (
                  <div className="pk-line" key={v.assetId}>
                    <b>{v.assetId.split(':')[0]}</b>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      aria-label={i + 1 + '번째 픽 가상 순번'}
                      value={slots[v.assetId]}
                      onChange={(e) =>
                        rank({
                          ...positions,
                          [v.assetId]: Math.min(30, Math.max(1, Math.floor(Number(e.target.value)))),
                        })
                      }
                    />
                    <span>
                      → {r.to} {r.retained ? '보호' : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <small>
            보호가 발동하면 그 픽을 보낸 구단이 유지합니다. 배분표에서 해당 구단의 첫 자리를 빼고, 수령 자리가
            없으면 마지막 자리를 뺍니다. 가상 순번은 협상에 포함되지 않습니다.
          </small>
        </>
      )}
    </section>
  );
}
