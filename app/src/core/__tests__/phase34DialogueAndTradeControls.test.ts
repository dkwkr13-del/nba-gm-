import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  LeagueDataFile,
  MultiTeamTradeProposal,
  NarrativeEvent,
  PlayerMeetingTopic,
  PressConferenceTopic,
} from '../../types/game';
import {
  buildDialogueTranscript,
  createNegotiationDialogueSession,
  processDialogueUserTurn,
  updateDialogueLiveTerms,
  type DialogueWorldContext,
} from '../ai/dialogueEngine';
import { createInitialDeadlineMarketState } from '../ai/deadlineMarketEngine';
import { createInitialFrontOfficeState } from '../cba/frontOfficeEngine';
import { DEFAULT_LEAGUE_SETTINGS } from '../analytics/settingsEngine';
import { getTradablePicks } from '../cba/tradeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function makeWorld(teamId = 'LAL', currentDate = '2026-11-18'): DialogueWorldContext {
  const teams = structuredClone(leagueData.teams);
  const userTeam = teams.find((t) => t.id === teamId) ?? teams[0];
  const freeAgents = structuredClone(leagueData.freeAgents);
  const deadlineMarket = createInitialDeadlineMarketState(teams, userTeam.id, '2026-27', currentDate, 2026);
  const frontOffice = createInitialFrontOfficeState(userTeam, teams, leagueData.cba, currentDate);
  return {
    teams,
    userTeamId: userTeam.id,
    freeAgents,
    freeAgency: null,
    offseason: null,
    deadlineMarket,
    frontOffice,
    business: null,
    cba: structuredClone(leagueData.cba),
    currentDate,
    seasonStartYear: 2026,
    leagueSettings: { ...DEFAULT_LEAGUE_SETTINGS },
  };
}

function assertZeroFourthWall(text: string) {
  expect(text).not.toMatch(/버튼을\s*눌러/);
  expect(text).not.toMatch(/합의\s*확률\s*\d+%/);
  expect(text).not.toMatch(/\[역제안/);
  expect(text).not.toMatch(/BOSTON CELTICS|LOS ANGELES LAKERS/);
}

describe('Phase 34-A — 6개 라커룸·구단주·언론·스태프·소식함 자연어 대화형 도메인', () => {
  it('1) 라커룸 1:1 선수 면담(player_meeting): 모호 발언 재질문(인내심 유지) → 지지 발언으로 합의 & 대화록 생성', () => {
    const world = makeWorld('LAL');
    const userTeam = world.teams.find((t) => t.id === 'LAL')!;
    const pl = userTeam.players[1];
    const topic: PlayerMeetingTopic = {
      id: 'pm-test-1',
      playerId: pl.id,
      playerName: pl.name,
      playerPos: pl.pos,
      playerOvr: pl.ovr,
      playerAge: pl.age,
      topicType: 'role',
      title: '출전 시간 및 공격 역할 면담',
      playerQuote: '단장님, 최근 경기에서 제 볼 핸들링 비중이 줄어든 것 같아 걱정입니다.',
      currentMorale: pl.morale ?? 76,
      choices: [
        {
          id: 'c-sup',
          label: '자네는 우리 핵심이야. 다음 경기부터 볼 비중을 확실히 챙겨줄게.',
          effectHint: '선수 사기 +8 · 케미 +3',
          tone: 'supportive',
          moraleDelta: 8,
          chemistryDelta: 3,
          logText: '지지 면담 완료',
        },
        {
          id: 'c-firm',
          label: '감독님 전술 원칙이 우선이야. 실력으로 코트에서 증명해.',
          effectHint: '문화 +3 · 선수 사기 -5',
          tone: 'firm',
          moraleDelta: -5,
          logText: '원칙 고수 면담 완료',
        },
      ],
    };

    const created = createNegotiationDialogueSession({ domain: 'player_meeting', topic }, world);
    expect(created.session).not.toBeNull();
    let sess = created.session!;
    assertZeroFourthWall(sess.messages[0].text);

    // Ambiguous input keeps patience intact
    const amb = processDialogueUserTurn({ session: sess, text: '음 글쎄요...', world });
    expect(amb.outcomeHint).toBe('clarify_ambiguous');
    expect(amb.session.patience).toBe(sess.patience);
    assertZeroFourthWall(amb.localReply);

    // Supportive Korean reply selects supportive choice and reaches agreement
    const r1 = processDialogueUserTurn({
      session: amb.session,
      text: '자네를 전폭적으로 신뢰해. 다음 경기부터 확실한 역할과 출전 기회를 보장할게!',
      world,
    });
    expect(r1.session.status).toBe('agreed');
    expect(r1.session.liveTerms.selectedChoice?.id).toBe('c-sup');
    assertZeroFourthWall(r1.localReply);

    const tr = buildDialogueTranscript(r1.session, world.currentDate);
    expect(tr.domain).toBe('player_meeting');
    expect(tr.outcome).toBe('agreed');
    expect(tr.messages.length).toBeGreaterThanOrEqual(4);
  });

  it('2) FA 역할 약속 면담(role_promise_meeting): 주전 승격 / 식스맨 재협상 의도를 자연어에서 정확히 추출한다', () => {
    const world = makeWorld('LAL');
    const userTeam = world.teams.find((t) => t.id === 'LAL')!;
    const pl = userTeam.players[5];
    pl.rolePromise = { role: 'starter', promisedSeason: 2026, promisedDate: '2026-07-05' };
    pl.roleSatisfaction = 'unhappy';

    const created = createNegotiationDialogueSession(
      { domain: 'role_promise_meeting', playerId: pl.id },
      world
    );
    expect(created.session).not.toBeNull();
    assertZeroFourthWall(created.session!.messages[0].text);

    // Promote starter resolves cleanly
    const res = processDialogueUserTurn({
      session: created.session!,
      text: '약속 지킬게, 다음 경기부터 주전 선발 라인업으로 바로 복귀시켜 주겠다!',
      world,
    });
    expect(res.session.liveTerms.rolePromiseResolution).toBe('promote_starter');
    expect(res.session.status).toBe('agreed');
    assertZeroFourthWall(res.localReply);
  });

  it('3) 공식 기자회견(press_conference): 기자 질문 오프닝 → 단장 한국어 발언으로 어조 매칭 완료', () => {
    const world = makeWorld('LAL');
    const question: PressConferenceTopic = {
      id: 'pc-test-1',
      date: world.currentDate,
      category: '트레이드 루머',
      reporter: '샘 아믹',
      outlet: 'The Athletic',
      contextTag: '데드라인 보강 여부',
      question: '단장님, 데드라인 전에 주축 선수를 포함한 대형 트레이드를 검토 중이라는 보도가 나오고 있습니다.',
      choices: [
        {
          id: 'pc-1',
          label: '현재 선수단을 전폭 신뢰합니다. 우승을 향해 함께 갑니다.',
          effectHint: '선수 사기 +4 · 언론 +3',
          tone: 'supportive',
          moraleDelta: 4,
          mediaDelta: 3,
          logText: '선수단 지지 발언',
        },
        {
          id: 'pc-2',
          label: '우승에 도움이 된다면 어떤 카드도 열어두고 냉정하게 검토하겠습니다.',
          effectHint: '언론 +5 · 구단주 +2',
          tone: 'balanced',
          mediaDelta: 5,
          trustDelta: 2,
          logText: '전략적 개방 발언',
        },
      ],
    };

    const created = createNegotiationDialogueSession({ domain: 'press_conference', question }, world);
    expect(created.session).not.toBeNull();
    assertZeroFourthWall(created.session!.messages[0].text);

    const r1 = processDialogueUserTurn({
      session: created.session!,
      text: '우리 선수단을 전폭적으로 믿고 지지합니다. 흔들림 없이 우승에 도전하겠습니다!',
      world,
    });
    expect(r1.session.status).toBe('agreed');
    expect(r1.session.liveTerms.selectedChoice?.id).toBe('pc-1');
    assertZeroFourthWall(r1.localReply);
  });

  it('4) 구단주 사치세 예산 면담(owner_budget): 다중 라운드 우승·재정 설득으로 승인 달성 & 무례 시 즉시 결렬', () => {
    const world = makeWorld('LAL');
    const userTeam = world.teams.find((t) => t.id === 'LAL')!;
    const targetPayroll = Math.max(userTeam.payroll + 15_000_000, world.cba.secondApron + 4_000_000);

    const created = createNegotiationDialogueSession(
      {
        domain: 'owner_budget',
        projectedPayroll: targetPayroll,
        context: 'trade',
        dealLabel: '블록버스터 우승 보강 트레이드',
      },
      world
    );
    expect(created.session).not.toBeNull();
    const openSession = created.session!;
    assertZeroFourthWall(openSession.messages[0].text);

    // Persuade across 1~2 turns with championship vision + fiscal discipline
    let cur = openSession;
    const turn1 = processDialogueUserTurn({
      session: cur,
      text: '구단주님, 지금이 우승 창입니다! 파이널 진출과 플레이오프 홈 흥행 수익으로 몇 배 이상 보답하겠습니다.',
      world,
    });
    assertZeroFourthWall(turn1.localReply);
    cur = turn1.session;

    if (cur.status === 'active') {
      const turn2 = processDialogueUserTurn({
        session: cur,
        text: '합리적인 샐러리캡 관리 계획으로 내년 리피터 사치세는 철저히 방어하겠습니다. 저를 믿고 승인 부탁드립니다!',
        world,
      });
      assertZeroFourthWall(turn2.localReply);
      cur = turn2.session;
    }
    expect(cur.agreementScore).toBeGreaterThan(openSession.agreementScore);
    expect(cur.status).toBe('agreed');

    // Rude tone immediately breaks off owner meeting with cooldown
    const rudeRes = processDialogueUserTurn({
      session: openSession,
      text: '구단주님 양심 없으시네요 헛소리하지 마세요',
      world,
    });
    expect(rudeRes.session.status).toBe('walked_away');
    expect(rudeRes.shouldRecordCooldown).toBe(true);
  });

  it('5) 감독·코칭스태프 영입 면접(staff_interview): 예산 합법 후보에게 비전·신뢰 어필로 합류 합의', () => {
    const world = makeWorld('LAL');
    const affordableCoach =
      world.frontOffice!.coachMarket.find((c) => c.salary <= 5_500_000) ??
      world.frontOffice!.staffMarket[0];
    expect(affordableCoach).toBeDefined();

    const created = createNegotiationDialogueSession(
      { domain: 'staff_interview', candidate: affordableCoach },
      world
    );
    expect(created.session).not.toBeNull();
    assertZeroFourthWall(created.session!.messages[0].text);

    const turn1 = processDialogueUserTurn({
      session: created.session!,
      text: '우승 비전과 전술적 자율성을 전폭적으로 지원하겠습니다. 우리 코어 선수단과 함께 정상에 도전합시다!',
      world,
    });
    assertZeroFourthWall(turn1.localReply);
    let cur = turn1.session;
    if (cur.status === 'active') {
      const turn2 = processDialogueUserTurn({
        session: cur,
        text: '제시된 연봉과 계약 기간 그대로 합의하시죠. 진심으로 신뢰합니다!',
        world,
      });
      cur = turn2.session;
    }
    expect(cur.status).toBe('agreed');
  });

  it('6) 소식함·내러티브 이벤트 협의(inbox_event): 자연어 지침으로 공식 대응안 선택 완료', () => {
    const world = makeWorld('LAL');
    const event: NarrativeEvent = {
      id: 'evt-test-1',
      category: '라커룸 이슈',
      title: '훈련 강도 조절 요청',
      description: '베테랑 선수들이 백투백 원정 전 훈련 강도를 낮춰달라고 건의했습니다.',
      choices: [
        {
          id: 'ev-1',
          label: '선수단 의견을 존중해 회복 훈련으로 전환한다.',
          effectHint: '사기 +5 · 피로도 완화',
          tone: 'supportive',
          moraleDelta: 5,
          logText: '회복 훈련 전환',
        },
        {
          id: 'ev-2',
          label: '정규 훈련 원칙을 고수하며 팀 기강을 잡는다.',
          effectHint: '팀 문화 +4 · 사기 -3',
          tone: 'firm',
          moraleDelta: -3,
          logText: '정규 훈련 고수',
        },
      ],
    };

    const created = createNegotiationDialogueSession(
      { domain: 'inbox_event', source: 'inbox', messageId: 'msg-1', event },
      world
    );
    expect(created.session).not.toBeNull();
    assertZeroFourthWall(created.session!.messages[0].text);

    const res = processDialogueUserTurn({
      session: created.session!,
      text: '팀 원칙과 기강이 우선입니다. 단호하게 정규 훈련 기준을 지키도록 지시해 주세요.',
      world,
    });
    expect(res.session.status).toBe('agreed');
    expect(res.session.liveTerms.selectedChoice?.id).toBe('ev-2');
    assertZeroFourthWall(res.localReply);
  });
});

describe('Phase 34-B — 오프라인 페르소나 3배 변주 풀 & 선수 성격 반영', () => {
  it('서로 다른 선수(20세 루키 vs 35세 베테랑)·날짜에 따라 자연어 대사 변주와 성격 뉘앙스가 반영된다', () => {
    const world1 = makeWorld('LAL', '2026-07-02');
    const world2 = makeWorld('LAL', '2026-07-09');
    const youngFa = world1.freeAgents.find((f) => f.age <= 22) ?? { ...world1.freeAgents[0], age: 20 };
    const vetFa = world1.freeAgents.find((f) => f.age >= 33) ?? { ...world1.freeAgents[1], age: 35 };

    if (!world1.freeAgents.some((f) => f.id === youngFa.id)) world1.freeAgents.push(youngFa);
    if (!world1.freeAgents.some((f) => f.id === vetFa.id)) world1.freeAgents.push(vetFa);

    const sYoung = createNegotiationDialogueSession(
      {
        domain: 'fa_negotiation',
        faId: youngFa.id,
        years: 2,
        firstYearSalary: world1.cba.vetMinCapHit,
        option: 'none',
        hasNtc: false,
        rolePromise: 'rotation',
        exceptionUsed: 'vet_min',
      },
      world1
    ).session!;

    const sVet = createNegotiationDialogueSession(
      {
        domain: 'fa_negotiation',
        faId: vetFa.id,
        years: 2,
        firstYearSalary: world1.cba.vetMinCapHit,
        option: 'none',
        hasNtc: false,
        rolePromise: 'mentor',
        exceptionUsed: 'vet_min',
      },
      world2
    ).session!;

    expect(sYoung.messages[0].text).not.toBe(sVet.messages[0].text);
    assertZeroFourthWall(sYoung.messages[0].text);
    assertZeroFourthWall(sVet.messages[0].text);
  });
});

describe('Phase 34-C — 트레이드 협상실 좌측 카드 인터랙티브 픽 보호·스왑·현금·2R 토글', () => {
  it('좌측 카드에서 1R 보호 변경(로터리→비보호), 스왑 ON, 현금 $4M, 2R 스위트너 추가 시 실시간 재평가된다', () => {
    const world = makeWorld('LAL');
    const userTeam = world.teams.find((t) => t.id === 'LAL')!;
    const partner = world.teams.find((t) => t.id === 'BOS')!;

    // Keep user under 2nd apron so Cash Considerations is legal for test
    userTeam.payroll = Math.min(userTeam.payroll, world.cba.firstApron - 5_000_000);

    const userPlayer = userTeam.players.find((p) => !p.isTwoWay && p.salary >= 8_000_000 && p.salary <= 20_000_000)!;
    const partnerPlayer = partner.players.find(
      (p) => !p.isTwoWay && Math.abs(p.salary - userPlayer.salary) <= 4_000_000
    )!;
    const tradable = getTradablePicks(userTeam, 2026);
    const user1R = tradable.find((p) => p.round === '1R')!;
    const user2R = tradable.find((p) => p.round === '2R')!;

    const baseProposal: MultiTeamTradeProposal = {
      teamIds: [userTeam.id, partner.id],
      playerTransfers: [
        { playerId: userPlayer.id, fromTeamId: userTeam.id, toTeamId: partner.id },
        { playerId: partnerPlayer.id, fromTeamId: partner.id, toTeamId: userTeam.id },
      ],
      pickTransfers: [
        {
          fromTeamId: userTeam.id,
          toTeamId: partner.id,
          year: user1R.year,
          round: '1R',
          desc: user1R.desc,
          protection: 'lottery',
          isSwap: false,
        },
      ],
      cashTransfers: [],
    };

    const created = createNegotiationDialogueSession(
      { domain: 'trade_negotiation', proposal: baseProposal },
      world
    );
    expect(created.session).not.toBeNull();
    const s0 = created.session!;
    const scoreProtected = s0.agreementScore;

    // Mutate via left card: change 1R lottery -> unprotected, add $4M cash, add 2R sweetener
    const mutated = structuredClone(s0.liveTerms.tradeProposal!);
    mutated.pickTransfers[0].protection = 'unprotected';
    mutated.pickTransfers[0].isSwap = false;
    mutated.cashTransfers = [{ fromTeamId: userTeam.id, toTeamId: partner.id, amount: 4_000_000 }];
    mutated.pickTransfers.push({
      fromTeamId: userTeam.id,
      toTeamId: partner.id,
      year: user2R.year,
      round: '2R',
      desc: user2R.desc,
    });

    const s1 = updateDialogueLiveTerms(s0, { tradeProposal: mutated }, world);
    expect(s1.liveTerms.tradeProposal?.pickTransfers[0].protection).toBe('unprotected');
    expect(s1.liveTerms.tradeProposal?.cashTransfers?.[0].amount).toBe(4_000_000);
    expect(s1.liveTerms.tradeProposal?.pickTransfers.some((p) => p.round === '2R')).toBe(true);
    expect(s1.agreementScore).toBeGreaterThanOrEqual(scoreProtected);
    expect(s1.liveTerms.summaryHeadline).toContain('2R');
  });
});
