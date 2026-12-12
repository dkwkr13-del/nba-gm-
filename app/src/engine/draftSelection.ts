import type {
  DraftProspect,
  ScoutingState,
  Team,
  DraftPickSlot,
  MedicalFinding,
  ProspectScoutReport,
  OffseasonState,
  DraftArchive,
} from '../types/game';
import { normal, randomFor } from './draftClass';
import { CLUB_CAP, WORKOUT_CAP, positionGroup, publicRank } from './draftIntel';
import { gmStyle } from './gmRelations';
import { roll } from './playerGrowth';

export function planClubVisits(
  prospects: DraftProspect[],
  scouting: ScoutingState,
  slots: DraftPickSlot[],
  userTeamId: string
) {
  const visits: Record<string, string[]> = {};
  const owners = [...new Set(slots.map((s) => s.originalTeamId))].filter((id) => id !== userTeamId);
  const picks = (id: string) => slots.filter((s) => s.ownerTeamId === id).map((s) => s.pickNumber);
  for (const id of owners.sort((a, b) => (picks(a)[0] ?? 61) - (picks(b)[0] ?? 61))) {
    const targets = picks(id);
    const count = targets.length ? WORKOUT_CAP - Math.floor(roll(id + scouting.draftYear) * 3) : 3;
    const candidates = prospects
      .filter((p) => {
        const rank = publicRank(p, scouting.reports[p.id]);
        return (
          (visits[p.id]?.length ?? 0) < CLUB_CAP &&
          (targets.length ? targets.some((n) => rank >= n - 4 && rank <= n + 10) : rank > 40 && rank <= 75)
        );
      })
      .map((p) => ({ p, key: randomFor(p, 'plan/' + id) }))
      .sort((a, b) => a.key - b.key);
    for (const { p } of candidates.slice(0, count)) (visits[p.id] ??= []).push(id);
  }
  return visits;
}

// 평가 시점에 관측치를 만들고, 지명 정책에는 이 값과 공개 정보만 넘긴다.
export interface ClubView {
  id: string;
  pos: string;
  age: number;
  rank: number;
  originalRank: number;
  current: number;
  ceiling: number;
  medical: MedicalFinding;
  noise: number;
}
export function clubView(teamId: string, p: DraftProspect, scouting?: ScoutingState): ClubView {
  const rep = scouting?.reports[p.id];
  const intensity = roll('budget/' + teamId);
  const worked = scouting?.aiWorkouts?.[p.id]?.includes(teamId) || rep?.workout?.leaked;
  const uncertainty =
    (p.age <= 19 ? 1.15 : p.age >= 22 ? 0.8 : 1) * (1.25 - 0.5 * intensity) * (worked ? 0.85 : 1);
  return {
    id: p.id,
    pos: p.pos,
    age: p.age,
    rank: publicRank(p, rep),
    originalRank: rep?.marketRank ?? p.rank,
    current: p.ovr + normal(p, 'ai.now/' + teamId) * 3 * uncertainty,
    ceiling: p.potential + normal(p, 'ai.future/' + teamId) * 6 * uncertainty,
    medical: rep?.combine?.medical ?? 'unknown',
    noise: normal(p, 'night/' + teamId),
  };
}

export function teamNeed(team: Team, prospect: { pos: string }) {
  const group = positionGroup(prospect);
  const groupPlayers = team.players.filter((p) => !p.isTwoWay && positionGroup(p) === group);
  const primary = prospect.pos.split('/')[0];
  const positionPlayers = groupPlayers.filter((p) => p.pos.includes(primary));
  const best = Math.max(0, ...positionPlayers.map((p) => p.ovr));
  if (groupPlayers.length <= 2 || best < 74) return { score: 3, reason: primary + ' 전력 보강' };
  if (positionPlayers.length < 2 || best < 78) return { score: 2, reason: group + ' 깊이 보강' };
  if (groupPlayers.length >= 7 || positionPlayers.length >= 4)
    return { score: -1.5, reason: primary + ' 경쟁 치열' };
  return { score: 0, reason: '로테이션 경쟁' };
}

export function decidePick(team: Team, views: ClubView[], pick: number, surprise: number) {
  const sorted = [...views].sort((a, b) => a.rank - b.rank);
  if (pick <= 3 && pick !== surprise) return { id: sorted[0].id, reason: '공개 보드 최상위' };
  const wins = team.wins ?? 41;
  const [bpa, now] =
    wins <= 25
      ? [0.75, 0.2]
      : wins <= 38
        ? [0.6, 0.3]
        : wins <= 45
          ? [0.4, 0.45]
          : wins <= 55
            ? [0.25, 0.6]
            : [0.15, 0.7];
  const style = gmStyle(team);
  const own = 0.3 + roll('budget/' + team.id) * 0.2;
  const candidates = sorted.slice(0, pick <= 3 ? 5 : pick <= 30 ? 12 : 18).map((v) => {
    const need = teamNeed(team, v);
    const value = v.current * now + v.ceiling * (1 - now);
    const publicValue = 92 - Math.sqrt(v.rank) * 3.1;
    const gm =
      style.profile === 'win' ? (v.current - 70) * 0.11 : style.profile === 'youth' ? (21 - v.age) * 0.55 : 0;
    const medical =
      (v.medical === 'review' ? 2 : v.medical === 'monitor' ? 0.6 : 0) * (0.5 + roll('risk' + team.id));
    const talent = own * value + (1 - own) * publicValue;
    const total =
      talent +
      (1 - bpa) * need.score * 1.1 +
      gm -
      medical +
      v.noise * 0.52 +
      Math.max(-1, Math.min(1, (v.originalRank - v.rank) * 0.1));
    return { id: v.id, total, talent, need };
  });
  const choice = candidates.sort((a, b) => b.total - a.total)[0];
  const best = Math.max(...candidates.map((v) => v.talent));
  const reason =
    choice.need.score >= 2 && choice.talent < best
      ? choice.need.reason
      : now >= 0.6
        ? '즉시 전력 우선'
        : now <= 0.3
          ? '장기 성장 기대'
          : '구단 종합 평가';
  return { id: choice.id, reason };
}

export function selectionFor(
  team: Team,
  available: DraftProspect[],
  pick: number,
  scouting?: ScoutingState,
  user = false
) {
  if (user && scouting) {
    const priority = scouting.bigBoardIds.map((id) => available.find((p) => p.id === id)).find(Boolean);
    if (priority) return { prospect: priority, reason: '내 빅보드 우선' };
    const best = [...available].sort(
      (a, b) => publicRank(a, scouting.reports[a.id]) - publicRank(b, scouting.reports[b.id])
    )[0];
    return { prospect: best, reason: '공개 보드 순 자동 지명' };
  }
  const salt = [available[0].classSeed, scouting?.draftYear ?? available[0].id.split('-')[0], 'night'].join(
    '/'
  );
  const surprise = roll(salt) < 0.12 ? 1 + Math.floor(roll(salt + '/pick') * 3) : 0;
  const result = decidePick(
    team,
    available.map((p) => clubView(team.id, p, scouting)),
    pick,
    surprise
  );
  return { prospect: available.find((p) => p.id === result.id)!, reason: result.reason };
}

export function chooseAiDraftProspect(team: Team, available: DraftProspect[], pick: number) {
  return selectionFor(team, available, pick).prospect;
}

export function orderByPublicRank(prospects: DraftProspect[], reports: Record<string, ProspectScoutReport>) {
  return [...prospects].sort((a, b) => publicRank(a, reports[a.id]) - publicRank(b, reports[b.id]));
}

export function archiveClass(off: OffseasonState): DraftArchive {
  return {
    year: off.draftYear,
    rows: off.selections.map((s) => ({
      pick: s.pickNumber,
      teamId: s.teamId,
      name: s.prospect.name,
      pos: s.prospect.pos,
      prospectId: s.prospect.id,
      rank: s.publicRank ?? s.prospect.rank,
      reason: s.reason,
      boardRank: s.boardRank,
      projection: s.projection,
      arrival: s.arrival,
      rookieOvr: s.prospect.ovr,
      contract: s.contractType,
    })),
  };
}

// 드래프트 당시 평가를 고정하고 해당 시점까지 쌓인 NBA 실적만으로 회고를 만든다.
export function reviewClasses(
  s: ScoutingState,
  year: number,
  teams: Team[],
  career: Record<string, import('../types/game').PlayerCareerStats>,
  userId: string | null
) {
  const roster = teams.flatMap((t) => t.players);
  s.archive = (s.archive ?? []).map((a) => {
    const years = year - a.year;
    if (![1, 3, 5, 10].includes(years) || a.reviews?.some((v) => v.year === years)) return a;
    const results = a.rows.map((r) => {
      const p = roster.find((v) => v.rookieMeta?.draftYear === a.year && v.rookieMeta.draftPick === r.pick);
      const stats = (p && career[p.id]) ?? career[r.teamId.toLowerCase() + '-rookie-' + a.year + '-' + r.pick];
      const gp = stats?.gp ?? 0;
      const ppg = gp && stats ? stats.pts / gp : 0;
      const missed = p?.injuryHistory?.reduce((n, v) => n + v.gamesMissed, 0) ?? 0;
      return { r, gp, ppg, missed, active: !!p };
    });
    const mine = results
      .filter((v) => v.r.teamId === userId)
      .map(
        (v) =>
          v.r.name +
          ' ' +
          v.gp +
          '경기 ' +
          v.ppg.toFixed(1) +
          '점' +
          (v.missed ? ' · 부상 결장 ' + v.missed + '경기' : '')
      );
    const summary =
      '현역 ' +
      results.filter((r) => r.active).length +
      '명 · NBA 출전 ' +
      results.filter((r) => r.gp > 0).length +
      '명' +
      (mine.length ? '　우리 팀 지명자　' + mine.join(' / ') : '');
    return { ...a, reviews: [{ year: years, summary }, ...(a.reviews ?? [])] };
  });
  return s;
}
