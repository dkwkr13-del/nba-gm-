import { describe, expect, it } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { activeGM, openings, coachCost, stepStaff, available, jobAction } from '../employment';
import type { Employment } from '../employment';
import { computeTeamStaffSynergy } from '../frontOfficeEngine';
import { contractYear } from '../personnel';
const get = useGameStore.getState;
const profile = { name: '서이준', age: 39, philosophy: '육성' as const };
async function boot(career = false) {
  await get().selectTeam('BOS', false, undefined, career ? profile : undefined);
  return get();
}
function unique(j: Employment) {
  const working = Object.values(j.people).filter((p) => p.club);
  expect(new Set(working.map((p) => p.id)).size).toBe(working.length);
  expect(new Set(working.map((p) => p.club + '-' + p.role)).size).toBe(working.length);
  expect(working.every((p) => !p.retired)).toBe(true);
  const ids = Object.values(j.posts)
    .flatMap((p) => [p.gm, p.coach])
    .filter(Boolean);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBe(working.length);
}
const bos = () => get().teams.find((t) => t.id === 'BOS')!;
describe('감독 고용과 스태프 비용', () => {
  it('해임 시 잔여 계약의 50%를 한 번만 기록하고 7일 후 대행을 교체한다', async () => {
    const s = await boot();
    const t = bos(),
      id = t.coach.personId!;
    const original = structuredClone(t);
    const amount = coachCost(t);
    expect(amount.total).toBe(Math.round(t.coach.salary! * t.coach.yearsLeft! * 0.5));
    expect(await s.careerMove({ type: 'dismiss', id })).toBe(true);
    const interim = bos();
    expect(interim.coach.interimUntil).toBe('2026-10-08');
    expect(interim.coach.name).toBe(t.staff?.offense_coord?.name);
    const promotion = get().wire.cards.find((c) => c.subject === interim.coach.personId);
    expect(promotion?.person).toBe(interim.coach.name);
    expect(promotion?.headline).toBe(interim.coach.name + ' · 감독 대행');
    expect(interim.chemistry).toBe((t.chemistry ?? 75) - 10);
    expect(interim.deadCap).toBe(t.deadCap);
    expect(interim.payroll).toBe(t.payroll);
    expect(computeTeamStaffSynergy(interim).totalStaffPayroll).toBe(
      computeTeamStaffSynergy(t).assistantPayroll + amount.annual
    );
    expect(get().jobs!.debts).toHaveLength(1);
    expect(await get().careerMove({ type: 'dismiss', id })).toBe(false);
    expect(get().jobs!.debts).toHaveLength(1);
    expect(t).toEqual(original);
    const jobs = structuredClone(get().jobs!),
      teams = structuredClone(get().teams);
    stepStaff(jobs, teams, '2026-10-07');
    expect(jobs.posts.BOS.coach).toBeNull();
    stepStaff(jobs, teams, '2026-10-08');
    expect(jobs.posts.BOS.coach).toBeTruthy();
    expect(jobs.posts.BOS.coach).not.toBe(id);
    expect(jobs.people[id].reputation).toBeLessThan(s.jobs!.people[id].reputation);
    expect(jobs.debts).toHaveLength(1);
    expect(teams.find((t) => t.id === 'BOS')!.staffGuarantee).toBe(amount.annual);
    unique(jobs);
  });
  it('후보와 비용을 재검사해 계약 중복과 예산 초과를 막고 영입 이력을 남긴다', async () => {
    await boot();
    const id = bos().coach.personId!;
    await get().careerMove({ type: 'dismiss', id });
    const s = get();
    const who = available(s.jobs!, 'coach')
      .filter((p) => p.id !== id)
      .sort((a, b) => a.salary - b.salary)[0];
    const action = { type: 'offerCoach' as const, id: who.id, salary: who.salary, years: 3 };
    const offer = jobAction(s, action);
    expect(offer.error).toBeUndefined();
    const state = { ...s, ...offer.patch };
    const deal = state.jobs!.coachOffer!;
    expect(deal.person).toBe(who.id);
    const confirm = { type: 'appoint' as const, id: deal.id };
    const low = { ...state, frontOffice: { ...s.frontOffice!, staffBudget: 1 } };
    expect(jobAction(low, confirm).error).toContain('예산');
    expect(jobAction({ ...state, currentDate: '2026-11-01' }, confirm).error).toBeTruthy();
    const hired = jobAction(state, confirm);
    expect(hired.error).toBeUndefined();
    const next = { ...state, ...hired.patch };
    expect(next.teams.find((v) => v.id === 'BOS')!.coach.personId).toBe(who.id);
    expect(jobAction(next, confirm).error).toBeTruthy();
    expect(next.jobs!.people[who.id].terms.at(-1)?.club).toBe('BOS');
    expect(next.jobs!.debts).toHaveLength(1);
    unique(next.jobs!);
  });
  it('새 감독에게 전임자와 대행의 월간 패배를 넘기지 않는다', async () => {
    const s = await boot();
    const next = structuredClone(s.jobs!),
      clubs = structuredClone(s.teams);
    const t = clubs.find((v) => v.id === 'LAL')!;
    next.through = '2026-11-21';
    t.losses = 13;
    t.coach.hotSeat = 100;
    stepStaff(next, clubs, '2026-11-29');
    const id = t.coach.personId;
    expect(t.coach.hotSeat).toBe(14);
    t.wins = 1;
    stepStaff(next, clubs, '2026-12-01');
    expect(t.coach.personId).toBe(id);
    expect(t.coach.hotSeat).toBe(14);
  });
  it('5연승은 위기를 한 차례 낮추며 다음 경기 없이 지난 성적을 다시 벌주지 않는다', async () => {
    const s = await boot();
    const next = structuredClone(s.jobs!),
      clubs = structuredClone(s.teams);
    const t = clubs.find((v) => v.id === 'LAL')!;
    next.through = '2026-11-03';
    t.coach.hotSeat = 49;
    t.streak = t.wins = 5;
    stepStaff(next, clubs, '2026-11-04');
    expect(t.coach.hotSeat).toBe(34);
    t.losses = 10;
    t.streak = -5;
    stepStaff(next, clubs, '2026-11-05');
    expect(t.coach.hotSeat).toBe(44);
    stepStaff(next, clubs, '2026-11-30');
    expect(t.coach.hotSeat).toBe(44);
    stepStaff(next, clubs, '2026-12-01');
    expect(t.coach.hotSeat).toBe(59);
  });
  it('위기 지수 100에서 자동 경질되고 다른 팀도 대행 기간을 거친다', async () => {
    const s = await boot();
    const next = structuredClone(s.jobs!),
      clubs = structuredClone(s.teams);
    const t = clubs.find((v) => v.id === 'LAL')!,
      old = t.coach.personId!;
    t.coach.hotSeat = 100;
    stepStaff(next, clubs, '2026-10-02');
    expect(t.coach.interimUntil).toBe('2026-10-09');
    stepStaff(next, clubs, '2026-11-01');
    expect(t.coach.personId).not.toBe(old);
    expect(next.posts.LAL.coach).toBe(t.coach.personId);
    expect(next.events.some((e) => e.person === old && e.kind === '해임')).toBe(true);
    unique(next);
  });
});
describe('단장 개인 커리어와 권한', () => {
  it('기본 모드는 계속 같은 프랜차이즈이며 고용주 변경을 허용하지 않는다', async () => {
    const s = await boot();
    expect(s.jobs?.mode).toBe('club');
    expect(await s.careerMove({ type: 'resign' })).toBe(false);
    expect(s.userTeamId).toBe(get().userTeamId);
    expect(contractYear('2027-07-01')).toBe(2026);
    expect(contractYear('2027-10-01')).toBe(2027);
  });
  it('이직해도 본인이 의뢰한 취재 건수는 남고 전 소속의 대리인 제보와 비공개 회신은 닫힌다', async () => {
    const first = await boot(true);
    const lead = first.wire.cards.find((c) => c.scope === 'BOS' && c.kind === 'agent')!;
    await first.actOnNews({ type: 'ask', id: lead.id, route: 'cross' });
    const query = get().wire.pending[0];
    await get().advanceDays(4);
    const totals = get().wire.contacts[query.contact];
    expect(totals.checks).toBe(1);
    expect(get().wire.cards.some((c) => c.parent === lead.id && c.scope === 'BOS')).toBe(true);
    await get().careerMove({ type: 'resign' });
    const next = openings(get()).find((v) => v.team !== 'BOS' && v.score >= 0)!;
    await get().careerMove({ type: 'apply', team: next.team });
    const offer = get().jobs!.offers.find((d) => d.team === next.team)!;
    expect(await get().careerMove({ type: 'accept', id: offer.id })).toBe(true);
    expect(get().wire.contacts[query.contact]).toEqual(totals);
    expect(get().wire.cards.some((c) => c.parent === lead.id || c.id === lead.id)).toBe(false);
    expect(get().wire.pending).toHaveLength(0);
  });

  it('사임 후 이전 구단의 명단·스카우트·트레이드·비공개 제보 권한을 회수하고 휴식과 재취업이 가능하다', async () => {
    const first = await boot(true);
    const id = first.upcomingDraftClass[0].id;
    await first.assignScout(first.scouting!.staff[0].id, id);
    await get().watchProspect(id);
    const past = first.wire.cards.find((c) => c.scope === 'BOS')!;
    expect(activeGM(get().jobs!)?.name).toBe(profile.name);
    expect(await get().careerMove({ type: 'resign' })).toBe(true);
    const jobless = get();
    expect(activeGM(jobless.jobs!)?.club).toBeNull();
    const player = bos().players[0].id;
    const saved = JSON.stringify(bos());
    await jobless.waivePlayer(player);
    await jobless.assignScout(jobless.scouting!.staff[0].id, id);
    await jobless.toggleUserTradeBlock(player);
    await jobless.actOnNews({ type: 'open', id: past.id });
    expect(JSON.stringify(bos())).toBe(saved);
    expect(get().scouting!.world!.watch).toEqual([]);
    expect(get().scouting!.staff.every((v) => !v.assignedProspectId)).toBe(true);
    expect(get().userTradeBlockIds).toEqual([]);
    expect(get().selectedNews).toBeNull();
    expect(get().wire.cards.some((c) => c.scope === 'BOS')).toBe(false);
    await get().careerNext(7);
    expect(get().currentDate).toBe('2026-10-08');
    const options = openings(get());
    expect(options.some((v) => v.team !== 'BOS')).toBe(true);
    const best = options.find((v) => v.team !== 'BOS')!;
    await get().careerMove({ type: 'apply', team: best.team });
    const offer = get().jobs!.offers.find((d) => d.team === best.team)!;
    expect(offer).toBeDefined();
    expect(await get().careerMove({ type: 'accept', id: offer.id })).toBe(true);
    const hired = get();
    expect(hired.userTeamId).toBe(best.team);
    expect(activeGM(hired.jobs!)?.terms.map((v) => v.club)).toEqual(['BOS', best.team]);
    expect(hired.wire.cards.some((c) => c.scope === 'BOS')).toBe(false);
    expect(
      hired.inbox.some(
        (v) => v.id === first.inbox[0]?.id && v.body === first.inbox[0]?.body && v.body.includes('Boston')
      )
    ).toBe(false);
    expect(await hired.careerMove({ type: 'accept', id: offer.id })).toBe(false);
    unique(get().jobs!);
  });
});

describe('장기 커리어와 재회', () => {
  it('고용주 신뢰 붕괴 때 경질되고 휴식, 복귀, 지원과 연장이 가능하다', async () => {
    const state = await boot(true);
    const fo = { ...state.frontOffice!, gmTrust: 9 };
    const { updateEmployment } = await import('../employment');
    const patch = updateEmployment(state, { ...state, frontOffice: fo });
    expect(activeGM(patch.jobs!).club).toBeNull();
    expect(activeGM(patch.jobs!).terms.at(-1)?.reason).toContain('해임');
    expect(activeGM(patch.jobs!).reputation).toBeLessThan(activeGM(state.jobs!).reputation);
    expect(patch.teams?.find((t) => t.id === 'BOS')?.gm.personId).toBeUndefined();
    expect(bos().gm.personId).toBe(state.jobs!.user);
    const free = { ...state, ...patch };
    const rest = jobAction(free, { type: 'break' });
    expect(openings({ ...free, ...rest.patch })).toEqual([]);
    const resumed = jobAction({ ...free, ...rest.patch }, { type: 'resume' });
    expect(openings({ ...free, ...resumed.patch }).length).toBeGreaterThan(0);
    const jobs = structuredClone(state.jobs!);
    activeGM(jobs).years = 1;
    const extended = jobAction({ ...state, jobs }, { type: 'renew' });
    expect(activeGM(extended.patch!.jobs!).years).toBe(3);
    expect(jobAction({ ...state, ...extended.patch }, { type: 'renew' }).error).toBeTruthy();
  });
  it('해임 기억은 2주 간격 면담으로 점차 회복되며 재영입 요구액에 반영된다', async () => {
    const { memoryStrength } = await import('../personnel');
    const s = await boot(true);
    const id = bos().coach.personId!;
    expect(await s.careerMove({ type: 'talk', id })).toBe(true);
    expect(await s.careerMove({ type: 'dismiss', id })).toBe(true);
    const flag = memoryStrength(get().jobs!, id, get().currentDate);
    expect(flag).toBeLessThan(0);
    expect(await s.careerMove({ type: 'talk', id })).toBe(false);
    const after = get(),
      who = after.jobs!.people[id];
    const req = { type: 'offerCoach' as const, id, salary: who.salary, years: 3 };
    expect(jobAction(after, req).error).toContain('30일');
    const later = { ...after, currentDate: '2026-11-03' };
    const offer = jobAction(later, req);
    expect(offer.patch!.jobs!.coachOffer!.salary).toBeGreaterThan(who.salary);
    const met = jobAction(later, { type: 'talk', id });
    expect(met.patch!.jobs!.messages[0].line).toContain('해임');
    expect(memoryStrength(met.patch!.jobs!, id, later.currentDate)).toBeGreaterThan(flag);
    const returned = jobAction(
      { ...later, ...offer.patch },
      { type: 'appoint', id: offer.patch!.jobs!.coachOffer!.id }
    );
    expect(returned.patch!.jobs!.people[id].terms.length).toBe(2);
    expect(returned.patch!.jobs!.events[0].kind).toBe('복귀');
    unique(returned.patch!.jobs!);
  });
  it('사임과 은퇴 뒤에도 플레이오프, 지명, 서머리그와 FA를 거쳐 새 시즌에 도달한다', async () => {
    const first = await boot(true);
    expect(await first.careerMove({ type: 'retire' })).toBe(true);
    expect(activeGM(get().jobs!).retired).toBe(true);
    const snapshots = [];
    for (let i = 0; i < 16 && get().currentDate < '2027-10-01'; i++) {
      await get().careerNext(260);
      const s = get();
      snapshots.push([s.currentDate, s.playoffs?.stage, s.offseason?.stage, s.offseason?.summer?.phase]);
      expect(s.wire.cards.every((c) => !c.scope)).toBe(true);
      expect(s.inbox).toHaveLength(0);
      unique(s.jobs!);
    }
    const now = get();
    expect(now.currentDate, JSON.stringify(snapshots)).toBe('2027-10-01');
    expect(now.seasonHistory).toHaveLength(1);
    expect(now.seasonHistory[0].userTeamId).toBe('');
    expect(now.seasonHistory[0].userConfRank).toBe(0);
    const growth = now.seasonHistory[0].growth!;
    expect(growth.length).toBeGreaterThan(0);
    expect(growth.every((p) => p.age <= 25 && p.after - p.before >= 2 && p.gm !== now.jobs!.user)).toBe(true);
    const credited = Object.values(now.jobs!.people)
      .flatMap((p) => p.terms)
      .reduce((n, t) => n + t.developed, 0);
    expect(credited).toBe(growth.filter((p) => !!p.gm).length);
    expect(now.jobs!.posts.BOS.gm).not.toBe(now.jobs!.user);
    expect(activeGM(now.jobs!).terms).toHaveLength(1);
    expect(!!now.frontOffice).toBe(false);
    expect(openings(now)).toEqual([]);
    expect(await now.careerMove({ type: 'resume' })).toBe(false);
    expect(now.wire.cards.filter((c) => c.headline.includes('캠프') && c.date === '2027-07-01')).toEqual([]);
  }, 60000);
});
describe('인사 변동이 구단 운영에 남기는 기록', () => {
  it('보장분은 매년 운영비로 정산하며 만료 후 직원 예산에서도 해제한다', async () => {
    const s = await boot();
    const { operatingStatement } = await import('../fiscal');
    const id = bos().coach.personId!,
      pay = coachCost(bos()),
      years = bos().coach.yearsLeft!;
    const before = operatingStatement(bos(), 2026, s.cba).costs;
    await s.careerMove({ type: 'dismiss', id });
    const after = operatingStatement(bos(), 2026, s.cba).costs;
    expect(after.staff).toBe(before.staff - pay.annual);
    expect(after.payroll).toBe(before.payroll);
    const j = structuredClone(get().jobs!),
      clubs = structuredClone(get().teams);
    stepStaff(j, clubs, 2026 + years + '-10-01');
    expect(j.debts.some((d) => d.person === id && d.end >= j.year)).toBe(false);
    expect(clubs.find((v) => v.id === 'BOS')?.staffGuarantee).toBe(
      j.debts.filter((d) => d.club === 'BOS' && d.end >= j.year).reduce((n, d) => n + d.annual, 0)
    );
    unique(j);
  });
  it('소속을 옮긴 두 단장도 개인 인연이 남고 구단 간 거래 기록은 분리된다', async () => {
    const { valuationFactor, relation } = await import('../gmRelations');
    const s = await boot(true),
      club = s.teams.find((t) => t.id === 'LAL')!;
    const initial = valuationFactor(club, [bos()], [], 0, 0);
    expect(await s.careerMove({ type: 'talk', id: club.gm.personId! })).toBe(true);
    expect(valuationFactor(club, [bos()], [], 0, 0)).toBeGreaterThan(initial);
    expect(relation(club, bos()).history).toHaveLength(0);
    const slot = openings(get()).find((v) => v.team !== 'LAL' && v.score >= 0)!;
    expect(await s.careerMove({ type: 'apply', team: slot.team })).toBe(true);
    const offer = get().jobs!.offers[0];
    await s.careerMove({ type: 'accept', id: offer.id });
    const target = get().teams.find((t) => t.id === slot.team)!;
    expect(valuationFactor(club, [target], [], 0, 0)).toBeGreaterThan(initial);
    expect(valuationFactor(club, [bos()], [], 0, 0)).toBe(initial);
    expect(relation(club, target).history).toHaveLength(0);
  });
  it('해임 직후 감독에게 다른 구단이 먼저 서명하면 기존 협상은 무효가 된다', async () => {
    await boot();
    const t = bos();
    await get().careerMove({ type: 'dismiss', id: t.coach.personId! });
    const j = get().jobs!,
      who = available(j, 'coach').sort((a, b) => a.salary - b.salary)[0];
    expect(await get().careerMove({ type: 'offerCoach', id: who.id, salary: who.salary, years: 3 })).toBe(
      true
    );
    const s = get(),
      jobs = structuredClone(s.jobs!),
      teams = structuredClone(s.teams),
      offer = jobs.coachOffer!.id;
    const { release, appoint } = await import('../personnel');
    const team = teams.find((t) => t.id === 'LAL')!;
    release(jobs, team, 'coach', s.currentDate, '해임', '구단주 결정');
    appoint(jobs, jobs.people[who.id], team, s.currentDate, who.salary, 3, '타 구단 영입');
    expect(jobs.coachOffer).toBeUndefined();
    expect(jobAction({ ...s, jobs, teams }, { type: 'appoint', id: offer }).error).toBeTruthy();
    unique(jobs);
  });
});
describe('인사와 공식 사건의 연결', () => {
  it('다른 단장이 부임하면 서명 전 제안과 상대 측 조율 문서가 소멸한다', async () => {
    const s = await boot(true);
    const { updateEmployment } = await import('../employment');
    const { release } = await import('../personnel');
    const jobs = structuredClone(s.jobs!),
      teams = structuredClone(s.teams);
    const team = teams.find((t) => t.id === 'LAL')!;
    const proposal = { teamIds: ['BOS', 'LAL'], playerTransfers: [], pickTransfers: [] };
    const user = teams.find((t) => t.id === 'BOS')!;
    user.tradeTalks = {
      LAL: { offer: proposal, round: 2, status: 'agreed', expires: '2026-10-04', replies: {} },
    };
    const offer = {
      date: s.currentDate,
      id: 'x',
      inboxMessageId: 'x',
      proposingTeamId: 'LAL',
      proposingTeamAbbr: 'LAL',
      proposingGmName: team.gm.name,
      expiresDate: '2026-10-04',
      reason: '제안',
      proposal,
      status: 'pending' as const,
    };
    release(jobs, team, 'gm', s.currentDate, '해임', '구단주 지시');
    const inbox = [{ ...s.inbox[0], id: 'x', tradeOffer: offer, requiresAction: true }];
    const result = updateEmployment(s, { ...s, jobs, teams, inbox, counterOfferDraft: offer });
    expect(result.teams!.find((t) => t.id === 'BOS')!.tradeTalks?.LAL).toBeUndefined();
    expect(result.inbox?.find((v) => v.id === 'x')?.tradeOffer?.status).toBe('expired');
    expect(result.counterOfferDraft).toBeNull();
  });
  it('스타의 트레이드 요청은 한 번만 감독 위기를 더하고 후속 사건을 기록한다', async () => {
    const s = await boot(),
      { updateEmployment } = await import('../employment');
    const teams = structuredClone(s.teams);
    const t = teams.find((t) => t.id === 'BOS')!;
    const star = t.players.find((p) => p.ovr >= 88)!;
    t.coach.hotSeat = 30;
    star.roleSatisfaction = 'trade_request';
    const next = { ...s, teams };
    const first = { ...next, ...updateEmployment(s, next) };
    expect(first.teams.find((t) => t.id === 'BOS')?.coach.hotSeat).toBe(55);
    const follow = {
      ...first,
      ...updateEmployment(first, { ...first, teams: structuredClone(first.teams) }),
    };
    expect(follow.teams.find((t) => t.id === 'BOS')?.coach.hotSeat).toBe(55);
  });
});
