import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RelationsPanel, TradeConversation } from './TradeConversation';
import { clubText, discussionTopics, coachPressure, moraleView, categoryName } from './clubFeedback';
import type { Team } from '../types/game';

describe('거래 화면의 관찰 범위', () => {
  const date = '2026-10-01';
  const user = {
    id: 'BOS',
    abbr: 'BOS',
    relations: {
      HOU: { trust: -17, deals: 2, history: [{ date, delta: -4, text: '1차 수정 요청 · 조건 반복' }] },
    },
  } as unknown as Team;
  const partner = {
    id: 'HOU',
    abbr: 'HOU',
    name: '휴스턴',
    gm: { name: '석', direction: 'Win-Now', financeStyle: 'Win-Now' },
  } as Team;
  const common = { user, others: [partner], date, load: () => {} };
  it('구단 관계에 과거의 행동과 반응만 남긴다', () => {
    const html = renderToStaticMarkup(<RelationsPanel {...common} open={() => {}} />);
    expect(html).toContain('1차 수정 요청 · 조건 반복');
    expect(html).toContain('2건');
    expect(html).toContain('경계');
    expect(html).not.toMatch(/신뢰\s*[-+]?\d|인내심.{0,20}\d회/);
  });
  it('협상 전 내부 신뢰와 거절 한도를 알려주지 않는다', () => {
    const offer = { teamIds: ['BOS', 'HOU'], playerTransfers: [], pickTransfers: [] };
    const html = renderToStaticMarkup(
      <TradeConversation {...common} proposal={offer} valid={false} sign={() => {}} send={() => {}} />
    );
    expect(html).toContain('우승 도전형');
    expect(html).not.toMatch(/최대 \d회|신뢰\s*[-+]?\d/);
  });
});

describe('이전 저장과 새 대화의 공개 범위', () => {
  it('사건 분류에 붙은 개발 문서 번호를 뺀다', () => {
    expect(categoryName('§81 · 시즌 미디어 데이 공식 회견')).toBe('시즌 미디어 데이 공식 회견');
    expect(categoryName('CAT-11 · 미디어 & 기자회견 (§81)')).toBe('미디어 & 기자회견');
    expect(categoryName('2라운드 지명권 (2030년)')).toBe('2라운드 지명권 (2030년)');
    expect(clubText('구단주 신임 -3. 사기 +2, 케미 +3')).toBe('구단주 신임 하락. 사기 상승, 케미 상승');
  });
  it('예전 구단주 경고의 정확한 신임도와 경질 압박을 가리고 순위·날짜·금액은 그대로 둔다', () => {
    const record = '12월 4일 11승 18패 · 13위 · 34/100의 자유투 · $45,000,000';
    const lines = [
      '🚨 [구단주 신뢰도 위기] 단장 신임도 34/100 — 즉각 반등 필요',
      '• 현재 GM 신뢰도: 34 / 100 · 감독 핫시트: 81 / 100',
      '구단주가 단장 신뢰도 하락(34/100)에 대해 긴급 반등을 요구했습니다.',
      '구단주 신뢰도 상승 · 핫시트 -8',
    ];
    for (const line of lines) {
      const visible = clubText(line);
      expect(visible).not.toMatch(/[0-9]/);
      expect(visible.length).toBeGreaterThan(5);
      expect(clubText(visible)).toBe(visible);
    }
    expect(clubText(lines.join('\n') + '\n' + record)).toContain(record);
    expect(clubText(record)).toBe(record);
    expect(clubText(lines[1])).toContain(coachPressure(81));
  });
  it('선택 전에는 대화 주제만 보여주고 수치와 증감 방향으로 답을 암시하지 않는다', () => {
    const c = { id: 'test', label: '공식 입장', effectHint: '신임 +8 · 사기 -4', logText: '반응' };
    const cue = discussionTopics({ ...c, trustDelta: 8, moraleDelta: -4 });
    expect(cue).toContain('구단주');
    expect(cue).toContain('선수');
    expect(cue).toEqual(discussionTopics({ ...c, trustDelta: -5, moraleDelta: 7 }));
    expect(discussionTopics(c)).not.toMatch(/[-+0-9]/);
    expect(cue).not.toMatch(/[-+0-9]|호전|악화/);
  });
  it('면담 이력에서 변화 방향은 알려 주되 변화 폭과 내부값은 숨긴다', () => {
    const line = '사기 +10 · 팀 케미 +4 · GM 선수신뢰 +3 · 구단주 신임 -3 · GM 협상평판 +2 · 감독 핫시트 -3';
    expect(clubText(line)).not.toMatch(/[-+0-9]/);
    expect(clubText(line)).toContain('사기 상승');
    expect(clubText(line)).toContain('구단주 신임 하락');
    expect(clubText('BOS +4.5 · 2029년 1R · 급여 +1,000달러')).toBe('BOS +4.5 · 2029년 1R · 급여 +1,000달러');
    expect(moraleView(75)).toBe(moraleView(76));
    expect(moraleView(37)).not.toBe(moraleView(87));
  });
});
