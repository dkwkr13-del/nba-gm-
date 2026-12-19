import type {
  ContractOptionType,
  DialogueDomain,
  DialogueTone,
  FaRolePromise,
  ParsedDialogueIntent,
  PickProtectionType,
} from '../../types/game';
import { formatMillions } from '../../utils/format';

export interface ParseIntentContext {
  askingSalary?: number;
  minSalary?: number;
  maxSalary?: number;
}

const ROLE_LABELS: Record<FaRolePromise, string> = {
  starter: '주전 보장',
  sixth_man: '식스맨 약속',
  rotation: '로테이션 약속',
  mentor: '베테랑 멘토',
};

const PROTECTION_LABELS: Record<PickProtectionType, string> = {
  unprotected: '비보호 1R',
  top4: 'Top-4 보호',
  top10: 'Top-10 보호',
  lottery: '로터리 보호',
};

const TONE_LABELS: Record<DialogueTone, string> = {
  vision: '우승 비전',
  money: '보상·재정 어필',
  role_trust: '역할·신뢰 어필',
  apology: '유화·배려',
  firm: '합리적·단호함',
  ultimatum: '최후통첩',
  rude: '무례·압박',
  neutral: '중립',
};

function parseKoreanSalaryUsd(raw: string): number | undefined {
  const cleaned = raw.replace(/,/g, '');

  // Pattern 1: "2천5백만", "2천500만", "1천800만", "2천만"
  const cheonMan = cleaned.match(/(\d)\s*천\s*(?:(\d)\s*백|(\d{1,3}))?\s*만/);
  if (cheonMan) {
    const thousands = Number(cheonMan[1]) * 1000;
    const hundreds = cheonMan[2]
      ? Number(cheonMan[2]) * 100
      : cheonMan[3]
        ? Number(cheonMan[3])
        : 0;
    const manVal = thousands + hundreds;
    if (manVal >= 50 && manVal <= 9000) {
      return Math.round(manVal * 10_000);
    }
  }

  // Pattern 2: "$18.5M", "18.5M", "18.5m", "20밀리언"
  const millionMatch = cleaned.match(/\$?\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:m\b|밀리언)/i);
  if (millionMatch) {
    const val = Number(millionMatch[1]);
    if (val >= 0.5 && val <= 85) {
      return Math.round(val * 1_000_000);
    }
  }

  // Pattern 3: "1600만", "1600만 달러", "1600만불", "550만"
  const manMatch = cleaned.match(/(?:연봉|첫해|연|제안|조건|\$)?\s*(\d{2,4}(?:\.\d+)?)\s*만(?:\s*(?:달러|불|usd))?/i);
  if (manMatch) {
    const val = Number(manMatch[1]);
    if (val >= 50 && val <= 8500) {
      return Math.round(val * 10_000);
    }
  }

  // Pattern 4: "연봉 1500" / "연 1400" / "첫해 1800" (without 만, clear salary cue)
  const bareCueMatch = cleaned.match(/(?:연봉|첫해|연\s*)\s*\$?\s*(\d{3,4})(?!\s*%|\s*년|\s*시즌)/);
  if (bareCueMatch) {
    const val = Number(bareCueMatch[1]);
    if (val >= 100 && val <= 8000) {
      return Math.round(val * 10_000);
    }
  }

  return undefined;
}

function parseYears(raw: string): number | undefined {
  const numMatch = raw.match(/([1-5])\s*(?:년|시즌|yr|yrs)/i);
  if (numMatch) {
    return Number(numMatch[1]);
  }
  if (/단년|원년|1년짜리/.test(raw)) return 1;
  if (/일\s*년/.test(raw)) return 1;
  if (/이\s*년|투\s*이어/.test(raw)) return 2;
  if (/삼\s*년|쓰리\s*이어/.test(raw)) return 3;
  if (/사\s*년|포\s*이어/.test(raw)) return 4;
  if (/오\s*년|파이브\s*이어/.test(raw)) return 5;
  return undefined;
}

function parseOption(raw: string): ContractOptionType | undefined {
  if (/옵션\s*(?:빼|없|제외|없이|제거)|노\s*옵션|완전\s*보장|전액\s*보장|풀\s*보장/.test(raw)) {
    return 'none';
  }
  if (/\bPO\b|플레이어\s*옵션|선수\s*옵션|선옵|옵트\s*아웃|옵트아웃/i.test(raw)) {
    return 'PO';
  }
  if (/\bTO\b|팀\s*옵션|팀옵|구단\s*옵션/i.test(raw)) {
    return 'TO';
  }
  return undefined;
}

function parseNtc(raw: string): boolean | undefined {
  if (/\bNTC\b|노\s*트레이드|트레이드\s*거부권/i.test(raw)) {
    if (/(?:NTC|노\s*트레이드|트레이드\s*거부권)[^.!?]{0,10}(?:빼|없|불가|안\s*돼|안돼|어렵|포기|제외)/i.test(raw)) {
      return false;
    }
    return true;
  }
  return undefined;
}

function parseRolePromise(raw: string): FaRolePromise | undefined {
  if (/주전|스타터|선발|1\s*옵션|에이스|핵심\s*역할|30분\s*이상|주축/.test(raw)) {
    return 'starter';
  }
  if (/식스\s*맨|6\s*맨|벤치\s*에이스|세컨드\s*유닛/.test(raw)) {
    return 'sixth_man';
  }
  if (/로테이션|벤치\s*역할|교체\s*자원|백업/.test(raw)) {
    return 'rotation';
  }
  if (/멘토|라커룸\s*리더|유망주\s*지도|베테랑\s*리더/.test(raw)) {
    return 'mentor';
  }
  return undefined;
}

function parsePickProtection(raw: string): PickProtectionType | undefined {
  if (/비보호|언프로텍|보호\s*(?:빼|없이|없애|풀어)/i.test(raw)) return 'unprotected';
  if (/탑\s*4|top\s*4|상위\s*4/i.test(raw)) return 'top4';
  if (/탑\s*10|top\s*10|상위\s*10/i.test(raw)) return 'top10';
  if (/로터리\s*보호|로터리보호|lottery|탑\s*14|top\s*14/i.test(raw)) return 'lottery';
  return undefined;
}

function parseCashUsd(raw: string): number | undefined {
  const m = raw.match(/(?:현금|캐시|cash)\s*\$?\s*(\d+(?:\.\d+)?)\s*(만|m|M)?/i);
  if (!m) return undefined;
  const val = Number(m[1]);
  const unit = (m[2] ?? '').toLowerCase();
  if (unit === 'm') return Math.round(val * 1_000_000);
  if (unit === '만' || val >= 50) return Math.round(val * 10_000);
  if (val >= 0.5 && val <= 10) return Math.round(val * 1_000_000);
  return undefined;
}

/**
 * 한국어 자연어 자유 입력에서 계약 조건(연봉·기간·옵션·NTC·역할·스케일%·반납%·픽 보호/스왑·현금)과
 * 설득 어조(6종 + 무례/최후통첩) 및 수락/결렬 의도를 통합 추출하는 결정론적 오프라인 파서.
 */
export function parseKoreanDialogueIntent(
  rawText: string,
  domain: DialogueDomain,
  context?: ParseIntentContext
): ParsedDialogueIntent {
  const text = rawText.trim();
  const extractedTags: string[] = [];

  // 1. Walk-away / Accept detection
  const walkAway =
    /결렬|협상\s*종료|협상\s*취소|관둬|관두|포기할게|포기하겠|철수|없던\s*일|그만하자|여기까지|안\s*할래|못\s*하겠|접자|나가/.test(
      text
    );

  const negAccept = /안\s*좋아|수락\s*못|동의\s*못|받아들일\s*수\s*없|거절|힘들|어렵|비싸/.test(text);
  const acceptCounter =
    !walkAway &&
    !negAccept &&
    /(?:역제안|제안|조건)?\s*(?:수락|동의|합의(?:하|하죠|합시다|하자|하시죠)?|콜|받아들일|받아들이겠|계약(?:하자|하죠|합시다|하시죠)|서명(?:하자|하죠|합시다|하시죠)|진행(?:하자|하죠|합시다|하시죠)|거래(?:하자|하죠|합시다|하시죠)|확정(?:하자|하죠|합시다|하시죠)|마무리(?:하자|하죠|합시다|하시죠)|그렇게\s*하|그대로\s*하|좋습니다|좋아요|좋아|오케이|\bok\b|딜\s*성사|거래\s*성사)/i.test(
      text
    );

  // 2. Numeric & Structured Terms Extraction
  const isTradeOnlyDomain = domain === 'trade_negotiation' || domain === 'draft_trade';
  const textWithoutCash = text.replace(/(?:현금|캐시|cash)\s*\$?\s*\d+(?:\.\d+)?\s*(?:만|m|M)?/gi, ' ');
  let salaryUsd = isTradeOnlyDomain ? undefined : parseKoreanSalaryUsd(textWithoutCash);
  let wantMax = false;
  let wantMin = false;

  if (/슈퍼\s*맥스|풀\s*맥스|맥스\s*(?:계약|연봉|줄|제안|드|보장)|최대\s*연봉|최고액/.test(text)) {
    wantMax = true;
    if (!salaryUsd && context?.maxSalary) {
      salaryUsd = context.maxSalary;
    }
  } else if (/베테랑\s*미니멈|벳민|미니멈|최저\s*연봉|최소\s*연봉/.test(text)) {
    wantMin = true;
    if (!salaryUsd && context?.minSalary) {
      salaryUsd = context.minSalary;
    }
  }

  const years = parseYears(text);
  const option = parseOption(text);
  const hasNtc = parseNtc(text);
  const rolePromise = parseRolePromise(text);

  // Rookie scale %
  let rookieScalePct: number | undefined;
  if (domain === 'rookie_scale') {
    const pctMatch = text.match(/(\d{2,3})\s*%/);
    if (pctMatch) {
      rookieScalePct = Math.max(80, Math.min(120, Number(pctMatch[1])));
    } else if (/풀\s*스케일|관례|최대|120/.test(text)) {
      rookieScalePct = 120;
    } else if (/정가|기준|100/.test(text)) {
      rookieScalePct = 100;
    } else if (/하한|최소|최저|80/.test(text)) {
      rookieScalePct = 80;
    }
  }

  // Buyout giveback %
  let buyoutGivebackPct: number | undefined;
  if (domain === 'buyout') {
    const pctMatch = text.match(/(\d{1,2})\s*%/);
    if (pctMatch) {
      buyoutGivebackPct = Math.max(10, Math.min(35, Number(pctMatch[1])));
    } else if (/과감히|많이\s*반납|25/.test(text)) {
      buyoutGivebackPct = 25;
    } else if (/조금만|최소\s*반납|15/.test(text)) {
      buyoutGivebackPct = 15;
    }
  }

  // Trade / Draft Trade / S&T pick protection, swap & cash
  const pickProtection = parsePickProtection(text);
  const wantSwap = /스왑|픽\s*교환권|교환권/.test(text) ? true : undefined;
  const cashUsd = parseCashUsd(text);

  // Build tags for terms
  if (salaryUsd !== undefined) {
    extractedTags.push(`연봉 ${formatMillions(salaryUsd)}${wantMax ? ' (맥스)' : wantMin ? ' (미니멈)' : ''}`);
  } else if (wantMax) {
    extractedTags.push('맥스 연봉 의사');
  } else if (wantMin) {
    extractedTags.push('미니멈 연봉 의사');
  }
  if (years !== undefined) extractedTags.push(`${years}년 계약`);
  if (option !== undefined) {
    extractedTags.push(option === 'PO' ? '플레이어 옵션(PO)' : option === 'TO' ? '팀 옵션(TO)' : '옵션 제외(전액 보장)');
  }
  if (hasNtc !== undefined) extractedTags.push(hasNtc ? 'NTC 부여' : 'NTC 제외');
  if (rolePromise !== undefined) extractedTags.push(ROLE_LABELS[rolePromise]);
  if (rookieScalePct !== undefined) extractedTags.push(`루키 스케일 ${rookieScalePct}%`);
  if (buyoutGivebackPct !== undefined) extractedTags.push(`연봉 반납 ${buyoutGivebackPct}%`);
  if (pickProtection !== undefined) extractedTags.push(PROTECTION_LABELS[pickProtection]);
  if (wantSwap) extractedTags.push('픽 스왑 포함');
  if (cashUsd !== undefined) extractedTags.push(`현금 ${formatMillions(cashUsd)}`);
  if (acceptCounter) extractedTags.push('조건 합의 의사');
  if (walkAway) extractedTags.push('협상 결렬 선언');

  // 3. Persuasion Tone Classification
  const tones: DialogueTone[] = [];
  if (/꺼져|멍청|바보|쓰레기|거품|양심\s*없|헛소리|미쳤|닥쳐|노답|퇴물|먹튀|과대평가/.test(text)) {
    tones.push('rude');
  }
  if (/최후\s*통첩|마지막\s*제안|더\s*이상\s*못|타협\s*없|이거\s*아니면\s*끝|받아들이든|마지막\s*기회|양보\s*없/.test(text)) {
    tones.push('ultimatum');
  }
  if (/우승|파이널|반지|링|플레이오프|컨텐더|왕조|함께\s*만들|윈나우|우승\s*후보|대권|정상|흥행|수익|투자|비전|미래|승리|도약|윈윈/.test(text)) {
    tones.push('vision');
  }
  if (/최고\s*대우|최대한|보장|보상|돈|페이|인상|올려|더\s*줄|후하게|연봉|재정|현금|반납|예산|승인|사치세|보태|보탰|얹어|완화/.test(text)) {
    tones.push('money');
  }
  if (/주전|핵심|신뢰|믿어|믿고|중심|에이스|기회|출전|역할|필요해|필요합니다|리더|코어|기대|함께\s*가고|팀의\s*얼굴|지원|자율성|전술|지지|응원|약속|선발|로테이션|라커룸|격려/.test(text)) {
    tones.push('role_trust');
  }
  if (/미안|죄송|양해|이해해|사과|아쉽|배려|사정이|어려워서|부탁|존중하지만|고맙|감사|헌신|수고|고생/.test(text)) {
    tones.push('apology');
  }
  if (/합리적|시장가|적정|가치|균형|현실적|공정|최선|규정|에이프런|\bCBA\b|캡\s*상황|샐러리캡|맞춰|원칙|기강|기준|프로|실력|증명|방어|관리|절감|계획|책임|단호/i.test(text)) {
    tones.push('firm');
  }

  const primaryTone: DialogueTone = tones[0] ?? 'neutral';
  if (primaryTone !== 'neutral') {
    extractedTags.push(`어조: ${TONE_LABELS[primaryTone]}`);
  }

  const hasConcreteTerm =
    salaryUsd !== undefined ||
    wantMax ||
    wantMin ||
    years !== undefined ||
    option !== undefined ||
    hasNtc !== undefined ||
    rolePromise !== undefined ||
    rookieScalePct !== undefined ||
    buyoutGivebackPct !== undefined ||
    pickProtection !== undefined ||
    wantSwap === true ||
    cashUsd !== undefined;

  const isAmbiguous =
    !hasConcreteTerm && !acceptCounter && !walkAway && tones.length === 0;

  return {
    rawText: text,
    tones: tones.length > 0 ? tones : ['neutral'],
    primaryTone,
    salaryUsd,
    years,
    option,
    hasNtc,
    rolePromise,
    rookieScalePct,
    buyoutGivebackPct,
    pickProtection,
    wantSwap,
    cashUsd,
    wantMax,
    wantMin,
    acceptCounter,
    walkAway,
    extractedTags,
    isAmbiguous,
  };
}
