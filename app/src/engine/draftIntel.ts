import type {
  DraftProjection,
  DraftProspect,
  MedicalFinding,
  ProspectScoutReport,
  ScoutObservation,
  ScoutStaffMember,
  ScoutingState,
  WorkoutFocus,
  InterviewTopic,
} from '../types/game';
import { clamp, normal, randomFor, rate, profileOf } from './draftClass';
import { combineTest } from './draftCombine';
export { profileOf } from './draftClass';

export const TRIP_COST = 150_000;
export const TRIP_BUDGET = 4_500_000;
export const WORKOUT_CAP = 8;
export const CLUB_CAP = 6;
export const focusNames: Record<WorkoutFocus, string> = {
  shooting: '외곽 슈팅',
  creation: '경기 조율',
  defense: '수비 전환',
};
export const medicalNames: Record<MedicalFinding, string> = {
  clear: '특이 소견 없음',
  monitor: '경과 관찰',
  review: '정밀 검사 권고',
  unknown: '미확인',
};
export const publicRank = (p: DraftProspect, rep?: ProspectScoutReport) =>
  rep?.combine?.rank ?? rep?.marketRank ?? p.rank;
export const rangeText = (range: [number, number]) => range[0] + '–' + range[1];

export function scoutZone(p: DraftProspect) {
  const place = p.origin.split('→').at(-1)!.trim();
  if (/세르비아|보스니아|크로아티아|발칸/.test(place)) return '발칸';
  if (/말리|아프리카|dakar|guinea|mali|senegal|nigeria/i.test(place)) return '아프리카';
  if (/아시아|한국|일본|중국|kbl/i.test(place)) return '아시아';
  if (/호주|nbl/i.test(place)) return '오세아니아';
  if (/남미|puerto rico/i.test(place)) return '중남미';
  if (/해외|유럽|europe|overseas/i.test(place)) return '유럽';
  if (/미정/.test(place)) return '미정';
  const areas = ['미국 동부', '미국 남부', '미국 중서부', '미국 서부'];
  if (place === 'NCAA' || place === 'NCAA Division I') return areas[Math.floor(randomFor(p, 'college') * 4)];
  if (/nevada|arizona|oregon|utah|stanford|gonzaga|unlv|new mexico/i.test(place)) return '미국 서부';
  if (/kansas|butler|michigan|indiana|wichita|loyola/i.test(place)) return '미국 중서부';
  if (
    /maryland|georgetown|syracuse|rhode island|hofstra|bucknell|rider|fairfield|holy cross|lehigh/i.test(place)
  )
    return '미국 동부';
  return '미국 남부';
}
export function scoutTraits(s: ScoutStaffMember) {
  if (s.region === 'international')
    return { group: '빅맨', bias: '지역 경험 중시', eye: 3, projection: 4, years: s.years ?? 5 };
  if (s.id === 'scout-dom-1')
    return { group: '가드', bias: '즉시 전력 중시', eye: 5, projection: 3, years: s.years ?? 4 };
  return { group: '윙', bias: '성장 여력 중시', eye: 3, projection: 5, years: s.years ?? 2 };
}
export const positionGroup = (p: { pos: string }) =>
  /^(PG|SG)/.test(p.pos) ? '가드' : p.pos.startsWith('SF') ? '윙' : '빅맨';
export function observe(
  p: DraftProspect,
  rep: ProspectScoutReport,
  scout: ScoutStaffMember,
  date: string
): ScoutObservation {
  const traits = scoutTraits(scout);
  const specialist = positionGroup(p) === traits.group;
  const regional = scout.region === rep.region;
  const zone = scoutZone(p);
  const contacts = scout.localVisits?.[zone] ?? 0;
  const experience =
    Math.min(2, contacts * 0.2) + (regional ? Math.min(2, traits.years * 0.45) : 0) + (specialist ? 1.4 : 0);
  const prior = rep.visits?.filter((v) => v.scoutId === scout.id) ?? [];
  const games = (rep.games ?? []).filter(
    (g) => g.minutes > 0 && g.date <= date && g.date >= (scout.startedDate ?? date)
  ).length;
  const sample = games + prior.reduce((n, v) => n + v.games, 0);
  const scale =
    ((regional ? 1 : 1.17) * (p.age <= 19 ? 1.16 : p.age >= 22 ? 0.84 : 1)) /
    Math.sqrt(1 + 0.2 * sample + 0.38 * prior.length);
  const currentError = (5.9 * scale) / (1 + 0.22 * (traits.eye + experience));
  const ceilingError = (10.4 * scale) / (1 + 0.19 * (traits.projection + experience));
  const optimistic = traits.bias === '성장 여력 중시';
  const local = traits.bias === '지역 경험 중시' && regional;
  const young = p.age <= 20;
  // 같은 담당자의 편향은 재파견해도 유지하고, 관찰이 늘면 무작위 오차만 감소시킨다.
  const current = clamp(
    p.ovr + normal(p, scout.id + 'now') * currentError + (local || (!young && !optimistic) ? 1 : 0)
  );
  const bias = local ? 1.5 : young && optimistic ? 2.4 : young && traits.eye > traits.projection ? -2 : 0;
  const ceiling = clamp(p.potential + normal(p, scout.id + 'ceil') * ceilingError + bias, current, 99);
  const ratings = rate((k) => p.ratings[k] + normal(p, scout.id + k) * currentError * 1.4);
  return {
    scoutId: scout.id,
    name: scout.name,
    date,
    games,
    method:
      (games ? '현장 및 영상' : rep.games?.some(g=>g.minutes&&g.date<=date)?'경기 영상 분석':'현장 예비 평가 · 출전 표본 없음') +
      ' · ' +
      zone +
      (contacts ? ' ' + contacts + '회 경험' : '') +
      ' · ' +
      traits.group +
      ' 전문 · ' +
      traits.bias,
    current,
    ceiling,
    currentError,
    ceilingError,
    ratings,
  };
}

export function daysOld(date: string, today: string) {
  return Math.max(0, Math.round((Date.parse(today) - Date.parse(date)) / 86400000));
}
export function currentVisits(rep?: ProspectScoutReport) {
  const latest = new Map<string, ScoutObservation>();
  for (const v of rep?.visits ?? []) latest.set(v.scoutId, v);
  return [...latest.values()];
}

// 공개 전망과 독립적인 관측을 역분산으로 합산한다. 스카우트 간 이견이 크면 범위를 다시 넓힌다.
export function gradeBoard(p: DraftProspect, rep: ProspectScoutReport | undefined, today: string) {
  const rank = publicRank(p, rep);
  const visits = currentVisits(rep);
  const sources = rep?.workout ? [...visits, rep.workout.observation] : visits;
  // 생성 클래스와 실명 클래스는 선수층이 다르다. 공개 정보는 순위와 나이만 쓴다.
  const generated = !!p.classSeed && /^d[0-9]{4}-/.test(p.id);
  const base = 80.8 - 2.4 * Math.sqrt(rank) + rank * 0.036;
  const publicNow = generated ? base + (p.age - 20) * 1.45 : 80 - 13 * Math.sqrt(rank / 65);
  const publicCeiling = generated
    ? base + 8.2 + 2 / Math.sqrt(rank) + (20 - p.age) * 0.5
    : 94 - 19 * Math.sqrt(rank / 65);
  const latestAbsence = rep?.setbacks?.filter((v) => v.date <= today).at(-1);
  const change = latestAbsence
    ? latestAbsence.returnOn <= today
      ? latestAbsence.returnOn
      : latestAbsence.date
    : '';
  const sinceChange = !!change && sources.length > 0 && sources.every((v) => v.date < change);
  let split = false;
  const combine = (now: boolean) => {
    const center = now ? publicNow : publicCeiling;
    const width = (now ? 6.5 : 10.5) * (rep?.combine?.attendance === 'full' ? 0.87 : 1);
    let weight = 1 / width ** 2,
      sum = weight * center;
    const readings = sources.map((v) => {
      const age = 1 + Math.min(0.75, Math.max(0, daysOld(v.date, today) - 45) / 145);
      const error = (now ? v.currentError : v.ceilingError) * age * (v.date < change ? (now ? 1.65 : 1.25) : 1);
      const value = now ? v.current : v.ceiling;
      weight += 1 / error ** 2;
      sum += value / error ** 2;
      return { value, error };
    });
    const estimate = sum / weight;
    const conflict = readings.some((x) =>
      readings.some((y) => Math.abs(x.value - y.value) > 1.55 * Math.hypot(x.error, y.error))
    );
    split ||= conflict;
    const spread = conflict
      ? Math.sqrt(readings.reduce((s, x) => s + (x.value - estimate) ** 2, 0) / readings.length)
      : 0;
    const margin = Math.max(now ? 1.6 : 3, spread, 1.06 / Math.sqrt(weight));
    const range: [number, number] = [clamp(estimate - margin, 45, 97), clamp(estimate + margin, 50, 99)];
    return { estimate, range };
  };
  const now = combine(true),
    peak = combine(false);
  peak.range[0] = Math.max(now.range[0], peak.range[0]);
  peak.range[1] = Math.max(now.range[1], peak.range[1]);
  const projection: DraftProjection = {
    current: now.range,
    ceiling: peak.range,
    sources: sources.length,
    workout: rep?.stage === 'workout',
    interview: rep?.workout?.interview,
    followUp: rep?.workout?.followUp?.answer,
  };
  const stale = sinceChange || (sources.length > 0 && sources.every((v) => daysOld(v.date, today) > 60));
  const ratings = rate((k) => {
    let total = 0,
      weight = 0;
    for (const v of sources) {
      const w = 1 / (v.currentError ** 2 * (1 + daysOld(v.date, today) / 120) * (v.date < change ? 2.7 : 1));
      total += v.ratings[k] * w;
      weight += w;
    }
    return weight ? total / weight : now.estimate;
  });
  return {
    projection,
    rank,
    split,
    stale,
    sinceChange,
    ratings,
    ovr: clamp(now.estimate),
    potential: clamp(peak.estimate, clamp(now.estimate), 99),
  };
}

function medical(p: DraftProspect, privateTest: boolean): MedicalFinding {
  const risk = profileOf(p).hidden.durability;
  const check = randomFor(p, privateTest ? 'medical.private' : 'medical.public');
  if (risk < 0.12) return check < 0.8 ? 'review' : check < 0.95 ? 'monitor' : 'clear';
  if (risk < 0.35) return check < 0.1 ? 'review' : check < 0.65 ? 'monitor' : 'clear';
  return check < 0.08 ? 'monitor' : 'clear';
}

// 컴바인시스템 §9·10. 개인 면담과 구단의 별도 검사는 공개 순위에 넣지 않는다.
export function combineBoard(s: ScoutingState, prospects: DraftProspect[]) {
  const entrants = prospects.filter((p) => s.reports[p.id]);
  const moving: { id: string; adjusted: number; before: number }[] = [];
  const slots: number[] = [];
  for (const p of entrants) {
    const rep = s.reports[p.id];
    const rank = rep.marketRank ?? p.rank;
    const attendance =
      rank > 80
        ? 'outside'
        : rank <= 20 && randomFor(p, 'skip') < 0.1
          ? 'absent'
          : rep.region === 'international' && randomFor(p, 'partial') < 0.5
            ? 'limited'
            : 'full';
    if (attendance === 'outside' || attendance === 'absent') {
      rep.combine = { attendance, medical: 'unknown', rank };
      continue;
    }
    const finding = medical(p, false);
    rep.combine =
      attendance === 'full' ? combineTest(p, rank, finding) : { rank, attendance, medical: finding };
    const score = rep.combine.score ?? 72;
    const extra = randomFor(p, 'step');
    const shift =
      score >= 95
        ? 4 + extra
        : score >= 90
          ? 3 + extra
          : score >= 85
            ? 2 + extra
            : score >= 80
              ? 1 + extra
              : score >= 65
                ? 0
                : score >= 55
                  ? -1 - extra * 2
                  : score >= 45
                    ? -3 - extra * 4
                    : -7 - extra * 8;
    const swing = rank <= 5 ? Math.min(score >= 95 ? 2 : score >= 90 ? 1 : 0, shift) : shift;
    const penalty = finding === 'review' ? 5 + randomFor(p, 'penalty') * 5 : 0;
    moving.push({ id: p.id, adjusted: rank - swing + penalty, before: rank });
    slots.push(rank);
  }
  // 2라운드 예상 선수 중 당일 수행이 뛰어나고 건강한 1명에게 추가 관심이 쏠린다.
  const breakout = moving
    .filter((v) => {
      const c = s.reports[v.id].combine!;
      return v.before > 30 && v.before <= 60 && (c.score ?? 0) >= 75 && c.medical === 'clear';
    })
    .sort((a, b) => s.reports[b.id].combine!.score! - s.reports[a.id].combine!.score!)[0];
  if (breakout) {
    const c = s.reports[breakout.id].combine!;
    c.star = true;
    breakout.adjusted = breakout.before - 10 - Math.min(10, c.score! - 75) * 0.8;
  }
  slots.sort((a, b) => a - b);
  moving
    .sort((a, b) => a.adjusted - b.adjusted || a.before - b.before)
    .forEach((r, i) => {
      s.reports[r.id].combine!.rank = slots[i];
    });
}

export const interviewQuestions: Record<InterviewTopic, string> = {
  role: '첫해 벤치에서 시작한다면?',
  pressure: '접전에서 마지막 공격을 맡는다면?',
  habits: '슛이 안 들어가는 날에는?',
  future: '어떤 팀에서 오래 뛰고 싶나요?',
};

// 답변은 지명 후에도 같은 선수의 성향을 반영하되, 한 번의 면담으로 수치가 역산되지 않게 한다.
export function answerInterview(p: DraftProspect, topic: InterviewTopic) {
  const h = profileOf(p).hidden;
  const interviews: Record<InterviewTopic, [number, string, string, string]> = {
    role: [
      0.55 * h.patience + 0.45 * (1 - h.ego),
      '선발로 뛸 기회가 얼마나 빨리 올지 먼저 알고 싶어요.',
      '출전 시간이 짧더라도 제 역할과 평가 기준을 알려 주세요.',
      '벤치에서 배우면서 수비나 리바운드부터 돕겠습니다.',
    ],
    pressure: [
      (h.clutch - 46) / 54,
      '무리해서 던지기보다 가장 좋은 자리에 있는 동료를 찾겠습니다.',
      '수비를 먼저 읽고 약속한 공격을 실행하겠습니다.',
      '마지막 슛까지 제가 책임지고 싶습니다.',
    ],
    habits: [
      h.consistency * 0.6 + h.work * 0.4,
      '그날의 감각에 따라 슛 동작을 조금씩 바꿔 봅니다.',
      '슛 영상부터 코치님과 다시 볼 겁니다.',
      '득점이 안 풀려도 준비 루틴과 수비는 똑같이 가져갑니다.',
    ],
    future: [
      h.loyalty * 0.7 + h.winning * 0.3,
      '우선 제가 많이 뛸 수 있는 환경을 찾고 있습니다.',
      '역할이 주어지고 이길 수 있는 팀이면 좋겠습니다.',
      '한 도시에서 동료들과 함께 우승을 만들어 보고 싶습니다.',
    ],
  };
  const [value, low, mid, high] = interviews[topic];
  const impression = value + 0.09 * normal(p, 'answer/' + topic);
  return impression < 0.35 ? low : impression > 0.65 ? high : mid;
}

export function workoutSession(
  p: DraftProspect,
  date: string,
  focus: WorkoutFocus,
  topic: InterviewTopic = 'role'
): NonNullable<ProspectScoutReport['workout']> {
  const d = profileOf(p);
  const impact = randomFor(p, 'impact.workout') < 0.05;
  const leaked = randomFor(p, 'leak') < 0.02;
  const hot = impact ? 2 : 0;
  const drills = [
    {
      label: '캐치 앤 슛',
      score: clamp(9 + (d.skills.three - 65) * 0.19 + normal(p, 'catch') * 2 + hot, 0, 15),
      attempts: 15,
    },
    {
      label: '픽앤롤 패스',
      score: clamp(6 + (d.skills.pass - 65) * 0.11 + normal(p, 'pass') * 1.3 + hot, 0, 10),
      attempts: 10,
    },
    {
      label: '1대1 수비 성공',
      score: clamp(5 + (p.ratings.def - 68) * 0.13 + normal(p, 'stops') * 1.4 + hot, 0, 10),
      attempts: 10,
    },
  ];
  const key = focus === 'shooting' ? 'sht' : focus === 'creation' ? 'ply' : 'def';
  const index = focus === 'shooting' ? 0 : focus === 'creation' ? 1 : 2;
  const main = drills[index];
  drills.splice(index, 1);
  drills.unshift(main);
  const ratings = rate((k) => p.ratings[k] + normal(p, 'gym' + k) * (k === key ? 1.1 : 3.1) + hot);
  const current = clamp(p.ovr + normal(p, 'workout.now') * 1.75 + hot);
  const ceiling = clamp(p.potential + normal(p, 'workout.ceiling') * 5.8 + hot, current, 99);
  return {
    focus,
    drills,
    medical: medical(p, true),
    leaked,
    topic,
    interview: answerInterview(p, topic),
    caution: impact ? '드릴에서 유독 돋보였습니다. 실전 기록과 대조하세요.' : undefined,
    observation: {
      scoutId: 'gym',
      name: '코칭스태프',
      date,
      games: 0,
      method: focusNames[focus] + ' 집중 훈련',
      current,
      ceiling,
      currentError: 1.8,
      ceilingError: 5.8,
      ratings,
    },
  };
}

export const traitLabels = { off: '득점', def: '수비', sht: '슈팅', ply: '패스', ath: '운동', iq: '판단' };
export const workoutLabels = {
  none: '미초청',
  invited: '회신 대기',
  scheduled: '훈련 예정',
  completed: '훈련 완료',
  declined: '초청 거절',
};
