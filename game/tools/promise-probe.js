// v0.90 약속 밸런스 점검(§15): 한 시즌 동안 "성실한 단장"이 선수에게 약속하고 지키려 할 때 약속이 얼마나 지켜지는지,
// 동료가 얼마나 자주 서운해하는지 잰다. 설계값(PC: 출전 확대 기준 +1.5분·20일, 연장 성의 85%, 형평 반응 기준)이
// 지킬 수 있는 약속을 만드는지 보는 용도.
// 정책(설계값): 10일차에 계약 마지막 해 선수 최대 2명에게 연장 약속, 관측 OVR 7~10위 선수 2명에게 출전 확대 약속.
// 연장은 60일차에 기준 금액(fair)으로 제안, 거절되면 100일차에 fair×1.05로 다시 제안. 출전 약속은 감독 요청만(추가 조치 없음).
// 사용: node tools/promise-probe.js [seeds=pp1,pp2,pp3,pp4] [team=NYK]
'use strict';
const path = require('path');
const G = require(path.join(__dirname, '../tests/load.js'));
const SEEDS = (process.argv[2] || 'pp1,pp2,pp3,pp4').split(','), TEAM = process.argv[3] || 'NYK';
const T = { ext: 0, extKept: 0, extSigned: 0, extBroken: 0, extVoid: 0, role: 0, roleKept: 0, roleBroken: 0, envy: 0, envyPlayers: 0, mpgGain: [], notes: {} };
for (const seed of SEEDS) {
  const w = G.Game.newGame({ seed, userTid: TEAM, mode: 'real' }); const u = w.userTid, Tk = G.Talk;
  while (w.phase !== 'regular') G.Game.advance(w, { days: 1 });
  G.Game.advance(w, { days: 10 });
  const obs = p => G.Scouting.obsOvr(w, u, p);
  const ros = () => (w.teamRoster[u] || []).map(id => w.players[id]).filter(p => p && p.contract && p.contract.type !== 'twoway');
  const before = w.decisions.length;
  const last = ros().filter(p => p.contract.end === w.season && !p.extension).sort((a, b) => obs(b) - obs(a)).slice(0, 2);
  for (const p of last) { const c = Tk.playerChat(w, p.id); if (!c.ok) continue; Tk.say(w, c.talk.id, 'extend'); Tk.say(w, c.talk.id, 'bye'); T.ext++; }
  const bench = ros().sort((a, b) => obs(b) - obs(a)).slice(6, 10).filter(p => !last.includes(p)).slice(0, 2);
  const roleP = [];
  for (const p of bench) { const c = Tk.playerChat(w, p.id); if (!c.ok) continue; Tk.say(w, c.talk.id, 'minutes'); Tk.say(w, c.talk.id, 'bye'); T.role++; roleP.push(p); }
  for (const d of w.decisions.slice(before)) if (d.kind === 'locker') { T.envy++; T.envyPlayers += (d.text.match(/,/g) || []).length + 1; }
  const tryExt = mult => { for (const p of last) if (p.tid === u && !p.extension) { const f = G.FA.extensionTarget(w, u, p); G.FA.offerExtension(w, u, p.id, Math.round(f.fair * mult), 3); } };
  G.Game.advance(w, { days: 50 }); tryExt(1);
  G.Game.advance(w, { days: 40 }); tryExt(1.05);
  for (const p of roleP) { const pr = (p.promises || []).find(x => x.kind === 'role' && x.season === w.season); if (pr) { if (pr.status === 'kept') T.roleKept++; else if (pr.status === 'broken') T.roleBroken++; const now = G.People.seasonLine(w, p); if (now) T.mpgGain.push(+(now.mpg - pr.baseMpg).toFixed(1)); } }
  for (const m of w.inbox.filter(m => /역할 약속/.test(m.text || ''))) (T.roleText = T.roleText || []).push(m.text);
  const season = w.season; let guard = 0;
  while (w.season === season && guard++ < 400) G.Game.advance(w, { days: 7 });
  for (const x of (w.gm.promises || []).filter(x => x.to === 'player' && x.kind === 'extend' && x.season === season)) {
    if (x.status === 'kept') { T.extKept++; if (/체결/.test(x.settled.note)) T.extSigned++; } else if (x.status === 'broken') T.extBroken++; else T.extVoid++;
    const k = x.settled ? x.settled.note : x.status; T.notes[k] = (T.notes[k] || 0) + 1;
  }
  console.log(`${seed}: 연장 약속 ${last.map(p => p.name).join(', ') || '-'} · 출전 약속 ${roleP.map(p => p.name).join(', ') || '-'}`);
}
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
console.log(`\n연장 약속 ${T.ext}건: 이행 ${T.extKept}(${pct(T.extKept, T.ext)}, 그중 체결 ${T.extSigned}) · 불이행 ${T.extBroken} · 무효 ${T.extVoid}`);
console.log(`  결과 메모: ${JSON.stringify(T.notes)}`);
console.log(`출전 확대 약속 ${T.role}건: 이행 ${T.roleKept}(${pct(T.roleKept, T.role)}) · 불이행 ${T.roleBroken} · 출전 시간 변화 ${JSON.stringify(T.mpgGain)}`);
for (const t of T.roleText || []) console.log('  ' + t);
console.log(`동료 서운함: 약속 ${T.ext + T.role}건 중 ${T.envy}건에서 발생 · 영향 받은 동료 ${T.envyPlayers}명`);
