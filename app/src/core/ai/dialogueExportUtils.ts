import type { DialogueTranscriptEntry } from '../../types/game';

/**
 * Formats a stored front-office / negotiation dialogue transcript into clean Korean Markdown
 * for clipboard sharing or external GM career notes.
 */
export function formatTranscriptToMarkdown(entry: DialogueTranscriptEntry): string {
  const outcomeText =
    entry.outcome === 'agreed'
      ? '합의 완료'
      : entry.outcome === 'walked_away'
        ? '결렬 · 쿨다운'
        : '대화 종료';
  const lines: string[] = [
    `# [${entry.domainLabel}] ${entry.targetName}`,
    '',
    `- **날짜**: ${entry.date}`,
    `- **상대방**: ${entry.counterpartyName}`,
    `- **결과**: ${outcomeText} (${entry.turnsCount}라운드)`,
    `- **최종 요약**: ${entry.summary}`,
    '',
    '---',
    '',
  ];
  for (const msg of entry.messages) {
    const turnTag = msg.turnNumber > 0 ? `R${msg.turnNumber}` : '오프닝';
    if (msg.sender === 'system') {
      lines.push(`> *시스템*: ${msg.text}`, '');
    } else {
      lines.push(`### ${msg.senderName} (${turnTag})`, msg.text);
      if (msg.extractedTags && msg.extractedTags.length > 0) {
        lines.push(`- _추출 조건_: ${msg.extractedTags.join(', ')}`);
      }
      if (msg.impactChips && msg.impactChips.length > 0) {
        lines.push(
          `- _반응_: ${msg.impactChips.map((c) => `${c.positive ? '▲' : '▼'} ${c.label}`).join(' / ')}`
        );
      }
      lines.push('');
    }
  }
  return lines.join('\n');
}
