'use strict';
/* 세이브 보관(브라우저 쪽, 2026-12-15 엔진·화면 분리로 save.js에서 나눔): localStorage 슬롯·자동 저장·파일 내려받기/올리기·다른 탭 알림.
   묶기·풀기·검증·옮기기(packSave·unpackSave·validateSave·migrateSave·afterLoad)는 엔진 쪽 save.js에 있어 화면 없이도 쓸 수 있다. */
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
