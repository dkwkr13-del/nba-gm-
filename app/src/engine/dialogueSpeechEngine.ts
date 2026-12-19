import type {
  ContractOptionType,
  DialogueDomain,
  DialogueLiveTerms,
  DialogueQuickPrompt,
  DialogueSession,
  FaRolePromise,
  OwnerArchetype,
  ParsedDialogueIntent,
  PickProtectionType,
  RolePromiseResolutionAction,
  Team,
} from '../types/game';

export type DialogueVoiceStyle =
  | 'star_shark'
  | 'growth_mentor'
  | 'ring_veteran'
  | 'loyal_franchise'
  | 'win_now_buyer'
  | 'pick_collector'
  | 'balanced_trader'
  | 'warroom_clock'
  // Phase 34: 라커룸 · 구단주 · 기자 · 스태프
  | 'locker_player'
  | 'stern_owner'
  | 'beat_reporter'
  | 'staff_candidate';

export interface SpeechPersonalityContext {
  playerAge?: number;
  playerOvr?: number;
  archetypeName?: string;
  teamWinPct?: number;
  ownerArchetype?: OwnerArchetype;
  roleSatisfaction?: string;
}

const TEAM_KR_FULL: Record<string, string> = {
  BOS: '보스턴 셀틱스',
  BKN: '브루클린 네츠',
  NYK: '뉴욕 닉스',
  PHI: '필라델피아 세븐티식서스',
  TOR: '토론토 랩터스',
  CHI: '시카고 불스',
  CLE: '클리블랜드 캐벌리어스',
  DET: '디트로이트 피스톤스',
  IND: '인디애나 페이서스',
  MIL: '밀워키 벅스',
  ATL: '애틀랜타 호크스',
  CHA: '샬럿 호네츠',
  MIA: '마이애미 히트',
  ORL: '올랜도 매직',
  WAS: '워싱턴 위저즈',
  DEN: '덴버 너게츠',
  MIN: '미네소타 팀버울브스',
  OKC: '오클라호마시티 썬더',
  POR: '포틀랜드 트레일블레이저스',
  UTA: '유타 재즈',
  GSW: '골든스테이트 워리어스',
  LAC: 'LA 클리퍼스',
  LAL: 'LA 레이커스',
  PHX: '피닉스 선즈',
  SAC: '새크라멘토 킹스',
  DAL: '댈러스 매버릭스',
  HOU: '휴스턴 로케츠',
  MEM: '멤피스 그리즐리스',
  NOP: '뉴올리언스 펠리컨스',
  SAS: '샌안토니오 스퍼스',
};

const TEAM_KR_SHORT: Record<string, string> = {
  BOS: '보스턴',
  BKN: '브루클린',
  NYK: '뉴욕',
  PHI: '필라델피아',
  TOR: '토론토',
  CHI: '시카고',
  CLE: '클리블랜드',
  DET: '디트로이트',
  IND: '인디애나',
  MIL: '밀워키',
  ATL: '애틀랜타',
  CHA: '샬럿',
  MIA: '마이애미',
  ORL: '올랜도',
  WAS: '워싱턴',
  DEN: '덴버',
  MIN: '미네소타',
  OKC: '오클라호마시티',
  POR: '포틀랜드',
  UTA: '유타',
  GSW: '골든스테이트',
  LAC: '클리퍼스',
  LAL: '레이커스',
  PHX: '피닉스',
  SAC: '새크라멘토',
  DAL: '댈러스',
  HOU: '휴스턴',
  MEM: '멤피스',
  NOP: '뉴올리언스',
  SAS: '샌안토니오',
};

export function getKoreanTeamFull(team: Pick<Team, 'id' | 'abbr' | 'name'>): string {
  return TEAM_KR_FULL[team.abbr] ?? TEAM_KR_FULL[team.id] ?? team.name;
}

export function getKoreanTeamShort(team: Pick<Team, 'id' | 'abbr' | 'name'>): string {
  return TEAM_KR_SHORT[team.abbr] ?? TEAM_KR_SHORT[team.id] ?? team.name;
}

function hasFinalConsonant(word: string): boolean {
  const trimmed = word.trim();
  if (!trimmed) return false;
  const lastChar = trimmed[trimmed.length - 1];
  const code = lastChar.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0;
  }
  if (/[013678]/.test(lastChar)) return true;
  if (/[2459]/.test(lastChar)) return false;
  if (/[lmnrbdgkpt]/i.test(lastChar)) return true;
  return false;
}

export function josa(
  word: string,
  pair: '은/는' | '이/가' | '을/를' | '와/과' | '으로/로'
): string {
  const batchim = hasFinalConsonant(word);
  if (pair === '은/는') return `${word}${batchim ? '은' : '는'}`;
  if (pair === '이/가') return `${word}${batchim ? '이' : '가'}`;
  if (pair === '을/를') return `${word}${batchim ? '을' : '를'}`;
  if (pair === '와/과') return `${word}${batchim ? '과' : '와'}`;
  const trimmed = word.trim();
  const last = trimmed[trimmed.length - 1];
  if (last) {
    const code = last.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 8) {
      return `${word}로`;
    }
  }
  return `${word}${batchim ? '으로' : '로'}`;
}

export function formatSpokenMoney(usd: number): string {
  const man = Math.round(usd / 10_000);
  if (man >= 10_000) {
    const eok = Math.floor(man / 10_000);
    const rem = man % 10_000;
    if (rem === 0) return `${eok}억 달러`;
    return `${eok}억 ${rem.toLocaleString('ko-KR')}만 달러`;
  }
  return `${Math.max(1, man).toLocaleString('ko-KR')}만 달러`;
}

export function formatSpokenRole(role?: FaRolePromise): string {
  switch (role) {
    case 'starter':
      return '주전 자리';
    case 'sixth_man':
      return '핵심 식스맨 역할';
    case 'rotation':
      return '확실한 로테이션 출전 시간';
    case 'mentor':
      return '라커룸 베테랑 멘토 역할';
    default:
      return '팀 내 역할';
  }
}

export function formatSpokenOption(opt?: ContractOptionType): string {
  if (opt === 'PO') return '마지막 해 플레이어 옵션';
  if (opt === 'TO') return '팀 옵션';
  return '옵션 없는 전액 보장';
}

export function formatSpokenProtection(prot?: PickProtectionType): string {
  if (prot === 'unprotected') return '비보호';
  if (prot === 'top4') return 'Top-4 보호';
  if (prot === 'top10') return 'Top-10 보호';
  if (prot === 'lottery') return '로터리 보호';
  return '';
}

function hashPick<T>(seed: string, list: readonly T[]): T {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return list[(h >>> 0) % list.length];
}

function buildPersonalityFlavor(ctx?: SpeechPersonalityContext): string {
  if (!ctx) return '';
  if (ctx.playerAge !== undefined && ctx.playerAge <= 21) {
    return '아직 20대 초반이라 코트 위에서 부딪히며 성장할 기회가 절실합니다.';
  }
  if (ctx.playerAge !== undefined && ctx.playerAge >= 33) {
    return '커리어 황혼기라 이제는 한 경기, 한 시즌이 전부 소중해요.';
  }
  if (ctx.archetypeName) {
    return `본인도 ${ctx.archetypeName} 스타일이 제대로 살아나는 전술 환경을 원하고 있습니다.`;
  }
  if (ctx.teamWinPct !== undefined && ctx.teamWinPct >= 0.62) {
    return '올 시즌 팀 분위기가 워낙 좋으니 우승 창을 놓치고 싶지 않다는 생각이 강합니다.';
  }
  if (ctx.teamWinPct !== undefined && ctx.teamWinPct <= 0.36) {
    return '팀 성적이 좀 쳐져 있는 상황이라, 확실한 비전이나 대우가 받쳐줘야 마음을 놓을 수 있어요.';
  }
  return '';
}

export function formatSpokenCounterOffer(
  domain: DialogueDomain,
  liveTerms: DialogueLiveTerms
): string | null {
  const co = liveTerms.counterOfferTerms;
  if (!co && !liveTerms.counterOfferNote) return null;

  if (domain === 'fa_negotiation' || domain === 'contract_extension' || domain === 'sign_and_trade') {
    const core: string[] = [];
    if (co?.years) core.push(`${co.years}년 계약`);
    if (co?.firstYearSalary) core.push(`첫해 연 ${formatSpokenMoney(co.firstYearSalary)}`);
    const perks: string[] = [];
    if (co?.option === 'PO') perks.push('마지막 해 플레이어 옵션');
    if (co?.rolePromise) perks.push(`${formatSpokenRole(co.rolePromise)} 보장`);

    const coreText = core.join(', ');
    const perkText = perks.length === 2 ? `${josa(perks[0], '와/과')} ${perks[1]}` : (perks[0] ?? '');
    if (coreText && perkText) return `${coreText}에 ${perkText}`;
    if (coreText) return coreText;
    if (perkText) return perkText;
  }

  if (domain === 'rookie_scale' && co?.rookieScalePct) {
    return `루키 스케일 ${co.rookieScalePct}%`;
  }

  if (domain === 'buyout') {
    if (liveTerms.buyoutMode === 'own_waive' && co?.buyoutGivebackPct) {
      return `연봉 ${co.buyoutGivebackPct}% 반납선`;
    }
    if (co?.rolePromise) {
      return `${formatSpokenRole(co.rolePromise)} 보장`;
    }
  }

  const note = liveTerms.counterOfferNote ?? '';
  if (!note) return null;

  const pickMatches = [...note.matchAll(/(20\d{2})\s+(1R|2R)(?:\s*\(([^)]+)\))?/g)];
  if (pickMatches.length > 0) {
    const spokenPicks = pickMatches.map((m) => {
      const yr = m[1];
      const rd = m[2] === '1R' ? '1라운드 픽' : '2라운드 픽';
      const extra = m[3] ? `(${m[3]})` : '';
      return `${yr}년 ${rd}${extra}`;
    });
    if (spokenPicks.length === 1) {
      return `${spokenPicks[0]} 1장`;
    }
    return `${spokenPicks.join('과 ')}`;
  }

  return note
    .replace(/^역제안 추가 자산:\s*/g, '')
    .replace(/\s*→\s*[A-Z]{2,3}/g, '')
    .replace(/\s*\+\s*/g, ', ');
}

export function inferVoiceStyle(params: {
  domain: DialogueDomain;
  priorityLabel?: string;
  age?: number;
  ovr?: number;
  gmStance?: string;
  buyoutMode?: 'own_waive' | 'market_sign';
}): DialogueVoiceStyle {
  const { domain, priorityLabel = '', age = 26, ovr = 78, gmStance = '' } = params;
  if (domain === 'player_meeting' || domain === 'role_promise_meeting') return 'locker_player';
  if (domain === 'owner_budget') return 'stern_owner';
  if (domain === 'press_conference') return 'beat_reporter';
  if (domain === 'staff_interview') return 'staff_candidate';
  if (domain === 'inbox_event') return 'loyal_franchise';

  if (domain === 'draft_trade') return 'warroom_clock';
  if (domain === 'trade_negotiation' || domain === 'sign_and_trade') {
    if (gmStance === 'Buyer') return 'win_now_buyer';
    if (gmStance === 'Seller') return 'pick_collector';
    return 'balanced_trader';
  }
  if (domain === 'buyout') {
    return params.buyoutMode === 'market_sign' ? 'ring_veteran' : 'loyal_franchise';
  }
  if (domain === 'contract_extension') {
    return ovr >= 87 ? 'star_shark' : 'loyal_franchise';
  }
  if (domain === 'rookie_scale') return 'growth_mentor';

  if (priorityLabel.includes('우승') || age >= 32) return 'ring_veteran';
  if (priorityLabel.includes('주전') || priorityLabel.includes('성장') || age <= 24) return 'growth_mentor';
  if (priorityLabel.includes('충성')) return 'loyal_franchise';
  return 'star_shark';
}

export function buildNaturalOpeningSpeech(params: {
  domain: DialogueDomain;
  voice: DialogueVoiceStyle;
  userTeam: Team;
  partnerTeam?: Team;
  playerName?: string;
  pickNumber?: number;
  askingSalary?: number;
  currentSalary?: number;
  buyoutMode?: 'own_waive' | 'market_sign';
  prevTeamAbbr?: string;
  liveTerms: DialogueLiveTerms;
  canAgreeNow: boolean;
  cbaValid: boolean;
  cbaWarning?: string;
  personality?: SpeechPersonalityContext;
  seedKey?: string;
}): string {
  const {
    domain,
    voice,
    userTeam,
    partnerTeam,
    playerName = '',
    pickNumber = 1,
    askingSalary = 0,
    currentSalary = 0,
    buyoutMode,
    prevTeamAbbr,
    liveTerms,
    canAgreeNow,
    cbaValid,
    cbaWarning,
    personality,
    seedKey = `${domain}-${playerName}`,
  } = params;

  const userKr = getKoreanTeamShort(userTeam);
  const userFull = getKoreanTeamFull(userTeam);
  const partnerKr = partnerTeam ? getKoreanTeamShort(partnerTeam) : '';
  const spokenCounter = formatSpokenCounterOffer(domain, liveTerms);
  const flavor = buildPersonalityFlavor(personality);

  // ================= PHASE 34: 6 NEW CONVERSATIONAL DOMAINS =================
  if (domain === 'player_meeting') {
    const topic = liveTerms.meetingTopic;
    const rawQuote = topic?.playerQuote?.replace(/^["']|["']$/g, '') ?? '';
    const openPrefix =
      personality?.roleSatisfaction === 'trade_request'
        ? hashPick(seedKey, [
            `단장님, 솔직히 요즘 마음이 꽤 복잡합니다.`,
            `불러주셔서 왔습니다, 단장님. 더 미루기 전에 속마음을 털어놓고 싶었어요.`,
            `단장님, 단도직입적으로 말씀드리겠습니다.`,
          ])
        : personality?.playerAge && personality.playerAge <= 22
          ? hashPick(seedKey, [
              `단장님, 시간 내주셔서 감사합니다! 사실 여쭤보고 싶은 게 있었어요.`,
              `부르셨습니까, 단장님? 요즘 경기 치르면서 느끼는 게 많아서요.`,
              `안녕하세요 단장님. 잠깐 얘기 나눌 수 있어서 다행입니다.`,
            ])
          : hashPick(seedKey, [
              `단장님, 잠깐 시간 괜찮으시죠? 라커룸 분위기랑 제 역할 얘기 좀 나누고 싶었습니다.`,
              `반갑습니다, 단장님. 시즌 치르다 보니 직접 얼굴 보고 짚고 넘어가야 할 부분이 있네요.`,
              `단장님, 편하게 얘기해도 될까요? 팀을 위해서라도 솔직하게 말씀드리는 게 맞을 것 같습니다.`,
            ]);
    return `${openPrefix}\n\n"${rawQuote}"\n\n단장님은 지금 이 상황을 어떻게 보고 계신가요?`;
  }

  if (domain === 'role_promise_meeting') {
    const isBreached = personality?.roleSatisfaction === 'trade_request' || personality?.roleSatisfaction === 'unhappy';
    const openers = isBreached
      ? [
          `단장님, 솔직히 좀 실망스럽습니다. 계약할 때 약속하셨던 역할이랑 지금 로테이션이 너무 다르잖아요. 이대로 벤치에 앉아만 있으려고 ${userKr}에 온 게 아닙니다.`,
          `단장님, 약속은 약속 아닙니까? 입단할 때 분명히 역할 보장을 얘기하셨는데 최근 출전 시간을 보면 납득이 안 됩니다. 확실한 답을 듣고 싶어요.`,
          `더는 참기 힘들어서 직접 찾아왔습니다, 단장님. 코트 위에서 뛸 기회도 안 주실 거면 차라리 제 거취를 솔직하게 말씀해 주세요.`,
        ]
      : [
          `단장님, 계약할 때 얘기했던 제 역할 문제로 잠깐 뵙자고 했습니다. 팀 사정이 있는 건 알지만, 앞으로 출전 시간과 로테이션 계획이 어떻게 되는지 직접 듣고 싶어요.`,
          `안녕하세요, 단장님. 최근 제 출전 비중이 조금 애매해진 것 같아서요. ${userKr}에서 저한테 기대하시는 역할이 정확히 뭔지 확인하고 싶습니다.`,
          `단장님, 시즌 치르면서 제 역할에 대해 한 번쯤 확실히 짚고 가고 싶었습니다. 선발이든 식스맨이든 구단의 명확한 계획을 들려주실 수 있을까요?`,
        ];
    return `${hashPick(seedKey, openers)}${flavor ? ` ${flavor}` : ''}`;
  }

  if (domain === 'press_conference') {
    const pq = liveTerms.pressQuestion;
    const intro = hashPick(seedKey, [
      `단장님, ${pq?.outlet ?? 'ESPN'}의 ${pq?.reporter ?? '담당'} 기자입니다. 오늘 팬들과 리그 전체가 가장 궁금해하는 질문부터 드리겠습니다.`,
      `${pq?.outlet ?? 'The Athletic'} ${pq?.reporter ?? '담당'} 기자입니다. 단장님, 지금 화제가 되고 있는 사안에 대해 구단 공식 입장을 여쭙고 싶습니다.`,
      `단장님, 마이크 잡겠습니다. ${pq?.outlet ?? '현지 매체'} ${pq?.reporter ?? '담당'} 기자입니다. 이 질문은 피하기 어려우실 텐데요.`,
    ]);
    return `${intro}\n\n"${pq?.question ?? '최근 팀 운영 방향에 대해 팬들에게 한 말씀 부탁드립니다.'}"`;
  }

  if (domain === 'owner_budget') {
    const ctx = liveTerms.ownerBudgetContext;
    const projTxt = formatSpokenMoney(ctx?.projectedPayroll ?? userTeam.payroll);
    const taxTxt = ctx?.estimatedTaxDelta ? formatSpokenMoney(ctx.estimatedTaxDelta) : '';
    const dealName = ctx?.dealLabel ?? '이번 영입';
    const oa = personality?.ownerArchetype;

    if (oa === 'tax_saver') {
      return hashPick(seedKey, [
        `단장, 자네가 올린 ${dealName} 예산안 봤네. 이걸 승인하면 팀 총연봉이 ${projTxt}까지 뛰고 사치세 부담도 만만치 않더군. 수익성 측면에서 내가 왜 지갑을 더 열어야 하는지 납득시켜 보게.`,
        `잠깐 앉아보게, 단장. ${dealName} 때문에 총연봉이 ${projTxt} 선을 넘는다고 하던데, ${taxTxt ? `추가 사치세만 ${taxTxt} 가까이 나가게 생겼어.` : '사치세 청구서가 만만치 않아.'} 정말 그만한 사업적 가치가 있는 건가?`,
        `단장, 난 구단을 적자 경영으로 몰고 갈 생각은 없네. ${projTxt} 페이롤을 감수하면서까지 ${dealName}을 밀어붙여야 하는 확실한 명분이 있나?`,
      ]);
    }
    if (oa === 'win_now') {
      return hashPick(seedKey, [
        `단장, 나도 우승 트로피를 원하지만 ${projTxt}까지 페이롤을 올리는 건 가벼운 결정이 아니네. ${dealName}이 정말 우리를 파이널 우승으로 데려갈 마지막 퍼즐이라는 확신이 있나?`,
        `들어오게, 단장. ${dealName} 예산 승인 건이지? 2nd Apron 부담이 크긴 한데, 우승 확률을 확실히 끌어올릴 수 있다면 내 사인도 불가능한 건 아니네. 자네 청사진을 들어보세.`,
        `단장, ${projTxt} 규모 지출이면 리그 전체가 우리를 지켜볼 걸세. 이 승부수가 진짜 6월 우승으로 이어질지 직접 설득해 보게.`,
      ]);
    }
    return hashPick(seedKey, [
      `단장, ${dealName} 관련 예산 예외 요청서 확인했네. 승인하면 페이롤이 ${projTxt}에 도달하고 에이프런 제약도 빡빡해지는데, 구단 재정과 성적 사이에서 어떤 계산을 세운 건지 들어보세.`,
      `시간이 많지 않으니 요점만 말해보게, 단장. ${projTxt}까지 예산을 풀어달라는 건데, 이번 투자가 왜 지금 꼭 필요한지 납득할 만한 근거를 대보게.`,
      `단장, 그동안 자네 운영을 지켜봐 왔네. 다만 ${dealName}은 사치세 구간에 직접 걸리는 큰 지출이야. 구단주로서 내가 도장을 찍어야 할 이유를 설명해 보게.`,
    ]);
  }

  if (domain === 'staff_interview') {
    const cand = liveTerms.staffCandidate;
    const isHc = cand?.role === 'head_coach';
    const salTxt = formatSpokenMoney(cand?.salary ?? 4_000_000);
    if (isHc) {
      return hashPick(seedKey, [
        `안녕하세요, ${userKr} 단장님. ${cand?.name ?? '감독 후보'}입니다. ${userFull} 지휘봉에 대해 진지하게 고민하고 면접 자리에 나왔습니다. 제가 추구하는 '${cand?.archetype ?? '전술'}' 철학이 이 로스터와 잘 맞을지, 단장님이 그리시는 향후 3년 플랜을 먼저 듣고 싶습니다.`,
        `반갑습니다, 단장님. ${cand?.name ?? '감독 후보'}입니다. 솔직히 지금 다른 구단에서도 면접 제의가 몇 군데 들어와 있어요. ${userKr}에서 저한테 어느 정도 전술적 자율성과 지원을 약속해 주실 수 있을까요? 조건은 연 ${salTxt} 선으로 들었습니다.`,
        `초대해 주셔서 감사합니다, ${userKr} 단장님. ${cand?.name ?? '감독 후보'}입니다. 선수단 구성을 쭉 살펴봤는데 잠재력이 꽤 보이더군요. 단장님이 이번 시즌 가장 시급하게 바꾸고 싶으신 부분은 뭔가요?`,
      ]);
    }
    return hashPick(seedKey, [
      `안녕하세요, ${userKr} 단장님. ${cand?.name ?? '스태프 후보'}입니다. 제 전문 분야(${cand?.specialty ?? '코칭'})로 팀에 확실한 변화를 만들 자신이 있습니다. 합류하게 되면 프론트오피스에서 어떤 부분을 가장 중점적으로 맡기실 계획인가요?`,
      `면접 기회 주셔서 감사합니다, 단장님. ${cand?.name ?? '스태프 후보'}입니다. ${userKr} 스태프진에 합류해서 선수단 효율을 끌어올릴 아이디어가 많습니다. 구단의 방향성과 지원 계획을 들려주실 수 있을까요?`,
      `반갑습니다, ${userKr} 단장님! ${cand?.name ?? '스태프 후보'}입니다. 연 ${salTxt} 조건 자체는 합리적이라고 봅니다. 다만 현장에서 제 역량을 제대로 펼칠 수 있는 환경인지 확인하고 싶네요.`,
    ]);
  }

  if (domain === 'inbox_event') {
    const evt = liveTerms.inboxEventRef?.event;
    const opener = hashPick(seedKey, [
      `단장님, 급히 상의드릴 사안이 생겨서 바로 호출드렸습니다.`,
      `단장님, 잠깐 시간 되십니까? 방금 올라온 사안 때문에 직접 방향을 정해주셔야 합니다.`,
      `단장님, 프론트오피스에서 꼭 결단을 내려야 할 보고가 들어왔습니다.`,
    ]);
    return `${opener}\n\n${evt?.description ?? '현재 사안에 대해 단장님의 지침을 기다리고 있습니다.'}\n\n어떤 방향으로 대응할지 말씀해 주시면 즉시 실행하겠습니다.`;
  }

  // ================= PHASE 33: 7 CONTRACT & TRADE DOMAINS (3x VARIATION POOL) =================
  let intro = '';

  if (domain === 'fa_negotiation') {
    const askTxt = formatSpokenMoney(askingSalary);
    if (voice === 'growth_mentor') {
      intro = hashPick(seedKey, [
        `안녕하세요, ${userKr} 단장님. ${playerName} 에이전트입니다. 사실 우리 선수는 지금 커리어에서 제일 중요한 시기라 돈 몇 푼보다 확실한 출전 시간과 성장을 가장 크게 보고 있어요. 시장 분위기는 연 ${askTxt} 선인데, ${userKr}에서는 어떤 그림을 그리고 계신가요?`,
        `반갑습니다, ${userKr} 단장님. ${playerName} 측입니다. 아직 한창 성장할 나이라 코트에서 마음껏 뛰어볼 팀을 찾고 있습니다. 연봉은 연 ${askTxt} 안팎을 생각 중인데, 구단에서 어떤 역할을 맡겨주실 수 있나요?`,
        `${userFull} 단장님, 연락 주셔서 감사합니다. ${playerName} 에이전트입니다. 솔직히 벤치에 묵힐 팀이라면 연봉을 더 줘도 고민할 겁니다. 시장가 연 ${askTxt} 수준에 확실한 역할까지 함께 얘기해 보시죠.`,
      ]);
    } else if (voice === 'ring_veteran') {
      intro = hashPick(seedKey, [
        `반갑습니다, ${userKr} 단장님. ${playerName} 측입니다. 아시다시피 이제 커리어에서 우승 반지가 가장 간절한 시기예요. 연봉은 연 ${askTxt} 안팎이면 충분하지만, 정말 6월까지 우승 경쟁을 할 수 있는 팀인지가 중요합니다.`,
        `안녕하세요, 단장님. ${playerName} 에이전트입니다. 베테랑으로서 돈은 이미 벌 만큼 벌었다는 게 선수 본인 생각이에요. 연 ${askTxt} 선에서 타협할 여지는 있지만, 플레이오프 우승 청사진을 먼저 듣고 싶습니다.`,
        `${userKr} 단장님, 반갑습니다. ${playerName}은 남은 커리어를 우승 도전에 쏟고 싶어 합니다. 시장 기준 연 ${askTxt} 정도에 우승 도전할 확실한 계획이 있다면 진지하게 논의해 보죠.`,
      ]);
    } else if (voice === 'loyal_franchise') {
      intro = hashPick(seedKey, [
        `단장님, 안녕하세요. ${playerName} 에이전트입니다. 선수 본인은 정든 팀과 계속 가고 싶은 마음이 크지만, 시장 기준이 연 ${askTxt} 정도라 구단에서도 그에 걸맞은 성의는 보여주셔야 할 것 같습니다.`,
        `반갑습니다, ${userKr} 단장님. ${playerName}도 팬들 응원을 잊지 못하고 있습니다. 다만 가족과 커리어를 생각하면 연 ${askTxt} 선의 합리적인 대우는 꼭 맞춰주셨으면 해요.`,
        `단장님, 오랜만입니다. ${playerName} 측입니다. 다른 팀 제안도 들어오긴 했지만 ${userKr} 우선 협상이 원칙입니다. 연 ${askTxt} 기준으로 서로 기분 좋게 풀어보시죠.`,
      ]);
    } else {
      intro = hashPick(seedKey, [
        `시간 내주셔서 감사합니다, ${userFull} 단장님. ${playerName} 에이전트입니다. 솔직히 말씀드리면 지금 다른 구단들에서도 꽤 적극적으로 연락이 오고 있어요. 최소 연 ${askTxt} 선은 맞춰주셔야 본격적으로 얘기가 될 텐데, 어떤 조건을 생각 중이신가요?`,
        `여보세요, ${userKr} 단장님. ${playerName} 에이전트입니다. 시장이 꽤 뜨겁습니다. 우리 선수 급이면 연 ${askTxt} 이상 부르는 팀이 여럿이라, ${userKr}의 최선 조건부터 들어보고 싶네요.`,
        `반갑습니다, ${userKr} 단장님. 단도직입적으로 가죠. ${playerName}의 시장 가치는 최소 연 ${askTxt} 이상입니다. 구단에서 어느 정도까지 판을 키워주실 수 있습니까?`,
      ]);
    }
    if (flavor) intro = `${intro} ${flavor}`;
  } else if (domain === 'contract_extension') {
    const askTxt = formatSpokenMoney(askingSalary);
    if (voice === 'star_shark') {
      intro = hashPick(seedKey, [
        `단장님, 자리 마련해 주셔서 감사합니다. ${playerName}도 ${userKr}에 애정이 깊지만, 내년 FA 시장 나가면 맥스급 경쟁이 붙을 선수예요. 지금 연장 도장을 찍으려면 최소 연 ${askTxt} 선의 확실한 대우가 필요합니다.`,
        `안녕하세요, 단장님. ${playerName} 연장 건으로 왔습니다. FA까지 1년만 참으면 시장에서 훨씬 큰돈을 만질 수 있는 상황이라, 구단이 지금 확실히 연 ${askTxt} 이상 대우를 보여주셔야 설득이 됩니다.`,
        `${userKr} 단장님, 솔직하게 얘기하시죠. ${playerName}은 우리 팀 프랜차이즈 기둥입니다. 그 위상에 걸맞게 첫해 연 ${askTxt} 선에서 깔끔하게 연장 마무리하시죠.`,
      ]);
    } else {
      intro = hashPick(seedKey, [
        `안녕하세요, 단장님. ${playerName} 연장 계약 건으로 뵙자고 했습니다. 선수도 ${userKr}에서 오래 뛰고 싶어 해요. 다만 시장가 기준 첫해 연 ${askTxt} 정도는 맞춰주셔야 서로 기분 좋게 합의할 수 있을 것 같습니다.`,
        `단장님, 반갑습니다. ${playerName} 에이전트입니다. 시즌 중에 계약 걱정 덜고 농구에만 집중하고 싶다는 게 선수 뜻이에요. 첫해 연 ${askTxt} 안팎이면 충분히 좋은 출발선이 될 겁니다.`,
        `시간 내주셔서 감사합니다, 단장님. ${playerName}도 ${userKr} 라커룸 분위기에 아주 만족하고 있어요. 시장 가치인 연 ${askTxt} 선을 기준으로 연장 조건을 맞춰보시죠.`,
      ]);
    }
  } else if (domain === 'rookie_scale') {
    intro = hashPick(seedKey, [
      `지명해 주셔서 정말 감사합니다, ${userKr} 단장님! ${playerName}도 1라운드 ${pickNumber}순위로 뽑혀서 엄청 들떠 있습니다. 아시다시피 NBA 1라운드 신인은 120% 풀 스케일로 계약하는 게 관례라, 기분 좋게 그 조건으로 시작했으면 하는데 구단 생각은 어떠신가요?`,
      `반갑습니다, 단장님! ${playerName} 에이전트입니다. 1라운드 ${pickNumber}순위 지명 축하도 채 안 끝났는데 빨리 서머리그 준비하고 싶어 하네요. 관례대로 120% 풀 스케일로 깔끔하게 사인하고 바로 훈련 합류하면 어떨까요?`,
      `${userFull} 단장님, 믿고 뽑아주셔서 감사합니다! ${playerName} 측입니다. 다른 1라운드 지명자들처럼 120% 풀 스케일 대우를 기대하고 왔는데, 구단 제안부터 들어보겠습니다.`,
    ]);
  } else if (domain === 'buyout') {
    if (buyoutMode === 'market_sign') {
      const prevKr = prevTeamAbbr ? (TEAM_KR_SHORT[prevTeamAbbr] ?? prevTeamAbbr) : '전 소속팀';
      intro = hashPick(seedKey, [
        `단장님, 반갑습니다. ${playerName}입니다. ${prevKr}에서 연봉 일부까지 포기하고 나온 건 딱 하나, 남은 시즌 플레이오프 무대에서 우승에 도전하고 싶어서예요. ${userKr}에 합류하면 저한테 어떤 역할을 맡겨주실 생각이신가요?`,
        `안녕하세요, ${userKr} 단장님. ${playerName}입니다. 지금 컨텐더 몇 팀에서 연락이 오고 있는데, 가장 우승 확률이 높고 제가 클러치 타임에 뛸 수 있는 팀을 고르려 합니다. 구단 계획을 들려주세요.`,
        `반갑습니다, 단장님. ${prevKr}과 원만히 정리하고 새 출발을 준비 중입니다. 돈은 상관없어요. ${userKr}에서 플레이오프 로테이션 한 자리를 확실히 맡을 수 있을까요?`,
      ]);
    } else {
      intro = hashPick(seedKey, [
        `단장님, ${playerName} 바이아웃 건으로 연락드렸습니다. 선수도 우승 도전할 팀으로 옮기고 싶어 하긴 하는데, 남은 연봉 ${formatSpokenMoney(currentSalary)} 중에서 너무 많이 깎긴 어렵습니다. 구단에서는 몇 퍼센트 정도 반납을 생각하고 계신가요?`,
        `안녕하세요, 단장님. 서로 좋게 갈라설 타이밍이라는 데엔 공감합니다. 다만 잔여 연봉 ${formatSpokenMoney(currentSalary)}에서 선수가 감당할 수 있는 반납 폭엔 한계가 있어요. 합리적인 선을 말씀해 주시죠.`,
        `${userKr} 단장님, ${playerName} 측입니다. 플레이오프 팀에서 새 기회를 찾는 대신 연봉 일부를 양보할 의향은 있습니다. 구단이 원하는 반납 비율부터 솔직히 얘기해 보시죠.`,
      ]);
    }
  } else if (domain === 'sign_and_trade') {
    intro = hashPick(seedKey, [
      `단장님, ${partnerKr} 프론트오피스랑 ${playerName} 에이전트가 같이 통화 연결됐습니다. 사인앤트레이드는 선수 계약 조건이랑 ${partnerKr} 쪽 보상 패키지 둘 다 맞아떨어져야 진행되잖아요. 일단 보내주신 초안부터 같이 짚어보죠.`,
      `3자 통화 연결됐습니다, ${userKr} 단장님. ${partnerKr} 단장실과 ${playerName} 측 모두 대기 중입니다. 양쪽 구단 캡 규정이랑 선수 조건을 동시에 맞춰야 하니 솔직하게 조율해 보시죠.`,
    ]);
  } else if (domain === 'trade_negotiation') {
    const gmName = partnerTeam?.gm.name ?? '상대 단장';
    if (voice === 'win_now_buyer') {
      intro = hashPick(seedKey, [
        `여보세요, ${userKr} 단장님. ${partnerKr}의 ${gmName}입니다. 보내주신 트레이드 안은 바로 받아봤어요. 아시다시피 저희는 당장 이번 시즌 우승 노리는 입장이라, 전력에 확실히 플러스가 아니면 움직이기 어렵습니다.`,
        `${userKr} 단장님, ${partnerKr} 단장 ${gmName}입니다. 지금 플레이오프 로테이션 업그레이드만 보고 움직이는 중이라 조건이 까다로울 겁니다. 보내주신 초안 검토 끝났어요.`,
        `반갑습니다, ${userKr} 단장님. ${gmName}입니다. 우리 팀 지금 6월 파이널만 보고 달리고 있는 거 아시죠? 즉시전력 기준에서 냉정하게 따져봤습니다.`,
      ]);
    } else if (voice === 'pick_collector') {
      intro = hashPick(seedKey, [
        `반갑습니다, ${userKr} 단장님. ${partnerKr} 단장 ${gmName}입니다. 제안서 꼼꼼히 봤는데요, 저희 팀은 지금 미래 드래프트 자산이랑 젊은 코어 모으는 데 집중하고 있어요. 그 관점에서 말씀드리겠습니다.`,
        `여보세요, ${userKr} 단장님. ${partnerKr}의 ${gmName}입니다. 우리 보드진은 당장 몇 승 더 챙기는 것보다 미래 1라운드 픽이랑 유망주 확보가 최우선입니다. 제안해 주신 패키지 펼쳐봤어요.`,
        `${userKr} 단장님, 안녕하세요. ${gmName}입니다. 베테랑 연봉을 떠안거나 주축을 내줄 땐 확실한 미래 지명권 보상이 따라와야 합니다. 초안 검토 결과부터 말씀드리죠.`,
      ]);
    } else {
      intro = hashPick(seedKey, [
        `여보세요, ${userKr} 단장님. ${partnerKr}의 ${gmName}입니다. 보내주신 패키지, 분석팀이랑 같이 펼쳐놓고 검토해 봤어요.`,
        `반갑습니다, ${userKr} 단장님. ${partnerKr} 단장실의 ${gmName}입니다. 로스터 밸런스랑 샐러리캡 영향을 쭉 돌려봤는데, 몇 가지 짚어볼 부분이 있네요.`,
        `${userKr} 단장님, 연락 주셔서 고맙습니다. ${gmName}입니다. 나쁘지 않은 아이디어라 관심 있게 봤어요. 바로 본론부터 얘기해 보죠.`,
      ]);
    }
  } else {
    const gmName = partnerTeam?.gm.name ?? '상대 단장';
    intro = hashPick(seedKey, [
      `핫라인 연결됐습니다, ${userKr} 단장님! ${partnerKr} 워룸의 ${gmName}입니다. 지명 시계 돌아가고 있으니까 빙빙 돌리지 말고 바로 본론으로 가죠.`,
      `${userKr} 단장님, ${partnerKr} 드래프트 워룸입니다! 지금 보드 위 유망주들이 실시간으로 빠지고 있어서 시간이 없어요. 바로 조건 확인하죠.`,
      `여보세요, ${userKr} 단장님! ${gmName}입니다. 시계 2분 남짓 남았습니다. 보내주신 픽 이동 안 지금 바로 검토 끝냈어요.`,
    ]);
  }

  let reaction = '';
  if (!cbaValid) {
    reaction = `\n\n그런데 잠깐만요, 보내주신 초안이 리그 샐러리캡 규정에 걸리는 것 같네요. (${cbaWarning ?? 'CBA 규정 확인 필요'}) 규정부터 먼저 맞춰서 다시 제안해 주실 수 있을까요?`;
  } else if (canAgreeNow) {
    reaction =
      domain === 'trade_negotiation' || domain === 'draft_trade'
        ? hashPick(seedKey, [
            `\n\n어, 의외로 초안 밸런스가 꽤 괜찮네요! 이 조건 그대로 진행하실 의향이 확실하면 오늘 바로 딜 마무리할 수도 있겠습니다.`,
            `\n\n솔직히 분석팀에서도 꽤 공정한 패키지라고 평가하더군요. 단장님 의지만 확고하시면 오늘 바로 리그 사무국에 올릴 수 있습니다.`,
          ])
        : hashPick(seedKey, [
            `\n\n일단 가져오신 초안 자체는 꽤 매력적입니다. 단장님 구상만 조금 더 들려주시면 크게 오래 끌지 않고 합의할 수 있을 것 같네요.`,
            `\n\n조건이 생각보다 훨씬 성의 있네요! 구단 비전이나 세부 사항만 한 번 맞춰보면 바로 합의할 분위기입니다.`,
          ]);
  } else if (spokenCounter) {
    if (domain === 'trade_negotiation' || domain === 'draft_trade') {
      reaction = hashPick(seedKey, [
        `\n\n솔직히 지금 초안만으로는 저희가 좀 손해 보는 느낌이에요. 여기에 ${josa(spokenCounter, '은/는')} 더 얹어주셔야 보드진에 보고하고 도장 찍을 수 있습니다.`,
        `\n\n냉정하게 계산기 두드려 보면 저희 쪽 가치가 살짝 더 나갑니다. ${spokenCounter} 정도만 보태주시면 얘기가 확 달라질 텐데요.`,
        `\n\n방향은 나쁘지 않은데 아직 아쉽습니다. 최소한 ${josa(spokenCounter, '은/는')} 따라와야 팬들한테 설명이 됩니다.`,
      ]);
    } else if (domain === 'rookie_scale') {
      reaction = `\n\n그런데 ${liveTerms.rookieScalePct ?? 100}%는 타 구단 1라운드 대우랑 비교하면 좀 아쉽네요. 최소 ${spokenCounter} 선은 맞춰주셨으면 좋겠습니다.`;
    } else if (domain === 'buyout' && buyoutMode === 'own_waive') {
      reaction = `\n\n${liveTerms.buyoutGivebackPct ?? 20}% 반납은 선수 입장에서 좀 부담스럽네요. ${spokenCounter} 정도라면 바로 합의서 쓸 의향이 있습니다.`;
    } else {
      reaction = hashPick(seedKey, [
        `\n\n솔직히 지금 초안은 기대에 조금 못 미치네요. 저희 쪽에서는 ${spokenCounter} 정도는 되어야 고개를 끄덕일 수 있을 것 같습니다.`,
        `\n\n아직은 시장 기대치랑 간극이 좀 있어요. ${spokenCounter} 선까지 맞춰주실 수 있다면 오늘 바로 마무리할 수 있습니다.`,
      ]);
    }
  } else {
    reaction = `\n\n지금 조건으로는 아직 마음이 확 기울진 않네요. 조금 더 매력적인 조건이나 구체적인 계획을 들려주시겠어요?`;
  }

  return `${intro}${reaction}`;
}

export function buildNaturalClarificationSpeech(params: {
  session: DialogueSession;
  voice: DialogueVoiceStyle;
}): string {
  const { session, voice } = params;
  const seed = `${session.id}-amb-${session.messages.length}`;

  if (session.domain === 'player_meeting' || session.domain === 'role_promise_meeting') {
    return hashPick(seed, [
      '단장님, 좀 더 솔직하게 말씀해 주세요. 제 출전 역할을 늘려주실 건지, 아니면 팀 사정상 지금 역할을 지켜달라는 건지 명확히 듣고 싶습니다.',
      '말씀이 좀 애매하게 들리네요, 단장님. 저를 신뢰하고 기회를 주실 건지, 아니면 감독님 원칙대로 가겠다는 건지 확실히 말씀해 주시죠.',
      '단장님, 빙빙 돌리지 마시고 저한테 바라시는 역할이나 앞으로 계획을 똑 부러지게 들려주실 수 있나요?',
    ]);
  }

  if (session.domain === 'press_conference') {
    return hashPick(seed, [
      '단장님, 원론적인 말씀 말고 팬들이 들을 만한 구체적인 입장을 주시죠. 선수단을 지지하시는 건지, 변화를 예고하시는 건지 한 번 더 여쭙겠습니다.',
      '그 답변으로는 기사 헤드라인을 뽑기 어렵습니다, 단장님! 구단의 공식 기조를 조금 더 분명하게 말씀해 주실 수 있을까요?',
    ]);
  }

  if (session.domain === 'owner_budget') {
    return hashPick(seed, [
      '단장, 두루뭉술한 얘기는 됐네. 우승 경쟁력, 플레이오프 흥행 수익, 아니면 향후 캡 절감 계획 중 어느 쪽으로 날 설득하려는 건지 확실히 말해보게.',
      '좀 더 구체적으로 말해보게, 단장. 내가 사치세를 더 부담해야 할 확실한 명분을 짚어줘야 결정을 내리지.',
    ]);
  }

  if (session.domain === 'staff_interview') {
    return hashPick(seed, [
      '단장님, 조금 더 구체적으로 듣고 싶습니다. 우리 팀의 우승 비전이나 저에게 맡기실 전술적 권한에 대해 편하게 말씀해 주시겠어요?',
      '네, 천천히 말씀해 주셔도 됩니다. 다만 합류했을 때 제 역할과 구단의 지원 방향을 조금만 더 분명히 들려주시면 결심이 설 것 같습니다.',
    ]);
  }

  if (session.domain === 'inbox_event') {
    return '단장님, 지침을 조금 더 명확하게 내려주시겠습니까? 선수·팀을 지지하는 쪽으로 갈지, 원칙을 세울지 방향을 정해주시면 바로 움직이겠습니다.';
  }

  if (session.domain === 'fa_negotiation' || session.domain === 'contract_extension') {
    const lines =
      voice === 'star_shark'
        ? [
            '단장님, 뜸 들이실 시간 없습니다. 대충 연봉 얼마에 몇 년 생각 중이신지 숫자부터 꺼내 보시죠.',
            '고민하실 건 충분히 이해합니다만, 저희도 다른 팀 전화 기다리는 중이라서요. 원하시는 연봉이랑 옵션 조건을 편하게 말씀해 주세요.',
            '시간은 드릴 수 있는데, 대략 어느 정도 금액대에 계약 기간을 생각 중이신지 감만이라도 알려주셔야 얘기가 진행됩니다.',
          ]
        : [
            '천천히 생각해 보셔도 괜찮습니다, 단장님. 다만 대략 연봉 어느 선에 계약 기간 몇 년, 그리고 어떤 역할을 맡기실지 감만이라도 잡아주실 수 있을까요?',
            '말씀하신 취지는 잘 알겠어요. 혹시 구체적으로 생각하시는 연봉이나 플레이어 옵션 여부, 출전 역할이 있으시면 편하게 얘기해 주세요.',
            '조급해하실 필요 없습니다. 연봉 규모나 계약 기간, 출전 기회 중 어느 쪽을 중심으로 제안하실지 말씀해 주시면 바로 검토할게요.',
          ];
    return hashPick(seed, lines);
  }

  if (session.domain === 'rookie_scale') {
    return hashPick(seed, [
      '네, 편하게 고민해 보시죠. 80%에서 120% 사이에서 구단이 생각하시는 스케일 비율이 어느 선인지 말씀해 주시면 바로 선수랑 상의해 보겠습니다.',
      '단장님, 루키 스케일 몇 퍼센트로 제안하실지 숫자만 알려주시면 바로 답을 드리겠습니다.',
    ]);
  }

  if (session.domain === 'buyout') {
    if (session.liveTerms.buyoutMode === 'own_waive') {
      return '천천히 계산해 보셔도 됩니다. 구단에서 원하시는 연봉 반납 비율을 딱 짚어주시면 선수랑 바로 얘기해 볼게요.';
    }
    return '급하게 결정하실 필요는 없습니다. 다만 남은 시즌 우승 목표나 제가 코트에서 맡게 될 역할이 어떤지 좀 더 구체적으로 들려주실 수 있을까요?';
  }

  return hashPick(seed, [
    '단장님, 지금 패키지를 그대로 밀고 가실 건지, 아니면 픽 보호 조건이나 현금을 조금 조정해 보실 건지 방향을 알려주시겠어요?',
    '시간은 조금 더 드릴 수 있습니다. 저희가 말씀드린 추가 자산을 받으실지, 아니면 다른 절충안이 있으신지 편하게 말씀해 보세요.',
    '어떻게 조율하실지 방향만 정해주시죠. 픽 보호를 푸시거나 2라운드 픽을 보태는 쪽도 열려 있습니다.',
  ]);
}

export function buildNaturalWalkAwaySpeech(params: {
  session: DialogueSession;
  voice: DialogueVoiceStyle;
  reason: 'user_walked' | 'rude' | 'exhausted';
}): string {
  const { session, voice, reason } = params;
  const seed = `${session.id}-walk-${reason}`;

  if (session.domain === 'owner_budget') {
    if (reason === 'rude') {
      return '단장, 지금 구단주 앞에서 선을 넘었네. 이번 예산 예외 요청은 단호히 반려하겠네. 나가보게.';
    }
    return '아쉽지만 자네 논리만으로는 이번 사치세 지출을 승인할 수 없네. 기존 승인 예산 안에서 다른 방안을 찾아보게.';
  }

  if (session.domain === 'staff_interview') {
    return reason === 'rude'
      ? '이런 분위기에서 함께 일할 수는 없겠네요. 오늘 면접은 여기까지로 하겠습니다.'
      : '아쉽지만 구단과 제가 추구하는 방향이 조금 다른 것 같습니다. 좋은 기회였지만 이번엔 정중히 사양하겠습니다.';
  }

  if (session.domain === 'player_meeting' || session.domain === 'role_promise_meeting') {
    return reason === 'rude'
      ? '단장님이 저를 그렇게 생각하신다면 더 할 말 없습니다. 앞으로 에이전트 통해서 얘기하시죠.'
      : '알겠습니다, 단장님. 오늘 얘기로는 마음이 쉽게 풀리지 않네요. 일단 코트에서 제 할 일만 하겠습니다.';
  }

  if (reason === 'rude') {
    if (voice === 'star_shark' || voice === 'win_now_buyer') {
      return hashPick(seed, [
        '지금 말씀이 좀 지나치시네요. 이런 대접 받으면서까지 거래할 생각 전혀 없습니다. 오늘 통화는 여기서 끊겠습니다.',
        '단장님, 프로 세계에서 그런 막말은 곤란하죠. 더 들을 가치도 없으니 여기서 정리하겠습니다.',
      ]);
    }
    return '단장님, 협상 테이블에서 최소한의 예의는 지켜주셔야죠. 이런 분위기에서는 더 이상 대화하기 어렵습니다. 오늘은 여기서 일어나겠습니다.';
  }

  if (reason === 'user_walked') {
    if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
      return hashPick(seed, [
        '알겠습니다, 단장님. 서로 조건이 안 맞으면 어쩔 수 없죠. 나중에 상황 바뀌면 다시 전화 주시죠.',
        '아쉽지만 여기서 접죠. 트레이드 데드라인 전에 또 필요하신 게 있으면 연락 주세요.',
      ]);
    }
    return hashPick(seed, [
      '알겠습니다. 아쉽지만 이번엔 인연이 아닌가 보네요. 저희도 다른 구단 제안들을 살펴보겠습니다. 수고하셨습니다.',
      '네, 단장님 입장 잘 들었습니다. 이번 협상은 여기까지로 정리하겠습니다.',
    ]);
  }

  if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
    return hashPick(seed, [
      '단장님, 한참 얘기 나눠봤는데 양쪽 눈높이 차이가 너무 크네요. 오늘은 여기까지 하고 며칠 뒤에 시장 상황 보고 다시 얘기하죠.',
      '시간을 꽤 썼는데 서로 양보할 선이 안 겹치네요. 일단 이번 건은 보류하고 나중에 다시 보시죠.',
    ]);
  }
  return hashPick(seed, [
    '시간을 꽤 썼는데 아직 간극이 좀 크네요. 선수도 다른 팀 오퍼를 검토해야 해서, 일단 오늘은 여기서 접고 며칠 뒤에 다시 연락드리겠습니다.',
    '충분히 얘기를 나눴지만 지금은 합의점을 찾기 어렵네요. 며칠 뒤에 시장 분위기 보고 다시 연락드리겠습니다.',
  ]);
}

export function buildNaturalCbaBlockSpeech(params: {
  session: DialogueSession;
  warning: string;
}): string {
  const { session, warning } = params;
  if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
    return `잠깐만요, 단장님. 말씀하신 조건으로 돌려보니까 리그 사무국 규정에 걸리네요. "${warning}" — 이 부분부터 해결돼야 실제 트레이드 콜을 올릴 수 있습니다.`;
  }
  if (session.domain === 'staff_interview') {
    return `단장님, 합류 의향은 충분합니다만 구단 스태프 예산 한도가 부족한 것 같습니다. (${warning})`;
  }
  return `단장님, 의도는 고맙지만 그 조건은 NBA 샐러리캡 규정에 막혀서 계약서 제출 자체가 안 됩니다. (${warning}) 규정 안에 들어오게 조건을 조금 조정해 주시겠어요?`;
}

export function buildNaturalAgreementSpeech(params: {
  session: DialogueSession;
  voice: DialogueVoiceStyle;
  parsed: ParsedDialogueIntent;
  liveTerms: DialogueLiveTerms;
  rookieForcedReluctant: boolean;
  userTeam: Team;
}): string {
  const { session, voice, parsed, liveTerms, rookieForcedReluctant, userTeam } = params;
  const userKr = getKoreanTeamShort(userTeam);
  const seed = `${session.id}-agree-${session.turn}`;

  // ================= PHASE 34 RESOLUTIONS =================
  if (session.domain === 'player_meeting') {
    const tone = liveTerms.selectedChoice?.tone ?? 'balanced';
    if (tone === 'supportive') {
      return hashPick(seed, [
        `단장님이 그렇게 믿고 말씀해 주시니 마음이 확 놓이네요. 저도 라커룸 분위기 끌어올리고 코트에서 확실히 보답하겠습니다!`,
        `진심이 느껴집니다, 단장님. 걱정 내려놓고 다음 경기부터 더 독하게 뛰어보겠습니다!`,
      ]);
    }
    if (tone === 'firm' || tone === 'provocative') {
      return hashPick(seed, [
        `알겠습니다, 단장님. 말씀이 꽤 단호하시네요. 어쨌든 팀 원칙이 그렇다면 코트 위에서 실력으로 증명해 보이는 수밖에 없죠.`,
        `솔직히 조금 씁쓸하긴 하지만 단장님 기준이 뭔지는 확실히 알았습니다. 제 자리에서 최선을 다해 보겠습니다.`,
      ]);
    }
    return hashPick(seed, [
      `얘기 나누길 잘했네요, 단장님. 구단의 계획을 듣고 나니 납득이 됩니다. 팀 승리를 위해 제 역할에 집중하겠습니다.`,
      `명쾌하게 설명해 주셔서 감사합니다, 단장님. 서로 오해 없이 한 방향을 보게 됐으니 마음이 편해졌어요.`,
    ]);
  }

  if (session.domain === 'role_promise_meeting') {
    const res = liveTerms.rolePromiseResolution ?? 'renegotiate_role';
    if (res === 'promote_starter') {
      return hashPick(seed, [
        `약속 지켜주셔서 정말 감사합니다, 단장님! 선발 라인업에 이름 올려주신 만큼 코트에서 모든 걸 쏟아부어 증명하겠습니다!`,
        `역시 단장님은 믿을 만한 분이시네요. 주전 자리 맡겨주신 기대에 절대 실망시키지 않겠습니다!`,
      ]);
    }
    if (res === 'firm_stance') {
      return `알겠습니다, 단장님. 팀 기강과 감독님 전술이 우선이라는 말씀, 유쾌하진 않지만 프로로서 받아들이겠습니다.`;
    }
    return hashPick(seed, [
      `단장님이 이렇게 직접 설명하고 비전을 보여주니 이해가 됩니다. 당장은 벤치 핵심 역할이라도 팀 우승을 위해 흔쾌히 받아들이겠습니다.`,
      `좋습니다, 단장님. 그 믿음 하나 보고 한 발 양보하겠습니다. 식스맨이든 로테이션이든 팀 승리에 보탬이 되겠습니다!`,
    ]);
  }

  if (session.domain === 'press_conference') {
    return hashPick(seed, [
      `명쾌한 입장 감사합니다, 단장님! 방금 발언은 오늘 저녁 리그 헤드라인으로 바로 나가겠네요. 수고하셨습니다!`,
      `충분히 답변이 됐습니다, 단장님. 팬들과 리그 관계자들도 오늘 회견 내용을 아주 흥미롭게 지켜볼 것 같습니다. 이상 기자회견을 마치겠습니다.`,
    ]);
  }

  if (session.domain === 'owner_budget') {
    const projTxt = formatSpokenMoney(liveTerms.ownerBudgetContext?.projectedPayroll ?? userTeam.payroll);
    return hashPick(seed, [
      `좋네, 단장! 자네의 확신과 청사진을 들으니 나도 승부수를 던져볼 마음이 생겼네. ${projTxt} 한도까지 이번 시즌 사치세 예산을 예외 승인하겠네. 대신 반드시 성적으로 보답하게!`,
      `알겠네, 자네를 믿고 이번 한 번은 지갑을 열겠네. ${projTxt} 예산 예외 승인서에 서명하겠으니, ${userKr} 팬들이 열광할 만한 결과를 만들어 오게!`,
    ]);
  }

  if (session.domain === 'staff_interview') {
    const cand = liveTerms.staffCandidate;
    return hashPick(seed, [
      `단장님과 대화를 나눠보니 ${userKr}에서 정말 큰일을 해낼 수 있겠다는 확신이 들었습니다. 제안해 주신 조건으로 흔쾌히 합류하겠습니다!`,
      `훌륭한 비전입니다, 단장님! ${cand?.role === 'head_coach' ? '지휘봉을 맡겨주신 만큼 라커룸과 전술을 단단히 다지겠습니다.' : '현장에서 바로 시너지를 낼 수 있도록 준비하겠습니다.'} 계약서 진행하시죠!`,
    ]);
  }

  if (session.domain === 'inbox_event') {
    return hashPick(seed, [
      `명확한 지침 감사합니다, 단장님. 말씀하신 방향("${liveTerms.selectedChoice?.label ?? '결정안'}")으로 즉시 프론트오피스 조치를 실행하겠습니다.`,
      `알겠습니다, 단장님! 결정하신 대로 바로 관계자들과 선수단에 전달하고 후속 처리하겠습니다.`,
    ]);
  }

  // ================= PHASE 33 AGREEMENTS =================
  if (rookieForcedReluctant) {
    return `솔직히 ${liveTerms.rookieScalePct}%는 다른 1라운드 동기들 대우랑 비교하면 많이 섭섭하긴 합니다. 그래도 구단 입장이 그렇게 단호하시고 규정 범위 안이니 일단 받아들이겠습니다. 코트에서 실력으로 증명해 보이죠.`;
  }

  if (session.domain === 'trade_negotiation') {
    if (parsed.acceptCounter && liveTerms.counterOfferTerms) {
      return hashPick(seed, [
        `오, 저희 역제안을 흔쾌히 받아주시네요! 좋습니다, ${userKr} 단장님. 이 패키지라면 저희 보드진도 군말 없이 통과시킬 겁니다. 바로 리그 사무국에 트레이드 콜 넣으시죠!`,
        `깔끔하게 맞춰주셨네요, 단장님! 좋습니다, 딜 성사입니다. 지금 바로 사무국 승인 절차 들어가시죠!`,
      ]);
    }
    if (voice === 'win_now_buyer') {
      return hashPick(seed, [
        `좋습니다, 그 정도면 저희도 이번 시즌 승부 걸어볼 만하네요. 깔끔하게 합의하죠! 바로 리그 사무국 승인 절차 밟겠습니다.`,
        `오케이, 단장님! 이번 시즌 플레이오프 로스터에 딱 맞는 조각입니다. 거래 성사하시죠!`,
      ]);
    }
    return hashPick(seed, [
      `계산기 다시 두드려 봤는데, 이 정도면 서로 윈윈하는 깔끔한 딜이네요. 좋습니다, 단장님. 합의하시죠!`,
      `보드진에서도 최종 오케이 떨어졌습니다. 서로 필요한 걸 정확히 채운 딜이네요. 바로 트레이드 확정하시죠!`,
    ]);
  }

  if (session.domain === 'draft_trade') {
    return hashPick(seed, [
      `콜입니다, 단장님! 시간 끌 것 없이 바로 확정하죠. 지금 드래프트 본부에 픽 이동 통보하겠습니다!`,
      `좋습니다, 성사됐습니다! 시계 멈추기 전에 바로 리그 본부에 트레이드 보고 올리시죠!`,
    ]);
  }

  if (session.domain === 'rookie_scale') {
    if ((liveTerms.rookieScalePct ?? 120) >= 120) {
      return `역시 ${userKr} 프론트오피스는 화끈하시네요! 120% 풀 스케일 대우에 선수도 완전히 감동했습니다. 바로 도장 찍겠습니다!`;
    }
    return `좋습니다, 단장님. ${liveTerms.rookieScalePct}% 조건에 구단의 육성 계획까지 듣고 나니 믿음이 가네요. 기분 좋게 서명하겠습니다!`;
  }

  if (session.domain === 'buyout') {
    if (liveTerms.buyoutMode === 'market_sign') {
      return `단장님 말씀 듣고 나니 결심이 섰습니다. ${userKr} 유니폼 입고 플레이오프에서 모든 걸 쏟아부어 보죠. 지금 바로 합류하겠습니다!`;
    }
    return `그동안 배려해 주셔서 감사합니다, 단장님. 연봉 ${liveTerms.buyoutGivebackPct ?? 18}% 반납 조건으로 깔끔하게 정리하겠습니다. 구단도 이번 시즌 건승하시길 바랍니다.`;
  }

  if (session.domain === 'sign_and_trade') {
    return `양 구단과 선수 측 모두 조건에 만족했습니다! 사인앤트레이드 합의 완료입니다. 바로 서류 마무리하시죠, 단장님.`;
  }

  const sal = liveTerms.firstYearSalary ?? 0;
  const ask = liveTerms.askingSalary ?? sal;
  const isGenerous = ask > 0 && sal >= ask * 1.25;
  const yrs = liveTerms.years ?? 2;
  const spokenSal = formatSpokenMoney(sal);

  const hooks: string[] = [];
  if (isGenerous) {
    hooks.push(
      hashPick(seed, [
        `와, 첫해 연 ${spokenSal}까지 챙겨주실 줄은 몰랐습니다! 예상보다 훨씬 파격적인 대우네요.`,
        `첫해 연 ${spokenSal}이라니, 구단이 우리 선수를 얼마나 간절히 원하는지 단번에 느껴집니다!`,
      ])
    );
  } else if (parsed.acceptCounter) {
    hooks.push(`저희가 원하던 선을 그대로 맞춰주시다니 감사합니다, 단장님.`);
  } else {
    hooks.push(`좋습니다, 단장님! ${yrs}년에 첫해 연 ${spokenSal} 조건이면 선수도 충분히 납득할 만합니다.`);
  }

  const extras: string[] = [];
  if (liveTerms.option === 'PO') extras.push('마지막 해 플레이어 옵션');
  if (liveTerms.hasNtc) extras.push('트레이드 거부권');
  if (session.domain === 'fa_negotiation' && liveTerms.rolePromise === 'starter') {
    extras.push('주전 자리 보장');
  } else if (session.domain === 'fa_negotiation' && liveTerms.rolePromise === 'sixth_man') {
    extras.push('핵심 식스맨 역할');
  }

  if (extras.length > 0) {
    hooks.push(`게다가 ${extras.join('에 ')}까지 확실히 약속해 주시니 더 망설일 이유가 없네요.`);
  } else if (parsed.tones.includes('vision')) {
    hooks.push(`${userKr}에서 같이 우승 도전하자는 말씀에 선수 마음도 완전히 움직였습니다.`);
  }

  hooks.push(`지금 바로 구두 합의하겠습니다. 계약서 준비해 주시죠!`);
  return hooks.join(' ');
}

export function buildNaturalCounterReplySpeech(params: {
  session: DialogueSession;
  voice: DialogueVoiceStyle;
  parsed: ParsedDialogueIntent;
  liveTerms: DialogueLiveTerms;
  nextScore: number;
  prevScore: number;
  remainingTurns: number;
}): string {
  const { session, voice, parsed, liveTerms, nextScore, prevScore, remainingTurns } = params;
  const spokenCounter = formatSpokenCounterOffer(session.domain, liveTerms);
  const seed = `${session.id}-turn-${session.turn + 1}-${nextScore}`;

  // ================= PHASE 34 MID-TURN REPLIES =================
  if (session.domain === 'owner_budget') {
    const segs: string[] = [];
    if (parsed.tones.includes('vision')) {
      segs.push('우승과 파이널 흥행 얘기는 솔깃하군. 플레이오프 홈 경기가 늘어나면 수익이 따라오는 건 사실이지.');
    } else if (parsed.tones.includes('money') || parsed.tones.includes('firm')) {
      segs.push('재정 효율과 샐러리캡 구조를 나름대로 고민한 흔적은 보이는군.');
    } else if (parsed.tones.includes('apology')) {
      segs.push('자네의 정중한 태도는 알겠네만, 구단 재정은 감정으로 결정할 수 없어.');
    } else {
      segs.push('아직은 사치세 폭탄을 감수할 만큼 확신이 서진 않네.');
    }
    segs.push(
      nextScore >= 64
        ? '거의 설득이 되어 가는군. 우승 성적에 대한 자네의 확실한 각오나 재정 방어 계획을 한 번만 더 들려주게.'
        : '좀 더 설득력 있는 우승 비전이나 향후 수익·캡 관리 계획을 구체적으로 대보게.'
    );
    return segs.join(' ');
  }

  if (session.domain === 'staff_interview') {
    const segs: string[] = [];
    if (parsed.tones.includes('vision') || parsed.tones.includes('role_trust')) {
      segs.push('구단의 비전과 저에 대한 신뢰는 확실히 느껴집니다.');
    } else {
      segs.push('말씀하신 방향은 잘 이해했습니다.');
    }
    segs.push(
      nextScore >= 64
        ? '마음이 거의 굳어졌네요. 마지막으로 합류 시 전술적 신뢰와 장기적인 지원 의사만 확인해 주시면 바로 수락하겠습니다.'
        : '조금 더 구체적으로 우리 팀을 어떻게 우승권으로 끌어올릴 생각인지 들려주시겠어요?'
    );
    return segs.join(' ');
  }

  if (session.domain === 'role_promise_meeting' || session.domain === 'player_meeting') {
    const segs: string[] = [];
    if (parsed.tones.includes('role_trust') || parsed.tones.includes('vision')) {
      segs.push('단장님이 저를 신경 쓰고 계신다는 건 어느 정도 느껴집니다.');
    } else if (parsed.tones.includes('firm')) {
      segs.push('팀 원칙을 강조하시는 건 알겠는데, 선수 입장에선 당장 코트 위 입지가 걸린 문제라 쉽게 넘기기 어렵네요.');
    } else {
      segs.push('말씀은 알겠습니다만 아직 완전히 마음이 풀리진 않네요.');
    }
    segs.push('앞으로 제 출전 역할과 팀 내 비중을 어떻게 챙겨주실지 조금 더 분명하게 약속해 주실 수 있나요?');
    return segs.join(' ');
  }

  if (session.domain === 'press_conference') {
    return hashPick(seed, [
      '흥미로운 답변이네요, 단장님. 한 가지만 더 확인하겠습니다 — 방금 말씀하신 기조를 앞으로 트레이드나 로스터 운영에도 그대로 유지하실 계획이십니까?',
      '단장님 발언이 꽤 주목받을 것 같습니다. 팬들에게 전할 최종 메시지로 한 문장만 더 정리해 주시겠어요?',
    ]);
  }

  if (session.domain === 'inbox_event') {
    return '단장님 의견 잘 들었습니다. 방금 말씀하신 방향대로 최종 확정해서 바로 실행에 옮겨도 될까요?';
  }

  // ================= PHASE 33 MID-TURN REPLIES =================
  const segments: string[] = [];

  if (parsed.tones.includes('rude')) {
    segments.push('단장님, 말투가 꽤 거칠어지시네요. 감정적으로 나오시면 될 협상도 어그러집니다.');
  } else if (parsed.tones.includes('ultimatum')) {
    segments.push(
      nextScore >= 65
        ? '마지막 제안이라고 못 박으시니 저도 진지하게 고민되긴 하네요...'
        : '최후통첩으로 압박하신다고 없는 가치가 생기진 않습니다, 단장님.'
    );
  } else if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
    if (parsed.cashUsd && parsed.cashUsd > 0) {
      segments.push(
        `현금 ${formatSpokenMoney(parsed.cashUsd)}까지 얹어주시는 성의는 고맙습니다만, 솔직히 현금만으로는 선수 가치 차이를 다 메우기 어렵습니다.`
      );
    } else if (parsed.pickProtection === 'unprotected') {
      segments.push('1라운드 픽 보호를 풀어주신다고요? 그건 확실히 귀가 솔깃해지는 조건이네요.');
    } else if (parsed.wantSwap) {
      segments.push('픽 스왑 옵션을 열어두시는 건 나쁘지 않은 카드입니다.');
    } else if (parsed.tones.includes('firm') || parsed.tones.includes('vision')) {
      segments.push(
        voice === 'win_now_buyer'
          ? '양 팀 핏 얘기는 맞는데, 우리 입장에선 당장 로스터 업그레이드 폭이 살짝 모자라요.'
          : voice === 'pick_collector'
            ? '취지는 공감합니다만, 저희 리빌딩 기준에서는 드래프트 자산 보강이 조금 더 필요합니다.'
            : '취지는 공감합니다. 그래도 냉정하게 자산 가치만 놓고 보면 아직 저희가 살짝 밑지는 장사거든요.'
      );
    } else {
      segments.push(hashPick(seed, ['말씀하신 내용은 잘 들었습니다.', '제안 의도는 충분히 파악했습니다.']));
    }
  } else if (session.domain === 'rookie_scale') {
    const pct = liveTerms.rookieScalePct ?? 100;
    if (pct < 100) {
      segments.push(
        `단장님, 1라운드 신인한테 ${pct}%는 좀 너무 짭니다. 에이전트 입장에서도 선수를 설득할 명분이 안 서요.`
      );
    } else {
      segments.push(`${pct}%로 올려주신 건 감사하지만, 리그 관례인 120%에 비해 아직 조금 아쉽네요.`);
    }
  } else if (session.domain === 'buyout') {
    if (liveTerms.buyoutMode === 'own_waive') {
      segments.push(
        `구단 캡 사정은 이해합니다만, 연봉 ${liveTerms.buyoutGivebackPct ?? 20}%를 한 번에 깎는 건 선수 쪽에서도 부담이 큽니다.`
      );
    } else {
      segments.push('우승 의지는 느껴지는데, 제가 플레이오프에서 정말 뛸 자리가 있는지 확신이 좀 더 필요해요.');
    }
  } else {
    const sal = liveTerms.firstYearSalary ?? 0;
    const ask = liveTerms.askingSalary ?? 0;
    if (parsed.salaryUsd !== undefined && ask > 0 && sal < ask * 0.85) {
      if (nextScore >= 64) {
        segments.push(
          `연 ${formatSpokenMoney(sal)} 자체는 시장가보다 낮긴 한데, 구단이 챙겨주신 조건과 진심이 느껴져서 꽤 고민되네요.`
        );
      } else {
        segments.push(
          `연 ${formatSpokenMoney(sal)}요? 단장님, 솔직히 시장가랑 차이가 좀 큽니다. 그 금액이면 다른 구단 제안을 먼저 볼 수밖에 없어요.`
        );
      }
    } else if (parsed.option === 'TO') {
      segments.push('팀 옵션이 들어가면 선수 입장에서 리스크가 너무 커집니다. 차라리 플레이어 옵션으로 바꿔주시면 분위기가 확 달라질 텐데요.');
    } else if (parsed.option === 'PO' || parsed.rolePromise === 'starter') {
      segments.push('옵션이나 역할 쪽에서 성의를 보여주신 건 확실히 플러스 요인입니다.');
    } else if (parsed.tones.includes('vision') && voice === 'growth_mentor') {
      segments.push('우승 비전도 좋지만, 아직 젊은 선수라 확실한 계약 규모랑 주전 보장이 먼저 받쳐줘야 합니다.');
    } else if (parsed.tones.includes('vision') || parsed.tones.includes('role_trust')) {
      segments.push('구단의 비전과 선수에 대한 신뢰는 진심으로 느껴집니다.');
    } else if (parsed.tones.includes('apology')) {
      segments.push('그렇게 정중하게 말씀해 주시니 저도 최대한 맞춰보고 싶긴 합니다.');
    } else {
      segments.push('제안해 주신 방향은 이해했습니다.');
    }
  }

  const scoreDelta = nextScore - prevScore;
  if (nextScore >= 66) {
    segments.push(hashPick(seed, ['거의 다 왔어요, 정말 한 끗 차이입니다.', '이제 진짜 턱밑까지 왔네요.']));
  } else if (scoreDelta >= 6) {
    segments.push(hashPick(seed, ['아까보다는 훨씬 얘기가 되는 쪽으로 가까워졌네요.', '분위기가 한결 좋아졌습니다.']));
  } else if (nextScore < 42) {
    segments.push('지금 조건으로는 아직 간극이 꽤 큽니다.');
  }

  if (spokenCounter) {
    if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
      segments.push(
        hashPick(seed, [
          `여기에 ${spokenCounter}만 더 보태주시면 오늘 바로 거래 성사시키겠습니다. 어떠신가요?`,
          `딱 ${spokenCounter} 정도만 추가해 주시면 저희도 더 안 따지고 오케이하겠습니다.`,
          `${spokenCounter} 정도만 얹어주시면 지금 바로 리그 사무국에 콜 넣을 준비가 돼 있습니다.`,
        ])
      );
    } else if (session.domain === 'buyout' && liveTerms.buyoutMode === 'own_waive') {
      segments.push(`차라리 ${spokenCounter}에서 깔끔하게 타협하시죠. 그럼 선수도 바로 사인할 겁니다.`);
    } else {
      segments.push(
        hashPick(seed, [
          `${spokenCounter} 선까지만 맞춰주시면 바로 도장 찍겠습니다.`,
          `저희 쪽 희망선인 ${spokenCounter} 정도로만 조율해 주시면 오늘 바로 마무리할 수 있어요.`,
          `${spokenCounter} 정도만 맞춰주시면 다른 팀 전화 안 받고 바로 사인하겠습니다.`,
        ])
      );
    }
  } else {
    segments.push('조금만 더 성의를 보여주시면 다시 진지하게 검토해 보겠습니다.');
  }

  if (remainingTurns === 1) {
    segments.push('시간이 많지 않아서 다음 제안이 사실상 마지막 기회가 될 것 같네요.');
  }

  return segments.join(' ');
}

export function buildNaturalQuickPrompts(params: {
  domain: DialogueDomain;
  userTeam: Team;
  playerName?: string;
  liveTerms: DialogueLiveTerms;
}): DialogueQuickPrompt[] {
  const { domain, userTeam, playerName = '선수', liveTerms } = params;
  const userKr = getKoreanTeamShort(userTeam);
  const spokenCounter = formatSpokenCounterOffer(domain, liveTerms);
  const roleTxt = formatSpokenRole(liveTerms.rolePromise);

  // ================= PHASE 34 QUICK PROMPTS =================
  if (domain === 'player_meeting') {
    const choices = liveTerms.meetingTopic?.choices ?? [];
    if (choices.length > 0) {
      return choices.slice(0, 3).map((c, idx) => ({
        id: `pm-qp-${c.id}`,
        label: idx === 0 ? '🤝 지지 · 신뢰 약속' : idx === 1 ? '⚖️ 균형 · 팀 비전 설득' : '🔥 원칙 · 프로의식 강조',
        text: c.label,
        tone: c.tone === 'supportive' ? 'role_trust' : c.tone === 'firm' ? 'firm' : 'vision',
      }));
    }
  }

  if (domain === 'role_promise_meeting') {
    return [
      {
        id: 'rp-promote',
        label: '⭐ 주전 선발 즉시 복귀 보장',
        text: `약속은 반드시 지킵니다. 다음 경기부터 주전 선발 라인업에 바로 올려 출전 시간을 확실히 보장할게요.`,
        tone: 'role_trust',
      },
      {
        id: 'rp-reneg',
        label: '🏆 우승 비전으로 식스맨 설득',
        text: `팀 전체 우승 밸런스를 위해 벤치 에이스 식스맨 역할이 꼭 필요합니다. 클러치 타임에 자네를 세울 테니 믿고 따라와 줘.`,
        tone: 'vision',
      },
      {
        id: 'rp-firm',
        label: '⚖️ 감독 전술·팀 기강 원칙 고수',
        text: `개인 약속보다 팀 승리와 감독 로테이션 원칙이 우선입니다. 코트에서 실력으로 다시 주전 자리를 쟁취해 주세요.`,
        tone: 'firm',
      },
    ];
  }

  if (domain === 'press_conference') {
    const choices = liveTerms.pressQuestion?.choices ?? [];
    if (choices.length > 0) {
      return choices.slice(0, 3).map((c, idx) => ({
        id: `pc-qp-${c.id}`,
        label: idx === 0 ? '🛡️ 선수단 전폭 지지' : idx === 1 ? '📊 냉정·전략적 입장' : '🔥 승부수 · 강한 메시지',
        text: c.label,
        tone: c.tone === 'supportive' ? 'role_trust' : c.tone === 'firm' ? 'firm' : 'vision',
      }));
    }
  }

  if (domain === 'owner_budget') {
    return [
      {
        id: 'ob-ring',
        label: '🏆 우승 & 플레이오프 흥행 수익 어필',
        text: `구단주님, 지금이 바로 우승 창입니다. 이번 투자가 파이널 진출과 홈 경기 흥행 수익으로 몇 배 이상 돌아올 겁니다!`,
        tone: 'vision',
      },
      {
        id: 'ob-plan',
        label: '📊 샐러리캡 관리 & 향후 절감 약속',
        text: `무작정 돈을 쓰는 게 아닙니다. 합리적인 계약 구조로 차기 시즌 이후 리피터 세금 폭탄은 철저히 방어하겠습니다.`,
        tone: 'firm',
      },
      {
        id: 'ob-trust',
        label: '🙏 단장 신뢰 기반 최종 승인 요청',
        text: `사치세 부담이 크신 건 죄송하지만, 저를 믿고 한 번만 예산 예외를 승인해 주시면 성적으로 반드시 보답하겠습니다.`,
        tone: 'apology',
      },
    ];
  }

  if (domain === 'staff_interview') {
    return [
      {
        id: 'si-vision',
        label: '🏆 팀 우승 비전 & 전술적 신뢰 약속',
        text: `${userKr}의 핵심 방향성과 완벽히 맞습니다. 전술적 자율성과 프론트오피스의 전폭적인 지원을 약속드릴 테니 함께 우승을 만듭시다!`,
        tone: 'vision',
      },
      {
        id: 'si-culture',
        label: '🤝 선수단 신뢰 & 장기 육성 환경 강조',
        text: `우리 젊은 코어와 베테랑 모두 코치님의 철학을 따를 준비가 돼 있습니다. 장기적인 신뢰를 바탕으로 같이 가시죠.`,
        tone: 'role_trust',
      },
      {
        id: 'si-confirm',
        label: '✍️ 조건 합의 · 즉시 합류 제안',
        text: `좋습니다, 제시된 연봉과 기간 조건으로 오늘 바로 계약에 합의하시죠!`,
        tone: 'money',
      },
    ];
  }

  if (domain === 'inbox_event') {
    const choices = liveTerms.inboxEventRef?.event.choices ?? [];
    return choices.slice(0, 3).map((c, idx) => ({
      id: `ie-qp-${c.id}`,
      label: `${idx + 1}. ${c.label.slice(0, 22)}${c.label.length > 22 ? '…' : ''}`,
      text: c.label,
      tone: c.tone === 'supportive' ? 'role_trust' : c.tone === 'firm' ? 'firm' : 'vision',
    }));
  }

  // ================= PHASE 33 QUICK PROMPTS =================
  if (domain === 'fa_negotiation') {
    const co = liveTerms.counterOfferTerms;
    return [
      {
        id: 'fa-vision',
        label: '🏆 우승 비전 + 역할 어필',
        text: `${userKr}에서 우승 도전하는 데 꼭 필요한 조각입니다. ${roleTxt} 확실히 보장할 테니 같이 가시죠.`,
        tone: 'vision',
      },
      {
        id: 'fa-sweeten',
        label: '💰 PO 포함 조건 상향',
        text: co?.firstYearSalary
          ? `첫해 연 ${formatSpokenMoney(co.firstYearSalary)}에 ${co.years ?? liveTerms.years ?? 2}년, 마지막 해 플레이어 옵션까지 챙겨드릴게요.`
          : `현재 조건에 마지막 해 플레이어 옵션까지 넣어드리겠습니다.`,
        tone: 'money',
      },
      {
        id: 'fa-firm',
        label: '⚖️ 샐러리캡 한계 설득',
        text: `솔직히 우리 팀 샐러리캡 사정상 지금이 최선을 다한 금액입니다. 대신 코트 위에서 확실한 신뢰로 보답하겠습니다.`,
        tone: 'firm',
      },
      ...(spokenCounter
        ? [
            {
              id: 'fa-accept-counter',
              label: '🤝 역제안 그대로 수락',
              text: `좋습니다, 말씀하신 ${spokenCounter} 조건 그대로 받아들이겠습니다. 바로 계약하시죠!`,
              tone: 'money' as const,
            },
          ]
        : []),
    ];
  }

  if (domain === 'contract_extension') {
    const co = liveTerms.counterOfferTerms;
    return [
      {
        id: 'ext-core',
        label: '🤝 프랜차이즈 핵심 신뢰',
        text: `${josa(playerName, '은/는')} ${userKr}의 얼굴이자 미래입니다. FA 시장 보낼 생각 없으니 여기서 오래 함께 우승합시다.`,
        tone: 'role_trust',
      },
      {
        id: 'ext-raise',
        label: '💰 연봉 상향 + PO 제시',
        text: co?.firstYearSalary
          ? `첫해 연 ${formatSpokenMoney(co.firstYearSalary)}에 ${co.years ?? liveTerms.years ?? 4}년, 플레이어 옵션까지 붙여드리겠습니다.`
          : `마지막 해 플레이어 옵션을 추가해서 선수 측 선택권을 보장할게요.`,
        tone: 'money',
      },
      {
        id: 'ext-cap',
        label: '⚖️ 우승 로스터 유지 설득',
        text: `주변 우승 전력까지 같이 지켜야 하니 이 정도 선에서 맞춰주시면 팀도 선수도 윈윈입니다.`,
        tone: 'vision',
      },
      ...(spokenCounter
        ? [
            {
              id: 'ext-accept',
              label: '✍️ 역제안 조건 수락',
              text: `알겠습니다. 에이전트 측에서 말씀하신 ${spokenCounter} 조건 그대로 연장 계약 합의하시죠.`,
              tone: 'money' as const,
            },
          ]
        : []),
    ];
  }

  if (domain === 'rookie_scale') {
    return [
      {
        id: 'rs-full',
        label: '✨ 120% 풀 스케일 존중',
        text: `1라운드 지명 신인답게 관례대로 120% 풀 스케일로 대우해 드리겠습니다. 기분 좋게 시작하시죠!`,
        tone: 'money',
      },
      {
        id: 'rs-role',
        label: '🌟 육성·출전 기회 설득',
        text: `팀 캡 유연성 때문에 ${liveTerms.rookieScalePct ?? 105}%로 시작하지만, 첫 시즌부터 확실한 출전 기회와 최고의 육성을 보장하겠습니다.`,
        tone: 'role_trust',
      },
      {
        id: 'rs-mid',
        label: '⚖️ 110% 절충안 제안',
        text: `서로 한 발씩 양보해서 110% 스케일 선에서 기분 좋게 합의하면 어떨까요?`,
        tone: 'firm',
      },
    ];
  }

  if (domain === 'buyout') {
    if (liveTerms.buyoutMode === 'market_sign') {
      return [
        {
          id: 'bo-ring',
          label: '🏆 플레이오프 우승 도전',
          text: `남은 시즌 플레이오프에서 베테랑의 경험이 절실합니다. ${userKr}에서 같이 반지에 도전해 보시죠!`,
          tone: 'vision',
        },
        {
          id: 'bo-role',
          label: '🔥 식스맨·클러치 역할 보장',
          text: `벤치 핵심 식스맨 역할을 보장할게요. 승부처 클러치 타임에 코트에 세우겠습니다.`,
          tone: 'role_trust',
        },
        {
          id: 'bo-apology',
          label: '🤝 진심 어린 설득',
          text: `일할 미니멈이라 아쉽겠지만, 플레이오프 큰 무대에서 내년 FA 가치를 제대로 끌어올릴 기회를 드리겠습니다.`,
          tone: 'apology',
        },
      ];
    }
    return [
      {
        id: 'bo-free',
        label: '🏆 우승팀 이적 자유 보장',
        text: `원하시는 컨텐더 팀으로 자유롭게 갈 수 있게 바로 풀어드리겠습니다. 연봉 ${liveTerms.buyoutGivebackPct ?? 20}% 반납으로 원만히 정리하시죠.`,
        tone: 'vision',
      },
      {
        id: 'bo-respect',
        label: '🙏 헌신 감사 & 절충',
        text: `그동안 팀을 위해 애써주셔서 진심으로 감사합니다. ${spokenCounter ?? '16% 반납선'}에서 깔끔하게 마무리하시죠.`,
        tone: 'apology',
      },
      {
        id: 'bo-firm',
        label: '⚖️ 데드캡 절감 필요성',
        text: `구단 샐러리캡 사정상 최소 ${liveTerms.buyoutGivebackPct ?? 20}% 정도는 양보해 주셔야 즉시 방출이 가능합니다.`,
        tone: 'firm',
      },
    ];
  }

  if (domain === 'sign_and_trade') {
    const co = liveTerms.counterOfferTerms;
    return [
      {
        id: 'snt-winwin',
        label: '🤝 3자 윈윈 설득',
        text: `원소속 팀도 공짜로 놓치는 대신 자산을 챙기고, 선수도 원하는 계약을 얻는 완벽한 윈윈 구조입니다.`,
        tone: 'vision',
      },
      {
        id: 'snt-sweeten',
        label: '💰 연봉·PO 소폭 보강',
        text: co?.firstYearSalary
          ? `선수 조건을 ${co.years ?? 3}년 첫해 연 ${formatSpokenMoney(co.firstYearSalary)}, 플레이어 옵션 포함으로 맞춰드리겠습니다.`
          : `플레이어 옵션을 추가해서 선수 측 요구를 최대한 존중하겠습니다.`,
        tone: 'money',
      },
      {
        id: 'snt-firm',
        label: '⚖️ 1st Apron 하드캡 설명',
        text: `사인앤트레이드 하드캡 규정 때문에 더 이상 연봉을 올리긴 어렵습니다. 이 선에서 다 같이 합의하시죠.`,
        tone: 'firm',
      },
    ];
  }

  if (domain === 'draft_trade') {
    return [
      {
        id: 'dt-clock',
        label: '⏱️ 지명 시계 압박 · 즉시 결단',
        text: `시계가 얼마 안 남았습니다! 지금 테이블 위에서 우리 패키지가 제일 확실한 오퍼니까 바로 결정하시죠.`,
        tone: 'firm',
      },
      {
        id: 'dt-protect',
        label: '🎯 미래 1R 비보호 완화',
        text: `미래 1라운드 픽 보호를 풀고 비보호로 맞춰드릴게요. 대신 지금 순번을 넘겨주세요.`,
        tone: 'money',
      },
      ...(spokenCounter
        ? [
            {
              id: 'dt-accept-counter',
              label: '✨ 워룸 역제안 수락',
              text: `좋습니다, ${spokenCounter} 추가하는 조건 그대로 받겠습니다. 바로 확정하시죠!`,
              tone: 'money' as const,
            },
          ]
        : []),
    ];
  }

  return [
    {
      id: 'tr-fit',
      label: '📊 양 팀 로스터 핏 강조',
      text: `서로 필요한 포지션이랑 타임라인이 딱 맞아떨어지는 공정한 딜입니다. 이대로 바로 거래하시죠.`,
      tone: 'firm',
    },
    {
      id: 'tr-unprotect',
      label: '🎯 픽 보호 완화 / 스왑 제안',
      text: `1라운드 픽 보호 조건을 완화하거나 픽 스왑을 열어둘 의향이 있습니다. 대신 선수 구성은 그대로 가시죠.`,
      tone: 'money',
    },
    {
      id: 'tr-vision',
      label: '🤝 상호 신뢰 · 빠른 합의',
      text: `단장님 구단 방향성을 최대한 배려해서 맞춘 패키지입니다. 여기서 깔끔하게 정리하고 다음 무브 준비하시죠.`,
      tone: 'vision',
    },
    ...(spokenCounter
      ? [
          {
            id: 'tr-accept-counter',
            label: '✨ 역제안 패키지 수락',
            text: `알겠습니다, 단장님. 말씀하신 ${spokenCounter} 얹는 조건 그대로 수락할게요. 바로 트레이드 콜 넣으시죠!`,
            tone: 'money' as const,
          },
        ]
      : []),
  ];
}

export function formatRoleResolutionLabel(action?: RolePromiseResolutionAction): string {
  if (action === 'promote_starter') return '주전 선발 승격 보장';
  if (action === 'firm_stance') return '감독 전술 · 팀 기강 원칙 고수';
  return 'GM 신뢰로 식스맨/로테이션 재협상';
}
