import type {
  ContractOptionType,
  DialogueDomain,
  DialogueLiveTerms,
  DialogueQuickPrompt,
  DialogueSession,
  FaRolePromise,
  ParsedDialogueIntent,
  PickProtectionType,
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
  | 'warroom_clock';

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
  // Hangul syllable
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0;
  }
  // Digits: 0(영), 1(일), 3(삼), 6(육), 7(칠), 8(팔) have batchim
  if (/[013678]/.test(lastChar)) return true;
  if (/[2459]/.test(lastChar)) return false;
  // Common English final consonants (n, m, l, r, k, t, p, g, d, b, s? s -> 스 no batchim)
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
  // 으로/로 (ㄹ batchim uses 로)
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

/**
 * 구어체 한국어 달러 표기:
 * 12_000_000 -> "1,200만 달러"
 * 135_520_000 -> "1억 3,552만 달러"
 * 6_060_000 -> "606만 달러"
 */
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

/**
 * 역제안(Counter-Offer)을 시스템 브래킷 없이 자연스러운 한국어 구어체로 번역한다.
 */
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

  // Trade / Draft Trade counter-offer parsing from summary string into natural Korean
  const note = liveTerms.counterOfferNote ?? '';
  if (!note) return null;

  // Example: "역제안 추가 자산: 2027 2R → BOS + 2028 2R → BOS"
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

  // FA negotiation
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
  } = params;

  const userKr = getKoreanTeamShort(userTeam);
  const userFull = getKoreanTeamFull(userTeam);
  const partnerKr = partnerTeam ? getKoreanTeamShort(partnerTeam) : '';
  const spokenCounter = formatSpokenCounterOffer(domain, liveTerms);

  let intro = '';

  if (domain === 'fa_negotiation') {
    const askTxt = formatSpokenMoney(askingSalary);
    if (voice === 'growth_mentor') {
      intro = `안녕하세요, ${userKr} 단장님. ${playerName} 에이전트입니다. 사실 우리 선수는 지금 커리어에서 제일 중요한 시기라 돈 몇 푼보다 확실한 출전 시간과 성장을 가장 크게 보고 있어요. 시장 분위기는 연 ${askTxt} 선인데, ${userKr}에서는 어떤 그림을 그리고 계신가요?`;
    } else if (voice === 'ring_veteran') {
      intro = `반갑습니다, ${userKr} 단장님. ${playerName} 측입니다. 아시다시피 이제 커리어에서 우승 반지가 가장 간절한 시기예요. 연봉은 연 ${askTxt} 안팎이면 충분하지만, 정말 6월까지 우승 경쟁을 할 수 있는 팀인지가 중요합니다.`;
    } else if (voice === 'loyal_franchise') {
      intro = `단장님, 안녕하세요. ${playerName} 에이전트입니다. 선수 본인은 정든 팀과 계속 가고 싶은 마음이 크지만, 시장 기준이 연 ${askTxt} 정도라 구단에서도 그에 걸맞은 성의는 보여주셔야 할 것 같습니다.`;
    } else {
      intro = `시간 내주셔서 감사합니다, ${userFull} 단장님. ${playerName} 에이전트입니다. 솔직히 말씀드리면 지금 다른 구단들에서도 꽤 적극적으로 연락이 오고 있어요. 최소 연 ${askTxt} 선은 맞춰주셔야 본격적으로 얘기가 될 텐데, 어떤 조건을 생각 중이신가요?`;
    }
  } else if (domain === 'contract_extension') {
    const askTxt = formatSpokenMoney(askingSalary);
    if (voice === 'star_shark') {
      intro = `단장님, 자리 마련해 주셔서 감사합니다. ${playerName}도 ${userKr}에 애정이 깊지만, 내년 FA 시장 나가면 맥스급 경쟁이 붙을 선수예요. 지금 연장 도장을 찍으려면 최소 연 ${askTxt} 선의 확실한 대우가 필요합니다.`;
    } else {
      intro = `안녕하세요, 단장님. ${playerName} 연장 계약 건으로 뵙자고 했습니다. 선수도 ${userKr}에서 오래 뛰고 싶어 해요. 다만 시장가 기준 첫해 연 ${askTxt} 정도는 맞춰주셔야 서로 기분 좋게 합의할 수 있을 것 같습니다.`;
    }
  } else if (domain === 'rookie_scale') {
    intro = `지명해 주셔서 정말 감사합니다, ${userKr} 단장님! ${playerName}도 1라운드 ${pickNumber}순위로 뽑혀서 엄청 들떠 있습니다. 아시다시피 NBA 1라운드 신인은 120% 풀 스케일로 계약하는 게 관례라, 기분 좋게 그 조건으로 시작했으면 하는데 구단 생각은 어떠신가요?`;
  } else if (domain === 'buyout') {
    if (buyoutMode === 'market_sign') {
      const prevKr = prevTeamAbbr ? (TEAM_KR_SHORT[prevTeamAbbr] ?? prevTeamAbbr) : '전 소속팀';
      intro = `단장님, 반갑습니다. ${playerName}입니다. ${prevKr}에서 연봉 일부까지 포기하고 나온 건 딱 하나, 남은 시즌 플레이오프 무대에서 우승에 도전하고 싶어서예요. ${userKr}에 합류하면 저한테 어떤 역할을 맡겨주실 생각이신가요?`;
    } else {
      intro = `단장님, ${playerName} 바이아웃 건으로 연락드렸습니다. 선수도 우승 도전할 팀으로 옮기고 싶어 하긴 하는데, 남은 연봉 ${formatSpokenMoney(currentSalary)} 중에서 너무 많이 깎긴 어렵습니다. 구단에서는 몇 퍼센트 정도 반납을 생각하고 계신가요?`;
    }
  } else if (domain === 'sign_and_trade') {
    intro = `단장님, ${partnerKr} 프론트오피스랑 ${playerName} 에이전트가 같이 통화 연결됐습니다. 사인앤트레이드는 선수 계약 조건이랑 ${partnerKr} 쪽 보상 패키지 둘 다 맞아떨어져야 진행되잖아요. 일단 보내주신 초안부터 같이 짚어보죠.`;
  } else if (domain === 'trade_negotiation') {
    const gmName = partnerTeam?.gm.name ?? '상대 단장';
    if (voice === 'win_now_buyer') {
      intro = `여보세요, ${userKr} 단장님. ${partnerKr}의 ${gmName}입니다. 보내주신 트레이드 안은 바로 받아봤어요. 아시다시피 저희는 당장 이번 시즌 우승 노리는 입장이라, 전력에 확실히 플러스가 아니면 움직이기 어렵습니다.`;
    } else if (voice === 'pick_collector') {
      intro = `반갑습니다, ${userKr} 단장님. ${partnerKr} 단장 ${gmName}입니다. 제안서 꼼꼼히 봤는데요, 저희 팀은 지금 미래 드래프트 자산이랑 젊은 코어 모으는 데 집중하고 있어요. 그 관점에서 말씀드리겠습니다.`;
    } else {
      intro = `여보세요, ${userKr} 단장님. ${partnerKr}의 ${gmName}입니다. 보내주신 패키지, 분석팀이랑 같이 펼쳐놓고 검토해 봤어요.`;
    }
  } else {
    // draft_trade
    const gmName = partnerTeam?.gm.name ?? '상대 단장';
    intro = `핫라인 연결됐습니다, ${userKr} 단장님! ${partnerKr} 워룸의 ${gmName}입니다. 지명 시계 돌아가고 있으니까 빙빙 돌리지 말고 바로 본론으로 가죠.`;
  }

  // Natural follow-up sentence reflecting the live evaluation
  let reaction = '';
  if (!cbaValid) {
    reaction = `\n\n그런데 잠깐만요, 보내주신 초안이 리그 샐러리캡 규정에 걸리는 것 같네요. (${cbaWarning ?? 'CBA 규정 확인 필요'}) 규정부터 먼저 맞춰서 다시 제안해 주실 수 있을까요?`;
  } else if (canAgreeNow) {
    reaction =
      domain === 'trade_negotiation' || domain === 'draft_trade'
        ? `\n\n어, 의외로 초안 밸런스가 꽤 괜찮네요! 이 조건 그대로 진행하실 의향이 확실하면 오늘 바로 딜 마무리할 수도 있겠습니다.`
        : `\n\n일단 가져오신 초안 자체는 꽤 매력적입니다. 단장님 구상만 조금 더 들려주시면 크게 오래 끌지 않고 합의할 수 있을 것 같네요.`;
  } else if (spokenCounter) {
    if (domain === 'trade_negotiation' || domain === 'draft_trade') {
      reaction = `\n\n솔직히 지금 초안만으로는 저희가 좀 손해 보는 느낌이에요. 여기에 ${josa(spokenCounter, '은/는')} 더 얹어주셔야 보드진에 보고하고 도장 찍을 수 있습니다.`;
    } else if (domain === 'rookie_scale') {
      reaction = `\n\n그런데 ${liveTerms.rookieScalePct ?? 100}%는 타 구단 1라운드 대우랑 비교하면 좀 아쉽네요. 최소 ${spokenCounter} 선은 맞춰주셨으면 좋겠습니다.`;
    } else if (domain === 'buyout' && buyoutMode === 'own_waive') {
      reaction = `\n\n${liveTerms.buyoutGivebackPct ?? 20}% 반납은 선수 입장에서 좀 부담스럽네요. ${spokenCounter} 정도라면 바로 합의서 쓸 의향이 있습니다.`;
    } else {
      reaction = `\n\n솔직히 지금 초안은 기대에 조금 못 미치네요. 저희 쪽에서는 ${spokenCounter} 정도는 되어야 고개를 끄덕일 수 있을 것 같습니다.`;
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

  if (session.domain === 'fa_negotiation' || session.domain === 'contract_extension') {
    const lines =
      voice === 'star_shark'
        ? [
            '단장님, 뜸 들이실 시간 없습니다. 대충 연봉 얼마에 몇 년 생각 중이신지 숫자부터 꺼내 보시죠.',
            '고민하실 건 충분히 이해합니다만, 저희도 다른 팀 전화 기다리는 중이라서요. 원하시는 연봉이랑 옵션 조건을 편하게 말씀해 주세요.',
          ]
        : [
            '천천히 생각해 보셔도 괜찮습니다, 단장님. 다만 대략 연봉 어느 선에 계약 기간 몇 년, 그리고 어떤 역할을 맡기실지 감만이라도 잡아주실 수 있을까요?',
            '말씀하신 취지는 잘 알겠어요. 혹시 구체적으로 생각하시는 연봉이나 플레이어 옵션 여부, 출전 역할이 있으시면 편하게 얘기해 주세요.',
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

  // Trade / Draft Trade / S&T
  return hashPick(seed, [
    '단장님, 지금 패키지를 그대로 밀고 가실 건지, 아니면 픽 보호 조건이나 현금을 조금 조정해 보실 건지 방향을 알려주시겠어요?',
    '시간은 조금 더 드릴 수 있습니다. 저희가 말씀드린 추가 자산을 받으실지, 아니면 다른 절충안이 있으신지 편하게 말씀해 보세요.',
  ]);
}

export function buildNaturalWalkAwaySpeech(params: {
  session: DialogueSession;
  voice: DialogueVoiceStyle;
  reason: 'user_walked' | 'rude' | 'exhausted';
}): string {
  const { session, voice, reason } = params;

  if (reason === 'rude') {
    if (voice === 'star_shark' || voice === 'win_now_buyer') {
      return '지금 말씀이 좀 지나치시네요. 이런 대접 받으면서까지 거래할 생각 전혀 없습니다. 오늘 통화는 여기서 끊겠습니다.';
    }
    return '단장님, 협상 테이블에서 최소한의 예의는 지켜주셔야죠. 이런 분위기에서는 더 이상 대화하기 어렵습니다. 오늘은 여기서 일어나겠습니다.';
  }

  if (reason === 'user_walked') {
    if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
      return '알겠습니다, 단장님. 서로 조건이 안 맞으면 어쩔 수 없죠. 나중에 상황 바뀌면 다시 전화 주시죠.';
    }
    return '알겠습니다. 아쉽지만 이번엔 인연이 아닌가 보네요. 저희도 다른 구단 제안들을 살펴보겠습니다. 수고하셨습니다.';
  }

  // patience ran out or max turns reached
  if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
    return '단장님, 한참 얘기 나눠봤는데 양쪽 눈높이 차이가 너무 크네요. 오늘은 여기까지 하고 며칠 뒤에 시장 상황 보고 다시 얘기하죠.';
  }
  return '시간을 꽤 썼는데 아직 간극이 좀 크네요. 선수도 다른 팀 오퍼를 검토해야 해서, 일단 오늘은 여기서 접고 며칠 뒤에 다시 연락드리겠습니다.';
}

export function buildNaturalCbaBlockSpeech(params: {
  session: DialogueSession;
  warning: string;
}): string {
  const { session, warning } = params;
  if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
    return `잠깐만요, 단장님. 말씀하신 조건으로 돌려보니까 리그 사무국 규정에 걸리네요. "${warning}" — 이 부분부터 해결돼야 실제 트레이드 콜을 올릴 수 있습니다.`;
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

  if (rookieForcedReluctant) {
    return `솔직히 ${liveTerms.rookieScalePct}%는 다른 1라운드 동기들 대우랑 비교하면 많이 섭섭하긴 합니다. 그래도 구단 입장이 그렇게 단호하시고 규정 범위 안이니 일단 받아들이겠습니다. 코트에서 실력으로 증명해 보이죠.`;
  }

  if (session.domain === 'trade_negotiation') {
    if (parsed.acceptCounter) {
      return `오, 저희 역제안을 흔쾌히 받아주시네요! 좋습니다, ${userKr} 단장님. 이 패키지라면 저희 보드진도 군말 없이 통과시킬 겁니다. 바로 리그 사무국에 트레이드 콜 넣으시죠!`;
    }
    if (voice === 'win_now_buyer') {
      return `좋습니다, 그 정도면 저희도 이번 시즌 승부 걸어볼 만하네요. 깔끔하게 합의하죠! 바로 리그 사무국 승인 절차 밟겠습니다.`;
    }
    return `계산기 다시 두드려 봤는데, 이 정도면 서로 윈윈하는 깔끔한 딜이네요. 좋습니다, 단장님. 합의하시죠!`;
  }

  if (session.domain === 'draft_trade') {
    return `콜입니다, 단장님! 시간 끌 것 없이 바로 확정하죠. 지금 드래프트 본부에 픽 이동 통보하겠습니다!`;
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

  // FA or Contract Extension agreement — react specifically to generosity / PO / role / vision!
  const sal = liveTerms.firstYearSalary ?? 0;
  const ask = liveTerms.askingSalary ?? sal;
  const isGenerous = ask > 0 && sal >= ask * 1.25;
  const yrs = liveTerms.years ?? 2;
  const spokenSal = formatSpokenMoney(sal);

  const hooks: string[] = [];
  if (isGenerous) {
    hooks.push(`와, 첫해 연 ${spokenSal}까지 챙겨주실 줄은 몰랐습니다! 예상보다 훨씬 파격적인 대우네요.`);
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

  const segments: string[] = [];

  // 1. Direct reaction to what the user JUST said!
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
          : '취지는 공감합니다. 그래도 냉정하게 자산 가치만 놓고 보면 아직 저희가 살짝 밑지는 장사거든요.'
      );
    } else {
      segments.push('말씀하신 내용은 잘 들었습니다.');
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
    // FA / Extension / S&T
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

  // 2. Momentum cue (purely in-character, NO raw percentages!)
  const scoreDelta = nextScore - prevScore;
  if (nextScore >= 66) {
    segments.push('거의 다 왔어요, 정말 한 끗 차이입니다.');
  } else if (scoreDelta >= 6) {
    segments.push('아까보다는 훨씬 얘기가 되는 쪽으로 가까워졌네요.');
  } else if (nextScore < 42) {
    segments.push('지금 조건으로는 아직 간극이 꽤 큽니다.');
  }

  // 3. Concrete counter-ask in natural Korean (NO UI button instructions!)
  if (spokenCounter) {
    if (session.domain === 'trade_negotiation' || session.domain === 'draft_trade') {
      segments.push(
        hashPick(seed, [
          `여기에 ${spokenCounter}만 더 보태주시면 오늘 바로 거래 성사시키겠습니다. 어떠신가요?`,
          `딱 ${spokenCounter} 정도만 추가해 주시면 저희도 더 안 따지고 오케이하겠습니다.`,
        ])
      );
    } else if (session.domain === 'buyout' && liveTerms.buyoutMode === 'own_waive') {
      segments.push(`차라리 ${spokenCounter}에서 깔끔하게 타협하시죠. 그럼 선수도 바로 사인할 겁니다.`);
    } else {
      segments.push(
        hashPick(seed, [
          `${spokenCounter} 선까지만 맞춰주시면 바로 도장 찍겠습니다.`,
          `저희 쪽 희망선인 ${spokenCounter} 정도로만 조율해 주시면 오늘 바로 마무리할 수 있어요.`,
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

  // trade_negotiation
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
