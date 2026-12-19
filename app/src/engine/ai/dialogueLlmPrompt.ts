import type { DialogueSession, LlmDialogueAdapterConfig } from '../../types/game';

/**
 * 순수 도메인 헬퍼 (브라우저/DOM/네트워크/localStorage 무의존):
 * - LLM 대화 프롬프트 조립 및 엔진 모드 라벨 산출만 수행한다.
 * - 실제 브라우저 localStorage 키 보관 및 HTTP fetch 전송은 `services/llmDialogueGateway.ts`가 전담한다.
 */
export function getDialogueEngineModeLabel(
  config: LlmDialogueAdapterConfig | undefined,
  hasApiKey: boolean
): {
  mode: 'local' | 'llm';
  label: string;
  detail: string;
} {
  if (config?.enabled && hasApiKey) {
    const providerLabel = config.provider === 'gemini' ? 'Gemini API' : 'OpenAI 호환 API';
    return {
      mode: 'llm',
      label: `✨ LLM 어댑터 활성 (${providerLabel})`,
      detail: `${config.model || '기본 모델'} · 수치/CBA는 로컬 엔진 확정`,
    };
  }
  return {
    mode: 'local',
    label: '⚡ 로컬 페르소나 엔진 (오프라인)',
    detail: '무료 · 즉시 응답 · API 키 불필요',
  };
}

export function buildDialogueLlmPrompt(params: {
  session: DialogueSession;
  gmMessage: string;
  localReply: string;
  outcomeHint: string;
}): { systemInstruction: string; userPrompt: string } {
  const { session, gmMessage, localReply, outcomeHint } = params;
  const systemInstruction = [
    '당신은 NBA 2026-27 시즌 프론트오피스 시뮬레이션 게임의 협상 상대방(에이전트, 선수 또는 상대 구단 단장)입니다.',
    '반드시 실제 NBA 단장·에이전트가 전화나 회의실에서 나누는 듯한 생생한 한국어 구어체(2~3문장, 220자 이내)로만 답변하세요.',
    '절대 금지: "버튼을 눌러주세요", "합의 확률 XX%", "좌측 카드", "라운드", 대괄호 태그 같은 게임 UI/시스템 표현을 대사 안에 넣지 마세요.',
    '중요: 아래 [확정 판정 및 수치]에 적힌 금액·연수·합의/역제안/결렬 결론은 절대 바꾸거나 임의의 새 숫자를 지어내지 마세요.',
    '숨겨진 잠재력(POT) 수치나 내부 게임 변수명은 절대 언급하지 마세요.',
  ].join(' ');

  const userPrompt = [
    `[협상 상대] ${session.counterparty.name} (${session.counterparty.title}) — ${session.counterparty.stanceNote}`,
    `[협상 도메인] ${session.domainLabel} · 대상: ${session.targetName}`,
    `[현재 조건 요약] ${session.liveTerms.summaryHeadline}`,
    `[현재 상태] 인내심 ${session.patience}/100, 신뢰도 ${session.trust}/100, 합의 확률 ${session.agreementScore}%`,
    `[유저 단장 발언] "${gmMessage}"`,
    `[확정 판정 및 기준 대사] (${outcomeHint}) ${localReply}`,
    '위 기준 대사의 핵심 조건과 판정을 100% 유지하면서, 상대 페르소나에 맞게 생생한 한국어 대화 1턴으로 다듬어 주세요.',
  ].join('\n');

  return { systemInstruction, userPrompt };
}
