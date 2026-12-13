import type { Player, PlayerInjury, Availability, Team } from '../types/game';

// 선수 시스템 §54의 부위 분포와 중증도. 같은 부위라도 결장 길이에 따라 진단명을 다르게 표시한다.
// 등급별 명칭과 합산 범위는 게임의 분류이며 실제 진단 기준을 뜻하지 않는다.
const areas = {
  knee: [
    18,
    '무릎',
    '무릎 통증',
    '무릎 타박상',
    '무릎 인대 염좌',
    '무릎 인대 부분 파열',
    '무릎 인대 복합 손상',
  ],
  ankle: [17, '발목', '발목 통증', '발목 염좌', '발목 인대 손상', '발목 인대 파열', '발목 복합 골절'],
  thigh: [
    15,
    '고관절·허벅지',
    '허벅지 근육 경직',
    '허벅지 타박상',
    '햄스트링 손상',
    '햄스트링 파열',
    '대퇴근 파열',
  ],
  foot: [8, '발', '발 통증', '발등 타박상', '발바닥 근막 손상', '발 피로골절', '발 복합 골절'],
  back: [8, '허리', '허리 경직', '허리 근육 염좌', '요추 인대 손상', '요추 피로골절', '요추 골절'],
  hand: [7, '손·손목', '손목 통증', '손목 염좌', '손가락 골절', '손목 골절', '손목 복합 골절'],
  calf: [
    6,
    '종아리·아킬레스',
    '종아리 통증',
    '종아리 근육 긴장',
    '종아리 근육 손상',
    '종아리 근육 파열',
    '종아리 근육 완전 파열',
  ],
  shoulder: [4, '어깨', '어깨 통증', '어깨 타박상', '어깨 탈구', '어깨 관절와순 파열', '어깨 회전근개 파열'],
  head: [
    4,
    '머리',
    '머리 충격 후 관찰',
    '뇌진탕',
    '뇌진탕 후유증',
    '뇌진탕 후 장기 재활',
    '뇌진탕 후 시즌 아웃',
  ],
  other: [13, '기타', '흉부 통증', '흉부 타박상', '늑골 골절', '늑골 다발 골절', '흉부 복합 손상'],
} as const;
export type Site = keyof typeof areas;
export type InjurySites = Partial<Record<Site, { cases: number; remaining: number; concussion?: boolean }>>;
const order = Object.keys(areas) as Site[];
type Athlete = Pick<Player, 'recovery' | 'injurySites' | 'injuryHistory'>;
const known = new Map<string, Site>([
  ['햄스트링 긴장', 'thigh'],
  ['허벅지 근육 긴장', 'thigh'],
  ['무릎 염좌', 'knee'],
  ['어깨 충돌 증후군', 'shoulder'],
  ['전방십자인대 파열', 'knee'],
  ['ACL 파열', 'knee'],
  ['우측 ACL 파열', 'knee'],
  ['ACL 복귀 직후', 'knee'],
  ['무릎 복귀 관리', 'knee'],
  ['발목 부상 재활', 'ankle'],
  ['발 부상 재활', 'foot'],
  ['우측 아킬레스건 파열', 'calf'],
  ['아킬레스건 파열', 'calf'],
  ['반월판 손상', 'knee'],
]);
for (const key of order) for (const name of areas[key].slice(2)) known.set(String(name), key);
export const siteName = (key: Site) => areas[key][1];
export const diagnosis = (key: Site, size: number) => String(areas[key][size + 1]);
const legacySite = (name: string) => known.get(name.split(' (')[0]);
export function siteHistory(player: Athlete): InjurySites | undefined {
  if (player.injurySites) return player.injurySites;
  const v = player.injuryHistory?.[0],
    left = player.recovery?.remaining;
  if (!left || !v) return;
  // 12건으로 잘린 예전 장부에서 평생 부상 횟수를 추정하지 않는다.
  const id = legacySite(v.injury);
  if (id) return { [id]: { cases: 1, remaining: left } };
}
export function siteExposure(sites?: InjurySites) {
  let total = 100;
  if (sites) for (const key of order) if ((sites[key]?.cases ?? 0) >= 3) total += areas[key][0];
  return total;
}
export function selectSite(sites: InjurySites | undefined, exposure: number, roll: number): Site {
  let cut = roll * exposure;
  for (const key of order) {
    cut -= areas[key][0] * ((sites?.[key]?.cases ?? 0) >= 3 ? 2 : 1);
    if (cut < 0) return key;
  }
  return 'other';
}

// 새 진단일에 한 번만 발생 건수를 올린다. 결장 중에 다른 부위의 복귀 관찰 기간을 소모하지 않는다.
export function afterMedicalGame(p: Player, injury: PlayerInjury | null) {
  const last = siteHistory(p);
  let next = last;
  if (last)
    for (const key of order) {
      const row = last[key];
      if (!row?.remaining) continue;
      if (next === last) next = { ...last };
      next![key] = { ...row, remaining: row.remaining - 1 };
    }
  const id = injury?.site;
  if (id) {
    if (next === last) next = { ...last };
    next![id] = { cases: (last?.[id]?.cases ?? 0) + 1, remaining: 0 };
  }
  if (next !== p.injurySites) p.injurySites = next;
}

// 시즌을 넘긴 재활은 다음 시즌에 실제 복귀할 때 관찰을 시작한다.
export function onClearance(p: Athlete, injury: PlayerInjury) {
  const id = injury.site ?? legacySite(injury.injury);
  const sites = siteHistory(p);
  if (!id) return sites;
  const record = {
    cases: Math.max(1, sites?.[id]?.cases ?? 0),
    remaining: 20,
    ...(id === 'head' && injury.injury.includes('뇌진탕') ? { concussion: true } : {}),
  };
  return { ...sites, [id]: record };
}

// 계약 형태가 바뀌어도 의료진의 시간 제한, 부위별 재활, 그날의 출전은 같은 선수에게 남는다.
type TransferRecord = Pick<
  Player,
  | 'injuryHistory'
  | 'injurySites'
  | 'rebound'
  | 'recovery'
  | 'availability'
  | 'minuteCapGames'
  | 'lastPlayedDate'
>;
export function medicalRecord(p: TransferRecord) {
  return {
    injuryHistory: p.injuryHistory,
    injurySites: p.injurySites,
    rebound: p.rebound,
    recovery: p.recovery,
    availability: p.availability,
    minuteCapGames: p.minuteCapGames,
    lastPlayedDate: p.lastPlayedDate,
  };
}

// 개막 전 부상과 이월 재활의 결장은 현재 팀에, 신규 진단은 발생일에 한 번만 적는다.
export type SiteGroup = Site | 'illness' | 'unknown';
type SiteStat = Pick<Availability, 'incidents' | 'major' | 'recurrence' | 'missed'>;
export type SiteSummary = Partial<Record<SiteGroup, SiteStat>>;
export const siteLabel = (site: SiteGroup) =>
  site === 'illness' ? '급성 질환' : site === 'unknown' ? '부위 미상' : siteName(site);
const buckets: SiteGroup[] = [...order, 'illness', 'unknown'];
function item(table: SiteSummary, id: SiteGroup) {
  return (table[id] ??= { incidents: 0, major: 0, recurrence: 0, missed: 0 });
}
export function recordDiagnosis(club: Availability, injury: PlayerInjury, missed = false) {
  const id = injury.site ?? (injury.injury === '급성 질환' ? 'illness' : legacySite(injury.injury));
  const line = item((club.sites ??= {}), id && buckets.includes(id) ? id : 'unknown');
  if (missed) line.missed++;
  else {
    line.incidents++;
    if (injury.recurrence) line.recurrence++;
    if (injury.major) line.major++;
  }
}

export function leagueInjuries(teams: Team[]) {
  const all: SiteSummary = {};
  for (const t of teams) {
    const line = t.availability;
    if (!line) return;
    const missing = {
      incidents: line.incidents,
      major: line.major,
      recurrence: line.recurrence,
      missed: line.missed,
    };
    for (const id of buckets) {
      const values = line.sites?.[id];
      if (!values) continue;
      const total = item(all, id);
      for (const key of ['incidents', 'major', 'recurrence', 'missed'] as const) {
        total[key] += values[key];
        missing[key] -= values[key];
      }
    }
    // 시즌 중간 이관된 저장은 당시 합계를 보존하되 일부 기간의 분포만 보여 주지 않는다.
    if (Object.values(missing).some((v) => v !== 0)) return;
  }
  return all;
}

// 2026 캠프표의 개막 복귀 관리는 결장과 구별한다. 구형 저장에서 처리한 경기 수만큼 기간을 줄인다.
// 실제 진단 시점을 모르는 경우 이력·경기 수를 만들어 넣지 않는다.
export function openingHealth(p: Player, elapsed = 0): Player {
  const inj = p.injury;
  if (!inj || inj.occurred || inj.site) return p;
  const site = legacySite(inj.injury);
  if (!site) return p;
  const rupture = /ACL|아킬레스건 파열/.test(inj.injury);
  if (inj.gamesOut > 0) {
    const active = { ...inj, site };
    if (rupture) {
      if (inj.severity === 'season') active.major = site === 'knee' ? 'acl' : 'achilles';
      else if (!inj.postMajor) {
        active.postMajor = true;
        active.reinjuryRiskBonus = (inj.reinjuryRiskBonus ?? 0) + 40;
      }
    }
    return { ...p, injury: active, injurySites: p.injurySites ?? { [site]: { cases: 1, remaining: 0 } } };
  }
  const left = Math.max(0, 20 - elapsed);
  const restBackToBack = inj.status.includes('백투백');
  const limited = inj.status.includes('출전 시간 제한') || inj.status.includes('컨디션 관리');
  return {
    ...p,
    injury: null,
    minuteCapGames: Math.max(p.minuteCapGames ?? 0, limited ? 3 - elapsed : 0),
    recovery: p.recovery ?? (left ? { remaining: left, risk: rupture ? 40 : 0, restBackToBack } : undefined),
    injurySites: p.injurySites ?? { [site]: { cases: 1, remaining: left } },
  };
}
export function recoveryRest(p: Player) {
  return p.recovery?.restBackToBack ? Math.max(0, p.recovery.remaining - 12) : 0;
}
