import type { DraftProspect, PersistedGameSnapshot, LeagueDataFile } from '../types/game';
import { cleanProspect } from './draftClass';
import { WORKOUT_CAP } from './draftIntel';
import { createInitialScoutingState } from './scoutingEngine';
import { roll } from './playerGrowth';

// 3단계에서 저장하지 않았던 2028년 이후의 명단은 종전의 명명 규칙과 ID로 복구한다.
// 원본의 난수는 저장되지 않았으므로 이미 지명되거나 대기 중인 선수의 저장된 실측치를 우선한다.
const FIRST_NAMES = [
  'Marcus',
  'Jalen',
  'Devon',
  'Caleb',
  'Isaiah',
  'Noah',
  'Elijah',
  'Xavier',
  'Malik',
  'Trey',
  'Luka',
  'Matteo',
  'Soren',
  'Kobe',
  'Darius',
  'Bryce',
  'Cameron',
  'Jayden',
  'Amari',
  'Zion',
  'Andre',
  'Julian',
  'Kieran',
  'Dante',
  'Roman',
  'Nikola',
  'Theo',
  'Myles',
  'Gavin',
  'Tyrese',
];
const LAST_NAMES = [
  'Vance',
  'Brooks',
  'Mercer',
  'Holloway',
  'Sterling',
  'Kovacs',
  'Diallo',
  'Bautista',
  'Thornton',
  'Caldwell',
  'Mendoza',
  'Sorensen',
  'Okonkwo',
  'Whitaker',
  'Reyes',
  'Frazier',
  'Keller',
  'Vaughn',
  'Delgado',
  'Sutton',
  'Novak',
  'Alvarez',
  'Hargrove',
  'Benson',
  'Petrovic',
  'Cummings',
  'Galloway',
  'Osei',
  'Pritchard',
  'Langford',
];
const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C', 'PG/SG', 'SG/SF', 'SF/PF', 'PF/C'];

function legacyClass(draftYear: number): DraftProspect[] {
  let serial = 0;
  const draw = () => roll('legacy/' + draftYear + '/' + serial++);
  const list: DraftProspect[] = [];
  for (let i = 1; i <= 75; i++) {
    const fn = FIRST_NAMES[(i * 7 + draftYear) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 11 + draftYear * 3 + Math.floor(i / 30)) % LAST_NAMES.length];
    const suffix = i > 60 ? ' Jr.' : '';
    const name = `${fn} ${ln}${suffix}`;
    const pos = POSITIONS[(i + draftYear) % POSITIONS.length];
    const age = 18 + (i % 4);
    const ovr = Math.max(66, Math.min(82, Math.round(82 - (i - 1) * 0.22 + (draw() - 0.5) * 3)));
    const pot = Math.max(ovr + 3, Math.min(95, Math.round(94 - (i - 1) * 0.25 + (draw() - 0.5) * 4)));
    list.push({
      id: `d${draftYear}-${i}`,
      rank: i,
      name,
      pos,
      age,
      measurements: pos.includes('C') ? '211cm / 106kg' : pos.includes('F') ? '203cm / 98kg' : '193cm / 88kg',
      origin: i % 4 === 0 ? 'Europe / Overseas' : 'NCAA Division I',
      archetype:
        i <= 5
          ? 'Franchise Upside'
          : i <= 14
            ? 'Lottery Starter'
            : i <= 30
              ? '1R Two-Way Role'
              : '2R Developmental Prospect',
      potentialLabel:
        pot >= 90 ? 'Ceiling A+ / Floor B-' : pot >= 84 ? 'Ceiling A / Floor C+' : 'Ceiling B+ / Floor C',
      summary:
        i <= 5
          ? '폭발적 재능으로 최상위 지명이 점쳐지는 특급 유망주'
          : i <= 14
            ? '즉시 전력감과 성장성을 겸비한 로터리 유력 후보'
            : i <= 30
              ? '팀 전술에 활력을 불어넣을 1라운드 잠재력 유망주'
              : '수비 에너지와 성장 업사이드를 노려볼 2라운드·투웨이 유망주',
      ovr,
      potential: pot,
      ratings: {
        off: Math.min(95, Math.max(58, ovr + Math.round((draw() - 0.4) * 6))),
        def: Math.min(95, Math.max(58, ovr + Math.round((draw() - 0.4) * 6))),
        sht: Math.min(95, Math.max(56, ovr + Math.round((draw() - 0.4) * 8))),
        ply: Math.min(95, Math.max(54, ovr + Math.round((draw() - 0.4) * 8))),
        ath: Math.min(96, Math.max(60, ovr + 3 + Math.round((draw() - 0.5) * 6))),
        iq: Math.min(92, Math.max(56, ovr - 2 + Math.round((draw() - 0.5) * 6))),
      },
    });
  }
  return list;
}

export function restoreDraft(state: PersistedGameSnapshot['state'], initial: LeagueDataFile) {
  const yr = Number(state.season.slice(0, 4)) || 2026;
  const off = state.offseason;
  const year = off?.draftYear ?? yr + 1;
  const saved = state.scouting?.draftYear === year ? state.scouting : undefined;
  const base = state.upcomingDraftClass ?? (year === 2027 ? initial.draft2027 : legacyClass(year));
  const pool = new Map(base.map((p) => [p.id, cleanProspect(p)]));
  for (const p of [...(off?.availableProspects ?? []), ...(off?.selections ?? []).map((sel) => sel.prospect)]) {
    pool.set(p.id, cleanProspect(p));
  }
  const upcomingDraftClass = [...pool.values()].sort((a, b) => a.rank - b.rank);
  const fallback = createInitialScoutingState(upcomingDraftClass, year);
  const scouting = saved
    ? {
        ...fallback,
        ...saved,
        workoutsMax: WORKOUT_CAP,
        reports: { ...fallback.reports, ...saved.reports },
        bigBoardIds: [...new Set(saved.bigBoardIds)].filter((id) => pool.has(id)),
      }
    : fallback;
  if (!state.upcomingDraftClass) {
    // 이전 세이브에 없는 쇼케이스 기록은 소급 생성하지 않는다.
    scouting.gamesThrough = state.currentDate;
    for (const p of upcomingDraftClass) {
      const rep = scouting.reports[p.id];
      if (fallback.reports[p.id]) rep.region = fallback.reports[p.id].region;
    }
  }
  const cba = { ...initial.cba };
  if (!state.cba) {
    for (let season = 2026; season < yr; season++) {
      for (const key of Object.keys(cba) as (keyof typeof cba)[]) cba[key] = Math.round(cba[key] * 1.07);
    }
  }
  return { upcomingDraftClass, scouting, cba: state.cba ?? cba };
}
