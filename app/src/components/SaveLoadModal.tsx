import { type CSSProperties, useEffect, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FolderOpen,
  HeartPulse,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  Sliders,
  Trash2,
  TrendingUp,
  Upload,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { CUSTOM_PROSPECT_TEMPLATES, computeOvrFromRatings } from '../engine/commissionerEngine';
import {
  clearLlmApiKey,
  getDialogueEngineModeLabel,
  getSavedLlmApiKey,
  saveLlmApiKey,
} from '../engine/dialogueLlmAdapter';
import {
  DEFAULT_LLM_ADAPTER_CONFIG,
  LEAGUE_PRESETS,
  type LeaguePresetKey,
  type SaveJsonValidationResult,
  detectActivePreset,
  getScoutingSpeedLabel,
  getTradeDifficultyLabel,
  validateSaveSnapshotJson,
} from '../engine/settingsEngine';
import { useGameStore } from '../store/gameStore';
import type {
  CustomProspectDraftInput,
  LlmDialogueAdapterConfig,
  PlayerRatings,
  ScoutingSpeed,
  TradeDifficulty,
} from '../types/game';
import { formatMillions, formatMillionsShort } from '../utils/format';

interface SaveLoadModalProps {
  initialTab?: 'saves' | 'settings' | 'godmode';
  onClose: () => void;
}

export function SaveLoadModal({ initialTab = 'saves', onClose }: SaveLoadModalProps) {
  const {
    season,
    seasonStartYear,
    cba,
    teams,
    userTeamId,
    upcomingDraftClass,
    saveMetas,
    leagueSettings,
    saveToSlot,
    loadFromSlot,
    deleteSlot,
    exportCurrentSave,
    exportSlotJson,
    importSaveJson,
    updateLeagueSettings,
    applyLeaguePreset,
    resetLeagueSettings,
    commissionerCreateProspect,
    commissionerUpdateCba,
    commissionerHealTeam,
    commissionerSetSeasonGames,
  } = useGameStore();

  const [activeTab, setActiveTab] = useState<'saves' | 'settings' | 'godmode'>(initialTab);
  const [slotNames, setSlotNames] = useState<Record<number, string>>({});
  const [importTargetSlot, setImportTargetSlot] = useState<number>(5);
  const [stagedJsonText, setStagedJsonText] = useState<string | null>(null);
  const [stagedFileName, setStagedFileName] = useState<string>('');
  const [validation, setValidation] = useState<SaveJsonValidationResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Phase 33: Optional LLM Dialogue Adapter API Key (browser localStorage only — NEVER saved in JSON)
  const [llmKeyDraft, setLlmKeyDraft] = useState<string>(() => getSavedLlmApiKey());
  const [llmKeySavedNotice, setLlmKeySavedNotice] = useState(false);

  // God Mode CBA sandbox local draft
  const [capDraftM, setCapDraftM] = useState<number>(() => Math.round(cba.salaryCap / 1_000_000));
  const [taxDraftM, setTaxDraftM] = useState<number>(() => Math.round(cba.luxuryTax / 1_000_000));
  const [firstApDraftM, setFirstApDraftM] = useState<number>(() => Math.round(cba.firstApron / 1_000_000));
  const [secondApDraftM, setSecondApDraftM] = useState<number>(() => Math.round(cba.secondApron / 1_000_000));

  // God Mode Custom Prospect Generator draft
  const [prospectDraft, setProspectDraft] = useState<CustomProspectDraftInput>({
    ...CUSTOM_PROSPECT_TEMPLATES.korean_pg,
    destination: 'draft_class',
    targetTeamId: userTeamId ?? teams[0]?.id ?? 'BOS',
    targetDraftRank: 1,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const metaBySlot = new Map(saveMetas.map((m) => [m.slotId, m]));
  const activePreset = detectActivePreset(leagueSettings);

  const downloadJsonString = (json: string, filename: string) => {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCurrent = () => {
    const json = exportCurrentSave();
    if (!json) return;
    downloadJsonString(json, `nba-gm-${season}-${userTeamId ?? 'backup'}.json`);
  };

  const handleExportSlot = async (slotId: number) => {
    const json = await exportSlotJson(slotId);
    if (!json) return;
    const meta = metaBySlot.get(slotId);
    downloadJsonString(json, `nba-gm-slot${slotId}-${meta?.userTeamId ?? 'save'}.json`);
  };

  const handleCopyJson = async () => {
    const json = exportCurrentSave();
    if (!json) return;
    try {
      await navigator.clipboard.writeText(json);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2200);
    } catch {
      // fallback: download instead
      handleExportCurrent();
    }
  };

  const stageJsonText = (text: string, fileName: string) => {
    setStagedJsonText(text);
    setStagedFileName(fileName);
    setValidation(validateSaveSnapshotJson(text));
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    stageJsonText(text, file.name);
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await handleImportFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    await handleImportFile(file);
  };

  const handleConfirmImport = async (loadNow: boolean) => {
    if (!stagedJsonText || !validation?.valid) return;
    const ok = await importSaveJson(stagedJsonText, importTargetSlot, loadNow);
    if (ok) {
      setStagedJsonText(null);
      setStagedFileName('');
      setValidation(null);
      if (loadNow) onClose();
    }
  };

  const nextSeasonCapProjected = Math.round(cba.salaryCap * (1 + leagueSettings.capGrowthRatePct / 100));
  const nextSeasonSecondApron = Math.round(cba.secondApron * (1 + leagueSettings.capGrowthRatePct / 100));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="panel-title">
              {activeTab === 'godmode' ? (
                <>
                  <Zap size={17} color="#fdb927" />
                  커미셔너 God Mode & 커스텀 유망주 생성기 (§74)
                </>
              ) : activeTab === 'settings' ? (
                <>
                  <Settings size={17} color="#fdb927" />
                  커스텀 리그 설정 & 밸런스 센터
                </>
              ) : (
                <>
                  <Save size={17} color="#38bdf8" />
                  세이브 슬롯 & JSON 백업 / 복원 센터
                </>
              )}
            </h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                id="tab-modal-saves"
                className={`btn btn-sm ${activeTab === 'saves' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('saves')}
              >
                <FolderOpen size={13} />
                세이브 · JSON 백업
              </button>
              <button
                id="tab-modal-settings"
                className={`btn btn-sm ${activeTab === 'settings' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('settings')}
              >
                <Sliders size={13} />
                커스텀 리그 설정
              </button>
              <button
                id="tab-modal-godmode"
                className={`btn btn-sm ${activeTab === 'godmode' ? 'btn-primary' : ''}`}
                style={
                  activeTab !== 'godmode' && leagueSettings.godMode
                    ? { borderColor: 'rgba(253, 185, 39, 0.6)', color: '#fdb927' }
                    : undefined
                }
                onClick={() => setActiveTab('godmode')}
              >
                <Zap size={13} />
                커미셔너 God Mode {leagueSettings.godMode ? 'ON' : ''}
              </button>
            </div>
          </div>
          <button id="btn-close-save-modal" className="btn btn-sm" onClick={onClose}>
            <X size={14} />
            닫기
          </button>
        </div>

        {/* ================= TAB 1: SAVE SLOTS & JSON BACKUP ================= */}
        {activeTab === 'saves' && (
          <div className="panel-body settings-two-col">
            {/* Left: 6 Save Slots */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>로컬 저장 슬롯 (6슬롯 · IndexedDB 영구 저장)</strong>
                <span className="badge badge-muted">{saveMetas.length} / 6 사용 중</span>
              </div>

              {[0, 1, 2, 3, 4, 5].map((slotId) => {
                const meta = metaBySlot.get(slotId);
                const isAuto = slotId === 0;
                return (
                  <div key={slotId} className="save-slot-row">
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3, flexWrap: 'wrap' }}>
                        <span className={`badge ${isAuto ? 'badge-sky' : 'badge-muted'}`}>
                          {isAuto ? 'SLOT 0 · AUTO' : `SLOT ${slotId}`}
                        </span>
                        <strong style={{ fontSize: 13 }}>{meta ? meta.saveName : '비어 있음'}</strong>
                        {meta?.version && (
                          <span className="font-mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            v{meta.version}
                          </span>
                        )}
                      </div>
                      {meta ? (
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {meta.userTeamName} · {meta.currentDate} ({meta.gamePhase}) · {meta.teamRecord} ·{' '}
                          <span className="font-mono">{formatMillionsShort(meta.payroll)}</span>
                        </div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          저장된 프런트 오피스 데이터가 없습니다.
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      {!isAuto && userTeamId && (
                        <input
                          className="search-input"
                          style={{ width: 112, height: 29, fontSize: 11.5 }}
                          placeholder="슬롯 이름..."
                          value={slotNames[slotId] ?? ''}
                          onChange={(e) => setSlotNames((prev) => ({ ...prev, [slotId]: e.target.value }))}
                        />
                      )}
                      {!isAuto && userTeamId && (
                        <button
                          id={`btn-save-slot-${slotId}`}
                          className="btn btn-sm btn-primary"
                          onClick={() => saveToSlot(slotId, slotNames[slotId])}
                        >
                          <Save size={12} />
                          저장
                        </button>
                      )}
                      {meta && (
                        <button
                          id={`btn-load-slot-${slotId}`}
                          className="btn btn-sm btn-sky"
                          onClick={async () => {
                            await loadFromSlot(slotId);
                            onClose();
                          }}
                        >
                          <FolderOpen size={12} />
                          불러오기
                        </button>
                      )}
                      {meta && (
                        <button
                          id={`btn-export-slot-${slotId}`}
                          className="btn btn-sm"
                          title={`SLOT ${slotId} JSON 다운로드`}
                          onClick={() => handleExportSlot(slotId)}
                        >
                          <Download size={12} />
                        </button>
                      )}
                      {meta && !isAuto && (
                        <button
                          id={`btn-del-slot-${slotId}`}
                          className="btn btn-sm btn-danger"
                          title={`SLOT ${slotId} 삭제`}
                          onClick={() => deleteSlot(slotId)}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right: JSON Backup Export & Drag-and-Drop Restore Center */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="settings-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <FileJson size={15} color="#4ade80" />
                  <strong style={{ fontSize: 13.5 }}>JSON 백업 내보내기 (다른 기기 이동)</strong>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.5 }}>
                  현재 구단 로스터·일정·올스타·드래프트·커스텀 리그 설정을 단일 JSON 파일로 안전하게 백업합니다.
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    id="btn-export-current"
                    className="btn btn-sm btn-primary"
                    disabled={!userTeamId}
                    onClick={handleExportCurrent}
                  >
                    <Download size={13} />
                    현재 진행 상태 JSON 다운로드
                  </button>
                  <button
                    id="btn-copy-json"
                    className="btn btn-sm"
                    disabled={!userTeamId}
                    onClick={handleCopyJson}
                  >
                    <Copy size={13} />
                    {copiedNotice ? '클립보드 복사 완료!' : 'JSON 텍스트 복사'}
                  </button>
                </div>
              </div>

              <div className="settings-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Upload size={15} color="#38bdf8" />
                    <strong style={{ fontSize: 13.5 }}>JSON 백업 파일 가져오기 & 복원</strong>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    복원 슬롯
                    <select
                      id="select-import-slot"
                      className="search-input"
                      style={{ height: 26, width: 84, minWidth: 84, fontSize: 11.5, padding: '0 6px' }}
                      value={importTargetSlot}
                      onChange={(e) => setImportTargetSlot(Number(e.target.value))}
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <option key={s} value={s}>
                          SLOT {s}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Drag & Drop Zone */}
                <div
                  id="json-dropzone"
                  className={`json-dropzone ${isDragging ? 'is-dragging' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload size={20} color="#38bdf8" style={{ marginBottom: 4 }} />
                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                    여기에 백업 `.json` 파일을 드래그하거나 클릭하여 선택
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    업로드 전 세이브 무결성(구단·날짜·성적)을 자동 검증합니다.
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json"
                    style={{ display: 'none' }}
                    onChange={handleFileInputChange}
                  />
                </div>

                {/* Staged JSON Validation Preview */}
                {validation && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: validation.valid ? 'rgba(74, 222, 128, 0.08)' : 'rgba(232, 23, 75, 0.1)',
                      border: `1px solid ${validation.valid ? 'rgba(74, 222, 128, 0.4)' : 'rgba(232, 23, 75, 0.4)'}`,
                      fontSize: 12,
                    }}
                  >
                    {validation.valid && validation.summary ? (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#4ade80', fontWeight: 700, marginBottom: 4 }}>
                          <CheckCircle2 size={14} />
                          무결성 검증 통과 ({stagedFileName})
                        </div>
                        <div style={{ color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 8 }}>
                          • 구단: <strong style={{ color: 'var(--text-primary)' }}>{validation.summary.userTeamName}</strong> ({validation.summary.teamRecord})<br />
                          • 시점: {validation.summary.season} · {validation.summary.currentDate} ({validation.summary.gamePhase}) · {validation.summary.teamCount}구단
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            id="btn-confirm-import-load"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleConfirmImport(true)}
                          >
                            SLOT {importTargetSlot} 복원 후 즉시 불러오기
                          </button>
                          <button
                            id="btn-confirm-import-only"
                            className="btn btn-sm btn-sky"
                            onClick={() => handleConfirmImport(false)}
                          >
                            SLOT {importTargetSlot}에 저장만 하기
                          </button>
                        </div>
                      </>
                    ) : (
                      <div style={{ color: '#fb7185' }}>
                        <strong>검증 실패:</strong> {validation.error}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: CUSTOM LEAGUE SETTINGS ================= */}
        {activeTab === 'settings' && (
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Top Preset Cards */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>원클릭 리그 난이도 프리셋</strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`badge ${activePreset === 'custom' ? 'badge-amber' : 'badge-sky'}`}>
                    현재: {activePreset === 'custom' ? '사용자 커스텀' : LEAGUE_PRESETS[activePreset].label}
                  </span>
                  <button id="btn-reset-settings" className="btn btn-sm" onClick={resetLeagueSettings}>
                    <RotateCcw size={12} />
                    기본값 복원
                  </button>
                </div>
              </div>

              <div className="settings-preset-grid">
                {(['realistic', 'casual', 'hardcore'] as LeaguePresetKey[]).map((key) => {
                  const p = LEAGUE_PRESETS[key];
                  const isActive = activePreset === key;
                  return (
                    <button
                      key={key}
                      id={`btn-preset-${key}`}
                      className={`settings-preset-card ${isActive ? 'is-active' : ''}`}
                      onClick={() => applyLeaguePreset(key)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <strong style={{ fontSize: 13.5 }}>{p.label}</strong>
                        <span className={`badge ${isActive ? 'badge-amber' : 'badge-muted'}`} style={{ fontSize: 10 }}>
                          {p.badge}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45, textAlign: 'left' }}>
                        {p.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sliders & Toggles Grid */}
            <div className="settings-two-col">
              {/* Left Column: Sliders & Segments */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Injury Frequency Slider */}
                <div className="settings-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                      <Activity size={14} color="#fdb927" />
                      부상 발생 빈도 (Injury Frequency)
                    </span>
                    <span className="badge badge-amber font-mono">
                      {leagueSettings.injuryFrequency === 0
                        ? '0.0x (부상 없음)'
                        : `${leagueSettings.injuryFrequency.toFixed(1)}x`}
                    </span>
                  </div>
                  <input
                    id="slider-injury-freq"
                    type="range"
                    min={0}
                    max={2}
                    step={0.1}
                    value={leagueSettings.injuryFrequency}
                    onChange={(e) => updateLeagueSettings({ injuryFrequency: Number(e.target.value) })}
                    className="settings-range"
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    <span>0.0x (OFF)</span>
                    <span>1.0x (현실적 NBA)</span>
                    <span>2.0x (매우 높음)</span>
                  </div>
                </div>

                {/* Salary Cap Annual Growth Slider */}
                <div className="settings-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                      <TrendingUp size={14} color="#4ade80" />
                      연간 샐러리캡 인상률 (오프시즌 롤오버)
                    </span>
                    <span className="badge badge-green font-mono">+{leagueSettings.capGrowthRatePct}% / 시즌</span>
                  </div>
                  <input
                    id="slider-cap-growth"
                    type="range"
                    min={3}
                    max={10}
                    step={1}
                    value={leagueSettings.capGrowthRatePct}
                    onChange={(e) => updateLeagueSettings({ capGrowthRatePct: Number(e.target.value) })}
                    className="settings-range"
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    <span>+3% (긴축)</span>
                    <span>+7% (NBA 표준)</span>
                    <span>+10% (CBA 최대 상한)</span>
                  </div>
                </div>

                {/* AI Trade Difficulty Selector */}
                <div className="settings-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: 13 }}>AI 단장 트레이드 협상 난이도</strong>
                    <span className="badge badge-sky">{getTradeDifficultyLabel(leagueSettings.tradeDifficulty)}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {(
                      [
                        ['casual', '쉬움 (-9%)'],
                        ['realistic', '현실적 (표준)'],
                        ['hardcore', '하드코어 (+9%)'],
                      ] as [TradeDifficulty, string][]
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        id={`btn-trade-diff-${val}`}
                        className={`btn btn-sm ${leagueSettings.tradeDifficulty === val ? 'btn-primary' : ''}`}
                        onClick={() => updateLeagueSettings({ tradeDifficulty: val })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scouting Speed Selector */}
                <div className="settings-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: 13 }}>드래프트 스카우팅 파견 속도</strong>
                    <span className="badge badge-muted">{getScoutingSpeedLabel(leagueSettings.scoutingSpeed)}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {(
                      [
                        ['fast', '빠름 (4~7일)'],
                        ['normal', '표준 (8~13일)'],
                        ['slow', '느림 (12~19일)'],
                      ] as [ScoutingSpeed, string][]
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        id={`btn-scout-speed-${val}`}
                        className={`btn btn-sm ${leagueSettings.scoutingSpeed === val ? 'btn-sky' : ''}`}
                        onClick={() => updateLeagueSettings({ scoutingSpeed: val })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: CBA Toggles + Live Engine Impact Summary */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <strong style={{ fontSize: 13 }}>리그 규칙 & 자동화 스위치</strong>

                  <div className="settings-toggle-row">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>2nd Apron CBA 엄격 적용</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        OFF 시 2nd Apron 연봉 합산 금지·100% 매칭 제약을 1st Apron 수준(110%)으로 완화합니다.
                      </div>
                    </div>
                    <button
                      id="toggle-second-apron"
                      className={`btn btn-sm ${leagueSettings.enforceSecondApron ? 'btn-primary' : ''}`}
                      onClick={() => updateLeagueSettings({ enforceSecondApron: !leagueSettings.enforceSecondApron })}
                    >
                      {leagueSettings.enforceSecondApron ? 'ON (엄격)' : 'OFF (완화)'}
                    </button>
                  </div>

                  <div className="settings-toggle-row">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>AI 구단 간 자율 트레이드 활성화</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        시즌 중 ~ 트레이드 데드라인 사이 타 29개 AI 구단끼리의 자율 블록버스터 딜 발생 여부
                      </div>
                    </div>
                    <button
                      id="toggle-ai-trades"
                      className={`btn btn-sm ${leagueSettings.aiTradesEnabled ? 'btn-sky' : ''}`}
                      onClick={() => updateLeagueSettings({ aiTradesEnabled: !leagueSettings.aiTradesEnabled })}
                    >
                      {leagueSettings.aiTradesEnabled ? 'ON (활성)' : 'OFF (중단)'}
                    </button>
                  </div>

                  <div className="settings-toggle-row">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>반복 플레이 단순 자동 처리 (협상실 생략)</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        기본값 OFF(전면 대화형 협상). ON으로 켜면 계약·트레이드 시 대화룸을 생략하고 즉시 자동 처리합니다.
                      </div>
                    </div>
                    <button
                      id="toggle-quick-auto-negotiation"
                      className={`btn btn-sm ${leagueSettings.quickAutoNegotiation ? 'btn-amber' : ''}`}
                      style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                      onClick={() =>
                        updateLeagueSettings({
                          quickAutoNegotiation: !leagueSettings.quickAutoNegotiation,
                        })
                      }
                    >
                      {leagueSettings.quickAutoNegotiation ? 'ON (단순 처리)' : 'OFF (전면 대화형)'}
                    </button>
                  </div>
                </div>

                {/* Phase 33: Conversational Dialogue Engine & Optional LLM Adapter Card */}
                {(() => {
                  const llmCfg: LlmDialogueAdapterConfig = {
                    ...DEFAULT_LLM_ADAPTER_CONFIG,
                    ...(leagueSettings.llmDialogueAdapter ?? {}),
                  };
                  const modeMeta = getDialogueEngineModeLabel(llmCfg);
                  const patchLlm = (p: Partial<LlmDialogueAdapterConfig>) =>
                    updateLeagueSettings({ llmDialogueAdapter: { ...llmCfg, ...p } });
                  const darkFieldStyle: CSSProperties = {
                    width: '100%',
                    fontSize: 12,
                    padding: '7px 9px',
                    background: '#0a0e1a',
                    border: '1px solid rgba(148,163,184,0.32)',
                    borderRadius: 7,
                    color: '#f1f5f9',
                    outline: 'none',
                  };
                  return (
                    <div
                      id="settings-dialogue-adapter-card"
                      className="settings-card"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                        borderColor:
                          modeMeta.mode === 'llm' ? 'rgba(56, 189, 248, 0.5)' : 'rgba(52, 211, 153, 0.35)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13 }}>💬 대화형 협상 엔진 & LLM 어댑터</strong>
                        <span
                          className={`badge ${modeMeta.mode === 'llm' ? 'badge-sky' : 'badge-green'}`}
                          style={{ fontSize: 10, whiteSpace: 'nowrap' }}
                        >
                          {modeMeta.label}
                        </span>
                      </div>

                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        기본 내장 <strong>한국어 오프라인 파서 + 로컬 페르소나 엔진</strong>이 API 키 없이 무료로 동작합니다.
                        원할 경우 Gemini / OpenAI 호환 키를 연결해 상대 대사 표현력만 확장할 수 있습니다. (CBA·수치는 로컬 엔진 고정)
                      </div>

                      <div className="settings-toggle-row">
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12 }}>외부 LLM 대사 어댑터 사용</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            API 오류·타임아웃 시 자동으로 로컬 페르소나 엔진으로 폴백합니다.
                          </div>
                        </div>
                        <button
                          id="toggle-llm-adapter"
                          type="button"
                          className={`btn btn-sm ${llmCfg.enabled ? 'btn-sky' : ''}`}
                          style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                          onClick={() => patchLlm({ enabled: !llmCfg.enabled })}
                        >
                          {llmCfg.enabled ? 'ON (연결)' : 'OFF (로컬 전용)'}
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                            공급자 (Provider)
                          </label>
                          <select
                            id="select-llm-provider"
                            style={darkFieldStyle}
                            value={llmCfg.provider}
                            onChange={(e) => {
                              const nextProv = e.target.value as LlmDialogueAdapterConfig['provider'];
                              patchLlm({
                                provider: nextProv,
                                model:
                                  nextProv === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini',
                                endpoint:
                                  nextProv === 'gemini'
                                    ? 'https://generativelanguage.googleapis.com/v1beta'
                                    : 'https://api.openai.com/v1',
                              });
                            }}
                          >
                            <option value="gemini" style={{ background: '#0f172a', color: '#f1f5f9' }}>
                              Google Gemini API
                            </option>
                            <option value="openai_compatible" style={{ background: '#0f172a', color: '#f1f5f9' }}>
                              OpenAI 호환 API
                            </option>
                          </select>
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                            모델명
                          </label>
                          <input
                            id="input-llm-model"
                            type="text"
                            style={darkFieldStyle}
                            value={llmCfg.model}
                            onChange={(e) => patchLlm({ model: e.target.value })}
                            placeholder="gemini-2.5-flash"
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                          브라우저 로컬 API 키 (localStorage 전용 · 세이브 JSON에 절대 미저장)
                        </label>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            id="input-llm-apikey"
                            type="password"
                            style={{ ...darkFieldStyle, flex: 1, width: 'auto' }}
                            value={llmKeyDraft}
                            onChange={(e) => setLlmKeyDraft(e.target.value)}
                            placeholder="선택 사항: 키 미입력 시 오프라인 대화형 100% 작동"
                          />
                          <button
                            id="btn-save-llm-apikey"
                            type="button"
                            className="btn btn-sm btn-sky"
                            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                            onClick={() => {
                              saveLlmApiKey(llmKeyDraft);
                              setLlmKeySavedNotice(true);
                              setTimeout(() => setLlmKeySavedNotice(false), 1800);
                            }}
                          >
                            {llmKeySavedNotice ? '저장됨!' : '키 저장'}
                          </button>
                          {llmKeyDraft && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                              onClick={() => {
                                clearLlmApiKey();
                                setLlmKeyDraft('');
                              }}
                            >
                              삭제
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Live Impact Readout */}
                <div
                  className="settings-card"
                  style={{
                    borderColor: 'rgba(56, 189, 248, 0.35)',
                    background: 'linear-gradient(160deg, rgba(56, 189, 248, 0.08), var(--bg-elevated))',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    <ShieldAlert size={15} color="#38bdf8" />
                    <strong style={{ fontSize: 13, color: '#38bdf8' }}>엔진 실시간 반영 미리보기</strong>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
                    <div>
                      • <strong>메디컬 엔진:</strong> 경기 후 부상 발생 확률{' '}
                      <strong className="font-mono" style={{ color: '#fdb927' }}>
                        {leagueSettings.injuryFrequency === 0 ? '완전 차단 (0%)' : `${Math.round(leagueSettings.injuryFrequency * 100)}%`}
                      </strong>
                    </div>
                    <div>
                      • <strong>트레이드 AI 기준:</strong> 일반 딜 수락 기준치{' '}
                      <strong className="font-mono" style={{ color: '#38bdf8' }}>
                        {leagueSettings.tradeDifficulty === 'casual'
                          ? '0.87x (관대)'
                          : leagueSettings.tradeDifficulty === 'hardcore'
                            ? '1.05x (까다로움)'
                            : '0.96x (NBA 표준)'}
                      </strong>
                    </div>
                    <div>
                      • <strong>차기 시즌 예상 샐러리캡:</strong>{' '}
                      <strong className="font-mono" style={{ color: '#4ade80' }}>
                        {formatMillions(nextSeasonCapProjected)}
                      </strong>{' '}
                      (2nd Apron {formatMillions(nextSeasonSecondApron)})
                    </div>
                    <div>
                      • <strong>스카우트 파견 기간:</strong>{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>{getScoutingSpeedLabel(leagueSettings.scoutingSpeed)}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: COMMISSIONER GOD MODE & CUSTOM PROSPECT GENERATOR ================= */}
        {activeTab === 'godmode' && (
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Top Master God Mode Control Banner */}
            <div
              className="settings-card"
              style={{
                borderColor: leagueSettings.godMode ? 'rgba(253, 185, 39, 0.65)' : 'var(--border-subtle)',
                background: leagueSettings.godMode
                  ? 'linear-gradient(155deg, rgba(253, 185, 39, 0.14), var(--bg-elevated))'
                  : 'var(--bg-elevated)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 14, color: leagueSettings.godMode ? '#fdb927' : 'var(--text-primary)' }}>
                  <Zap size={16} color="#fdb927" />
                  커미셔너 God Mode (샌드박스 전권 활성화)
                  <span className={`badge ${leagueSettings.godMode ? 'badge-amber' : 'badge-muted'}`}>
                    {leagueSettings.godMode ? '활성화됨 (ON)' : '비활성 (OFF)'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                  ON 시 어떤 선수의 <strong>선수 프로필 카드</strong>에서도 능력치·연봉·NTC·부상·소속팀 이적을 직접 편집할 수 있으며, 강제 트레이드·캡 상한 수정·커스텀 유망주 생성이 해금됩니다.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  id="toggle-god-mode"
                  className={`btn btn-sm ${leagueSettings.godMode ? 'btn-primary' : 'btn-sky'}`}
                  onClick={() => updateLeagueSettings({ godMode: !leagueSettings.godMode })}
                >
                  <Zap size={13} />
                  {leagueSettings.godMode ? 'God Mode 끄기' : 'God Mode 켜기'}
                </button>
                <button
                  id="toggle-force-trades"
                  className={`btn btn-sm ${leagueSettings.forceTrades ? 'btn-primary' : ''}`}
                  disabled={!leagueSettings.godMode}
                  onClick={() => updateLeagueSettings({ forceTrades: !leagueSettings.forceTrades })}
                >
                  강제 트레이드 {leagueSettings.forceTrades ? 'ON' : 'OFF'}
                </button>
                {userTeamId && (
                  <button
                    id="btn-god-heal-team"
                    className="btn btn-sm btn-sky"
                    disabled={!leagueSettings.godMode}
                    onClick={() => commissionerHealTeam(userTeamId)}
                  >
                    <HeartPulse size={13} />
                    우리 구단 전원 완치 & 피로 0%
                  </button>
                )}
                <button
                  id="btn-open-expansion-center"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    onClose();
                    useGameStore.getState().setExpansionModalOpen(true);
                  }}
                >
                  🏀 32구단 확장 · 축소 센터 ({teams.length}구단)
                </button>
              </div>
            </div>

            <div className="settings-two-col">
              {/* Left: League CBA Sandbox & Season Length */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13.5, color: '#38bdf8' }}>리그 샐러리캡 · 에이프런 샌드박스</strong>
                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      현재 캡 {formatMillions(cba.salaryCap)}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                    <label className="god-field">
                      <span>샐러리캡 ($M) · 현재 {capDraftM}M</span>
                      <input
                        id="input-god-cap"
                        type="number"
                        min={100}
                        max={350}
                        className="search-input font-mono"
                        value={capDraftM}
                        onChange={(e) => setCapDraftM(Number(e.target.value))}
                      />
                    </label>
                    <label className="god-field">
                      <span>사치세 기준 ($M) · 현재 {taxDraftM}M</span>
                      <input
                        id="input-god-tax"
                        type="number"
                        min={110}
                        max={380}
                        className="search-input font-mono"
                        value={taxDraftM}
                        onChange={(e) => setTaxDraftM(Number(e.target.value))}
                      />
                    </label>
                    <label className="god-field">
                      <span>1st Apron ($M) · 현재 {firstApDraftM}M</span>
                      <input
                        id="input-god-1st-apron"
                        type="number"
                        min={115}
                        max={400}
                        className="search-input font-mono"
                        value={firstApDraftM}
                        onChange={(e) => setFirstApDraftM(Number(e.target.value))}
                      />
                    </label>
                    <label className="god-field">
                      <span>2nd Apron ($M) · 현재 {secondApDraftM}M</span>
                      <input
                        id="input-god-2nd-apron"
                        type="number"
                        min={120}
                        max={420}
                        className="search-input font-mono"
                        value={secondApDraftM}
                        onChange={(e) => setSecondApDraftM(Number(e.target.value))}
                      />
                    </label>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      예외조항(MLE/BAE)도 캡 비율에 맞춰 자동 스케일링됩니다.
                    </span>
                    <button
                      id="btn-god-apply-cba"
                      className="btn btn-sm btn-primary"
                      disabled={!leagueSettings.godMode}
                      onClick={() =>
                        commissionerUpdateCba({
                          salaryCap: capDraftM * 1_000_000,
                          luxuryTax: taxDraftM * 1_000_000,
                          firstApron: firstApDraftM * 1_000_000,
                          secondApron: secondApDraftM * 1_000_000,
                        })
                      }
                    >
                      캡 · 에이프런 즉시 적용
                    </button>
                  </div>
                </div>

                {/* Season Length Sandbox */}
                <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13.5 }}>정규시즌 경기 수 규정</strong>
                    <span className="badge badge-sky font-mono">{leagueSettings.regularSeasonGames}경기</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    정규시즌 개막 전(0경기)에는 즉시 일정에 반영되며, 시즌 중 변경 시 차기 시즌부터 적용됩니다.
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {([82, 58, 29] as const).map((g) => (
                      <button
                        key={g}
                        id={`btn-season-games-${g}`}
                        className={`btn btn-sm ${leagueSettings.regularSeasonGames === g ? 'btn-primary' : ''}`}
                        disabled={!leagueSettings.godMode}
                        onClick={() => commissionerSetSeasonGames(g)}
                      >
                        {g === 82 ? '82경기 (정규)' : g === 58 ? '58경기 (단축)' : '29경기 (초고속)'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Custom Prospect & Draft Class Generator */}
              <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserPlus size={15} color="#fdb927" />
                    <strong style={{ fontSize: 13.5 }}>커스텀 유망주 & 드래프트 생성기</strong>
                  </div>
                  <span className="badge badge-muted font-mono">
                    {seasonStartYear + 1} 클래스 {upcomingDraftClass.length}명
                  </span>
                </div>

                {/* 3 Quick Templates */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    id="btn-tpl-korean-pg"
                    className="btn btn-sm"
                    onClick={() =>
                      setProspectDraft((prev) => ({ ...prev, ...CUSTOM_PROSPECT_TEMPLATES.korean_pg }))
                    }
                  >
                    🇰🇷 한국인 특급 PG
                  </button>
                  <button
                    id="btn-tpl-unicorn-c"
                    className="btn btn-sm"
                    onClick={() =>
                      setProspectDraft((prev) => ({ ...prev, ...CUSTOM_PROSPECT_TEMPLATES.unicorn_c }))
                    }
                  >
                    🦄 226cm 유니콘 C
                  </button>
                  <button
                    id="btn-tpl-two-way-wing"
                    className="btn btn-sm"
                    onClick={() =>
                      setProspectDraft((prev) => ({ ...prev, ...CUSTOM_PROSPECT_TEMPLATES.two_way_wing }))
                    }
                  >
                    🛡️ 투웨이 윙 SF
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 0.7fr) minmax(0, 0.6fr)', gap: 8 }}>
                  <label className="god-field">
                    <span>유망주 이름</span>
                    <input
                      id="input-prospect-name"
                      className="search-input"
                      value={prospectDraft.name}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, name: e.target.value })}
                    />
                  </label>
                  <label className="god-field">
                    <span>포지션</span>
                    <select
                      id="select-prospect-pos"
                      className="search-input"
                      value={prospectDraft.pos}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, pos: e.target.value })}
                    >
                      {['PG', 'SG', 'SF', 'PF', 'C'].map((pos) => (
                        <option key={pos} value={pos}>{pos}</option>
                      ))}
                    </select>
                  </label>
                  <label className="god-field">
                    <span>나이</span>
                    <input
                      type="number"
                      min={18}
                      max={25}
                      className="search-input font-mono"
                      value={prospectDraft.age}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, age: Number(e.target.value) })}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  <label className="god-field">
                    <span>출신 리그/대학</span>
                    <input
                      className="search-input"
                      value={prospectDraft.origin}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, origin: e.target.value })}
                    />
                  </label>
                  <label className="god-field">
                    <span>아키타입</span>
                    <input
                      className="search-input"
                      value={prospectDraft.archetype}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, archetype: e.target.value })}
                    />
                  </label>
                </div>

                {/* 6-Axis Compact Sliders + OVR / Ceiling */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                  {(['off', 'def', 'sht', 'ply', 'ath', 'iq'] as (keyof PlayerRatings)[]).map((k) => (
                    <div key={k} className="god-rating-box" style={{ padding: '5px 8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700 }}>
                        <span>{k.toUpperCase()}</span>
                        <span className="font-mono" style={{ color: '#38bdf8' }}>{prospectDraft.ratings[k]}</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={99}
                        value={prospectDraft.ratings[k]}
                        onChange={(e) => {
                          const nextR = { ...prospectDraft.ratings, [k]: Number(e.target.value) };
                          setProspectDraft({
                            ...prospectDraft,
                            ratings: nextR,
                            ovr: computeOvrFromRatings(nextR),
                          });
                        }}
                        className="settings-range"
                      />
                    </div>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                  <label className="god-field">
                    <span>현재 OVR</span>
                    <input
                      id="input-prospect-ovr"
                      type="number"
                      min={60}
                      max={96}
                      className="search-input font-mono"
                      value={prospectDraft.ovr}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, ovr: Number(e.target.value) })}
                    />
                  </label>
                  <label className="god-field">
                    <span>숨겨진 실링 (POT)</span>
                    <input
                      id="input-prospect-pot"
                      type="number"
                      min={65}
                      max={99}
                      className="search-input font-mono"
                      value={prospectDraft.potential}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, potential: Number(e.target.value) })}
                    />
                  </label>
                  <label className="god-field">
                    <span>투입 경로</span>
                    <select
                      id="select-prospect-dest"
                      className="search-input"
                      value={prospectDraft.destination}
                      onChange={(e) =>
                        setProspectDraft({
                          ...prospectDraft,
                          destination: e.target.value as CustomProspectDraftInput['destination'],
                        })
                      }
                    >
                      <option value="draft_class">{seasonStartYear + 1} 드래프트 #1</option>
                      <option value="team_roster">구단 즉시 입단</option>
                      <option value="free_agents">FA 시장 등록</option>
                    </select>
                  </label>
                </div>

                {prospectDraft.destination === 'team_roster' && (
                  <label className="god-field">
                    <span>입단 대상 구단</span>
                    <select
                      id="select-prospect-team"
                      className="search-input"
                      value={prospectDraft.targetTeamId ?? userTeamId ?? 'BOS'}
                      onChange={(e) => setProspectDraft({ ...prospectDraft, targetTeamId: e.target.value })}
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.abbr} — {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <button
                  id="btn-god-create-prospect"
                  className="btn btn-primary"
                  disabled={!leagueSettings.godMode}
                  onClick={() => commissionerCreateProspect(prospectDraft)}
                >
                  <UserPlus size={14} />
                  {leagueSettings.godMode
                    ? prospectDraft.destination === 'draft_class'
                      ? `${prospectDraft.name} → ${seasonStartYear + 1} 드래프트 #1 등록`
                      : prospectDraft.destination === 'team_roster'
                        ? `${prospectDraft.name} → 구단 로스터 즉시 입단`
                        : `${prospectDraft.name} → FA 시장 즉시 등록`
                    : '먼저 상단에서 God Mode를 켜주세요'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
