import { useState, type ReactNode } from 'react';
import type { GameStore } from '../store/gameStore';
import { compareJobs } from '../engine/jobPreview';
import { activeGM, type Employment } from '../engine/personnel';
import { formatMillions as money } from '../utils/format';

type Entry = ReturnType<typeof compareJobs>[number];

function Contact({ note }: { note?: Entry['owner'] }) {
  return note ? (
    <span className="cr-contact">
      <time>{note.date}</time>
      {note.line}
    </span>
  ) : (
    <span className="cr-none">기록 없음</span>
  );
}

export function JobComparison({ s, j, lead }: { s: GameStore; j: Employment; lead: string }) {
  const [other, setOther] = useState('');
  const me = activeGM(j);
  const clubs = s.teams
    .map((t) => t.id)
    .filter((id) => id !== lead)
    .sort();
  const second =
    [other, ...j.offers.map((v) => v.team), me.club, me.terms.at(-1)?.club].find(
      (v) => v && clubs.includes(v)
    ) || clubs[0];
  const list = compareJobs(s, lead, second);
  if (list.length !== 2) return null;

  const row = (label: string, render: (d: Entry) => ReactNode) => (
    <tr key={label}>
      <th scope="row">{label}</th>
      {list.map((d) => (
        <td key={d.club}>{render(d)}</td>
      ))}
    </tr>
  );
  return (
    <section id="cr-compare" className="cr-box" tabIndex={-1} aria-labelledby="cr-compare-title">
      <div className="cr-line">
        <div className="cr-heading">
          <span>구단 비교　 /　{s.currentDate}</span>
          <h3 id="cr-compare-title">어떤 팀을 맡을까?</h3>
        </div>
        <label>
          비교할 구단
          <select id="cr-reference" value={second} onChange={(e) => setOther(e.target.value)}>
            {clubs.map((id) => (
              <option key={id} value={id}>
                {id} · {s.teams.find((t) => t.id === id)?.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <table className="cr-comparison" aria-label="단장 지원 구단과 비교 구단의 공개 기록 및 나와의 인연">
        <thead>
          <tr>
            <td>구단</td>
            {list.map((d) => (
              <th scope="col" data-club={d.club} key={d.club}>
                <b>{d.club}</b>
                <span>{d.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row('단장 제안', (d) =>
            d.offer ? (
              <>
                <strong className="cr-mint">
                  {money(d.offer.salary)} × {d.offer.years}년
                </strong>
                <small>
                  <span>총 {money(d.offer.salary * d.offer.years)}</span> · <time>{d.offer.until}까지</time>
                </small>
              </>
            ) : d.club === me.club ? (
              '현재 재직 중'
            ) : (
              <span className="cr-none">제안 없음</span>
            )
          )}
          {row('정규시즌', (d) =>
            d.wins + d.losses ? (
              <strong>
                {d.wins}승 {d.losses}패
              </strong>
            ) : (
              '개막 전'
            )
          )}
          {list[0].recent.length > 0 &&
            row('최근 성적', (d) => (
              <div className="cr-job-record">
                {d.recent.map((v) => (
                  <span key={v.year}>
                    <time>
                      {v.year}–{String(v.year + 1).slice(-2)}
                    </time>
                    {v.wins == null ? '기록 없음' : v.wins + '승'}
                    {v.title && <b className="cr-amber">{v.title}</b>}
                    {v.wins != null && (
                      <i aria-hidden="true">
                        <b style={{ width: Math.min(100, (100 * v.wins) / 82) + '%' }} />
                      </i>
                    )}
                  </span>
                ))}
              </div>
            ))}
          {row('정규 계약', (d) => (
            <>
              <strong>{d.size}명</strong>
              <small>
                <span>23세 이하 {d.young}명</span> · <span>30세 이상 {d.veteran}명</span>
              </small>
            </>
          ))}
          {row('현 단장', (d) => d.gm ?? '공석')}
          {row('현 감독', (d) =>
            d.coach ? (
              <>
                <strong>{d.coach.name}</strong>
                {d.coach.contact && <Contact note={d.coach.contact} />}
              </>
            ) : (
              '감독 대행 체제'
            )
          )}
          {row('구단주와 인연', (d) => (
            <Contact note={d.owner} />
          ))}
          {row('나의 재임', (d) =>
            d.term ? (
              <>
                <time>{d.term.start}</time> ~ <time>{d.term.end ?? '재직 중'}</time>
                <small>
                  {d.term.wins}승 {d.term.losses}패 · 우승 {d.term.titles}회
                </small>
              </>
            ) : (
              <span className="cr-none">재임 이력 없음</span>
            )
          )}
        </tbody>
      </table>
      <p className="cr-muted">
        오른쪽에서 지원하지 않은 구단도 선택할 수 있습니다. 현 감독과 구단주에 관한 기록은 가장 최근 만남을,
        나의 재임은 마지막 임기를 기준으로 합니다.
      </p>
    </section>
  );
}
