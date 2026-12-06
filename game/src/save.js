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
  // ---- v3 codec (v0.39): repeated object shapes are stored once. A plain object becomes [schemaIndex, ...values]
  // (values keep any JSON type, keys with undefined are dropped exactly as JSON.stringify would). Applied to player
  // fields that are always objects (attrs, tend, hidden, contract …) or always arrays of objects (ovrHist, tendHist,
  // injuries, transactions …) across the league, and to every ledger entry. Lossless; the codec header lists what it did.
  const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  function shaper() {
    const schemas = [], index = new Map();
    const enc = o => { const keys = Object.keys(o).filter(k => o[k] !== undefined); const sig = keys.join('\u0001'); let i = index.get(sig); if (i == null) { i = schemas.length; schemas.push(keys); index.set(sig, i); } const a = new Array(keys.length + 1); a[0] = i; for (let j = 0; j < keys.length; j++) a[j + 1] = o[keys[j]]; return a; };
    return { schemas, enc };
  }
  function decShape(schemas, a) { const keys = schemas[a[0]], o = {}; for (let j = 0; j < keys.length; j++) o[keys[j]] = a[j + 1]; return o; }
  function playerFieldPlan(players) {
    const obj = new Set(), rows = new Set(), bad = new Set();
    for (const id in players) {
      const p = players[id];
      for (const k in p) {
        if (k === 'stats' || bad.has(k)) continue;
        const v = p[k]; if (v === undefined || v === null) continue;
        if (isPlain(v)) { if (rows.has(k)) { rows.delete(k); bad.add(k); } else obj.add(k); }
        else if (Array.isArray(v) && v.every(isPlain)) { if (obj.has(k)) { obj.delete(k); bad.add(k); } else if (v.length) rows.add(k); }
        else { obj.delete(k); rows.delete(k); bad.add(k); }
      }
    }
    return { obj: [...obj].filter(k => !bad.has(k)), rows: [...rows].filter(k => !bad.has(k)) };
  }
  function serialize(world) {
    G.syncRng(world);
    const sh = shaper(), plan = playerFieldPlan(world.players);
    const players = {};
    for (const id in world.players) {
      const p = world.players[id], q = Object.assign({}, p, { stats: undefined, S: p.stats.map(encRow) });
      for (const k of plan.obj) if (isPlain(p[k])) q[k] = sh.enc(p[k]);
      for (const k of plan.rows) if (Array.isArray(p[k])) q[k] = p[k].map(sh.enc);
      players[id] = q;
    }
    const ledger = Array.isArray(world.ledger) ? world.ledger.map(e => isPlain(e) ? sh.enc(e) : e) : world.ledger;
    return JSON.stringify(Object.assign({}, world, { players, ledger, codec: { stats: STAT_FIELDS, v: 3, schemas: sh.schemas, pObj: plan.obj, pRows: plan.rows, ledger: true } }));
  }
  function decodeV3(obj) {
    const c = obj.codec, sc = c.schemas;
    for (const id in obj.players) {
      const p = obj.players[id];
      for (const k of c.pObj) if (Array.isArray(p[k])) p[k] = decShape(sc, p[k]);
      for (const k of c.pRows) if (Array.isArray(p[k])) p[k] = p[k].map(r => Array.isArray(r) ? decShape(sc, r) : r);
    }
    if (c.ledger && Array.isArray(obj.ledger)) obj.ledger = obj.ledger.map(e => Array.isArray(e) ? decShape(sc, e) : e);
  }
  function migrate(obj) {
    if (!obj || !obj.version) throw new Error('세이브 형식이 아닙니다 (version 없음).');
    const v = obj.version.save || 0;
    if (v > G.VERSION.save) throw new Error(`더 최신 버전의 세이브입니다 (save v${v} > v${G.VERSION.save}).`);
    // v2 → v3: shape codec (decoded above when present); v2 saves have no schemas and load unchanged.
    // v1 → v2: v1 stored keyed stat objects (already the runtime form) and had no codec; nothing else changed.
    if (obj.codec && obj.codec.v === 3) decodeV3(obj);
    if (obj.codec && obj.codec.stats) { for (const id in obj.players) { const p = obj.players[id]; if (p.S) { p.stats = p.S.map(decRow); delete p.S; } } delete obj.codec; }
    for (const id in obj.players) if (!obj.players[id].stats) obj.players[id].stats = [];
    if (!Array.isArray(obj.events)) obj.events = []; // v0.56 event queue (older saves: milestones are queued at the next season start)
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
  // Packed export text (v0.39): 'NBAGMZ1:' + base64(gzip(json)). About a quarter of the plain JSON, still copy-pasteable.
  const PACK = 'NBAGMZ1:';
  function b64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function unb64(str) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(str, 'base64'));
    const bin = atob(str), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out;
  }
  async function exportPacked(world) {
    const text = serialize(world); deserialize(text);
    const z = await gzip(text); if (!z) return { ok: false, error: '이 브라우저는 압축을 지원하지 않습니다. 일반 JSON을 사용하세요.', text };
    return { ok: true, text: PACK + b64(z), raw: text.length };
  }
  // Accepts plain JSON text, packed text, or raw gzip bytes (a .json.gz file); returns JSON text.
  async function unpack(input) {
    if (input instanceof Uint8Array || (typeof ArrayBuffer !== 'undefined' && input instanceof ArrayBuffer)) {
      const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) return await gunzip(bytes);
      input = new TextDecoder().decode(bytes); // a .txt/.json file: fall through (it may hold packed text)
    }
    const t = String(input || '').trim();
    if (t.startsWith(PACK)) { try { return await gunzip(unb64(t.slice(PACK.length).replace(/\s+/g, ''))); } catch (e) { throw new Error('압축 텍스트가 손상되었습니다 (일부만 복사되었을 수 있음).'); } }
    return t;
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
    try { w = deserialize(await unpack(text)); } catch (e) { return { ok: false, error: e.message }; }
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

  G.Save = { exportPacked, unpack, PACK, checksum, snapshot, branch, safeImport, storageInfo, requestPersist, getRec, gzip, gunzip, STAT_FIELDS, serialize, deserialize, migrate, saveSlot, listSlots, loadSlot, deleteSlot, storageKind: () => idbOk };
})(globalThis.NBAGM = globalThis.NBAGM || {});
