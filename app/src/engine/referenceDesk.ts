import {
  actionLabels,
  contractLabels,
  sourceBook,
  type ContractEvidence,
  openingContracts,
  type openingPicks,
} from './sourceAudit';
import { priorCharges } from './openingReview';
import { salaryLines } from './financeBook';
import { openingPlayer } from './contractRecord';
import { pickNote, relatedPicks } from './pickNotes';
import { formatMoney } from '../utils/format';

type Contract = (typeof openingContracts)[number];
type Pick = (typeof openingPicks)[number];
function sources(ids: (string | undefined)[]) {
  return [...new Set(ids.filter((s): s is string => !!s))];
}
function why(ref: ContractEvidence) {
  if (ref.status === 'declined')
    return '2026-06-29 팀 옵션 거절과 은퇴를 확인해 검증 명단에서 제외했습니다. 기존 캠프 모드에서는 이전 통합 명단을 사용합니다.';
  if (ref.status === 'added')
    return '2026년 2월 계약이 구단과 개인의 연봉표에서 확인돼 검증 명단에 추가했습니다. 종합 능력치는 기존 생성식으로 산출했습니다.';
  if (ref.reason === 'separate')
    return '기존 800만 달러 보장액은 올랜도 구단의 데드캡으로 남기고 7월 재계약의 캡 산입액만 선수 계약에 반영했습니다.';
  if (ref.reason === 'max')
    return (
      '확정된 샐러리캡의 ' +
      (ref.team === 'MIA' ? '30' : '25') +
      '%로 시작해 최초 금액의 8%씩 인상하는 계약입니다. 구단과 개인 연봉표를 확인해 반영했습니다.'
    );
  if (ref.reason === 'limit')
    return '연장 첫해는 확정 캡의 30%가 전년도 급여의 105%보다 높습니다. 해당 상한에서 첫해 금액의 8%씩 올리고 마지막 선수 옵션을 유지했습니다. 공개 계약표의 추정액은 아래에 병기합니다.';
  if (ref.maximum)
    return '전년도 급여의 105%가 확정 캡의 35%보다 높아 첫해 상한으로 적용됩니다. 기존 계약표도 같은 금액입니다.';
  if (ref.reason === 'restored')
    return '10월 1일에는 4년차 팀 옵션이 남아 있었습니다. 나중에 공개된 거절 결과는 참고용입니다. 게임에서는 행사 여부를 직접 결정할 수 있습니다.';
  if (ref.reason === 'scale')
    return '2025년 3순위 신인 급여표와 개인·구단 계약표가 모두 일치해 잔여 세 시즌의 금액을 조정했습니다. 3년차와 4년차는 팀 옵션입니다.';
  if (ref.status === 'moved')
    return (
      ref.move +
      ' 거래 전인 12월 5일을 기준으로 ' +
      ref.team +
      ' 소속을 유지했습니다. 공개 명단에서는 ' +
      ref.listed +
      ' 소속입니다.'
    );
  if (ref.status === 'missing')
    return '이번 공개 명단에서 동일인을 찾지 못해 게임 시작 당시의 소속과 계약을 유지했습니다.';
  if (ref.action === 'correction')
    return ref.status === 'term'
      ? '저장소의 연봉표와 공개 계약표에 맞춰 만료 연도를 조정했습니다.'
      : '두 연봉표가 가리키는 같은 금액으로 개막 급여와 팀 총액을 조정했습니다.';
  if (ref.twoWay)
    return '투웨이는 일반 샐러리캡에서 제외합니다. 공개 급여에는 계약 시점에 따른 일할 계산이 포함될 수 있습니다.';
  if (ref.precision?.[0]?.source === 'minimum')
    return 'ESPN 급여 순위와 10년 이상 경력 최저 연봉표의 2년 계약 첫 급여가 일치합니다. 공개 구단 표보다 1달러 높습니다.';
  if (ref.precision?.length)
    return (
      (ref.precision[0].source === 'ranking'
        ? 'ESPN 급여 순위와 공개 계약표의 기본급·캡 산입액'
        : ref.precision[0].source === 'espn'
          ? 'ESPN의 급여와 공개 계약표의 기본급·캡 산입액'
          : '지명 순번별 신인 급여와 공개 캡 산입액') +
      '이 일치하는 연도는 달러 단위로 조정했습니다.' +
      (ref.action === 'option'
        ? ' 옵션도 보완했습니다.'
        : ref.action === 'linked'
          ? ' 연도별 계약표도 추가했습니다.'
          : '')
    );
  if (ref.action === 'option') return '연도별 금액은 유지하고 개막 당시 남아 있던 옵션을 보완했습니다.';
  if (ref.status === 'round')
    return '개막액과 공개 캡 산입액의 차이가 5천 달러 이내라 기존 금액을 유지했습니다.';
  if (ref.status !== 'equal')
    return '두 자료에서 금액이나 기간이 다릅니다. 사유가 확인되지 않은 부분은 기존 계약을 유지했습니다.';
  if (ref.action === 'linked') return '개막 급여와 기간을 대조해 공개 자료의 연도별 금액을 추가했습니다.';
  return '개막 급여가 공개 캡 산입액과 일치합니다. 인센티브와 보장액은 별도 항목으로 표시합니다.';
}

export const unresolved = (ref: ContractEvidence) =>
  ref.deal
    ? !!ref.deal.pending
    : ref.action !== 'correction' && !ref.twoWay && ['term', 'cap', 'future'].includes(ref.status);

function discrepancy(
  ref: ContractEvidence,
  rows: { year: number; delta: number | null; amount: number | null }[]
) {
  if (ref.deal) return (ref.reason === 'separate' ? why(ref) + ' ' : '') + ref.deal.note;
  if (!unresolved(ref)) return why(ref);
  const visible = rows.filter((r) => r.delta != null);
  const game = rows.filter((r) => r.amount != null);
  if (visible.length !== rows.length || ref.status === 'term') {
    return (
      '계약 기간에 차이가 있습니다. 검증 명단은 ' +
      game.length +
      '시즌, 공개 표는 ' +
      ref.rows.length +
      '시즌입니다. 한쪽에만 있는 연도의 차액은 계산하지 않았습니다. 계약 기간은 기존 자료를 유지했습니다.'
    );
  }
  const changed = visible.filter((r) => r.delta);
  if (!changed.length) return why(ref);
  const total = visible.reduce((sum, v) => sum + v.delta!, 0);
  const first = changed[0];
  const base = ref.rows.find((r) => r.year === first.year);
  const note =
    first.year +
    '–' +
    String(first.year + 1).slice(2) +
    '부터 차이가 있습니다. 이 시즌 공개 캡 산입액이 ' +
    formatMoney(Math.abs(first.delta!)) +
    (first.delta! > 0 ? ' 높습니다.' : ' 낮습니다.');
  const reason =
    base && base.base === first.amount
      ? base.incentive === first.delta
        ? '기존 급여는 공개 기본급과 같고 차액은 공개 인센티브와 같습니다.'
        : '기존 급여와 공개 기본급은 같습니다.'
      : base?.incentive
        ? '공개 기본급과 인센티브도 별도로 확인하세요.'
        : '';
  const comparison = total
    ? '같은 기간 합계의 차이는 ' + formatMoney(Math.abs(total)) + '입니다.'
    : '연도별 배분이 달라도 총액은 같습니다.';
  return [
    note,
    reason,
    comparison,
    ref.unlikely?.some(Boolean)
      ? changed.every((r) => r.delta === -(ref.unlikely?.[r.year - 2026] ?? 0))
        ? '차액은 개인 계약표에서 달성 가능성이 낮다고 분류된 보너스와 같습니다. 캡 분류를 추가로 확인해야 합니다.'
        : '개인 계약표의 별도 조건부 보너스는 아래에 따로 기재했습니다.'
      : '',
    ref.precision?.length ? '해당 기간의 나머지 조건은 유지했습니다.' : '기존 계약을 유지했습니다.',
  ]
    .filter(Boolean)
    .join(' ');
}

export const rankLabels = {
  ambiguous: '금액 중복 · 판단 제외',
  twoWay: '투웨이 · 일반 캡 제외',
  match: '개막 산입액과 일치',
  base: '공개 기본급과 일치',
  public: '공개 캡 산입액과 일치',
  different: '개막 산입액과 차이',
};

// 개막 검증 명단만 합산한다. 이후 저장에서 발생한 거래와 홀드가 섞이지 않게 한다.
function rankingImpact(ref: ContractEvidence) {
  if (!ref.beforeRanking) return;
  const club = openingContracts.filter(
    ({ p, t, ref: v }) => t.id === ref.team && !p.isTwoWay && v.action !== 'excluded'
  );
  const dead = (priorCharges[ref.team] ?? []).reduce((sum, c) => sum + (c.amounts[2026 - c.start] ?? 0), 0);
  const gross = club.reduce((sum, { p }) => sum + openingPlayer(p).salary, dead);
  const updated = club.filter((v) => v.ref.beforeRanking);
  const previous = updated.reduce(
    (sum, v) => sum + v.ref.beforeRanking![0] - openingPlayer(v.p).salary,
    gross
  );
  const cap = sourceBook.cba.salaryCap;
  return {
    before: ref.beforeRanking,
    adjusted: updated.length,
    gross,
    previous,
    space: cap - gross,
    previousSpace: cap - previous,
  };
}

function compareRanking(ref: ContractEvidence, start: number) {
  if (!ref.ranking?.length) return;
  const rows = ref.ranking;
  const amount = new Set(rows.map((v) => v.amount)).size === 1 ? rows[0].amount : null;
  const first = ref.rows[0];
  const status =
    amount === null
      ? 'ambiguous'
      : ref.twoWay
        ? 'twoWay'
        : amount === start
          ? 'match'
          : amount === first?.base
            ? 'base'
            : amount === first?.cap
              ? 'public'
              : 'different';
  return { rows, amount, status, verdict: rankLabels[status], impact: rankingImpact(ref) };
}

// 거래나 저장에 영향이 없는 읽기 전용 비교다. 투웨이는 기본급을 표시하고 캡과 비교하지 않는다.
export function compareContract({ p, t, ref }: Contract) {
  const start = openingPlayer(p);
  const exclude = ref.action === 'excluded';
  const inGame = exclude ? [] : salaryLines(start, 2026);
  const years = [...new Set([...inGame, ...ref.rows].map((v) => v.year))].sort((a, b) => a - b);
  const rows = years.map((year) => {
    const g = inGame.find((v) => v.year === year);
    const o = ref.rows.find((v) => v.year === year);
    return {
      year,
      amount: g?.salary ?? null,
      option: g?.option,
      gameGuarantee: g?.guaranteed,
      unlikely: g?.unlikely ?? (ref.unlikely?.[year - 2026] || undefined),
      kickerPaid: g?.kickerPaid,
      apron: g && !p.isTwoWay ? g.salary + (g.unlikely ?? 0) : undefined,
      estimate: g?.source === 'estimated' || undefined,
      cap: o?.cap,
      base: o?.base,
      guaranteed: o?.guaranteed,
      incentive: o?.incentive,
      publicOption: o?.option,
      decision: o?.decision,
      result: o?.result,
      extension: o?.extension || undefined,
      delta: g && o && !p.isTwoWay ? o.cap - g.salary : null,
    };
  });
  const salary = ref.espn?.amount;
  const first = ref.rows[0];
  const espn = ref.espn && {
    ...ref.espn,
    verdict:
      salary == null
        ? '급여 미표기'
        : salary === first?.base && salary === first?.cap
          ? '기본급·캡 모두 일치'
          : salary === first?.base
            ? '공개 기본급과 일치'
            : salary === first?.cap && !ref.twoWay
              ? '공개 캡 산입액과 일치'
              : salary === start.salary
                ? '검증 명단 급여와 일치'
                : '비교 금액과 차이',
  };
  const maximum = ref.maximum && {
    ...ref.maximum,
    byCap: Math.round((sourceBook.cba.salaryCap * ref.maximum.rate) / 100),
    byPrior: Math.round((ref.maximum.prior * 105) / 100),
  };
  return {
    key: p.id,
    deal: ref.deal,
    ranking: compareRanking(ref, start.salary),
    espn,
    maximum,
    precision: ref.precision,
    selection: ref.selection,
    scale: ref.scale,
    draftChange: p.draft !== start.draft ? { before: p.draft, after: start.draft } : undefined,
    subsequentDecline: ref.subsequentDecline,
    name: p.name,
    alias: ref.alias ? ref.listedName : undefined,
    team: t.id,
    listed: ref.listed,
    tw: !!p.isTwoWay,
    status: ref.status,
    label: contractLabels[ref.status],
    action: ref.action,
    policy:
      ref.precision?.length && ref.action === 'baseline' ? '연봉표 정밀 조정' : actionLabels[ref.action],
    unresolved: unresolved(ref),
    note: [ref.incentiveNote && !ref.deal ? '' : discrepancy(ref, rows), ref.incentiveNote]
      .filter(Boolean)
      .join(' '),
    before: ref.action === 'included' ? null : p.salary,
    start: exclude ? null : start.salary,
    rows,
    sources: sources([
      ref.source ?? sourceBook.teamSource.get(t.id),
      ref.tracker,
      ...(ref.deal?.sources ?? []),
      ref.profile,
      rows.some((r) => r.incentive || r.unlikely || r.kickerPaid) ? 'cba2023' : undefined,
      ref.reason === 'max' || maximum ? 'nbaCap' : undefined,
      ...(maximum ? ['nbpa', 'cba2023', 'hoopsMax'] : []),
      ref.espn && 'espn-' + ref.espn.team,
      ...(ref.ranking?.map((v) => 'salary-espn-' + v.page) ?? []),
      ref.precision?.some((v) => v.source === 'minimum') ? 'hrMin' : undefined,
      ref.selection && 'draft' + ref.selection.year,
      ref.scale && ref.selection && 'scale' + ref.selection.year,
      ref.subsequentDecline ? 'recap2027' : undefined,
      p.id === 'uta-keyonte-george' ? sourceBook.checked['uta-keyonte-george'].source : undefined,
    ]),
  };
}

export function comparePick({ id, orig, ref, owner, lock }: Pick) {
  const note = pickNote(id);
  const lost = ref.status === 'lost';
  const rule = lost
    ? '2026-09-02 NBA 발표에 따라 LAC의 2029~2033년 1라운드를 매년 한 장씩 박탈합니다. 2029년에는 LAC가 받은 IND 원픽, 2030년부터는 LAC 자체 원픽입니다. 거래나 지명에 쓸 수 없습니다.'
    : (note?.rule ??
      (lock
        ? '기존 보호와 교환권을 먼저 적용합니다. 확정 전까지 원구단에 보관하며 트레이드 대상에서 제외합니다.'
        : (orig === owner ? '원구단 보유' : orig + ' → ' + owner + ' 양도') +
          '로 시작합니다. 현재 저장에서 발생한 거래는 별도로 반영합니다.'));
  return {
    id,
    title: lost ? 'LA 클리퍼스 징계' : (note?.title ?? (lock ? '추첨 후 정산' : '개막 시점 양도 내역')),
    rule,
    interpreted: note?.interpreted,
    related: relatedPicks(id),
    sources: sources([
      ref.source,
      'realgm',
      lost ? 'nbaLac' : undefined,
      ...(note?.sources ?? []),
      (ref.latest ?? '') > '2026-12-05' ? 'official' : undefined,
    ]),
  };
}
