import type { DialogueSession, LlmDialogueAdapterConfig } from '../../types/game';
import {
  buildDialogueLlmPrompt,
  getDialogueEngineModeLabel as getPureDialogueEngineModeLabel,
} from '../../core/ai/dialogueLlmPrompt';

const LLM_API_KEY_STORAGE = 'nba_gm_dialogue_llm_api_key_v1';

/**
 * 인프라 게이트웨이 계층 (Services Layer):
 * - 브라우저 localStorage 키 보관 및 HTTP fetch 전송을 순수 엔진에서 완전히 분리하여 담당한다.
 * - 보안 원칙: LLM API 키는 세이브 JSON 파일에 절대 저장하지 않고 브라우저 localStorage에만 로컬 보관한다.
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
  return getPureDialogueEngineModeLabel(config, getSavedLlmApiKey().length >= 8);
}

/**
 * 선택적 LLM 인프라 게이트웨이:
 * - 모든 CBA 합법성, 연봉/픽 가치, 인내심/신뢰도/합의 확률은 순수 `dialogueEngine`이 100% 결정론적으로 확정.
 * - API 키가 등록된 경우에만 대사 문장을 구어체로 다듬으며, 오류·타임아웃(4.5초) 시 로컬 대사로 안전 폴백.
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

  const { systemInstruction, userPrompt } = buildDialogueLlmPrompt({
    session,
    gmMessage,
    localReply,
    outcomeHint,
  });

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
