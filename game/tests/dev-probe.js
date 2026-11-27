const G=require('./load.js');
const w=G.Game.newGame({seed:'d1',userTid:'BOS',mode:'real'});
const rng=G.rngOf(w);const by={};
for(const p of Object.values(w.players)){ if(p.status!=='active')continue; const d=G.Dev.developPlayer(w,p,rng); (by[p.age]=by[p.age]||[]).push(d);}
console.log(Object.keys(by).map(a=>a+':'+(by[a].reduce((x,y)=>x+y)/by[a].length).toFixed(1)).join(' '));
