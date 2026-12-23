// Soak test of sim.js alone (no store, nets or laws; societytest.js runs the whole game): does the colony live, die and grow? usage: node tools/lifetest.js [days] [seedShift]
const fs=require('fs'),vm=require('vm'),path=require('path');
const days=+(process.argv[2]||40),shift=+(process.argv[3]||0),F={t:0};
const ctx={performance:{now:()=>F.t},console,setTimeout};ctx.window=ctx;vm.createContext(ctx);
const g=path.join(__dirname,'../game/');
vm.runInContext(fs.readFileSync(g+'world.js','utf8'),ctx);ctx.FROSTHOLM.seed+=shift;vm.runInContext(fs.readFileSync(g+'sim.js','utf8'),ctx);
const S=ctx.FrostSim;let last=0;const log=[];S.onFeed(e=>{if(e.kind==='life'||e.kind==='death')log.push('d'+S.dayOf(e.min)+' '+e.text)});
const t0=Date.now();const end=S.clock.min+days*1440;S.clock.speed=+(process.env.SPEED||2);
while(S.clock.min<end){{const dt=S.clock.speed>4?.05:.25;F.t+=dt*1000;S.update(dt);};const d=S.dayOf(S.clock.min);if(d>=last+5){last=d;console.log('day',d,'named',S.agents.length,'chicks',S.agents.filter(S.isChick).length,'eggs',S.eggs.length,'colony',S.extras.length,'fish',Math.round(S.sea.fish),'pairs',S.agents.filter(a=>a.mate).length/2)}
 for(const a of S.agents)if(!isFinite(a.x+a.hp))throw Error('NaN '+a.name)}
console.log(JSON.stringify(S.tally),'ms',Date.now()-t0);if(process.argv[4])console.log(log.join('\n'));
