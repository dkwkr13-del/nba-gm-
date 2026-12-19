import type {
  GameResult,
  InboxMessage,
  InsiderSocialPost,
  LeagueRecordEntry,
  LeagueTradeRecord,
  MarketShiftEvent,
  NewsArticle,
  NewsFeedState,
  Player,
  PlayerBoxLine,
  PlayerOfWeekEntry,
  PlayerSeasonStats,
  Team,
  TradeGradeEntry,
} from '../../types/game';
import { formatMillions } from '../../utils/format';
import type { AiEmergencyRosterEvent } from '../cba/cbaRulesEngine';

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00Z`).getTime();
  const b = new Date(`${toIso}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

const TEAM_BEAT_OUTLETS: Record<string, { outlet: string; writer: string; fanHandle: string }> = {
  LAL: { outlet: 'Lakers Daily', writer: 'Jovan Buha (전담 기자)', fanHandle: '@LakersNation_KR' },
  BOS: { outlet: 'Celtics Wire', writer: 'Jay King (전담 기자)', fanHandle: '@BleedGreen_BOS' },
  NYK: { outlet: 'MSG Insider', writer: 'Fred Katz (전담 기자)', fanHandle: '@KnicksTapeNYC' },
  GSW: { outlet: 'Bay Area Hoops', writer: 'Anthony Slater (전담 기자)', fanHandle: '@DubNation_30' },
  DEN: { outlet: 'Mile High Beat', writer: 'Bennett Durando (전담 기자)', fanHandle: '@NuggetsAltitude' },
  OKC: { outlet: 'Thunder Digest', writer: 'Andrew Schlecht (전담 기자)', fanHandle: '@LoudCityOKC' },
  DAL: { outlet: 'Dallas Hoops Beat', writer: 'Tim MacMahon (전담 기자)', fanHandle: '@MFFL_Dallas' },
  SAS: { outlet: 'Alamo City Beat', writer: 'Jeff McDonald (전담 기자)', fanHandle: '@SpursDynasty21' },
  PHI: { outlet: 'Philly 76 Beat', writer: 'Kyle Neubeck (전담 기자)', fanHandle: '@TrustThePhilly' },
  MIA: { outlet: 'South Beach Beat', writer: 'Anthony Chiang (전담 기자)', fanHandle: '@HeatCulture305' },
  MIL: { outlet: 'Cream City Beat', writer: 'Eric Nehm (전담 기자)', fanHandle: '@FearTheDeerMIL' },
  MIN: { outlet: 'Twin Cities Beat', writer: 'Jon Krawczynski (전담 기자)', fanHandle: '@WolvesBackMN' },
  PHX: { outlet: 'Valley Hoops Beat', writer: 'Gerald Bourguet (전담 기자)', fanHandle: '@ValleySunsPHX' },
  HOU: { outlet: 'Space City Beat', writer: 'Kelly Iko (전담 기자)', fanHandle: '@ClutchCityHOU' },
  CLE: { outlet: 'The Land Beat', writer: 'Chris Fedor (전담 기자)', fanHandle: '@LetEmKnowCLE' },
  BKN: { outlet: 'Brooklyn Beat', writer: 'Brian Lewis (전담 기자)', fanHandle: '@NetsWorldBKN' },
  CHI: { outlet: 'Windy City Beat', writer: 'K.C. Johnson (전담 기자)', fanHandle: '@SeeRedChicago' },
  DET: { outlet: 'Motor City Beat', writer: 'James Edwards III (전담 기자)', fanHandle: '@DetroitBadBoys' },
  ATL: { outlet: 'Peachtree Hoops', writer: 'Brad Rowland (전담 기자)', fanHandle: '@TrueToAtlanta' },
  IND: { outlet: 'Indy Fieldhouse', writer: 'Tony East (전담 기자)', fanHandle: '@BoomBabyIND' },
  ORL: { outlet: 'Magic Kingdom Beat', writer: 'Jason Beede (전담 기자)', fanHandle: '@MagicTogether' },
  SAC: { outlet: 'Beam Team Beat', writer: 'Sam Amick (전담 기자)', fanHandle: '@LightTheBeamSAC' },
  UTA: { outlet: 'Salt Lake Beat', writer: 'Tony Jones (전담 기자)', fanHandle: '@TakeNoteUTA' },
  LAC: { outlet: 'Intuit Dome Beat', writer: 'Law Murray (전담 기자)', fanHandle: '@ClipperNationLA' },
  MEM: { outlet: 'Grind City Beat', writer: 'Damichael Cole (전담 기자)', fanHandle: '@GrindCityMEM' },
  NOP: { outlet: 'NOLA Hoops Beat', writer: 'Will Guillory (전담 기자)', fanHandle: '@WBD_Pelicans' },
  POR: { outlet: 'Rip City Beat', writer: 'Sean Highkin (전담 기자)', fanHandle: '@RipCityPOR' },
  TOR: { outlet: 'North Side Beat', writer: 'Blake Murphy (전담 기자)', fanHandle: '@WeTheNorthTOR' },
  WAS: { outlet: 'Capital Hoops', writer: 'Josh Robbins (전담 기자)', fanHandle: '@DCFamilyWAS' },
  CHA: { outlet: 'Queen City Beat', writer: 'Rod Boone (전담 기자)', fanHandle: '@BuzzCityCHA' },
  SEA: { outlet: 'Emerald City Beat', writer: 'Kevin Pelton (전담 기자)', fanHandle: '@SonicsAreBack' },
  LVA: { outlet: 'Vegas Strip Hoops', writer: 'Arash Markazi (전담 기자)', fanHandle: '@VegasHoopsLV' },
};

function getBeatMeta(teamAbbr: string, teamName?: string) {
  return (
    TEAM_BEAT_OUTLETS[teamAbbr] ?? {
      outlet: `${teamAbbr} Insider Beat`,
      writer: `${teamName ?? teamAbbr} 전담 기자`,
      fanHandle: `@${teamAbbr}Nation_KR`,
    }
  );
}

export interface NewsGenerationBundle {
  articles: NewsArticle[];
  socialPosts: InsiderSocialPost[];
  inboxMessages: InboxMessage[];
  potwEntries?: PlayerOfWeekEntry[];
  weeklyColumnDate?: string;
}

/**
 * Merges newly generated articles, social posts, and POTW entries into an existing NewsFeedState
 * while deduplicating by ID and keeping bounded size (max 120 items each).
 */
export function mergeNewsUpdates(
  base: NewsFeedState,
  bundle: NewsGenerationBundle
): NewsFeedState {
  const seenArt = new Set(base.articles.map((a) => a.id));
  const newArts = bundle.articles.filter((a) => !seenArt.has(a.id));

  const seenSoc = new Set(base.socialPosts.map((s) => s.id));
  const newSocs = bundle.socialPosts.filter((s) => !seenSoc.has(s.id));

  const seenPotw = new Set(base.potwHistory.map((p) => `${p.weekDate}-${p.conference}`));
  const newPotws = (bundle.potwEntries ?? []).filter(
    (p) => !seenPotw.has(`${p.weekDate}-${p.conference}`)
  );

  return {
    articles: [...newArts, ...base.articles].slice(0, 120),
    socialPosts: [...newSocs, ...base.socialPosts].slice(0, 120),
    potwHistory: [...newPotws, ...base.potwHistory].slice(0, 48),
    lastWeeklyColumnDate: bundle.weeklyColumnDate ?? base.lastWeeklyColumnDate,
    lastReadNewsDate: base.lastReadNewsDate,
  };
}

/**
 * Seeds Opening-Week NBA Newsroom articles, Shams/Stein X insider posts, and broadcast panel previews
 * so the Newsroom feels alive from Day 1 of Training Camp.
 */
export function createInitialNewsFeed(
  teams: Team[],
  userTeamId: string | null,
  season: string,
  currentDate: string
): NewsFeedState {
  const sorted = [...teams].sort((a, b) => b.teamOvr - a.teamOvr);
  const top3 = sorted.slice(0, 3);
  const userTeam = teams.find((t) => t.id === userTeamId) ?? sorted[0];
  const userAce = userTeam
    ? [...userTeam.players].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)[0]
    : null;
  const beat = getBeatMeta(userTeam?.abbr ?? 'NBA', userTeam?.name);

  const previewHeadline: NewsArticle = {
    id: `art-season-preview-${season}`,
    date: currentDate,
    season,
    category: 'column',
    importance: 'headline',
    outlet: 'ESPN · The Athletic 합동 특집',
    author: 'Zach Lowe & Brian Windhorst',
    headline: `[${season} 개막 특집] 우승 1순위는 ${top3[0]?.abbr ?? 'OKC'}? ${userTeam?.abbr ?? 'LAL'} 신임 단장의 첫 시즌 시험대`,
    subheadline: `개막 전 파워랭킹 TOP 3: ${top3.map((t, i) => `${i + 1}. ${t.abbr}(OVR ${t.teamOvr})`).join(' · ')} — 2nd Apron 시대의 우승 방정식`,
    body:
      `${season} NBA 정규시즌 개막을 앞두고 30개 구단(확장 리그 포함) 프런트가 본격적인 전력 점검에 돌입했습니다.\n\n` +
      `전문가 패널들은 ${top3.map((t) => `${t.name}(OVR ${t.teamOvr})`).join(', ')}를 우승 유력 후보로 지목했으며, ` +
      `특히 ${userTeam?.name ?? '우리 구단'}은 ${userAce ? `에이스 ${userAce.name}(OVR ${userAce.ovr})을 중심으로 ` : ''}신임 단장의 과감한 로스터 운용과 트레이드 데드라인 승부수가 시즌 향방을 가를 전망입니다.\n\n` +
      `강화된 2차 에이프런(2nd Apron) 규정 속에서 샐러리캡 유연성 확보와 유망주 육성 시너지가 어느 때보다 중요해진 시즌입니다.`,
    teamIds: [userTeam?.id ?? '', ...top3.map((t) => t.id)].filter(Boolean),
    playerIds: userAce ? [userAce.id] : [],
    tags: ['개막 특집', '파워랭킹', '우승 전망'],
    panelComments: [
      {
        panelistName: '찰스 바클리 (TNT)',
        showName: 'Inside the Hardwood',
        stance: 'hot_take',
        quote: `내가 장담하는데, 올해 ${top3[0]?.abbr ?? 'OKC'}가 동서부 통틀어 가장 무서운 팀이야. 다만 ${userTeam?.abbr ?? 'LAL'}가 데드라인에 빅딜 하나 터뜨리면 판도가 완전히 뒤집힐 걸?`,
      },
      {
        panelistName: '잭 로우 (분석가)',
        showName: 'The Lowe Post',
        stance: 'analytical',
        quote: `${userTeam?.abbr ?? 'LAL'}의 페이롤 구조를 보면 2nd Apron 경계선 관리가 핵심입니다. ${userAce ? `${userAce.name} 주변의 3&D 스페이싱과 벤치 뎁스` : '로테이션 뎁스'}가 플레이오프 실링을 결정합니다.`,
      },
    ],
    fanReactions: [
      {
        id: `fan-init-1-${season}`,
        handle: beat.fanHandle,
        teamAbbr: userTeam?.abbr,
        sentiment: 'hype',
        text: `새 단장님 취임 첫 시즌 무조건 우승 갑시다! ${userAce ? `${userAce.name} MVP 시즌 가즈아 🔥` : '올 시즌 기대됩니다!'}`,
        likes: 1840,
      },
      {
        id: `fan-init-2-${season}`,
        handle: getBeatMeta(top3[0]?.abbr ?? 'OKC').fanHandle,
        teamAbbr: top3[0]?.abbr,
        sentiment: 'hype',
        text: `파워랭킹 1위 인정이지 ㅋㅋ 올해 우승 트로피는 우리 거다`,
        likes: 1120,
      },
      {
        id: `fan-init-3-${season}`,
        handle: '@NBATradeMachine',
        sentiment: 'meme',
        text: `12월 15일 FA 트레이드 제한 풀리자마자 파이어세일 터질 팀 벌써부터 줄 서는 중 👀`,
        likes: 760,
      },
    ],
    read: false,
  };

  const userBeatArticle: NewsArticle | null = userTeam
    ? {
        id: `art-beat-camp-${season}-${userTeam.id}`,
        date: currentDate,
        season,
        category: 'team_beat',
        importance: 'major',
        outlet: beat.outlet,
        author: beat.writer,
        headline: `[${userTeam.abbr} 전담 리포트] 트레이닝 캠프 개막 — ${userAce ? `${userAce.name} 체제` : '새 로스터'}의 3대 관전 포인트`,
        subheadline: `팀 OVR ${userTeam.teamOvr} · 현재 페이롤 ${formatMillions(userTeam.payroll)} · 구단 노선 [${userTeam.gm.direction}]`,
        body:
          `${userTeam.name} 트레이닝 캠프 현장은 신임 단장 체제 첫날부터 높은 긴장감과 기대감이 교차하고 있습니다.\n\n` +
          `1) 주전 5인 로테이션 및 백투백(B2B) 부하 관리 전략\n` +
          `2) 트레이드 데드라인(2월 첫째 목요일) 이전 약점 포지션 보강 여부\n` +
          `3) 25세 이하 핵심 유망주들의 G-리그·집중 훈련 성장 곡선\n\n` +
          `구단 내부 관계자는 "초반 20경기 흐름에 따라 공격적 바이어로 전환할지, 자산 축적으로 선회할지 결정될 것"이라고 전했습니다.`,
        teamIds: [userTeam.id],
        playerIds: userAce ? [userAce.id] : [],
        tags: ['구단 전담 기사', userTeam.abbr, '트레이닝 캠프'],
        panelComments: [
          {
            panelistName: '스티븐 A. 스미스 (ESPN)',
            showName: 'First Take',
            stance: 'hot_take',
            quote: `${userTeam.name} 팬들은 변명을 듣고 싶어 하지 않아! 지금 당장 플레이오프 경쟁력을 증명해야 한다고!`,
          },
        ],
        fanReactions: [
          {
            id: `fan-beat-1-${season}`,
            handle: beat.fanHandle,
            teamAbbr: userTeam.abbr,
            sentiment: 'hype',
            text: `트레이닝 캠프 분위기 좋아 보이네요. 부상 없이 개막전 맞이합시다!`,
            likes: 640,
          },
          {
            id: `fan-beat-2-${season}`,
            handle: '@CapExpert_NBA',
            sentiment: 'meme',
            text: `페이롤 ${formatMillions(userTeam.payroll)}이면 프런트 계산기 엄청 바쁘겠는데 ㅋㅋ`,
            likes: 412,
          },
        ],
        read: false,
      }
    : null;

  const socialPosts: InsiderSocialPost[] = [
    {
      id: `soc-shams-open-${season}`,
      date: currentDate,
      authorName: 'Shams Charania',
      handle: '@ShamsCharania',
      verified: true,
      tag: 'BREAKING',
      text: `소식통에 따르면 ${season} NBA 트레이닝 캠프가 전 구단에서 공식 개막했습니다. ${userTeam ? `${userTeam.name} 신임 단장은 개막 전부터 복수 구단과 로스터 보강 대화를 열어둔 상태입니다.` : '리그 전역에서 트레이드 탐색전이 시작되었습니다.'}`,
      teamIds: userTeam ? [userTeam.id] : [],
      playerIds: userAce ? [userAce.id] : [],
      likes: 18420,
      reposts: 4210,
      replies: [
        {
          id: `rep-shams-1-${season}`,
          handle: beat.fanHandle,
          teamAbbr: userTeam?.abbr,
          sentiment: 'hype',
          text: `샴즈 폭탄 시즌 시작됐다!! 단장님 일해주세요 🔥`,
          likes: 930,
        },
      ],
    },
    {
      id: `soc-stein-open-${season}`,
      date: currentDate,
      authorName: 'Marc Stein',
      handle: '@TheSteinLine',
      verified: true,
      tag: 'BUZZ',
      text: `리그 프런트 관계자들 사이에서 ${top3[0]?.abbr ?? 'OKC'}와 ${top3[1]?.abbr ?? 'BOS'}가 올해 가장 완성도 높은 로스터로 꼽히고 있습니다. 반면 리빌딩 구단들은 벌써 2027 드래프트 로터리 경쟁에 시동을 걸었습니다.`,
      teamIds: top3.map((t) => t.id),
      playerIds: [],
      likes: 6540,
      reposts: 1290,
      replies: [
        {
          id: `rep-stein-1-${season}`,
          handle: '@DraftScout_2027',
          sentiment: 'shocked',
          text: `2027 드래프트 클래스 퀄리티 미쳤던데 올해 탱킹 경쟁 치열할 듯`,
          likes: 510,
        },
      ],
    },
    {
      id: `soc-haynes-open-${season}`,
      date: currentDate,
      authorName: 'Chris Haynes',
      handle: '@ChrisBHaynes',
      verified: true,
      tag: 'STATS',
      text: `프리시즌을 앞두고 복수의 슈퍼스타들이 "올 시즌 개인 기록보다 우승과 65경기 출장 어워드 자격 유지에 집중하겠다"고 밝혔습니다.`,
      teamIds: [],
      playerIds: [],
      likes: 4820,
      reposts: 890,
      replies: [],
    },
  ];

  return {
    articles: userBeatArticle ? [previewHeadline, userBeatArticle] : [previewHeadline],
    socialPosts,
    potwHistory: [],
    lastWeeklyColumnDate: null,
    lastReadNewsDate: null,
  };
}

/**
 * Generates Big-Game Recap, 40+ Point Explosion, Triple-Double, and All-Time Record Breaking news.
 */
export function generateGameNews(params: {
  result: GameResult;
  teams: Team[];
  season: string;
  userTeamId: string | null;
  brokenRecords?: LeagueRecordEntry[];
}): NewsGenerationBundle {
  const { result, teams, season, userTeamId, brokenRecords = [] } = params;
  const articles: NewsArticle[] = [];
  const socialPosts: InsiderSocialPost[] = [];
  const inboxMessages: InboxMessage[] = [];

  if (result.isPreseason) {
    return { articles, socialPosts, inboxMessages };
  }

  const home = teams.find((t) => t.id === result.homeTeamId);
  const away = teams.find((t) => t.id === result.awayTeamId);
  if (!home || !away) return { articles, socialPosts, inboxMessages };

  const homeWon = result.homeScore > result.awayScore;
  const winner = homeWon ? home : away;
  const loser = homeWon ? away : home;
  const margin = Math.abs(result.homeScore - result.awayScore);

  const allBox: { line: PlayerBoxLine; team: Team; opp: Team }[] = [
    ...result.homeBox.map((line) => ({ line, team: home, opp: away })),
    ...result.awayBox.map((line) => ({ line, team: away, opp: home })),
  ];

  const topScorer = [...allBox].sort((a, b) => b.line.pts - a.line.pts)[0];
  const tripleDouble = allBox.find(
    (x) => x.line.pts >= 10 && x.line.reb >= 10 && x.line.ast >= 10
  );

  const isMarqueeEvent =
    result.isPlayoff ||
    result.eventType === 'christmas' ||
    result.eventType === 'opening_night' ||
    result.eventType === 'nba_cup_final' ||
    result.eventType === 'nba_cup_sf';
  const involvesUser = home.id === userTeamId || away.id === userTeamId;
  const isExplosion = Boolean(topScorer && topScorer.line.pts >= 42);
  const isClutchThriller = (result.overtime || margin <= 2) && (involvesUser || isMarqueeEvent || (home.teamOvr >= 82 && away.teamOvr >= 82));

  // 1) All-Time Record Breaking Headline!
  if (brokenRecords.length > 0) {
    const rec = brokenRecords[0];
    const artId = `art-record-${rec.key}-${result.gameId}`;
    const beat = getBeatMeta(rec.teamAbbr);
    const headline = `🏆 [역대 NBA 신기록!] ${rec.holderName}(${rec.teamAbbr}), ${rec.title} ${rec.value}${rec.unitLabel} 경신!`;

    articles.push({
      id: artId,
      date: result.date,
      season,
      category: 'breaking',
      importance: 'headline',
      outlet: 'NBA.com 공식 특보 · ESPN',
      author: 'Shams Charania',
      headline,
      subheadline: `${away.abbr} ${result.awayScore} - ${result.homeScore} ${home.abbr} · 농구 역사에 영원히 남을 밤`,
      body:
        `역사가 새로 쓰였습니다! ${rec.holderName}(${rec.teamAbbr})이 ${result.date} 펼쳐진 ${away.abbr} vs ${home.abbr} 맞대결에서 ` +
        `[${rec.title}] 부문 **${rec.value}${rec.unitLabel}**을(를) 기록하며 기존 NBA 역대 최고 기록을 갈아치웠습니다.\n\n` +
        `경기 종료 버저와 함께 홈 팬들은 기립박수를 보냈고, 이 기록은 [어워드 & 명예의 전당 → 역대 신기록실]에 영구 등재되었습니다.`,
      teamIds: [home.id, away.id],
      playerIds: topScorer ? [topScorer.line.playerId] : [],
      tags: ['역대 신기록', rec.teamAbbr, 'BREAKING'],
      panelComments: [
        {
          panelistName: '샤킬 오닐 (TNT)',
          showName: 'Inside the Hardwood',
          stance: 'praise',
          quote: `말도 안 되는 퍼포먼스야! ${rec.holderName}은 오늘 밤 코트를 완전히 지배했어. 역대 레전드 반열에 이름을 새긴 거지!`,
        },
        {
          panelistName: '스티븐 A. 스미스 (ESPN)',
          showName: 'First Take',
          stance: 'hot_take',
          quote: `오늘 ${rec.holderName}을 막으려 했던 상대 수비 코치는 지금 당장 영상실에 들어가서 반성해야 해! 역사적인 밤이야!`,
        },
      ],
      fanReactions: [
        {
          id: `fan-rec-1-${result.gameId}`,
          handle: beat.fanHandle,
          teamAbbr: rec.teamAbbr,
          sentiment: 'shocked',
          text: `이걸 실시간으로 목격하다니... ${rec.holderName} 동상 당장 세워라 🐐🔥`,
          likes: 12400,
        },
        {
          id: `fan-rec-2-${result.gameId}`,
          handle: '@NBAHistoryBuff',
          sentiment: 'hype',
          text: `${rec.value}${rec.unitLabel} 실화냐... 오늘 경기 영원히 회자될 듯`,
          likes: 6200,
        },
      ],
      relatedGameId: result.gameId,
      read: false,
    });

    socialPosts.push({
      id: `soc-record-${rec.key}-${result.gameId}`,
      date: result.date,
      authorName: 'Shams Charania',
      handle: '@ShamsCharania',
      verified: true,
      tag: 'BREAKING',
      text: `HISTORY: ${rec.holderName}(${rec.teamAbbr})이 오늘 경기에서 ${rec.title} ${rec.value}${rec.unitLabel}을(를) 달성하며 NBA 역대 신기록을 경신했습니다! 🏆`,
      teamIds: [home.id, away.id],
      playerIds: topScorer ? [topScorer.line.playerId] : [],
      likes: 68500,
      reposts: 21400,
      replies: [
        {
          id: `rep-rec-${result.gameId}`,
          handle: beat.fanHandle,
          teamAbbr: rec.teamAbbr,
          sentiment: 'shocked',
          text: `역대 최고 기록 경신!! 미쳤다 진짜 🐐`,
          likes: 4300,
        },
      ],
    });

    inboxMessages.push({
      id: `msg-news-rec-${rec.key}-${result.gameId}`,
      date: result.date,
      category: 'media',
      senderName: 'NBA 뉴스룸 특보 (ESPN)',
      senderRole: 'All-Time Record Alert',
      subject: headline,
      body: `${rec.holderName}(${rec.teamAbbr})이 ${away.abbr} vs ${home.abbr} 경기에서 ${rec.title} ${rec.value}${rec.unitLabel}으로 NBA 역대 신기록을 경신했습니다.\n\n[NBA 뉴스룸]에서 방송 패널 토론과 팬 반응을 확인하세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'news',
      quickLinkLabel: 'NBA 뉴스룸 기사 보기',
    });

    return { articles, socialPosts, inboxMessages };
  }

  // 2) 42+ Point Explosion / Triple-Double / Marquee / Clutch Thriller Recap
  if (isExplosion || isMarqueeEvent || isClutchThriller || (tripleDouble && involvesUser)) {
    const star = isExplosion ? topScorer! : tripleDouble ?? topScorer;
    if (!star) return { articles, socialPosts, inboxMessages };

    const winBeat = getBeatMeta(winner.abbr, winner.name);
    const loseBeat = getBeatMeta(loser.abbr, loser.name);
    const seed = hashSeed(`${result.gameId}-${star.line.playerId}`);
    const eventPrefix = result.isPlayoff
      ? `[플레이오프 ${result.roundLabel ?? ''}] `
      : result.eventType === 'christmas'
        ? '[크리스마스 빅매치] '
        : result.eventType === 'nba_cup_final'
          ? '[NBA 컵 결승] '
          : result.eventType === 'opening_night'
            ? '[개막전 특보] '
            : isExplosion
              ? `[${star.line.pts}득점 폭발] `
              : tripleDouble
                ? '[트리플더블 지배] '
                : result.overtime
                  ? '[연장 혈투] '
                  : '[클러치 접전] ';

    const headline = `${eventPrefix}${star.line.name}(${star.team.abbr}) ${star.line.pts}점·${star.line.reb}리바·${star.line.ast}어시 — ${winner.abbr}, ${loser.abbr}에 ${winner.id === home.id ? result.homeScore : result.awayScore}-${winner.id === home.id ? result.awayScore : result.homeScore} 승리`;

    const art: NewsArticle = {
      id: `art-game-${result.gameId}`,
      date: result.date,
      season,
      category: 'game_recap',
      importance: isMarqueeEvent || isExplosion ? 'headline' : 'standard',
      outlet: isMarqueeEvent ? 'TNT Sports · ESPN' : winBeat.outlet,
      author: isMarqueeEvent ? 'Kevin Harlan & Reggie Miller' : winBeat.writer,
      headline,
      subheadline: `${away.abbr} ${result.awayScore} : ${result.homeScore} ${home.abbr}${result.overtime ? ' (연장 OT)' : ''} · ${star.line.name} 야투 ${star.line.fgm}/${star.line.fga} (3점 ${star.line.tpm}/${star.line.tpa})`,
      body:
        `${winner.name}(${winner.wins}승 ${winner.losses}패)이 ${loser.name}(${loser.wins}승 ${loser.losses}패)을 상대로 ${result.overtime ? '연장전까지 가는 대혈투 끝에 ' : ''}귀중한 승리를 따냈습니다.\n\n` +
        `이날 경기의 주인공은 단연 ${star.line.name}(${star.team.abbr})이었습니다. ${star.line.min}분을 소화하며 ${star.line.pts}득점 ${star.line.reb}리바운드 ${star.line.ast}어시스트 ${star.line.stl}스틸 ${star.line.blk}블록을 몰아치며 코트를 지배했습니다.\n\n` +
        `${loser.abbr}는 끝까지 추격전을 펼쳤으나 승부처 수비 집중력에서 아쉬움을 남기며 패배를 떠안았습니다.`,
      teamIds: [home.id, away.id],
      playerIds: [star.line.playerId],
      tags: [
        winner.abbr,
        loser.abbr,
        ...(isExplosion ? [`${star.line.pts}PTS`] : []),
        ...(tripleDouble ? ['트리플더블'] : []),
        ...(result.isPlayoff ? ['플레이오프'] : []),
      ],
      panelComments: [
        {
          panelistName: '찰스 바클리 (TNT)',
          showName: 'Inside the Hardwood',
          stance: 'praise',
          quote: `${star.line.name} 오늘 슛 감각 봤어? 저런 경기력을 보여주면 리그 어떤 수비수로도 막을 방법이 없어!`,
        },
        {
          panelistName: '켄드릭 퍼킨스 (ESPN)',
          showName: 'NBA Today',
          stance: 'hot_take',
          quote: `${loser.abbr}는 오늘 패배를 가볍게 넘기면 안 돼. ${winner.abbr} 상대로 클러치 실행력에서 완전히 밀렸다고!`,
        },
      ],
      fanReactions: [
        {
          id: `fan-g1-${result.gameId}`,
          handle: winBeat.fanHandle,
          teamAbbr: winner.abbr,
          sentiment: 'hype',
          text: `${star.line.name} 오늘 진짜 미쳤다!! ${star.line.pts}/${star.line.reb}/${star.line.ast} 실화냐 🔥🔥`,
          likes: 900 + (seed % 2800),
        },
        {
          id: `fan-g2-${result.gameId}`,
          handle: loseBeat.fanHandle,
          teamAbbr: loser.abbr,
          sentiment: 'angry',
          text: `4쿼터 승부처 수비 로테이션 도대체 뭐 한 거야... 이길 수 있던 경기를 놓쳤네 ㅠㅠ`,
          likes: 340 + (seed % 900),
        },
        {
          id: `fan-g3-${result.gameId}`,
          handle: '@HoopsHighlightKR',
          sentiment: 'meme',
          text: `오늘 ${away.abbr} vs ${home.abbr} 하이라이트 3번 돌려보는 중 ㅋㅋ 이게 NBA지`,
          likes: 510 + (seed % 1100),
        },
      ],
      relatedGameId: result.gameId,
      read: false,
    };

    articles.push(art);

    socialPosts.push({
      id: `soc-game-${result.gameId}`,
      date: result.date,
      authorName: isMarqueeEvent ? 'Shams Charania' : 'StatMuse NBA',
      handle: isMarqueeEvent ? '@ShamsCharania' : '@statmuse',
      verified: true,
      tag: 'STATS',
      text: `${star.line.name} vs ${star.opp.abbr}: ${star.line.pts} PTS · ${star.line.reb} REB · ${star.line.ast} AST (${star.line.fgm}/${star.line.fga} FG, 3P ${star.line.tpm}/${star.line.tpa}). ${winner.abbr} ${result.overtime ? 'OT ' : ''}승리!`,
      teamIds: [home.id, away.id],
      playerIds: [star.line.playerId],
      likes: 8200 + (seed % 19000),
      reposts: 1600 + (seed % 4500),
      replies: [
        {
          id: `rep-g-${result.gameId}`,
          handle: winBeat.fanHandle,
          teamAbbr: winner.abbr,
          sentiment: 'hype',
          text: `올NBA 퍼스트팀 확정 퍼포먼스 👏`,
          likes: 420 + (seed % 800),
        },
      ],
    });
  }

  return { articles, socialPosts, inboxMessages };
}

/**
 * Generates Breaking Injury News + Shams X Post + Inbox Alert whenever any League Star (OVR 84+)
 * suffers a significant injury (7+ games out or season-ending).
 */
export function generateStarInjuryNews(params: {
  team: Team;
  player: Player;
  date: string;
  season: string;
  isUserTeam: boolean;
}): NewsGenerationBundle {
  const { team, player, date, season, isUserTeam } = params;
  const inj = player.injury;
  if (!inj || (inj.gamesOut < 7 && inj.severity !== 'season')) {
    return { articles: [], socialPosts: [], inboxMessages: [] };
  }

  const isSeasonEnding = inj.severity === 'season' || inj.gamesOut >= 45;
  const beat = getBeatMeta(team.abbr, team.name);
  const seed = hashSeed(`${date}-${player.id}-${inj.gamesOut}`);
  const severityTag = isSeasonEnding ? '시즌 아웃 비상' : `${inj.gamesOut}경기 결장`;

  const headline = isSeasonEnding
    ? `🚨 [충격 부상 속보] ${team.abbr} 에이스 ${player.name}(OVR ${player.ovr}), ${inj.injury}로 시즌 아웃 판정!`
    : `🏥 [스타 부상 속보] ${team.abbr} ${player.name}(OVR ${player.ovr}), ${inj.injury} — 약 ${inj.gamesOut}경기 결장 전망`;

  const art: NewsArticle = {
    id: `art-inj-${date}-${player.id}`,
    date,
    season,
    category: 'injury',
    importance: isSeasonEnding || player.ovr >= 88 ? 'headline' : 'major',
    outlet: 'ESPN · Shams Charania',
    author: 'Shams Charania',
    headline,
    subheadline: `${team.name}(${team.wins}승 ${team.losses}패) 전력 치명타 · 대체 로테이션 및 트레이드 시장 파장 주목`,
    body:
      `소식통에 따르면 ${team.name}의 핵심 스타 ${player.name}(${player.pos} · OVR ${player.ovr})이 정밀 검진 결과 [${inj.injury}] 진단을 받아 ${severityTag}이 불가피해졌습니다.\n\n` +
      `현재 ${team.wins}승 ${team.losses}패를 기록 중인 ${team.abbr}에게 ${player.name}의 이탈은 컨퍼런스 순위 경쟁에 막대한 변수로 작용할 전망입니다. ` +
      `리그 관계자들은 "${team.abbr} 프런트가 내부 백업 자원으로 버틸지, 아니면 트레이드 시장에서 긴급 보강 혹은 셀러 전환(리툴링)을 택할지 주목하고 있다"고 전했습니다.`,
    teamIds: [team.id],
    playerIds: [player.id],
    tags: ['스타 부상', team.abbr, isSeasonEnding ? '시즌 아웃' : `${inj.gamesOut}G 결장`],
    panelComments: [
      {
        panelistName: '브라이언 윈드호스트 (ESPN)',
        showName: 'The Hoop Collective',
        stance: 'analytical',
        quote: `${player.name}의 결장은 단순히 ${team.abbr} 한 팀의 문제가 아닙니다. ${team.conference === 'East' ? '동부' : '서부'} 플레이오프 시드 경쟁과 트레이드 데드라인 구도 전체를 흔드는 대형 악재입니다.`,
      },
      {
        panelistName: '찰스 바클리 (TNT)',
        showName: 'Inside the Hardwood',
        stance: 'critical',
        quote: `정말 안타까운 소식이야. 결국 NBA는 건강 싸움이지. ${team.abbr} 벤치 선수들이 지금 스텝업하지 못하면 순위가 급락할 거야.`,
      },
    ],
    fanReactions: [
      {
        id: `fan-inj-1-${date}-${player.id}`,
        handle: beat.fanHandle,
        teamAbbr: team.abbr,
        sentiment: 'shocked',
        text: `제발 아니라고 해줘... ${player.name} 빠지면 우리 시즌 어떻게 버티냐 ㅠㅠ 쾌유를 빕니다 🙏`,
        likes: 3100 + (seed % 4200),
      },
      {
        id: `fan-inj-2-${date}-${player.id}`,
        handle: '@NBAMedicalWatch',
        sentiment: 'meme',
        text: `부상 악령 좀 제발 꺼져라... 올 시즌 스타들 다들 건강하게 뛰는 거 보고 싶다고`,
        likes: 1450 + (seed % 1800),
      },
    ],
    read: false,
  };

  const social: InsiderSocialPost = {
    id: `soc-inj-${date}-${player.id}`,
    date,
    authorName: 'Shams Charania',
    handle: '@ShamsCharania',
    verified: true,
    tag: 'INJURY',
    text: `BREAKING: ${team.name} 스타 ${player.name}(OVR ${player.ovr})이 ${inj.injury} 진단으로 ${severityTag} 예정이라고 소식통이 전했습니다. ${team.abbr} 로테이션에 큰 타격이 불가피합니다.`,
    teamIds: [team.id],
    playerIds: [player.id],
    likes: 24500 + (seed % 32000),
    reposts: 8900 + (seed % 14000),
    replies: [
      {
        id: `rep-inj-${date}-${player.id}`,
        handle: beat.fanHandle,
        teamAbbr: team.abbr,
        sentiment: 'shocked',
        text: `아 진짜 눈물 난다... 빠르게 회복해서 돌아오길 🙏`,
        likes: 1200 + (seed % 1500),
      },
    ],
  };

  // Send League Star Injury Alert to User Inbox too (user-requested: 각 팀 스타 부상 내용 소식함 발송)
  const inboxMessages: InboxMessage[] = [];
  if (!isUserTeam) {
    inboxMessages.push({
      id: `msg-star-inj-${date}-${player.id}`,
      date,
      category: 'media',
      senderName: 'Shams Charania · 리그 부상 특보',
      senderRole: 'League Injury Wire',
      subject: headline,
      body:
        `${team.name}(${team.abbr} · ${team.wins}승 ${team.losses}패)의 핵심 스타 ${player.name}(${player.pos} · OVR ${player.ovr})이 [${inj.injury}] 부상으로 ${severityTag} 판정을 받았습니다.\n\n` +
        `• 리그 판도 영향: ${team.conference === 'East' ? '동부' : '서부'} 컨퍼런스 순위 경쟁 및 트레이드 시장(${team.abbr} 부상 리툴링/셀러 전환 가능성)에 큰 변수가 발생했습니다.\n\n` +
        `[NBA 뉴스룸]에서 방송 패널 분석과 팬 반응을 확인하세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'news',
      quickLinkLabel: 'NBA 뉴스룸에서 보기',
    });
  }

  return { articles: [art], socialPosts: [social], inboxMessages };
}

function scoreToTradeGrade(diff: number): TradeGradeEntry['grade'] {
  if (diff >= 18) return 'A+';
  if (diff >= 11) return 'A';
  if (diff >= 5) return 'A-';
  if (diff >= 1) return 'B+';
  if (diff >= -4) return 'B';
  if (diff >= -9) return 'B-';
  if (diff >= -15) return 'C+';
  if (diff >= -22) return 'C';
  if (diff >= -30) return 'D';
  return 'F';
}

/**
 * Generates Trade Breaking News + Real Trade Grades (A+ ~ F) + Broadcast Panel Debate + Fan Reactions
 * for both user trades and AI-to-AI league trades.
 */
export function generateTradeNews(params: {
  record: LeagueTradeRecord;
  teams: Team[];
  season: string;
  isUserInvolved: boolean;
}): NewsGenerationBundle {
  const { record, teams, season, isUserInvolved } = params;
  const seed = hashSeed(record.id);

  // Compute quantitative Trade Grades per team based on incoming assets vs league trade average
  const extractPower = (
    receivedPlayers: string[],
    receivedPicks: string[]
  ): { score: number; topOvr: number; pickCount: number } => {
    let score = 0;
    let topOvr = 0;
    let pickCount = receivedPicks.length;
    for (const pl of receivedPlayers) {
      const ovrMatch = pl.match(/(?:OVR\s*|\()(\d{2})/i);
      const ovr = ovrMatch ? Number(ovrMatch[1]) : 76;
      topOvr = Math.max(topOvr, ovr);
      score += Math.max(5, (ovr - 66) * 2.2);
    }
    for (const pk of receivedPicks) {
      score += pk.includes('1R') ? 24 : 8;
    }
    return { score, topOvr, pickCount };
  };

  let maxMovedOvr = 0;
  const perTeamPower = record.summary.map((ts) => {
    const p = extractPower(ts.receivedPlayers, ts.receivedPicks);
    maxMovedOvr = Math.max(maxMovedOvr, p.topOvr);
    return { ts, ...p };
  });

  const avgScore =
    perTeamPower.reduce((s, x) => s + x.score, 0) / Math.max(1, perTeamPower.length);

  const tradeGrades: TradeGradeEntry[] = perTeamPower.map((item) => {
    const teamObj = teams.find((t) => t.id === item.ts.teamId);
    const abbr = teamObj?.abbr ?? item.ts.teamId;
    const isRebuilder = teamObj?.gm.direction.includes('Rebuilder');
    const dirBonus =
      isRebuilder && item.pickCount > 0 ? 7 : !isRebuilder && item.topOvr >= 82 ? 6 : 2;
    const diff = item.score - avgScore + dirBonus;
    const grade = scoreToTradeGrade(diff);
    const summary =
      item.pickCount > 0 && isRebuilder
        ? `미래 드래프트 자산(${item.pickCount}장) 확보로 리빌딩 유연성 강화`
        : item.topOvr >= 82
          ? `즉시전력 코어 보강 성공 — 플레이오프 천장 상향`
          : diff >= 0
            ? `로스터 밸런스 및 샐러리 효율 개선`
            : `단기 전력·자산 출혈 감수한 승부수`;
    return {
      teamId: item.ts.teamId,
      teamAbbr: abbr,
      grade,
      summary,
    };
  });

  const isBlockbuster = maxMovedOvr >= 83 || record.isMultiTeam || isUserInvolved;
  const teamAbbrs = tradeGrades.map((g) => g.teamAbbr);
  const lead = record.summary[0];
  const partner = record.summary[1];
  const leadAbbr = tradeGrades[0]?.teamAbbr ?? lead?.teamId ?? 'NBA';
  const partnerAbbr = tradeGrades[1]?.teamAbbr ?? partner?.teamId ?? 'NBA';
  const gradeLine = tradeGrades.map((g) => `${g.teamAbbr} ${g.grade}`).join(' | ');

  const headline = isBlockbuster
    ? `🔁 [블록버스터 트레이드] ${teamAbbrs.join(' ↔ ')} 대형 딜 성사! (${gradeLine})`
    : `🔁 [트레이드 성사] ${teamAbbrs.join(' ↔ ')} 로스터 맞트레이드 (${gradeLine})`;

  const detailLines = record.summary
    .map((ts, idx) => {
      const abbr = tradeGrades[idx]?.teamAbbr ?? ts.teamId;
      const allIn = [...ts.receivedPlayers, ...ts.receivedPicks];
      return `• ${abbr} 영입: ${allIn.join(', ') || '없음'}`;
    })
    .join('\n');

  const art: NewsArticle = {
    id: `art-trade-${record.id}`,
    date: record.date,
    season,
    category: 'trade_grade',
    importance: isBlockbuster ? 'headline' : 'major',
    outlet: 'ESPN · The Athletic 트레이드 등급실',
    author: 'Kevin Pelton & Shams Charania',
    headline,
    subheadline: `${record.summary.length}팀 트레이드 공식 승인 · 양 팀 프런트 전략 채점 및 패널 격론`,
    body:
      `NBA 리그 사무국이 ${teamAbbrs.join(' · ')} 간의 공식 트레이드를 최종 승인했습니다.\n\n` +
      `${detailLines}\n\n` +
      `[전문가 종합 채점]\n` +
      tradeGrades.map((g) => `• ${g.teamAbbr} (${g.grade}): ${g.summary}`).join('\n'),
    teamIds: record.summary.map((t) => t.teamId),
    playerIds: [],
    tags: ['트레이드 등급', ...teamAbbrs, ...(isBlockbuster ? ['블록버스터'] : [])],
    tradeGrades,
    panelComments: [
      {
        panelistName: '케빈 펠튼 (ESPN)',
        showName: 'NBA Trade Grades',
        stance: 'analytical',
        quote: `${tradeGrades[0]?.teamAbbr}에 ${tradeGrades[0]?.grade}, ${tradeGrades[1]?.teamAbbr}에 ${tradeGrades[1]?.grade}를 부여했습니다. ${tradeGrades[0]?.summary} 점이 인상적입니다.`,
      },
      {
        panelistName: '스티븐 A. 스미스 (ESPN)',
        showName: 'First Take',
        stance: 'hot_take',
        quote: `${leadAbbr} 단장이 드디어 칼을 빼 들었어! 이건 승부수야. 시즌 끝에 천재 소리를 듣거나 엄청난 비판을 받거나 둘 중 하나지!`,
      },
    ],
    fanReactions: [
      {
        id: `fan-tr-1-${record.id}`,
        handle: getBeatMeta(leadAbbr).fanHandle,
        teamAbbr: leadAbbr,
        sentiment: tradeGrades[0]?.grade.startsWith('A') || tradeGrades[0]?.grade.startsWith('B+') ? 'hype' : 'shocked',
        text:
          tradeGrades[0]?.grade.startsWith('A')
            ? `등급 ${tradeGrades[0].grade} 실화냐!! 단장님 진짜 혜자 트레이드 감사합니다 🔥🔥`
            : `등급 ${tradeGrades[0]?.grade ?? 'B'}... 일단 코트 위에서 뛰는 거 보고 판단할게요 👀`,
        likes: 1420 + (seed % 3200),
      },
      {
        id: `fan-tr-2-${record.id}`,
        handle: getBeatMeta(partnerAbbr).fanHandle,
        teamAbbr: partnerAbbr,
        sentiment: tradeGrades[1]?.grade.startsWith('A') || tradeGrades[1]?.grade.startsWith('B') ? 'hype' : 'angry',
        text: `${partnerAbbr} 입장에서도 방향성 맞는 딜이네 (${tradeGrades[1]?.grade ?? 'B'}). 윈-윈 트레이드 가자!`,
        likes: 880 + (seed % 1900),
      },
      {
        id: `fan-tr-3-${record.id}`,
        handle: '@NBATradeMachine',
        sentiment: 'meme',
        text: `샴즈 알림 뜨자마자 달려왔다 ㅋㅋ ${teamAbbrs.join('-')} 딜 성사되다니 오늘 밤 잠 다 잤네`,
        likes: 640 + (seed % 1200),
      },
    ],
    read: false,
  };

  const leadIn = [...(lead?.receivedPlayers ?? []), ...(lead?.receivedPicks ?? [])].slice(0, 2);
  const partnerIn = [...(partner?.receivedPlayers ?? []), ...(partner?.receivedPicks ?? [])].slice(0, 2);

  const social: InsiderSocialPost = {
    id: `soc-trade-${record.id}`,
    date: record.date,
    authorName: 'Shams Charania',
    handle: '@ShamsCharania',
    verified: true,
    tag: 'TRADE',
    text: `BREAKING: ${teamAbbrs.join(' ↔ ')} 트레이드 공식 합의! ${leadAbbr}는 ${leadIn.join(', ') || '자산'}을(를), ${partnerAbbr}는 ${partnerIn.join(', ') || '자산'}을(를) 영입합니다. (ESPN 등급: ${gradeLine})`,
    teamIds: record.summary.map((t) => t.teamId),
    playerIds: [],
    likes: 28500 + (seed % 42000),
    reposts: 9400 + (seed % 18000),
    replies: [
      {
        id: `rep-tr-${record.id}`,
        handle: getBeatMeta(leadAbbr).fanHandle,
        teamAbbr: leadAbbr,
        sentiment: 'shocked',
        text: `SHAMS BOMB 💣💣 ${gradeLine} 미쳤다!!`,
        likes: 1820 + (seed % 2100),
      },
    ],
  };

  const inboxMessages: InboxMessage[] = [];
  if (isBlockbuster && !isUserInvolved) {
    inboxMessages.push({
      id: `msg-news-trade-${record.id}`,
      date: record.date,
      category: 'media',
      senderName: 'Shams Charania · 리그 트레이드 특보',
      senderRole: 'League Trade Wire',
      subject: headline,
      body: `${detailLines}\n\n• ESPN 트레이드 등급: ${gradeLine}\n\n[NBA 뉴스룸]에서 전문가 패널 토론과 팬 반응을 확인하세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'news',
      quickLinkLabel: '트레이드 등급 기사 보기',
    });
  }

  return { articles: [art], socialPosts: [social], inboxMessages };
}

/**
 * Converts a Mid-Season Market Shift (Fire-Sale / Injury Retool / Buyer Surge) into a full Newsroom feature & X post.
 */
export function generateMarketShiftNews(params: {
  shift: MarketShiftEvent;
  season: string;
}): NewsGenerationBundle {
  const { shift, season } = params;
  const beat = getBeatMeta(shift.teamAbbr, shift.teamName);
  const seed = hashSeed(shift.id);
  const isFire = shift.type === 'fire_sale' || shift.type === 'injury_retool';

  const featuredText =
    shift.featuredPlayers.length > 0
      ? shift.featuredPlayers.map((fp) => `${fp.name}(OVR ${fp.ovr} · ${formatMillions(fp.salary)})`).join(', ')
      : '주요 로테이션 베테랑 자원';

  const art: NewsArticle = {
    id: `art-shift-${shift.id}`,
    date: shift.date,
    season,
    category: 'breaking',
    importance: isFire ? 'headline' : 'major',
    outlet: 'ESPN · Shams Charania',
    author: 'Shams Charania',
    headline: shift.headline,
    subheadline: `${shift.teamAbbr} 노선 급변 [${shift.prevStance} → ${shift.newStance}] · ${shift.triggerReason}`,
    body:
      `${shift.teamName}(${shift.teamAbbr})의 ${shift.gmName} 단장이 시즌 중 구단 운영 노선을 [${shift.prevStance} → ${shift.newStance}]로 전격 선회했습니다.\n\n` +
      `• 전환 배경: ${shift.triggerReason}\n` +
      `• 트레이드 시장 주목 매물: ${featuredText}\n` +
      (shift.discountPct > 0
        ? `• 시장 파장: 긴급 파이어세일 모드 돌입으로 타 구단들과의 트레이드 협상에서 베테랑 요구 가격이 대폭 낮아졌습니다.`
        : `• 시장 파장: ${shift.teamAbbr}이 미래 드래프트 픽을 투입해 즉시전력 영입 경쟁에 뛰어듭니다.`),
    teamIds: [shift.teamId],
    playerIds: shift.featuredPlayers.map((fp) => fp.playerId),
    tags: [isFire ? '파이어세일' : '노선 급변', shift.teamAbbr, `${shift.prevStance}→${shift.newStance}`],
    panelComments: [
      {
        panelistName: '브라이언 윈드호스트 (ESPN)',
        showName: 'The Hoop Collective',
        stance: 'analytical',
        quote: `${shift.gmName} 단장의 결단은 현실적입니다. 지금 타이밍에 ${shift.featuredPlayers[0]?.name ?? '베테랑'}을 매각해 1라운드 픽을 회수하는 게 장기적으로 옳은 선택입니다.`,
      },
      {
        panelistName: '샤킬 오닐 (TNT)',
        showName: 'Inside the Hardwood',
        stance: isFire ? 'critical' : 'praise',
        quote: isFire
          ? `시즌 중반에 백기를 드는 건 팬들에게 가혹해. 하지만 컨텐더 구단들에겐 엄청난 바겐세일 기회지!`
          : `${shift.teamAbbr}의 돌풍은 진짜야! 지금 과감하게 바이어로 치고 나가는 배짱이 마음에 들어!`,
      },
    ],
    fanReactions: [
      {
        id: `fan-sh-1-${shift.id}`,
        handle: beat.fanHandle,
        teamAbbr: shift.teamAbbr,
        sentiment: isFire ? 'angry' : 'hype',
        text: isFire
          ? `결국 파이어세일 가네... 그래도 어중간하게 11위 하는 것보다 확실하게 픽 모으는 게 낫다 ㅠㅠ`
          : `바이어 선언 가즈아!! 올해 플레이오프 다 찢어버리자 🔥`,
        likes: 1650 + (seed % 2400),
      },
      {
        id: `fan-sh-2-${shift.id}`,
        handle: '@ContenderWatch_NBA',
        sentiment: 'hype',
        text: `${shift.featuredPlayers[0]?.name ?? shift.teamAbbr + ' 베테랑'} 우리 팀에 딱 필요한데 단장님 당장 전화 돌리세요 📞`,
        likes: 920 + (seed % 1400),
      },
    ],
    read: false,
  };

  const social: InsiderSocialPost = {
    id: `soc-shift-${shift.id}`,
    date: shift.date,
    authorName: 'Shams Charania',
    handle: '@ShamsCharania',
    verified: true,
    tag: 'BREAKING',
    text: `${shift.headline} — ${shift.triggerReason}. 리그 복수 구단이 ${shift.featuredPlayers.slice(0, 2).map((p) => p.name).join(', ') || shift.teamAbbr + ' 로스터'} 영입 문의를 시작했습니다.`,
    teamIds: [shift.teamId],
    playerIds: shift.featuredPlayers.map((fp) => fp.playerId),
    likes: 19800 + (seed % 22000),
    reposts: 6200 + (seed % 9000),
    replies: [],
  };

  return { articles: [art], socialPosts: [social], inboxMessages: [] };
}

/**
 * Generates Free Agency / Draft Lottery / Top-5 Draft Pick Newsroom coverage.
 */
export function generateFaSigningNews(params: {
  playerName: string;
  pos: string;
  ovr: number;
  salary: number;
  contractLabel: string;
  team: Team;
  date: string;
  season: string;
}): NewsGenerationBundle {
  const { playerName, pos, ovr, salary, contractLabel, team, date, season } = params;
  if (ovr < 78 && salary < 10_000_000) {
    return { articles: [], socialPosts: [], inboxMessages: [] };
  }
  const beat = getBeatMeta(team.abbr, team.name);
  const seed = hashSeed(`${date}-${playerName}-${team.id}`);
  const headline = `✍️ [FA 영입 공식] ${team.name}(${team.abbr}), ${playerName}(${pos}·OVR ${ovr})과 ${contractLabel} 계약 합의!`;

  const art: NewsArticle = {
    id: `art-fa-${date}-${team.id}-${playerName.replace(/\s+/g, '')}`,
    date,
    season,
    category: 'breaking',
    importance: ovr >= 84 ? 'headline' : 'major',
    outlet: 'ESPN · Shams Charania',
    author: 'Shams Charania',
    headline,
    subheadline: `연봉 ${formatMillions(salary)} 조건 합의 · ${team.abbr} 전력 즉시 보강`,
    body:
      `FA 시장의 주목을 받았던 ${playerName}(${pos} · OVR ${ovr})이 ${team.name} 유니폼을 입습니다. ` +
      `에이전트 측과 ${team.abbr} 프런트는 [${contractLabel}] 조건에 최종 합의했습니다.\n\n` +
      `${beat.outlet}은 "${playerName}의 합류로 ${team.abbr}의 로테이션 완성도가 한 단계 올라갔다"고 평가했습니다.`,
    teamIds: [team.id],
    playerIds: [],
    tags: ['FA 계약', team.abbr, `OVR ${ovr}`],
    panelComments: [
      {
        panelistName: '잭 로우 (분석가)',
        showName: 'The Lowe Post',
        stance: 'praise',
        quote: `${formatMillions(salary)}에 OVR ${ovr}급 자원인 ${playerName}을 영입한 건 2026-27 CBA 시장에서 상당히 알찬 계약입니다.`,
      },
    ],
    fanReactions: [
      {
        id: `fan-fa-${seed}`,
        handle: beat.fanHandle,
        teamAbbr: team.abbr,
        sentiment: 'hype',
        text: `${playerName} 어서 오세요!! 이번 FA 대성공이다 🔥`,
        likes: 980 + (seed % 1800),
      },
    ],
    read: false,
  };

  const social: InsiderSocialPost = {
    id: `soc-fa-${date}-${team.id}-${playerName.replace(/\s+/g, '')}`,
    date,
    authorName: 'Shams Charania',
    handle: '@ShamsCharania',
    verified: true,
    tag: 'BREAKING',
    text: `FREE AGENCY: ${playerName}(${pos}·OVR ${ovr})이 ${team.name}과 ${contractLabel} 계약에 합의했습니다.`,
    teamIds: [team.id],
    playerIds: [],
    likes: 15200 + (seed % 18000),
    reposts: 4100 + (seed % 6000),
    replies: [],
  };

  return { articles: [art], socialPosts: [social], inboxMessages: [] };
}

/**
 * Generates Weekly NBA Column every 7 days during the regular season:
 * - East & West Players of the Week (POTW)
 * - Weekly MVP Race & Power Ranking Movers Column
 * - User Team Beat Writer Weekly Check-In
 */
export function maybeGenerateWeeklyColumn(params: {
  newsFeed: NewsFeedState;
  teams: Team[];
  playerStats: Record<string, PlayerSeasonStats>;
  userTeamId: string | null;
  currentDate: string;
  season: string;
  seasonStartYear: number;
}): NewsGenerationBundle {
  const { newsFeed, teams, playerStats, userTeamId, currentDate, season, seasonStartYear } = params;
  const regStart = `${seasonStartYear}-10-27`;
  const regEnd = `${seasonStartYear + 1}-04-16`;
  if (currentDate < regStart || currentDate > regEnd) {
    return { articles: [], socialPosts: [], inboxMessages: [] };
  }
  if (newsFeed.lastWeeklyColumnDate && daysBetween(newsFeed.lastWeeklyColumnDate, currentDate) < 7) {
    return { articles: [], socialPosts: [], inboxMessages: [] };
  }

  const statList = Object.values(playerStats).filter((s) => s.gp >= 2);
  if (statList.length < 10) {
    return { articles: [], socialPosts: [], inboxMessages: [] };
  }

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const scoreStat = (s: PlayerSeasonStats) => {
    const t = teamMap.get(s.teamId);
    const wp = t && t.wins + t.losses > 0 ? t.wins / (t.wins + t.losses) : 0.5;
    const ppg = s.pts / s.gp;
    const rpg = s.reb / s.gp;
    const apg = s.ast / s.gp;
    return ppg * 1.15 + rpg * 0.55 + apg * 0.8 + wp * 12;
  };

  const eastBest = statList
    .filter((s) => teamMap.get(s.teamId)?.conference === 'East')
    .sort((a, b) => scoreStat(b) - scoreStat(a))[0];
  const westBest = statList
    .filter((s) => teamMap.get(s.teamId)?.conference === 'West')
    .sort((a, b) => scoreStat(b) - scoreStat(a))[0];

  const potwEntries: PlayerOfWeekEntry[] = [];
  if (eastBest) {
    potwEntries.push({
      weekDate: currentDate,
      conference: 'East',
      playerId: eastBest.playerId,
      name: eastBest.name,
      teamId: eastBest.teamId,
      ppg: Number((eastBest.pts / eastBest.gp).toFixed(1)),
      rpg: Number((eastBest.reb / eastBest.gp).toFixed(1)),
      apg: Number((eastBest.ast / eastBest.gp).toFixed(1)),
    });
  }
  if (westBest) {
    potwEntries.push({
      weekDate: currentDate,
      conference: 'West',
      playerId: westBest.playerId,
      name: westBest.name,
      teamId: westBest.teamId,
      ppg: Number((westBest.pts / westBest.gp).toFixed(1)),
      rpg: Number((westBest.reb / westBest.gp).toFixed(1)),
      apg: Number((westBest.ast / westBest.gp).toFixed(1)),
    });
  }

  const topTeams = [...teams]
    .filter((t) => t.wins + t.losses > 0)
    .sort((a, b) => b.wins / Math.max(1, b.wins + b.losses) - a.wins / Math.max(1, a.wins + a.losses))
    .slice(0, 3);
  const mvpTop3 = [...statList].sort((a, b) => scoreStat(b) - scoreStat(a)).slice(0, 3);
  const userTeam = teams.find((t) => t.id === userTeamId);
  const seed = hashSeed(`weekly-${currentDate}`);

  const columnArt: NewsArticle = {
    id: `art-weekly-${currentDate}`,
    date: currentDate,
    season,
    category: 'column',
    importance: 'major',
    outlet: 'The Athletic · 주간 NBA 파워 칼럼',
    author: 'Zach Lowe',
    headline: `[주간 NBA 리포트] 이주의 선수 ${eastBest?.name ?? '-'} · ${westBest?.name ?? '-'} 선정! MVP 레이스 선두는 ${mvpTop3[0]?.name ?? '-'}`,
    subheadline: `주간 승률 TOP 3: ${topTeams.map((t, i) => `${i + 1}. ${t.abbr}(${t.wins}-${t.losses})`).join(' · ')}`,
    body:
      `NBA 사무국이 ${currentDate} 기준 주간 이주의 선수(Player of the Week)를 공식 발표했습니다.\n\n` +
      `• 동부 컨퍼런스 POTW: ${eastBest ? `${eastBest.name}(${eastBest.teamId}) — 평균 ${(eastBest.pts / eastBest.gp).toFixed(1)}점 · ${(eastBest.reb / eastBest.gp).toFixed(1)}리바 · ${(eastBest.ast / eastBest.gp).toFixed(1)}어시` : '-'}\n` +
      `• 서부 컨퍼런스 POTW: ${westBest ? `${westBest.name}(${westBest.teamId}) — 평균 ${(westBest.pts / westBest.gp).toFixed(1)}점 · ${(westBest.reb / westBest.gp).toFixed(1)}리바 · ${(westBest.ast / westBest.gp).toFixed(1)}어시` : '-'}\n\n` +
      `[실시간 MVP 레이스 TOP 3]\n` +
      mvpTop3
        .map(
          (m, idx) =>
            `${idx + 1}. ${m.name}(${m.teamId}) — ${(m.pts / m.gp).toFixed(1)} PPG / ${(m.reb / m.gp).toFixed(1)} RPG / ${(m.ast / m.gp).toFixed(1)} APG`
        )
        .join('\n') +
      (userTeam
        ? `\n\n[우리 구단 주간 체크] ${userTeam.name}(${userTeam.wins}승 ${userTeam.losses}패)은 ${userTeam.streak > 0 ? `${userTeam.streak}연승 상승세` : userTeam.streak < 0 ? `${Math.abs(userTeam.streak)}연패 반등 과제` : '안정적 행보'}를 이어가고 있습니다.`
        : ''),
    teamIds: [
      ...(eastBest ? [eastBest.teamId] : []),
      ...(westBest ? [westBest.teamId] : []),
      ...(userTeam ? [userTeam.id] : []),
    ],
    playerIds: [
      ...(eastBest ? [eastBest.playerId] : []),
      ...(westBest ? [westBest.playerId] : []),
    ],
    tags: ['이주의 선수', 'MVP 레이스', '주간 칼럼'],
    panelComments: [
      {
        panelistName: '잭 로우 (분석가)',
        showName: 'The Lowe Post',
        stance: 'analytical',
        quote: `현재 MVP 레이스는 ${mvpTop3[0]?.name ?? '선두'}과 ${mvpTop3[1]?.name ?? '2위'}의 초접전 양상입니다. 결국 팀 승률과 상위권 맞대결 활약이 투표인단의 마음을 가를 것입니다.`,
      },
      {
        panelistName: '케니 스미스 (TNT)',
        showName: 'Inside the Hardwood',
        stance: 'praise',
        quote: `${topTeams[0]?.abbr ?? '선두'}가 지금 보여주는 공수 밸런스는 완벽히 우승팀 페이스야!`,
      },
    ],
    fanReactions: [
      {
        id: `fan-wk-1-${currentDate}`,
        handle: getBeatMeta(mvpTop3[0]?.teamId ?? 'NBA').fanHandle,
        teamAbbr: mvpTop3[0]?.teamId,
        sentiment: 'hype',
        text: `${mvpTop3[0]?.name} 올해 MVP 무조건 확정이다 🏆 반박 불가!`,
        likes: 1120 + (seed % 1900),
      },
      {
        id: `fan-wk-2-${currentDate}`,
        handle: getBeatMeta(userTeam?.abbr ?? 'NBA').fanHandle,
        teamAbbr: userTeam?.abbr,
        sentiment: userTeam && userTeam.wins >= userTeam.losses ? 'hype' : 'angry',
        text:
          userTeam && userTeam.wins >= userTeam.losses
            ? `${userTeam.abbr} 이번 주 분위기 너무 좋다! 이 기세로 상위 시드 굳히자`
            : `${userTeam?.abbr ?? '우리 팀'} 경기력 좀 끌어올려야 함... 로테이션 변화나 트레이드 필요해 보임`,
        likes: 620 + (seed % 1100),
      },
    ],
    read: false,
  };

  const social: InsiderSocialPost = {
    id: `soc-potw-${currentDate}`,
    date: currentDate,
    authorName: 'NBA Communications',
    handle: '@NBAPR',
    verified: true,
    tag: 'STATS',
    text: `🏅 NBA 이주의 선수(Player of the Week) 공식 발표!\n• 동부: ${eastBest?.name ?? '-'} (${eastBest?.teamId ?? '-'})\n• 서부: ${westBest?.name ?? '-'} (${westBest?.teamId ?? '-'})`,
    teamIds: [eastBest?.teamId ?? '', westBest?.teamId ?? ''].filter(Boolean),
    playerIds: [eastBest?.playerId ?? '', westBest?.playerId ?? ''].filter(Boolean),
    likes: 11400 + (seed % 9000),
    reposts: 2800 + (seed % 3200),
    replies: [],
  };

  return {
    articles: [columnArt],
    socialPosts: [social],
    inboxMessages: [],
    potwEntries,
    weeklyColumnDate: currentDate,
  };
}

/**
 * Generates NBA Finals Championship & Finals MVP special feature article, broadcast panel celebration,
 * X breaking posts, and Inbox commemoration alert.
 */
export function generatePlayoffChampionNews(params: {
  season: string;
  date: string;
  champion: Team;
  runnerUp: Team;
  finalsMvpName: string;
  finalsMvpId?: string;
  seriesScore: string;
}): NewsGenerationBundle {
  const { season, date, champion, runnerUp, finalsMvpName, finalsMvpId, seriesScore } = params;
  const beat = getBeatMeta(champion.abbr, champion.name);
  const seed = hashSeed(`champ-${season}-${champion.id}`);

  const headline = `🏆 [NBA 파이널 우승 특보] ${champion.name}(${champion.abbr}), ${runnerUp.abbr} 꺾고 ${season} NBA 챔피언 등극! (시리즈 ${seriesScore})`;
  const art: NewsArticle = {
    id: `art-champ-${season}-${champion.id}`,
    date,
    season,
    category: 'game_recap',
    importance: 'headline',
    outlet: 'ESPN · The Athletic 합동 파이널 특집',
    author: `${beat.writer} · Shams Charania`,
    headline,
    subheadline: `파이널 MVP ${finalsMvpName} 선정 · ${champion.abbr} 홈 아레나에 새 우승 배너 헌정 확정`,
    body:
      `${season} NBA 파이널이 대단원의 막을 내렸습니다. ${champion.name}(${champion.abbr})은 ${runnerUp.name}(${runnerUp.abbr})과의 혈투 끝에 시리즈 전적 ${seriesScore}로 래리 오브라이언 트로피를 들어 올렸습니다.\n\n` +
      `빌 러셀 NBA 파이널 MVP 트로피는 결정적 클러치 활약을 펼친 ${finalsMvpName}에게 돌아갔습니다. ` +
      `${champion.name} 프런트와 코칭스태프는 올 시즌 로스터 구성과 플레이오프 전술 조정이 완벽하게 적중했음을 증명했으며, 구단 아카이브 '왕조 배너 홀'에 공식 우승 배너가 헌정됩니다.`,
    teamIds: [champion.id, runnerUp.id],
    playerIds: finalsMvpId ? [finalsMvpId] : [],
    tags: ['NBA 파이널 우승', '파이널 MVP', champion.abbr, season],
    panelComments: [
      {
        panelistName: '찰스 바클리 (TNT)',
        showName: 'Inside the Hardwood',
        stance: 'praise',
        quote: `${champion.abbr}에게 진심으로 박수를 보낸다! ${finalsMvpName}의 이번 플레이오프 퍼포먼스는 역대 전설들과 어깨를 나란히 할 수준이었어.`,
      },
      {
        panelistName: '잭 로우 (분석가)',
        showName: 'The Lowe Post',
        stance: 'analytical',
        quote: `정규시즌부터 트레이드 데드라인, 그리고 파이널 전술 조정까지 ${champion.abbr} 프런트의 모든 승부수가 우승으로 연결됐습니다. 이제 왕조(Dynasty) 수성 여부가 관건입니다.`,
      },
    ],
    fanReactions: [
      {
        id: `fan-champ-1-${seed}`,
        handle: beat.fanHandle,
        teamAbbr: champion.abbr,
        sentiment: 'hype',
        text: `우리가 해냈다!! ${season} NBA 챔피언 ${champion.abbr}!! ${finalsMvpName} 영구결번 동상 당장 세워라 🏆🔥`,
        likes: 18400 + (seed % 12000),
      },
      {
        id: `fan-champ-2-${seed}`,
        handle: getBeatMeta(runnerUp.abbr, runnerUp.name).fanHandle,
        teamAbbr: runnerUp.abbr,
        sentiment: 'shocked',
        text: `아쉽지만 ${runnerUp.abbr} 선수들 파이널까지 정말 잘 싸웠다... 다음 시즌에 반드시 리벤지 간다`,
        likes: 6200 + (seed % 5000),
      },
    ],
    read: false,
  };

  const social: InsiderSocialPost = {
    id: `soc-champ-${season}-${champion.id}`,
    date,
    authorName: 'Shams Charania',
    handle: '@ShamsCharania',
    verified: true,
    tag: 'BREAKING',
    text: `🏆 CHAMPIONSHIP FINAL: ${champion.name}(${champion.abbr})이 ${runnerUp.abbr}을 ${seriesScore}로 꺾고 ${season} NBA 정상에 올랐습니다! Finals MVP: ${finalsMvpName}.`,
    teamIds: [champion.id, runnerUp.id],
    playerIds: finalsMvpId ? [finalsMvpId] : [],
    likes: 84200 + (seed % 32000),
    reposts: 29400 + (seed % 14000),
    replies: [
      {
        id: `rep-champ-${seed}`,
        handle: beat.fanHandle,
        teamAbbr: champion.abbr,
        sentiment: 'hype',
        text: `우승 배너 하나 더 추가!! ${finalsMvpName} GOAT!! 🏆`,
        likes: 4200 + (seed % 3000),
      },
    ],
  };

  const inboxMsg: InboxMessage = {
    id: `inbox-champ-${season}-${champion.id}`,
    date,
    category: 'media',
    senderName: 'NBA 리그 사무국 & 미디어 데스크',
    senderRole: 'NBA Finals Special',
    subject: `🏆 [${season} NBA 챔피언 확정] ${champion.name} 우승 · Finals MVP ${finalsMvpName}`,
    body:
      `${champion.name}(${champion.abbr})이 ${runnerUp.name}(${runnerUp.abbr})을 시리즈 ${seriesScore}로 제압하고 ${season} NBA 챔피언에 등극했습니다.\n\n` +
      `• 파이널 MVP: ${finalsMvpName}\n` +
      `• 구단 아카이브 [왕조 배너 홀 & 타임라인]에 새 우승 배너가 등록되었습니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'archive',
    quickLinkLabel: '왕조 배너 홀 확인 →',
  };

  return { articles: [art], socialPosts: [social], inboxMessages: [inboxMsg] };
}

/**
 * Generates NBA Draft Night Top-3 / #1 Overall Pick special article & X breaking post.
 */
export function generateDraftTopPickNews(params: {
  season: string;
  date: string;
  pickNo: number;
  team: Team;
  prospectName: string;
  pos: string;
  school: string;
  ovr: number;
  pot: number;
}): NewsGenerationBundle {
  const { season, date, pickNo, team, prospectName, pos, school, ovr, pot } = params;
  if (pickNo > 3) {
    return { articles: [], socialPosts: [], inboxMessages: [] };
  }
  const beat = getBeatMeta(team.abbr, team.name);
  const seed = hashSeed(`draft-${season}-${pickNo}-${prospectName}`);
  const isNo1 = pickNo === 1;
  const draftYear = season.split('-')[1] ? `20${season.split('-')[1]}` : '2027';

  const headline = isNo1
    ? `🎓 [드래프트 전체 1순위] ${team.name}(${team.abbr}), '${school}' 초특급 유망주 ${prospectName}(${pos}) 지명!`
    : `🎓 [드래프트 전체 ${pickNo}순위] ${team.name}(${team.abbr}), ${prospectName}(${pos}·${school}) 지명 확정!`;

  const art: NewsArticle = {
    id: `art-draft-${season}-p${pickNo}-${team.id}`,
    date,
    season,
    category: 'breaking',
    importance: isNo1 ? 'headline' : 'major',
    outlet: 'ESPN Draft Central · Shams Charania',
    author: 'Shams Charania · Jonathan Givony',
    headline,
    subheadline: `${draftYear} NBA 드래프트 1라운드 ${pickNo}순위 · 프랜차이즈 미래 코어 탄생`,
    body:
      `${draftYear} NBA 드래프트 현장에서 아담 실버 커미셔너가 ${team.name}(${team.abbr})의 1라운드 전체 ${pickNo}순위 지명자로 ${school} 출신 ${prospectName}(${pos})의 이름을 호명했습니다.\n\n` +
      `스카우팅 데스크는 ${prospectName}에 대해 즉전감(OVR ${ovr})과 장기 실링(잠재력 ${pot})을 겸비한 프랜차이즈급 재능으로 평가하고 있으며, ` +
      `${beat.outlet}은 "${team.abbr} 리빌딩·왕조 플랜의 핵심 퍼즐이 완성됐다"고 보도했습니다.`,
    teamIds: [team.id],
    playerIds: [],
    tags: [`${draftYear} 드래프트`, `전체 ${pickNo}순위`, team.abbr, pos],
    panelComments: [
      {
        panelistName: '조나단 기보니 (ESPN Draft)',
        showName: 'NBA Draft Special',
        stance: 'analytical',
        quote: `${prospectName}은 ${pickNo}순위에서 절대 놓칠 수 없는 천장(Ceiling)을 가진 유망주입니다. ${team.abbr}의 육성 시스템과 만나면 올스타급 성장이 유력합니다.`,
      },
      {
        panelistName: '스티븐 A. 스미스 (ESPN)',
        showName: 'First Take',
        stance: 'hot_take',
        quote: isNo1
          ? `${team.abbr} 팬 여러분 축하합니다! ${prospectName}은 향후 10년 리그 판도를 바꿀 슈퍼스타 재목이에요!`
          : `${pickNo}순위에서 ${prospectName}을 데려간 건 이번 드래프트 최고의 스틸 중 하나가 될 겁니다!`,
      },
    ],
    fanReactions: [
      {
        id: `fan-draft-${seed}`,
        handle: beat.fanHandle,
        teamAbbr: team.abbr,
        sentiment: 'hype',
        text: `${prospectName} ${team.abbr} 온 걸 환영한다!! 당장 유니폼 주문하러 갑니다 🔥🎓`,
        likes: (isNo1 ? 9400 : 4100) + (seed % 4500),
      },
    ],
    read: false,
  };

  const social: InsiderSocialPost = {
    id: `soc-draft-${season}-p${pickNo}-${team.id}`,
    date,
    authorName: 'Shams Charania',
    handle: '@ShamsCharania',
    verified: true,
    tag: 'BREAKING',
    text: `NBA DRAFT: With the No. ${pickNo} pick in the ${draftYear} NBA Draft, the ${team.name}(${team.abbr}) select ${prospectName} (${pos}, ${school})!`,
    teamIds: [team.id],
    playerIds: [],
    likes: (isNo1 ? 42000 : 18500) + (seed % 15000),
    reposts: (isNo1 ? 14200 : 5400) + (seed % 6000),
    replies: [],
  };

  return { articles: [art], socialPosts: [social], inboxMessages: [] };
}

/**
 * Phase 28: AI 구단의 DPE 발급/영입 및 하드십·10일 단기 계약 긴급 영입을
 * NBA 뉴스룸 속보 기사 및 인사이더 X(트위터) 포스트로 발행한다.
 */
export function generateEmergencyRosterNews(params: {
  season: string;
  events: AiEmergencyRosterEvent[];
}): NewsGenerationBundle {
  const { season, events } = params;
  if (events.length === 0) {
    return { articles: [], socialPosts: [], inboxMessages: [] };
  }

  const articles: NewsArticle[] = [];
  const socialPosts: InsiderSocialPost[] = [];

  for (const ev of events.slice(0, 3)) {
    const beat = getBeatMeta(ev.teamAbbr, ev.teamName);
    const seed = hashSeed(ev.id);
    const salLabel = formatMillions(ev.salary);

    if (ev.type === 'dpe_granted') {
      socialPosts.push({
        id: `soc-${ev.id}`,
        date: ev.date,
        authorName: 'Bobby Marks',
        handle: '@BobbyMarks42',
        verified: true,
        tag: 'INJURY',
        text: `NBA 사무국이 ${ev.teamName}(${ev.teamAbbr})에 ${ev.playerName} 시즌 아웃 부상에 따른 ${salLabel} 부상 예외조항(DPE)을 공식 승인했습니다. 3월 10일까지 1년 계약 FA 영입·트레이드·웨이버 흡수에 활용할 수 있습니다.`,
        teamIds: [ev.teamId],
        playerIds: [],
        likes: 4100 + (seed % 3200),
        reposts: 1200 + (seed % 900),
        replies: [],
      });
      articles.push({
        id: `art-${ev.id}`,
        date: ev.date,
        season,
        category: 'injury',
        importance: 'standard',
        outlet: 'ESPN CBA Front Office · Bobby Marks',
        author: 'Bobby Marks (CBA 전문 분석가)',
        headline: `🏥 [CBA 속보] ${ev.teamName}(${ev.teamAbbr}), ${ev.playerName} 부상 예외조항(DPE ${salLabel}) 공식 승인`,
        subheadline: `시즌 아웃 판정 완료 · 3월 10일 전까지 1년 계약 대체 전력 수혈 가능`,
        body:
          `NBA 독립 의료진이 ${ev.teamName}(${ev.teamAbbr})의 ${ev.playerName} 선수가 시즌 잔여 일정 복귀가 어렵다고 판정함에 따라, ` +
          `리그 사무국이 ${salLabel} 규모의 Disabled Player Exception(DPE)을 승인했습니다.\n\n` +
          `${beat.outlet}은 "${ev.teamAbbr} 프론트오피스가 트레이드 데드라인 및 바이아웃 시장을 겨냥해 즉전감 FA 영입 카드 확보에 성공했다"고 보도했습니다.`,
        teamIds: [ev.teamId],
        playerIds: [],
        tags: ['CBA DPE', '부상 예외조항', ev.teamAbbr],
        panelComments: [
          {
            panelistName: '바비 막스 (ESPN CBA)',
            showName: 'Front Office Insider',
            stance: 'analytical',
            quote: `2nd Apron 미만 구간이라 DPE 활용이 열려 있습니다. 3월 10일 만료 전 만기 계약 자원이나 FA 베테랑을 수혈하는 시나리오가 유력합니다.`,
          },
        ],
        fanReactions: [
          {
            id: `fan-${ev.id}`,
            handle: beat.fanHandle,
            teamAbbr: ev.teamAbbr,
            sentiment: 'shocked',
            text: `${ev.playerName} 공백이 너무 크지만 DPE ${salLabel} 확보했으니 당장 수비 윙이나 백업 빅맨 데려옵시다!`,
            likes: 640 + (seed % 500),
          },
        ],
        read: false,
      });
      continue;
    }

    const isDpeSign = ev.type === 'dpe_signed';
    const isHardship = ev.type === 'hardship_10day';
    const headline = isDpeSign
      ? `🩺 [DPE 영입 확정] ${ev.teamName}(${ev.teamAbbr}), 부상 예외조항으로 ${ev.playerName}(${ev.playerPos}) 1년 ${salLabel} 계약!`
      : isHardship
        ? `🚑 [하드십 긴급 영입] ${ev.teamName}(${ev.teamAbbr}), 부상 속출 속 ${ev.playerName}(${ev.playerPos}) 하드십 10일 계약 체결`
        : `📋 [10일 계약] ${ev.teamName}(${ev.teamAbbr}), 베테랑 FA ${ev.playerName}(${ev.playerPos}) 단기 로스터 보강`;

    socialPosts.push({
      id: `soc-${ev.id}`,
      date: ev.date,
      authorName: isDpeSign ? 'Shams Charania' : 'Marc Stein',
      handle: isDpeSign ? '@ShamsCharania' : '@TheSteinLine',
      verified: true,
      tag: 'BREAKING',
      text: isDpeSign
        ? `Free agent ${ev.playerName} (${ev.playerPos}, OVR ${ev.playerOvr}) has agreed to a 1-year, ${salLabel} deal with the ${ev.teamName}(${ev.teamAbbr}) via their Disabled Player Exception!`
        : `${ev.teamName}(${ev.teamAbbr}) is signing free agent ${ev.playerName} (${ev.playerPos}) to a ${isHardship ? 'Hardship 10-day' : '10-day'} contract to address roster depth.`,
      teamIds: [ev.teamId],
      playerIds: [],
      likes: (isDpeSign ? 9600 : 3200) + (seed % 3800),
      reposts: (isDpeSign ? 2900 : 880) + (seed % 1100),
      replies: [],
    });

    articles.push({
      id: `art-${ev.id}`,
      date: ev.date,
      season,
      category: isDpeSign ? 'breaking' : 'team_beat',
      importance: isDpeSign ? 'major' : 'standard',
      outlet: isDpeSign ? 'ESPN Insider · Shams Charania' : beat.outlet,
      author: isDpeSign ? 'Shams Charania' : beat.writer,
      headline,
      subheadline: ev.detail,
      body:
        `${ev.teamName}(${ev.teamAbbr}) 프론트오피스가 시즌 중 부상 악재에 대응해 FA 시장에서 ${ev.playerName}(${ev.playerPos} · OVR ${ev.playerOvr}) 선수를 신속히 영입했습니다.\n\n` +
        `• 계약 조건: ${ev.detail}\n` +
        `${beat.outlet}은 "${ev.playerName} 합류로 ${ev.teamAbbr} 벤치 로테이션과 수비 에너지 부담이 크게 덜어질 전망"이라고 전했습니다.`,
      teamIds: [ev.teamId],
      playerIds: [],
      tags: [isDpeSign ? 'DPE 영입' : isHardship ? '하드십 예외' : '10일 계약', ev.teamAbbr, ev.playerPos],
      panelComments: [
        {
          panelistName: '마크 스타인 (The Stein Line)',
          showName: 'NBA Insider Desk',
          stance: 'praise',
          quote: isDpeSign
            ? `DPE 만료 전에 즉전감을 1년 계약으로 깔끔하게 수혈했습니다. 플레이오프 로테이션에 곧바로 힘을 보탤 영입입니다.`
            : `부상 병동 상황에서도 NBA CBA 규정을 적극 활용해 로스터 공백을 빠르게 메운 기민한 프론트오피스 대응입니다.`,
        },
      ],
      fanReactions: [
        {
          id: `fan-${ev.id}`,
          handle: beat.fanHandle,
          teamAbbr: ev.teamAbbr,
          sentiment: 'hype',
          text: `${ev.playerName} 어서 와!! 지금 로테이션 얇았는데 딱 필요한 포지션 보강이다 🔥`,
          likes: 520 + (seed % 700),
        },
      ],
      read: false,
    });
  }

  return { articles, socialPosts, inboxMessages: [] };
}

/**
 * Phase 28: 드래프트 당일 AI 구단 간 실시간 픽 트레이드업/다운 속보 기사 & X 포스트 생성.
 */
export function generateDraftNightAiTradeNews(params: {
  season: string;
  date: string;
  draftYear: number;
  pickNumber: number;
  buyerTeam: Team;
  sellerTeam: Team;
  buyerReceives: string[];
  sellerReceives: string[];
  targetHint?: string;
}): NewsGenerationBundle {
  const {
    season,
    date,
    draftYear,
    pickNumber,
    buyerTeam,
    sellerTeam,
    buyerReceives,
    sellerReceives,
    targetHint,
  } = params;
  const seed = hashSeed(`draft-ai-tr-${draftYear}-${pickNumber}-${buyerTeam.id}-${sellerTeam.id}`);
  const buyerBeat = getBeatMeta(buyerTeam.abbr, buyerTeam.name);

  const headline = `⚡ [드래프트 당일 블록버스터] ${buyerTeam.abbr}, ${sellerTeam.abbr}와 거래로 전체 #${pickNumber} 픽 전격 트레이드업!`;
  const subheadline = `${buyerTeam.abbr} 수령: ${buyerReceives.join(' + ')} ↔ ${sellerTeam.abbr} 수령: ${sellerReceives.join(' + ')}`;

  const art: NewsArticle = {
    id: `art-draft-ai-tr-${draftYear}-p${pickNumber}-${buyerTeam.id}`,
    date,
    season,
    category: 'breaking',
    importance: pickNumber <= 10 ? 'headline' : 'major',
    outlet: 'ESPN Draft War Room · Shams Charania',
    author: 'Shams Charania · Jonathan Givony',
    headline,
    subheadline,
    body:
      `${draftYear} NBA 드래프트 현장이 들썩이고 있습니다! ${buyerTeam.name}(${buyerTeam.abbr}) 프론트오피스가 ${sellerTeam.name}(${sellerTeam.abbr})와의 전격적인 당일 픽 트레이드를 통해 1라운드 전체 #${pickNumber} 지명권을 확보했습니다.\n\n` +
      `▶ ${buyerTeam.abbr} 수령: ${buyerReceives.join(', ')}\n` +
      `▶ ${sellerTeam.abbr} 수령: ${sellerReceives.join(', ')}\n\n` +
      `${targetHint ? `리그 소식통에 따르면 ${buyerTeam.abbr}는 보드에 남은 핵심 타깃(${targetHint})을 선점하기 위해 과감히 순번을 끌어올렸으며, ` : ''}` +
      `${sellerTeam.abbr} 역시 추가 미래 픽 자산을 축적하며 합리적인 트레이드 다운에 합의했다는 평가입니다.`,
    teamIds: [buyerTeam.id, sellerTeam.id],
    playerIds: [],
    tags: [`${draftYear} 드래프트`, '당일 트레이드업', buyerTeam.abbr, sellerTeam.abbr],
    panelComments: [
      {
        panelistName: '조나단 기보니 (ESPN Draft)',
        showName: 'NBA Draft Special',
        stance: 'analytical',
        quote: `티어 절벽이 눈앞인 순번에서 ${buyerTeam.abbr}가 완벽한 타이밍에 방아쇠를 당겼습니다. ${sellerTeam.abbr}도 미래 자산 밸류를 확실히 챙겼습니다.`,
      },
    ],
    fanReactions: [
      {
        id: `fan-dtr-${seed}`,
        handle: buyerBeat.fanHandle,
        teamAbbr: buyerTeam.abbr,
        sentiment: 'hype',
        text: `와 #${pickNumber} 픽으로 바로 올라갔다!! 우리 단장님 드래프트 밤 제대로 일하네 🔥🔥`,
        likes: 2800 + (seed % 2600),
      },
    ],
    read: false,
  };

  const social: InsiderSocialPost = {
    id: `soc-draft-ai-tr-${draftYear}-p${pickNumber}-${buyerTeam.id}`,
    date,
    authorName: 'Shams Charania',
    handle: '@ShamsCharania',
    verified: true,
    tag: 'TRADE',
    text: `DRAFT NIGHT TRADE: The ${buyerTeam.name}(${buyerTeam.abbr}) are trading up to No. ${pickNumber} in a deal with the ${sellerTeam.name}(${sellerTeam.abbr})! ${sellerTeam.abbr} receives ${sellerReceives.join(' + ')}.`,
    teamIds: [buyerTeam.id, sellerTeam.id],
    playerIds: [],
    likes: 18400 + (seed % 11000),
    reposts: 6200 + (seed % 3400),
    replies: [],
  };

  return { articles: [art], socialPosts: [social], inboxMessages: [] };
}


