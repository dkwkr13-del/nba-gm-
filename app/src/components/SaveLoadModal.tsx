import { useRef, useState } from 'react';
import { Download, FolderOpen, Save, Trash2, Upload, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatMillionsShort } from '../utils/format';

interface SaveLoadModalProps {
  onClose: () => void;
}

export function SaveLoadModal({ onClose }: SaveLoadModalProps) {
  const {
    userTeamId,
    saveMetas,
    saveToSlot,
    loadFromSlot,
    deleteSlot,
    exportCurrentSave,
    importSaveJson,
  } = useGameStore();
  const [slotNames, setSlotNames] = useState<Record<number, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const metaBySlot = new Map(saveMetas.map((m) => [m.slotId, m]));

  const handleExport = () => {
    const json = exportCurrentSave();
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nba-gm-2026-27-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importSaveJson(text, 5);
    e.target.value = '';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <h2 className="panel-title">세이브 / 불러오기 (6슬롯 · IndexedDB)</h2>
          <button id="btn-close-save-modal" className="btn btn-sm" onClick={onClose}>
            <X size={14} />
            닫기
          </button>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[0, 1, 2, 3, 4, 5].map((slotId) => {
            const meta = metaBySlot.get(slotId);
            const isAuto = slotId === 0;
            return (
              <div
                key={slotId}
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px 14px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span className={`badge ${isAuto ? 'badge-sky' : 'badge-muted'}`}>
                      {isAuto ? 'SLOT 0 · AUTO' : `SLOT ${slotId}`}
                    </span>
                    <strong>{meta ? meta.saveName : '비어 있음'}</strong>
                  </div>
                  {meta ? (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {meta.userTeamName} · {meta.currentDate} ({meta.gamePhase}) · {meta.teamRecord} ·{' '}
                      <span className="font-mono">{formatMillionsShort(meta.payroll)}</span>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      저장된 프런트 오피스 데이터가 없습니다.
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {!isAuto && userTeamId && (
                    <input
                      className="search-input"
                      style={{ minWidth: 120, height: 30, fontSize: 12 }}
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
                  {meta && !isAuto && (
                    <button
                      id={`btn-del-slot-${slotId}`}
                      className="btn btn-sm btn-danger"
                      onClick={() => deleteSlot(slotId)}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingTop: 10,
              borderTop: '1px solid var(--border-subtle)',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              JSON 백업 내보내기 / 가져오기 (가져오기는 SLOT 5에 저장)
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-sm" disabled={!userTeamId} onClick={handleExport}>
                <Download size={13} />
                JSON 내보내기
              </button>
              <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
                <Upload size={13} />
                JSON 가져오기
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
