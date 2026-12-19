import type {
  LeagueTradeRecord,
  Player,
  PlayerCareerStats,
  PlayerSeasonStats,
  Team,
} from '../types/game';

export type TradeTreeNodeKind =
  | 'root_trade'
  | 'player_asset'
  | 'pick_asset'
  | 're_trade'
  | 'current_value';

export interface TradeTreeNode {
  id: string;
  column: 0 | 1 | 2; // 0 = root trade, 1 = acquired assets, 2 = downstream / current status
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
  tone: 'sky' | 'gold' | 'crimson';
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
  nodes: TradeTreeNode[];
  edges: TradeTreeEdge[];
}

function estimatePlayerWinShares(
  playerName: string,
  allTeams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  careerStats: Record<string, PlayerCareerStats>
): { ws: number; currentTeamAbbr: string; player: Player | null } {
  let foundPlayer: Player | null = null;
  let currentTeamAbbr = 'FA';

  for (const t of allTeams) {
    const match = t.players.find((p) => p.name === playerName);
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
      const ws = Math.max(0.5, Math.min(16, (ppg * 0.28 + (foundPlayer.ovr - 74) * 0.38)));
      return { ws: Number(ws.toFixed(1)), currentTeamAbbr, player: foundPlayer };
    }
    // Projected annual Win Shares from OVR + age curve
    const baseWs = Math.max(0.4, (foundPlayer.ovr - 71) * 0.48 + (foundPlayer.age <= 25 ? 1.1 : 0));
    return { ws: Number(baseWs.toFixed(1)), currentTeamAbbr, player: foundPlayer };
  }

  return { ws: 2.2, currentTeamAbbr: '리그 이동', player: null };
}

function estimatePickWinShares(pickLabel: string): number {
  if (pickLabel.includes('1R')) {
    if (pickLabel.includes('비보호') || pickLabel.includes('로터리')) return 5.8;
    if (pickLabel.includes('스왑')) return 2.9;
    return 4.4;
  }
  return 1.3;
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

function buildAnalysisFromRecord(params: {
  record: LeagueTradeRecord;
  allTrades: LeagueTradeRecord[];
  teams: Team[];
  playerStats: Record<string, PlayerSeasonStats>;
  careerStats: Record<string, PlayerCareerStats>;
  focusTeamId: string;
  isBenchmarkExample?: boolean;
}): TradeTreeAnalysis {
  const { record, allTrades, teams, playerStats, careerStats, focusTeamId, isBenchmarkExample } = params;
  const userSummary =
    record.summary.find((s) => s.teamId === focusTeamId) ?? record.summary[0];
  const partnerSummary =
    record.summary.find((s) => s.teamId !== userSummary?.teamId) ?? record.summary[1] ?? record.summary[0];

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
    badge: record.isMultiTeam ? '3팀 블록버스터' : '기점 트레이드',
    tone: 'gold',
  });

  let userWsTotal = 0;
  let partnerWsTotal = 0;

  const laterTrades = allTrades.filter((tr) => tr.id !== record.id && tr.date >= record.date);

  const attachSideAssets = (
    summary: LeagueTradeRecord['summary'][number] | undefined,
    side: 'user' | 'partner',
    teamAbbr: string
  ) => {
    if (!summary) return;
    const isUser = side === 'user';
    const edgeTone = isUser ? 'sky' : 'crimson';

    summary.receivedPlayers.slice(0, 3).forEach((pName, idx) => {
      const est = estimatePlayerWinShares(pName, teams, playerStats, careerStats);
      if (isUser) userWsTotal += est.ws;
      else partnerWsTotal += est.ws;

      const nodeId = `${side}-pl-${record.id}-${idx}`;
      nodes.push({
        id: nodeId,
        column: 1,
        side,
        kind: 'player_asset',
        title: pName,
        subtitle: est.player
          ? `${est.player.pos} · OVR ${est.player.ovr} · ${est.player.age}세`
          : `${teamAbbr} 영입 선수`,
        teamAbbr,
        wsValue: est.ws,
        badge: isUser ? `${teamAbbr} 획득` : `${teamAbbr} 획득`,
        tone: isUser ? 'sky' : 'crimson',
      });
      edges.push({
        fromId: rootId,
        toId: nodeId,
        label: `${teamAbbr} 영입`,
        tone: edgeTone,
      });

      // Trace downstream re-trade or current roster retention
      const retraded = laterTrades.find((lt) =>
        lt.summary.some((ls) => ls.receivedPlayers.includes(pName) && ls.teamId !== summary.teamId)
      );
      const childId = `${nodeId}-down`;
      if (retraded) {
        const destTeam = retraded.summary.find((ls) => ls.receivedPlayers.includes(pName))?.teamId ?? 'NBA';
        nodes.push({
          id: childId,
          column: 2,
          side,
          kind: 're_trade',
          title: `연쇄 재트레이드 → ${destTeam}`,
          subtitle: `${retraded.date} · ${retraded.headline.slice(0, 34)}`,
          teamAbbr: destTeam,
          wsValue: Number((est.ws * 0.8).toFixed(1)),
          badge: '연쇄 파생',
          tone: 'purple',
        });
        edges.push({
          fromId: nodeId,
          toId: childId,
          label: '재트레이드 분기',
          tone: 'gold',
        });
      } else {
        nodes.push({
          id: childId,
          column: 2,
          side,
          kind: 'current_value',
          title:
            est.currentTeamAbbr === teamAbbr
              ? `${teamAbbr} 현 로스터 핵심 유지`
              : `현재 소속: ${est.currentTeamAbbr}`,
          subtitle: est.player
            ? `기여 가치 +${est.ws.toFixed(1)} WS · 연봉 $${(est.player.salary / 1_000_000).toFixed(1)}M`
            : `추정 공헌도 +${est.ws.toFixed(1)} WS`,
          teamAbbr: est.currentTeamAbbr,
          wsValue: est.ws,
          badge: est.currentTeamAbbr === teamAbbr ? '현 보유 자산' : '타 팀 이동',
          tone: isUser ? 'green' : 'gold',
        });
        edges.push({
          fromId: nodeId,
          toId: childId,
          label: '현재 가치 평가',
          tone: edgeTone,
        });
      }
    });

    summary.receivedPicks.slice(0, 2).forEach((pkLabel, idx) => {
      const pkWs = estimatePickWinShares(pkLabel);
      if (isUser) userWsTotal += pkWs;
      else partnerWsTotal += pkWs;

      const nodeId = `${side}-pk-${record.id}-${idx}`;
      nodes.push({
        id: nodeId,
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
      edges.push({
        fromId: rootId,
        toId: nodeId,
        label: '드래프트 권리',
        tone: 'gold',
      });

      const childId = `${nodeId}-proj`;
      nodes.push({
        id: childId,
        column: 2,
        side,
        kind: 'current_value',
        title: pkLabel.includes('1R') ? '미래 1R 핵심 유망주 기대치' : '미래 로테이션/트레이드 칩',
        subtitle: `역대 픽 슬롯 기대 기여 +${pkWs.toFixed(1)} WS`,
        teamAbbr,
        wsValue: pkWs,
        badge: '픽 가치 투영',
        tone: isUser ? 'green' : 'gold',
      });
      edges.push({
        fromId: nodeId,
        toId: childId,
        label: '픽 슬롯 기대값',
        tone: 'gold',
      });
    });
  };

  attachSideAssets(userSummary, 'user', userAbbr);
  attachSideAssets(partnerSummary, 'partner', partnerAbbr);

  const wsNetDelta = Number((userWsTotal - partnerWsTotal).toFixed(1));
  const graded = scoreToRetroGrade(wsNetDelta);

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
    verdictNote: `${userAbbr} 획득 자산 총 +${userWsTotal.toFixed(1)} WS vs ${partnerAbbr} 획득 자산 +${partnerWsTotal.toFixed(1)} WS (선수 성적·연쇄 트레이드·픽 슬롯 기대치 종합)`,
    nodes,
    edges,
  };
}

export function buildTradeTreeLineages(params: {
  leagueTrades: LeagueTradeRecord[];
  teams: Team[];
  playerStats: Record<string, PlayerSeasonStats>;
  careerStats: Record<string, PlayerCareerStats>;
  userTeamId: string;
  season: string;
}): TradeTreeAnalysis[] {
  const { leagueTrades, teams, playerStats, careerStats, userTeamId, season } = params;

  if (leagueTrades.length > 0) {
    return leagueTrades.slice(0, 20).map((rec) =>
      buildAnalysisFromRecord({
        record: rec,
        allTrades: leagueTrades,
        teams,
        playerStats,
        careerStats,
        focusTeamId: rec.teams.includes(userTeamId) ? userTeamId : rec.teams[0],
        isBenchmarkExample: false,
      })
    );
  }

  // When no trades have executed yet in a brand-new save, build 2 live-rostered historical benchmark trees
  const userTeam = teams.find((t) => t.id === userTeamId) ?? teams[0];
  const rivalTeam = teams.find((t) => t.id === 'BOS' && t.id !== userTeam.id) ?? teams.find((t) => t.id !== userTeam.id) ?? teams[0];
  const userStar = [...userTeam.players].sort((a, b) => b.ovr - a.ovr)[0];
  const userWing = [...userTeam.players].sort((a, b) => b.ovr - a.ovr)[2] ?? userStar;
  const rivalStar = [...rivalTeam.players].sort((a, b) => b.ovr - a.ovr)[1] ?? rivalTeam.players[0];

  const benchmarkRecord: LeagueTradeRecord = {
    id: 'benchmark-tree-1',
    date: '2026-07-06',
    season,
    isMultiTeam: false,
    isAiGenerated: false,
    teams: [userTeam.id, rivalTeam.id],
    headline: `[예시 계보] ${userTeam.abbr} ↔ ${rivalTeam.abbr} 프리시즌 블록버스터 시뮬레이션`,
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

  return [
    buildAnalysisFromRecord({
      record: benchmarkRecord,
      allTrades: [benchmarkRecord],
      teams,
      playerStats,
      careerStats,
      focusTeamId: userTeam.id,
      isBenchmarkExample: true,
    }),
  ];
}
