// Save system: IndexedDB slots (fallback: in-memory), JSON export/import with version check & migration, integrity validation.
(function (G) {
  'use strict';
  const DB = 'nbagm-franchise', STORE = 'saves';
  let memory = {}; // fallback when IndexedDB is unavailable (e.g. sandboxed preview)
  let idbOk = null;

  function serialize(world) {
    G.syncRng(world);
    return JSON.stringify(world);
  }
  function migrate(obj) {
    if (!obj || !obj.version) throw new Error('세이브 형식이 아닙니다 (version 없음).');
    const v = obj.version.save || 0;
    if (v > G.VERSION.save) throw new Error(`더 최신 버전의 세이브입니다 (save v${v} > v${G.VERSION.save}).`);
    // v1 is the first format; future migrations go here in order.
    obj.version = { ...G.VERSION, migratedFrom: v !== G.VERSION.save ? v : undefined };
    return obj;
  }
  function deserialize(text) {
    const obj = migrate(JSON.parse(text));
    const chk = G.Validate.full(obj);
    if (!chk.ok) throw new Error('무결성 검사 실패: ' + chk.errs.slice(0, 3).join(' / '));
    return obj;
  }

  function open() {
    return new Promise((res, rej) => {
      try {
        if (typeof indexedDB === 'undefined') return rej(new Error('no-idb'));
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error || new Error('idb-error'));
      } catch (e) { rej(e); }
    });
  }
  async function tx(mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode); const s = t.objectStore(STORE);
      const out = fn(s);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  }

  async function saveSlot(slot, world, label) {
    const text = serialize(world);
    // verify round-trip before writing so a bad save never overwrites a good one
    deserialize(text);
    const rec = { slot, label: label || `${world.teams[world.userTid].abbr} ${G.util.seasonLabel(world.season)} ${world.phase}`, savedAt: new Date().toISOString(), season: world.season, phase: world.phase, team: world.userTid, size: text.length, data: text };
    try { await tx('readwrite', s => s.put(rec, slot)); idbOk = true; }
    catch (e) { idbOk = false; memory[slot] = rec; }
    return { ok: true, size: text.length, storage: idbOk ? 'IndexedDB' : '메모리(새로고침 시 사라짐)' };
  }
  async function listSlots() {
    let recs = [];
    try { recs = await tx('readonly', s => { const out = []; const c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { const v = cur.value; out.push({ slot: cur.key, label: v.label, savedAt: v.savedAt, size: v.size, season: v.season, phase: v.phase }); cur.continue(); } }; return out; }); idbOk = true; }
    catch (e) { idbOk = false; }
    for (const k in memory) recs.push({ slot: k, label: memory[k].label + ' (메모리)', savedAt: memory[k].savedAt, size: memory[k].size });
    return recs;
  }
  async function loadSlot(slot) {
    let rec = null;
    try { rec = await tx('readonly', s => s.get(slot)); } catch (e) { rec = null; }
    if (!rec) rec = memory[slot];
    if (!rec) throw new Error('세이브 슬롯이 비어 있습니다.');
    return deserialize(rec.data);
  }
  async function deleteSlot(slot) { try { await tx('readwrite', s => s.delete(slot)); } catch (e) { } delete memory[slot]; }

  G.Save = { serialize, deserialize, migrate, saveSlot, listSlots, loadSlot, deleteSlot, storageKind: () => idbOk };
})(globalThis.NBAGM = globalThis.NBAGM || {});
