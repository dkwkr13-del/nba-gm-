import type { CBAConfig, InboxMessage, NarrativeEvent, Team, TeamTactics } from '../types/game';
import {retires} from './wellness';
import { formatMillions } from '../utils/format';

export function getRecommendedTacticsForCoach(archetype: string): TeamTactics {
  switch (archetype) {
    case 'Offensive Guru':
      return { offense: 'pace_space', defense: 'man', pace: 'fast' };
    case 'Defensive Mastermind':
      return { offense: 'balanced', defense: 'switch_all', pace: 'slow' };
    case 'Analytics Disciple':
      return { offense: 'pace_space', defense: 'drop', pace: 'normal' };
    case 'System Coach':
      return { offense: 'motion', defense: 'switch_all', pace: 'normal' };
    case 'Veteran Mentor':
      return { offense: 'paint_attack', defense: 'drop', pace: 'slow' };
    default:
      return { offense: 'motion', defense: 'man', pace: 'normal' };
  }
}

function tacticsSummaryText(t: TeamTactics): string {
  const offMap: Record<TeamTactics['offense'], string> = {
    balanced: '밸런스 오펜스',
    pace_space: '페이스 & 스페이스',
    motion: '모션 오펜스',
    paint_attack: '페인트 어택',
  };
  const defMap: Record<TeamTactics['defense'], string> = {
    man: '기본 맨투맨',
    switch_all: '스위치 올',
    drop: '드롭 커버리지',
    press: '풀코트 프레스',
  };
  const paceMap: Record<TeamTactics['pace'], string> = {
    slow: '느림(Slow)',
    normal: '보통(Normal)',
    fast: '빠름(Fast)',
  };
  return `${offMap[t.offense]} / ${defMap[t.defense]} / 템포 ${paceMap[t.pace]}`;
}

export function createInitialOnboardingInbox(
  team: Team,
  cba: CBAConfig,
  date: string,
  seasonLabel = '2026-27'
): InboxMessage[] {
  const stdPlayers = team.players.filter((p) => !p.isTwoWay);
  const twPlayers = team.players.filter((p) => p.isTwoWay);
  const expiring = stdPlayers.filter((p) => p.isExpiring);
  const injured = team.players.filter((p) => p.injury);
  const recTactics = getRecommendedTacticsForCoach(team.coach.archetype);
  const star = [...stdPlayers].sort((a, b) => b.ovr - a.ovr)[0];
  const young = [...stdPlayers].filter((p) => p.age <= 23).sort((a, b) => b.ovr - a.ovr)[0] ?? star;

  const isContender = team.gm.direction.includes('Contender');
  const isRebuilder = team.gm.direction.includes('Rebuilder');

  const ownerGoalText = isContender
    ? `${seasonLabel} 시즌 목표는 컨퍼런스 파이널 이상 진출 및 NBA 우승 도전입니다.`
    : isRebuilder
      ? `${seasonLabel} 시즌은 승패보다 유망주 성장과 미래 드래프트 픽·캡 유연성 확보에 집중해 주십시오.`
      : `${seasonLabel} 시즌은 플레이인/플레이오프 경쟁력을 유지하면서 코어 전력의 방향성을 검증하는 해입니다.`;

  const ownerMsg: InboxMessage = {
    id: `msg-owner-welcome-${date}`,
    date,
    category: 'owner',
    senderName: `${team.abbr} 구단주 오피스`,
    senderRole: '구단주 (Owner)',
    subject: `[취임 서신] ${team.name} ${seasonLabel} 시즌 운영 목표 확인`,
    body:
      `안녕하십니까, 단장님. ${team.name} 프런트 오피스의 지휘봉을 잡게 된 것을 환영합니다.\n\n` +
      `현재 우리 구단의 페이롤은 ${formatMillions(team.payroll)} (2026-27 캡 ${formatMillions(cba.salaryCap)} / 1st Apron ${formatMillions(cba.firstApron)})이며, ` +
      `팀 방향성은 [${team.gm.direction}] 기조로 설정되어 있습니다.\n\n` +
      `${ownerGoalText}\n` +
      `프리시즌 트레이닝 캠프를 시작하기 전, 이번 시즌 운영 기조에 대한 단장님의 공식 답변을 회신해 주십시오.`,
    read: false,
    requiresAction: true,
    targetPlayerId: young?.id,
    choices: [
      {
        id: 'owner-win-now',
        label: '성적 중심 운영을 약속하겠습니다 (플레이오프·우승 도전)',
        effectHint: '감독 신뢰 회복(핫시트 -8), 에이스 동기부여',
        hotSeatDelta: -8,
        logText: `[구단주 회신] ${seasonLabel} 시즌 성적 중심 윈나우 기조를 공식 보고했습니다.`,
      },
      {
        id: 'owner-future',
        label: '유망주 육성과 장기 캡 유연성을 우선하겠습니다',
        effectHint: `${young?.name ?? '유망주'} OVR +1, 감독 핫시트 -4`,
        ovrDelta: 1,
        hotSeatDelta: -4,
        logText: `[구단주 회신] 유망주 육성과 장기 자산 관리 중심 플랜을 보고했습니다 (${young?.name ?? ''} OVR +1).`,
      },
    ],
  };

  const expList =
    expiring.length > 0
      ? expiring
          .slice(0, 5)
          .map((p) => `• ${p.name} (${p.pos}, ${formatMillions(p.salary)})`)
          .join('\n')
      : '• 만료 예정 표준 계약 선수가 없습니다.';

  const assistantMsg: InboxMessage = {
    id: `msg-ast-brief-${date}`,
    date,
    category: 'assistant',
    senderName: '수석 보좌관',
    senderRole: 'Assistant GM',
    subject: `[프리시즌 브리핑] 로스터 ${stdPlayers.length}/15 · 만료계약 ${expiring.length}명 현황`,
    body:
      `단장님, 2026-27 트레이닝 캠프 개막 브리핑입니다.\n\n` +
      `1. 로스터 구성: 표준 계약 ${stdPlayers.length}/15명, 투웨이 ${twPlayers.length}/3명\n` +
      `2. 핵심 전력: 팀 평균 OVR ${team.teamOvr} (에이스: ${star ? `${star.name} OVR ${star.ovr}` : '-'})\n` +
      `3. 시즌 종료 후 만료 예정 계약(exp) 주요 명단:\n${expList}\n\n` +
      `4. 2027 1라운드 픽 상태: ${team.picks.firstRound['2027'] ?? 'Own 1R'}\n\n` +
      `홈 대시보드의 [수석 보좌관 자동 준비]를 누르시면 최적 스타팅 5와 추천 전술을 즉시 세팅해 드립니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'roster',
    quickLinkLabel: '로스터 점검하기',
  };

  const coachMsg: InboxMessage = {
    id: `msg-coach-tactics-${date}`,
    date,
    category: 'coach',
    senderName: team.coach.name,
    senderRole: `감독 (${team.coach.archetype})`,
    subject: `[전술 제안] ${seasonLabel} 시즌 코칭 스태프 추천 시스템`,
    body:
      `단장님, 트레이닝 캠프 첫 미팅 보고드립니다.\n\n` +
      `현재 로스터 구성과 제 코칭 철학(${team.coach.archetype} — ${team.coach.note})을 고려했을 때, ` +
      `올 시즌 우리 팀에 가장 잘 맞는 기본 전술 세팅은 다음과 같습니다:\n\n` +
      `▶ 추천 전술: ${tacticsSummaryText(recTactics)}\n\n` +
      `아래 버튼으로 추천 전술을 바로 적용하시거나, [전술 & 로테이션] 탭에서 직접 스타팅 5와 시스템을 커스터마이징하실 수 있습니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'tactics',
    quickLinkLabel: '전술 & 로테이션 열기',
    applyRecommendedTactics: recTactics,
  };

  const medicalBody =
    injured.length > 0
      ? `프리시즌 개막 시점 기준, 메디컬 팀이 관리 중인 선수는 총 ${injured.length}명입니다.\n\n` +
        injured
          .map((p) => `• ${p.name} (${p.pos}): ${p.injury?.injury} — ${p.injury?.status}`)
          .join('\n') +
        `\n\n정규시즌이 진행되면서 재활 일수가 자동으로 차감되며, 완치 시 즉시 소식함으로 보고드리겠습니다.`
      : `현재 우리 팀 로스터 전원(${team.players.length}명)이 장기 부상 없이 건강한 상태로 트레이닝 캠프에 합류했습니다.\n\n시즌 중 백투백 일정과 피로도 누적을 지속적으로 모니터링하겠습니다.`;

  const medicalMsg: InboxMessage = {
    id: `msg-med-open-${date}`,
    date,
    category: 'medical',
    senderName: '메디컬 디렉터',
    senderRole: 'Head Athletic Trainer',
    subject:
      injured.length > 0
        ? `[메디컬 경고] 개막 전 부상/관리 대상 ${injured.length}명 보고`
        : `[메디컬 리포트] 트레이닝 캠프 전원 건강 합류`,
    body: medicalBody,
    read: false,
    requiresAction: false,
    quickLinkTab: 'office',
    quickLinkLabel: '리그 전체 부상 리포트 보기',
  };

  const msgs=[ownerMsg,assistantMsg,coachMsg,medicalMsg];
  const year=Number(date.slice(0,4));
  const thinking=stdPlayers.filter(p=>p.age>=31&&retires(p,year+1,true));
  if(thinking.length)msgs.push({
    id:'retire-review-'+team.id+'-'+year,date,category:'assistant',senderName:'수석 보좌관',senderRole:'선수단 관리',
    subject:'[시즌 전망] 은퇴를 고민하는 베테랑 '+thinking.length+'명',
    body:thinking.map(p=>p.name+' · '+p.age+'세 · '+p.pos).join('\n')+
      '\n\n시즌을 마치고 선수 생활을 계속할지 고민 중인 선수들입니다. 현재 의향이며 실제 결정은 역할과 건강, 계약에 따라 달라질 수 있습니다. 대체 자원과 멘토링 기회를 함께 살펴보세요.',
    read:false,requiresAction:false,quickLinkTab:'locker',quickLinkLabel:'라커룸 방문',
  });
  return msgs;
}

export function createMilestoneMessages(
  prevDate: string,
  nextDate: string,
  team: Team,
  cba: CBAConfig,
  seasonStartYear: number,
  playoffsJustStarted: boolean
): InboxMessage[] {
  const msgs: InboxMessage[] = [];
  const openerDate = `${seasonStartYear}-10-20`;
  const deadlineWarnDate = `${seasonStartYear + 1}-01-28`;

  if (prevDate < openerDate && nextDate >= openerDate) {
    msgs.push({
      id: `msg-opener-${openerDate}`,
      date: openerDate,
      category: 'media',
      senderName: 'NBA 리그 사무국 & 미디어',
      senderRole: 'League Office',
      subject: `[개막 특보] ${seasonStartYear}-${String(seasonStartYear + 1).slice(2)} NBA 정규시즌 82경기 개막!`,
      body:
        `프리시즌이 종료되고 대망의 정규시즌 82경기 대장정이 막을 올렸습니다!\n\n` +
        `• 현재 페이롤: ${formatMillions(team.payroll)} (캡 ${formatMillions(cba.salaryCap)})\n` +
        `• 트레이드 데드라인: ${seasonStartYear + 1}년 2월 4일\n` +
        `• 플레이오프 진출 기준: 컨퍼런스 1~6위 직행, 7~10위 플레이인 토너먼트`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'schedule',
      quickLinkLabel: '정규시즌 일정 보기',
    });
  }

  if (prevDate < deadlineWarnDate && nextDate >= deadlineWarnDate) {
    const winPct = team.wins / Math.max(1, team.wins + team.losses);
    const stanceHint =
      winPct >= 0.55
        ? '현재 상위권 성적입니다. 미래 픽이나 만료 계약을 활용해 즉시 전력감 영입(바이어)을 검토할 시점입니다.'
        : winPct <= 0.42
          ? '하위권에 머물러 있습니다. 베테랑·만료 계약을 컨텐더 팀에 매각해 1라운드 픽을 수집(셀러)하는 전략을 추천합니다.'
          : '플레이인 경쟁권입니다. 전력 보강으로 승부수를 띄울지, 유망주 중심으로 재편할지 결단이 필요합니다.';

    msgs.push({
      id: `msg-deadline-warn-${deadlineWarnDate}`,
      date: deadlineWarnDate,
      category: 'scouting',
      senderName: '스카우팅 & 트레이드 데스크',
      senderRole: 'VP of Player Personnel',
      subject: `[긴급] 트레이드 데드라인 D-7 — 바이어/셀러 전략 리포트`,
      body:
        `트레이드 데드라인(${seasonStartYear + 1}.02.04)이 일주일 앞으로 다가왔습니다.\n\n` +
        `• 현재 성적: ${team.wins}승 ${team.losses}패 (승률 ${(winPct * 100).toFixed(1)}%)\n` +
        `• 전략 제언: ${stanceHint}\n\n` +
        `트레이드 머신에서 2026-27 CBA 연봉 매칭과 에이프런 규정을 실시간 검증하며 협상을 진행하세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'trade',
      quickLinkLabel: '트레이드 머신 열기',
    });
  }

  if (playoffsJustStarted) {
    msgs.push({
      id: `msg-po-summary-${nextDate}`,
      date: nextDate,
      category: 'owner',
      senderName: `${team.abbr} 구단주 오피스`,
      senderRole: '구단주 (Owner)',
      subject: `[정규시즌 결산] ${team.wins}승 ${team.losses}패 마감 — 포스트시즌 개막`,
      body:
        `82경기 정규시즌이 모두 마무리되었습니다.\n\n` +
        `• 최종 성적: ${team.wins}승 ${team.losses}패 (홈 ${team.homeWins}-${team.homeLosses} / 원정 ${team.awayWins}-${team.awayLosses})\n` +
        `• 득실점 마진: 경기당 ${(((team.pointsFor - team.pointsAgainst) / Math.max(1, team.wins + team.losses))).toFixed(1)}점\n\n` +
        `[순위 & 플레이오프] 탭에서 플레이인·플레이오프 라운드를 진행하고, 종료 후 드래프트 로터리에 참가하세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'standings',
      quickLinkLabel: '플레이오프 브래킷 열기',
    });
  }

  return msgs;
}

export function narrativeEventToInboxMessage(event: NarrativeEvent, date: string, team: Team): InboxMessage {
  let category: InboxMessage['category'] = 'media';
  let senderName = 'NBA 미디어 데스크';
  let senderRole = 'Beat Writer';

  if (event.category.includes('부상')) {
    category = 'medical';
    senderName = '메디컬 디렉터';
    senderRole = 'Medical Staff';
  } else if (event.category.includes('구단주')) {
    category = 'owner';
    senderName = `${team.abbr} 구단주 오피스`;
    senderRole = '구단주 (Owner)';
  } else if (event.category.includes('성장')) {
    category = 'coach';
    senderName = team.coach.name;
    senderRole = 'Head Coach';
  } else if (event.category.includes('라커룸')) {
    category = 'assistant';
    senderName = '수석 보좌관';
    senderRole = 'Locker Room Report';
  }

  return {
    id: `msg-evt-${event.id}-${Date.now()}`,
    date,
    category,
    senderName,
    senderRole,
    subject: `[답변 필요] ${event.title}`,
    body: event.description,
    read: false,
    requiresAction: true,
    choices: event.choices,
    targetPlayerId: event.targetPlayerId,
  };
}
