import type { DraftProspect, PlayerRatings, ScoutingState, ProspectGame } from '../types/game';
import { addDaysIso } from '../utils/format';
import { roll, detailFor } from './playerGrowth';

export const clamp = (n: number, low = 50, high = 99) => Math.min(high, Math.max(low, Math.round(n)));
export const profileOf = (p: DraftProspect) => detailFor(p, p.classSeed ?? 'draft');
export const randomFor = (p: DraftProspect, key: string) => roll([p.classSeed, p.id, key].join('/'));
export const normal = (p: DraftProspect, key: string) => {
  const u = Math.max(randomFor(p, key + '/a'), 1e-8);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * randomFor(p, key + '/b'));
};
export const ratingKeys = ['off', 'def', 'sht', 'ply', 'ath', 'iq'] as const;
export function rate(get: (key: keyof PlayerRatings) => number) {
  const scores = {} as PlayerRatings;
  for (const k of ratingKeys) scores[k] = clamp(get(k), 35, 99);
  return scores;
}

// 2027 원본의 하위권 행에는 소속·나이·코드가 신체 정보 열에 같이 들어 있다.
export function cleanProspect(p: DraftProspect): DraftProspect {
  const [measurements, origin, age, archetype] = p.measurements.split('|').map((s) => s.trim());
  return origin && p.origin === 'NCAA / Overseas'
    ? { ...p, measurements, origin, age: Number(age) || p.age, archetype: archetype || p.archetype }
    : p;
}

export function openingClass(source: DraftProspect[], classSeed: string) {
  return source.map((item) => {
    const p = { ...cleanProspect(item), classSeed };
    if (p.rank <= 30) return p;
    // 원본 하위 유망주에 반복된 71/74 기본값을 새 게임에서만 분산한다.
    const change = clamp(normal(p, 'entry') * 2.1 + (52 - p.rank) * 0.09, -10, 5);
    // 31~101위의 동일한 시작 OVR 71을 실전 준비도에 따라 조정한다.
    // 현재 능력을 낮춰도 이전 버전과 같은 시드이면 성장 상한은 동일하다.
    const baseline=clamp(p.ovr+change);
    const adjustment=p.ovr===71?clamp(2.5+(p.rank-31)*.065+(21-p.age)*.6,2,9):0;
    const ovr = clamp(baseline-adjustment);
    const late = randomFor(p, 'late') < 0.08 ? 7 : 0;
    const potential = clamp(p.potential + normal(p, 'upside') * 3 + change * 0.45 + late, baseline + 1, 92);
    return { ...p, ovr, potential, ratings: rate((k) => p.ratings[k] + ovr-p.ovr) };
  });
}

// 확정 후보군은 기본 표에서 그대로 읽고, 새 커리어의 관찰이 시작되기 전에 준비도를 결정한다.
// 31순위 이후는 기존 openingClass에서 이미 분산했기 때문에 두 번 조정하지 않는다.
export function startOpeningClass(source: DraftProspect[], classSeed: string) {
  return openingClass(source, classSeed).map((p) => {
    if (p.rank > 30) return p;
    const change = clamp(4.3 * normal(p, 'readiness') - 4.4 + (p.age - 20) * 0.6, -14, 3);
    const ovr = clamp(p.ovr + change, 50, Math.min(85, p.potential));
    return { ...p, ovr, ratings: rate((k) => p.ratings[k] + ovr - p.ovr) };
  });
}

// 드래프트_능력치정의 §보완 v3. 감마 분포 두 개의 비율로 베타 분포를 얻는다.
function gamma(shape: number, draw: () => number) {
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const z = Math.sqrt(-2 * Math.log(Math.max(1e-9, draw()))) * Math.cos(2 * Math.PI * draw());
    const v = (1 + c * z) ** 3;
    if (v > 0 && Math.log(draw()) < 0.5 * z * z + d * (1 - v + Math.log(v))) return d * v;
  }
}

const regions = [
  [
    'NCAA',
    'Marcus Jalen Devon Caleb Isaiah Noah Elijah Xavier Malik Trey Bryce Damon Isaiah Andre Julian Amir Kieran Dante Roman Myles Gavin Tyrese Nico Logan Terrence Cameron Quincy Noah Julian',
    'Vance Brooks Mercer Holloway Sterling Thornton Caldwell Walker Whitaker Reyes Frazier Keller Vaughn Delgado Sutton Hargrove Benson Cummings Galloway Barrett Wood Langford Carter Howard Bishop Jordan Miller Brown Davis Price',
  ],
  [
    '유럽 리그',
    'Luka Matteo Soren Marko Milan Niko Tomas Alexei Emil Andrej',
    'Kovacs Petrovic Novak Sorensen Popov Andersen Romano Radic Jovic Dimitrov',
  ],
  [
    '아프리카 리그',
    'Kofi Amari Ibrahim Oumar Chidi Emmanuel Issa',
    'Osei Diallo Okonkwo Mensah Ndiaye Bamba Sarr',
  ],
  ['호주 NBL', 'Jake Toby Liam Noah Oscar Charlie Oliver', 'Murphy Williams Bennett Clarke Fraser Davis Grant'],
  [
    '아시아 리그',
    'Min-Jun Jin-Ho Do-Yun Tae-Hyun Jae-Min Hyun-Woo Wei Ming Jian Hao Jun Long Haruto Kai Yuta Ryota Ren Akira',
    'Kim Park Choi Lee Oh Kang Zhang Wang Liu Chen Li Zhao Tanaka Suzuki Sato Ito Watanabe Sasaki',
  ],
  ['남미 리그', 'Miguel Bruno Thiago Jose Pablo Luis Diego', 'Alvarez Gomez Rocha Costa Garcia Melo Silva'],
];
const positions = ['PG', 'SG', 'SF', 'PF', 'C', 'PG/SG', 'SG/SF', 'SF/PF', 'PF/C'];
const roles: [string, string, keyof PlayerRatings][] = [
  ['림 어태커', '돌파 후 마무리와 컷인', 'off'],
  ['수비 전문가', '포지션 수비와 로테이션', 'def'],
  ['스페이서', '캐치 앤 슛과 외곽 공간 확보', 'sht'],
  ['플레이메이커', '픽앤롤 전개와 패스', 'ply'],
  ['에너지맨', '속공 가담과 리바운드 경합', 'ath'],
  ['연결형 포워드', '공간 판단과 볼 없는 움직임', 'iq'],
];

// 참가 나이는 예상 준비 시점과 일찌감치 눈에 띌 가능성을 함께 반영한다.
// 구단의 선택과 공개 순위가 정해지기 전에 한 번만 정한다. 이후 조기 참가와 철회가 가능하다.
function entryAge(potential: number, timing: number) {
  const early = Math.max(0, Math.min(1, (potential - 73) / 10));
  const delayed = [0.015, 0.085, 0.27, 0.53, 0.79, 0.94, 1];
  const quick = [0.12, 0.78, 0.968, 0.995, 0.999, 1, 1];
  return 18 + delayed.findIndex((p, i) => timing < p + (quick[i] - p) * early);
}

export function generateClass(year: number, classSeed: string): DraftProspect[] {
  let serial = 0;
  const draw = () => roll(classSeed + '/' + year + '/draw/' + serial++);
  const noise = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, draw()))) * Math.cos(2 * Math.PI * draw());
  const shock = noise() * 1.4;
  const taken = new Set<string>();
  const prospects = Array.from({ length: 140 }, (_, i) => {
    const id = 'd' + year + '-' + (i + 1);
    const pos = positions[Math.floor(draw() * positions.length)];
    const drawRegion = draw();
    const region = [0, 0.66, 0.81, 0.88, 0.93, 0.97].filter((min) => min <= drawRegion).length - 1;
    const [origin, given, family] = regions[region];
    const first = given.split(' '),
      last = family.split(' ');
    const n = Math.floor(draw() * first.length),
      m = Math.floor(draw() * last.length);
    // 이름이 겹치면 같은 언어권 후보를 순환한다. 다른 선수 생성에 쓰는 난수는 소비하지 않는다.
    const width = region === 4 ? 6 : last.length;
    const offset = region === 4 ? 6 * Math.floor(n / 6) : 0;
    let name = '';
    for (let j = 0; j < width * first.length; j++) {
      const givenIndex = (n + Math.floor(j / width)) % first.length;
      const familyIndex = (region === 4 ? 6 * Math.floor(givenIndex / 6) : offset) + ((m + j) % width);
      name = first[givenIndex] + ' ' + last[familyIndex];
      if (!taken.has(name)) break;
    }
    if (taken.has(name)) name += ' ' + String.fromCharCode(65 + (i % 26)) + '.';
    taken.add(name);
    const ageRoll = draw();
    // 원래 시드의 천장 계산에 쓰인 나이와 난수 순서를 보존한다.
    const developmentAge =
      ageRoll < 0.18
        ? 18
        : ageRoll < 0.5
          ? 19
          : ageRoll < 0.72
            ? 20
            : ageRoll < 0.88
              ? 21
              : 22 + Number(draw() < 0.25);
    const big = /^(C|PF)/.test(pos),
      guard = /^.G/.test(pos);
    const height = clamp(
      (pos.startsWith('C') ? 212 : big ? 207 : guard ? (pos.startsWith('PG') ? 190 : 196) : 202) + noise() * 4,
      179,
      225
    );
    const weight = clamp(height - 100 + (big ? 6 : -2) + noise() * 5, 73, 128);
    const span = clamp(height + 9 + noise() * 4, height - 2, height + 24);
    const a = gamma(1.8, draw);
    const raw = 61.5 + (29.5 * a) / (a + gamma(4.1, draw)) + (21 - developmentAge) * 0.9 + shock;
    const twist = draw() < 0.21 ? (draw() < 0.5 ? -1 : 1) * (6 + 10 * draw()) : 0;
    const potential = clamp(raw + twist, 57, 98);
    const age = entryAge(potential, ageRoll);
    const gap = [13, 10, 8, 5, 3][Math.min(4, age - 18)];
    const ovr = clamp(potential - gap + (draw() - 0.5) * 4, 50, 85);
    const [archetype, summary, key] = roles[Math.floor(draw() * roles.length)];
    const ratings = rate(
      (k) =>
        ovr +
        noise() * 3 +
        (k === key ? 7 : 0) +
        (k === 'ply'
          ? guard
            ? 4
            : big
              ? -6
              : 0
          : k === 'sht' && big
            ? -4
            : k === 'def' && big
              ? 3
              : k === 'ath'
                ? 3
                : 0)
    );
    const sig = [11, 9, 9, 6.5, 3.8][Math.min(4, age - 18)] + (region > 0 ? 2 : 0);
    const board =
      0.5 * (potential + sig * noise() + 5 * noise()) + 0.5 * (ovr + 0.6 * sig * noise()) + 0.15 * (age - 20);
    const prospect: DraftProspect = {
      id,
      classSeed,
      name,
      pos,
      age,
      origin,
      measurements: height + 'cm / ' + weight + 'kg / 윙스팬 ' + span + 'cm',
      archetype,
      summary,
      potentialLabel: '평가 중',
      rank: 0,
      ovr,
      potential,
      ratings,
    };
    return { prospect, board };
  });
  return prospects.sort((a, b) => b.board - a.board).map(({ prospect }, i) => ({ ...prospect, rank: i + 1 }));
}

// 각 회차는 가상 쇼케이스 경기. 소속 학교의 공식 기록과 구분한다.
// 날짜를 여러 번 나누어 진행해도 대진, 출전, 기록이 동일하다.
export function advanceShowcase(s: ScoutingState, pool: DraftProspect[], date: string) {
  const first = s.draftYear - 1 + '-10-03';
  const start = s.gamesThrough ?? addDaysIso(first, -1);
  if (date <= start || !pool.length) return;
  const durability = new Map<string, number>();
  for (let round = 0; round < 30; round++) {
    const day = addDaysIso(first, round * 6);
    if (day > date) break;
    if (day <= start) continue;
    // 실제 결장만 공개 기록에 남긴다. 휴식 중인 선수는 대진과 개인 평균의 분모에서 제외한다.
    const available = pool.filter((p) => {
      const rep = s.reports[p.id];
      if (!rep) return false;
      if (round > 1 && (rep.setbacks?.at(-1)?.returnOn ?? '') <= day) {
        const riskDraw = randomFor(p, 'inactive/' + day);
        if (riskDraw < 0.016) {
          if (!durability.has(p.id)) durability.set(p.id, profileOf(p).hidden.durability);
          if (riskDraw < 0.002 + 0.014 * (1 - durability.get(p.id)!) ** 2) {
            const recovery = randomFor(p, 'rehab/' + day);
            const days = recovery < 0.1 ? 48 : recovery < 0.35 ? 20 : 8;
            (rep.setbacks ??= []).push({ date: day, returnOn: addDaysIso(day, days) });
          }
        }
      }
      if ((rep.setbacks?.at(-1)?.returnOn ?? '') <= day) return true;
      (rep.games ??= []).push({
        date: day,
        minutes: 0,
        points: 0,
        assists: 0,
        rebounds: 0,
        teamPoints: 0,
        opponentPoints: 0,
      });
      return false;
    });
    const order = available
      .map((p) => ({ p, key: randomFor(p, 'pair/' + round) }))
      .sort((a, b) => a.key - b.key);
    const games = Math.max(1, Math.min(Math.floor(pool.length / 12), Math.floor(order.length / 10)));
    for (let g = 0; g < games; g++) {
      const players = order.slice(
        Math.floor((g * order.length) / games),
        Math.floor(((g + 1) * order.length) / games)
      );
      const points = [0, 0];
      // 40분 경기에서 한 팀의 총 출전 시간은 200분이다. 6·7인 로테이션의 잔여 시간도 배분한다.
      const rotation = players.map(() => 0);
      for (const side of [0, 1]) {
        const members = players.map((_, i) => i).filter((i) => i % 2 === side);
        let left = Math.min(200, members.length * 40);
        members.forEach((i, j) => {
          const remaining = members.length - j;
          const minutes =
            remaining === 1
              ? left
              : clamp(
                  left / remaining + normal(players[i].p, day + 'min') * 3,
                  Math.max(0, left - 40 * (remaining - 1)),
                  Math.min(40, left)
                );
          rotation[i] = minutes;
          left -= minutes;
        });
      }
      const lines = players.map(({ p }, i) => {
        const side = i % 2;
        const minutes = rotation[i];
        const f = minutes / 40;
        const r = p.ratings;
        const pts = clamp((16 + (r.off + r.sht - 136) * 0.34 + normal(p, day + 'pts') * 6) * f, 0, 48);
        points[side] += pts;
        const assists = clamp((3.1 + (r.ply - 68) * 0.2 + normal(p, day + 'ast') * 2.1) * f, 0, 15);
        const rebounds = clamp(
          (/^(C|PF)/.test(p.pos) ? 9 : 4) * f + (r.ath - 68) * 0.13 + normal(p, day + 'reb') * 2.7,
          0,
          24
        );
        return { p, side, minutes, assists, rebounds, pts };
      });
      if (points[0] === points[1] && lines.length) {
        points[0]++;
        lines[0].pts++;
      }
      for (const { p, side, minutes, assists, rebounds, pts } of lines) {
        const rep = s.reports[p.id];
        if (rep)
          (rep.games ??= []).push({
            date: day,
            minutes,
            assists,
            rebounds,
            points: pts,
            teamPoints: points[side],
            opponentPoints: points[1 - side],
          });
      }
    }
  }
  s.gamesThrough = date;
  updatePublicRanks(s, pool, start, date);
}

export function updatePublicRanks(s: ScoutingState, pool: DraftProspect[], start: string, date: string) {
  for (const stamp of ['12-01', '01-15', '02-15', '03-20', '04-10']) {
    const day = (stamp === '12-01' ? s.draftYear - 1 : s.draftYear) + '-' + stamp;
    if (start >= day || date < day || s.combineCompleted) continue;
    const order = pool
      .map((p) => {
        const games = s.reports[p.id]?.games?.filter((v) => v.date <= day) ?? [];
        const avg = averages(games);
        const absences = games.filter((g) => !g.minutes && !g.healthyDnp).length;
        const impact = avg.points + avg.assists * 1.15 + avg.rebounds * 0.65 - 20 - Math.min(6, absences * 0.8);
        return {
          p,
          score: p.rank - impact * 0.72 - normal(p, 'hype/' + stamp) * Math.min(5, 1 + p.rank * 0.15),
        };
      })
      .sort((a, b) => a.score - b.score);
    order.forEach(({ p }, i) => {
      const rep = s.reports[p.id];
      if (!rep) return;
      rep.marketRank = i + 1;
      (rep.history ??= []).push({ date: day, rank: i + 1 });
    });
  }
}

export function averages(schedule: ProspectGame[]) {
  const games = schedule.filter((g) => g.minutes > 0);
  const mean = (key: 'points' | 'assists' | 'rebounds') =>
    games.reduce((v, g) => v + g[key], 0) / Math.max(1, games.length);
  return {
    points: mean('points'),
    assists: mean('assists'),
    rebounds: mean('rebounds'),
    played: games.length,
    missed: schedule.filter(g=>!g.minutes&&!g.healthyDnp).length,
  };
}
