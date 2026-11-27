// Multi-season probe: the user team is auto-managed by AI routines (draft auto, roster fill/trim) to exercise the full loop.
const G=require('./load.js');
const seasons=Number(process.argv[3]||3);
const w=G.Game.newGame({seed:process.argv[2]||'m1',userTid:'BOS',mode:process.argv[4]||'real'});
w.settings.autoDraftUser=true; w.settings.notify={injuries:false,offers:false,owner:false,draft:false};
const t0=Date.now();
for(let s=0;s<seasons;s++){
  G.AI.fillRoster(w,w.userTid,14);G.AI.trimRoster(w,w.userTid,15);
  let r=G.Game.advance(w,{until:'event'}); if(w.phase!=='regular') {console.log('stuck',r);break;}
  while(w.phase==='regular'||w.phase==='playin'||w.phase==='playoffs'){ r=G.Game.advance(w,{until:'event'}); if(w.gm.fired&&w.jobOffers){G.Owner.takeJob(w,w.jobOffers[0]);G.AI.fillRoster(w,w.userTid,14);} }
  const sum=w.history.seasons[w.history.seasons.length-1];
  const ch=w.history.champions[w.history.champions.length-1];
  // draft + rollover + FA
  r=G.Game.advance(w,{until:'event'}); // draft (auto) -> FA open
  while(w.phase==='freeagency') r=G.Game.advance(w,{until:'event'});
  if(w.gm.fired&&w.jobOffers) G.Owner.takeJob(w,w.jobOffers[0]);
  G.AI.fillRoster(w,w.userTid,14);
  const v=G.Validate.full(w);
  const fa=w.freeAgents.length, act=Object.values(w.players).filter(p=>p.status==='active').length, ret=Object.values(w.players).filter(p=>p.status==='retired').length;
  console.log(`S${sum.season} champ ${w.teams[ch.champion].abbr} (${ch.result}) ppg ${sum.ppg.toFixed(1)} avgAge ${sum.avgAge.toFixed(1)} avgOvr ${sum.avgOvr.toFixed(1)} | active ${act} fa ${fa} retired ${ret} | trades ${w.ledger.filter(e=>e.kind==='trade'&&e.season===sum.season).length} signings ${w.ledger.filter(e=>e.kind==='signing').length} | valid ${v.ok?'OK':v.errs.slice(0,3).join(' / ')} | phase ${w.phase} ${w.season}`);
}
console.log('total ms',Date.now()-t0, 'save bytes', G.Save.serialize(w).length);
module.exports=w;
