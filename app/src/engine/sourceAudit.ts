import reference from '../../audit/observations.json';
import compiled from '../data/sourceBook.json';
import league from '../data/leagueData.json';
import { openingAdditions } from './openingReview';
import { initialOwner, sourceLock } from './pickSource';
import type { Team } from '../types/game';

export interface Source {
  url: string;
  date: string;
  published?: string;
  transaction?: string;
  sha256: string;
}
export const contractLabels = {
  equal: '개막액 일치',
  round: '반올림 범위',
  cap: '캡 차이',
  term: '계약 기간 차이',
  future: '후속 급여 차이',
  moved: '소속 변경',
  missing: '명단 미확인',
  added: '명단 보완',
  declined: '옵션 거절',
  tw: '투웨이 동일',
  'tw-diff': '투웨이 금액 차이',
  kind: '계약 유형 차이',
  gap: '공백 확인',
};
export const actionLabels = {
  baseline: '기존 연봉표 유지',
  option: '옵션 보완',
  original: '개막 조건 유지',
  linked: '연봉표 추가',
  correction: '교차 검토 후 조정',
  included: '검증 명단 합류',
  excluded: '검증 명단 제외',
  estimate: '추정치 유지',
};
export interface DealReview {
  kind: 'minimum' | 'second' | 'projection' | 'salary' | 'extension';
  sources: string[];
  start: number;
  years: number;
  applied: number;
  total: number;
  note: string;
  signed?: string;
  pending?: true;
  option?: 'TO' | 'PO' | 'MO';
  extra?: number;
  kicker?: number;
  rate?: number;
  method?: 'MLE' | '2R-Exc';
  serviceBand?: number;
  pick?: number;
}
export type ContractLink = {
  deal?: DealReview;
  unlikely?: number[];
  incentiveNote?: string;
  team: string;
  slug?: string;
  alias?: boolean;
  bbr?: boolean;
  move?: string;
  tracker?: string;
  profile?: string;
  reason?: 'max' | 'separate' | 'restored' | 'limit' | 'scale';
  espn?: { team: string; name: string; id: number; amount: number | null };
  maximum?: { rate: number; prior: number };
  selection?: { year: number; pick: number };
  scale?: { match: boolean; amounts: number[] };
  beforeRanking?: number[];
  ranking?: { rank: number; page: number; team: string; amount: number }[];
  precision?: { year: number; before: number; source: 'espn' | 'scale' | 'ranking' | 'minimum' }[];
  subsequentDecline?: boolean;
  status: keyof typeof contractLabels;
  action: keyof typeof actionLabels;
};
export interface ObservedYear {
  year: number;
  cap: number;
  base: number;
  guaranteed: number;
  incentive: number;
  option?: 'team' | 'player';
  decision?: string;
  result?: 'Accepted' | 'Declined';
  extension?: boolean;
}
type Observation = [
  string,
  string,
  string,
  boolean,
  [
    number,
    number,
    number,
    number,
    number,
    ObservedYear['option']?,
    ObservedYear['result']?,
    string?,
    boolean?,
  ][],
];
export interface ContractEvidence extends ContractLink {
  source?: string;
  listed?: string;
  listedName?: string;
  twoWay?: boolean;
  rows: ObservedYear[];
}
export type PickEvidence = {
  source: string;
  clubs: string[];
  status: 'listed' | 'conditional' | 'lost' | 'restricted';
  latest?: string | null;
};
const observations = reference.players as unknown as Observation[];
const players = new Map(observations.map((v) => [v[1], v]));
const byTeam = new Map(Object.entries(reference.teams).map(([name, id]) => [id, name]));
const links = compiled.contracts as unknown as Record<string, ContractLink>;
const picks = Object.fromEntries(
  Object.entries(reference.picks).map(([id, claim]) => {
    const [clubs, status, latest] = claim as unknown as [string[], PickEvidence['status'], string | null];
    return [id, { clubs, status, latest, source: 'draft' + id.split(':')[1] }];
  })
) as Record<string, PickEvidence>;
export const sourceBook = {
  teamSource: byTeam,
  sources: { ...reference.sources, ...compiled.additionalSources } as Record<string, Source>,
  unmatchedEspn: compiled.unmatchedEspn,
  details: reference.details,
  lottery: reference.lottery,
  contracts: links,
  picks,
  cba: reference.cba,
  taxes: reference.taxes,
  unmatched: compiled.unmatched.map((slug) => players.get(slug)!),
  baseline: compiled.baseline,
  checked: reference.checked,
  originalCharges: compiled.originalCharges as Record<string, Record<string, number>>,
  charges: reference.charges,
  profiles: reference.profiles,
  digests: compiled.digests,
};
export function contractEvidence(id: string): ContractEvidence | undefined {
  if (!Object.hasOwn(links, id)) return;
  const link = links[id];
  const ref = link.slug ? players.get(link.slug) : undefined;
  if (!ref) return { ...link, rows: [] };
  const [listed, , listedName, twoWay, table] = ref;
  const rows = table.map(([year, cap, base, guaranteed, incentive, option, result, decision, extension]) => ({
    year,
    cap,
    base,
    guaranteed,
    incentive,
    option: option ?? undefined,
    result: result ?? undefined,
    decision: decision ?? undefined,
    extension,
  }));
  return { ...link, source: byTeam.get(listed), listed, listedName, twoWay, rows };
}
export function pickEvidence(original: string, year: number, round: 1 | 2) {
  const id = [original, year, round].join(':');
  return Object.hasOwn(picks, id) ? picks[id] : undefined;
}
export const openingContracts = (league.teams as unknown as Team[]).flatMap((t) =>
  t.players.concat(openingAdditions[t.id] ?? []).map((p) => ({ p, t, ref: contractEvidence(p.id)! }))
);
export const openingPicks = Object.entries(picks).map(([id, ref]) => {
  const [orig, yr, rd] = id.split(':');
  const year = Number(yr),
    round = Number(rd) as 1 | 2;
  const t = league.teams.find((t) => t.id === orig)! as unknown as Team;
  const lock = sourceLock(year, round, orig);
  const owner = lock ? orig : initialOwner(t, year, round);
  const label = (round === 1 ? t.picks.firstRound : t.picks.secondRound)[year] ?? '';
  return { id, orig, year, round, ref, lock, owner, label };
});
