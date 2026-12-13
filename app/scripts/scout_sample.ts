/** 드래프트 직전의 동일한 선수에게 관찰 이력만 바꿔 본다.
 * 실제 방문 처리나 반복 파견으로 구단 예산, RNG, 지명 순서에 영향을 주지 않는다. */
import { ok, equal } from 'node:assert/strict';
import type { DraftProspect, ScoutingState, ScoutObservation } from '../src/types/game';
import { gradeBoard, observe } from '../src/engine/draftIntel';
import { getScoutTripDays } from '../src/engine/scoutingEngine';
import { addDaysIso } from '../src/utils/format';

export function readBoard(players: DraftProspect[], state: ScoutingState, day: string) {
  equal(day, state.draftYear + '-06-25');
  equal(new Set(players.map((p) => p.id)).size, players.length);
  const staff = (id: string) => {
    const scout = state.staff.find((s) => s.id === id);
    ok(scout && !scout.assignedProspectId, '파견할 직원이 없거나 다른 업무 중입니다.');
    return scout;
  };
  const hill = staff('scout-dom-1'),
    park = staff('scout-dom-2'),
    novak = staff('scout-intl-1');
  const winter = state.draftYear + '-02-20';
  return players.map((p) => {
    const rep = state.reports[p.id];
    ok(rep && !(rep.visits?.length || rep.workout), '이미 구단이 관찰한 후보이거나 자료가 없습니다.');
    const visit = (scout: typeof hill, end = winter, days = getScoutTripDays(scout.region, rep.region)) =>
      observe(p, rep, { ...scout, startedDate: addDaysIso(end, -days) }, end);
    const read = (...visits: ScoutObservation[]) => {
      const { projection, stale, split, rank } = gradeBoard(p, { ...rep, visits }, day);
      const { current, ceiling, sources } = projection;
      return {
        current,
        ceiling,
        rank,
        sources,
        stale,
        split,
        games: visits.reduce((n, v) => n + v.games, 0),
      };
    };
    const first = visit(hill);
    return {
      key: p.id,
      ovr: p.ovr,
      region: rep.region,
      readings: {
        public: read(),
        hill: read(first),
        park: read(visit(park)),
        novak: read(visit(novak)),
        pair: read(first, visit(park, addDaysIso(winter, 7), 7)),
        late: read(visit(hill, addDaysIso(day, -7))),
      },
    };
  });
}
