import { useState } from 'react';
import { Activity, CircleDot, Footprints, Gauge, Shield, Target, TrendingUp } from 'lucide-react';
import { detailFor, groups, keys, labels, targets, type Skill } from '../engine/playerGrowth';
import { leapTitle, leapWorkload } from '../engine/developmentLeap';
import { profileFor } from '../engine/realProfiles';
import type { Player, PlayerSeasonStats, TrainingFocus } from '../types/game';
import './playerDevelopment.css';

const palette = ['#fbbf24','#fb923c','#38bdf8','#34d399','#a78bfa','#f472b6'];
const icons = [Target, CircleDot, Footprints, Shield, Gauge, Activity];
const signed = (n: number) => n > 0 ? '+' + n : String(n);

export function TrainingTargets({ player, focus }: { player: Player; focus: TrainingFocus }) {
  const { skills } = detailFor(player);
  return <div className="pd-targets">
    <span>다음 훈련 완료 시</span>
    {targets[focus].map((k, i) => <span key={k}>{labels[k]} <b>{skills[k]}</b> → <strong>{Math.min(99, skills[k] + (i < 2 ? 2 : 1))}</strong></span>)}
  </div>;
}

export function PlayerDevelopment({ player, peers, stats }: {
  player: Player; peers: Player[]; stats: PlayerSeasonStats | null;
}) {
  const [page, setPage] = useState(0);
  const history = page === 1;
  const [compare, setCompare] = useState(false);
  const d = detailFor(player);
  const skills = d.skills;
  const others = peers.filter(p => p.id !== player.id).map(p => detailFor(p).skills);
  const average = (k: Skill) => Math.round(others.reduce((sum,p) => sum+p[k], 0) / Math.max(1, others.length));
  const top = [...keys].sort((a,b) => skills[b] - skills[a]).slice(0,3);
  const change = player.ovr - d.openingOvr;
  const changed = keys.filter(k => skills[k] !== d.baseline[k])
    .sort((a,b) => Math.abs(skills[b]-d.baseline[b]) - Math.abs(skills[a]-d.baseline[a]));
  const mpg = stats?.gp ? stats.min / stats.gp : 0;
  const growthNote = player.injury && player.injury.gamesOut > 5 ? '부상 회복 기간에는 집중 훈련을 쉽니다.'
    : player.age <= 24 ? !stats?.gp ? '정규시즌 출전 기록이 쌓이면 성장에 필요한 경기 경험을 평가합니다.'
      : mpg < 12 ? '출전 시간이 적습니다. 건강한 시즌이라면 로테이션 기회를 더 주는 편이 좋습니다.'
      : mpg >= 24 ? '꾸준한 실전 경험이 성장에 유리합니다. 부상과 체력도 함께 관리하세요.'
      : '건강한 시즌에 평균 24분 이상 출전하면 성장에 도움이 됩니다.'
    : player.age <= 28 ? '전성기에 가까워지고 있습니다. 역할에 맞는 기술을 집중 훈련하세요.'
    : '나이가 들수록 운동 능력이 먼저 떨어질 수 있습니다. 슈팅과 경기 판단을 함께 관리하세요.';
  return <section className="pd" aria-label="선수 육성 보고서">
    <div className="pd-nav">
      <div>{['세부 능력치 30', '성장 기록', '코치 관찰 노트'].map((tab,i) =>
        <button key={tab} aria-pressed={page === i} onClick={() => setPage(i)}>{tab}</button>)}</div>
      {page === 0 && others.length > 0 && <button className="pd-compare" aria-pressed={compare} onClick={() => setCompare(!compare)}>팀 평균 비교</button>}
      {history && <small>최근 24건 · 최신순</small>}
    </div>
    {page === 2 ? <CoachNotes player={player} games={stats?.gp ?? 0} /> : !history ? <>
      <div className="pd-summary">
        <span>주요 강점</span>
        {top.map(k => <strong key={k}>{labels[k]} <b>{skills[k]}</b></strong>)}
        <small>{profileFor(d.origin) ? '실제 기록 기반 추정' : '포지션·기량 기반 추정'} · 25–99</small>
      </div>
      <div className="pd-grid">
        {groups.map((group,i) => {
          const Icon = icons[i];
          return <div key={group.name} className="pd-group">
            <div className="pd-heading"><Icon size={16} color={palette[i]} />{group.name}
              <small>{compare ? '팀 대비' : '시즌 변화'}</small>
            </div>
            {group.keys.map(k => {
              const diff = skills[k] - (compare ? average(k) : d.baseline[k]);
              return <div key={k} className="pd-row">
                <span>{labels[k]}</span>
                <div className="pd-track"><div style={{ width: skills[k]+'%', background: palette[i] }} />
                  {compare && <i style={{ left: average(k)+'%' }} />}</div>
                <b>{skills[k]}</b><em className={diff > 0 ? 'pd-up' : diff < 0 ? 'pd-down' : ''}>{diff ? signed(diff) : '–'}</em>
              </div>;
            })}
          </div>;
        })}
      </div>
      <small>{compare ? '흰 선은 본인을 제외한 팀 동료 평균입니다. 오른쪽 숫자는 평균과의 차이입니다.' : '오른쪽 숫자는 시즌 시작 또는 입단 시점부터 달라진 수치입니다.'}</small>
    </> : <>
      <div className="pd-metrics">
        <div>시즌 OVR <b>{d.openingOvr} → {player.ovr} <em className={change < 0 ? 'pd-down' : 'pd-up'}>{signed(change)}</em></b></div>
        <div>정규시즌 출전 <b>{stats?.gp ?? 0}경기</b></div>
        <div>경기당 시간 <b>{stats?.gp ? mpg.toFixed(1)+'분' : '—'}</b></div>
        <div>변화한 능력치 <b>{changed.length}개</b></div>
      </div>
      <div className="pd-note"><TrendingUp size={19}/> <span>{growthNote}</span></div>
      {changed.length > 0 && <div className="pd-deltas">
        {changed.slice(0,6).map(k => <div key={k}>{labels[k]} <b>{d.baseline[k]} → {skills[k]}</b>
          <em className={skills[k] > d.baseline[k] ? 'pd-up' : 'pd-down'}>{signed(skills[k] - d.baseline[k])}</em></div>)}
      </div>}
      <h3>훈련과 시즌 결산</h3>
      {!d.history.length && <p>집중 훈련을 완료하거나 새 시즌을 시작하면 이곳에 변화가 기록됩니다.</p>}
      {d.history.map((row,i) => <div className="pd-event" key={i}>
        <time>{row.date}</time><b>{row.event}{row.leap && ' · ' + leapTitle(row.leap.kind)}</b>
        <span>{row.leap && <small className="pd-leap">{leapWorkload(row.leap)}</small>}{row.changes.length ? row.changes.map(([key,n]) => labels[key]+' '+signed(n)).join(' · ') : '변화 없음'}</span>
        <strong>OVR {row.from} → {row.to}</strong>
      </div>)}
    </>}
  </section>;
}

function CoachNotes({ player, games }: { player: Player; games: number }) {
  const h = detailFor(player).hidden;
  const reads = [
    ['역할 기대', h.ego, '팀 내 역할 변화에 유연한 편입니다.', '선발에서 밀리면 사기가 크게 떨어질 수 있습니다.'],
    ['소속감', h.loyalty, '면담 한 번으로 신뢰를 얻기 어렵습니다.', '격려에 힘을 얻고, 역할 변화도 잘 받아들입니다.'],
    ['승부욕', h.winning, '팀 성적에 따른 감정 기복이 적습니다.', '승리에 힘을 얻지만 연패를 특히 힘들어합니다.'],
    ['클러치', (h.clutch - 25) / 74, '접전 막판에는 동료와 슛 기회를 나눠 주세요.', '접전 막판에 야투와 자유투를 맡길 만합니다.'],
    ['일관성', h.consistency, '날마다 슛 감각이 달라 대안이 필요합니다.', '경기마다 비교적 일정한 슛 감각을 보입니다.'],
    ['내구성', h.durability, '피로가 빨리 쌓입니다. 연전에는 휴식을 고려하세요.', '출전 부담에 강하지만 피로가 쌓이면 쉬어야 합니다.'],
  ] as const;
  return <>
    <div className="pd-summary"><strong>코칭스태프 의견</strong>
      <span>이번 시즌 {games}경기 출전</span><small>게임 속 가상 성향 · 히든 수치 비공개</small></div>
    <div className="pd-grid">
      {reads.map(([label,value,low,high],i) => {
        const Icon = icons[i];
        const mid = value > .35 && value < .65;
        return <div key={label} className="pd-group">
          <div className="pd-heading"><Icon size={16} color={palette[i]}/>{label}
            <small>{i < 3 ? '라커룸' : i === 5 ? '메디컬' : '경기 운영'}</small></div>
          <p style={{lineHeight:1.7,margin:0,color:'#c1d0e6',wordBreak:'keep-all'}}>{mid ? [
            '기대하는 출전 역할을 지키면 안정적입니다.', '꾸준한 면담으로 관계를 관리해 주세요.',
            '팀 성적에 보통 수준으로 반응합니다.', '승부처에도 평소 슛 선택을 유지하세요.',
            '경기별 슛 감각은 평균적인 수준입니다.', '평소 출전 시간과 피로도를 기준으로 관리하세요.',
          ][i] : value < .5 ? low : high}</p>
        </div>;
      })}
    </div>
    <div className="pd-note"><Activity size={16}/>4쿼터와 연장전 종료 2분 30초 전부터 6점 차 이내일 때 클러치가 적용됩니다.</div>
  </>;
}
