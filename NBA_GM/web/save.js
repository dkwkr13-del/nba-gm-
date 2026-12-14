// ═══ H.2 세이브 무결성: 봉투 형식·SHA-256·검증·마이그레이션·내보내기/가져오기·다른 탭 보호 ═══
// 형식(슬롯 문자열): 'E' + 머리말 JSON + '\n' + 본문(gz: 'Z'+base64 또는 'R'+원문)
//   머리말 { f:'nbagm', fv, gv, gid, rev, t, meta, sha, n } — sha는 압축 전 본문 JSON({G, rng})의 SHA-256(UTF-8).
// 구형식(머리말 없는 'Z…'/'R…')은 그대로 읽되 무결성 정보가 없다고 알린다(없는 해시를 만들어 붙이지 않는다).
// 불러오기는 해시·버전·구조 검증을 모두 통과해야 현재 게임(G)을 바꾼다. 실패하면 진행 중인 게임은 그대로다.
// 저장은 기존 슬롯 값을 쥔 채 쓰고 다시 읽어 확인한다. 쓰기 실패·확인 실패면 이전 값을 되돌려 놓는다.
// 같은 게임(gid)을 다른 탭이 더 최근(rev가 큼)에 저장한 슬롯은 덮어쓰지 않는다(명시적 덮어쓰기만 허용).
// 난수: 게임 난수(RNG.s)를 쓰지 않는다. gid는 시각+해시로 만든다(게임 진행과 무관).

const SAVE_FV = 2, G_VER = 5;
const SAVE_PHASES = ['pre', 'reg', 'po', 'draft', 'off'];

// ── SHA-256 (FIPS 180-4, 동기식 순수 JS: file://·샌드박스 iframe에서도 같은 값) ──
const SHA_K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
function sha256Hex(str) {
  const m = new TextEncoder().encode(str), L = m.length, nb = ((L + 9 + 63) >> 6) << 6, b = new Uint8Array(nb); b.set(m); b[L] = 0x80;
  const bits = L * 8, dv = new DataView(b.buffer); dv.setUint32(nb - 8, Math.floor(bits / 4294967296)); dv.setUint32(nb - 4, bits >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Uint32Array(64);
  for (let o = 0; o < nb; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const x = W[i - 15], y = W[i - 2]; const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3), s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10); W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0; }
    let a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + SHA_K[i] + W[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += bb; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  let s = ''; for (let i = 0; i < 8; i++) s += H[i].toString(16).padStart(8, '0'); return s;
}

// ── 게임 식별·저장 차수 ──
function ensureGid() { if (!G.gid) G.gid = 'g' + Date.now().toString(36) + sha256Hex(String(Math.random()) + (G.year || 0)).slice(0, 6); if (G.rev == null) G.rev = 0; return G.gid; }
function saveMetaText() { if (me() == null) return `무직(휴식) · ${seasonLabel()} ${G.phase === 'draft' ? '드래프트' : G.phase === 'reg' ? G.S.day + '/82' : ''}`; return `${teamName(me())} · ${G.phase === 'pre' ? seasonLabel() + ' 프리시즌' : G.phase === 'reg' ? seasonLabel() + ' ' + G.S.day + '/82' : G.phase === 'off' ? '오프시즌' : G.phase === 'draft' ? '드래프트' : '플레이오프'}`; }

// ── 본문: 같은 선수 객체를 한 번만 쓴다(드래프트 클래스 ↔ 로스터·FA·스태시) ──
// G.drafted는 G.draft.cls와 같은 배열이고, 지명된 선수는 로스터에도 있다. JSON은 이를 2~3벌로 복제하고, 불러온 뒤엔
// 서로 다른 객체가 돼 정체성 비교(summer.js slBoard 등)가 깨졌다. 살아 있는 명단에 있는 선수는 {'@p': id}로 쓰고 불러올 때 같은 객체로 잇는다.
function liveLists(g) { const L = [g.fa, g.pending, g.stash, g.reentry]; for (const t in g.teams || {}) L.push(g.teams[t]); for (const t in g.tw || {}) L.push(g.tw[t]); return L.filter(Array.isArray); }
function packBody() {
  const live = new Set(); for (const a of liveLists(G)) for (const p of a) if (p && typeof p.id === 'number') live.add(p);
  const refOf = arr => arr.map(p => live.has(p) ? { '@p': p.id } : p), g2 = Object.assign({}, G);
  if (G.draft && Array.isArray(G.draft.cls)) g2.draft = Object.assign({}, G.draft, { cls: refOf(G.draft.cls) });
  if (Array.isArray(G.drafted)) g2.drafted = G.draft && G.drafted === G.draft.cls ? '@draft.cls' : refOf(G.drafted);
  return JSON.stringify({ G: g2, rng: RNG.s, refs: 1 });
}
function unref(o) {   // → 오류 문자열 또는 null
  const g = o.G; if (!o.refs || !g) return null; const M = new Map(); for (const a of liveLists(g)) for (const p of a) if (p && typeof p.id === 'number' && !M.has(p.id)) M.set(p.id, p);
  let miss = 0; const res = arr => arr.map(x => x && x['@p'] != null ? (M.get(x['@p']) || (miss++, null)) : x);
  if (g.draft && Array.isArray(g.draft.cls)) g.draft.cls = res(g.draft.cls);
  if (g.drafted === '@draft.cls') g.drafted = g.draft ? g.draft.cls : []; else if (Array.isArray(g.drafted)) g.drafted = res(g.drafted);
  return miss ? `드래프트 기록이 가리키는 선수 ${miss}명을 찾을 수 없습니다.` : null;
}

// ── 봉투 ──
async function packSave(meta, gzip = true) {
  ensureGid(); const body = packBody();
  const head = { f: 'nbagm', fv: SAVE_FV, gv: G.v || 0, gid: G.gid, rev: G.rev, t: Date.now(), meta, sha: sha256Hex(body), n: body.length };
  return { head, str: 'E' + JSON.stringify(head) + '\n' + (gzip ? await gz(body) : 'R' + body) };
}
function saveHead(s) {   // 머리말만 읽기(압축 해제 없음). 구형식이면 null
  if (!s || s[0] !== 'E') return null; const i = s.indexOf('\n'); if (i < 0) return null; try { return JSON.parse(s.slice(1, i)); } catch (e) { return null; }
}
async function unpackSave(s) {   // → { ok, G, rng, head, legacy, msg }
  if (typeof s !== 'string' || !s.length) return { ok: false, msg: '세이브 내용이 비어 있습니다.' };
  if (s[0] === '{') {   // 내보내기 파일(JSON): { f, fv, ..., body }
    let o; try { o = JSON.parse(s); } catch (e) { return { ok: false, msg: '세이브 파일 형식을 읽을 수 없습니다(JSON 손상).' }; }
    if (!o || o.f !== 'nbagm' || typeof o.body !== 'string') return { ok: false, msg: 'NBA GM 세이브 파일이 아닙니다.' };
    const { body, ...head } = o; return openBody(head, body);
  }
  if (s[0] === 'E') {
    const head = saveHead(s); if (!head || head.f !== 'nbagm') return { ok: false, msg: '세이브 머리말이 손상됐습니다.' };
    let body; try { body = await ungz(s.slice(s.indexOf('\n') + 1)); } catch (e) { return { ok: false, msg: '세이브 본문 압축을 풀 수 없습니다(손상).' }; }
    return openBody(head, body);
  }
  if (s[0] === 'Z' || s[0] === 'R') {   // 구형식(무결성 정보 없음)
    let o; try { o = JSON.parse(await ungz(s)); } catch (e) { return { ok: false, msg: '구형식 세이브를 읽을 수 없습니다(손상).' }; }
    if (!o || !o.G) return { ok: false, msg: '구형식 세이브에 게임 상태가 없습니다.' };
    return { ok: true, G: o.G, rng: o.rng, head: { f: 'nbagm', fv: 1, meta: o.meta, t: o.t }, legacy: true };
  }
  return { ok: false, msg: '알 수 없는 세이브 형식입니다.' };
}
function openBody(head, body) {
  if (!(head.fv >= 2)) return { ok: false, msg: '세이브 형식 버전이 없습니다.' };
  if (head.fv > SAVE_FV) return { ok: false, msg: `더 새 버전 게임에서 만든 세이브입니다(형식 ${head.fv} > ${SAVE_FV}). 이 빌드로는 열지 않습니다.` };
  if (typeof body !== 'string' || body.length !== head.n || sha256Hex(body) !== head.sha) return { ok: false, msg: '무결성 검사 실패: 세이브 내용이 저장 당시와 다릅니다(손상 또는 수정됨).' };
  let o; try { o = JSON.parse(body); } catch (e) { return { ok: false, msg: '세이브 본문 JSON이 손상됐습니다.' }; }
  if (!o || !o.G) return { ok: false, msg: '세이브에 게임 상태가 없습니다.' };
  const ue = unref(o); if (ue) return { ok: false, msg: '세이브 참조 손상: ' + ue };
  return { ok: true, G: o.G, rng: o.rng, head, legacy: false };
}

// ── 구조 검증(불러오기 전에, 후보 상태 g에 대해) ──
function validateSave(g, rng) {
  const E = [], isN = x => typeof x === 'number' && isFinite(x);
  if (!g || typeof g !== 'object') return ['게임 상태가 객체가 아닙니다.'];
  if ((g.v || 0) > G_VER) E.push(`더 새 버전의 게임 상태입니다(v${g.v} > v${G_VER}).`);
  if (!g.teams || typeof g.teams !== 'object') return E.concat(['구단 로스터가 없습니다.']);
  const T = Object.keys(g.teams).length; if (T !== 30) E.push(`구단 수가 30이 아닙니다(${T}).`);
  if (!(g.user == null || (Number.isInteger(g.user) && g.user >= 0 && g.user < T))) E.push('사용자 구단 번호가 잘못됐습니다.');
  if (!SAVE_PHASES.includes(g.phase)) E.push(`알 수 없는 진행 단계(${g.phase}).`);
  if (!isN(g.year)) E.push('연도가 숫자가 아닙니다.');
  if (rng != null && !isN(rng)) E.push('난수 상태가 손상됐습니다.');
  const seen = new Map(), put = (p, where) => { if (!p || !isN(p.id)) { E.push(`${where}: 선수 ID가 없습니다.`); return; } if (seen.has(p.id)) E.push(`선수 ${p.name || p.id}가 ${seen.get(p.id)}와 ${where}에 중복돼 있습니다.`); else seen.set(p.id, where); };
  for (const t in g.teams) { if (!Array.isArray(g.teams[t])) { E.push(`구단 ${t} 로스터가 배열이 아닙니다.`); continue; } for (const p of g.teams[t]) put(p, `구단 ${t}`); }
  for (const p of g.fa || []) put(p, 'FA');
  for (const p of g.pending || []) put(p, '재계약 대기');
  if (g.picks) { const ids = new Set(); for (const k of g.picks) { if (ids.has(k.id)) E.push(`지명권 ${k.id} 중복.`); ids.add(k.id); if (k.own != null && !(Number.isInteger(k.own) && k.own >= 0 && k.own < 30)) E.push(`지명권 ${k.id} 보유 구단이 잘못됐습니다.`); } }
  return E;
}

// ── 마이그레이션(없던 과거 정보는 만들지 않고, 빈 구조만 채운다) ──
function migrateSave(g, head) {
  const log = g.migr || [], from = g.v || 1;
  if (from < G_VER) { log.push({ d: g.year != null ? 'Y' + g.year : '?', from, to: G_VER, fv: head ? head.fv : null, note: '구조 보강(빈 원장·보조 상태 생성, 과거 기록은 미상으로 둠)' }); g.v = G_VER; }
  if (log.length) g.migr = log; return g;
}
function afterLoad() {   // 기존 ensure* 체인 + 커리어 기본값
  ensureScouts(); if (typeof ensureTW === 'function') ensureTW(); if (typeof ensureTalk === 'function') ensureTalk(); if (typeof ensurePicks === 'function') ensurePicks();
  if (typeof ensureCareer === 'function') ensureCareer();
  if (typeof archFix === 'function') archFix(G);   /* 없어진 아키타입 코드 옮기기(2026-12-12) */
}

// ── 슬롯 저장/불러오기 ──
let SAVE_LAST = { k: null, rev: null };
async function saveSlot(k, force) {   // → true / false (호환), 상세는 SAVE_RES
  if (typeof coPend === 'function' && coPend()) { SAVE_RES = { ok: false, msg: '경기 도중(직접 지휘 중)에는 저장할 수 없습니다. 경기를 마친 뒤 저장하세요.' }; return false; }
  ensureGid(); const key = 'nbagm_' + k, prev = lsGet(k), ph = saveHead(prev);
  if (!force && ph && ph.gid === G.gid && ph.rev > G.rev) { SAVE_RES = { ok: false, stale: true, msg: `다른 탭(또는 다른 진행)에서 이 게임이 더 최근에 저장됐습니다(저장 ${ph.rev}차 > 현재 ${G.rev}차). 덮어쓰지 않았습니다.` }; return false; }
  G.rev++; let pk;
  try { pk = await packSave(saveMetaText()); } catch (e) { G.rev--; SAVE_RES = { ok: false, msg: '세이브를 만들지 못했습니다.' }; return false; }
  try { localStorage.setItem(key, pk.str); if (localStorage.getItem(key) !== pk.str) throw new Error('verify'); }
  catch (e) { try { if (prev != null) localStorage.setItem(key, prev); else localStorage.removeItem(key); } catch (e2) { /* 되돌리기 실패: 원래 값은 setItem 실패로 바뀌지 않았다 */ }
    G.rev--; SAVE_RES = { ok: false, msg: e && e.message === 'verify' ? '저장 확인 실패 — 이전 세이브를 되돌렸습니다.' : '저장 실패(브라우저 저장 공간 부족 등) — 이전 세이브는 그대로입니다.' }; return false; }
  SAVE_LAST = { k, rev: G.rev }; SAVE_RES = { ok: true, msg: '저장 완료', head: pk.head }; return true;
}
let SAVE_RES = null;
function lsGet(k) { try { return localStorage.getItem('nbagm_' + k); } catch (e) { return null; } }
async function loadFromString(s) {   // 검증을 모두 통과해야 G를 바꾼다
  const u = await unpackSave(s); if (!u.ok) return { ok: false, msg: u.msg };
  const errs = validateSave(u.G, u.rng); if (errs.length) return { ok: false, msg: '세이브 구조 검사 실패: ' + errs.slice(0, 3).join(' / ') + (errs.length > 3 ? ` 외 ${errs.length - 3}건` : '') };
  const g = migrateSave(u.G, u.head), prevG = G, prevR = RNG.s;
  try { G = g; if (u.rng != null) RNG.s = u.rng; afterLoad(); ensureGid(); if (u.head && u.head.rev != null && u.head.gid === G.gid) G.rev = Math.max(G.rev || 0, u.head.rev); }
  catch (e) { G = prevG; RNG.s = prevR; return { ok: false, msg: '세이브를 적용하지 못했습니다: ' + (e && e.message || e) }; }
  return { ok: true, legacy: u.legacy, head: u.head, msg: u.legacy ? '구형식 세이브를 불러왔습니다(무결성 정보 없음 — 다음 저장부터 검사합니다).' : '불러왔습니다(무결성 확인).' };
}
async function loadSlot(k) { const s = lsGet(k); if (!s) { SAVE_RES = { ok: false, msg: '빈 슬롯입니다.' }; return false; } const r = await loadFromString(s); SAVE_RES = r; if (r.ok) SAVE_LAST = { k, rev: G.rev }; return r.ok; }
function slotInfo(k) { return lsGet(k) ? true : false; }
async function slotMeta(k) {
  const s = lsGet(k); if (!s) return null; const h = saveHead(s); if (h) return { meta: h.meta, t: h.t, rev: h.rev, gid: h.gid, ok: true };
  try { const o = JSON.parse(await ungz(s)); return { meta: o.meta, t: o.t, legacy: true }; } catch (e) { return { meta: '(읽을 수 없는 세이브)', t: 0, bad: true }; }
}

// ── 내보내기/가져오기(파일) ──
async function exportSaveText() { ensureGid(); const body = packBody(); const head = { f: 'nbagm', fv: SAVE_FV, gv: G.v || 0, gid: G.gid, rev: G.rev, t: Date.now(), meta: saveMetaText(), sha: sha256Hex(body), n: body.length }; return JSON.stringify(Object.assign(head, { body })); }
/* 기기 옮기기용: 슬롯과 같은 압축 형식(머리말 + gzip·base64, JSON의 약 30%). 파일은 .txt라 휴대폰 파일 선택기에서도 보이고, 같은 글을 '세이브 코드'로 복사·붙여넣기할 수도 있다 */
async function saveCodeText() { return (await packSave(saveMetaText(), true)).str; }
const saveFileName = () => `nbagm_${me() != null ? ABBR[me()] : 'GM'}_${seasonLabel().replace(/[^0-9A-Za-z-]/g, '')}_${G.phase}.txt`;
async function exportSave() {
  const txt = await saveCodeText(), name = saveFileName();
  const dl = await saveDL(); if (dl) {   /* claude.ai 아티팩트 뷰어: 직접 다운로드가 막혀 있어 downloads 기능으로 저장(뷰어가 확인) */
    try { const r = await dl.save({ filename: name, data: new Blob([txt], { type: 'text/plain' }) }); return { ok: true, name, n: txt.length, st: r && r.status }; }
    catch (e) { const c = e && e.code; return { ok: false, msg: c === 'declined' ? '내려받기를 취소했습니다.' : c === 'rate_limited' ? '다른 저장 확인 창이 열려 있습니다. 잠시 뒤 다시 시도하세요.' : c === 'host_unavailable' ? '이 앱에서는 파일을 저장할 수 없습니다. 브라우저나 컴퓨터에서 여세요.' : '이 화면에서는 파일 저장을 쓸 수 없습니다(' + (c || '알 수 없음') + ').' }; } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return { ok: true, name, n: txt.length }; }
  catch (e) { return { ok: false, msg: '파일 내려받기를 시작하지 못했습니다(브라우저 제한).' }; }
}
let SAVE_DLP = null;
function saveDL() {   // 뷰어 downloads 기능(없으면 null). 로컬 file://에는 window.claude가 없어 일반 링크로 내려받는다
  if (typeof window === 'undefined' || !window.claude || typeof window.claude.use !== 'function') return Promise.resolve(null);
  if (!SAVE_DLP) SAVE_DLP = window.claude.use('downloads').catch(() => null); return Promise.race([SAVE_DLP, new Promise(r => setTimeout(() => r(null), 8000))]);
}
/* 메신저·메모 앱을 거친 코드는 줄바꿈·공백이 섞이거나 머리말 뒤 줄바꿈이 사라질 수 있다 → 본문(base64)의 공백을 지우고 머리말과 본문을 다시 나눈다 */
function normSaveText(t) {
  t = (t || '').replace(/^\uFEFF/, '').trim(); if (t[0] !== 'E') return t;
  for (let k = t.indexOf('}'); k >= 0; k = t.indexOf('}', k + 1)) {   // 머리말 JSON이 닫히는 첫 '}'
    const raw = t.slice(1, k + 1); let o = null; for (const h of [raw.replace(/[\r\n]+/g, ''), raw.replace(/[\r\n]+/g, ' ')]) { try { o = JSON.parse(h); break; } catch (e) { /* 다음 방법 */ } } if (!o) continue;
    if (o && o.f === 'nbagm') return 'E' + JSON.stringify(o) + '\n' + t.slice(k + 1).replace(/\s+/g, '');
  }
  return t;
}
async function importSaveText(txt) { const r = await loadFromString(normSaveText(txt)); SAVE_RES = r; if (r.ok) SAVE_LAST = { k: null, rev: G.rev }; return r; }

if (typeof window !== 'undefined') setTimeout(() => { if (window.claude) saveDL(); }, 0);   /* 뷰어 기능 미리 요청 */
// ── 다른 탭 감지 ──
if (typeof window !== 'undefined') window.addEventListener('storage', e => {
  if (!e.key || !e.key.startsWith('nbagm_') || !G || !G.gid) return; const h = saveHead(e.newValue);
  if (h && h.gid === G.gid && h.rev > (G.rev || 0) && typeof toast === 'function') toast('다른 탭에서 이 게임이 더 최근에 저장됐습니다. 이 탭에서 저장하면 덮어쓰지 않고 멈춥니다.');
});
