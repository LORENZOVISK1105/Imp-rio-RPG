import { ApurationEngine, makeSeed } from '../lib/engine/ApurationEngine';
import { generatePresidents, generateRaces } from '../lib/generate';
import { UFS } from '../lib/states';
const T0=1_800_000_000_000, M=60000, schedule={voteStart:T0,voteEnd:T0+60*M,countStart:T0+60*M,countEnd:T0+180*M};
const q=(a:number[],p:number)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))]};
const pct=(x:number)=>(x*100).toFixed(0);
function run(npres:number, round:1|2, label:string){
  const natLead:number[]=[], presState:number[]=[], govWin:number[]=[], govRunoff:number[]=[], senTop:number[]=[], senSecond:number[]=[]; let elected=0, runoff=0, runs=0;
  for (let s=1;s<=40;s++){
    const races={presidente:generatePresidents(s,npres),...generateRaces({seed:s,govPerState:round===2?2:4,senPerState:5}),senSeats:2 as const};
    if(round===2){ for(const uf of UFS){ races.governador[uf]=races.governador[uf]!.slice(0,2); } }
    const e=ApurationEngine.create({config:{round,races,weights:{players:.2,fakes:.2},electorate:156e6,turnout:.79,totalSections:499258,batchMs:4000,schedule},realVotes:{},seed:makeSeed('x',{},s)});
    const f=e.at(schedule.countEnd+1); natLead.push(f.ranking[0].share);
    for(const uf of UFS){ presState.push(f.states[uf].races.presidente!.ranking[0].share); const g=f.states[uf].races.governador!; (g.status==='elected'?govWin:govRunoff).push(g.ranking[0].share); g.status==='elected'?elected++:runoff++; runs++; const sn=f.states[uf].races.senador!.ranking; senTop.push(sn[0].share); senSecond.push(sn[1].share); }
  }
  console.log(`\n== ${label} ==`);
  console.log('presidente nacional (líder): mediana',pct(q(natLead,.5)),'% | p10',pct(q(natLead,.1)),'| p90',pct(q(natLead,.9)),'| máx',pct(Math.max(...natLead)));
  console.log('presidente por estado (líder): mediana',pct(q(presState,.5)),'| p90',pct(q(presState,.9)),'| p99',pct(q(presState,.99)),'| máx',pct(Math.max(...presState)));
  console.log('governador eleito (1º turno): mediana',pct(q(govWin,.5)),'| p90',pct(q(govWin,.9)),'| p99',pct(q(govWin,.99)),'| máx',pct(Math.max(...govWin)),` | ${(elected/runs*100).toFixed(0)}% eleitos no 1º turno`);
  if(govRunoff.length) console.log('governador no 2º turno (líder): mediana',pct(q(govRunoff,.5)),'| máx',pct(Math.max(...govRunoff)));
  console.log('senador 1º colocado (% do total de votos): mediana',pct(q(senTop,.5)),'| p90',pct(q(senTop,.9)),'| máx',pct(Math.max(...senTop)),' | 2º colocado mediana',pct(q(senSecond,.5)));
}
run(3,1,'1º TURNO (3 presidenciáveis, 4 governadores)'); run(2,2,'2º TURNO (2 candidatos)');
