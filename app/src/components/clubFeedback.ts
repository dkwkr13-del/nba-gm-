import type { NarrativeChoice } from '../types/game';

// 평가는 여러 화면에서 같은 단어로 설명한다. 점수나 증감 폭은 저장과 판정에만 쓴다.
export const reputationView = (value: number) =>
  value >= 79 ? '높은 평가' : value >= 60 ? '안정적' : value >= 42 ? '관망세' : '반등 필요';
export const coachPressure = (value: number) =>
  value >= 60 ? '경질 압박' : value >= 35 ? '성과 개선 요구' : '안정적';
export const moraleView = (value: number) =>
  value >= 78 ? '의욕적' : value >= 58 ? '안정적' : value >= 45 ? '위축' : '침체';

export function categoryName(label: string) {
  return label.replace(/^(?:§\d+|CAT-\d+)\s*·\s*/, '').replace(/\s*\(§\d+\)$/, '');
}

/** 답변 전에는 논의할 대상만 보인다. 판단 후에 남는 기록과 구분한다. */
export function discussionTopics(c: NarrativeChoice) {
  const topics = [
    c.moraleDelta && '선수 사기',
    c.chemistryDelta && '팀 분위기',
    c.mediaDelta && '여론',
    c.trustDelta && '구단주의 기대',
    c.gmRepDelta && '단장 평판',
    c.hotSeatDelta && '감독 거취',
    c.ovrDelta && '선수 육성',
    c.injuryGamesDelta && '복귀 일정',
  ].filter(Boolean);
  return topics.join(' · ') || '구단 운영 방향';
}

/**
 * 과거 소식함, 기사와 면담 이력은 당시 문구를 보존한다. 원문을 고치지 않고
 * 표시와 검색에 같은 문구를 사용한다. 거래 금액과 경기 기록의 부호는 남긴다.
 */
export function clubText(text: string) {
  return text
    .replace(/단장 신임도\s*\d+\s*\/\s*100/g, '단장 거취 재검토')
    .replace(/현재 GM 신뢰도:\s*\d+\s*\/\s*100/g, '구단주가 단장 유임을 재검토 중입니다')
    .replace(/단장 신뢰도 하락\(\d+\s*\/\s*100\)/g, '단장 신뢰도 하락')
    .replace(/감독 핫시트:\s*(\d+)\s*\/\s*100/g, (_, n: string) => '감독 거취 · ' + coachPressure(Number(n)))
    .replace(/핫시트\s*([+-])\d+/g, (_, sign: string) => '경질 압박 ' + (sign === '+' ? '증가' : '완화'))
    .replace(
      /(구단주 신임|신뢰|평판|사기|케미|여론|언론 평가)\s*([+-])\d+(?!\d|[.,]\d)/g,
      (_, label: string, sign: string) => label + (sign === '+' ? ' 상승' : ' 하락')
    );
}
