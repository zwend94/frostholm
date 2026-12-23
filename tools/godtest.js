// God powers check: madness runs to one survivor, the dead rise, a curse is fought back, and life goes on.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const F={t:0},ctx={performance:{now:()=>F.t},console,setTimeout};ctx.window=ctx;vm.createContext(ctx);
const g=path.join(__dirname,'../game/');
vm.runInContext(fs.readFileSync(g+'world.js','utf8'),ctx);ctx.FROSTHOLM.seed+=+(process.argv[2]||0);vm.runInContext(fs.readFileSync(g+'sim.js','utf8'),ctx);
const S=ctx.FrostSim,log=[];S.onFeed(e=>{if(['god','death'].includes(e.kind))log.push(S.hhmm(e.min)+' '+e.text)});S.clock.speed=4;
const run=(min,stop)=>{const end=S.clock.min+min;while(S.clock.min<end&&!(stop&&stop())){F.t+=100;S.update(.1);for(const a of S.agents)assert(isFinite(a.x+a.y+a.hp),a.name)}};
const war=()=>{const n=S.agents.length,t=S.clock.min;S.god.madnessToggle();assert(S.god.madness);run(1440*2,()=>!S.god.madness);console.log('madness:',n,'->',S.agents.length,'in',Math.round(S.clock.min-t),'game min');assert(!S.god.madness&&S.agents.length<=1)};
war();
console.log(S.god.raise());assert(S.agents.length>=4&&!S.graves.length);run(1440*8);console.log('8 days later',S.agents.length);
const c=S.agents.find(a=>!S.isChick(a)),k=S.tally.deaths['killed by each other'];S.god.curse(c);run(1440,()=>c.dead);console.log('curse:',c.name,c.dead?'was stopped: '+c.cause:'still loose','kills',c.kills||0);
S.god.peace();assert(!S.agents.some(a=>a.cursed));run(30);assert(!S.agents.some(a=>a.goal==='fight'));
war();S.god.raise();S.god.madnessToggle();run(20);S.god.madnessToggle();run(10);assert(!S.agents.some(a=>a.goal==='fight'),'peace holds');
S.god.bless();S.god.beasts();S.god.storm();run(600);
while(S.agents.length)S.god.smite(S.agents[0]);assert(S.agents.length===0);run(1440*4);console.log('after extinction, 4 days on:',S.agents.length);assert(S.agents.length>0);
console.log(JSON.stringify(S.tally.deaths));if(process.argv[3])console.log(log.slice(0,25).join('\n'));
