import type { CompletedFaSigning, FreeAgent, DeadlineRumorItem } from '../types/game';
import { leapTitle, leapWorkload } from './developmentLeap';
import { signerLabel } from './tradeTenure';
import { formatMillions, addDaysIso } from '../utils/format';
import { agencyOf } from './clubRelations';
import { buildFaPriorityProfile, computeFaMarketSalary, getPlayerMaxSalary } from './freeAgencyEngine';
import { statement, pressQuestions } from './pressDesk';
import { competitions } from './prospectGames';
import { sourceInfo, type Scene, type Card } from './wireModel';

export function leads(s: Scene, fa: FreeAgent) {
  const written = new Set(
    (s.freeAgency?.offers ?? [])
      .filter(
        (o) =>
          o.faId === fa.id &&
          o.teamId !== s.userTeamId &&
          o.submittedDate <= s.currentDate &&
          ['pending', 'verbal_agreed', 'offer_sheet_rfa'].includes(o.status)
      )
      .map((o) => o.teamId)
  );
  const interested = new Set(
    (fa.summerInterest ?? []).filter((id) => id !== s.userTeamId && !written.has(id))
  );
  const ask =
    fa.shortMarket?.ask || fa.askingSalary || computeFaMarketSalary(fa.ovr, fa.age, s.cba, fa.serviceYears);
  return { written: written.size, interested: interested.size, ask };
}

export function agentPitch(s: Scene, fa: FreeAgent): Card {
  const { written, interested, ask } = leads(s, fa);
  const source = agencyOf(fa),
    style = sourceInfo(source).beat;
  const priority = (fa.priorities ?? buildFaPriorityProfile(fa.id, fa.ovr, fa.age, !!fa.prevTeamId)).label;
  const lift = style === '시장가 우선' ? 0.145 : style === '장기 보장 우선' ? 0.075 : 0.03;
  const estimate = Math.min(getPlayerMaxSalary(fa.age, s.cba, fa.serviceYears), Math.round(ask * (1 + lift)));
  const type = written ? 'offers' : interested ? 'inquiry' : 'price';
  const title = written
    ? '협상 상대가 더 있습니다'
    : interested
      ? '관심을 보인 팀이 있습니다'
      : style === '장기 보장 우선'
        ? '보장 기간을 우선합니다'
        : '첫해 ' + formatMillions(estimate) + '을 목표로 합니다';
  const quote = written
    ? '다른 구단의 서면 제안을 받았습니다.'
    : interested
      ? style === '시장가 우선'
        ? '관심을 경쟁 수요로 보고 있습니다.'
        : '서머리그 이후 관심 문의가 있었습니다.'
      : '선수 측의 출발점은 첫해 ' + formatMillions(estimate) + '입니다.';
  const date = s.currentDate;
  return {
    id: ['agent', date, s.userTeamId, fa.id, type].join('/'),
    date,
    source,
    kind: 'agent',
    topic: 'market',
    teams: fa.prevTeamId ? [fa.prevTeamId] : [],
    headline: fa.name + ' · ' + title,
    body:
      quote +
      ' ' +
      (style === '신속한 합의'
        ? '빠른 결정을 선호합니다.'
        : style === '장기 보장 우선'
          ? '내년 역할도 설명해 주세요.'
          : '시장 평가를 반영한 조건을 원합니다.'),
    basis: '대리인 연락 · ' + style + ' / 선수의 주된 선호는 ' + priority,
    subject: fa.id,
    person: fa.name,
    scope: s.userTeamId ?? undefined,
    deadline: addDaysIso(date, style === '신속한 합의' ? 3 : 5),
    lead: { type, estimate },
  };
}
function marketStory(v: DeadlineRumorItem): Card {
  return {
    id: v.id,
    date: v.date,
    source: v.reporter,
    kind: 'rumor',
    topic: 'trade',
    teams: v.involvedTeams,
    headline: v.headline,
    body: v.detail,
    subject: v.playerId,
    person: v.playerName,
    basis: '공개 로스터와 구단의 보강 방향을 바탕으로 한 전망',
    deadline: addDaysIso(v.date, 5),
    lead: { type: 'fit', owner: v.sourceTeam, destination: v.targetTeam },
  };
}
function registration(r: CompletedFaSigning): Card {
  return {
    id: 'sign/' + r.id,
    date: r.date,
    source: '리그 사무국',
    kind: 'official',
    topic: 'market',
    teams: [r.teamId, ...(r.fromTeamId ? [r.fromTeamId] : [])],
    subject: r.faId ?? r.playerId,
    person: r.faName,
    headline: r.teamAbbr + ' · ' + r.faName + ' ' + r.years + '년 계약',
    body:
      '총액 ' +
      formatMillions(r.totalValue) +
      ' · 첫해 ' +
      formatMillions(r.firstYearSalary) +
      ' · ' +
      r.contractLabel,
    basis: r.wasRfaMatch
      ? '제한적 FA 매칭 완료'
      : r.wasSignAndTrade
        ? '사인앤트레이드 등록'
        : '서명 후 계약 등록',
  };
}
export function camp(s: Scene): Card[] {
  const cards: Card[] = [
    {
      id: 'camp/' + s.season,
      date: s.currentDate,
      source: '리그 사무국',
      kind: 'official',
      topic: 'league',
      teams: [],
      headline: s.season + ' 시즌 훈련 캠프 개막',
      body:
        s.teams.length +
        '개 구단이 새 시즌 준비에 들어갔습니다. 샐러리캡 ' +
        formatMillions(s.cba.salaryCap) +
        ' · 사치세 기준 ' +
        formatMillions(s.cba.luxuryTax) +
        '.',
      basis: '시즌 캘린더와 재정 공시',
    },
  ];
  return [...cards, ...marketFeed(s)];
}
function marketFeed(s: Scene) {
  const tips =
    s.deadlineMarket?.rumors.filter((r) => !!r.playerId && r.date === s.currentDate).map(marketStory) ?? [];
  const agents = [...s.freeAgents].sort((a, b) => b.askingSalary - a.askingSalary);
  const chosen = agents.find((f) => sourceInfo(agencyOf(f)).beat === '시장가 우선') ?? agents[0];
  if (chosen && s.userTeamId) tips.push(agentPitch(s, chosen));
  return tips;
}
function gameCards(prev: Scene, s: Scene, out: Card[]) {
  if (prev.schedule === s.schedule && prev.recentResults === s.recentResults) return;
  const prior = new Set(prev.schedule.filter((g) => g.played).map((g) => g.id));
  const following = new Set([...s.wire.teams, s.userTeamId]);
  for (const g of s.schedule) {
    if (!g.played || prior.has(g.id) || g.homeScore == null || g.awayScore == null) continue;
    const teams = [g.homeTeamId, g.awayTeamId];
    const margin = Math.abs(g.homeScore - g.awayScore);
    if (!teams.some((t) => following.has(t)) && margin > 1 && !g.overtimes && g.eventType !== 'nba_cup_final')
      continue;
    const type = g.eventLabel ?? (g.isPreseason ? '프리시즌' : '정규시즌');
    const winner = g.homeScore > g.awayScore ? g.homeTeamId : g.awayTeamId;
    out.push({
      id: 'game/' + s.season + '/' + g.id,
      date: g.date,
      source: '리그 기록실',
      kind: 'official',
      topic: 'game',
      teams,
      headline: teams[0] + ' ' + g.homeScore + ' – ' + g.awayScore + ' ' + teams[1],
      body:
        type +
        ' · ' +
        winner +
        ' ' +
        margin +
        '점 차 승리' +
        (g.overtimes ? ' · 연장 ' + g.overtimes + '회' : ''),
      basis: '종료된 경기의 공식 점수',
    });
  }
  const beforePlay = new Set(prev.recentResults.map((g) => g.gameId));
  for (const g of s.recentResults)
    if (g.isPlayoff && !beforePlay.has(g.gameId)) {
      out.push({
        id: 'play/' + s.season + '/' + g.gameId,
        date: g.date,
        source: '리그 기록실',
        kind: 'official',
        topic: 'game',
        teams: [g.homeTeamId, g.awayTeamId],
        headline: g.homeTeamId + ' ' + g.homeScore + ' – ' + g.awayScore + ' ' + g.awayTeamId,
        body: g.roundLabel ?? '플레이오프',
        basis: '플레이오프 종료 기록',
      });
    }
}
function prospectCards(prev: Scene, s: Scene, out: Card[]) {
  const w = s.scouting?.world,
    old = prev.scouting?.world;
  if (!w || w === old) return;
  const prior = w.year === old?.year ? old : undefined;
  const roots = w.events.slice(prior?.events.length ?? 0),
    star = new Set(w.watch);
  const events = new Map<string, typeof roots>();
  for (const e of roots) {
    const items = events.get(e.kind) ?? [];
    events.set(e.kind, [...items, e]);
  }
  for (const [kind, list] of events) {
    const top = list
      .slice(0, 3)
      .map((e) => w.members[e.id].player.name)
      .join(', ');
    out.push({
      id: 'world/' + w.year + '/' + kind,
      date: list[0].date,
      source: '대회 사무국',
      kind: 'official',
      topic: 'prospect',
      teams: [],
      headline: kind + ' · ' + list.length + '명',
      body:
        top +
        (list.length > 3 ? ' 외 ' + (list.length - 3) + '명' : '') +
        ' · 대학·해외 리그의 이동·참가에서 전체 명단을 볼 수 있습니다.',
      basis: '등록선수 변동 명단',
    });
    for (const e of list.filter((e) => star.has(e.id) || s.wire.people.includes(e.id))) {
      const p = w.members[e.id].player;
      out.push({
        id: 'move/' + w.year + '/' + kind + '/' + p.id,
        date: e.date,
        source: '이서윤',
        kind: 'report',
        topic: 'prospect',
        teams: [],
        headline: p.name + ' · ' + kind,
        subject: p.id,
        person: p.name,
        body:
          (e.from && e.to !== e.from ? w.clubs[e.from].name + ' → ' : '') +
          w.clubs[e.to].name +
          ' · ' +
          e.reason,
        basis: '대회 등록 명단과 소속팀 확인',
      });
    }
  }
  for (const r of w.champions.slice(prior?.champions.length ?? 0)) {
    const p = r.mvp && w.members[r.mvp]?.player;
    out.push({
      id: 'cup/' + w.year + '/' + r.league,
      date: r.date,
      source: '대회 사무국',
      kind: 'official',
      topic: 'prospect',
      teams: [],
      headline: competitions[r.league].name + ' 우승 · ' + w.clubs[r.club].name,
      body: '최우수 선수 ' + (p ? p.name : '미집계'),
      subject: r.mvp ?? undefined,
      person: p ? p.name : undefined,
      basis: '가상 리그 결승과 수상 기록',
    });
  }
  if (!s.userTeamId) return;
  for (const key of star) {
    const a = w.members[key];
    if (!a) continue;
    const count = prior?.members[key]?.stats.gp ?? 0;
    if (count < 5 && a.stats.gp >= 5) {
      const five =
        s.scouting!.reports[key]?.games?.filter((g) => g.minutes).slice(0, 5) ??
        w.fixtures
          .filter((f) => f.reserves?.[key]?.[0])
          .slice(0, 5)
          .map((f) => ({ date: f.date, minutes: f.reserves![key][0] }));
      if (five.length !== 5) continue;
      out.push({
        id: 'form/' + w.year + '/' + key,
        date: five[4].date,
        source: '이서윤',
        kind: 'speculation',
        topic: 'prospect',
        teams: [],
        person: a.player.name,
        subject: key,
        scope: s.userTeamId,
        headline: a.player.name + ' · 다음 기회에도 이 역할을 이어갈까',
        body:
          '첫 5경기에서 평균 ' +
          (five.reduce((acc, g) => acc + g.minutes, 0) / 5).toFixed(1) +
          '분을 소화했습니다. 출전 시간이 유지될지 추가 관찰이 필요합니다.',
        basis: '관심 선수의 공개 경기 5경기 · 역할 전망',
        deadline: addDaysIso(five[4].date, 7),
        lead: { type: 'watch' },
      });
    }
  }
}

function transactionCards(prev: Scene, s: Scene, out: Card[], registrations: CompletedFaSigning[]) {
  const trades = new Set(prev.leagueTrades.map((t) => t.id));
  for (const trade of s.leagueTrades)
    if (!trades.has(trade.id)) {
      out.push({
        id: 'trade/' + trade.id,
        date: trade.date,
        source: '리그 사무국',
        kind: 'official',
        topic: 'trade',
        teams: trade.teams,
        headline: trade.headline,
        body: trade.summary
          .map(
            (t) =>
              t.teamId +
              ' 영입 · ' +
              [...t.receivedPlayers, ...t.receivedPicks].join(', ') +
              (trade.gmAtTrade ? ' / 당시 단장 · ' + signerLabel(s.jobs, trade, t.teamId) : '')
          )
          .join('\n'),
        basis: '승인된 거래 원장',
      });
    }
  const prior = new Set(prev.freeAgency?.completedSignings.map((a) => a.id));
  for (const sign of registrations) if (!prior.has(sign.id)) out.push(registration(sign));
  if (s.freeAgency) {
    const previous = new Set(prev.freeAgency?.offers.map((o) => o.id + '/' + o.status));
    for (const o of s.freeAgency.offers) {
      if (previous.has(o.id + '/' + o.status) || o.status === 'declined') continue;
      const fa = s.freeAgents.find((v) => v.id === o.faId);
      if (!fa) continue;
      if (o.teamId === s.userTeamId || (o.status === 'offer_sheet_rfa' && fa.prevTeamId === s.userTeamId)) {
        const status =
          o.status === 'verbal_agreed'
            ? '구두 합의'
            : o.status === 'offer_sheet_rfa'
              ? '제한적 FA 오퍼시트'
              : '의향서 제출';
        out.push({
          id: 'own/' + o.id + '/' + o.status,
          date: s.currentDate,
          kind: 'direct',
          source: '계약 담당',
          topic: 'market',
          teams: [o.teamId],
          scope: s.userTeamId!,
          person: fa.name,
          subject: fa.id,
          headline: fa.name + ' · ' + status,
          body:
            o.teamId +
            ' · ' +
            o.years +
            '년 첫해 ' +
            formatMillions(o.firstYearSalary) +
            (o.status === 'offer_sheet_rfa' && o.rfaMatchDeadline
              ? ' · ' + fa.prevTeamId + ' 매칭 마감 ' + o.rfaMatchDeadline + ' 23:59 ET'
              : ' · 등록 절차가 남아 있습니다.'),
          basis: '우리 구단에 전달된 문서',
        });
      } else if (o.status === 'pending' && s.userTeamId) {
        out.push(agentPitch(s, fa));
      }
    }
    if (!prev.freeAgency) out.push(...marketFeed(s));
  }
  const off = s.offseason;
  if (off && off !== prev.offseason) {
    const picked = new Set(prev.offseason?.selections.map((r) => r.prospect.id));
    const picks = off.selections.filter((r) => !picked.has(r.prospect.id));
    for (const r of picks) {
      const p = r.prospect;
      out.push({
        id: 'draft/' + off.draftYear + '/' + p.id,
        date: s.currentDate,
        kind: 'official',
        topic: 'prospect',
        teams: [r.teamId],
        source: '드래프트 본부',
        subject: p.id,
        person: p.name,
        headline: r.pickNumber + '순위 · ' + r.teamId + ' ' + p.name + ' 지명',
        body: p.pos + ' · ' + p.origin,
        basis: '확정 지명 명단',
      });
    }
  }
  if (s.teams === prev.teams) return;
  const tracked = new Set([...s.wire.teams, s.userTeamId]);
  const priorPlayers = new Map(prev.teams.flatMap((t) => t.players.map((p) => [p.id, p] as const)));
  for (const t of s.teams)
    for (const p of t.players) {
      const last = priorPlayers.get(p.id);
      if (last === p) continue;
      const id = p.id;
      const injury = p.injury,
        reported = injury?.occurred;
      if (
        injury &&
        reported &&
        reported >= prev.currentDate &&
        reported !== last?.injury?.occurred &&
        (injury.severity !== 'managed' || tracked.has(t.id) || s.wire.people.includes(id))
      ) {
        out.push({
          id: 'injury/' + id + '/' + reported,
          date: reported,
          kind: 'official',
          topic: 'health',
          source: '구단 공보실',
          teams: [t.id],
          subject: id,
          person: p.name,
          headline: t.id + ' · ' + p.name + ' 부상 발표',
          body: injury.injury + ' · 출전 여부는 회복 상태에 따라 달라집니다.',
          basis: '경기 중 부상 보고',
        });
      }
      if (last && last.injury && !injury && (tracked.has(t.id) || s.wire.people.includes(id))) {
        out.push({
          id: 'back/' + id + '/' + s.currentDate,
          date: s.currentDate,
          kind: 'report',
          topic: 'health',
          source: '알렉스 리',
          teams: [t.id],
          subject: id,
          person: p.name,
          headline: t.id + ' · ' + p.name + ' 부상 명단 해제 확인',
          body: '공개 명단 기준으로 현재 부상자에 포함되지 않았습니다. 출전 시간은 미정입니다.',
          basis: '부상자 명단 대조',
        });
      }
      for (const h of p.contractHistory?.slice(0, 3) ?? []) {
        if (
          !['extension', 'conversion', 'option', 'fa_signing'].includes(h.type) ||
          h.date < prev.currentDate ||
          h.date > s.currentDate
        )
          continue;
        if (last?.contractHistory?.some((v) => v.date === h.date && v.summary === h.summary)) continue;
        if (
          h.type === 'fa_signing' &&
          (registrations.some((r) => r.playerId === p.id) || (!last && s.season !== prev.season))
        )
          continue;
        out.push({
          id: 'term/' + p.id + '/' + h.date + '/' + h.type,
          date: h.date,
          source: '구단 공보실',
          kind: 'official',
          topic: 'market',
          teams: [t.id],
          subject: p.id,
          person: p.name,
          headline: t.id + ' · ' + p.name + ' 계약 변동',
          body: h.summary,
          basis: '계약 이력 공시',
        });
      }
    }
}
function coverage(prev: Scene, s: Scene, out: Card[]) {
  if (s.inbox !== prev.inbox && s.userTeamId) {
    const known = new Set(prev.inbox.map((m) => m.id));
    for (const m of s.inbox)
      if (!known.has(m.id) && m.date >= prev.currentDate && ['scouting', 'medical'].includes(m.category)) {
        // 매칭 문서는 거래 뉴스로 먼저 발행했다. 소식함 원본을 유망주 기사로 중복 전재하지 않는다.
        if (
          m.id.startsWith('msg-rfa-sheet-') &&
          out.some((c) => c.id === 'own/' + m.id.slice('msg-rfa-sheet-'.length) + '/offer_sheet_rfa')
        )
          continue;
        const scout = m.category === 'scouting' && m.subject.includes('관찰 보고');
        const target =
          scout && s.scouting
            ? Object.values(s.scouting.reports).find(
                (r) =>
                  r.visits?.some((v) => v.date === m.date && v.name === m.senderName) &&
                  m.id.includes('-' + r.prospectId + '-')
              )
            : undefined;
        out.push({
          id: 'message/' + m.id,
          date: m.date,
          source: m.senderName,
          kind: scout ? 'scout' : 'internal',
          topic: m.category === 'medical' ? 'health' : m.tradeOffer ? 'trade' : 'prospect',
          teams: [s.userTeamId],
          scope: s.userTeamId,
          subject: target?.prospectId ?? m.targetPlayerId,
          person: target && s.scouting?.world?.members[target.prospectId]?.player.name,
          headline: m.subject,
          body: m.body,
          basis: '구단 소식함 · ' + m.senderRole,
        });
      }
  }
  if (s.lockerRoom !== prev.lockerRoom && s.userTeamId) {
    const known = new Set(prev.lockerRoom?.resolvedHistory.map((v) => v.id));
    for (const item of s.lockerRoom?.resolvedHistory ?? [])
      if (!known.has(item.id) && item.type === 'press') {
        out.push({
          id: 'press/' + item.id,
          ...statement(s, item),
          date: item.date,
          source: '알렉스 리',
          kind: 'report',
          topic: 'press',
          teams: [s.userTeamId],
          headline: item.title,
          body: item.choiceLabel,
          basis: '기자회견 공개 답변',
        });
      }
  }
  if (s.currentAwards && s.currentAwards?.season !== prev.currentAwards?.season) {
    for (const [name, p] of [
      ['MVP', s.currentAwards.mvp],
      ['수비상', s.currentAwards.dpoy],
      ['신인상', s.currentAwards.roy],
    ] as const)
      if (p) {
        out.push({
          id: 'award/' + s.season + '/' + name,
          date: s.currentDate,
          source: '리그 사무국',
          kind: 'official',
          topic: 'league',
          teams: [p.teamId],
          subject: p.playerId,
          person: p.name,
          headline: s.season + ' ' + name + ' · ' + p.name,
          body: p.teamId + ' 소속',
          basis: '시즌 시상식',
        });
      }
  }
  if (prev.seasonHistory !== s.seasonHistory) {
    const season = s.seasonHistory.find((v) => v.season === s.season);
    const prior = prev.seasonHistory.find((v) => v.season === s.season);
    if (season?.growth && prior && !prior.growth) {
      for (const player of season.growth) {
        const own = player.club === s.userTeamId;
        if (!player.leap || (!own && player.after < 76)) continue;
        const title = leapTitle(player.leap.kind);
        const line = leapWorkload(player.leap);
        const review =
          player.leap.kind === 'third'
            ? '두 번째 시즌을 마치며 한 단계 성장했습니다. 다음 캠프에서는 더 큰 역할을 맡겨 보세요.'
            : '이번 시즌에 실전 적응이 빨랐습니다. 다음 캠프에서 상위 로테이션으로 시험해 볼 만합니다.';
        out.push({
          id: 'leap/' + s.season + '/' + player.id,
          date: s.currentDate,
          source: own ? '육성 코치' : '리그 취재팀',
          kind: own ? 'internal' : 'report',
          topic: 'prospect',
          teams: [player.club],
          scope: own ? player.club : undefined,
          subject: player.id,
          person: player.name,
          headline: player.name + ' · ' + title,
          body: own
            ? review + ' ' + line
            : line +
              '. ' +
              player.club +
              '에서 시즌을 마친 ' +
              player.name +
              '의 다음 시즌 역할이 주목됩니다.',
          basis: s.season + (own ? ' 소속팀 코치 결산' : ' 경기 기록과 시즌 평가'),
        });
      }
    }
    if (season?.retirements?.length && prior && !prior.retirements?.length) {
      const featured = new Set([...s.wire.teams, s.userTeamId]);
      const others = [];
      for (const p of season.retirements) {
        if (p.ovr < 80 && !featured.has(p.teamId) && !s.wire.people.includes(p.id)) {
          others.push(p);
          continue;
        }
        out.push({
          id: 'retire/' + s.season + '/' + p.id,
          date: s.currentDate,
          source: '리그 사무국',
          kind: 'official',
          topic: 'league',
          teams: p.teamId === 'FA' ? [] : [p.teamId],
          subject: p.id,
          person: p.name,
          headline: p.name + ' · 현역 은퇴 발표',
          body:
            (p.age ? p.age + '세 · ' : '') +
            (p.teamId === 'FA' ? '자유계약 신분' : '마지막 소속 ' + p.teamId),
          basis: s.season + ' 은퇴 공시',
        });
      }
      if (others.length)
        out.push({
          id: 'retirees/' + s.season,
          date: s.currentDate,
          source: '리그 사무국',
          kind: 'official',
          topic: 'league',
          teams: [...new Set(others.map((p) => p.teamId).filter((id) => id !== 'FA'))],
          headline: s.season + ' · ' + others.length + '명 은퇴 명단',
          body: others.map((p) => p.name + (p.teamId !== 'FA' ? ' (' + p.teamId + ')' : '')).join(' · '),
          basis: '시즌 종료 은퇴 공시',
        });
    }
  }
  const before = new Set(prev.seasonHistory.map((v) => v.season));
  for (const item of s.seasonHistory)
    if (item.championId && !before.has(item.season))
      out.push({
        id: 'title/' + item.season,
        date: s.currentDate,
        source: '리그 사무국',
        kind: 'official',
        topic: 'league',
        teams: [item.championId, ...(item.runnerUpId ? [item.runnerUpId] : [])],
        headline: item.season + ' 챔피언 · ' + item.championName,
        body: '준우승 ' + item.runnerUpName + (item.finalsMvp ? ' · 파이널 MVP ' + item.finalsMvp.name : ''),
        basis: '파이널 종료 기록',
      });
}
export function wireEvents(prev: Scene, s: Scene, registrations: CompletedFaSigning[]) {
  const out: Card[] = [];
  if (prev.currentDate !== s.currentDate && s.currentDate.endsWith('-10-01') && !s.offseason)
    out.push(...camp(s));
  else if (s.deadlineMarket !== prev.deadlineMarket) {
    const known = new Set(prev.deadlineMarket?.rumors.map((r) => r.id));
    for (const r of s.deadlineMarket?.rumors ?? [])
      if (r.playerId && !known.has(r.id) && r.date >= prev.currentDate) out.push(marketStory(r));
  }
  gameCards(prev, s, out);
  prospectCards(prev, s, out);
  transactionCards(prev, s, out, registrations);
  coverage(prev, s, out);
  out.push(...pressQuestions(prev, s));
  return out;
}
