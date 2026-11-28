'use client';
import {useMemo,useState} from 'react';
import {CheckCircle2,Circle} from 'lucide-react';
import {generate,propagate,type Picks} from '@/lib/engine';

/** Call the whole bracket before any votes are counted. Later rounds fill in as earlier picks are made. */
export function Predict({order,seeded,names,initial,busy,roundName,onSave}:{order:string[];seeded:boolean;names:Record<string,string>;initial:Picks|null;busy:boolean;roundName:(round:number,rounds:number)=>string;onSave:(picks:Picks)=>void}){
  const [picks,setPicks]=useState<Picks>(initial||{});
  const sim=useMemo(()=>{
    const matches=generate(order,seeded);
    for(const m of matches){if(m.bye)continue;const pick=picks[m.id];if(pick&&(pick===m.a||pick===m.b)){m.winner=pick;m.closed=true;propagate(matches);}}
    return matches;
  },[order,seeded,picks]);
  const playable=sim.filter(m=>!m.bye),done=playable.filter(m=>m.closed).length,rounds=(sim.at(-1)?.round??0)+1;
  // Changing an early pick clears any later pick that depended on the entry it knocked out.
  const choose=(id:string,entry:string)=>setPicks(current=>{
    const next:Picks={...current,[id]:entry},matches=generate(order,seeded);
    for(const m of matches){if(m.bye)continue;const pick=next[m.id];if(pick&&(pick===m.a||pick===m.b)){m.winner=pick;m.closed=true;propagate(matches);}else delete next[m.id];}
    return next;
  });
  return <div className="predict">
    {Array.from({length:rounds},(_,round)=>{
      const matches=playable.filter(m=>m.round===round);
      if(!matches.length)return null;
      return <section key={round} className="predict-round"><h3>{roundName(round,rounds)}</h3><div className="predict-grid">{matches.map(m=><div key={m.id} className="predict-match">
        {[m.a,m.b].map((id,i)=>id?<button type="button" key={id} className={'predict-pick '+(picks[m.id]===id?'picked':'')} aria-pressed={picks[m.id]===id} onClick={()=>choose(m.id,id)}>{picks[m.id]===id?<CheckCircle2 size={16}/>:<Circle size={16}/>}<span>{names[id]}</span></button>:<div key={i} className="predict-pick predict-wait">Winner of an earlier matchup</div>)}
      </div>)}</div></section>;
    })}
    <div className="submit-row"><p className="help">{done} of {playable.length} matchups called. You can change your calls until the first result.</p><button className="primary" disabled={busy||done<playable.length} onClick={()=>onSave(picks)}>{initial?'Update my calls':'Lock in my calls'}</button></div>
  </div>;
}
