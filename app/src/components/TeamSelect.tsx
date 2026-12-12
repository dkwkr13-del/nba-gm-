import { OpeningRoster } from './OpeningRoster';
import { openingChoices } from '../engine/openingRoster';
import { TeamLogo } from './TeamLogo';
import { useMemo, useState } from 'react';
import { FolderOpen, Search, Shield } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatMillionsShort, getCapTier, getOvrTier } from '../utils/format';

interface TeamSelectProps {
  onOpenLoadModal: () => void;
}

export function TeamSelect({ onOpenLoadModal }: TeamSelectProps) {
  const { teams, cba, saveMetas, selectTeam } = useGameStore();
  const [conf, setConf] = useState<'ALL' | 'East' | 'West'>('ALL');
  const [generated, setGenerated] = useState(false);
  const [camp, setCamp] = useState<string>();
  const chosen=teams.find(t=>t.id===camp);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return teams
      .filter((t) => (conf === 'ALL' ? true : t.conference === conf))
      .filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.abbr.toLowerCase().includes(q) ||
          t.players.some((p) => p.name.toLowerCase().includes(q))
      );
  }, [teams, conf, query]);

  return (
    <div className="select-shell">
      <div className="select-container">
        {chosen&&<OpeningRoster team={chosen} cba={cba} apply={id=>selectTeam(chosen.id,generated,id)} cancel={()=>setCamp(undefined)}/>}
        <header className="select-hero">
          <div>
            <div className="badge badge-sky" style={{ marginBottom: 10 }}>
              2026-27 PRESEASON · OCT 1, 2026 START
            </div>
            <h1 className="select-title">NBA GM 2026-27 · 통합판</h1>
            <p className="select-subtitle">
              30개 구단 · 2026-27 시즌 로스터와 계약 · 샐러리캡 $165.0M · 2027~2033년 지명권
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <button
              id="btn-open-load-from-select"
              className="btn btn-sky"
              onClick={onOpenLoadModal}
            >
              <FolderOpen size={15} />
              저장 파일 불러오기 ({saveMetas.length})
            </button>
          </div>
        </header>

        <section className="select-draft" aria-label="새 게임 드래프트 설정">
          <div>
            <strong>2027 드래프트</strong>
            <p>{generated ? '첫해부터 가상 선수로 시작합니다.' : '기본 후보 101명으로 시작하고 2028년부터 자동 생성합니다.'} 저장된 게임에는 영향을 주지 않습니다.</p>
          </div>
          <div className="filter-group" role="group" aria-label="첫 드래프트 후보">
            <button id="draft-class-default" className={'filter-btn' + (!generated ? ' active' : '')}
              aria-pressed={!generated} onClick={() => setGenerated(false)}>기본 명단 · 101명</button>
            <button id="draft-class-generated" className={'filter-btn' + (generated ? ' active' : '')}
              aria-pressed={generated} onClick={() => setGenerated(true)}>자동 생성 · 140명</button>
          </div>
        </section>
        <div className="select-controls">
          <div className="filter-group" role="group" aria-label="Conference filter">
            {(['ALL', 'East', 'West'] as const).map((c) => (
              <button
                key={c}
                id={`filter-conf-${c.toLowerCase()}`}
                className={`filter-btn ${conf === c ? 'active' : ''}`}
                onClick={() => setConf(c)}
              >
                {c === 'ALL' ? '전체 30팀' : c === 'East' ? '동부 컨퍼런스 (15)' : '서부 컨퍼런스 (15)'}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, color: 'var(--text-muted)', pointerEvents: 'none' }}
            />
            <input
              id="input-team-search"
              className="search-input"
              style={{ paddingLeft: 30 }}
              placeholder="팀명, 약어 또는 선수명 검색..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="team-grid">
          {filtered.map((team) => {
            const top3 = [...team.players]
              .filter((p) => !p.isTwoWay)
              .sort((a, b) => b.ovr - a.ovr)
              .slice(0, 3);
            const cap = getCapTier(team.payroll, cba);
            const ovrTier = getOvrTier(team.teamOvr);

            return (
              <button
                key={team.id}
                id={`select-team-${team.abbr.toLowerCase()}`}
                className="team-card"
                onClick={() => openingChoices(team) ? setCamp(team.id) : selectTeam(team.id, generated)}
              >
                <div
                  className="team-card-bar"
                  style={{
                    background: `linear-gradient(90deg, ${team.colors.primary}, ${team.colors.secondary})`,
                  }}
                />
                <div className="team-card-body">
                  <div className="team-card-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                      <div
                        className="team-monogram"
                        style={{ background: team.colors.primary }}
                      >
                        <TeamLogo abbr={team.abbr} />
                      </div>
                      <div>
                        <h2 className="team-card-name">{team.name}</h2>
                        <div className="team-card-div">
                          {team.conference} · {team.division}
                        </div>
                      </div>
                    </div>
                    <span className={`ovr-pill ovr-${ovrTier}`}>{team.teamOvr}</span>
                  </div>

                  <div className="team-card-stars">
                    {top3.map((p) => (
                      <span key={p.id} className="star-chip">
                        {p.name}
                        <span>{p.ovr}</span>
                      </span>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'nowrap', alignItems: 'center', minWidth: 0 }}>
                    <span className={`badge badge-${cap.tone}`} style={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                      {formatMillionsShort(team.payroll)} · {cap.label}
                    </span>
                    <span
                      className="badge badge-muted"
                      style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}
                      title={team.gm.direction}
                    >
                      {team.gm.direction}
                    </span>
                  </div>

                  <div className="team-card-meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Shield size={12} />
                      HC {team.coach.name}
                    </span>
                    <span>GM {team.gm.name}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
