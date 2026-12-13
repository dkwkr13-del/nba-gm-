import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { relatedPicks } from '../engine/pickNotes';
import { pickPath } from '../engine/pickExamples';
import { pickId } from '../engine/pickLedger';

interface ExampleProps {
  id: string;
  samples: Record<string, number[]>;
  draws: number;
}

function Replay({ id, run }: { id: string; run: number }) {
  const history = useMemo(() => pickPath(run), [run]);
  const related = relatedPicks(id);
  const rows = history.flatMap(({ year, entries }) =>
    entries
      .map((s) => ({ ...s, year, key: pickId(s.originalTeamId, year, s.round) }))
      .filter((s) => related.includes(s.key))
  );
  const selected = rows.find((s) => s.key === id)!;
  return (
    <div className="au-replay" aria-live="polite">
      <h4>
        예시 {run}　·　{selected.year}년 {selected.pickNumber}순위
      </h4>
      <strong data-recipient={selected.ownerTeamId}>
        {selected.originalTeamId} 원픽 <ArrowRight size={15} aria-hidden /> {selected.ownerTeamId} 수령
      </strong>
      {selected.viaNote && <p>{selected.viaNote}</p>}
      <table aria-label="같은 경로의 원픽 배분">
        <thead>
          <tr>
            <th>연도</th>
            <th>원순번</th>
            <th>원구단</th>
            <th>수령</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.key} aria-current={v.key === id ? 'true' : undefined}>
              <td>{v.year}</td>
              <td>{v.pickNumber}순위</td>
              <td>{v.originalTeamId}</td>
              <td>{v.ownerTeamId}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>해당 경로에서 함께 정산한 픽입니다. 박탈 전 원순번을 사용합니다.</small>
    </div>
  );
}

export default function PickExample({ id, samples, draws }: ExampleProps) {
  const rows = Object.entries(samples).sort(([a, [x]], [b, [y]]) => y - x || a.localeCompare(b));
  const [selected, select] = useState<string>();
  const [open, toggle] = useState(false);
  if (!rows.length) return null;
  const current = selected ?? rows[0][0];
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <section className="au-scenario">
      <button
        type="button"
        id="au-open-path"
        aria-expanded={open}
        aria-controls="au-path"
        onClick={() => toggle((v) => !v)}
      >
        정산 예시 보기 · 수령 {rows.length}팀 <Icon size={16} aria-hidden />
      </button>
      <div id="au-path" hidden={!open}>
        {open && (
          <>
            <p>
              구단을 선택하면 그 팀이 받은 첫 사례를 보여줍니다. 횟수는 순위를 무작위로 정한{' '}
              {draws.toLocaleString('ko-KR')}회의 결과입니다. 실제 구단별 확률은 다릅니다.
            </p>
            <div className="au-examples">
              {rows.map(([team, [count]]) => (
                <button
                  type="button"
                  data-example={team}
                  aria-pressed={team === current}
                  key={team}
                  onClick={() => select(team)}
                >
                  {team} <span>{count.toLocaleString('ko-KR')}회</span>
                </button>
              ))}
            </div>
            <Replay id={id} run={samples[current][1]} />
          </>
        )}
      </div>
    </section>
  );
}
