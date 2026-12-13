import { describe, it, expect } from 'vitest';
import type { LeagueDataFile, Team, Player, InboxMessage } from '../../types/game';
import raw from '../../data/leagueData.json';
import { drawInjury, gameRisk, summerHealth } from '../wellness';
import { applyPostGameFatigueAndMedical } from '../medicalEngine';
import { seasonReport } from '../seasonReport';
import { fillTwoWay } from '../twoWaySeason';
import { releasedPlayer } from '../draftNight';
import { addDaysIso } from '../../utils/format';

const context = { minutes: 20, away: false, b2b: false, medical: 0, rest: false, fatigue: 0 };
const team = () => {
  const t = structuredClone((raw as unknown as LeagueDataFile).teams[0]);
  t.players = [{ ...t.players[0], injury: null, injuryHistory: [], fatigue: 0 }];
  t.wins = 10;
  t.losses = 10;
  return t;
};
const draw = (t: Team, area: number, severity = 0.58, first = 0, duration = 0.999) => {
  const seq = [first, severity, area, duration, 0.07];
  return drawInjury(t, t.players[0], '2026-12-01', context, () => seq.shift() ?? 0.1)!;
};
const enter = (t: Team, game: number, seq: number[] = []) => {
  const mail: InboxMessage[] = [];
  applyPostGameFatigueAndMedical({
    team: t,
    gameDate: addDaysIso('2026-11-01', game),
    boxScore: [],
    newLogs: [],
    newInbox: mail,
    isUserTeam: true,
    rng: () => seq.shift() ?? 0.99,
  });
  return mail;
};

describe('선수 시스템 §54 · 부위와 결장 기간', () => {
  it('가벼운 타박상이나 통증을 75경기 결장으로 보도하지 않는다', () => {
    const t = team();
    const diagnoses = new Set();
    for (let i = 0; i < 100; i++) {
      const area = (i + 0.5) / 100;
      const injuries = [0.58, 0.21, 0.79, 0.95].map((v) => draw(t, area, v));
      expect(injuries.map((v) => v.gamesOut)).toEqual([1, 12, 30, 75]);
      expect(injuries[3].injury).not.toMatch(/타박상|통증|경직|염좌|긴장/);
      expect(new Set(injuries.map((v) => v.injury))).toHaveLength(4);
      for (const a of injuries) diagnoses.add(a.injury);
    }
    expect(diagnoses.size).toBe(40);
  });
  it('발생률과 독립적으로 100개 구간의 부위 비중을 정하고 급성 질환을 제외한다', () => {
    const t = team(),
      p = t.players[0];
    const sites: Record<string, number> = {};
    for (let i = 0; i < 100; i++) {
      const v = draw(t, (i + 0.5) / 100);
      const loc = v.site!;
      sites[loc] = (sites[loc] ?? 0) + 1;
    }
    expect(sites).toEqual({
      knee: 18,
      ankle: 17,
      thigh: 15,
      foot: 8,
      back: 8,
      hand: 7,
      calf: 6,
      shoulder: 4,
      head: 4,
      other: 13,
    });
    const flu = draw(t, 0.4, 0.95, gameRisk(p, context).risk + 0.001);
    expect(flu.injury).toBe('급성 질환');
    expect(flu.gamesOut).toBe(4);
    expect(flu.site).toBeUndefined();
  });
  it('큰 부상의 진단과 실제 부위가 일치하며 파열과 기타 시즌 아웃을 구분한다', () => {
    const t = team();
    for (const [at, site, major] of [
      [0.34, 'knee', 'acl'],
      [0.35, 'calf', 'achilles'],
      [0.54, 'calf', 'achilles'],
      [0.55, 'knee', 'other'],
    ] as const) {
      const seq = [0, 0.99, 0.6, 0, at];
      expect(drawInjury(t, t.players[0], '2026-12-01', context, () => seq.shift()!)).toMatchObject({
        site,
        major,
        gamesOut: 62,
        severity: 'season',
      });
    }
  });
});

describe('정규시즌 부위별 장부', () => {
  it('발생·결장·재발·시즌 아웃을 각각 집계하고 부위 기록이 없는 과거 저장은 빈칸으로 남긴다', () => {
    const a = team(),
      b = team();
    const report = () => seasonReport([a, b], {}, (raw as unknown as LeagueDataFile).cba, []).medical;
    enter(a, 0, [0, 0.57, 0.4]);
    enter(a, 1);
    enter(a, 2, [0, 0.57, 0.4, 0]);
    enter(a, 3);
    enter(a, 4);
    enter(a, 5, [0, 0.99, 0.3, 0.2, 0.35]);
    enter(a, 6);
    b.players[0].injury = {
      gamesOut: 1,
      severity: 'managed',
      injury: '확인 중',
      team: b.id,
      status: '진단 대기',
    };
    enter(b, 1);
    const event = report()!;
    expect(event.injuries).toBe(3);
    expect(event.absent).toBe(2.5);
    expect(event.sites).toMatchObject({
      thigh: { incidents: 2, missed: 3, recurrence: 1, major: 0 },
      calf: { incidents: 1, missed: 1, recurrence: 0, major: 1 },
      unknown: { incidents: 0, missed: 1, recurrence: 0, major: 0 },
    });
    delete b.availability!.sites;
    expect(report()?.sites).toBeUndefined();
    expect(report()?.injuries).toBe(3);
  });
});
describe('복귀 후 같은 부위 재부상', () => {
  it('복귀 20번째 구단 경기의 재발을 마지막까지 기록하고 다음 날에는 끝낸다', () => {
    const t = team(),
      p = t.players[0];
    enter(t, 0, [0, 0.57, 0.4]);
    enter(t, 1);
    for (let i = 1; i <= 19; i++) enter(t, 1 + i);
    const next = JSON.parse(JSON.stringify(t));
    const mail = enter(t, 21, [0, 0.57, 0.39, 0.01]);
    expect(p.injury).toMatchObject({ site: 'thigh', gamesOut: 2, recurrence: true });
    expect(p.availability?.recurrence).toBe(1);
    expect(t.availability?.recurrence).toBe(1);
    expect(mail[0].body).toContain('재부상');
    enter(next, 21);
    enter(next, 22, [0, 0.57, 0.39]);
    expect(next.players[0].injury.gamesOut).toBe(1);
    expect(next.availability.recurrence).toBe(0);
  });
  it('다른 부상이 끼어도 부위별 관찰 기간과 반복 부상 횟수를 보존한다', () => {
    const t = team(),
      p = t.players[0];
    const before = gameRisk(p, context);
    enter(t, 0, [0, 0.57, 0.2]);
    enter(t, 1);
    enter(t, 2, [0, 0.57, 0.4]);
    enter(t, 3);
    expect(p.availability?.recurrence).toBe(0);
    enter(t, 4, [0, 0.57, 0.22, 0.02]);
    enter(t, 5);
    enter(t, 6);
    expect(p.availability?.recurrence).toBe(1);
    enter(t, 7, [0, 0.57, 0.24, 0.02]);
    enter(t, 8);
    enter(t, 9);
    expect(p.injurySites?.ankle?.cases).toBe(3);
    expect(p.injurySites?.thigh?.cases).toBe(1);
    expect(p.availability?.recurrence).toBe(2);
    const after = gameRisk(p, context);
    expect(after.risk / before.risk).toBeCloseTo(1.17, 6);
    expect(after.illness).toBe(before.illness);
    expect(summerHealth(p, 2027).medical.injurySites?.ankle?.cases).toBe(3);
    let ankle = 0;
    for (let i = 0; i < 117; i++) if (draw(t, (i + 0.5) / 117).site === 'ankle') ankle++;
    expect(ankle).toBe(34);
    const full = draw(t, 0.26, 0.95);
    expect(full.severity).toBe('season');
    expect(full.site).toBe('ankle');
    expect(full.major).toBe('other');
    expect(full.injury).toContain('발목');
  });
  it('뇌진탕 복귀 후 5경기는 추가 위험이 있고 질병 회복은 부위 재발로 처리하지 않는다', () => {
    const t = team(),
      p = t.players[0];
    enter(t, 0, [0, 0.22, 0.85, 0]);
    expect(p.injury?.injury).toContain('뇌진탕');
    enter(t, 1);
    enter(t, 2);
    const risk = gameRisk(p, context);
    const forced = () => draw(t, 0.2, 0.59, risk.risk + risk.illness + 0.002);
    for (let i = 3; i <= 7; i++) {
      expect(forced()).toMatchObject({ site: 'head', recurrence: true });
      enter(t, i);
    }
    expect(forced()).toBeNull();
    p.injuryHistory = [
      { date: '2026-11-10', injury: '급성 질환', gamesMissed: 1, rehabProtocol: 'standard' },
    ];
    expect(draw(t, 0.1, 0.59, risk.risk + 0.002).recurrence).toBeFalsy();
  });
  it('방출 뒤 다른 구단의 투웨이로 복귀해도 재발 횟수와 시간 제한, 마지막 출전일을 보유한다', () => {
    const a = team(),
      b = structuredClone((raw as unknown as LeagueDataFile).teams[1]);
    const cba = (raw as unknown as LeagueDataFile).cba;
    const athlete = a.players[0];
    athlete.age = 21;
    athlete.serviceRecord = { year: 2026, total: 1, team: 1, bird: 1 };
    athlete.ovr = 70;
    athlete.lastPlayedDate = '2026-10-29';
    enter(a, 0, [0, 0.57, 0.45]);
    enter(a, 1);
    const free = releasedPlayer(athlete, a, 2026, cba);
    b.players = b.players.filter((r) => !r.isTwoWay);
    expect(fillTwoWay(b, [free], cba, 2026, '2026-11-04', {})).toBe(free);
    const returned = b.players.at(-1)!;
    expect(returned.injurySites).toEqual(athlete.injurySites);
    expect(returned.minuteCapGames).toBe(3);
    expect(returned.lastPlayedDate).toBe(athlete.lastPlayedDate);
    expect(returned.injuryHistory).toEqual(athlete.injuryHistory);
    expect(returned.recovery).toEqual(athlete.recovery);
  });
  it('이전 저장에 부위별 장부가 없으면 마지막으로 확인되는 진단만 관찰한다', () => {
    const t = team(),
      p: Player = t.players[0];
    p.injuryHistory = [
      {
        date: '2026-11-10',
        injury: '햄스트링 긴장 (Hamstring Tightness)',
        gamesMissed: 5,
        rehabProtocol: 'standard',
      },
    ];
    p.recovery = { remaining: 1, risk: 0 };
    expect(draw(t, 0.36, 0.55)).toMatchObject({ site: 'thigh', recurrence: true });
    expect(draw(t, 0.17, 0.55).recurrence).toBeFalsy();
    const old = structuredClone(p);
    draw(t, 0.4);
    expect(p).toEqual(old);
  });
});
