import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FastForward,
  Globe,
  Play,
  PlusCircle,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  EXPANSION_FRANCHISE_PRESETS,
  MAX_LEAGUE_TEAMS,
  MIN_LEAGUE_TEAMS,
  buildCustomFranchiseBlueprint,
  computeConferenceRealignment,
  getAvailableExpansionPool,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';
import type { ContractionMode, ExpansionFranchiseBlueprint } from '../../types/game';
import { formatMillions, formatMillionsShort } from '../../utils/format';

export function ExpansionCenterModal() {
  const {
    teams,
    cba,
    userTeamId,
    expansionDraft,
    expansionModalOpen,
    lastContractionSummary,
    setExpansionModalOpen,
    startExpansionDraft,
    toggleUserProtectedPlayer,
    autoFillUserProtectionList,
    lockProtectionListsAndStartDraft,
    makeExpansionDraftPick,
    simNextExpansionPick,
    simAllExpansionDraft,
    finalizeExpansionDraft,
    cancelExpansionDraft,
    executeContraction,
  } = useGameStore();

  const [mode, setMode] = useState<'expand' | 'contract'>('expand');
  const [selectedPresets, setSelectedPresets] = useState<string[]>(() => {
    const existing = new Set(teams.map((t) => t.id));
    const defaults: string[] = [];
    if (!existing.has('SEA')) defaults.push('SEA');
    if (!existing.has('LVA')) defaults.push('LVA');
    return defaults;
  });
  const [customFranchises, setCustomFranchises] = useState<ExpansionFranchiseBlueprint[]>([]);
  const [preferredShiftId, setPreferredShiftId] = useState<string>('MIN');
  const [takeOverTeamId, setTakeOverTeamId] = useState<string>('');

  // Custom franchise builder inputs
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customAbbr, setCustomAbbr] = useState('');
  const [customCity, setCustomCity] = useState('');
  const [customConf, setCustomConf] = useState<'East' | 'West'>('East');
  const [customColor, setCustomColor] = useState('#0ea5e9');

  // Draft pool filters
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [poolSearch, setPoolSearch] = useState('');

  // Contraction inputs
  const [contractIds, setContractIds] = useState<string[]>([]);
  const [contractionMode, setContractionMode] = useState<ContractionMode>('dispersal_draft');

  const existingIds = useMemo(() => new Set(teams.map((t) => t.id)), [teams]);
  const eastCount = useMemo(() => teams.filter((t) => t.conference === 'East').length, [teams]);
  const westCount = useMemo(() => teams.filter((t) => t.conference === 'West').length, [teams]);

  const activeNewFranchises = useMemo(() => {
    const presets = EXPANSION_FRANCHISE_PRESETS.filter(
      (p) => selectedPresets.includes(p.id) && !existingIds.has(p.id)
    );
    const customs = customFranchises.filter((c) => !existingIds.has(c.id));
    return [...presets, ...customs];
  }, [selectedPresets, customFranchises, existingIds]);

  const previewRealignment = useMemo(
    () =>
      computeConferenceRealignment(
        teams,
        activeNewFranchises,
        [],
        preferredShiftId || null
      ),
    [teams, activeNewFranchises, preferredShiftId]
  );

  const contractionRealignment = useMemo(
    () => computeConferenceRealignment(teams, [], contractIds),
    [teams, contractIds]
  );

  const availablePool = useMemo(() => {
    if (!expansionDraft || expansionDraft.stage !== 'draft') return [];
    const raw = getAvailableExpansionPool(teams, expansionDraft);
    return raw.filter((c) => {
      if (posFilter !== 'ALL' && !c.player.pos.includes(posFilter)) return false;
      if (poolSearch.trim()) {
        const q = poolSearch.trim().toLowerCase();
        return (
          c.player.name.toLowerCase().includes(q) ||
          c.fromTeamAbbr.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [teams, expansionDraft, posFilter, poolSearch]);

  if (!expansionModalOpen) return null;

  const userTeam = teams.find((t) => t.id === userTeamId) ?? null;
  const maxAddable = Math.max(0, MAX_LEAGUE_TEAMS - teams.length);
  const maxRemovable = Math.max(0, teams.length - MIN_LEAGUE_TEAMS);

  const projectedEast =
    eastCount +
    activeNewFranchises.filter((f) => f.conference === 'East').length +
    previewRealignment.filter((m) => m.toConference === 'East').length -
    previewRealignment.filter((m) => m.fromConference === 'East').length;
  const projectedWest =
    westCount +
    activeNewFranchises.filter((f) => f.conference === 'West').length +
    previewRealignment.filter((m) => m.toConference === 'West').length -
    previewRealignment.filter((m) => m.fromConference === 'West').length;

  const togglePreset = (id: string) => {
    if (existingIds.has(id)) return;
    setSelectedPresets((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length + customFranchises.length >= Math.min(2, maxAddable)) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleAddCustom = () => {
    if (!customName.trim() || !customAbbr.trim()) return;
    const allUsed = new Set([...existingIds, ...selectedPresets, ...customFranchises.map((c) => c.id)]);
    const bp = buildCustomFranchiseBlueprint(
      {
        name: customName,
        abbr: customAbbr,
        city: customCity || customName.split(' ')[0],
        conference: customConf,
        primaryColor: customColor,
        secondaryColor: '#fdb927',
      },
      allUsed
    );
    setCustomFranchises((prev) => [...prev, bp]);
    setCustomName('');
    setCustomAbbr('');
    setCustomCity('');
    setShowCustomForm(false);
  };

  const handleApplyOfficial32 = () => {
    const next: string[] = [];
    if (!existingIds.has('SEA')) next.push('SEA');
    if (!existingIds.has('LVA')) next.push('LVA');
    setSelectedPresets(next);
    setCustomFranchises([]);
    setPreferredShiftId('MIN');
  };

  const onClockTeamId =
    expansionDraft && expansionDraft.stage === 'draft'
      ? expansionDraft.draftOrder[expansionDraft.currentPickIdx]
      : null;
  const onClockFranchise = expansionDraft?.newFranchises.find((f) => f.id === onClockTeamId) ?? null;
  const isUserOnClock = Boolean(
    expansionDraft &&
      expansionDraft.stage === 'draft' &&
      expansionDraft.takeOverTeamId &&
      onClockTeamId === expansionDraft.takeOverTeamId
  );

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1300 }}
      onClick={() => {
        if (!expansionDraft) setExpansionModalOpen(false);
      }}
    >
      <div
        id="expansion-center-modal"
        className="modal-card modal-card-wide"
        style={{
          width: 'min(1160px, 96vw)',
          maxWidth: 1160,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="panel-header"
          style={{
            background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.16), rgba(253, 185, 39, 0.12))',
            borderBottom: '1px solid rgba(56, 189, 248, 0.3)',
            padding: '14px 18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Globe size={18} color="#38bdf8" />
            <h2 className="panel-title" style={{ fontSize: 16 }}>
              NBA 리그 확장 · 축소 & 확장 드래프트 센터
            </h2>
            <span className="badge badge-sky font-mono">
              현재 {teams.length}구단 (동부 {eastCount} · 서부 {westCount})
            </span>
            <span className="badge badge-muted font-mono">
              지원 범위 {MIN_LEAGUE_TEAMS}~{MAX_LEAGUE_TEAMS}구단
            </span>
          </div>
          <button
            id="btn-close-expansion-modal"
            className="btn btn-sm"
            onClick={() => setExpansionModalOpen(false)}
          >
            <X size={14} /> 닫기
          </button>
        </div>

        {/* Mode Switcher (only when no active expansion draft) */}
        {!expansionDraft && (
          <div
            style={{
              display: 'flex',
              gap: 8,
              padding: '10px 18px',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'rgba(15, 23, 42, 0.55)',
            }}
          >
            <button
              id="tab-expansion-expand"
              className={`btn btn-sm ${mode === 'expand' ? 'btn-primary' : ''}`}
              onClick={() => setMode('expand')}
            >
              <PlusCircle size={14} /> 리그 확장 & 확장 드래프트 (최대 {MAX_LEAGUE_TEAMS}구단)
            </button>
            <button
              id="tab-expansion-contract"
              className={`btn btn-sm ${mode === 'contract' ? 'btn-primary' : ''}`}
              onClick={() => setMode('contract')}
            >
              <Trash2 size={14} /> 리그 축소 & 해산 드래프트 (최소 {MIN_LEAGUE_TEAMS}구단)
            </button>
          </div>
        )}

        {/* Body */}
        <div style={{ padding: '16px 18px', overflowY: 'auto', flex: 1 }}>
          {/* ================= EXPANSION STEP 1: SETUP ================= */}
          {!expansionDraft && mode === 'expand' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Official 32-Team Quick Banner */}
              <div
                className="settings-card"
                style={{
                  borderColor: 'rgba(253, 185, 39, 0.45)',
                  background: 'linear-gradient(135deg, rgba(0, 101, 58, 0.18), rgba(200, 16, 46, 0.14))',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14, color: '#fdb927' }}>
                    <Sparkles size={16} />
                    NBA 공식 32구단 확장 프로젝트 (시애틀 슈퍼소닉스 + 라스베이거스 아웃로스)
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    기존 구단 8인 보호 명단 제출 → 신생 구단 14인 확장 드래프트 → 컨퍼런스 자동 재편(16E/16W)까지 원스톱으로 진행합니다. 향후 34~36구단 추가 확장도 가능합니다.
                  </div>
                </div>
                {(!existingIds.has('SEA') || !existingIds.has('LVA')) && maxAddable > 0 && (
                  <button
                    id="btn-preset-official-32"
                    className="btn btn-sm btn-primary"
                    onClick={handleApplyOfficial32}
                  >
                    ⚡ 공식 32구단 (SEA + LVA) 선택
                  </button>
                )}
              </div>

              {maxAddable === 0 ? (
                <div className="settings-card" style={{ textAlign: 'center', padding: 24, color: '#fbbf24' }}>
                  현재 리그가 최대 구단 수({MAX_LEAGUE_TEAMS}구단)에 도달했습니다. 추가 확장을 원하시면 먼저 리그 축소 탭에서 구단을 정리해 주세요.
                </div>
              ) : (
                <>
                  {/* Preset Franchise Cards */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <strong style={{ fontSize: 13.5 }}>
                        1. 창단할 신생 구단 선택 (1회 최대 2구단 · 현재 선택 {activeNewFranchises.length}개)
                      </strong>
                      <button
                        id="btn-toggle-custom-franchise"
                        className="btn btn-sm btn-sky"
                        onClick={() => setShowCustomForm((v) => !v)}
                      >
                        <Building2 size={13} />
                        {showCustomForm ? '커스텀 폼 닫기' : '+ 커스텀 신생 구단 직접 만들기'}
                      </button>
                    </div>

                    {showCustomForm && (
                      <div
                        className="settings-card"
                        style={{
                          marginBottom: 12,
                          borderColor: 'rgba(56, 189, 248, 0.45)',
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                          gap: 10,
                          alignItems: 'end',
                        }}
                      >
                        <label className="god-field">
                          <span>구단명 (예: 몬트리올 로열스)</span>
                          <input
                            id="input-custom-team-name"
                            className="search-input"
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder="몬트리올 로열스"
                          />
                        </label>
                        <label className="god-field">
                          <span>3자리 약어 (예: MTL)</span>
                          <input
                            id="input-custom-team-abbr"
                            className="search-input font-mono"
                            maxLength={3}
                            value={customAbbr}
                            onChange={(e) => setCustomAbbr(e.target.value.toUpperCase())}
                            placeholder="MTL"
                          />
                        </label>
                        <label className="god-field">
                          <span>연고 도시</span>
                          <input
                            className="search-input"
                            value={customCity}
                            onChange={(e) => setCustomCity(e.target.value)}
                            placeholder="Montreal"
                          />
                        </label>
                        <label className="god-field">
                          <span>컨퍼런스</span>
                          <select
                            className="search-input"
                            value={customConf}
                            onChange={(e) => setCustomConf(e.target.value as 'East' | 'West')}
                          >
                            <option value="East">동부 (East)</option>
                            <option value="West">서부 (West)</option>
                          </select>
                        </label>
                        <label className="god-field">
                          <span>팀 메인 컬러</span>
                          <input
                            type="color"
                            value={customColor}
                            onChange={(e) => setCustomColor(e.target.value)}
                            style={{ width: '100%', height: 34, borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'transparent' }}
                          />
                        </label>
                        <button
                          id="btn-add-custom-franchise"
                          className="btn btn-sm btn-primary"
                          disabled={!customName.trim() || !customAbbr.trim()}
                          onClick={handleAddCustom}
                        >
                          커스텀 구단 추가
                        </button>
                      </div>
                    )}

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                        gap: 10,
                      }}
                    >
                      {[...EXPANSION_FRANCHISE_PRESETS, ...customFranchises].map((f) => {
                        const alreadyInLeague = existingIds.has(f.id);
                        const isSelected = activeNewFranchises.some((x) => x.id === f.id);
                        return (
                          <div
                            key={f.id}
                            id={`expansion-card-${f.id}`}
                            onClick={() => {
                              if (f.isPreset) togglePreset(f.id);
                              else setCustomFranchises((prev) => prev.filter((x) => x.id !== f.id));
                            }}
                            style={{
                              padding: '12px 14px',
                              borderRadius: 10,
                              cursor: alreadyInLeague ? 'not-allowed' : 'pointer',
                              opacity: alreadyInLeague ? 0.5 : 1,
                              background: isSelected
                                ? `linear-gradient(145deg, ${f.colors.primary}2e, rgba(17, 24, 39, 0.92))`
                                : 'var(--bg-elevated)',
                              border: `1.5px solid ${
                                isSelected ? f.colors.secondary : 'var(--border-subtle)'
                              }`,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span
                                  className="team-monogram"
                                  style={{
                                    width: 30,
                                    height: 30,
                                    fontSize: 11,
                                    background: f.colors.primary,
                                    border: `1.5px solid ${f.colors.secondary}`,
                                  }}
                                >
                                  {f.abbr}
                                </span>
                                <div>
                                  <div style={{ fontWeight: 800, fontSize: 13.5 }}>{f.name}</div>
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                    {f.conference === 'East' ? '동부' : '서부'} · {f.division} · {f.arena}
                                  </div>
                                </div>
                              </div>
                              {alreadyInLeague ? (
                                <span className="badge badge-green">참가 중</span>
                              ) : isSelected ? (
                                <span className="badge badge-amber">선택됨</span>
                              ) : (
                                <span className="badge badge-muted">후보</span>
                              )}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                              {f.description}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Realignment & GM Takeover Preview */}
                  {activeNewFranchises.length > 0 && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                        gap: 12,
                      }}
                    >
                      {/* Conference Realignment Preview */}
                      <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: 13.5, color: '#38bdf8' }}>
                            2. 컨퍼런스 · 디비전 자동 재편 미리보기
                          </strong>
                          <span className="badge badge-sky font-mono">
                            {teams.length} → {teams.length + activeNewFranchises.length}구단
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          재편 후 균형:{' '}
                          <strong style={{ color: '#4ade80' }}>
                            동부 {projectedEast}구단 · 서부 {projectedWest}구단
                          </strong>
                        </div>
                        {previewRealignment.length > 0 ? (
                          <>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {previewRealignment.map((m) => (
                                <div
                                  key={m.teamId}
                                  style={{
                                    padding: '8px 10px',
                                    borderRadius: 8,
                                    background: 'rgba(56, 189, 248, 0.1)',
                                    border: '1px solid rgba(56, 189, 248, 0.35)',
                                    fontSize: 12,
                                  }}
                                >
                                  <strong>
                                    {m.teamName} ({m.teamAbbr})
                                  </strong>
                                  : {m.fromConference}({m.fromDivision}) →{' '}
                                  <strong style={{ color: '#fdb927' }}>
                                    {m.toConference}({m.toDivision})
                                  </strong>
                                </div>
                              ))}
                            </div>
                            <label className="god-field" style={{ marginTop: 4 }}>
                              <span>동부 이동 우선 구단 지정 (선택)</span>
                              <select
                                id="select-realignment-team"
                                className="search-input"
                                value={preferredShiftId}
                                onChange={(e) => setPreferredShiftId(e.target.value)}
                              >
                                <option value="MIN">미네소타 팀버울브스 (MIN) — 현실 최유력</option>
                                <option value="MEM">멤피스 그리즐리스 (MEM)</option>
                                <option value="NOP">뉴올리언스 펠리컨스 (NOP)</option>
                                <option value="">자동 지리 기준</option>
                              </select>
                            </label>
                          </>
                        ) : (
                          <div style={{ fontSize: 12, color: '#4ade80' }}>
                            컨퍼런스 균형이 유지되어 기존 구단 이동이 필요하지 않습니다.
                          </div>
                        )}
                      </div>

                      {/* GM Role Choice */}
                      <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <strong style={{ fontSize: 13.5, color: '#fdb927' }}>
                          3. 확장 드래프트 GM 지휘 구단 선택
                        </strong>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                          현재 구단의 <strong>8인 보호 명단</strong>을 방어할 수도 있고, 신생 구단의 초대 단장으로 부임해 <strong>확장 드래프트에서 직접 선수를 지명</strong>할 수도 있습니다.
                        </div>
                        <select
                          id="select-expansion-takeover"
                          className="search-input"
                          value={takeOverTeamId}
                          onChange={(e) => setTakeOverTeamId(e.target.value)}
                        >
                          <option value="">
                            기존 구단 유지 ({userTeam?.name ?? userTeamId}) — 8인 보호 명단 제출
                          </option>
                          {activeNewFranchises.map((f) => (
                            <option key={f.id} value={f.id}>
                              신생 구단 초대 GM 부임: {f.name} ({f.abbr}) — 확장 드래프트 직접 지명!
                            </option>
                          ))}
                        </select>
                        <div style={{ marginTop: 'auto', paddingTop: 8 }}>
                          <button
                            id="btn-start-expansion-protection"
                            className="btn btn-primary"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() =>
                              startExpansionDraft(
                                activeNewFranchises,
                                previewRealignment,
                                takeOverTeamId || null
                              )
                            }
                          >
                            8인 보호 명단 단계로 이동 <ArrowRight size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ================= EXPANSION STEP 2: 8-MAN PROTECTION LIST ================= */}
          {expansionDraft && expansionDraft.stage === 'protect' && userTeam && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                className="settings-card"
                style={{
                  borderColor: 'rgba(253, 185, 39, 0.5)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14.5 }}>
                    <Shield size={16} color="#fdb927" />
                    STEP 1 / 2 — {userTeam.name} ({userTeam.abbr}) 8인 보호 명단 제출
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    최대 <strong>{expansionDraft.maxProtectedPerTeam}명</strong>까지 보호할 수 있습니다. 미보호(노출) 선수 중 구단당 최대{' '}
                    <strong>{expansionDraft.maxLossesPerExistingTeam}명</strong>만 확장 드래프트로 지명될 수 있으며, 투웨이 선수는 자동 제외됩니다.
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span
                    className={`badge font-mono ${
                      (expansionDraft.protectionLists[userTeam.id]?.length ?? 0) === expansionDraft.maxProtectedPerTeam
                        ? 'badge-green'
                        : 'badge-amber'
                    }`}
                  >
                    보호됨: {expansionDraft.protectionLists[userTeam.id]?.length ?? 0} / {expansionDraft.maxProtectedPerTeam}명
                  </span>
                  <button
                    id="btn-auto-protect-8"
                    className="btn btn-sm btn-sky"
                    onClick={autoFillUserProtectionList}
                  >
                    AI 추천 8인 자동 보호
                  </button>
                  <button className="btn btn-sm" onClick={cancelExpansionDraft}>
                    취소
                  </button>
                  <button
                    id="btn-lock-protection-start-draft"
                    className="btn btn-sm btn-primary"
                    onClick={lockProtectionListsAndStartDraft}
                  >
                    보호 명단 확정 & 드래프트 시작 <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              <div className="table-wrap" style={{ maxHeight: '52vh', overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>보호 상태</th>
                      <th>선수명</th>
                      <th>포지션</th>
                      <th>나이</th>
                      <th>OVR</th>
                      <th>연봉</th>
                      <th>계약</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...userTeam.players]
                      .filter((p) => !p.isTwoWay)
                      .sort((a, b) => b.ovr - a.ovr)
                      .map((p) => {
                        const isProtected = (expansionDraft.protectionLists[userTeam.id] ?? []).includes(p.id);
                        return (
                          <tr
                            key={p.id}
                            onClick={() => toggleUserProtectedPlayer(p.id)}
                            style={{
                              cursor: 'pointer',
                              background: isProtected ? 'rgba(74, 222, 128, 0.08)' : 'rgba(232, 23, 75, 0.06)',
                            }}
                          >
                            <td>
                              <span className={`badge ${isProtected ? 'badge-green' : 'badge-red'}`}>
                                {isProtected ? '🛡️ 보호됨' : '⚠️ 노출됨'}
                              </span>
                            </td>
                            <td>
                              <strong>{p.name}</strong>
                            </td>
                            <td className="font-mono">{p.pos}</td>
                            <td className="font-mono">{p.age}</td>
                            <td className="font-mono" style={{ fontWeight: 700, color: p.ovr >= 85 ? '#fdb927' : 'var(--text-primary)' }}>
                              {p.ovr}
                            </td>
                            <td className="font-mono">{formatMillionsShort(p.salary)}</td>
                            <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.contract}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= EXPANSION STEP 3: LIVE EXPANSION DRAFT ================= */}
          {expansionDraft && (expansionDraft.stage === 'draft' || expansionDraft.stage === 'complete') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Top On-The-Clock / Completion Banner */}
              <div
                className="settings-card"
                style={{
                  borderColor:
                    expansionDraft.stage === 'complete'
                      ? 'rgba(74, 222, 128, 0.6)'
                      : 'rgba(56, 189, 248, 0.55)',
                  background:
                    expansionDraft.stage === 'complete'
                      ? 'rgba(74, 222, 128, 0.1)'
                      : 'rgba(14, 165, 233, 0.1)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                {expansionDraft.stage === 'draft' ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {onClockFranchise && (
                        <span
                          className="team-monogram"
                          style={{
                            width: 36,
                            height: 36,
                            fontSize: 12,
                            background: onClockFranchise.colors.primary,
                            border: `2px solid ${onClockFranchise.colors.secondary}`,
                          }}
                        >
                          {onClockFranchise.abbr}
                        </span>
                      )}
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 14.5 }}>
                          ON THE CLOCK — #{expansionDraft.currentPickIdx + 1} / {expansionDraft.draftOrder.length}픽 (
                          {onClockFranchise?.name})
                          {isUserOnClock && (
                            <span className="badge badge-amber" style={{ marginLeft: 8 }}>
                              내 차례 · 아래 선수 클릭 지명
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          남은 지명 가능 노출 선수: {availablePool.length}명 · 기존 구단당 최대 손실 {expansionDraft.maxLossesPerExistingTeam}명
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        id="btn-sim-next-expansion-pick"
                        className="btn btn-sm btn-sky"
                        onClick={simNextExpansionPick}
                      >
                        <Play size={13} /> 1픽 AI 진행
                      </button>
                      <button
                        id="btn-sim-all-expansion-draft"
                        className="btn btn-sm btn-primary"
                        onClick={simAllExpansionDraft}
                      >
                        <FastForward size={13} /> 확장 드래프트 전체 자동 완료
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CheckCircle2 size={20} color="#4ade80" />
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 15, color: '#4ade80' }}>
                          확장 드래프트 완료! (총 {expansionDraft.selections.length}명 지명)
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          최종 확정 시 {teams.length + expansionDraft.newFranchises.length}구단 체제가 출범하며 컨퍼런스 재편 및 일정이 자동 반영됩니다.
                        </div>
                      </div>
                    </div>
                    <button
                      id="btn-finalize-expansion-league"
                      className="btn btn-primary"
                      onClick={finalizeExpansionDraft}
                    >
                      🏀 {teams.length + expansionDraft.newFranchises.length}구단 리그 공식 출범 확정
                    </button>
                  </>
                )}
              </div>

              {/* New Franchise Roster Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${Math.min(2, expansionDraft.newFranchises.length)}, minmax(0, 1fr))`,
                  gap: 12,
                }}
              >
                {expansionDraft.newFranchises.map((f) => {
                  const picks = expansionDraft.selections.filter((s) => s.expansionTeamId === f.id);
                  const payroll = picks.reduce((s, p) => s + p.salary, 0);
                  const avgOvr =
                    picks.length > 0
                      ? Math.round(picks.reduce((s, p) => s + p.ovr, 0) / picks.length)
                      : 0;
                  return (
                    <div
                      key={f.id}
                      className="settings-card"
                      style={{
                        borderColor: `${f.colors.secondary}66`,
                        background: `linear-gradient(155deg, ${f.colors.primary}22, var(--bg-elevated))`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 28, height: 28, fontSize: 10, background: f.colors.primary }}
                          >
                            {f.abbr}
                          </span>
                          <strong>{f.name}</strong>
                          <span className="badge badge-muted font-mono">
                            {picks.length}/{expansionDraft.picksPerExpansionTeam}명
                          </span>
                        </div>
                        <span className="font-mono" style={{ fontSize: 11.5, color: payroll > cba.salaryCap ? '#fb7185' : '#4ade80' }}>
                          페이롤 {formatMillions(payroll)} · 평균 OVR {avgOvr}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 150, overflowY: 'auto' }}>
                        {picks.length === 0 ? (
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>지명 대기 중...</span>
                        ) : (
                          picks.map((p) => (
                            <span
                              key={p.pickNumber}
                              className="badge"
                              style={{
                                background: 'rgba(15, 23, 42, 0.75)',
                                border: '1px solid var(--border-subtle)',
                                fontSize: 11,
                              }}
                            >
                              #{p.pickNumber} {p.playerName} ({p.pos} · {p.ovr} · {p.fromTeamAbbr})
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Exposed Player Pool Table (during draft) */}
              {expansionDraft.stage === 'draft' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13 }}>노출 선수 풀 (Exposed Pool · OVR순)</strong>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {['ALL', 'PG', 'SG', 'SF', 'PF', 'C'].map((pos) => (
                        <button
                          key={pos}
                          className={`btn btn-sm ${posFilter === pos ? 'btn-sky' : ''}`}
                          onClick={() => setPosFilter(pos)}
                        >
                          {pos}
                        </button>
                      ))}
                      <input
                        className="search-input"
                        style={{ width: 160 }}
                        placeholder="선수명 / 팀 약어 검색"
                        value={poolSearch}
                        onChange={(e) => setPoolSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>원소속</th>
                          <th>선수명</th>
                          <th>포지션</th>
                          <th>나이</th>
                          <th>OVR</th>
                          <th>연봉</th>
                          <th>계약</th>
                          <th>지명</th>
                        </tr>
                      </thead>
                      <tbody>
                        {availablePool.slice(0, 60).map((cand) => (
                          <tr key={cand.player.id}>
                            <td className="font-mono" style={{ fontWeight: 700 }}>{cand.fromTeamAbbr}</td>
                            <td><strong>{cand.player.name}</strong></td>
                            <td className="font-mono">{cand.player.pos}</td>
                            <td className="font-mono">{cand.player.age}</td>
                            <td className="font-mono" style={{ color: cand.player.ovr >= 80 ? '#fdb927' : 'var(--text-primary)', fontWeight: 700 }}>
                              {cand.player.ovr}
                            </td>
                            <td className="font-mono">{formatMillionsShort(cand.player.salary)}</td>
                            <td style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{cand.player.contract}</td>
                            <td>
                              <button
                                className="btn btn-sm btn-primary"
                                onClick={() => makeExpansionDraftPick(cand.player.id)}
                              >
                                지명
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= MODE 2: LEAGUE CONTRACTION ================= */}
          {!expansionDraft && mode === 'contract' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="settings-card" style={{ borderColor: 'rgba(232, 23, 75, 0.45)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong style={{ fontSize: 14, color: '#fb7185' }}>
                      리그 축소 & 해산 드래프트 (최소 {MIN_LEAGUE_TEAMS}구단까지 축소 가능)
                    </strong>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                      해산할 AI 구단을 선택하면 소속 선수들을 역순위 해산 드래프트로 재배정하거나 FA 시장으로 일괄 방출하고, 동/서부 컨퍼런스를 자동 재편합니다.
                    </div>
                  </div>
                  <span className="badge badge-red font-mono">
                    축소 가능: 최대 {maxRemovable}구단 · 선택 {contractIds.length}구단
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>해산 구단 선수 처리 방식:</span>
                <button
                  id="btn-contraction-mode-dispersal"
                  className={`btn btn-sm ${contractionMode === 'dispersal_draft' ? 'btn-sky' : ''}`}
                  onClick={() => setContractionMode('dispersal_draft')}
                >
                  <Users size={13} /> 역순위 해산 드래프트 (Dispersal Draft)
                </button>
                <button
                  id="btn-contraction-mode-fa"
                  className={`btn btn-sm ${contractionMode === 'fa_release' ? 'btn-sky' : ''}`}
                  onClick={() => setContractionMode('fa_release')}
                >
                  FA 시장 전원 방출
                </button>
              </div>

              {/* Team Picker Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
                  gap: 8,
                  maxHeight: 270,
                  overflowY: 'auto',
                  padding: 4,
                }}
              >
                {teams.map((t) => {
                  const isUser = t.id === userTeamId;
                  const isPicked = contractIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      id={`contract-team-${t.id}`}
                      disabled={isUser || maxRemovable === 0}
                      onClick={() => {
                        setContractIds((prev) =>
                          prev.includes(t.id)
                            ? prev.filter((x) => x !== t.id)
                            : prev.length < Math.min(2, maxRemovable)
                              ? [...prev, t.id]
                              : [...prev.slice(1), t.id]
                        );
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: isPicked ? 'rgba(232, 23, 75, 0.2)' : 'var(--bg-elevated)',
                        border: `1.5px solid ${isPicked ? '#e8174b' : 'var(--border-subtle)'}`,
                        color: 'var(--text-primary)',
                        opacity: isUser ? 0.45 : 1,
                        cursor: isUser ? 'not-allowed' : 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          className="team-monogram"
                          style={{ width: 24, height: 24, fontSize: 10, background: t.colors.primary }}
                        >
                          {t.abbr}
                        </span>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700 }}>{t.abbr}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {t.conference === 'East' ? '동부' : '서부'} · OVR {t.teamOvr}
                          </div>
                        </div>
                      </div>
                      {isUser && <span className="badge badge-sky" style={{ fontSize: 9 }}>MY</span>}
                      {isPicked && <span className="badge badge-red" style={{ fontSize: 9 }}>해산</span>}
                    </button>
                  );
                })}
              </div>

              {/* Contraction Preview & Execute */}
              {contractIds.length > 0 && (
                <div
                  className="settings-card"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                    borderColor: 'rgba(232, 23, 75, 0.5)',
                  }}
                >
                  <div style={{ fontSize: 12.5 }}>
                    <strong>
                      {teams.length}구단 → {teams.length - contractIds.length}구단 축소 예정
                    </strong>{' '}
                    ({contractIds.join(', ')} 해산)
                    {contractionRealignment.length > 0 && (
                      <div style={{ fontSize: 11.5, color: '#38bdf8', marginTop: 3 }}>
                        자동 재편: {contractionRealignment.map((m) => `${m.teamAbbr} (${m.fromConference}→${m.toConference})`).join(', ')}
                      </div>
                    )}
                  </div>
                  <button
                    id="btn-execute-contraction"
                    className="btn btn-primary"
                    onClick={async () => {
                      const res = await executeContraction(contractIds, contractionMode);
                      if (res) setContractIds([]);
                    }}
                  >
                    🏛️ 선택한 {contractIds.length}개 구단 축소 실행
                  </button>
                </div>
              )}

              {/* Recent Contraction Summary */}
              {lastContractionSummary && lastContractionSummary.removedTeamIds.length > 0 && (
                <div className="settings-card" style={{ borderColor: 'rgba(74, 222, 128, 0.45)' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#4ade80', marginBottom: 6 }}>
                    ✅ 최근 축소 완료: {lastContractionSummary.removedTeamNames.join(', ')} ({lastContractionSummary.movedPlayersCount}명 처리)
                  </div>
                  {lastContractionSummary.dispersalPicks.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {lastContractionSummary.dispersalPicks.slice(0, 12).map((dp, i) => (
                        <span key={i} className="badge badge-muted" style={{ fontSize: 11 }}>
                          {dp.toTeamAbbr} ← {dp.playerName} ({dp.pos}, {dp.ovr})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
