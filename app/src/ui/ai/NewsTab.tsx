import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  BadgeCheck,
  Bookmark,
  CheckCheck,
  Flame,
  Heart,
  MessageCircle,
  Newspaper,
  Radio,
  Repeat2,
  Search,
  Tv,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import type { NewsArticle, NewsCategory } from '../../types/game';
import { RumorBackchannelPanel } from './RumorBackchannelPanel';

type CategoryFilter = 'all' | NewsCategory | 'bookmarked';
type NewsSubTab = 'newsroom' | 'rumor_backchannel';

function categoryMeta(cat: NewsCategory): { label: string; cls: string } {
  switch (cat) {
    case 'breaking':
      return { label: '🔥 긴급 속보', cls: 'badge-red' };
    case 'game_recap':
      return { label: '🏀 빅매치·기록', cls: 'badge-sky' };
    case 'trade_grade':
      return { label: '🔁 트레이드 등급', cls: 'badge-amber' };
    case 'injury':
      return { label: '🏥 스타 부상', cls: 'badge-red' };
    case 'column':
      return { label: '📊 주간 칼럼', cls: 'badge-green' };
    case 'team_beat':
      return { label: '📰 구단 전담', cls: 'badge-sky' };
  }
}

function stanceBadge(stance: 'praise' | 'critical' | 'hot_take' | 'analytical'): {
  label: string;
  cls: string;
} {
  switch (stance) {
    case 'praise':
      return { label: '호평 (PRAISE)', cls: 'badge-green' };
    case 'critical':
      return { label: '비판 (CRITICAL)', cls: 'badge-red' };
    case 'hot_take':
      return { label: '뜨거운 논쟁 (HOT TAKE)', cls: 'badge-amber' };
    default:
      return { label: '심층 분석 (ANALYSIS)', cls: 'badge-sky' };
  }
}

function gradeColor(grade: string): string {
  if (grade.startsWith('A')) return '#4ade80';
  if (grade.startsWith('B')) return '#38bdf8';
  if (grade.startsWith('C')) return '#fdb927';
  return '#fb7185';
}

function socialTagBadge(tag: 'BREAKING' | 'INJURY' | 'TRADE' | 'STATS' | 'BUZZ'): string {
  if (tag === 'BREAKING' || tag === 'INJURY') return 'badge-red';
  if (tag === 'TRADE') return 'badge-amber';
  if (tag === 'STATS') return 'badge-sky';
  return 'badge-muted';
}

export function NewsTab() {
  const {
    season,
    teams,
    userTeamId,
    newsFeed,
    rumorBackchannel,
    markNewsArticleRead,
    toggleBookmarkNewsArticle,
    markAllNewsRead,
    openPlayerProfile,
    openTradeWithTeam,
  } = useGameStore();

  const [newsSubTab, setNewsSubTab] = useState<NewsSubTab>('newsroom');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const userTeam = userTeamId ? teamMap.get(userTeamId) ?? null : null;

  const unreadCount = useMemo(
    () => newsFeed.articles.filter((a) => !a.read).length,
    [newsFeed.articles]
  );

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return newsFeed.articles.filter((a) => {
      if (catFilter === 'bookmarked' && !a.bookmarked) return false;
      if (catFilter !== 'all' && catFilter !== 'bookmarked' && a.category !== catFilter) return false;
      if (teamFilter === 'MY' && userTeamId && !a.teamIds.includes(userTeamId)) return false;
      if (teamFilter !== 'ALL' && teamFilter !== 'MY' && !a.teamIds.includes(teamFilter)) return false;
      if (q) {
        const hay = `${a.headline} ${a.subheadline} ${a.body} ${a.author} ${a.outlet} ${a.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [newsFeed.articles, catFilter, teamFilter, userTeamId, query]);

  const activeArticle: NewsArticle | null = useMemo(() => {
    if (selectedId) {
      const found = filteredArticles.find((a) => a.id === selectedId);
      if (found) return found;
    }
    return filteredArticles[0] ?? null;
  }, [filteredArticles, selectedId]);

  const filteredSocial = useMemo(() => {
    const q = query.trim().toLowerCase();
    return newsFeed.socialPosts
      .filter((s) => {
        if (teamFilter === 'MY' && userTeamId && !s.teamIds.includes(userTeamId)) return false;
        if (teamFilter !== 'ALL' && teamFilter !== 'MY' && !s.teamIds.includes(teamFilter)) return false;
        if (q && !`${s.text} ${s.authorName} ${s.handle}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 18);
  }, [newsFeed.socialPosts, teamFilter, userTeamId, query]);

  // Latest East & West Players of the Week
  const latestEastPotw = useMemo(
    () => newsFeed.potwHistory.find((p) => p.conference === 'East') ?? null,
    [newsFeed.potwHistory]
  );
  const latestWestPotw = useMemo(
    () => newsFeed.potwHistory.find((p) => p.conference === 'West') ?? null,
    [newsFeed.potwHistory]
  );

  const handleSelectArticle = (art: NewsArticle) => {
    setSelectedId(art.id);
    if (!art.read) {
      markNewsArticleRead(art.id);
    }
  };

  const tamperingRisk = rumorBackchannel?.tamperingRiskScore ?? 12;

  return (
    <div id="nba-newsroom-tab" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Phase 38-A Top Sub-Tab Bar */}
      <div className="trade-subtabs">
        <div className="trade-subtab-group">
          <button
            id="subtab-news-main"
            className={`trade-subtab-btn ${newsSubTab === 'newsroom' ? 'active' : ''}`}
            onClick={() => setNewsSubTab('newsroom')}
          >
            <Newspaper size={14} />
            NBA 뉴스룸 & SNS 피드
            {unreadCount > 0 && <span className="badge badge-sky">{unreadCount}</span>}
          </button>
          <button
            id="subtab-news-rumor-backchannel"
            className={`trade-subtab-btn ${newsSubTab === 'rumor_backchannel' ? 'active' : ''}`}
            onClick={() => setNewsSubTab('rumor_backchannel')}
          >
            <Radio size={14} />
            루머 보드 & 에이전트 백채널
            <span className={`badge ${tamperingRisk >= 50 ? 'badge-red' : 'badge-amber'}`}>
              위험 {tamperingRisk}%
            </span>
          </button>
        </div>
      </div>

      {newsSubTab === 'rumor_backchannel' ? (
        <RumorBackchannelPanel />
      ) : (
      <>
      {/* Top Filter & Newsroom Header */}
      <div className="panel" style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}>
        <div
          className="panel-header"
          style={{
            flexWrap: 'wrap',
            gap: 10,
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.14), rgba(232, 23, 75, 0.1))',
          }}
        >
          <div>
            <h2 className="panel-title">
              <Newspaper size={17} color="#38bdf8" />
              {season} NBA 뉴스룸 (NEWSROOM · 미디어 &amp; X 인사이더)
              {unreadCount > 0 && <span className="badge badge-red">미열람 {unreadCount}</span>}
            </h2>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              샴즈(Shams) X 속보 · 방송국 패널 토론 · 30구단 전담 기사 · 트레이드 등급(A+~F) · 팬 커뮤니티 실시간 반응
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              id="select-news-team-filter"
              className="search-input"
              style={{ height: 32, fontSize: 12 }}
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
            >
              <option value="ALL">전 리그 ({teams.length}구단)</option>
              {userTeam && <option value="MY">우리 구단 관련 ({userTeam.abbr})</option>}
              {[...teams]
                .sort((a, b) => a.abbr.localeCompare(b.abbr))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.abbr} — {t.name}
                  </option>
                ))}
            </select>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: 9, color: 'var(--text-muted)' }} />
              <input
                id="input-news-search"
                className="search-input"
                style={{ paddingLeft: 28, width: 190 }}
                placeholder="기사 · 선수 · 기자 검색"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {unreadCount > 0 && (
              <button id="btn-news-mark-all-read" type="button" className="btn btn-sm" onClick={markAllNewsRead}>
                <CheckCheck size={13} />
                모두 읽음
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div
          className="panel-body"
          style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '10px 14px' }}
        >
          {(
            [
              { id: 'all', label: `전체 (${newsFeed.articles.length})` },
              { id: 'breaking', label: '🔥 긴급 속보' },
              { id: 'game_recap', label: '🏀 빅매치·기록' },
              { id: 'trade_grade', label: '🔁 트레이드 등급' },
              { id: 'injury', label: '🏥 스타 부상' },
              { id: 'column', label: '📊 주간 칼럼·POTW' },
              { id: 'team_beat', label: '📰 구단 전담' },
              { id: 'bookmarked', label: '⭐ 북마크' },
            ] as { id: CategoryFilter; label: string }[]
          ).map((c) => (
            <button
              key={c.id}
              id={`news-cat-${c.id}`}
              type="button"
              className={`btn btn-sm ${catFilter === c.id ? 'btn-primary' : ''}`}
              onClick={() => setCatFilter(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Layout: Left 65% Articles & Reader / Right 35% X Insider Feed & POTW */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.85fr) minmax(320px, 1fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* ================= LEFT COLUMN: FEATURED ARTICLE READER + ARTICLE FEED ================= */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {activeArticle ? (
            <article
              id="news-hero-article"
              className="panel"
              style={{
                borderColor:
                  activeArticle.importance === 'headline'
                    ? 'rgba(232, 23, 75, 0.55)'
                    : 'rgba(56, 189, 248, 0.4)',
                background: 'linear-gradient(180deg, rgba(17, 24, 39, 0.98), rgba(10, 14, 26, 0.98))',
              }}
            >
              <div
                className="panel-header"
                style={{
                  flexWrap: 'wrap',
                  gap: 8,
                  background:
                    activeArticle.importance === 'headline'
                      ? 'linear-gradient(135deg, rgba(232, 23, 75, 0.16), rgba(253, 185, 39, 0.08))'
                      : 'rgba(15, 23, 42, 0.85)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className={`badge ${categoryMeta(activeArticle.category).cls}`}>
                    {categoryMeta(activeArticle.category).label}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
                    {activeArticle.outlet}
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    · {activeArticle.author} · {activeArticle.date}
                  </span>
                </div>
                <button
                  id="btn-news-bookmark"
                  type="button"
                  className={`btn btn-sm ${activeArticle.bookmarked ? 'btn-sky' : ''}`}
                  onClick={() => toggleBookmarkNewsArticle(activeArticle.id)}
                >
                  <Bookmark size={12} fill={activeArticle.bookmarked ? 'currentColor' : 'none'} />
                  {activeArticle.bookmarked ? '북마크됨' : '북마크'}
                </button>
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <h1
                    style={{
                      margin: 0,
                      fontSize: 21,
                      lineHeight: 1.32,
                      fontWeight: 800,
                      color: '#f8fafc',
                    }}
                  >
                    {activeArticle.headline}
                  </h1>
                  <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 6 }}>
                    {activeArticle.subheadline}
                  </div>
                </div>

                {/* Trade Grades Cards if Trade Grade Article */}
                {activeArticle.tradeGrades && activeArticle.tradeGrades.length > 0 && (
                  <div
                    id="news-trade-grades-box"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {activeArticle.tradeGrades.map((g) => {
                      const t = teamMap.get(g.teamId);
                      return (
                        <div
                          key={g.teamId}
                          className="settings-card"
                          style={{
                            padding: '10px 12px',
                            borderColor: 'rgba(253, 185, 39, 0.4)',
                            background: 'rgba(15, 23, 42, 0.85)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span
                                className="team-monogram"
                                style={{
                                  width: 24,
                                  height: 24,
                                  fontSize: 10,
                                  background: t?.colors.primary ?? '#334155',
                                }}
                              >
                                {g.teamAbbr}
                              </span>
                              <strong style={{ fontSize: 13 }}>{g.teamAbbr} 평가</strong>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                              {g.summary}
                            </div>
                          </div>
                          <div
                            className="font-display"
                            style={{
                              fontSize: 30,
                              fontWeight: 800,
                              color: gradeColor(g.grade),
                              flexShrink: 0,
                            }}
                          >
                            {g.grade}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Full Article Body */}
                <div
                  style={{
                    fontSize: 13.5,
                    lineHeight: 1.7,
                    color: '#e2e8f0',
                    whiteSpace: 'pre-line',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(15, 23, 42, 0.6)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {activeArticle.body}
                </div>

                {/* Quick Interactive Links (Players / Teams) */}
                {(activeArticle.playerIds.length > 0 || activeArticle.teamIds.length > 0) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    {activeArticle.playerIds.map((pid) => {
                      let plName = '';
                      for (const t of teams) {
                        const found = t.players.find((p) => p.id === pid);
                        if (found) {
                          plName = `${found.name} (${t.abbr})`;
                          break;
                        }
                      }
                      if (!plName) return null;
                      return (
                        <button
                          key={pid}
                          type="button"
                          className="btn btn-sm btn-sky"
                          onClick={() => openPlayerProfile(pid)}
                        >
                          👤 {plName} 프로필
                        </button>
                      );
                    })}
                    {activeArticle.teamIds
                      .filter((tid) => tid !== userTeamId)
                      .slice(0, 2)
                      .map((tid) => {
                        const t = teamMap.get(tid);
                        if (!t) return null;
                        return (
                          <button
                            key={tid}
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openTradeWithTeam(tid)}
                          >
                            <ArrowLeftRight size={11} />
                            {t.abbr} 트레이드 타진
                          </button>
                        );
                      })}
                  </div>
                )}

                {/* TV Broadcast Panel Debate Box */}
                {activeArticle.panelComments.length > 0 && (
                  <div
                    id="news-panel-debate-box"
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(15, 23, 42, 0.8)',
                      border: '1px solid rgba(56, 189, 248, 0.3)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 800, color: '#38bdf8' }}>
                      <Tv size={14} />
                      TV 방송국 패널 토론 (INSIDE THE HARDWOOD · FIRST TAKE)
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 10 }}>
                      {activeArticle.panelComments.map((pc, idx) => {
                        const st = stanceBadge(pc.stance);
                        return (
                          <div
                            key={`${pc.panelistName}-${idx}`}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 8,
                              background: 'rgba(30, 41, 59, 0.65)',
                              border: '1px solid var(--border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <div>
                                <strong style={{ fontSize: 12, color: '#f8fafc' }}>{pc.panelistName}</strong>
                                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{pc.showName}</div>
                              </div>
                              <span className={`badge ${st.cls}`} style={{ fontSize: 9.5 }}>
                                {st.label}
                              </span>
                            </div>
                            <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.5, fontStyle: 'italic' }}>
                              &ldquo;{pc.quote}&rdquo;
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Fan Community Reactions Thread */}
                {activeArticle.fanReactions.length > 0 && (
                  <div
                    id="news-fan-reactions-box"
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(15, 23, 42, 0.72)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 800, color: '#fdb927' }}>
                      <MessageCircle size={14} />
                      팬 커뮤니티 실시간 반응 ({activeArticle.fanReactions.length})
                    </div>
                    {activeArticle.fanReactions.map((fr) => (
                      <div
                        key={fr.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          padding: '7px 10px',
                          borderRadius: 6,
                          background: 'rgba(30, 41, 59, 0.45)',
                          fontSize: 12,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ color: '#38bdf8' }}>{fr.handle}</strong>
                          {fr.teamAbbr && (
                            <span className="badge badge-muted" style={{ marginLeft: 5, fontSize: 9.5 }}>
                              {fr.teamAbbr}
                            </span>
                          )}
                          <span style={{ marginLeft: 8, color: '#e2e8f0' }}>{fr.text}</span>
                        </div>
                        <span
                          className="font-mono"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 11,
                            color: '#fb7185',
                            flexShrink: 0,
                          }}
                        >
                          <Heart size={11} />
                          {fr.likes.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ) : (
            <div className="panel" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
              선택한 필터 조건에 해당하는 기사가 아직 없습니다.
            </div>
          )}

          {/* Article List Feed */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <Flame size={15} color="#fdb927" />
                최신 리그 기사 목록 ({filteredArticles.length}건)
              </h3>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                기사를 클릭하면 상단 리더에 전문·패널 토론·팬 반응이 열립니다
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 460, overflowY: 'auto' }}>
              {filteredArticles.map((art) => {
                const isSelected = activeArticle?.id === art.id;
                const cm = categoryMeta(art.category);
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => handleSelectArticle(art)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: isSelected ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-elevated)',
                      border: isSelected
                        ? '1px solid rgba(56, 189, 248, 0.65)'
                        : '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={`badge ${cm.cls}`} style={{ fontSize: 9.5 }}>
                          {cm.label}
                        </span>
                        <span style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>{art.outlet}</span>
                        {!art.read && (
                          <span className="badge badge-red" style={{ fontSize: 9 }}>
                            NEW
                          </span>
                        )}
                      </div>
                      <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {art.date}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc' }}>{art.headline}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{art.subheadline}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ================= RIGHT COLUMN: LIVE X INSIDER FEED + POTW WIDGET ================= */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Live X / Insider Feed */}
          <div id="news-insider-x-feed" className="panel" style={{ borderColor: 'rgba(56, 189, 248, 0.38)' }}>
            <div
              className="panel-header"
              style={{
                background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.14), rgba(15, 23, 42, 0.9))',
              }}
            >
              <h3 className="panel-title">
                <Zap size={15} color="#38bdf8" />
                실시간 인사이더 피드 (X · LIVE WIRE)
              </h3>
              <span className="badge badge-sky font-mono">{filteredSocial.length}</span>
            </div>
            <div
              className="panel-body"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                maxHeight: 560,
                overflowY: 'auto',
              }}
            >
              {filteredSocial.map((post) => (
                <div
                  key={post.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 9,
                    background: 'rgba(15, 23, 42, 0.85)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                      <strong style={{ fontSize: 12.5, color: '#f8fafc' }}>{post.authorName}</strong>
                      {post.verified && <BadgeCheck size={13} color="#38bdf8" />}
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{post.handle}</span>
                    </div>
                    <span className={`badge ${socialTagBadge(post.tag)}`} style={{ fontSize: 9.5 }}>
                      {post.tag}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                    {post.text}
                  </div>
                  <div
                    className="font-mono"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 10.5,
                      color: 'var(--text-muted)',
                      paddingTop: 4,
                      borderTop: '1px solid rgba(148,163,184,0.12)',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Repeat2 size={11} color="#4ade80" />
                        {post.reposts.toLocaleString()}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Heart size={11} color="#fb7185" />
                        {post.likes.toLocaleString()}
                      </span>
                    </div>
                    <span>{post.date}</span>
                  </div>
                  {post.replies.length > 0 && (
                    <div
                      style={{
                        marginTop: 2,
                        padding: '6px 8px',
                        borderRadius: 6,
                        background: 'rgba(30, 41, 59, 0.5)',
                        fontSize: 11,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <strong style={{ color: '#38bdf8' }}>{post.replies[0].handle}:</strong>{' '}
                      {post.replies[0].text}
                    </div>
                  )}
                </div>
              ))}
              {filteredSocial.length === 0 && (
                <div style={{ textAlign: 'center', padding: 20, fontSize: 12, color: 'var(--text-muted)' }}>
                  필터 조건에 맞는 인사이더 속보가 없습니다.
                </div>
              )}
            </div>
          </div>

          {/* Player of the Week (East / West POTW) Widget */}
          <div id="news-potw-widget" className="panel" style={{ borderColor: 'rgba(253, 185, 39, 0.4)' }}>
            <div className="panel-header">
              <h3 className="panel-title">
                <Award size={15} color="#fdb927" />
                이주의 선수 (PLAYER OF THE WEEK)
              </h3>
            </div>
            <div className="panel-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[
                { label: 'EAST', entry: latestEastPotw, accent: '#38bdf8' },
                { label: 'WEST', entry: latestWestPotw, accent: '#fdb927' },
              ].map(({ label, entry, accent }) => (
                <div
                  key={label}
                  className="settings-card"
                  style={{
                    padding: '10px 10px',
                    background: 'rgba(15, 23, 42, 0.8)',
                    borderColor: entry ? accent : 'var(--border-subtle)',
                  }}
                >
                  <div style={{ fontSize: 10, fontWeight: 800, color: accent, marginBottom: 4 }}>
                    {label} POTW
                  </div>
                  {entry ? (
                    <>
                      <button
                        type="button"
                        className="player-link"
                        style={{ fontSize: 13, fontWeight: 800, textAlign: 'left' }}
                        onClick={() => openPlayerProfile(entry.playerId)}
                      >
                        {entry.name}
                      </button>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                        {entry.teamId} · {entry.weekDate}
                      </div>
                      <div className="font-mono" style={{ fontSize: 11, color: '#f8fafc', marginTop: 5 }}>
                        {entry.ppg} PTS · {entry.rpg} REB · {entry.apg} AST
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                      정규시즌 1주차 종료 후 발표
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
