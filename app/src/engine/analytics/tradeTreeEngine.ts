import type {
  DraftSelection,
  LeagueTradeRecord,
  OffseasonState,
  Player,
  PlayerCareerStats,
  PlayerSeasonStats,
  Team,
} from '../../types/game';

export type TradeTreeNodeKind =
  | 'root_trade'
  | 'player_asset'
  | 'pick_asset'
  | 're_trade'
  | 'drafted_rookie'
  | 'current_value';

export interface TradeTreeNode {
  id: string;
  /** Phase 37-C: 4-Hop Deep Lineage (0=Origin, 1=1차 자산, 2=2차 재트레이드/루키 실명 전환, 3=3차 파생/현재 임팩트) */
  column: 0 | 1 | 2 | 3;
  side: 'root' | 'user' | 'partner';
  kind: TradeTreeNodeKind;
  title: string;
  subtitle: string;
  teamAbbr: string;
  wsValue: number;
  badge?: string;
  tone: 'gold' | 'sky' | 'green' | 'crimson' | 'purple';
}

export interface TradeTreeEdge {
  fromId: string;
  toId: string;
  label: string;
  tone: 'sky' | 'gold' | 'crimson' | 'purple';
}

export interface TradeTreeAnalysis {
  id: string;
  date: string;
  season: string;
  headline: string;
  isBenchmarkExample: boolean;
  userTeamAbbr: string;
  partnerTeamAbbr: string;
  userWsTotal: number;
  partnerWsTotal: number;
  wsNetDelta: number;
  retroGrade: 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D';
  verdictLabel: string;
  verdictNote: string;
  /** Phase 37-C: 심층 4-Hop 계보 메타 지표 */
  hopDepth: number;
  reTradeCount: number;
  rookieConversionsCount: number;
  nodes: TradeTreeNode[];
  edges: TradeTreeEdge[];
}

function estimatePlayerWinShares(
  playerName: string,
  allTeams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  careerStats: Record<string, PlayerCareerStats>
): { ws: number; currentTeamAbbr: string; player: Player | null } {
  const cleanName = playerName.replace(/\s*\(.*?\)\s*$/g, '').trim();
  let foundPlayer: Player | null = null;
  let currentTeamAbbr = 'FA';

  for (const t of allTeams) {
    const match = t.players.find((p) => p.name === cleanName || p.name === playerName);
    if (match) {
      foundPlayer = match;
      currentTeamAbbr = t.abbr;
      break;
    }
  }

  if (foundPlayer) {
    const st = playerStats[foundPlayer.id];
    if (st && st.gp >= 5) {
      const ppg = st.pts / st.gp;
      const rpg = st.reb / st.gp;
      const apg = st.ast / st.gp;
      const rawWs = ((ppg * 0.36 + rpg * 0.24 + apg * 0.32 - 3.2) * (st.gp / 82)) * 1.45;
      return {
        ws: Number(Math.max(0.2, Math.min(18, rawWs)).toFixed(1)),
        currentTeamAbbr,
        player: foundPlayer,
      };
    }
    const car = careerStats[foundPlayer.id];
    if (car && car.gp >= 20) {
      const ppg = car.pts / car.gp;
      const ws = Math.max(0.5, Math.min(16, ppg * 0.28 + (foundPlayer.ovr - 74) * 0.38));
      return { ws: Number(ws.toFixed(1)), currentTeamAbbr, player: foundPlayer };
    }
    const baseWs = Math.max(0.4, (foundPlayer.ovr - 71) * 0.48 + (foundPlayer.age <= 25 ? 1.1 : 0));
    return { ws: Number(baseWs.toFixed(1)), currentTeamAbbr, player: foundPlayer };
  }

  return { ws: 2.2, currentTeamAbbr: '리그 이동', player: null };
}

function estimatePickWinShares(pickLabel: string): number {
  if (pickLabel.includes('1R')) {
    if (pickLabel.includes('비보호') || pickLabel.includes('로터리') || /#\d\b/.test(pickLabel)) {
      return 5.8;
    }
    if (pickLabel.includes('스왑')) return 2.9;
    return 4.4;
  }
  return 1.3;
}

function parsePickDescriptor(pickLabel: string): {
  year: number | null;
  round: 1 | 2 | null;
  pickNum: number | null;
} {
  const yearMatch = pickLabel.match(/(20\d{2})/);
  const roundMatch = pickLabel.match(/([12])R/i);
  const slotMatch = pickLabel.match(/#(\d{1,2})/);
  return {
    year: yearMatch ? Number(yearMatch[1]) : null,
    round: roundMatch ? (Number(roundMatch[1]) as 1 | 2) : null,
    pickNum: slotMatch ? Number(slotMatch[1]) : null,
  };
}

interface ResolvedDraftedRookie {
  playerName: string;
  pos: string;
  ovr: number;
  age: number;
  draftYear: number;
  pickNumber: number;
  currentTeamAbbr: string;
  ws: number;
  salary: number;
}

/**
 * Phase 37-C: Traces a traded draft pick label back to the REAL drafted rookie name & OVR
 * using active offseason draft selections and multi-season drafted players (rookieMeta).
 */
export function resolvePickToDraftedRookie(params: {
  pickLabel: string;
  recipientTeamId: string;
  teams: Team[];
  offseason?: OffseasonState | null;
  playerStats: Record<string, PlayerSeasonStats>;
  careerStats: Record<string, PlayerCareerStats>;
}): ResolvedDraftedRookie | null {
  const { pickLabel, recipientTeamId, teams, offseason, playerStats, careerStats } = params;
  const parsed = parsePickDescriptor(pickLabel);
  if (!parsed.year || !parsed.round) return null;

  // 1. Check active offseason draft selections first (exact pick number or team+round match)
  const selections: DraftSelection[] = offseason?.selections ?? [];
  if (offseason && offseason.draftYear === parsed.year && selections.length > 0) {
    const matchedSel =
      (parsed.pickNum
        ? selections.find((s) => s.pickNumber === parsed.pickNum)
        : undefined) ??
      selections.find((s) => s.teamId === recipientTeamId && s.round === parsed.round);

    if (matchedSel) {
      const est = estimatePlayerWinShares(
        matchedSel.prospect.name,
        teams,
        playerStats,
        careerStats
      );
      return {
        playerName: matchedSel.prospect.name,
        pos: matchedSel.prospect.pos,
        ovr: est.player?.ovr ?? matchedSel.prospect.ovr,
        age: est.player?.age ?? matchedSel.prospect.age,
        draftYear: parsed.year,
        pickNumber: matchedSel.pickNumber,
        currentTeamAbbr: est.player ? est.currentTeamAbbr : recipientTeamId,
        ws: est.ws,
        salary: est.player?.salary ?? matchedSel.salary,
      };
    }
  }

  // 2. Check multi-season drafted rookies on live rosters via Player.rookieMeta
  const recipientTeam = teams.find((t) => t.id === recipientTeamId);
  const searchOrder = recipientTeam
    ? [recipientTeam, ...teams.filter((t) => t.id !== recipientTeamId)]
    : teams;

  for (const t of searchOrder) {
    const matchedPlayer = t.players.find((p) => {
      if (!p.rookieMeta) return false;
      if (p.rookieMeta.draftYear !== parsed.year) return false;
      if (parsed.pickNum) return p.rookieMeta.draftPick === parsed.pickNum;
      const pRound = p.rookieMeta.draftPick <= 30 ? 1 : 2;
      return pRound === parsed.round && t.id === recipientTeamId;
    });
    if (matchedPlayer && matchedPlayer.rookieMeta) {
      const est = estimatePlayerWinShares(matchedPlayer.name, teams, playerStats, careerStats);
      return {
        playerName: matchedPlayer.name,
        pos: matchedPlayer.pos,
        ovr: matchedPlayer.ovr,
        age: matchedPlayer.age,
        draftYear: matchedPlayer.rookieMeta.draftYear,
        pickNumber: matchedPlayer.rookieMeta.draftPick,
        currentTeamAbbr: t.abbr,
        ws: est.ws,
        salary: matchedPlayer.salary,
      };
    }
  }

  return null;
}

function scoreToRetroGrade(netDelta: number): {
  grade: TradeTreeAnalysis['retroGrade'];
  label: string;
} {
  if (netDelta >= 6.5) return { grade: 'S', label: '역대급 스틸 압승' };
  if (netDelta >= 3.5) return { grade: 'A+', label: '확실한 프론트오피스 승리' };
  if (netDelta >= 1.5) return { grade: 'A', label: '유리한 자산 가치 확보' };
  if (netDelta >= -0.8) return { grade: 'B+', label: '호각 · 윈윈(Win-Win) 트레이드' };
  if (netDelta >= -2.8) return { grade: 'B', label: '소폭 열세 (추가 성장 변수)' };
  if (netDelta >= -5.0) return { grade: 'C', label: '상대 구단 우세 판정' };
  return { grade: 'D', label: '오버페이 · 사후 재평가 아쉬움' };
}

function playerMatchesReceived(receivedPlayers: string[], targetName: string): boolean {
  const cleanTarget = targetName.replace(/\s*\(.*?\)\s*$/g, '').trim();
  return receivedPlayers.some(
    (rp) => rp === targetName || rp.replace(/\s*\(.*?\)\s*$/g, '').trim() === cleanTarget
  );
}

function buildAnalysisFromRecord(params: {
  record: LeagueTradeRecord;
  allTrades: LeagueTradeRecord[];
  teams: Team[];
  playerStats: Record<string, PlayerSeasonStats>;
  careerStats: Record<string, PlayerCareerStats>;
  offseason?: OffseasonState | null;
  focusTeamId: string;
  isBenchmarkExample?: boolean;
}): TradeTreeAnalysis {
  const {
    record,
    allTrades,
    teams,
    playerStats,
    careerStats,
    offseason,
    focusTeamId,
    isBenchmarkExample,
  } = params;

  const userSummary =
    record.summary.find((s) => s.teamId === focusTeamId) ?? record.summary[0];
  const partnerSummary =
    record.summary.find((s) => s.teamId !== userSummary?.teamId) ??
    record.summary[1] ??
    record.summary[0];

  const userAbbr =
    teams.find((t) => t.id === userSummary?.teamId)?.abbr ?? userSummary?.teamId ?? 'MY';
  const partnerAbbr =
    teams.find((t) => t.id === partnerSummary?.teamId)?.abbr ?? partnerSummary?.teamId ?? 'OPP';

  const nodes: TradeTreeNode[] = [];
  const edges: TradeTreeEdge[] = [];

  const rootId = `root-${record.id}`;
  nodes.push({
    id: rootId,
    column: 0,
    side: 'root',
    kind: 'root_trade',
    title: record.headline,
    subtitle: `${record.season} · ${record.date} · ${record.teams.join(' ↔ ')}`,
    teamAbbr: userAbbr,
    wsValue: 0,
    badge: record.isMultiTeam ? '3팀 블록버스터' : 'HOP 1 기점',
    tone: 'gold',
  });

  let userWsTotal = 0;
  let partnerWsTotal = 0;
  let reTradeCount = 0;
  let rookieConversionsCount = 0;

  const laterTrades = allTrades
    .filter((tr) => tr.id !== record.id && tr.date >= record.date)
    .sort((a, b) => a.date.localeCompare(b.date));

  const attachSideAssets = (
    summary: LeagueTradeRecord['summary'][number] | undefined,
    side: 'user' | 'partner',
    teamAbbr: string
  ) => {
    if (!summary) return;
    const isUser = side === 'user';
    const edgeTone = isUser ? 'sky' : 'crimson';

    // 1) Players acquired in HOP 1 -> trace up to HOP 4
    summary.receivedPlayers.slice(0, 3).forEach((pName, idx) => {
      const est = estimatePlayerWinShares(pName, teams, playerStats, careerStats);
      if (isUser) userWsTotal += est.ws;
      else partnerWsTotal += est.ws;

      const hop2Id = `${side}-pl-${record.id}-${idx}`;
      nodes.push({
        id: hop2Id,
        column: 1,
        side,
        kind: 'player_asset',
        title: pName.replace(/\s*\(.*?\)\s*$/g, ''),
        subtitle: est.player
          ? `${est.player.pos} · OVR ${est.player.ovr} · ${est.player.age}세`
          : `${teamAbbr} 영입 선수`,
        teamAbbr,
        wsValue: est.ws,
        badge: `${teamAbbr} 영입`,
        tone: isUser ? 'sky' : 'crimson',
      });
      edges.push({ fromId: rootId, toId: hop2Id, label: `${teamAbbr} 영입`, tone: edgeTone });

      // HOP 3: Check 2nd-hop re-trade of this player
      const hop2Trade = laterTrades.find((lt) =>
        lt.summary.some(
          (ls) => playerMatchesReceived(ls.receivedPlayers, pName) && ls.teamId !== summary.teamId
        )
      );
      const hop3Id = `${hop2Id}-h3`;
      const hop4Id = `${hop2Id}-h4`;

      if (hop2Trade) {
        reTradeCount += 1;
        const dstSummary = hop2Trade.summary.find((ls) =>
          playerMatchesReceived(ls.receivedPlayers, pName)
        );
        const destTeamId = dstSummary?.teamId ?? 'NBA';
        const retSummary = hop2Trade.summary.find((ls) => ls.teamId === summary.teamId);
        const returnedAsset =
          retSummary?.receivedPlayers[0] ?? retSummary?.receivedPicks[0] ?? '후속 자산 회수';

        nodes.push({
          id: hop3Id,
          column: 2,
          side,
          kind: 're_trade',
          title: `2차 재트레이드 → ${destTeamId}`,
          subtitle: `${hop2Trade.date} · 회수: ${returnedAsset}`,
          teamAbbr: destTeamId,
          wsValue: Number((est.ws * 0.85).toFixed(1)),
          badge: 'HOP 3 재트레이드',
          tone: 'purple',
        });
        edges.push({ fromId: hop2Id, toId: hop3Id, label: '재트레이드 분기', tone: 'purple' });

        // HOP 4: Check 3rd-hop downstream trade (player moved AGAIN or return asset re-traded!)
        const hop3Trade = laterTrades.find(
          (lt) =>
            lt.id !== hop2Trade.id &&
            lt.date >= hop2Trade.date &&
            lt.summary.some(
              (ls) =>
                (playerMatchesReceived(ls.receivedPlayers, pName) && ls.teamId !== destTeamId) ||
                (returnedAsset &&
                  playerMatchesReceived(ls.receivedPlayers, returnedAsset) &&
                  ls.teamId !== summary.teamId)
            )
        );

        if (hop3Trade) {
          reTradeCount += 1;
          const finalDst =
            hop3Trade.summary.find((ls) => playerMatchesReceived(ls.receivedPlayers, pName))
              ?.teamId ??
            hop3Trade.teams.find((t) => t !== destTeamId) ??
            'NBA';
          nodes.push({
            id: hop4Id,
            column: 3,
            side,
            kind: 're_trade',
            title: `3차 연쇄 트레이드 → ${finalDst}`,
            subtitle: `${hop3Trade.date} · 최종 소속 ${est.currentTeamAbbr} (+${est.ws.toFixed(1)} WS)`,
            teamAbbr: finalDst,
            wsValue: est.ws,
            badge: '4-HOP 연쇄',
            tone: 'gold',
          });
          edges.push({ fromId: hop3Id, toId: hop4Id, label: '3차 파생', tone: 'gold' });
        } else {
          // Check if the returned asset was a drafted rookie or active player
          const retRookie =
            retSummary?.receivedPicks[0]
              ? resolvePickToDraftedRookie({
                  pickLabel: retSummary.receivedPicks[0],
                  recipientTeamId: summary.teamId,
                  teams,
                  offseason,
                  playerStats,
                  careerStats,
                })
              : null;

          if (retRookie) {
            rookieConversionsCount += 1;
            nodes.push({
              id: hop4Id,
              column: 3,
              side,
              kind: 'drafted_rookie',
              title: `🎓 ${retRookie.playerName} (OVR ${retRookie.ovr})`,
              subtitle: `${retRookie.draftYear} #${retRookie.pickNumber} 지명 전환 · +${retRookie.ws.toFixed(1)} WS`,
              teamAbbr: retRookie.currentTeamAbbr,
              wsValue: retRookie.ws,
              badge: '루키 실명 전환',
              tone: 'green',
            });
          } else {
            const retEst = retSummary?.receivedPlayers[0]
              ? estimatePlayerWinShares(
                  retSummary.receivedPlayers[0],
                  teams,
                  playerStats,
                  careerStats
                )
              : null;
            nodes.push({
              id: hop4Id,
              column: 3,
              side,
              kind: 'current_value',
              title: retEst?.player
                ? `회수 자산: ${retEst.player.name} (${retEst.currentTeamAbbr})`
                : `${destTeamId} 이적 후 최종 가치`,
              subtitle: retEst?.player
                ? `OVR ${retEst.player.ovr} · 누적 +${retEst.ws.toFixed(1)} WS`
                : `현재 소속 ${est.currentTeamAbbr} · +${est.ws.toFixed(1)} WS`,
              teamAbbr: retEst?.currentTeamAbbr ?? est.currentTeamAbbr,
              wsValue: retEst ? retEst.ws : est.ws,
              badge: '최종 파생 임팩트',
              tone: isUser ? 'green' : 'gold',
            });
          }
          edges.push({ fromId: hop3Id, toId: hop4Id, label: '최종 임팩트', tone: edgeTone });
        }
      } else {
        // Player was NOT re-traded -> HOP 3 = Retention/Role Status, HOP 4 = Playoff/Contract Impact
        const retained = est.currentTeamAbbr === teamAbbr;
        nodes.push({
          id: hop3Id,
          column: 2,
          side,
          kind: 'current_value',
          title: retained ? `${teamAbbr} 핵심 로스터 유지` : `FA/타 팀 이적 (${est.currentTeamAbbr})`,
          subtitle: est.player
            ? `현재 OVR ${est.player.ovr} · 연봉 $${(est.player.salary / 1_000_000).toFixed(1)}M`
            : `${teamAbbr} 합류 후 리그 이동`,
          teamAbbr: est.currentTeamAbbr,
          wsValue: est.ws,
          badge: retained ? '핵심 잔류' : '이적 완료',
          tone: retained ? (isUser ? 'sky' : 'crimson') : 'gold',
        });
        edges.push({ fromId: hop2Id, toId: hop3Id, label: '로스터 추이', tone: edgeTone });

        const playoffReady = est.player && est.player.ovr >= 84;
        nodes.push({
          id: hop4Id,
          column: 3,
          side,
          kind: 'current_value',
          title: playoffReady
            ? `플레이오프 코어 (+${est.ws.toFixed(1)} WS)`
            : `로테이션 공헌 (+${est.ws.toFixed(1)} WS)`,
          subtitle: est.player
            ? `${est.currentTeamAbbr} · ${est.player.contract}`
            : `추정 누적 기여 +${est.ws.toFixed(1)} WS`,
          teamAbbr: est.currentTeamAbbr,
          wsValue: est.ws,
          badge: playoffReady ? 'PO 핵심 임팩트' : '누적 가치 확정',
          tone: isUser ? 'green' : 'gold',
        });
        edges.push({ fromId: hop3Id, toId: hop4Id, label: '누적 임팩트', tone: edgeTone });
      }
    });

    // 2) Draft picks acquired in HOP 1 -> trace Re-trade OR Real Drafted Rookie conversion up to HOP 4
    summary.receivedPicks.slice(0, 2).forEach((pkLabel, idx) => {
      const resolvedRookie = resolvePickToDraftedRookie({
        pickLabel: pkLabel,
        recipientTeamId: summary.teamId,
        teams,
        offseason,
        playerStats,
        careerStats,
      });

      const pkWs = resolvedRookie ? resolvedRookie.ws : estimatePickWinShares(pkLabel);
      if (isUser) userWsTotal += pkWs;
      else partnerWsTotal += pkWs;

      const hop2Id = `${side}-pk-${record.id}-${idx}`;
      nodes.push({
        id: hop2Id,
        column: 1,
        side,
        kind: 'pick_asset',
        title: pkLabel,
        subtitle: pkLabel.includes('1R') ? '1라운드 지명권 자산' : '2라운드 지명권 자산',
        teamAbbr,
        wsValue: pkWs,
        badge: '픽 계보',
        tone: 'gold',
      });
      edges.push({ fromId: rootId, toId: hop2Id, label: '드래프트 권리', tone: 'gold' });

      const hop3Id = `${hop2Id}-h3`;
      const hop4Id = `${hop2Id}-h4`;

      // Check if this pick was re-traded before draft conversion
      const parsedPk = parsePickDescriptor(pkLabel);
      const pickReTrade = laterTrades.find((lt) =>
        lt.summary.some(
          (ls) =>
            ls.teamId !== summary.teamId &&
            ls.receivedPicks.some(
              (rp) =>
                rp === pkLabel ||
                (parsedPk.year &&
                  parsedPk.round &&
                  rp.includes(String(parsedPk.year)) &&
                  rp.includes(`${parsedPk.round}R`) &&
                  rp.includes(teamAbbr))
            )
        )
      );

      if (resolvedRookie) {
        rookieConversionsCount += 1;
        nodes.push({
          id: hop3Id,
          column: 2,
          side,
          kind: 'drafted_rookie',
          title: `🎓 ${resolvedRookie.playerName} (${resolvedRookie.pos})`,
          subtitle: `${resolvedRookie.draftYear} 드래프트 #${resolvedRookie.pickNumber} 지명 · OVR ${resolvedRookie.ovr}`,
          teamAbbr: resolvedRookie.currentTeamAbbr,
          wsValue: resolvedRookie.ws,
          badge: '루키 실명 전환',
          tone: 'green',
        });
        edges.push({ fromId: hop2Id, toId: hop3Id, label: '드래프트 지명', tone: 'gold' });

        // Check if drafted rookie was subsequently re-traded in HOP 4!
        const rookieReTrade = laterTrades.find((lt) =>
          lt.summary.some(
            (ls) =>
              playerMatchesReceived(ls.receivedPlayers, resolvedRookie.playerName) &&
              ls.teamId !== summary.teamId
          )
        );
        if (rookieReTrade) {
          reTradeCount += 1;
          const rDst =
            rookieReTrade.summary.find((ls) =>
              playerMatchesReceived(ls.receivedPlayers, resolvedRookie.playerName)
            )?.teamId ?? resolvedRookie.currentTeamAbbr;
          nodes.push({
            id: hop4Id,
            column: 3,
            side,
            kind: 're_trade',
            title: `루키 재트레이드 → ${rDst}`,
            subtitle: `${rookieReTrade.date} · OVR ${resolvedRookie.ovr} (+${resolvedRookie.ws.toFixed(1)} WS)`,
            teamAbbr: rDst,
            wsValue: resolvedRookie.ws,
            badge: '4-HOP 루키 이동',
            tone: 'purple',
          });
          edges.push({ fromId: hop3Id, toId: hop4Id, label: '루키 재트레이드', tone: 'purple' });
        } else {
          nodes.push({
            id: hop4Id,
            column: 3,
            side,
            kind: 'current_value',
            title: `${resolvedRookie.currentTeamAbbr} 육성 중 (+${resolvedRookie.ws.toFixed(1)} WS)`,
            subtitle: `${resolvedRookie.age}세 · OVR ${resolvedRookie.ovr} · 연봉 $${(resolvedRookie.salary / 1_000_000).toFixed(1)}M`,
            teamAbbr: resolvedRookie.currentTeamAbbr,
            wsValue: resolvedRookie.ws,
            badge: '실측 루키 가치',
            tone: isUser ? 'green' : 'gold',
          });
          edges.push({ fromId: hop3Id, toId: hop4Id, label: '실측 성장 가치', tone: edgeTone });
        }
      } else if (pickReTrade) {
        reTradeCount += 1;
        const pDst =
          pickReTrade.summary.find((ls) => ls.teamId !== summary.teamId)?.teamId ?? 'NBA';
        nodes.push({
          id: hop3Id,
          column: 2,
          side,
          kind: 're_trade',
          title: `픽 재트레이드 → ${pDst}`,
          subtitle: `${pickReTrade.date} · ${pickReTrade.headline.slice(0, 30)}`,
          teamAbbr: pDst,
          wsValue: pkWs,
          badge: 'HOP 3 픽 이동',
          tone: 'purple',
        });
        edges.push({ fromId: hop2Id, toId: hop3Id, label: '픽 재양도', tone: 'purple' });

        nodes.push({
          id: hop4Id,
          column: 3,
          side,
          kind: 'current_value',
          title: `${pDst} 지명권 보유 (기대 +${pkWs.toFixed(1)} WS)`,
          subtitle: `${parsedPk.year ?? '미래'} 드래프트 실명 전환 대기`,
          teamAbbr: pDst,
          wsValue: pkWs,
          badge: '4-HOP 픽 추적',
          tone: 'gold',
        });
        edges.push({ fromId: hop3Id, toId: hop4Id, label: '전환 대기', tone: 'gold' });
      } else {
        nodes.push({
          id: hop3Id,
          column: 2,
          side,
          kind: 'pick_asset',
          title: `${parsedPk.year ?? '미래'} 드래프트 전환 대기`,
          subtitle: pkLabel.includes('보호')
            ? `보호 조건 발동 여부 추적 중 (${teamAbbr})`
            : `${teamAbbr} 자체 지명 예정`,
          teamAbbr,
          wsValue: pkWs,
          badge: '미전환 픽',
          tone: 'gold',
        });
        edges.push({ fromId: hop2Id, toId: hop3Id, label: '드래프트 대기', tone: 'gold' });

        nodes.push({
          id: hop4Id,
          column: 3,
          side,
          kind: 'current_value',
          title: pkLabel.includes('1R') ? '미래 1R 핵심 유망주 기대치' : '미래 로테이션/트레이드 칩',
          subtitle: `역대 픽 슬롯 기대 기여 +${pkWs.toFixed(1)} WS`,
          teamAbbr,
          wsValue: pkWs,
          badge: '픽 가치 투영',
          tone: isUser ? 'green' : 'gold',
        });
        edges.push({ fromId: hop3Id, toId: hop4Id, label: '기대 가치', tone: 'gold' });
      }
    });
  };

  attachSideAssets(userSummary, 'user', userAbbr);
  attachSideAssets(partnerSummary, 'partner', partnerAbbr);

  const wsNetDelta = Number((userWsTotal - partnerWsTotal).toFixed(1));
  const graded = scoreToRetroGrade(wsNetDelta);
  const maxCol = nodes.reduce((m, n) => Math.max(m, n.column), 0);

  return {
    id: record.id,
    date: record.date,
    season: record.season,
    headline: record.headline,
    isBenchmarkExample: Boolean(isBenchmarkExample),
    userTeamAbbr: userAbbr,
    partnerTeamAbbr: partnerAbbr,
    userWsTotal: Number(userWsTotal.toFixed(1)),
    partnerWsTotal: Number(partnerWsTotal.toFixed(1)),
    wsNetDelta,
    retroGrade: graded.grade,
    verdictLabel: `${userAbbr} 기준 ${graded.label} (${wsNetDelta >= 0 ? `+${wsNetDelta}` : wsNetDelta} WS)`,
    verdictNote: `${userAbbr} 획득 자산 총 +${userWsTotal.toFixed(1)} WS vs ${partnerAbbr} 획득 자산 +${partnerWsTotal.toFixed(1)} WS · 4-Hop 연쇄 추적(재트레이드 ${reTradeCount}건 · 루키 실명 전환 ${rookieConversionsCount}건)`,
    hopDepth: maxCol + 1,
    reTradeCount,
    rookieConversionsCount,
    nodes,
    edges,
  };
}

export function buildTradeTreeLineages(params: {
  leagueTrades: LeagueTradeRecord[];
  teams: Team[];
  playerStats: Record<string, PlayerSeasonStats>;
  careerStats: Record<string, PlayerCareerStats>;
  offseason?: OffseasonState | null;
  userTeamId: string;
  season: string;
}): TradeTreeAnalysis[] {
  const { leagueTrades, teams, playerStats, careerStats, offseason, userTeamId, season } = params;

  if (leagueTrades.length > 0) {
    return leagueTrades.slice(0, 20).map((rec) =>
      buildAnalysisFromRecord({
        record: rec,
        allTrades: leagueTrades,
        teams,
        playerStats,
        careerStats,
        offseason,
        focusTeamId: rec.teams.includes(userTeamId) ? userTeamId : rec.teams[0],
        isBenchmarkExample: false,
      })
    );
  }

  // Day-1 rich 4-Hop live-rostered benchmark lineage showcasing re-trade + rookie pick conversion
  const userTeam = teams.find((t) => t.id === userTeamId) ?? teams[0];
  const rivalTeam =
    teams.find((t) => t.id === 'BOS' && t.id !== userTeam.id) ??
    teams.find((t) => t.id !== userTeam.id) ??
    teams[0];
  const thirdTeam =
    teams.find((t) => t.id === 'MIA' && t.id !== userTeam.id && t.id !== rivalTeam.id) ??
    teams.find((t) => t.id !== userTeam.id && t.id !== rivalTeam.id) ??
    rivalTeam;

  const userStar = [...userTeam.players].sort((a, b) => b.ovr - a.ovr)[0];
  const userWing = [...userTeam.players].sort((a, b) => b.ovr - a.ovr)[2] ?? userStar;
  const rivalStar = [...rivalTeam.players].sort((a, b) => b.ovr - a.ovr)[1] ?? rivalTeam.players[0];
  const thirdPlayer = [...thirdTeam.players].sort((a, b) => b.ovr - a.ovr)[2] ?? thirdTeam.players[0];

  const benchmarkRecord: LeagueTradeRecord = {
    id: 'benchmark-tree-1',
    date: '2026-07-06',
    season,
    isMultiTeam: false,
    isAiGenerated: false,
    teams: [userTeam.id, rivalTeam.id],
    headline: `[4-Hop 예시] ${userTeam.abbr} ↔ ${rivalTeam.abbr} 블록버스터 연쇄 계보`,
    summary: [
      {
        teamId: userTeam.id,
        receivedPlayers: userStar ? [userStar.name] : [],
        receivedPicks: ['2028 1R (비보호)'],
      },
      {
        teamId: rivalTeam.id,
        receivedPlayers: [rivalStar?.name, userWing?.name].filter((x): x is string => Boolean(x)).slice(0, 2),
        receivedPicks: ['2027 2R'],
      },
    ],
  };

  const benchmarkFollowup: LeagueTradeRecord = {
    id: 'benchmark-tree-hop2',
    date: '2027-02-03',
    season,
    isMultiTeam: false,
    isAiGenerated: true,
    teams: [rivalTeam.id, thirdTeam.id],
    headline: `${rivalTeam.abbr} ↔ ${thirdTeam.abbr} 데드라인 연쇄 재트레이드`,
    summary: [
      {
        teamId: rivalTeam.id,
        receivedPlayers: thirdPlayer ? [thirdPlayer.name] : [],
        receivedPicks: ['2029 1R (Top-10 보호)'],
      },
      {
        teamId: thirdTeam.id,
        receivedPlayers: userWing ? [userWing.name] : [],
        receivedPicks: [],
      },
    ],
  };

  return [
    buildAnalysisFromRecord({
      record: benchmarkRecord,
      allTrades: [benchmarkRecord, benchmarkFollowup],
      teams,
      playerStats,
      careerStats,
      offseason,
      focusTeamId: userTeam.id,
      isBenchmarkExample: true,
    }),
  ];
}
