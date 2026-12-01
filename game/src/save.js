// Save system: IndexedDB slots (fallback: in-memory), JSON export/import with version check & migration, integrity validation.
(function (G) {
  'use strict';
  const DB = 'nbagm-franchise', STORE = 'saves';
  let memory = {}; // fallback when IndexedDB is unavailable (e.g. sandboxed preview)
  let idbOk = null;

  // ---- v2 codec: per-season stat rows are stored as positional arrays (≈60% smaller than keyed objects).
  const STAT_FIELDS = ['season', 'tid', 'playoffs', 'gp', 'gs', 'min', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'orb', 'drb', 'ast', 'stl', 'blk', 'tov', 'pf', 'pm'];
  const encRow = s => STAT_FIELDS.map(k => k === 'playoffs' ? (s.playoffs ? 1 : 0) : s[k]);
  const decRow = a => { const s = {}; STAT_FIELDS.forEach((k, i) => { s[k] = k === 'playoffs' ? !!a[i] : a[i]; }); return s; };
  function serialize(world) {
    G.syncRng(world);
    const players = {};
    for (const id in world.players) { const p = world.players[id]; players[id] = Object.assign({}, p, { stats: undefined, S: p.stats.map(encRow) }); }
    return JSON.stringify(Object.assign({}, world, { players, codec: { stats: STAT_FIELDS } }));
  }
  function migrate(obj) {
    if (!obj || !obj.version) throw new Error('세이브 형식이 아닙니다 (version 없음).');
    const v = obj.version.save || 0;
    if (v > G.VERSION.save) throw new Error(`더 최신 버전의 세이브입니다 (save v${v} > v${G.VERSION.save}).`);
    // v1 → v2: v1 stored keyed stat objects (already the runtime form) and had no codec; nothing else changed.
    if (obj.codec && obj.codec.stats) { for (const id in obj.players) { const p = obj.players[id]; if (p.S) { p.stats = p.S.map(decRow); delete p.S; } } delete obj.codec; }
    for (const id in obj.players) if (!obj.players[id].stats) obj.players[id].stats = [];
    obj.version = { ...G.VERSION, migratedFrom: v !== G.VERSION.save ? v : undefined };
    return obj;
  }
  // gzip (browser CompressionStream / Node ≥18) — used for IndexedDB slots; JSON export stays plain text.
  async function gzip(text) {
    if (typeof CompressionStream === 'undefined') return null;
    const cs = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(cs).arrayBuffer());
  }
  async function gunzip(bytes) {
    const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(ds).text();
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

  // ---- v0.30 save safety: checksum, one-generation backup on overwrite, auto-save milestones, snapshots, branches.
  function checksum(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16) + ':' + text.length; }
  async function getRec(slot) { let rec = null; try { rec = await tx('readonly', s => s.get(slot)); } catch (e) { rec = null; } return rec || memory[slot] || null; }
  async function putRec(slot, rec) { try { await tx('readwrite', s => s.put(rec, slot)); idbOk = true; } catch (e) { idbOk = false; memory[slot] = rec; } }
  async function recText(rec) { return rec.gz ? await gunzip(rec.data) : rec.data; }
  const milestone = w => `${w.season}-${w.phase === 'regular' ? (w.day < (w.calendar ? w.calendar.tradeDeadline : 100) ? 'reg' : 'post') : w.phase}`;
  async function saveSlot(slot, world, label, opts = {}) {
    // branch lineage: which save this world came from
    world.saveMeta = Object.assign({ branch: '본선', lineage: [] }, world.saveMeta || {});
    if (opts.branch) { world.saveMeta = { branch: opts.branch, parent: world.saveMeta.slot || null, forkedAt: { season: world.season, phase: world.phase, day: world.day }, lineage: (world.saveMeta.lineage || []).concat([{ branch: world.saveMeta.branch, slot: world.saveMeta.slot || null }]).slice(-6) }; }
    if (/^(slot|branch:)/.test(String(slot)) && !String(slot).includes('~')) world.saveMeta.slot = slot; // snapshots/auto/backups do not move the lineage
    const text = serialize(world);
    // verify round-trip before writing so a bad save never overwrites a good one
    deserialize(text);
    let packed = null; try { packed = await gzip(text); } catch (e) { packed = null; }
    // keep the record we are about to overwrite as '<slot>~bak' (one generation)
    if (!opts.noBackup) { const prev = await getRec(slot); if (prev) await putRec(`${slot}~bak`, Object.assign({}, prev, { slot: `${slot}~bak`, label: `${prev.label} (백업)`, backupOf: slot })); }
    // auto-save: also keep the last state of each season milestone ('auto@2027-reg', …), at most 4
    if (slot === 'auto' && !opts.noMilestone) {
      const ms = milestone(world), prev = await getRec('auto');
      if (prev && prev.milestone && prev.milestone !== ms) {
        await putRec(`auto@${prev.milestone}`, Object.assign({}, prev, { slot: `auto@${prev.milestone}`, label: `자동 · ${prev.milestone}` }));
        const all = (await listSlots()).filter(x => String(x.slot).startsWith('auto@')).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
        for (const x of all.slice(4)) await deleteSlot(x.slot);
      }
    }
    const rec = { sum: checksum(text), milestone: milestone(world), branch: world.saveMeta.branch, parent: world.saveMeta.parent || null, kind: opts.kind || (String(slot).startsWith('snap:') ? 'snapshot' : slot === 'auto' ? 'auto' : 'slot'), slot, label: label || `${world.teams[world.userTid].abbr} ${G.util.seasonLabel(world.season)} ${world.phase}`, savedAt: new Date().toISOString(), season: world.season, phase: world.phase, team: world.userTid, size: packed ? packed.length : text.length, raw: text.length, gz: !!packed, data: packed || text };
    await putRec(slot, rec);
    // read back and verify what was written (catches quota/partial-write problems)
    try { const back = await getRec(slot); if (!back || checksum(await recText(back)) !== rec.sum) throw new Error('verify'); } catch (e) { return { ok: false, error: '저장 확인 실패 — 백업 슬롯을 사용하세요.', backup: `${slot}~bak` }; }
    return { ok: true, size: rec.size, raw: text.length, storage: idbOk ? 'IndexedDB' : '메모리(새로고침 시 사라짐)' };
  }
  async function listSlots() {
    let recs = [];
    try { recs = await tx('readonly', s => { const out = []; const c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { const v = cur.value; out.push({ slot: cur.key, label: v.label, savedAt: v.savedAt, size: v.size, season: v.season, phase: v.phase, kind: v.kind, branch: v.branch, parent: v.parent, sum: v.sum }); cur.continue(); } }; return out; }); idbOk = true; }
    catch (e) { idbOk = false; }
    for (const k in memory) recs.push({ slot: k, label: memory[k].label + ' (메모리)', savedAt: memory[k].savedAt, size: memory[k].size, kind: memory[k].kind, branch: memory[k].branch, parent: memory[k].parent, season: memory[k].season, phase: memory[k].phase });
    return recs;
  }
  async function loadSlot(slot, opts = {}) {
    const rec = await getRec(slot);
    if (!rec) throw new Error('세이브 슬롯이 비어 있습니다.');
    let w;
    try {
      const text = await recText(rec);
      if (rec.sum && checksum(text) !== rec.sum) throw new Error('체크섬 불일치 — 저장 데이터가 손상되었습니다.');
      w = deserialize(text);
    } catch (e) {
      // corrupted: fall back to the backup generation if there is one (never silently: the caller is told)
      if (!opts.noFallback && !String(slot).endsWith('~bak') && await getRec(`${slot}~bak`)) { const b = await loadSlot(`${slot}~bak`, { noFallback: true }); b._restoredFrom = `${slot}~bak`; b._loadError = e.message; return b; }
      throw e;
    }
    if (!String(slot).startsWith('auto') && !String(slot).includes('~')) { w.saveMeta = Object.assign({ branch: '본선', lineage: [] }, w.saveMeta || {}, { slot: String(slot).startsWith('snap:') ? (w.saveMeta && w.saveMeta.slot) || null : slot }); }
    return w;
  }
  async function snapshot(world, label) {
    const id = `snap:${world.season}-${world.phase}-${world.day}-${Date.now().toString(36)}`;
    const r = await saveSlot(id, world, label || `스냅샷 · ${G.util.seasonLabel(world.season)} ${world.phase}${world.phase === 'regular' ? ` ${world.day}일` : ''}`, { noBackup: true, kind: 'snapshot' });
    const snaps = (await listSlots()).filter(x => String(x.slot).startsWith('snap:')).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
    for (const x of snaps.slice(12)) await deleteSlot(x.slot); // keep the 12 newest
    return Object.assign({ id }, r);
  }
  async function branch(world, name) {
    const nm = String(name || '').trim().slice(0, 24) || `분기 ${new Date().toISOString().slice(5, 16).replace('T', ' ')}`;
    const slot = `branch:${nm}`;
    return Object.assign({ slot }, await saveSlot(slot, world, `분기 · ${nm} (${G.util.seasonLabel(world.season)} ${world.phase})`, { branch: nm, noBackup: true, kind: 'branch' }));
  }
  // Import without risk: the current world is snapshotted first; the import is only accepted after full validation.
  async function safeImport(text, current) {
    let w;
    try { w = deserialize(text); } catch (e) { return { ok: false, error: e.message }; }
    let snap = null;
    if (current) { try { snap = await saveSlot('pre-import', current, '가져오기 직전 자동 보관', { noBackup: false, kind: 'safety' }); } catch (e) { snap = null; } }
    return { ok: true, world: w, safety: snap && snap.ok ? 'pre-import' : null };
  }
  async function storageInfo() {
    const out = { kind: idbOk === false ? 'memory' : 'indexeddb' };
    try { if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); out.usage = e.usage; out.quota = e.quota; out.persisted = navigator.storage.persisted ? await navigator.storage.persisted() : null; } } catch (e) { }
    return out;
  }
  async function requestPersist() { try { return typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch (e) { return false; } }
  async function deleteSlot(slot) { try { await tx('readwrite', s => s.delete(slot)); } catch (e) { } delete memory[slot]; }

  G.Save = { checksum, snapshot, branch, safeImport, storageInfo, requestPersist, getRec, gzip, gunzip, STAT_FIELDS, serialize, deserialize, migrate, saveSlot, listSlots, loadSlot, deleteSlot, storageKind: () => idbOk };
})(globalThis.NBAGM = globalThis.NBAGM || {});
