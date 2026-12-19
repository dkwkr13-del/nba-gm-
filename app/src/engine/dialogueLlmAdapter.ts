import type { DialogueSession, LlmDialogueAdapterConfig } from '../types/game';

const LLM_API_KEY_STORAGE = 'nba_gm_dialogue_llm_api_key_v1';

/**
 * 보안 원칙: LLM API 키는 세이브 JSON 파일에 절대 저장하지 않고,
 * 브라우저 localStorage에만 로컬 보관한다.
 */
export function getSavedLlmApiKey(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return '';
    return window.localStorage.getItem(LLM_API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveLlmApiKey(apiKey: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const trimmed = apiKey.trim();
    if (!trimmed) {
      window.localStorage.removeItem(LLM_API_KEY_STORAGE);
    } else {
      window.localStorage.setItem(LLM_API_KEY_STORAGE, trimmed);
    }
  } catch {
    // Ignore storage quota or SSR errors safely
  }
}

export function clearLlmApiKey(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(LLM_API_KEY_STORAGE);
  } catch {
    // Ignore
  }
}

export function isLlmDialogueReady(config?: LlmDialogueAdapterConfig): boolean {
  if (!config || !config.enabled) return false;
  return getSavedLlmApiKey().length >= 8;
}

export function getDialogueEngineModeLabel(config?: LlmDialogueAdapterConfig): {
  mode: 'local' | 'llm';
  label: string;
  detail: string;
} {
  if (isLlmDialogueReady(config)) {
    const providerLabel = config?.provider === 'gemini' ? 'Gemini API' : 'OpenAI 호환 API';
    return {
      mode: 'llm',
      label: `✨ LLM 어댑터 활성 (${providerLabel})`,
      detail: `${config?.model || '기본 모델'} · 수치/CBA는 로컬 엔진 확정`,
    };
  }
  return {
    mode: 'local',
    label: '⚡ 로컬 페르소나 엔진 (오프라인)',
    detail: '무료 · 즉시 응답 · API 키 불필요',
  };
}

/**
 * 선택적 LLM 어댑터:
 * - 모든 CBA 합법성, 연봉/픽 가치, 인내심/신뢰도/합의 확률 수치는 이미 `dialogueEngine.ts`가 100% 결정론적으로 산출 완료.
 * - 이 함수는 사용자가 설정에서 API 키를 등록한 경우에 한해, 상대방의 한국어 대사 문장만
 *   더 자연스럽고 생생한 NBA 프론트오피스 구어체로 다듬어 준다.
 * - 비활성·키 없음·네트워크 오류·타임아웃(4.5초) 시 즉시 로컬 엔진 대사(`localReply`)로 안전 폴백한다.
 */
export async function maybeEnhanceDialogueReplyWithLlm(params: {
  config?: LlmDialogueAdapterConfig;
  session: DialogueSession;
  gmMessage: string;
  localReply: string;
  outcomeHint: string;
}): Promise<{ text: string; usedLlm: boolean }> {
  const { config, session, gmMessage, localReply, outcomeHint } = params;
  if (!isLlmDialogueReady(config) || !config) {
    return { text: localReply, usedLlm: false };
  }

  const apiKey = getSavedLlmApiKey();
  if (!apiKey) {
    return { text: localReply, usedLlm: false };
  }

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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    if (config.provider === 'gemini') {
      const model = config.model.trim() || 'gemini-2.5-flash';
      const base = (config.endpoint || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
      const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.65,
            maxOutputTokens: 220,
          },
        }),
      });
      if (!res.ok) return { text: localReply, usedLlm: false };
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const out = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (out && out.length >= 12) {
        return { text: out.replace(/^["']|["']$/g, ''), usedLlm: true };
      }
      return { text: localReply, usedLlm: false };
    }

    if (config.provider === 'openai_compatible') {
      const base = (config.endpoint || 'https://api.openai.com/v1').replace(/\/$/, '');
      const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
      const model = config.model.trim() || 'gpt-4o-mini';
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.65,
          max_tokens: 220,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) return { text: localReply, usedLlm: false };
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const out = data.choices?.[0]?.message?.content?.trim();
      if (out && out.length >= 12) {
        return { text: out.replace(/^["']|["']$/g, ''), usedLlm: true };
      }
      return { text: localReply, usedLlm: false };
    }
  } catch {
    return { text: localReply, usedLlm: false };
  } finally {
    clearTimeout(timer);
  }

  return { text: localReply, usedLlm: false };
}
