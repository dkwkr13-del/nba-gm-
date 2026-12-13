import { roll } from './playerGrowth';
import { profileOf } from './draftClass';
import { addDaysIso } from '../utils/format';
import type { ProspectGame, ScoutingState } from '../types/game';
import type { ProspectWorld, Amateur, School, LeagueCode, Fixture } from './prospectWorld';

export const competitions = {
  school: {
    name: '북미 고교',
    duration: 32,
    level: 1,
    pace: 61,
    cycles: 3,
    names: '온타리오 노스|리버뷰|에버그린|오크우드|애틀랜틱 프렙|레드우드',
  },
  ncaa: {
    name: '미국 대학',
    duration: 40,
    level: 3,
    pace: 69,
    cycles: 2,
    names:
      '노스레이크대|세인트힐대|애틀랜틱공대|메트로주립대|하버대|선코스트대|애팔래치아대|힐크레스트대|웨스턴밸리대|시더대|프레리대|오대호대|퍼시픽공대|캐스케이드대|사우스베이대|데저트주립대',
  },
  academy: {
    name: 'G리그 유망주',
    duration: 48,
    level: 4,
    pace: 96,
    cycles: 8,
    names: '모터시티 랩|베이 에어리어|캐피털 아카데미|엘리트 사우스',
  },
  europe: {
    name: '유럽',
    duration: 40,
    level: 5,
    pace: 71,
    cycles: 5,
    names: '베오그라드 BC|마드리드 오로|파리 리브|류블랴나 BC|밀라노 로소|프라하 스카이',
  },
  nbl: {
    name: '호주·뉴질랜드',
    duration: 40,
    level: 4,
    pace: 78,
    cycles: 7,
    names: '멜버른 빅토리|퍼스 웨이브|오클랜드 사우스|시드니 블루',
  },
  asia: {
    name: '아시아',
    duration: 40,
    level: 3,
    pace: 73,
    cycles: 8,
    names: '서울 하이츠|오사카 윙스|타이베이 노바|상하이 드래곤',
  },
  global: {
    name: '아프리카·중남미',
    duration: 40,
    level: 3,
    pace: 75,
    cycles: 7,
    names: '다카르 아카데미|라고스 스타즈|상파울루 솔|부에노스 BC',
  },
} as const;
export const leagueCodes = Object.keys(competitions) as LeagueCode[];
export const plans = ['외곽 전개', '골밑 중심', '속공', '수비 우선', '패스 위주'] as const;
const coachFirst = '에단 윌리엄 다니엘 미겔 알렉시 카이 세르히오 줄리언 빅터 루카 노아'.split(' ');
const coachFamily = '리 포드 하트 크루즈 리오스 페트로프 나카무라 코스타 카터 이바노프 테일러'.split(' ');
export function createSchools(seed: string) {
  const clubs: Record<string, School> = {};
  for (const code of leagueCodes) {
    const league = competitions[code];
    for (const [index, name] of league.names.split('|').entries()) {
      const id = code + '-' + index;
      const serial = Object.keys(clubs).length;
      const coach =
        coachFirst[(serial + Math.floor(roll(seed + 'given') * 11)) % 11] +
        ' ' +
        coachFamily[(Math.floor(serial / 11) + serial * 3 + Math.floor(roll(seed + 'family') * 11)) % 11];
      clubs[id] = {
        id,
        name,
        league: code,
        coach,
        duration: league.duration,
        style: plans[Math.floor(roll(seed + 'plan' + id) * plans.length)],
        wins: 0,
        losses: 0,
        scored: 0,
        allowed: 0,
        roster: [],
      };
    }
  }
  return clubs;
}
export function standings(world: Pick<ProspectWorld, 'clubs'>, league: LeagueCode) {
  return Object.values(world.clubs)
    .filter((t) => t.league === league)
    .sort(
      (a, b) =>
        b.wins - a.wins ||
        b.scored - b.allowed - (a.scored - a.allowed) ||
        b.scored - a.scored ||
        a.id.localeCompare(b.id)
    );
}
// 순환식 대진. 같은 날 한 팀에 두 경기를 배정하지 않는다.
export function schedule(world: ProspectWorld) {
  const games: Fixture[] = [];
  for (const league of leagueCodes) {
    const ids = Object.keys(world.clubs).filter((id) => world.clubs[id].league === league);
    const n = ids.length;
    const rounds = (n - 1) * competitions[league].cycles;
    for (let i = 0; i < rounds; i++) {
      const date = addDaysIso(world.year - 1 + '-10-12', Math.round((i * 149) / (rounds - 1)));
      for (let j = 0; j < n / 2; j++) {
        const a = ids[j],
          b = ids[n - j - 1];
        const reverse = (Math.floor(i / (n - 1)) + (j ? j : i % (n - 1))) % 2;
        games.push({ date, league, stage: 'season', home: reverse ? b : a, away: reverse ? a : b });
      }
      ids.splice(1, 0, ids.pop()!);
    }
  }
  return games.sort((a, b) => a.date.localeCompare(b.date));
}

export type Stats = {
  gp: number;
  min: number;
  pts: number;
  reb: number;
  ast: number;
  fgm: number;
  fga: number;
  three: number;
  tpa: number;
  ft: number;
  fta: number;
  missed: number;
};
export const blankStats = (): Stats => ({
  gp: 0,
  min: 0,
  pts: 0,
  reb: 0,
  ast: 0,
  fgm: 0,
  fga: 0,
  three: 0,
  tpa: 0,
  ft: 0,
  fta: 0,
  missed: 0,
});
type Line = { person: Amateur; box: Stats; weight: number; usage: number };
const cap = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
function random(seed: string) {
  let value = Math.floor(roll(seed) * 4294967296);
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
type Draw = () => number;
function share(lines: Line[], minutes: number) {
  let left = 5 * minutes,
    weight = lines.reduce((sum, l) => sum + l.weight, 0);
  // 체력 부하와 벤치 순서를 반영하되 개인 상한과 팀 총 시간은 유지한다.
  for (const [i, l] of lines.entries()) {
    const amount = cap(
      Math.round((left * l.weight) / weight),
      Math.max(0, left - (lines.length - i - 1) * minutes),
      Math.min(left, minutes)
    );
    l.box.min += amount;
    left -= amount;
    weight -= l.weight;
  }
}
function rotation(world: ProspectWorld, team: School, date: string, draw: Draw) {
  const players = team.roster.map((id) => world.members[id]).filter((p) => !p.returnOn || p.returnOn <= date);
  const sorted = players
    .map((person) => {
      const p = person.player;
      const bonus =
        team.style === '외곽 전개'
          ? p.ratings.sht
          : team.style === '골밑 중심'
            ? p.ratings.ath
            : team.style === '패스 위주'
              ? p.ratings.ply
              : team.style === '수비 우선'
                ? p.ratings.def
                : p.ratings.ath;
      return { person, score: p.ovr * 0.75 + bonus * 0.25 + draw() * 6 };
    })
    .sort((a, b) => b.score - a.score);
  const lineup = sorted.slice(0, 11).map(({ person, score }, i) => ({
    person,
    box: blankStats(),
    weight: (i < 5 ? 1 : i < 8 ? 0.58 : 0.23) * cap(0.92 + (score - 65) / 100, 0.7, 1.18),
    usage: cap(1 + (person.player.ratings.off - 65) * 0.025, 0.55, 1.7),
  }));
  share(lineup, team.duration);
  return lineup;
}
function weighted(lines: Line[], field: 'shot' | 'pass' | 'board', draw: Draw, skip?: Line) {
  const weight = (l: Line) => {
    if (l === skip) return 0;
    if (field === 'shot') return l.box.min * l.usage;
    if (field === 'pass')
      return (
        l.box.min *
        cap((l.person.player.ratings.ply - 45) * 0.04, 0.25, 2) *
        (/PG/.test(l.person.player.pos) ? 1.7 : 1)
      );
    return l.box.min * (/PF|C/.test(l.person.player.pos) ? 1.65 : 0.74);
  };
  const total = lines.reduce((v, l) => v + weight(l), 0);
  let left = draw() * total;
  for (const p of lines) if ((left -= weight(p)) < 0) return p;
  return lines.find((l) => l !== skip)!;
}
function score(
  lines: Line[],
  opponents: Line[],
  home: boolean,
  team: School,
  other: School,
  n: number,
  draw: Draw
) {
  const defense =
    opponents.reduce((n, l) => n + l.box.min * l.person.player.ratings.def, 0) /
    opponents.reduce((n, l) => n + l.box.min, 0);
  const volume = team.style === '외곽 전개' ? 0.12 : team.style === '골밑 중심' ? -0.1 : 0;
  const pressure = (other.style === '수비 우선' ? 0.014 : 0) + (defense - 66) * 0.002 - (home ? 0.009 : 0);
  let points = 0;
  for (let i = 0; i < n; i++) {
    if (draw() < (team.style === '패스 위주' ? 0.145 : 0.153)) continue;
    const player = weighted(lines, 'shot', draw);
    const r = player.person.player.ratings,
      b = player.box;
    const three =
      draw() <
      cap(
        0.37 + volume + (r.sht - 65) * 0.007 - (/^(C|PF)/.test(player.person.player.pos) ? 0.115 : 0),
        0.1,
        0.72
      );
    if (draw() < (three ? 0.045 : 0.17)) {
      const tries = three ? 3 : 2;
      b.fta += tries;
      for (let j = 0; j < tries; j++)
        if (draw() < cap(0.72 + (r.sht - 65) * 0.006, 0.48, 0.94)) {
          b.ft++;
          b.pts++;
          points++;
        }
      continue;
    }
    b.fga++;
    if (three) b.tpa++;
    const make = three ? 0.325 + (r.sht - 65) * 0.004 : 0.515 + (r.off + r.ath - 130) * 0.0027;
    if (draw() < cap(make - pressure, 0.18, 0.76)) {
      b.fgm++;
      if (three) b.three++;
      b.pts += three ? 3 : 2;
      points += three ? 3 : 2;
      if (draw() < (team.style === '패스 위주' ? 0.72 : 0.56))
        weighted(lines, 'pass', draw, player).box.ast++;
    } else {
      const offensive = draw() < 0.245;
      weighted(offensive ? lines : opponents, 'board', draw).box.reb++;
      if (offensive) i--;
    }
  }
  return points;
}
function finish(
  s: ScoutingState,
  w: ProspectWorld,
  fixture: Fixture,
  club: School,
  foe: School,
  pts: number,
  against: number,
  lines: Line[],
  draw: Draw
) {
  const date = fixture.date;
  if (fixture.stage === 'season') {
    club.wins += Number(pts > against);
    club.losses += Number(pts < against);
    club.scored += pts;
    club.allowed += against;
  }
  let available = club.roster.filter(
    (id) => !w.members[id].returnOn || w.members[id].returnOn! <= date
  ).length;
  for (const id of club.roster) {
    const member = w.members[id],
      box = lines.find((l) => l.person === member)?.box ?? blankStats();
    const injured = member.returnOn && member.returnOn > date;
    if (box.min > 0) box.gp++;
    if (injured) box.missed++;
    for (const k of Object.keys(box) as (keyof Stats)[]) member.stats[k] += box[k];
    const rep = s.reports[id];
    if (!rep) {
      (fixture.reserves ??= {})[id] = [
        box.min,
        box.pts,
        box.reb,
        box.ast,
        box.fgm,
        box.fga,
        box.three,
        box.tpa,
        box.ft,
        box.fta,
      ];
    }
    if (rep) {
      const g: ProspectGame = {
        date,
        club: club.id,
        opponent: foe.id,
        round: fixture.stage,
        healthyDnp: (!injured && !box.min) || undefined,
        minutes: box.min,
        points: box.pts,
        assists: box.ast,
        rebounds: box.reb,
        fgm: box.fgm,
        fga: box.fga,
        three: box.three,
        tpa: box.tpa,
        ft: box.ft,
        fta: box.fta,
        teamPoints: pts,
        opponentPoints: against,
      };
      (rep.games ??= []).push(g);
    }
    const risk = draw();
    // 최대 위험 범위를 넘긴 경우에는 선수의 상세 속성을 생성할 필요가 없다.
    if (
      available > 6 &&
      box.min > 0 &&
      risk < 0.065 &&
      risk < (0.006 + box.min * 0.00049) * (1.5 - profileOf(member.player).hidden.durability)
    ) {
      available--;
      const days = draw() < 0.08 ? 35 + Math.floor(draw() * 46) : 4 + Math.floor(draw() * 17);
      member.returnOn = addDaysIso(date, days);
      if (rep) (rep.setbacks ??= []).push({ date, returnOn: member.returnOn });
      member.injuries.push({ date, returnOn: member.returnOn });
    }
  }
}
function play(s: ScoutingState, w: ProspectWorld, f: Fixture) {
  const home = w.clubs[f.home],
    away = w.clubs[f.away];
  const draw = random([w.seed, f.date, home.id, away.id, f.stage].join('/'));
  const a = rotation(w, home, f.date, draw),
    b = rotation(w, away, f.date, draw);
  const n =
    competitions[f.league].pace +
    Math.round(draw() * 10 - 5) +
    [home, away].filter((t) => t.style === '속공').length * 3;
  let x = score(a, b, true, home, away, n, draw),
    y = score(b, a, false, away, home, n, draw),
    ot = 0;
  while (x === y) {
    ot++;
    share(a, 5);
    share(b, 5);
    const tries = Math.max(6, Math.round((n * 5) / home.duration));
    x += score(a, b, true, home, away, tries, draw);
    y += score(b, a, false, away, home, tries, draw);
  }
  finish(s, w, f, home, away, x, y, a, draw);
  finish(s, w, f, away, home, y, x, b, draw);
  f.result = { home: x, away: y, ot };
}
const winner = (f: Fixture) => (f.result!.home > f.result!.away ? f.home : f.away);
function settle(w: ProspectWorld, final: Fixture) {
  const club = w.clubs[winner(final)];
  const candidates = Object.values(w.members).filter(
    (a) => w.clubs[a.club].league === club.league && a.stats.gp
  );
  const value = ({ stats: r, club: id }: Amateur) =>
    (r.pts + r.reb * 0.72 + r.ast * 1.28 - 0.32 * r.fga) / r.gp + w.clubs[id].wins * 0.19;
  const mvp = candidates.sort((a, b) => value(b) - value(a))[0];
  w.champions.push({ league: club.league, club: club.id, mvp: mvp?.player.id ?? null, date: final.date });
}
export function advanceGames(s: ScoutingState, w: ProspectWorld, through: string) {
  const playDue = () => {
    while (w.cursor < w.fixtures.length) {
      const f = w.fixtures[w.cursor];
      if (f.date > through) break;
      if (f.date > w.from && !f.result) play(s, w, f);
      w.cursor++;
    }
  };
  playDue();
  const semi = w.year + '-03-19',
    final = w.year + '-03-26';
  // 이전 버전에서 이미 지나간 정규 대회는 소급해서 만들지 않는다.
  if (w.from > w.year + '-03-01') return;
  if (through >= semi && w.through < semi) {
    for (const league of leagueCodes) {
      const a = standings(w, league);
      for (const [h, v] of [
        [0, 3],
        [1, 2],
      ])
        w.fixtures.push({ date: semi, stage: 'semi', league, home: a[h].id, away: a[v].id });
    }
    playDue();
  }
  if (through >= final && w.through < final) {
    for (const league of leagueCodes) {
      const matches = w.fixtures.filter((f) => f.league === league && f.stage === 'semi' && f.result);
      if (matches.length === 2)
        w.fixtures.push({
          date: final,
          stage: 'final',
          league,
          home: winner(matches[0]),
          away: winner(matches[1]),
        });
    }
    playDue();
    for (const f of w.fixtures) if (f.stage === 'final' && f.result) settle(w, f);
  }
}
